const root = document.documentElement;
const motionOK = !matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Textes selon la langue de la page ----------
const EN = (root.lang || "").startsWith("en");
const T = EN ? {
  toLight: "Switch to light theme", toDark: "Switch to dark theme",
  openMenu: "Open the menu", closeMenu: "Close the menu",
  project: (n) => `${n} project${n > 1 ? "s" : ""}`,
  kinds: { all: "", pro: " (work)", perso: " (personal)", ecole: " (school)" },
  copied: "Copied", selected: "Selected",
  copiedMsg: "Address copied to the clipboard.", selectedMsg: "Address selected: press Ctrl+C (or ⌘+C) to copy it.",
  withTool: (n, t) => `${n} project${n > 1 ? "s" : ""} using ${t}`,
} : {
  toLight: "Passer en thème clair", toDark: "Passer en thème sombre",
  openMenu: "Ouvrir le menu", closeMenu: "Fermer le menu",
  project: (n) => `${n} projet${n > 1 ? "s" : ""}`,
  kinds: { all: "", pro: " professionnels", perso: " personnels", ecole: " d'école" },
  copied: "Copié", selected: "Sélectionné",
  copiedMsg: "Adresse copiée dans le presse-papiers.", selectedMsg: "Adresse sélectionnée : Ctrl+C (ou ⌘+C) pour la copier.",
  withTool: (n, t) => `${n} projet${n > 1 ? "s" : ""} avec ${t}`,
};

// ---------- Thème clair / sombre (sombre par défaut, choix mémorisé) ----------
const themeBtn = document.getElementById("theme-toggle");
const currentTheme = () => (root.dataset.theme === "light" ? "light" : "dark");
function updateThemeLabel() {
  themeBtn?.setAttribute("aria-label", currentTheme() === "dark" ? T.toLight : T.toDark);
}
updateThemeLabel();
themeBtn?.addEventListener("click", () => {
  const next = currentTheme() === "dark" ? "light" : "dark";
  if (motionOK) { root.classList.add("theme-anim"); setTimeout(() => root.classList.remove("theme-anim"), 450); }
  root.dataset.theme = next;
  try { localStorage.setItem("theme", next); } catch (e) { /* stockage indisponible : le choix vaut pour cette page */ }
  updateThemeLabel();
});

// ---------- Menu mobile ----------
const topbar = document.querySelector(".topbar");
const navToggle = document.querySelector(".nav-toggle");
const nav = document.querySelector(".mainnav");
// Le menu ne se replie que si ce script tourne : sinon la ligne de liens reste visible.
if (topbar && navToggle && nav) document.documentElement.classList.add("nav-ready");
function setMenu(open, focusBack) {
  if (!topbar || !navToggle) return;
  topbar.classList.toggle("open", open);
  navToggle.setAttribute("aria-expanded", String(open));
  navToggle.setAttribute("aria-label", open ? T.closeMenu : T.openMenu);
  if (!open && focusBack) navToggle.focus();
  if (open) nav?.querySelector("a")?.focus({ preventScroll: true });
}
navToggle?.addEventListener("click", () => setMenu(!topbar.classList.contains("open")));
nav?.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && topbar?.classList.contains("open")) setMenu(false, true); });
document.addEventListener("click", (e) => { if (topbar?.classList.contains("open") && !topbar.contains(e.target)) setMenu(false); });
matchMedia("(min-width: 1024px)").addEventListener?.("change", (m) => { if (m.matches) setMenu(false); });

// ---------- Barre de progression + bouton retour en haut ----------
const bar = document.getElementById("progress-bar");
const toTop = document.getElementById("to-top");
let ticking = false;
function onScroll() {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const ratio = max > 0 ? Math.min(1, window.scrollY / max) : 0;
  if (bar) bar.style.transform = `scaleX(${ratio})`;
  if (toTop) toTop.hidden = window.scrollY < 700;
  ticking = false;
}
window.addEventListener("scroll", () => {
  if (!ticking) { requestAnimationFrame(onScroll); ticking = true; }
}, { passive: true });
onScroll();

// ---------- Section active dans la navigation ----------
const navLinks = [...document.querySelectorAll(".mainnav a")]
  .filter((a) => (a.getAttribute("href") || "").startsWith("#"));
const sections = navLinks
  .map((a) => document.querySelector(a.getAttribute("href")))
  .filter(Boolean);

function setActive(id) {
  navLinks.forEach((a) => {
    if (a.getAttribute("href") === `#${id}`) a.setAttribute("aria-current", "true");
    else a.removeAttribute("aria-current");
  });
}
// En bas de page, la dernière section (souvent courte) ne peut pas atteindre la bande observée
const atBottom = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40;
if ("IntersectionObserver" in window && sections.length) {
  const visible = new Map();
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => visible.set(e.target.id, e.isIntersecting));
    if (atBottom()) return setActive(sections[sections.length - 1].id);
    const first = sections.find((s) => visible.get(s.id));
    if (first) setActive(first.id);
    else if (window.scrollY < sections[0].offsetTop - 200) setActive("");
  }, { rootMargin: !document.querySelector(".tour") ? "-35% 0px -55% 0px"
    : matchMedia("(max-width: 899px)").matches ? "-56% 0px -38% 0px" : "-45% 0px -45% 0px" }); // visite : même repère que la baie
  sections.forEach((s) => io.observe(s));
  window.addEventListener("scroll", () => {
    if (atBottom()) setActive(sections[sections.length - 1].id);
  }, { passive: true });
}

// ---------- Filtre des projets ----------
const filters = [...document.querySelectorAll(".filter")];
const projects = [...document.querySelectorAll("main [data-kind]")];
const count = document.getElementById("filter-count");
const resetBtn = document.getElementById("filter-reset");
// Compteur calculé au chargement : il reste juste quand on ajoute un projet
if (count && projects.length) count.textContent = T.project(projects.length);

