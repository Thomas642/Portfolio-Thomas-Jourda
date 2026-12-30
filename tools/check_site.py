#!/usr/bin/env python3
"""Vérifications automatiques du site statique (Python standard, sans dépendance).

Contrôle : liens et ressources internes, ancres (#fragment), titre, description,
canonical, paires FR/EN (hreflang), sitemap, nombre de projets affiché,
formules périmées, chiffres identiques entre pages FR et EN, absence de script intégré (CSP),
absence de numéro de téléphone dans les pages et les PDF publiés,
et PDF du CV identiques à la vue recruteur (PDF : seulement si le module pypdf est installé, comme dans le workflow GitHub).
Usage : python3 tools/check_site.py  (code de sortie 1 en cas de problème)
"""
import html
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, unquote

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://thomas-jourda.fr/"
SKIP_DIRS = {"src", "tools", "node_modules", ".git", ".github"}
PHONE = re.compile(r"(?:\+33\s?|\b0)[1-9](?:[\s.-]?\d{2}){4}\b")

# Formules remplacées : elles ne doivent réapparaître nulle part (pages et sources 3D).
OUTDATED = [
    (re.compile(r"43\s?min(?:utes)?\s+(?:au lieu de|instead of)\s+210", re.I), "43 min au lieu de 210 : écrire 28 min de technicien (43 min au total)"),
    (re.compile(r"sans (?:arrêter|interrompre) la production|without (?:stopping|interrupting) production", re.I), "la bascule a eu lieu pendant la fermeture de la production"),
    (re.compile(r"au lieu d'environ 30|instead of about 30", re.I), "ancienne formule du déploiement"),
]
# Vue recruteur → PDF qui doit en reprendre le texte
CV_PDFS = [("cv.html", "assets/cv/thomas-jourda-cv.pdf"), ("en/resume.html", "assets/cv/thomas-jourda-resume-en.pdf")]
# Chiffres comparés entre une page et sa traduction : durées, pourcentages, milliers.
FIGURE = re.compile(r"(\d+(?:[.,]\d+)?)(?:\s|-)?(min(?:utes?)?\b|%|k\b)")


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids, self.links, self.meta, self.alternates = set(), [], {}, {}
        self.canonical = None
        self.title = ""
        self._in_title = False
        self.projects = 0
        self._count_open = False
        self.count_text = ""

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            self.ids.add(a["id"])
        if tag == "a" and "name" in a:
            self.ids.add(a["name"])
        for key in ("href", "src"):
            if a.get(key) and not (tag == "link" and a.get("rel") in ("canonical", "alternate")):
                self.links.append(a[key])
        if tag == "link" and a.get("rel") == "canonical":
            self.canonical = a.get("href")
        if tag == "link" and a.get("rel") == "alternate" and a.get("hreflang"):
            self.alternates[a["hreflang"]] = a.get("href")
        if tag == "meta" and a.get("name"):
            self.meta[a["name"]] = a.get("content", "")
        if tag == "title":
            self._in_title = True
        if tag == "article" and "project" in (a.get("class") or "").split():
            self.projects += 1
        if a.get("id") == "filter-count":
            self._count_open = True

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False
        if tag == "p":
            self._count_open = False

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        if self._count_open:
            self.count_text += data


def html_files():
    for p in sorted(ROOT.rglob("*.html")):
        if not SKIP_DIRS.intersection(p.relative_to(ROOT).parts):
            yield p


def visible_text(source):
    source = re.sub(r"<(script|svg|style)\b.*?</\1>", " ", source, flags=re.S)
    text = html.unescape(re.sub(r"<[^>]+>", " ", source))
    return text.replace("\u202f", " ").replace("\xa0", " ")


def figures(source):
    found = set()
    for number, unit in FIGURE.findall(visible_text(source)):
        found.add(number.replace(",", ".") + ("min" if unit.startswith("min") else unit))
    return found


def url_to_file(url):
    """Adresse publique du site → fichier local (ou None si hors site)."""
    if not url.startswith(BASE):
        return None
    rel = unquote(urlsplit(url).path[1:])
    target = ROOT / rel
    return target / "index.html" if rel == "" or rel.endswith("/") else target


