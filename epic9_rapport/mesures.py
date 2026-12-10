"""
Mesures du rapport : tous les chiffres et toutes les figures du rapport viennent d'ici.

Le script appelle directement le moteur (epic2 à epic6), sans serveur ni page. Il écrit :
- epic9_rapport/resultats/mesures.json : les chiffres cités dans le rapport ;
- epic9_rapport/figures/*.svg : les figures, dessinées à la main en SVG (aucune
  bibliothèque de graphiques).

Lancement, depuis la racine du projet (environ 10 minutes) :

    python epic9_rapport/mesures.py

La simulation tire ses visiteurs au hasard, sans graine (décision du 2026-11-26) : deux
lancements ne donnent pas exactement les mêmes chiffres. C'est pourquoi chaque scénario
d'incendie est joué ESSAIS fois, et le rapport donne la moyenne et l'écart-type.
Seul le test de Dijkstra contre networkx fixe sa graine, pour tirer ses graphes.
"""

import json
import random
import statistics
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE))

import networkx  # noqa: E402  (oracle des tests, comme dans PLAN.md § 1)

from epic2_donnees.moteur.chargement import charger_reseau  # noqa: E402
from epic4_algorithmes.moteur import chemins  # noqa: E402
from epic4_algorithmes.moteur.navigation import graphe_de_navigation  # noqa: E402
from epic5_simulation.moteur import simulation as module_simulation  # noqa: E402
from epic5_simulation.moteur.demande import pas_avec_visiteurs  # noqa: E402
from epic5_simulation.moteur.simulation import creer_simulation, niveau  # noqa: E402
from epic6_incendie.moteur import evacuation as module_evacuation  # noqa: E402
from epic6_incendie.moteur.incendie import (  # noqa: E402
    Incendie,
    avancer_le_feu,
    photographier_la_fumee,
)

RESEAU = RACINE / "epic2_donnees" / "donnees" / "reseau.json"
PARAMETRES = RACINE / "epic2_donnees" / "donnees" / "parametres.json"
REGLAGES_SIMULATION = RACINE / "epic5_simulation" / "donnees" / "simulation.json"
REGLAGES_INCENDIE = RACINE / "epic6_incendie" / "donnees" / "incendie.json"
SORTIE = RACINE / "epic9_rapport" / "resultats" / "mesures.json"
FIGURES = RACINE / "epic9_rapport" / "figures"

ESSAIS = 20  # nombre d'essais de chaque scénario d'incendie
REMPLISSAGE = 600  # pas joués avant d'allumer le feu (10 minutes)
AFFLUENCE_DU_FEU = 60  # arrivées par minute pendant le remplissage
PART_PMR = 0.1  # part de visiteurs en fauteuil roulant
# Les couleurs des cinq niveaux d'occupation, celles de l'interface (COULEUR_NIVEAU, scene.js) :
# du cyan pâle (vide) au jaune (plein) ; l'orange et le rouge y sont réservés au feu.
COULEURS_DES_NIVEAUX = ["#5DFFF1", "#8CF3D2", "#B5E5A9", "#D6D485", "#EBC166"]


# Lecture des réglages


def lire_json(chemin):
    with open(chemin, encoding="utf-8") as fichier:
        return json.load(fichier)


def nouveau_reseau():
    return charger_reseau(RESEAU)


def reglages_de_la_simulation(affluence):
    reglages = lire_json(REGLAGES_SIMULATION)
    reglages["arrivees_par_minute"] = affluence
    reglages["part_pmr"] = PART_PMR
    return reglages


def nouvelle_simulation(reseau):
    parametres = lire_json(PARAMETRES)
    return creer_simulation(
        reseau, parametres["vitesse_valide"]["valeur"], parametres["vitesse_pmr"]["valeur"]
    )


def resume(valeurs):
    """Moyenne, écart-type, minimum et maximum d'une liste de nombres."""
    ecart = 0
    if len(valeurs) > 1:
        ecart = statistics.stdev(valeurs)
    return {
        "moyenne": round(statistics.mean(valeurs), 2),
        "ecart_type": round(ecart, 2),
        "min": min(valeurs),
        "max": max(valeurs),
    }


# 1. Description du réseau


