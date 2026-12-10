"""
Graphe des propriétés (partie 4 de la consigne, epic 8) : calcule et vérifie les réponses
rédigées dans le rapport (partie 6), et dessine ses figures.

La partie 4 est un exercice de réflexion : les réponses sont rédigées et démontrées dans
le rapport. Ce script ne livre aucun algorithme ; il sert à vérifier sur le fichier ce qui
est affirmé, avec networkx (décision de l'utilisateur, 2026-11-26). Il n'entre ni dans le
moteur ni dans l'application.

Il lit  epic8_proprietes/donnees/proprietaires.json
et écrit epic9_rapport/resultats/proprietes.json (les chiffres cités dans le rapport)
         epic9_rapport/figures/gp.svg, gp_oriente.svg, gp_reduit.svg

Lancement, depuis la racine du projet :

    python epic8_proprietes/analyse.py
"""

import json
from itertools import combinations
from math import comb
from pathlib import Path

import networkx

RACINE = Path(__file__).resolve().parent.parent
DONNEES = RACINE / "epic8_proprietes" / "donnees" / "proprietaires.json"
SORTIE = RACINE / "epic9_rapport" / "resultats" / "proprietes.json"
FIGURES = RACINE / "epic9_rapport" / "figures"


# ---- Lecture et vérification du fichier ------------------------------------------------

def lire_les_parts():
    """Les parts de chaque station : {station: {propriétaire: pourcentage}}. Vérifie que
    les parts de chaque station font 100 % et que chaque propriétaire est déclaré."""
    donnees = json.loads(DONNEES.read_text(encoding="utf-8"))
    connus = {p["id"] for p in donnees["proprietaires"]}
    parts = {}
    for station in donnees["stations"]:
        total = sum(station["parts"].values())
        if total != 100:
            raise ValueError(f"les parts de la station {station['id']} font {total} %")
        for proprietaire in station["parts"]:
            if proprietaire not in connus:
                raise ValueError(f"propriétaire inconnu : {proprietaire}")
        parts[station["id"]] = station["parts"]
    return parts


def stations_de_chaque_proprietaire(parts):
    """Le portefeuille de chaque propriétaire : {propriétaire: [stations]}."""
    portefeuilles = {}
    for station, proprietaires in parts.items():
        for proprietaire in proprietaires:
            portefeuilles.setdefault(proprietaire, []).append(station)
    return portefeuilles


# ---- Les trois graphes -----------------------------------------------------------------

def graphe_des_proprietes(parts):
    """G_P : une arête entre deux stations distinctes qui ont un propriétaire en commun."""
    graphe = networkx.Graph()
    graphe.add_nodes_from(parts)
    for stations in stations_de_chaque_proprietaire(parts).values():
        graphe.add_edges_from(combinations(sorted(stations), 2))
    return graphe


def graphe_biparti(parts):
    """Le graphe biparti propriétaires–stations : une arête par part détenue."""
    graphe = networkx.Graph()
    for station, proprietaires in parts.items():
        graphe.add_node(station, cote="station")
        for proprietaire in proprietaires:
            graphe.add_node(proprietaire, cote="proprietaire")
            graphe.add_edge(proprietaire, station)
    return graphe


def majoritaire(proprietaires):
    """Le propriétaire qui détient strictement plus de 50 % de la station, ou None."""
    for proprietaire, part in proprietaires.items():
        if part > 50:
            return proprietaire
    return None


def graphe_oriente(parts):
    """G⃗_P : un arc c1 → c2 si le propriétaire majoritaire de c1 a une part dans c2
    (c1 ≠ c2)."""
    graphe = networkx.DiGraph()
    graphe.add_nodes_from(parts)
    for c1, proprietaires in parts.items():
        chef = majoritaire(proprietaires)
        for c2, autres in parts.items():
            if chef is not None and c1 != c2 and chef in autres:
                graphe.add_edge(c1, c2)
    return graphe


# ---- Les réponses aux quatre questions -------------------------------------------------

def nom_de_composante(stations):
    return "{" + ", ".join(sorted(stations)) + "}"


