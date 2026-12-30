// Page 404 : une adresse demandée sous /en/ affiche la page en anglais.
if (/^\/en(\/|$)/.test(location.pathname)) {
  document.documentElement.lang = "en";
  document.title = "Page not found · Thomas Jourda";
  document.querySelectorAll("[data-en]").forEach(function (el) { el.textContent = el.dataset.en; });
  document.querySelectorAll("[data-en-href]").forEach(function (el) { el.href = el.dataset.enHref; });
  document.querySelectorAll("[data-en-lang]").forEach(function (el) { el.lang = el.dataset.enLang; });
  document.querySelectorAll("[data-en-label]").forEach(function (el) { el.setAttribute("aria-label", el.dataset.enLabel); });
  document.querySelectorAll("[data-en-hide]").forEach(function (el) { el.hidden = true; });
}
