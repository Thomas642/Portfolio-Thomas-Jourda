#!/usr/bin/env python3
"""Génère le site de redirection publié sur l'ancienne adresse GitHub Pages.

Chaque page de thomas642.github.io/Portfolio/… renvoie vers la même page sur https://thomas-jourda.fr/
(ancre comprise). Une adresse inconnue renvoie vers la page correspondante du nouveau domaine.
Usage : python3 tools/make_redirects.py DOSSIER_DE_SORTIE
"""
import html
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NEW = "https://thomas-jourda.fr/"
SITE = ["index.html", "404.html", "cv.html", "visite.html", "mentions-legales.html", "en", "projets"]

TEMPLATE = """<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Thomas Jourda · nouvelle adresse</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="{url}">
<meta http-equiv="refresh" content="0; url={url}">
<script>location.replace({js} + location.hash);</script>
</head>
<body>
<p>Le portfolio a déménagé : <a href="{url}">{url}</a></p>
<p lang="en">The portfolio has moved: <a href="{url}">{url}</a></p>
</body>
</html>
"""

# Adresse inconnue : même chemin sur le nouveau domaine, sans le préfixe /Portfolio/
NOT_FOUND = """<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>Thomas Jourda · nouvelle adresse</title>
<meta name="robots" content="noindex">
<script>location.replace("https://thomas-jourda.fr" + location.pathname.replace(/^\\/Portfolio/, "") + location.search + location.hash);</script>
</head>
<body><p>Le portfolio a déménagé : <a href="https://thomas-jourda.fr/">https://thomas-jourda.fr/</a></p></body>
</html>
"""


def main(out):
    out = Path(out)
    pages = []
    for entry in SITE:
        path = ROOT / entry
        pages += [path] if path.is_file() else sorted(path.rglob("*.html"))
    for page in pages:
        rel = page.relative_to(ROOT).as_posix()
        if rel == "404.html":
            continue
        target = NEW + (rel[: -len("index.html")] if rel.endswith("index.html") else rel)
        dest = out / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(TEMPLATE.format(url=html.escape(target), js='"' + target + '"'), encoding="utf-8")
    (out / "404.html").write_text(NOT_FOUND, encoding="utf-8")
    print(f"{len(pages)} pages de redirection dans {out}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "_redirect")