def decrire_le_reseau(reseau):
    stations = []
    for station_placee in reseau.stations:
        station = station_placee.station
        types = {"sas": 0, "carrefour": 0, "module": 0}
        for noeud in station.noeuds:
            types[noeud.type] = types[noeud.type] + 1
        stations.append(
            {
                "id": station_placee.id,
                "noeuds": len(station.noeuds),
                "types": types,
                "aretes": len(station.aretes),
                "non_pmr": [a.source + "–" + a.cible for a in station.aretes if not a.pmr],
                "sans_capteur": [n.id for n in station.noeuds if not n.capteur_fumee],
                "capacite_des_noeuds": sum(n.capacite_max for n in station.noeuds),
                "goulots": [a.source + "–" + a.cible for a in station.aretes
                            if a.capacite_max == 1 and a.pmr],
                "cycles_independants": len(station.aretes) - len(station.noeuds) + 1,
            }
        )
    tunnels = []
    for tunnel in reseau.connexions:
        tunnels.append(
            {
                "source": tunnel.source,
                "cible": tunnel.cible,
                "capacite": tunnel.capacite_max,
                "longueur": tunnel.longueur,
            }
        )

    # Forte connexité du graphe de navigation, avec et sans fauteuil (vérifiée par networkx).
    connexite = {}
    for pmr in [False, True]:
        graphe = graphe_de_navigation(reseau, pmr, 0, {})
        oriente = networkx.DiGraph()
        for noeud in graphe:
            oriente.add_node(noeud)
            for voisin, cout in graphe[noeud]:
                oriente.add_edge(noeud, voisin)
        connexite["pmr" if pmr else "valide"] = networkx.is_strongly_connected(oriente)
    return {"stations": stations, "tunnels": tunnels, "fortement_connexe": connexite}


# 2. Dijkstra comparé à networkx


def comparer_a_networkx(reseau):
    """Distances de notre Dijkstra et de networkx : sur 50 graphes aléatoires (graine
    fixée) et sur toutes les paires de nœuds du réseau, pour les trois critères."""
    generateur = random.Random(2026)
    ecarts = 0
    paires = 0
    for numero in range(50):
        taille = generateur.randint(5, 40)
        graphe = {noeud: [] for noeud in range(taille)}
        oriente = networkx.DiGraph()
        oriente.add_nodes_from(range(taille))
        for depart in range(taille):
            for arrivee in range(taille):
                if depart != arrivee and generateur.random() < 0.15:
                    poids = generateur.uniform(1, 20)
                    graphe[depart].append((arrivee, poids))
                    oriente.add_edge(depart, arrivee, weight=poids)
        for depart in range(taille):
            attendu = networkx.single_source_dijkstra_path_length(oriente, depart)
            for arrivee in range(taille):
                chemin, cout = chemins.dijkstra(graphe, depart, arrivee)
                paires = paires + 1
                if arrivee in attendu:
                    if cout is None or abs(cout - attendu[arrivee]) > 1e-9:
                        ecarts = ecarts + 1
                elif cout is not None:
                    ecarts = ecarts + 1

    taux = {}
    for station_placee in reseau.stations:
        for arete in station_placee.station.aretes:
            taux[arete.source + "|" + arete.cible] = random.Random(arete.source).random()
    paires_reseau = 0
    ecarts_reseau = 0
    for pmr, beta in [(False, 0), (False, 1), (True, 0)]:
        graphe = graphe_de_navigation(reseau, pmr, beta, taux)
        oriente = networkx.DiGraph()
        for noeud in graphe:
            oriente.add_node(noeud)
            for voisin, cout in graphe[noeud]:
                oriente.add_edge(noeud, voisin, weight=cout)
        for depart in graphe:
            attendu = networkx.single_source_dijkstra_path_length(oriente, depart)
            for arrivee in graphe:
                chemin, cout = chemins.dijkstra(graphe, depart, arrivee)
                paires_reseau = paires_reseau + 1
                if abs(cout - attendu[arrivee]) > 1e-9:
                    ecarts_reseau = ecarts_reseau + 1

    # Évacuation : le Dijkstra multi-sources contre le minimum sortie par sortie.
    ecarts_evacuation = 0
    graphe = graphe_de_navigation(reseau, False, 0, {})
    couts, suivants = chemins.chemins_d_evacuation(reseau, False)
    sorties = [n for n in graphe if n.split(":")[1] in ("A1", "A12", "B1", "B6", "C1", "C5")]
    for noeud in graphe:
        minimum = min(chemins.dijkstra(graphe, sortie, noeud)[1] for sortie in sorties)
        if abs(minimum - couts[noeud]) > 1e-9:
            ecarts_evacuation = ecarts_evacuation + 1

    return {
        "graphes_aleatoires": 50,
        "paires_aleatoires": paires,
        "ecarts_aleatoires": ecarts,
        "paires_reseau": paires_reseau,
        "ecarts_reseau": ecarts_reseau,
        "noeuds_evacuation": len(graphe),
        "ecarts_evacuation": ecarts_evacuation,
    }


# 3. Les trois critères sur un même trajet


