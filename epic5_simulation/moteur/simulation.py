"""
Simulation : les visiteurs (agents) se déplacent dans le réseau, seconde par seconde.

Un agent est toujours dans l'un de ces trois états :
- « noeud » : il est dans un nœud ;
- « arete » : il marche sur une arête ;
- « attente » : il attend qu'il y ait de la place dans le nœud suivant.

À chaque pas, deux règles de la consigne sont respectées :
- un nœud ne contient jamais plus de personnes que sa capacité (o_v ≤ c_v) ;
- une arête ne laisse pas entrer plus de c_e · Δt personnes par pas (φ_e ≤ c_e · Δt).

Ce fichier ne fait que déplacer les agents. Leur arrivée, leurs visites et leur départ
sont dans demande.py.
"""

import random
from dataclasses import dataclass

# Durée d'un pas de temps, en secondes (Δt, PLAN.md § 4.1).
DUREE_DU_PAS = 1


@dataclass
class Agent:
    """Un visiteur.

    `chemin` : les nœuds qu'il lui reste à atteindre ; le premier est le nœud suivant.
    Quand la liste est vide, il est arrivé.
    `noeud` : le nœud où il est, ou celui qu'il vient de quitter s'il est sur une arête
    ("" tant qu'il n'est entré dans aucun nœud).
    `modules`, `sas` et `temps_de_visite` servent à sa visite (demande.py).
    """

    pmr: bool  # vrai pour une personne en fauteuil roulant
    chemin: list
    modules: list  # les modules à visiter après celui vers lequel il marche
    sas: str  # son sas d'arrivée, où son vaisseau est amarré : il repart par là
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
    crees: int = 0  # visiteurs arrivés depuis le début
    repartis: int = 0  # visiteurs repartis par leur sas
    arrivees_a_venir: float = 0  # part d'arrivée accumulée, pas encore un visiteur entier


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
    )


def pas(simulation):
    """Joue un pas de temps, en trois étapes (PLAN.md § 4.2).

    Complexité : O(A), A agents (chaque étape parcourt les agents une fois).
    """
    # On mélange les agents : quand la place manque, les premiers de la liste passent.
    # C'est donc le hasard qui décide qui passe.
    random.shuffle(simulation.agents)

    # 1. Chaque agent sur une arête avance de v · Δt. Au bout, il passe en attente.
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

    # 2. Chaque agent en attente entre dans le nœud suivant, s'il n'est pas plein.
    for agent in simulation.agents:
        if agent.etat == "attente":
            suivant = simulation.noeuds[agent.chemin[0]]
            if suivant.occupation < suivant.capacite_max:
                suivant.occupation = suivant.occupation + 1
                agent.noeud = agent.chemin.pop(0)
                agent.etat = "noeud"

    # 3. Chaque agent dans un nœud prend l'arête suivante, si elle a encore de la place
    # pour ce pas. Un agent arrivé au bout de son chemin reste dans son nœud.
    # `entrees` compte les entrées de ce pas sur chaque arête (φ_e). Les deux sens d'une
    # arête comptent ensemble, sous la même clé (source, cible).
    entrees = {}
    for agent in simulation.agents:
        if agent.etat == "noeud" and len(agent.chemin) > 0:
            arete = simulation.aretes[(agent.noeud, agent.chemin[0])]
            cle = (arete.source, arete.cible)
            if cle not in entrees:
                entrees[cle] = 0

            if entrees[cle] + 1 <= arete.capacite_max * DUREE_DU_PAS:
                entrees[cle] = entrees[cle] + 1
                depart = simulation.noeuds[agent.noeud]
                depart.occupation = depart.occupation - 1
                agent.etat = "arete"
                agent.position = 0
