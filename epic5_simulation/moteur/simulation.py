"""
Simulation : les visiteurs (agents) se déplacent dans le réseau, seconde par seconde.

Un agent est toujours dans l'un de ces trois états :
- « noeud » : il est dans un nœud ;
- « arete » : il marche sur une arête ;
- « attente » : il attend qu'il y ait de la place dans le nœud suivant.

À chaque pas, deux règles de la consigne sont respectées :
- un nœud ne contient jamais plus de personnes que sa capacité (o_v ≤ c_v) ;
- une arête ne laisse pas entrer plus de c_e · Δt personnes par pas (φ_e ≤ c_e · Δt).

Un pas se joue en trois étapes : avancer, entrer, partir. Ce fichier ne fait que
déplacer les agents et mesurer l'occupation : leur arrivée, le choix de leur chemin,
leurs visites, leur départ et l'ordre des étapes sont dans demande.py.
"""

import random
from dataclasses import dataclass

# Durée d'un pas de temps, en secondes (Δt, PLAN.md § 4.1).
DUREE_DU_PAS = 1


@dataclass
class Agent:
    """Un visiteur.

    `chemin` : les nœuds qu'il lui reste à atteindre ; le premier est le nœud suivant.
    Quand la liste est vide, il est arrivé. Dans un nœud, il peut ne contenir que la
    destination : `rerouter` (demande.py) trace la route juste avant le départ.
    `noeud` : le nœud où il est, ou celui qu'il vient de quitter s'il est sur une arête
    ("" tant qu'il n'est entré dans aucun nœud).
    `lieux` et `temps_de_visite` servent à sa visite (demande.py).
    """

    pmr: bool  # vrai pour une personne en fauteuil roulant
    chemin: list
    lieux: list  # où il ira ensuite : ses derniers modules, puis son sas d'arrivée
    temps_de_visite: int = 0  # secondes à passer dans le module où il va
    noeud: str = ""
    etat: str = "attente"  # « noeud », « arete » ou « attente »
    position: float = 0  # mètres parcourus sur l'arête


@dataclass
class Simulation:
    """Tout ce que la simulation garde d'un pas à l'autre."""

    vitesse_valide: float  # en mètres par seconde
    vitesse_pmr: float
    noeuds: dict  # identifiant → nœud
    aretes: dict  # (départ, arrivée) → arête
    agents: list
    taux: dict  # « source|cible » → τ_e du dernier pas (absente : personne n'y est entré)
    crees: int = 0  # visiteurs arrivés depuis le début
    repartis: int = 0  # visiteurs repartis par leur sas


def creer_simulation(reseau, vitesse_valide, vitesse_pmr):
    """Prépare une simulation sur le réseau, sans aucun agent."""
    noeuds = {}
    toutes_les_aretes = []
    for station_placee in reseau.stations:
        for noeud in station_placee.station.noeuds:
            noeuds[noeud.id] = noeud
        for arete in station_placee.station.aretes:
            toutes_les_aretes.append(arete)
    for tunnel in reseau.connexions:
        toutes_les_aretes.append(tunnel)

    # Chaque arête est rangée sous (départ, arrivée) et sous (arrivée, départ) : toutes
    # nos arêtes sont bidirectionnelles (PLAN.md § 2.2).
    aretes = {}
    for arete in toutes_les_aretes:
        aretes[(arete.source, arete.cible)] = arete
        aretes[(arete.cible, arete.source)] = arete

    return Simulation(
        vitesse_valide=vitesse_valide,
        vitesse_pmr=vitesse_pmr,
        noeuds=noeuds,
        aretes=aretes,
        agents=[],
        taux={},
    )


def avancer(simulation):
    """Étape 1 d'un pas : chaque agent sur une arête avance de v · Δt. Au bout, il passe
    en attente. Complexité : O(A), A agents."""
    for agent in simulation.agents:
        if agent.etat == "arete":
            if agent.pmr:
                vitesse = simulation.vitesse_pmr
            else:
                vitesse = simulation.vitesse_valide
            agent.position = agent.position + vitesse * DUREE_DU_PAS

            arete = simulation.aretes[(agent.noeud, agent.chemin[0])]
            if agent.position >= arete.longueur:
                agent.etat = "attente"


def entrer(simulation):
    """Étape 2 d'un pas : chaque agent en attente entre dans le nœud suivant, s'il n'est
    pas plein. Complexité : O(A), A agents."""
    # On mélange les agents : quand la place manque, les premiers de la liste passent.
    # C'est donc le hasard qui décide qui entre, puis qui part (étape 3).
    random.shuffle(simulation.agents)

    for agent in simulation.agents:
        if agent.etat == "attente":
            suivant = simulation.noeuds[agent.chemin[0]]
            if suivant.occupation < suivant.capacite_max:
                suivant.occupation = suivant.occupation + 1
                agent.noeud = agent.chemin.pop(0)
                agent.etat = "noeud"


def partir(simulation):
    """Étape 3 d'un pas : chaque agent dans un nœud prend l'arête suivante, si elle a
    encore de la place pour ce pas. Un agent arrivé au bout de son chemin reste dans son
    nœud. Complexité : O(A), A agents.

    Calcule aussi le taux d'occupation de chaque arête, τ_e = φ_e / (c_e · Δt), gardé
    dans `simulation.taux` pour le choix des chemins (rerouter, demande.py).
    """
    # `entrees` compte les entrées de ce pas sur chaque arête (φ_e). Les deux sens d'une
    # arête comptent ensemble, sous la même clé « source|cible », dans l'ordre du fichier.
    entrees = {}
    taux = {}
    for agent in simulation.agents:
        if agent.etat == "noeud" and len(agent.chemin) > 0:
            arete = simulation.aretes[(agent.noeud, agent.chemin[0])]
            cle = arete.source + "|" + arete.cible
            if cle not in entrees:
                entrees[cle] = 0

            if entrees[cle] + 1 <= arete.capacite_max * DUREE_DU_PAS:
                entrees[cle] = entrees[cle] + 1
                taux[cle] = entrees[cle] / (arete.capacite_max * DUREE_DU_PAS)
                depart = simulation.noeuds[agent.noeud]
                depart.occupation = depart.occupation - 1
                agent.etat = "arete"
                agent.position = 0

    simulation.taux = taux


def niveau(taux):
    """Range un taux d'occupation τ dans un des 5 niveaux de la palette, qui choisit la
    couleur d'un nœud ou d'une arête. Bornes 0,2 / 0,4 / 0,6 / 0,8 : une borne appartient
    au niveau du dessus (0,2 donne le niveau 2). Un taux de 1 ou plus (lieu plein) donne
    le niveau 5. Les seuils de la consigne, 0,4 et 0,8, tombent sur des bornes."""
    if taux < 0.2:
        return 1
    if taux < 0.4:
        return 2
    if taux < 0.6:
        return 3
    if taux < 0.8:
        return 4
    return 5