def longueur_du_chemin(reseau, chemin):
    longueurs = {}
    for station_placee in reseau.stations:
        for arete in station_placee.station.aretes:
            longueurs[(arete.source, arete.cible)] = arete.longueur
            longueurs[(arete.cible, arete.source)] = arete.longueur
    for tunnel in reseau.connexions:
        longueurs[(tunnel.source, tunnel.cible)] = tunnel.longueur
        longueurs[(tunnel.cible, tunnel.source)] = tunnel.longueur
    total = 0
    for numero in range(len(chemin) - 1):
        total = total + longueurs[(chemin[numero], chemin[numero + 1])]
    return total


def trois_criteres(reseau):
    """Trajet du sas A1 au sas A12 : plus court, moins encombré (goulot A2–A5 et passage
    A5–A8 saturés, τ = 1, β = 1), et accessible en fauteuil."""
    depart = "A:A1"
    arrivee = "A:A12"
    taux = {"A:A2|A:A5": 1.0, "A:A5|A:A8": 1.0}
    beta = lire_json(REGLAGES_SIMULATION)["beta"]
    resultats = {}
    calculs = {
        "plus_court": chemins.plus_court_chemin(reseau, depart, arrivee),
        "moins_encombre": chemins.chemin_le_moins_encombre(reseau, depart, arrivee, beta, taux),
        "pmr": chemins.chemin_pmr(reseau, depart, arrivee),
    }
    for critere in calculs:
        chemin, cout = calculs[critere]
        resultats[critere] = {
            "chemin": chemin,
            "cout": round(cout, 2),
            "longueur": longueur_du_chemin(reseau, chemin),
        }
    # Le même trajet entre deux stations : du sas A1 au sas B6.
    entre_stations = {}
    for critere, (chemin, cout) in {
        "plus_court": chemins.plus_court_chemin(reseau, "A:A1", "B:B6"),
        "pmr": chemins.chemin_pmr(reseau, "A:A1", "B:B6"),
    }.items():
        entre_stations[critere] = {"chemin": chemin, "cout": round(cout, 2)}
    return {"depart": depart, "arrivee": arrivee, "taux": taux, "beta": beta,
            "resultats": resultats, "entre_stations": entre_stations}


# 4. Simulation sans incendie : contraintes et occupation


def simulation_sans_feu(affluence, pas):
    """Joue `pas` secondes à `affluence` arrivées par minute, et vérifie à chaque pas les
    contraintes de la consigne. Garde la courbe des visiteurs présents et la répartition
    des taux d'occupation des nœuds dans les 5 niveaux (après 10 minutes)."""
    reseau = nouveau_reseau()
    simulation = nouvelle_simulation(reseau)
    reglages = reglages_de_la_simulation(affluence)
    violations = {"capacite_noeud": 0, "debit_arete": 0, "pmr": 0, "conservation": 0}
    presents = []
    niveaux = [0, 0, 0, 0, 0]
    pleins = 0
    attente_max = 0
    taux_max_noeud = 0
    for numero in range(pas):
        pas_avec_visiteurs(simulation, reseau, reglages)
        for noeud in simulation.noeuds.values():
            if noeud.occupation > noeud.capacite_max:
                violations["capacite_noeud"] += 1
        for valeur in simulation.taux.values():
            if valeur > 1:
                violations["debit_arete"] += 1
        en_attente = 0
        for agent in simulation.agents:
            if agent.etat == "arete" and agent.pmr:
                if not simulation.aretes[(agent.noeud, agent.chemin[0])].pmr:
                    violations["pmr"] += 1
            if agent.etat == "attente" and agent.noeud != "":
                en_attente += 1
        attente_max = max(attente_max, en_attente)
        if simulation.crees != len(simulation.agents) + simulation.repartis:
            violations["conservation"] += 1
        presents.append(len(simulation.agents))
        if numero >= 600:
            for noeud in simulation.noeuds.values():
                taux = noeud.occupation / noeud.capacite_max
                niveaux[niveau(taux) - 1] += 1
                taux_max_noeud = max(taux_max_noeud, taux)
                if taux >= 1:
                    pleins += 1
    pmr = sum(1 for agent in simulation.agents if agent.pmr)
    total_niveaux = sum(niveaux)
    return {
        "affluence": affluence,
        "pas": pas,
        "violations": violations,
        "crees": simulation.crees,
        "repartis": simulation.repartis,
        "presents_final": len(simulation.agents),
        "presents_moyen_apres_10_min": round(statistics.mean(presents[600:]), 1),
        "part_pmr_finale": round(pmr / max(1, len(simulation.agents)), 3),
        "repartition_niveaux": [round(n / total_niveaux, 3) for n in niveaux],
        "noeuds_pleins_part": round(pleins / total_niveaux, 3),
        "taux_max_noeud": round(taux_max_noeud, 2),
        "attente_max": attente_max,
        "courbe": presents,
    }


# 5. Incendie


