"""
Construit le rapport : epic9_rapport/rapport.md → build/rapport.html → build/rapport.pdf.

Pandoc n'est pas installé sur nos machines : ce script convertit lui-même le Markdown
(le sous-ensemble employé par le rapport : titres, paragraphes, listes, tableaux,
blocs de code, citations, images, gras, italique, code), ajoute la page de garde, puis
fait imprimer la page en PDF par Chrome (ou Edge), sans en-tête ni pied ajoutés par le
navigateur. Les figures sont incluses dans le HTML : le fichier se suffit à lui-même.

Lancement, depuis la racine du projet :

    python epic9_rapport/mesures.py      (les chiffres et les figures, une fois)
    python epic9_rapport/construire.py

Sous WSL, le script appelle le Chrome de Windows.
"""

import base64
import html
import re
import shutil
import subprocess
import sys
from pathlib import Path

DOSSIER = Path(__file__).resolve().parent
SOURCE = DOSSIER / "rapport.md"
BUILD = DOSSIER / "build"
NAVIGATEURS = [
    "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe",
    "/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "google-chrome",
    "chromium",
]


# Texte en ligne


def en_ligne(texte):
    """Gras, italique, code, liens et notes en ligne. Les balises HTML écrites dans le
    Markdown (<sub>, <sup>, <br>) passent telles quelles ; un « < » isolé est échappé."""
    morceaux = re.split(r"(`[^`]+`)", texte)
    resultat = []
    for morceau in morceaux:
        if morceau.startswith("`") and morceau.endswith("`") and len(morceau) > 1:
            resultat.append("<code>" + html.escape(morceau[1:-1]) + "</code>")
            continue
        morceau = morceau.replace("&", "&amp;")
        morceau = re.sub(r"&amp;(#?\w+;)", r"&\1", morceau)
        morceau = re.sub(r"<(?![a-zA-Z/!])", "&lt;", morceau)
        morceau = re.sub(r"(?<![a-zA-Z\"'/])>", "&gt;", morceau)
        morceau = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", morceau)
        morceau = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", morceau)
        morceau = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r'<a href="\2">\1</a>', morceau)
        morceau = re.sub(r"&lt;(https?://[^\s]+?)&gt;", r'<a href="\1">\1</a>', morceau)
        resultat.append(morceau)
    return "".join(resultat)


# Figures


def figure(chemin, legende, numero, largeur):
    fichier = DOSSIER / chemin
    if fichier.suffix == ".svg":
        contenu = fichier.read_text(encoding="utf-8")
        image = '<div class="svg">' + contenu + "</div>"
    else:
        donnees = base64.b64encode(fichier.read_bytes()).decode()
        image = f'<img src="data:image/png;base64,{donnees}" alt="{html.escape(legende)}">'
    style = f' style="width:{largeur}"' if largeur else ""
    return (f'<figure{style}>{image}<figcaption><strong>Figure {numero}.</strong> '
            f"{en_ligne(legende)}</figcaption></figure>")


# Blocs


def lire_tableau(lignes):
    def cellules(ligne):
        return [c.strip() for c in ligne.strip().strip("|").split("|")]

    entete = cellules(lignes[0])
    alignements = []
    for c in cellules(lignes[1]):
        if c.startswith(":") and c.endswith(":"):
            alignements.append("center")
        elif c.endswith(":"):
            alignements.append("right")
        else:
            alignements.append("left")
    morceaux = ["<table><thead><tr>"]
    for numero, c in enumerate(entete):
        morceaux.append(f'<th style="text-align:{alignements[numero]}">{en_ligne(c)}</th>')
    morceaux.append("</tr></thead><tbody>")
    for ligne in lignes[2:]:
        morceaux.append("<tr>")
        for numero, c in enumerate(cellules(ligne)):
            alignement = alignements[numero] if numero < len(alignements) else "left"
            morceaux.append(f'<td style="text-align:{alignement}">{en_ligne(c)}</td>')
        morceaux.append("</tr>")
    morceaux.append("</tbody></table>")
    return "".join(morceaux)


