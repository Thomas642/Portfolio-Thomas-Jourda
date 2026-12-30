// Tests navigateur (Playwright, Chromium) : filtres, thème, menu mobile, lien d'évitement,
// mise en page du haut de page et chargement conditionnel de la 3D.
// Usage : npm ci && npx playwright install chromium && npm run test:browser
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml",
  ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".pdf": "application/pdf", ".xml": "application/xml" };

// En-têtes de sécurité lus dans la configuration Nginx du VPS : les tests tournent avec la même CSP qu'en ligne
const NGINX = await readFile(join(ROOT, "deploy/nginx/thomas-jourda.fr.conf"), "utf8");
const HEADERS = Object.fromEntries([...NGINX.matchAll(/^\s*add_header\s+(\S+)\s+"([^"]*)"\s+always;/gm)]
  .filter((m) => m[1] !== "Strict-Transport-Security").map((m) => [m[1], m[2]]));
if (!HEADERS["Content-Security-Policy"]) throw new Error("CSP introuvable dans deploy/nginx/thomas-jourda.fr.conf");

// Serveur statique qui reproduit le site en ligne (servi à la racine du domaine, page 404 comme Nginx)
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = normalize(join(ROOT, path.slice(1)));
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try {
    if ((await stat(file)).isDirectory()) file = join(file, "index.html");
    res.writeHead(200, { ...HEADERS, "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(await readFile(file));
  } catch {
    res.writeHead(404, { ...HEADERS, "content-type": TYPES[".html"] }).end(await readFile(join(ROOT, "404.html")));
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

const results = [];
async function test(name, fn) {
  try { await fn(); results.push(["✓", name]); }
  catch (e) { results.push(["✗", name, e.message.split("\n")[0]]); }
}
function expect(cond, msg) { if (!cond) throw new Error(msg); }

const browser = await chromium.launch();
async function page(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...opts });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) errors.push("CSP : " + m.text().slice(0, 140)); });
  return { p, ctx, errors };
}

await test("Filtres de projets (FR)", async () => {
  const { p, ctx, errors } = await page();
  await p.goto(BASE + "index.html");
  const visible = () => p.$$eval("main [data-kind]", (els) => els.filter((e) => !e.hidden && e.offsetParent).length);
  const count = () => p.textContent("#filter-count");
  expect((await visible()) === 6 && (await count()).startsWith("6 projets"), `départ : ${await visible()} cartes, « ${await count()} »`);
  await p.click('[data-filter="perso"]');
  expect((await visible()) === 2 && (await count()).startsWith("2 projets"), `Personnel : ${await visible()}, « ${await count()} »`);
  await p.click('[data-filter="pro"]');
  expect((await visible()) === 4 && (await count()).startsWith("4 projets"), `Professionnel : ${await visible()}, « ${await count()} »`);
  expect(errors.length === 0, "erreur JS : " + errors[0]);
  await ctx.close();
});

await test("CSP stricte : aucune violation sur les pages principales", async () => {
  const { p, ctx, errors } = await page();
  for (const u of ["index.html", "en/", "visite.html", "projets/deploiement.html", "en/projects/leon.html", "cv.html", "en/resume.html", "mentions-legales.html", "nexiste-pas"]) {
    await p.goto(BASE + u, { waitUntil: "networkidle" });
  }
  expect(errors.length === 0, errors[0]);
  await ctx.close();
});

await test("Page 404 en anglais sous /en/ et en français ailleurs", async () => {
  const { p, ctx, errors } = await page();
  const r = await p.goto(BASE + "en/nexiste-pas");
  expect(r.status() === 404, "statut " + r.status());
  expect((await p.title()).startsWith("Page not found") && (await p.getAttribute("html", "lang")) === "en", "404 EN : " + await p.title());
  await p.goto(BASE + "nexiste-pas");
  expect((await p.title()).startsWith("Page introuvable"), "404 FR : " + await p.title());
  expect(await p.evaluate(() => getComputedStyle(document.body).backgroundColor) !== "rgba(0, 0, 0, 0)", "404 sans feuille de style");
  expect(errors.length === 0, errors[0]);
  await ctx.close();
});

await test("Bouton « Imprimer » de la vue recruteur", async () => {
  const { p, ctx, errors } = await page();
  await p.goto(BASE + "cv.html");
  await p.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
  await p.click("[data-print]");
  expect((await p.evaluate(() => window.__printed)) === 1, "l'impression n'est pas lancée");
  expect(errors.length === 0, errors[0]);
  await ctx.close();
});

await test("Compteur de projets (EN)", async () => {
  const { p, ctx } = await page();
  await p.goto(BASE + "en/index.html");
  expect((await p.textContent("#filter-count")).startsWith("6 projects"), "compteur EN");
  await ctx.close();
});

await test("Thème clair / sombre mémorisé", async () => {
  const { p, ctx } = await page();
  await p.goto(BASE + "index.html");
  const before = await p.getAttribute("html", "data-theme");
  await p.click("#theme-toggle");
  const after = await p.getAttribute("html", "data-theme");
  expect(before !== after, `thème inchangé (${before})`);
  await p.reload();
  expect((await p.getAttribute("html", "data-theme")) === after, "thème non conservé après rechargement");
  await ctx.close();
});