def diffusion_seule():
    """La fumée seule dans la station A, feu en A8, réglages de incendie.json : niveau de
    chaque nœud à chaque pas, et pas où chaque statut change."""
    reseau = nouveau_reseau()
    station = reseau.stations[0].station
    reglages = lire_json(REGLAGES_INCENDIE)
    # Comme allumer_le_feu (evacuation.py) : l'historique part de la fumée à t = 0.
    incendie = Incendie(station=station, en_feu=["A:A8"],
                        historique=[photographier_la_fumee(station)])
    courbes = {noeud.id: [0] for noeud in station.noeuds}
    changements = {}
    for pas in range(1, 301):
        avancer_le_feu(incendie, reglages)
        for noeud in station.noeuds:
            courbes[noeud.id].append(round(noeud.niveau_fumee, 2))
            cle = noeud.id + " " + noeud.statut
            if noeud.statut in ("enfumé", "bloqué") and cle not in changements:
                changements[cle] = pas
    return {"courbes": courbes, "changements": changements, "reglages": reglages}


class Compteur:
    """Compte les personnes engagées sur une arête bloquée, à la règle de la moitié."""

    def __init__(self):
        self.demi_tours = 0
        self.continuent = set()

    def regarder(self, simulation):
        for agent in simulation.agents:
            if agent.etat == "arete":
                arete = simulation.aretes[(agent.noeud, agent.chemin[0])]
                if arete.statut == "bloqué":
                    if agent.position < arete.longueur / 2:
                        self.demi_tours += 1
                    else:
                        self.continuent.add(id(agent))


def un_incendie(feu, delta=None, effet_de_la_fumee=True):
    """Remplit le réseau pendant REMPLISSAGE pas, allume le feu en `feu`, puis joue
    jusqu'à la fin de l'évacuation (20 minutes au plus)."""
    reseau = nouveau_reseau()
    simulation = nouvelle_simulation(reseau)
    reglages = reglages_de_la_simulation(AFFLUENCE_DU_FEU)
    reglages_du_feu = lire_json(REGLAGES_INCENDIE)
    if delta is not None:
        reglages_du_feu["delta"] = delta
    for numero in range(REMPLISSAGE):
        pas_avec_visiteurs(simulation, reseau, reglages)

    compteur = Compteur()
    demi_tour_d_origine = module_evacuation.faire_demi_tour
    facteur_d_origine = module_simulation.facteur_de_la_fumee

    def demi_tour_compte(simulation_du_pas):
        compteur.regarder(simulation_du_pas)
        demi_tour_d_origine(simulation_du_pas)

    module_evacuation.faire_demi_tour = demi_tour_compte
    if not effet_de_la_fumee:
        module_simulation.facteur_de_la_fumee = lambda fumee: 1
    try:
        evacuation = module_evacuation.allumer_le_feu(reseau, [feu])
        alarme = None
        for pas in range(1, 1201):
            module_evacuation.pas_pendant_l_incendie(
                simulation, reseau, evacuation, reglages, reglages_du_feu
            )
            if evacuation.alarme and alarme is None:
                alarme = pas
            fini = evacuation.presents == evacuation.sauves + evacuation.pieges
            if evacuation.alarme and fini:
                break
    finally:
        module_evacuation.faire_demi_tour = demi_tour_d_origine
        module_simulation.facteur_de_la_fumee = facteur_d_origine

    return {
        "alarme": alarme,
        "presents": evacuation.presents,
        "sauves": evacuation.sauves,
        "pieges": evacuation.pieges,
        "part_piegee": evacuation.pieges / max(1, evacuation.presents),
        "duree": len(evacuation.courbe),
        "charge": evacuation.charge,
        "demi_tours": compteur.demi_tours,
        "continuent": len(compteur.continuent),
        "courbe": evacuation.courbe,
    }