def analyser(parts):
    portefeuilles = stations_de_chaque_proprietaire(parts)
    gp = graphe_des_proprietes(parts)
    biparti = graphe_biparti(parts)
    oriente = graphe_oriente(parts)

    # Q1 : connexité
    composantes = [sorted(c) for c in networkx.connected_components(gp)]

    # Q2 : cliques et borne
    for stations in portefeuilles.values():
        assert all(gp.has_edge(a, b) for a, b in combinations(stations, 2))
    borne = sum(comb(len(stations), 2) for stations in portefeuilles.values())
    # les arêtes produites par plusieurs propriétaires (comptées plusieurs fois dans la borne)
    doublons = {}
    for proprietaire, stations in portefeuilles.items():
        for paire in combinations(sorted(stations), 2):
            doublons.setdefault(paire, []).append(proprietaire)
    doublons = {f"{a}–{b}": p for (a, b), p in doublons.items() if len(p) > 1}

    # Q3 : points d'articulation
    stations_articulation = sorted(networkx.articulation_points(gp))
    ce_que_scinde_une_station = {}
    for station in stations_articulation:
        reste = gp.copy()
        reste.remove_node(station)
        ce_que_scinde_une_station[station] = sorted(
            nom_de_composante(c) for c in networkx.connected_components(reste))
    proprietaires_articulation = sorted(
        n for n in networkx.articulation_points(biparti)
        if biparti.nodes[n]["cote"] == "proprietaire")
    ce_que_scinde_un_proprietaire = {}
    for proprietaire in proprietaires_articulation:
        reste = biparti.copy()
        reste.remove_node(proprietaire)
        ce_que_scinde_un_proprietaire[proprietaire] = sorted(
            nom_de_composante(s for s in c if s in parts)
            for c in networkx.connected_components(reste))

    # Q4 : graphe orienté et graphe réduit
    reduit = networkx.condensation(oriente)
    membres = {n: sorted(reduit.nodes[n]["members"]) for n in reduit}
    nom = {n: nom_de_composante(membres[n]) for n in reduit}
    chaine = [nom[n] for n in networkx.dag_longest_path(reduit)]
    return {
        "stations": len(parts),
        "proprietaires": len(portefeuilles),
        "portefeuilles": {p: sorted(s) for p, s in sorted(portefeuilles.items())},
        "majoritaires": {s: majoritaire(p) for s, p in parts.items()},
        "aretes_gp": sorted(f"{a}–{b}" for a, b in (sorted(e) for e in gp.edges)),
        "nombre_aretes_gp": gp.number_of_edges(),
        "connexe": networkx.is_connected(gp),
        "composantes": composantes,
        "borne": borne,
        "aretes_comptees_plusieurs_fois": doublons,
        "stations_articulation": ce_que_scinde_une_station,
        "proprietaires_articulation": ce_que_scinde_un_proprietaire,
        "arcs": sorted(f"{a}→{b}" for a, b in oriente.edges),
        "nombre_arcs": oriente.number_of_edges(),
        "composantes_fortement_connexes": sorted(nom[n] for n in reduit),
        "arcs_du_graphe_reduit": sorted(f"{nom[a]}→{nom[b]}" for a, b in reduit.edges),
        "reduit_acyclique": networkx.is_directed_acyclic_graph(reduit),
        "sources": sorted(nom[n] for n in reduit if reduit.in_degree(n) == 0),
        "puits": sorted(nom[n] for n in reduit if reduit.out_degree(n) == 0),
        "plus_longue_chaine": chaine,
        "longueur_plus_longue_chaine": len(chaine) - 1,
    }, gp, oriente, reduit, membres


# ---- Figures (SVG dessiné à la main, comme les autres figures du rapport) --------------

# La place de chaque station sur les deux figures de G_P et de G⃗_P.
PLACES = {
    "A": (90, 70), "B": (230, 50), "C": (360, 90), "J": (470, 40),
    "D": (110, 200), "E": (220, 290), "F": (360, 290),
    "G": (470, 220), "H": (560, 300), "I": (600, 190),
    "K": (650, 60), "L": (720, 120),
}
ENTETE = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {l} {h}" '
          'font-family="Times New Roman, serif" font-size="14">'
          '<rect width="{l}" height="{h}" fill="white"/>')


def sommet(x, y, texte, double=False):
    s = f'<circle cx="{x}" cy="{y}" r="19" fill="#f3f5fb" stroke="#333" stroke-width="1.5"/>'
    if double:
        s += f'<circle cx="{x}" cy="{y}" r="24" fill="none" stroke="#333" stroke-width="1.5"/>'
    return s + (f'<text x="{x}" y="{y + 5}" text-anchor="middle" font-weight="bold" '
                f'font-size="16">{texte}</text>')


def figure_gp(gp, resultats):
    morceaux = [ENTETE.format(l=780, h=340)]
    for a, b in gp.edges:
        (x1, y1), (x2, y2) = PLACES[a], PLACES[b]
        morceaux.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="#3949ab" '
                        f'stroke-width="2"/>')
    for station, (x, y) in PLACES.items():
        morceaux.append(sommet(x, y, station, station in resultats["stations_articulation"]))
    morceaux.append("</svg>")
    (FIGURES / "gp.svg").write_text("".join(morceaux), encoding="utf-8")