// Grille à deux colonnes : une dernière carte seule prend toute la largeur
function balanceGrid() {
  document.querySelectorAll(".project-grid").forEach((grid) => {
    const shown = [...grid.children].filter((c) => !c.hidden);
    [...grid.children].forEach((c) => c.classList.remove("span-all"));
    if (shown.length % 2 === 1) shown[shown.length - 1].classList.add("span-all");
  });
}
balanceGrid();

// Affiche une sélection de projets, avec une courte entrée animée des cartes
function showProjects(test) {
  let n = 0;
  projects.forEach((p) => {
    const show = test(p);
    const was = !p.hidden;
    p.hidden = !show;
    p.classList.remove("enter");
    if (show) {
      n++;
      if (motionOK && !was) { void p.offsetWidth; p.classList.add("enter"); }
      p.classList.remove("reveal"); // une carte affichée par un filtre n'attend pas l'apparition au défilement
    }
  });
  balanceGrid();
  return n;
}

filters.forEach((btn) => btn.addEventListener("click", () => {
  const f = btn.dataset.filter;
  filters.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
  const n = showProjects((p) => f === "all" || p.dataset.kind === f);
  if (count) count.textContent = T.project(n) + (T.kinds[f] || "");
  if (resetBtn) resetBtn.hidden = true;
}));

// ---------- Compétences : un outil affiche les projets où il a servi ----------
const projectsSection = document.getElementById("projets") || document.getElementById("projects");
document.querySelectorAll(".chip-link").forEach((chip) => chip.addEventListener("click", () => {
  const ids = chip.dataset.projects.split(" ");
  const label = chip.firstChild.textContent.trim();
  const n = showProjects((p) => ids.includes(p.dataset.id));
  filters.forEach((b) => b.setAttribute("aria-pressed", "false"));
  if (count) count.textContent = T.withTool(n, label);
  if (resetBtn) resetBtn.hidden = false;
  projectsSection?.scrollIntoView({ behavior: motionOK ? "smooth" : "auto" });
}));
resetBtn?.addEventListener("click", () => {
  document.querySelector('.filter[data-filter="all"]')?.click();
  resetBtn.hidden = true;
});

// Frise du projet principal : ouverte sur écran large, à côté du texte
document.querySelectorAll("details.runlog-more").forEach((d) => { d.open = matchMedia("(min-width: 960px)").matches; });

// ---------- Copie de l'adresse e-mail, avec confirmation lue par les lecteurs d'écran ----------
const email = document.getElementById("email");
const copyStatus = document.getElementById("copy-status");
async function copyEmail(btn, label) {
  try {
    await navigator.clipboard.writeText(email.textContent.trim());
    btn.textContent = T.copied; btn.classList.add("done");
    if (copyStatus) copyStatus.textContent = T.copiedMsg;
  } catch {
    // Repli : sélectionne l'adresse pour une copie manuelle
    const range = document.createRange();
    range.selectNodeContents(email);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    btn.textContent = T.selected;
    if (copyStatus) copyStatus.textContent = T.selectedMsg;
  }
  setTimeout(() => {
    btn.textContent = label; btn.classList.remove("done");
    if (copyStatus) copyStatus.textContent = "";
  }, 4000);
}
if (email) {
  document.querySelectorAll("#copy-email, [data-copy-email]").forEach((btn) => {
    const label = btn.textContent;
    btn.addEventListener("click", () => copyEmail(btn, label));
  });
}

// ---------- Menu « Écrire un e-mail » : fermeture au clic extérieur et sur Échap ----------
document.querySelectorAll(".mail-menu").forEach((menu) => {
  document.addEventListener("click", (e) => { if (menu.open && !menu.contains(e.target)) menu.open = false; });
  menu.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menu.open) { menu.open = false; menu.querySelector("summary").focus(); }
  });
});

// ---------- Interactions au pointeur : halo des cartes ----------
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
if (motionOK && finePointer) {
  document.querySelectorAll(".project").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    });
  });
}

// ---------- Apparition douce des blocs et compteurs des chiffres clés ----------
// Sans JavaScript, ou avec « réduire les animations », tout est affiché d'emblée.
if (motionOK && "IntersectionObserver" in window) {
  const targets = document.querySelectorAll([
    "main .section-head", "main .stats li", "main .filters", "main .project", ".exp-card", ".skills > div",
    ".edu li", ".profile", ".contact-grid", "main.case > section > *:not(.section-head)", "main.case .section-head",
  ].join(","));
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target; el.classList.add("in"); io.unobserve(el);
      // Une fois apparu, le bloc retrouve ses propres transitions (survol des cartes…)
      setTimeout(() => el.classList.remove("reveal", "in"), 900 + (parseFloat(el.style.getPropertyValue("--d")) || 0));
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  targets.forEach((el) => {
    if (el.closest(".hero")) return;
    const sibs = [...el.parentElement.children].filter((c) => c.matches?.(el.tagName));
    el.style.setProperty("--d", `${Math.min(sibs.indexOf(el), 4) * 70}ms`);
    el.classList.add("reveal");
    io.observe(el);
  });

  const counters = document.querySelectorAll("[data-count]");
  const cio = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      cio.unobserve(e.target);
      const el = e.target; const end = +el.dataset.count; const t0 = performance.now(); const dur = 1100;
      (function step(t) {
        const k = Math.min(1, (t - t0) / dur); const v = Math.round(end * (1 - Math.pow(1 - k, 3)));
        el.textContent = String(v);
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    });
  }, { threshold: 0.6 });
  counters.forEach((c) => { c.textContent = "0"; cio.observe(c); });
}