def lire_liste(lignes, ordonnee):
    """Une liste, avec des sous-listes indentées de 2 espaces ou plus."""
    balise = "ol" if ordonnee else "ul"
    morceaux = [f"<{balise}>"]
    numero = 0
    while numero < len(lignes):
        ligne = lignes[numero]
        texte = re.sub(r"^\s*(?:[-*]|\d+\.)\s+", "", ligne)
        sous = []
        numero = numero + 1
        while numero < len(lignes) and re.match(r"^\s{2,}", lignes[numero]):
            sous.append(lignes[numero][2:] if lignes[numero].startswith("  ") else lignes[numero])
            numero = numero + 1
        # Une ligne de suite (sans puce) prolonge le texte de l'élément.
        suite = [s for s in sous if not re.match(r"^\s*(?:[-*]|\d+\.)\s+", s)]
        puces = [s for s in sous if re.match(r"^\s*(?:[-*]|\d+\.)\s+", s)]
        contenu = en_ligne(" ".join([texte] + [s.strip() for s in suite]))
        if puces:
            contenu = contenu + lire_liste(puces, bool(re.match(r"^\s*\d+\.", puces[0])))
        morceaux.append("<li>" + contenu + "</li>")
    morceaux.append(f"</{balise}>")
    return "".join(morceaux)


def identifiant(texte):
    texte = re.sub(r"<[^>]+>", "", texte).lower()
    return re.sub(r"[^a-z0-9àâçéèêëîïôûùüÿœ]+", "-", texte).strip("-")


def convertir(markdown):
    """Renvoie (corps HTML, liste des titres pour la table des matières)."""
    lignes = markdown.split("\n")
    morceaux = []
    titres = []
    numero_de_figure = 0
    i = 0
    while i < len(lignes):
        ligne = lignes[i]
        if ligne.strip() == "":
            i = i + 1
            continue
        if ligne.strip() == "<!-- saut de page -->":
            morceaux.append('<div class="saut"></div>')
            i = i + 1
            continue
        if ligne.startswith("<!--"):
            while "-->" not in lignes[i]:
                i = i + 1
            i = i + 1
            continue
        if ligne.startswith("```"):
            bloc = []
            i = i + 1
            while not lignes[i].startswith("```"):
                bloc.append(lignes[i])
                i = i + 1
            i = i + 1
            morceaux.append("<pre><code>" + html.escape("\n".join(bloc)) + "</code></pre>")
            continue
        if ligne.startswith("$$"):
            formule = ligne[2:].strip()
            if formule.endswith("$$"):
                formule = formule[:-2]
            morceaux.append('<p class="formule">' + en_ligne(formule.strip()) + "</p>")
            i = i + 1
            continue
        titre = re.match(r"^(#{1,4})\s+(.*)$", ligne)
        if titre:
            niveau = len(titre.group(1))
            texte = en_ligne(titre.group(2))
            ancre = identifiant(titre.group(2))
            if niveau <= 3:
                titres.append((niveau, texte, ancre))
            morceaux.append(f'<h{niveau} id="{ancre}">{texte}</h{niveau}>')
            i = i + 1
            continue
        image = re.match(r"^!\[(.*)\]\(([^)\s]+)(?:\s+(\S+))?\)\s*$", ligne)
        if image:
            numero_de_figure = numero_de_figure + 1
            morceaux.append(figure(image.group(2), image.group(1), numero_de_figure,
                                   image.group(3)))
            i = i + 1
            continue
        if ligne.startswith("|"):
            bloc = []
            while i < len(lignes) and lignes[i].startswith("|"):
                bloc.append(lignes[i])
                i = i + 1
            legende = ""
            if i + 1 < len(lignes) and lignes[i].strip() == "" and \
                    lignes[i + 1].startswith("Table :"):
                legende = lignes[i + 1][len("Table :"):].strip()
                i = i + 2
            tableau = lire_tableau(bloc)
            if legende:
                tableau = tableau.replace(
                    "<table>", f'<table><caption>{en_ligne(legende)}</caption>', 1)
            morceaux.append(tableau)
            continue
        if ligne.startswith(">"):
            bloc = []
            while i < len(lignes) and lignes[i].startswith(">"):
                bloc.append(lignes[i][1:].strip())
                i = i + 1
            morceaux.append("<blockquote><p>" + en_ligne(" ".join(bloc)) + "</p></blockquote>")
            continue
        if re.match(r"^(?:[-*]|\d+\.)\s+", ligne):
            ordonnee = bool(re.match(r"^\d+\.", ligne))
            bloc = []
            while i < len(lignes) and lignes[i].strip() != "" and \
                    (re.match(r"^(?:[-*]|\d+\.)\s+", lignes[i]) or lignes[i].startswith(" ")):
                bloc.append(lignes[i])
                i = i + 1
            morceaux.append(lire_liste(bloc, ordonnee))
            continue
        paragraphe = []
        while i < len(lignes) and lignes[i].strip() != "" and not re.match(
                r"^(#{1,4}\s|```|\||>|!\[|\$\$|(?:[-*]|\d+\.)\s+|<!--)", lignes[i]):
            paragraphe.append(lignes[i].strip())
            i = i + 1
        morceaux.append("<p>" + en_ligne(" ".join(paragraphe)) + "</p>")
    return "\n".join(morceaux), titres