def serie(nom, feu, delta=None, effet_de_la_fumee=True):
    print("  scénario", nom, flush=True)
    essais = [un_incendie(feu, delta, effet_de_la_fumee) for numero in range(ESSAIS)]
    charges = {}
    for essai in essais:
        for sas in essai["charge"]:
            charges.setdefault(sas, []).append(essai["charge"][sas] / max(1, essai["sauves"]))
    # L'essai de durée médiane, pour la figure de la courbe d'évacuation.
    tries = sorted(essais, key=lambda essai: essai["duree"])
    median = tries[len(tries) // 2]
    return {
        "feu": feu,
        "delta": delta,
        "effet_de_la_fumee": effet_de_la_fumee,
        "essais": ESSAIS,
        "alarme": resume([e["alarme"] for e in essais]),
        "presents": resume([e["presents"] for e in essais]),
        "sauves": resume([e["sauves"] for e in essais]),
        "pieges": resume([e["pieges"] for e in essais]),
        "part_piegee": resume([round(e["part_piegee"], 3) for e in essais]),
        "duree": resume([e["duree"] for e in essais]),
        "demi_tours": resume([e["demi_tours"] for e in essais]),
        "continuent": resume([e["continuent"] for e in essais]),
        "part_par_sas": {sas: round(statistics.mean(v), 3) for sas, v in charges.items()},
        "courbe_mediane": median["courbe"],
    }


# Figures SVG


def echapper(texte):
    return str(texte).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def graphique(nom, series, titre_x, titre_y, x_max, y_max, lignes=(), largeur=640,
              hauteur=340, pas_x=None, pas_y=None):
    """Un graphique en lignes, en SVG. `series` : liste de (légende, valeurs, couleur,
    tirets) ; les valeurs sont prises à x = 0, 1, 2… `lignes` : des seuils horizontaux
    (valeur, texte). Les séries se distinguent par la couleur ET par le trait."""
    rangees = (len(series) + 2) // 3
    gauche, droite, haut, bas = 62, 20, 20, 56 + 20 * rangees
    l_utile = largeur - gauche - droite
    h_utile = hauteur - haut - bas

    def px(x):
        return gauche + x / x_max * l_utile

    def py(y):
        return haut + h_utile - y / y_max * h_utile

    morceaux = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {largeur} {hauteur}" '
        f'font-family="Times New Roman, serif" font-size="13">',
        f'<rect x="0" y="0" width="{largeur}" height="{hauteur}" fill="white"/>',
    ]
    pas_x = pas_x or x_max / 5
    pas_y = pas_y or y_max / 5
    valeur = 0
    while valeur <= y_max + 1e-9:
        y = py(valeur)
        morceaux.append(f'<line x1="{gauche}" y1="{y:.1f}" x2="{largeur - droite}" '
                        f'y2="{y:.1f}" stroke="#e3e3e3"/>')
        morceaux.append(f'<text x="{gauche - 6}" y="{y + 4:.1f}" text-anchor="end">'
                        f'{valeur:g}</text>')
        valeur = valeur + pas_y
    valeur = 0
    while valeur <= x_max + 1e-9:
        x = px(valeur)
        morceaux.append(f'<line x1="{x:.1f}" y1="{haut + h_utile}" x2="{x:.1f}" '
                        f'y2="{haut + h_utile + 4}" stroke="#333"/>')
        morceaux.append(f'<text x="{x:.1f}" y="{haut + h_utile + 18}" '
                        f'text-anchor="middle">{valeur:g}</text>')
        valeur = valeur + pas_x
    morceaux.append(f'<line x1="{gauche}" y1="{haut + h_utile}" x2="{largeur - droite}" '
                    f'y2="{haut + h_utile}" stroke="#333"/>')
    morceaux.append(f'<line x1="{gauche}" y1="{haut}" x2="{gauche}" y2="{haut + h_utile}" '
                    f'stroke="#333"/>')
    morceaux.append(f'<text x="{gauche + l_utile / 2}" y="{haut + h_utile + 38}" '
                    f'text-anchor="middle">{echapper(titre_x)}</text>')
    morceaux.append(f'<text transform="translate(16 {haut + h_utile / 2}) rotate(-90)" '
                    f'text-anchor="middle">{echapper(titre_y)}</text>')
    for valeur, texte in lignes:
        y = py(valeur)
        morceaux.append(f'<line x1="{gauche}" y1="{y:.1f}" x2="{largeur - droite}" '
                        f'y2="{y:.1f}" stroke="#555" stroke-dasharray="2 3"/>')
        morceaux.append(f'<text x="{largeur - droite - 4}" y="{y - 4:.1f}" '
                        f'text-anchor="end" fill="#333" stroke="white" stroke-width="3" '
                        f'paint-order="stroke">{echapper(texte)}</text>')
    for numero, (legende, valeurs, couleur, tirets) in enumerate(series):
        points = " ".join(f"{px(x):.1f},{py(min(v, y_max)):.1f}"
                          for x, v in enumerate(valeurs) if x <= x_max)
        morceaux.append(f'<polyline points="{points}" fill="none" stroke="{couleur}" '
                        f'stroke-width="2" stroke-dasharray="{tirets}"/>')
        y = haut + h_utile + 62 + (numero // 3) * 20
        x = gauche + (numero % 3) * (l_utile / 3)
        morceaux.append(f'<line x1="{x}" y1="{y}" x2="{x + 28}" y2="{y}" stroke="{couleur}" '
                        f'stroke-width="2" stroke-dasharray="{tirets}"/>')
        morceaux.append(f'<text x="{x + 34}" y="{y + 4}">{echapper(legende)}</text>')
    morceaux.append("</svg>")
    (FIGURES / nom).write_text("\n".join(morceaux), encoding="utf-8")


def figure_du_plan(nom, reseau, station_id, chemins_traces=()):
    """Le plan d'une station : sas en vert foncé (carré), carrefours (cercle), modules
    (rectangle arrondi), passages non PMR en tirets, goulot en trait fin. `chemins_traces` :
    liste de (légende, chemin, couleur, tirets, décalage) dessinés par-dessus."""
    for station_placee in reseau.stations:
        if station_placee.id == station_id:
            station = station_placee.station
    xs = [n.x for n in station.noeuds]
    ys = [n.y for n in station.noeuds]
    marge = 60
    echelle = 1.0
    largeur = (max(xs) - min(xs)) * echelle + 2 * marge
    hauteur = (max(ys) - min(ys)) * echelle + 2 * marge + 26 * len(chemins_traces)
    positions = {n.id: ((n.x - min(xs)) * echelle + marge, (n.y - min(ys)) * echelle + marge)
                 for n in station.noeuds}
    morceaux = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {largeur:.0f} {hauteur:.0f}" '
        f'font-family="Times New Roman, serif" font-size="13">',
        f'<rect width="{largeur:.0f}" height="{hauteur:.0f}" fill="white"/>',
    ]
    for arete in station.aretes:
        x1, y1 = positions[arete.source]
        x2, y2 = positions[arete.cible]
        tirets = "0" if arete.pmr else "6 4"
        epaisseur = 3 if arete.capacite_max >= 2 else 1.4
        morceaux.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="#777" '
                        f'stroke-width="{epaisseur}" stroke-dasharray="{tirets}"/>')
        morceaux.append(f'<text x="{(x1 + x2) / 2 + 5:.0f}" y="{(y1 + y2) / 2 - 6:.0f}" '
                        f'font-size="15" fill="#555">{arete.longueur:g} m</text>')
    for legende, chemin, couleur, tirets, decalage in chemins_traces:
        points = " ".join(f"{positions[n][0] + decalage},{positions[n][1] + decalage}"
                          for n in chemin)
        morceaux.append(f'<polyline points="{points}" fill="none" stroke="{couleur}" '
                        f'stroke-width="3.5" stroke-dasharray="{tirets}" opacity="0.9"/>')
    for noeud in station.noeuds:
        x, y = positions[noeud.id]
        court = noeud.id.split(":")[1]
        if noeud.type == "sas":
            forme = (f'<rect x="{x - 26}" y="{y - 18}" width="52" height="36" fill="#d8eed8" '
                     f'stroke="#1b5e20" stroke-width="2.5"/>')
        elif noeud.type == "carrefour":
            forme = (f'<circle cx="{x}" cy="{y}" r="22" fill="white" stroke="#333" '
                     f'stroke-width="2"/>')
        else:
            forme = (f'<rect x="{x - 30}" y="{y - 18}" width="60" height="36" rx="8" '
                     f'fill="#eef2fb" stroke="#333" stroke-width="2"/>')
        morceaux.append(forme)
        texte = court if noeud.capteur_fumee else court + "*"
        morceaux.append(f'<text x="{x}" y="{y + 6}" text-anchor="middle" font-size="18" '
                        f'font-weight="bold">{texte}</text>')
        morceaux.append(f'<text x="{x}" y="{y + 36}" text-anchor="middle" font-size="15" '
                        f'fill="#333">c = {noeud.capacite_max}</text>')
    y = hauteur - 26 * len(chemins_traces) - 4
    for legende, chemin, couleur, tirets, decalage in chemins_traces:
        morceaux.append(f'<line x1="20" y1="{y}" x2="64" y2="{y}" stroke="{couleur}" '
                        f'stroke-width="4" stroke-dasharray="{tirets}"/>')
        morceaux.append(f'<text x="74" y="{y + 5}" font-size="16">{echapper(legende)}</text>')
        y = y + 26
    morceaux.append("</svg>")
    (FIGURES / nom).write_text("\n".join(morceaux), encoding="utf-8")