await test("Menu mobile : ouverture, Échap, retour du focus", async () => {
  const { p, ctx } = await page({ viewport: { width: 390, height: 844 } });
  await p.goto(BASE + "index.html");
  const toggle = p.locator(".nav-toggle");
  expect(await toggle.isVisible(), "bouton de menu invisible");
  await toggle.click();
  expect((await toggle.getAttribute("aria-expanded")) === "true", "menu non ouvert");
  expect(await p.locator(".mainnav a").first().isVisible(), "liens du menu invisibles");
  await p.keyboard.press("Escape");
  expect((await toggle.getAttribute("aria-expanded")) === "false", "Échap ne ferme pas le menu");
  expect(await p.evaluate(() => document.activeElement?.classList.contains("nav-toggle")), "focus non rendu au bouton");
  await ctx.close();
});

await test("Menu mobile utilisable si main.js ne se charge pas", async () => {
  const { p, ctx } = await page({ viewport: { width: 390, height: 844 } });
  await p.route("**/main.js*", (r) => r.abort());
  await p.goto(BASE + "index.html", { waitUntil: "load" });
  expect(await p.locator(".mainnav a").first().isVisible(), "liens de navigation masqués sans main.js");
  await ctx.close();
});

await test("Lien d'évitement vers le contenu principal", async () => {
  const { p, ctx } = await page();
  for (const u of ["index.html", "projets/leon.html", "en/projects/deployment.html"]) {
    await p.goto(BASE + u);
    await p.keyboard.press("Tab");
    expect(await p.evaluate(() => document.activeElement?.classList.contains("skip")), `${u} : premier Tab hors du lien`);
    await p.keyboard.press("Enter");
    expect(await p.evaluate(() => document.activeElement?.tagName === "MAIN"), `${u} : le focus n'arrive pas sur <main>`);
  }
  await ctx.close();
});

await test("Titre du métier sans débordement (320 à 1440 px)", async () => {
  for (const width of [320, 390, 768, 1024, 1100, 1200, 1440]) for (const u of ["index.html", "en/index.html"]) {
    const { p, ctx } = await page({ viewport: { width, height: 900 } });
    await p.goto(BASE + u);
    await p.evaluate(() => document.fonts.ready);
    const r = await p.evaluate(() => {
      const role = document.querySelector(".role");
      return { text: role.scrollWidth, box: role.clientWidth, page: document.documentElement.scrollWidth - innerWidth };
    });
    expect(r.text <= r.box + 1 && r.page <= 0, `${u} à ${width} px : texte ${r.text} px pour ${r.box} px, débordement page ${r.page} px`);
    await ctx.close();
  }
});

await test("3D non téléchargée avec « réduire les animations »", async () => {
  const { p, ctx } = await page({ reducedMotion: "reduce" });
  const loaded = [];
  p.on("request", (r) => { if (/scene3d\.js|rack3d\.js/.test(r.url())) loaded.push(r.url()); });
  await p.goto(BASE + "projets/leon.html");
  await p.locator("figure.diagram").scrollIntoViewIfNeeded();
  await p.waitForTimeout(800);
  await p.goto(BASE + "visite.html");
  await p.waitForTimeout(800);
  expect(loaded.length === 0, "module 3D demandé : " + loaded.join(", "));
  expect(await p.locator(".tour-fallback img").isVisible(), "illustration de la visite absente");
  await ctx.close();
});

await test("3D des études de cas chargée seulement à l'approche du schéma", async () => {
  const { p, ctx } = await page();
  const loaded = [];
  p.on("request", (r) => { if (r.url().includes("scene3d.js")) loaded.push(r.url()); });
  await p.goto(BASE + "projets/leon.html", { waitUntil: "networkidle" });
  expect(loaded.length === 0, "module demandé dès le chargement");
  await ctx.close();
});

// WebGL logiciel (SwiftShader) : la visite et une étude de cas doivent afficher leur 3D
const glBrowser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
await test("Visite et étude de cas : la 3D s'affiche avec WebGL", async () => {
  const ctx = await glBrowser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage(); const errors = []; p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) errors.push("CSP : " + m.text().slice(0, 140)); });
  const hasGL = await p.evaluate(() => { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); });
  if (!hasGL) { results.push(["–", "WebGL indisponible sur cette machine : test 3D ignoré"]); await ctx.close(); return; }
  await p.goto(BASE + "visite.html");
  await p.waitForSelector(".tour.ready", { timeout: 30000 });
  await p.goto(BASE + "en/projects/leon.html");
  await p.locator("figure.diagram").scrollIntoViewIfNeeded();
  await p.waitForSelector(".scene3d", { state: "attached", timeout: 30000 });
  await p.locator(".scene3d").scrollIntoViewIfNeeded();
  await p.waitForSelector(".scene3d.ready", { timeout: 30000 });
  expect(errors.length === 0, "erreur JS : " + errors[0]);
  await ctx.close();
});
await glBrowser.close();

await browser.close();
server.close();
for (const [mark, name, why] of results) console.log(mark, name, why ? "— " + why : "");
const failed = results.filter((r) => r[0] === "✗").length;
console.log(`${results.length - failed}/${results.length} tests réussis.`);
process.exit(failed ? 1 : 0);
