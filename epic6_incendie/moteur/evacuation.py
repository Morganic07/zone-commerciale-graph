"""
Évacuation : un pas de simulation pendant un incendie (PLAN.md § 5.4).

Avant l'alarme, les visiteurs vont et viennent comme d'habitude (demande.py), pendant
que la fumée se diffuse. À la première détection, l'alarme sonne :
- toute personne présente dans la station en feu évacue vers le sas le plus proche,
  recalculé à chaque pas sur le graphe du moment ;
- la station est fermée : plus personne n'y arrive, et seuls ses sas restent sur les
  trajets des autres visiteurs.

Une personne qui évacue est sauvée quand elle atteint un sas : elle quitte la station
en feu, vers un tunnel ou un vaisseau amarré. Elle est piégée quand elle n'a plus aucun
chemin vers un sas. Dans les deux cas, elle quitte la simulation. À la fin, sauvés +
piégés = présents à l'alarme.

Ce fichier est à part d'incendie.py : simulation.py importe incendie.py, et ce fichier
importe simulation.py.
"""

from dataclasses import dataclass

from epic4_algorithmes.moteur.chemins import chemins_d_evacuation
from epic5_simulation.moteur.demande import faire_arriver, faire_visiter, rerouter
from epic5_simulation.moteur.simulation import (
    avancer,
    dans_la_station_fermee,
    entrer,
    ferme_aux_visiteurs,
    partir,
)
from epic6_incendie.moteur.incendie import (
    GRAVITE,
    avancer_le_feu,
    declencher_l_incendie,
    faire_demi_tour,
)


@dataclass
class Evacuation:
    """Tout ce que l'évacuation garde d'un pas à l'autre, et ses indicateurs."""

    incendie: object  # l'incendie de la station (incendie.py)
    station: str  # identifiant de la station en feu
    charge: dict  # sas → personnes sauvées par ce sas
    courbe: list  # personnes encore à bord, à chaque pas depuis l'alarme
    alarme: bool = False
    presents: int = 0  # personnes dans la station au moment de l'alarme
    sauves: int = 0
    pieges: int = 0


def allumer_le_feu(reseau, en_feu):
    """Met le feu aux nœuds `en_feu`, tous dans la même station. Cette station est le
    préfixe de leur identifiant : « A » pour « A:A8 »."""
    station = en_feu[0].split(":")[0]
    for station_placee in reseau.stations:
        if station_placee.id == station:
            incendie = declencher_l_incendie(station_placee.station, en_feu)
    return Evacuation(incendie=incendie, station=station, charge={}, courbe=[])


def donner_l_alarme(simulation, evacuation):
    """Ferme la station en feu, et fait évacuer ceux qui s'y trouvent.

    Est présente une personne dans un nœud de la station, ou sur une arête qui y mène
    depuis un nœud de la station. Celle qui y arrive par un tunnel n'y est pas encore.
    Les autres visiteurs rayent de leurs lieux ceux de la station, sauf ses sas ; si
    leur destination en faisait partie, ils vont au lieu suivant.
    Complexité : O(A), A agents.
    """
    evacuation.alarme = True
    simulation.station_fermee = evacuation.station

    for agent in simulation.agents:
        # Sur une arête, il faut aussi que le nœud où elle mène soit dans la station.
        dedans = dans_la_station_fermee(simulation, agent.noeud)
        if agent.etat != "noeud" and dedans:
            dedans = dans_la_station_fermee(simulation, agent.chemin[0])
        if dedans:
            agent.evacue = True
            # Seul le nœud où mène son arête compte : le reste sera recalculé.
            agent.chemin = agent.chemin[:1]
            evacuation.presents = evacuation.presents + 1
        else:
            lieux_ouverts = []
            for lieu in agent.lieux:
                if not ferme_aux_visiteurs(simulation, lieu):
                    lieux_ouverts.append(lieu)
            agent.lieux = lieux_ouverts
            # Sa destination est un module de la station : il va au lieu suivant, au
            # moins son sas d'arrivée, qui reste toujours dans ses lieux.
            if len(agent.chemin) > 0 and ferme_aux_visiteurs(simulation, agent.chemin[-1]):
                agent.chemin[-1] = agent.lieux.pop(0)


def evacuer(simulation, reseau, evacuation):
    """Chaque personne qui évacue et se trouve dans un nœud est :
    - sauvée si ce nœud est un sas ;
    - piégée si elle n'a aucun chemin vers un sas (un nœud bloqué n'en a aucun) ;
    - sinon, envoyée vers le nœud suivant sur le chemin du sas le plus proche, calculé
      sur le graphe du moment (chemins_d_evacuation, epic 4).
    Les sauvés et les piégés quittent la simulation, et libèrent leur place. Appelée
    seulement après l'alarme : avant, personne n'évacue.
    Complexité : O(V² + E + A), deux Dijkstra (avec et sans fauteuil), puis A agents.
    """
    couts, suivants = chemins_d_evacuation(reseau, False)
    couts_pmr, suivants_pmr = chemins_d_evacuation(reseau, True)

    restent = []
    for agent in simulation.agents:
        if not (agent.evacue and agent.etat == "noeud"):
            restent.append(agent)
            continue

        noeud = simulation.noeuds[agent.noeud]
        suivants_de_l_agent = suivants
        if agent.pmr:
            suivants_de_l_agent = suivants_pmr

        # Ni dans un sas, ni piégée : elle continue vers le sas le plus proche.
        if noeud.type != "sas" and noeud.id in suivants_de_l_agent:
            agent.chemin = [suivants_de_l_agent[noeud.id]]
            restent.append(agent)
            continue

        # Sauvée ou piégée : elle quitte la simulation.
        noeud.occupation = noeud.occupation - 1
        if noeud.type == "sas":
            evacuation.sauves = evacuation.sauves + 1
            if noeud.id not in evacuation.charge:
                evacuation.charge[noeud.id] = 0
            evacuation.charge[noeud.id] = evacuation.charge[noeud.id] + 1
        else:
            evacuation.pieges = evacuation.pieges + 1

    simulation.agents = restent


def pas_pendant_l_incendie(simulation, reseau, evacuation, reglages, reglages_du_feu):
    """Un pas de temps pendant l'incendie : le feu avance, l'alarme sonne à la première
    détection, puis le pas de l'epic 5 se joue (pas_avec_visiteurs, demande.py), avec
    la règle de la moitié avant les déplacements et l'évacuation avant les départs.

    `reglages` : ceux de la simulation (demande.py) ; `reglages_du_feu` : ceux de
    l'incendie (incendie.py).
    Complexité : O(A + D·(V² + E)), A agents, dont D lancent un Dijkstra pendant ce pas.
    """
    avancer_le_feu(evacuation.incendie, reglages_du_feu)
    detection = False
    for noeud in evacuation.incendie.station.noeuds:
        if noeud.statut in GRAVITE:
            detection = True
    if detection and not evacuation.alarme:
        donner_l_alarme(simulation, evacuation)

    faire_demi_tour(simulation)
    faire_arriver(simulation, reseau, reglages)
    avancer(simulation)
    entrer(simulation)
    if evacuation.alarme:
        evacuer(simulation, reseau, evacuation)
    rerouter(simulation, reseau, reglages)
    partir(simulation)
    faire_visiter(simulation, reglages)

    if evacuation.alarme:
        a_bord = evacuation.presents - evacuation.sauves - evacuation.pieges
        evacuation.courbe.append(a_bord)