# Page de garde et assemblage


def lire_entete(markdown):
    """Le bloc d'en-tête du rapport, entre deux lignes « --- » : clé : valeur."""
    entete = {}
    if markdown.startswith("---"):
        fin = markdown.index("\n---", 3)
        for ligne in markdown[3:fin].strip().split("\n"):
            cle, valeur = ligne.split(":", 1)
            entete[cle.strip()] = valeur.strip()
        markdown = markdown[fin + 4:]
    return entete, markdown


def page_de_garde(entete):
    def champ(cle):
        return en_ligne(entete.get(cle, ""))

    return f"""
<section class="garde">
  <div class="garde-haut">
    <p>{champ("auteurs")}</p>
    <p>{champ("cours")}</p>
    <p>{champ("numero_du_cours")}</p>
  </div>
  <div class="garde-titre">
    <h1>{champ("titre")}</h1>
    <p class="sous-titre">{champ("sous_titre")}</p>
  </div>
  <div class="garde-prof">
    <p>Travail présenté à</p>
    <p class="prof">{champ("professeur")}</p>
  </div>
  <div class="garde-bas">
    <p>{champ("departement")}</p>
    <p>{champ("etablissement")}</p>
    <p>{champ("date")}</p>
  </div>
</section>"""


def table_des_matieres(titres):
    lignes = ['<nav class="tdm"><h2 class="sans-numero">Table des matières</h2><ul>']
    for niveau, texte, ancre in titres:
        if niveau in (2, 3) and "Table des matières" not in texte:
            lignes.append(f'<li class="n{niveau}"><a href="#{ancre}">{texte}</a></li>')
    lignes.append("</ul></nav>")
    return "\n".join(lignes)


