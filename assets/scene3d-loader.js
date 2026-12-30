// Études de cas : la scène 3D n'est téléchargée qu'à l'approche du schéma, jamais avec « réduire les animations »,
// et seulement si WebGL est disponible. Le paramètre ?v= de ce fichier est reporté sur le module 3D.
const figure = document.querySelector("figure.diagram");
const webgl = () => {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); }
  catch (e) { return false; }
};
if (figure && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const io = new IntersectionObserver((entries) => {
    if (!entries[0].isIntersecting) return;
    io.disconnect();
    if (webgl()) import(new URL("scene3d.js" + new URL(import.meta.url).search, import.meta.url).href);
  }, { rootMargin: "600px 0px" });
  io.observe(figure);
}