def figure_du_reseau(nom, reseau):
    """Vue macro : une boîte par station (macro-nœud), les tunnels entre les sas."""
    largeur, hauteur = 640, 330
    boites = {"A": (40, 110), "B": (430, 20), "C": (430, 200)}
    sas = {"A:A1": (40, 165), "A:A12": (210, 165), "B:B1": (430, 75), "B:B6": (600, 75),
           "C:C1": (430, 255), "C:C5": (600, 255)}
    morceaux = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {largeur} {hauteur}" '
        f'font-family="Times New Roman, serif" font-size="13">',
        f'<rect width="{largeur}" height="{hauteur}" fill="white"/>',
    ]
    for station_placee in reseau.stations:
        x, y = boites[station_placee.id]
        n = len(station_placee.station.noeuds)
        m = len(station_placee.station.aretes)
        morceaux.append(f'<rect x="{x}" y="{y}" width="170" height="110" rx="14" '
                        f'fill="#f3f5fb" stroke="#333" stroke-width="1.5"/>')
        morceaux.append(f'<text x="{x + 85}" y="{y + 50}" text-anchor="middle" '
                        f'font-size="17" font-weight="bold">Station {station_placee.id}</text>')
        morceaux.append(f'<text x="{x + 85}" y="{y + 72}" text-anchor="middle">'
                        f'{n} nœuds, {m} arêtes</text>')
    courbes = {("A:A12", "B:B1"): -30, ("A:A12", "C:C1"): 0, ("A:A1", "C:C1"): 95,
               ("B:B6", "C:C5"): 0}
    for tunnel in reseau.connexions:
        x1, y1 = sas[tunnel.source]
        x2, y2 = sas[tunnel.cible]
        bombe = courbes[(tunnel.source, tunnel.cible)]
        if tunnel.source == "B:B6":
            chemin = f"M{x1},{y1} C{x1 + 40},{y1} {x2 + 40},{y2} {x2},{y2}"
            tx, ty = x1 + 20, (y1 + y2) / 2 + 4
        elif tunnel.source == "A:A1":
            chemin = f"M{x1},{y1} C{x1 - 30},{y1 + 150} {x2 - 60},{y2 + 60} {x2},{y2}"
            tx, ty = 170, 312
        else:
            mx, my = (x1 + x2) / 2, (y1 + y2) / 2 + bombe
            chemin = f"M{x1},{y1} Q{mx},{my} {x2},{y2}"
            tx, ty = mx, my - 6
        morceaux.append(f'<path d="{chemin}" fill="none" stroke="#3949ab" stroke-width="3"/>')
        ancrage = "end" if tunnel.source == "B:B6" else "middle"
        morceaux.append(f'<text x="{tx:.0f}" y="{ty:.0f}" text-anchor="{ancrage}" '
                        f'font-size="12" fill="#1a237e">{tunnel.longueur:g} m, '
                        f'{tunnel.capacite_max:g} pers./s</text>')
    for identifiant, (x, y) in sas.items():
        morceaux.append(f'<rect x="{x - 16}" y="{y - 11}" width="32" height="22" '
                        f'fill="#d8eed8" stroke="#1b5e20" stroke-width="2"/>')
        morceaux.append(f'<text x="{x}" y="{y + 4}" text-anchor="middle" font-size="11" '
                        f'font-weight="bold">{identifiant.split(":")[1]}</text>')
    morceaux.append("</svg>")
    (FIGURES / nom).write_text("\n".join(morceaux), encoding="utf-8")