def main():
    problems = []
    pages = {}
    for f in html_files():
        p = Page()
        p.feed(f.read_text(encoding="utf-8"))
        pages[f] = p

    for f, p in pages.items():
        rel = f.relative_to(ROOT).as_posix()
        noindex = "noindex" in p.meta.get("robots", "")
        if not p.title.strip():
            problems.append(f"{rel} : <title> manquant")
        if not p.meta.get("description", "").strip():
            problems.append(f"{rel} : meta description manquante")
        if not noindex:
            if not p.canonical:
                problems.append(f"{rel} : canonical manquant")
            elif url_to_file(p.canonical) != f:
                problems.append(f"{rel} : canonical {p.canonical} ne désigne pas cette page")
            for lang, href in p.alternates.items():
                target = url_to_file(href or "")
                if target is None or not target.is_file():
                    problems.append(f"{rel} : hreflang {lang} → {href} introuvable")
                elif lang != "x-default" and f not in [url_to_file(h) for h in pages.get(target, Page()).alternates.values()]:
                    problems.append(f"{rel} : la page {lang} ne renvoie pas vers cette page")

        for link in p.links:
            parts = urlsplit(link)
            if parts.scheme or link.startswith("//"):
                continue  # mailto:, https:, data: … : hors périmètre
            if parts.path.startswith("/"):
                target = ROOT / unquote(parts.path[1:])  # site servi à la racine du domaine
            elif parts.path:
                target = (f.parent / unquote(parts.path)).resolve()
            else:
                target = f
            if target.is_dir():
                target = target / "index.html"
            if not target.exists():
                problems.append(f"{rel} : lien cassé → {link}")
                continue
            if parts.fragment and target.suffix == ".html":
                ids = pages[target].ids if target in pages else set()
                if parts.fragment not in ids:
                    problems.append(f"{rel} : ancre #{parts.fragment} absente de {target.relative_to(ROOT).as_posix()}")

        if p.count_text:
            m = re.search(r"\d+", p.count_text)
            if not m or int(m.group()) != p.projects:
                problems.append(f"{rel} : le compteur indique « {p.count_text.strip()} » pour {p.projects} cartes")

        text = f.read_text(encoding="utf-8")
        # CSP sans 'unsafe-inline' pour les scripts : aucun script intégré ni attribut on…="" dans les pages
        for m in re.finditer(r"<script\b(?![^>]*\bsrc=)[^>]*>", text):
            problems.append(f"{rel} : script intégré au HTML (bloqué par la CSP) : {m.group()[:50]}")
        for m in re.finditer(r"\son[a-z]+\s*=\s*[\"']", text):
            handler = m.group().strip().split("=")[0]
            problems.append(f"{rel} : attribut {handler} (bloqué par la CSP)")
        if PHONE.search(re.sub(r"<script.*?</script>|<svg.*?</svg>", "", text, flags=re.S)):
            problems.append(f"{rel} : un numéro de téléphone semble présent")

        en = p.alternates.get("en")
        if not noindex and p.alternates.get("fr") and url_to_file(p.alternates["fr"]) == f and en:
            other = url_to_file(en)
            if other and other.is_file() and other != f:
                mine, theirs = figures(text), figures(other.read_text(encoding="utf-8"))
                if mine != theirs:
                    problems.append(f"{rel} / {other.relative_to(ROOT).as_posix()} : chiffres différents "
                                    f"(FR seul : {sorted(mine - theirs)}, EN seul : {sorted(theirs - mine)})")

    sources = list(pages) + sorted((ROOT / "src").glob("*.js"))
    for f in sources:
        text = f.read_text(encoding="utf-8")
        for pattern, hint in OUTDATED:
            for m in pattern.finditer(text):
                problems.append(f"{f.relative_to(ROOT).as_posix()} : formule périmée « {m.group()} » ({hint})")

    try:
        from pypdf import PdfReader
    except ImportError:
        print("(pypdf absent : PDF non contrôlés)")
    else:
        for pdf in sorted(ROOT.rglob("*.pdf")):
            if SKIP_DIRS.intersection(pdf.relative_to(ROOT).parts):
                continue
            content = " ".join(page.extract_text() or "" for page in PdfReader(pdf).pages)
            if PHONE.search(content):
                problems.append(f"{pdf.relative_to(ROOT).as_posix()} : un numéro de téléphone semble présent")

        # Le PDF du CV doit reprendre chaque bloc de texte de la vue recruteur correspondante
        def squash(t):
            return re.sub(r"[^0-9a-zà-ÿ+%]", "", t.lower().replace("\ufb01", "fi").replace("\ufb02", "fl"))
        for page_html, pdf_name in CV_PDFS:
            source = (ROOT / page_html).read_text(encoding="utf-8")
            main_part = source[source.find("<main"):source.find("</main>")]
            main_part = re.sub(r"<(script|svg|style)\b.*?</\1>", "", main_part, flags=re.S)
            blocks = [html.unescape(re.sub(r"<[^>]+>", " ", b)).strip()
                      for b in re.findall(r"<(?:p|li|h1|h2|h3|dd|dt)\b[^>]*>(.*?)</(?:p|li|h1|h2|h3|dd|dt)>", main_part, flags=re.S)]
            pdf_text = squash(" ".join(pg.extract_text() or "" for pg in PdfReader(ROOT / pdf_name).pages))
            for b in blocks:
                if b and squash(b) not in pdf_text:
                    problems.append(f"{pdf_name} : ne correspond plus à {page_html} (à régénérer) — « {b[:60]} »")

    sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
    for loc in re.findall(r"<loc>(.*?)</loc>", sitemap):
        target = url_to_file(loc)
        if target is None or not target.is_file():
            problems.append(f"sitemap.xml : {loc} introuvable")
        elif "noindex" in pages[target].meta.get("robots", ""):
            problems.append(f"sitemap.xml : {loc} est en noindex")

    for p in problems:
        print("✗", p)
    print(f"{len(pages)} pages vérifiées, {len(problems)} problème(s).")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
