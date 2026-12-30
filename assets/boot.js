// Initialisation commune, chargée dans <head> avant l'affichage (remplace l'ancien script intégré au HTML,
// pour une CSP sans 'unsafe-inline') :
// - thème mémorisé (sombre par défaut), posé avant le premier rendu pour éviter un éclair de couleur ;
// - classe « js » : le menu mobile se replie ; si main.js ne s'est pas exécuté au chargement, on la retire
//   pour que la ligne de liens reste visible ;
// - boutons d'impression (vue recruteur) : attribut data-print.
(function (d) {
  var t;
  try { t = localStorage.getItem("theme"); } catch (e) {}
  d.dataset.theme = t === "light" ? "light" : "dark";
  d.classList.add("js");
  addEventListener("load", function () { d.classList.contains("nav-ready") || d.classList.remove("js"); });
  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest("[data-print]")) window.print();
  });
})(document.documentElement);