STYLE = """
@page { size: A4; margin: 2.2cm 2.2cm 2.4cm 2.2cm;
        @bottom-center { content: counter(page); font: 10pt "Times New Roman", serif; } }
@page :first { @bottom-center { content: none; } }
* { box-sizing: border-box; }
body { font-family: "Times New Roman", Times, serif; font-size: 11.5pt; line-height: 1.45;
       color: #111; text-align: justify; hyphens: auto; margin: 0; }
.garde { height: 25.1cm; display: flex; flex-direction: column; justify-content: space-between;
         text-align: center; break-after: page; padding: 0.6cm 0 0.4cm; }
.garde p { margin: 0.35em 0; text-transform: uppercase; font-size: 11.5pt; }
.garde h1 { font-size: 21pt; text-transform: uppercase; margin: 0 0 0.6em; line-height: 1.25;
            font-weight: bold; }
.garde .sous-titre { text-transform: none; font-size: 14pt; font-weight: bold; }
.garde .prof { font-weight: bold; font-size: 13pt; }
.garde-prof p:first-child { text-transform: none; }
h1 { font-size: 17pt; }
h2 { font-size: 15pt; margin: 1.4em 0 0.5em; break-after: avoid; border-bottom: 1px solid #999;
     padding-bottom: 0.15em; }
h2.chapitre { break-before: page; }
h3 { font-size: 12.5pt; margin: 1.1em 0 0.4em; break-after: avoid; }
h4 { font-size: 11.5pt; margin: 0.9em 0 0.3em; font-style: italic; break-after: avoid; }
p { margin: 0.45em 0; orphans: 3; widows: 3; }
a { color: #0d2c7a; text-decoration: none; }
ul, ol { margin: 0.35em 0 0.5em; padding-left: 1.6em; }
li { margin: 0.18em 0; }
code { font-family: Consolas, "Courier New", monospace; font-size: 9.5pt; background: #f2f2f2;
       padding: 0 0.2em; border-radius: 2px; }
pre { background: #f5f5f5; border: 1px solid #ccc; padding: 0.6em 0.8em; font-size: 9pt;
      line-height: 1.3; white-space: pre-wrap; break-inside: avoid; text-align: left; }
pre code { background: none; padding: 0; }
table { border-collapse: collapse; margin: 0.8em auto; font-size: 10pt; break-inside: avoid;
        text-align: left; }
caption { caption-side: bottom; font-size: 10pt; padding-top: 0.4em; font-style: italic; }
th, td { border: 1px solid #888; padding: 0.22em 0.5em; vertical-align: top; }
th { background: #ececec; }
td[style*="right"], td[style*="center"] { white-space: nowrap; }
figure { margin: 1em auto; text-align: center; break-inside: avoid; }
figure img, figure .svg svg { max-width: 100%; height: auto; display: block; margin: 0 auto;
                              max-height: 11cm; }
figure img { border: 1px solid #bbb; }
figcaption { font-size: 10pt; margin-top: 0.4em; font-style: italic; text-align: center; }
figcaption strong { font-style: normal; }
blockquote { margin: 0.7em 1.2em; padding: 0.3em 0.8em; border-left: 3px solid #999;
             background: #fafafa; }
.formule { text-align: center; font-style: italic; margin: 0.8em 0; font-size: 12pt; }
.saut { break-after: page; }
.tdm { break-after: page; }
.tdm ul { list-style: none; padding-left: 0; }
.tdm li.n2 { font-weight: bold; margin-top: 0.45em; }
.tdm li.n3 { padding-left: 1.6em; font-size: 10.5pt; }
mark { background: #fff59d; }
"""


def construire():
    markdown = SOURCE.read_text(encoding="utf-8")
    entete, markdown = lire_entete(markdown)
    corps, titres = convertir(markdown)
    # Chaque partie numérotée (« ## 1. … ») commence une nouvelle page.
    corps = re.sub(r'<h2 id="(\d)', r'<h2 class="chapitre" id="\1', corps)
    document = f"""<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8">
<title>{html.escape(re.sub(r"<[^>]+>", "", entete.get("titre", "Rapport")))}</title>
<style>{STYLE}</style></head>
<body>
{page_de_garde(entete)}
{table_des_matieres(titres)}
{corps}
</body></html>"""
    BUILD.mkdir(exist_ok=True)
    page = BUILD / "rapport.html"
    page.write_text(document, encoding="utf-8")
    print("écrit :", page)
    imprimer(page, BUILD / "rapport.pdf")


def chemin_windows(chemin):
    """/mnt/c/… → C:\\… pour un navigateur Windows lancé depuis WSL."""
    texte = str(chemin)
    if texte.startswith("/mnt/") and len(texte) > 6:
        return texte[5].upper() + ":\\" + texte[7:].replace("/", "\\")
    return texte


def imprimer(page, pdf):
    navigateur = None
    for candidat in NAVIGATEURS:
        if Path(candidat).exists() or shutil.which(candidat):
            navigateur = candidat
            break
    if navigateur is None:
        print("Aucun Chrome ni Edge trouvé : ouvrez", page, "et imprimez-la en PDF.")
        return
    windows = navigateur.startswith("/mnt/")
    source = chemin_windows(page) if windows else str(page)
    sortie = chemin_windows(pdf) if windows else str(pdf)
    adresse = "file:///" + source.replace("\\", "/").lstrip("/")
    subprocess.run(
        [navigateur, "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
         "--print-to-pdf=" + sortie, adresse],
        check=True, capture_output=True, timeout=180,
    )
    print("écrit :", pdf)


if __name__ == "__main__":
    construire()
    sys.exit(0)