def fleche(x1, y1, x2, y2, rayon=21):
    """Un arc de (x1, y1) vers (x2, y2), arrêté au bord des cercles, légèrement courbé
    (deux arcs opposés ne se superposent pas)."""
    dx, dy = x2 - x1, y2 - y1
    longueur = (dx * dx + dy * dy) ** 0.5
    ux, uy = dx / longueur, dy / longueur
    debut = (x1 + ux * rayon, y1 + uy * rayon)
    fin = (x2 - ux * (rayon + 2), y2 - uy * (rayon + 2))
    milieu = ((debut[0] + fin[0]) / 2 - uy * 14, (debut[1] + fin[1]) / 2 + ux * 14)
    return (f'<path d="M{debut[0]:.1f},{debut[1]:.1f} Q{milieu[0]:.1f},{milieu[1]:.1f} '
            f'{fin[0]:.1f},{fin[1]:.1f}" fill="none" stroke="#3949ab" stroke-width="1.8" '
            f'marker-end="url(#pointe)"/>')


POINTE = ('<defs><marker id="pointe" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" '
          'markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" '
          'fill="#3949ab"/></marker></defs>')


def figure_oriente(oriente, membres):
    morceaux = [ENTETE.format(l=780, h=340), POINTE]
    # les composantes fortement connexes de plus d'un sommet : un cadre en tirets
    for stations in membres.values():
        if len(stations) < 2:
            continue
        xs = [PLACES[s][0] for s in stations]
        ys = [PLACES[s][1] for s in stations]
        morceaux.append(f'<rect x="{min(xs) - 34}" y="{min(ys) - 34}" '
                        f'width="{max(xs) - min(xs) + 68}" height="{max(ys) - min(ys) + 68}" '
                        f'rx="26" fill="none" stroke="#777" stroke-width="1.5" '
                        f'stroke-dasharray="6 5"/>')
    for a, b in oriente.edges:
        morceaux.append(fleche(*PLACES[a], *PLACES[b]))
    for station, (x, y) in PLACES.items():
        morceaux.append(sommet(x, y, station))
    morceaux.append("</svg>")
    (FIGURES / "gp_oriente.svg").write_text("".join(morceaux), encoding="utf-8")


# La place de chaque composante sur la figure du graphe réduit : la plus longue chaîne de
# contrôle sur la ligne du haut, les autres composantes en dessous.
PLACES_DU_REDUIT = {
    "{A, B, C}": (90, 50), "{D}": (290, 50), "{E}": (490, 50), "{F}": (690, 50),
    "{J}": (290, 150), "{G, H, I}": (490, 150), "{K, L}": (690, 150),
}


def figure_reduit(reduit, membres):
    places = {n: PLACES_DU_REDUIT[nom_de_composante(membres[n])] for n in reduit}
    morceaux = [ENTETE.format(l=780, h=200), POINTE]
    for a, b in reduit.edges:
        (x1, y1), (x2, y2) = places[a], places[b]
        dx, dy = x2 - x1, y2 - y1
        longueur = (dx * dx + dy * dy) ** 0.5
        # du bord d'une pilule (demi-largeur 60, demi-hauteur 20) au bord de l'autre
        recul = min(62 / abs(dx / longueur) if dx else 99, 22 / abs(dy / longueur) if dy else 99)
        ux, uy = dx / longueur, dy / longueur
        morceaux.append(f'<line x1="{x1 + ux * recul:.1f}" y1="{y1 + uy * recul:.1f}" '
                        f'x2="{x2 - ux * (recul + 2):.1f}" y2="{y2 - uy * (recul + 2):.1f}" '
                        f'stroke="#3949ab" stroke-width="1.8" marker-end="url(#pointe)"/>')
    for n, (x, y) in places.items():
        morceaux.append(f'<rect x="{x - 60}" y="{y - 20}" width="120" height="40" rx="20" '
                        f'fill="#f3f5fb" stroke="#333" stroke-width="1.5"/>')
        morceaux.append(f'<text x="{x}" y="{y + 5}" text-anchor="middle" font-weight="bold">'
                        f'{nom_de_composante(membres[n])}</text>')
    morceaux.append("</svg>")
    (FIGURES / "gp_reduit.svg").write_text("".join(morceaux), encoding="utf-8")


def main():
    resultats, gp, oriente, reduit, membres = analyser(lire_les_parts())
    SORTIE.parent.mkdir(parents=True, exist_ok=True)
    SORTIE.write_text(json.dumps(resultats, ensure_ascii=False, indent=2), encoding="utf-8")
    figure_gp(gp, resultats)
    figure_oriente(oriente, membres)
    figure_reduit(reduit, membres)
    print(json.dumps(resultats, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