def figure_de_la_palette(nom):
    largeur, hauteur = 640, 90
    bornes = ["0", "0,2", "0,4", "0,6", "0,8", "1"]
    morceaux = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {largeur} {hauteur}" '
        f'font-family="Times New Roman, serif" font-size="13">',
        f'<rect width="{largeur}" height="{hauteur}" fill="white"/>',
    ]
    for numero, couleur in enumerate(COULEURS_DES_NIVEAUX):
        x = 20 + numero * 120
        morceaux.append(f'<rect x="{x}" y="14" width="120" height="34" fill="{couleur}"/>')
        morceaux.append(f'<text x="{x + 60}" y="36" text-anchor="middle" font-weight="bold" '
                        f'fill="#111">niveau {numero + 1}</text>')
    for numero, borne in enumerate(bornes):
        x = 20 + numero * 120
        morceaux.append(f'<line x1="{x}" y1="48" x2="{x}" y2="56" stroke="#333"/>')
        morceaux.append(f'<text x="{x}" y="70" text-anchor="middle">τ = {borne}</text>')
    morceaux.append('<text x="320" y="86" text-anchor="middle" font-size="12" fill="#333">'
                    'consigne : vert = niveaux 1–2 (τ &lt; 0,4) · orange = niveaux 3–4 '
                    '(0,4 ≤ τ &lt; 0,8) · rouge = niveau 5 (τ ≥ 0,8)</text>')
    morceaux.append("</svg>")
    (FIGURES / nom).write_text("\n".join(morceaux), encoding="utf-8")


# Programme principal


