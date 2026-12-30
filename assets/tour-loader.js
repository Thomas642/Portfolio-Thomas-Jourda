// Visite guidée : la baie 3D est chargée une fois la page affichée et le navigateur inactif,
// jamais avec « réduire les animations », et seulement si WebGL est disponible (sinon l'illustration reste).
// Le paramètre ?v= de ce fichier est reporté sur le module 3D.
const webgl = () => {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); }
  catch (e) { return false; }
};
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const go = () => { if (webgl()) import(new URL("rack3d.js" + new URL(import.meta.url).search, import.meta.url).href); };
  const idle = () => ("requestIdleCallback" in window ? requestIdleCallback(go, { timeout: 2000 }) : setTimeout(go, 200));
  document.readyState === "complete" ? idle() : addEventListener("load", idle, { once: true });
}