def dessiner_les_figures(mesures, reseau):
    """Toutes les figures SVG, à partir des mesures (mesures.json)."""
    FIGURES.mkdir(parents=True, exist_ok=True)
    figure_du_reseau("reseau.svg", reseau)
    figure_du_plan("plan_A.svg", reseau, "A")
    figure_du_plan("plan_B.svg", reseau, "B")
    figure_du_plan("plan_C.svg", reseau, "C")
    criteres = mesures["criteres"]["resultats"]
    figure_du_plan(
        "trois_criteres.svg",
        reseau,
        "A",
        [
            ("plus court : " + str(criteres["plus_court"]["longueur"]) + " m",
             criteres["plus_court"]["chemin"], "#c62828", "0", -5),
            ("moins encombré (A2–A5 et A5–A8 saturés) : "
             + str(criteres["moins_encombre"]["longueur"]) + " m",
             criteres["moins_encombre"]["chemin"], "#1565c0", "9 5", 0),
            ("accessible en fauteuil : " + str(criteres["pmr"]["longueur"]) + " m",
             criteres["pmr"]["chemin"], "#2e7d32", "2 4", 5),
        ],
    )
    figure_de_la_palette("palette.svg")
    graphique(
        "visiteurs.svg",
        [
            ("10 arrivées/min", mesures["sans_feu"][0]["courbe"], "#1b5e20", "0"),
            ("30 arrivées/min", mesures["sans_feu"][1]["courbe"], "#ef6c00", "8 4"),
            ("60 arrivées/min", mesures["sans_feu"][2]["courbe"], "#b71c1c", "2 3"),
        ],
        "temps simulé (s)", "visiteurs dans le réseau", 1800,
        max(max(s["courbe"]) for s in mesures["sans_feu"]) * 1.1 // 50 * 50 + 50,
        pas_x=300,
    )
    # Un nœud par distance au foyer, en nombre d'arêtes : 0, 1, 2 et 3.
    noms = {"A:A8": ("A8 (foyer)", "#b71c1c", "0"),
            "A:A12": ("A12 (voisin, sas)", "#ef6c00", "8 4"),
            "A:A2": ("A2 (2 arêtes)", "#1565c0", "2 3"),
            "A:A1": ("A1 (3 arêtes, sas)", "#2e7d32", "10 3 2 3")}
    graphique(
        "diffusion.svg",
        [(noms[n][0], mesures["diffusion"]["courbes"][n], noms[n][1], noms[n][2]) for n in noms],
        "pas de temps depuis le départ du feu (s)", "niveau de fumée", 300, 100,
        lignes=[(mesures["diffusion"]["reglages"]["theta1"], "θ₁ (enfumé)"),
                (mesures["diffusion"]["reglages"]["theta2"], "θ₂ (bloqué)")],
        pas_x=60, pas_y=20,
    )
    incendies = mesures["incendies"]
    duree_max = max(len(incendies[n]["courbe_mediane"]) for n in incendies)
    graphique(
        "evacuation.svg",
        [
            ("feu en A2, près du sas A1", incendies["A2"]["courbe_mediane"], "#b71c1c", "0"),
            ("feu en A8, près du sas A12", incendies["A8"]["courbe_mediane"], "#1565c0",
             "8 4"),
            ("feu en A2, fumée sans effet", incendies["A2_sans_effet"]["courbe_mediane"],
             "#ef6c00", "2 3"),
        ],
        "temps depuis l'alarme (s)", "personnes encore à bord", (duree_max // 20 + 1) * 20,
        max(max(incendies[n]["courbe_mediane"] or [0]) for n in incendies) // 50 * 50 + 50,
        pas_x=20,
    )

    print("figures :", FIGURES, flush=True)


def main():
    FIGURES.mkdir(parents=True, exist_ok=True)
    SORTIE.parent.mkdir(parents=True, exist_ok=True)
    reseau = nouveau_reseau()
    mesures = {}

    print("1. réseau", flush=True)
    mesures["reseau"] = decrire_le_reseau(reseau)
    print("2. Dijkstra contre networkx", flush=True)
    mesures["oracle"] = comparer_a_networkx(reseau)
    print("3. trois critères", flush=True)
    mesures["criteres"] = trois_criteres(reseau)

    print("4. simulation sans feu", flush=True)
    mesures["sans_feu"] = [simulation_sans_feu(affluence, 1800) for affluence in (10, 30, 60)]

    print("5. diffusion", flush=True)
    diffusion = diffusion_seule()
    mesures["diffusion"] = diffusion

    print("6. incendies", flush=True)
    mesures["incendies"] = {
        "A2": serie("A2", "A:A2"),
        "A8": serie("A8", "A:A8"),
        "A2_sans_effet": serie("A2 sans effet de la fumée", "A:A2", effet_de_la_fumee=False),
        "A8_sans_effet": serie("A8 sans effet de la fumee", "A:A8", effet_de_la_fumee=False),
    }
    for delta in (0, 10, 30, 60):
        mesures["incendies"]["A10_delta_" + str(delta)] = serie(
            "A10 δ=" + str(delta), "A:A10", delta=delta
        )

    SORTIE.write_text(json.dumps(mesures, ensure_ascii=False, indent=1), encoding="utf-8")
    print("écrit :", SORTIE, flush=True)
    dessiner_les_figures(mesures, reseau)


if __name__ == "__main__":
    # « --figures » : redessine les figures à partir de mesures.json, sans rien recalculer.
    if "--figures" in sys.argv:
        dessiner_les_figures(lire_json(SORTIE), nouveau_reseau())
    else:
        main()
