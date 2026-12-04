"""
Évacuation : un pas de simulation pendant un incendie (PLAN.md § 5.4).

Avant l'alarme, les visiteurs vont et viennent comme d'habitude (demande.py), pendant
que la fumée se diffuse. Au premier nœud détecté, l'alarme sonne :
- tous ceux qui sont dans la station en feu vont vers le sas le plus proche, recalculé
  à chaque pas ;
- la station est fermée : plus personne n'y arrive, seuls ses sas restent ouverts.

Une personne qui évacue est sauvée quand elle atteint un sas, et piégée quand plus
aucun chemin ne mène à un sas. Dans les deux cas, elle quitte la simulation.
À la fin : sauvés + piégés = présents à l'alarme.

Ce fichier est séparé d'incendie.py pour éviter une boucle d'imports : simulation.py
importe incendie.py, et ce fichier importe simulation.py.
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
    Incendie,
    avancer_le_feu,
    faire_demi_tour,
    photographier_la_fumee,
)


@dataclass
class Evacuation:
    """Tout ce que l'évacuation garde d'un pas à l'autre, et ses résultats."""

    incendie: object  # l'incendie de la station (incendie.py)
    station: str  # identifiant de la station en feu
    charge: dict  # sas → nombre de personnes sauvées par ce sas
    courbe: list  # personnes encore à bord, à chaque pas depuis l'alarme
    alarme: bool = False
    presents: int = 0  # personnes dans la station au moment de l'alarme
    sauves: int = 0
    pieges: int = 0


def allumer_le_feu(reseau, en_feu):
    """Met le feu aux nœuds `en_feu`, tous dans la même station. La station est le
    début de leur identifiant : « A » pour « A:A8 »."""
    station = en_feu[0].split(":")[0]
    for station_placee in reseau.stations:
        if station_placee.id == station:
            station_en_feu = station_placee.station

    # Au départ, l'historique ne contient que la fumée de l'instant 0.
    historique = [photographier_la_fumee(station_en_feu)]
    incendie = Incendie(station=station_en_feu, en_feu=en_feu, historique=historique)
    return Evacuation(incendie=incendie, station=station, charge={}, courbe=[])


def donner_l_alarme(simulation, evacuation):
    """Ferme la station en feu, et fait évacuer ceux qui s'y trouvent.

    Une personne est dans la station si elle est dans un de ses nœuds, ou sur une arête
    entre deux de ses nœuds. Celle qui arrive par un tunnel n'y est pas encore.
    Les autres visiteurs retirent de leur liste les modules de la station ; si l'un
    d'eux était leur destination, ils vont au lieu suivant.
    Complexité : O(A), A agents.
    """
    evacuation.alarme = True
    simulation.station_fermee = evacuation.station

    for agent in simulation.agents:
        dedans = dans_la_station_fermee(simulation, agent.noeud)
        # Sur une arête, le nœud où elle mène doit aussi être dans la station.
        if agent.etat != "noeud" and dedans:
            dedans = dans_la_station_fermee(simulation, agent.chemin[0])

        if dedans:
            agent.evacue = True
            # On ne garde que le nœud où mène son arête : le reste sera recalculé.
            agent.chemin = agent.chemin[:1]
            evacuation.presents = evacuation.presents + 1
        else:
            lieux_ouverts = []
            for lieu in agent.lieux:
                if not ferme_aux_visiteurs(simulation, lieu):
                    lieux_ouverts.append(lieu)
            agent.lieux = lieux_ouverts
            # Sa destination est fermée : il va au lieu suivant. Il en reste au moins
            # un, son sas d'arrivée, qui n'est jamais fermé.
            if len(agent.chemin) > 0:
                if ferme_aux_visiteurs(simulation, agent.chemin[-1]):
                    agent.chemin[-1] = agent.lieux.pop(0)


def evacuer(simulation, reseau, evacuation):
    """S'occupe de chaque personne qui évacue et qui est dans un nœud :
    - dans un sas, elle est sauvée ;
    - sans chemin vers un sas, elle est piégée ;
    - sinon, elle part vers le nœud suivant sur le chemin du sas le plus proche
      (chemins_d_evacuation, epic 4).
    Les sauvés et les piégés quittent la simulation et libèrent leur place.
    Complexité : O(V² + E + A), deux Dijkstra (avec et sans fauteuil), puis A agents.
    """
    couts, suivants = chemins_d_evacuation(reseau, False)
    couts_pmr, suivants_pmr = chemins_d_evacuation(reseau, True)

    restent = []
    for agent in simulation.agents:
        # Seuls ceux qui évacuent et sont dans un nœud sont concernés.
        evacue_dans_un_noeud = agent.evacue and agent.etat == "noeud"
        if not evacue_dans_un_noeud:
            restent.append(agent)
            continue

        noeud = simulation.noeuds[agent.noeud]
        suivants_de_l_agent = suivants
        if agent.pmr:
            suivants_de_l_agent = suivants_pmr

        # Pas encore dans un sas, mais un chemin y mène : elle continue.
        dans_un_sas = noeud.type == "sas"
        a_un_chemin = noeud.id in suivants_de_l_agent
        if not dans_un_sas and a_un_chemin:
            agent.chemin = [suivants_de_l_agent[noeud.id]]
            restent.append(agent)
            continue

        # Sauvée ou piégée : elle quitte la simulation.
        noeud.occupation = noeud.occupation - 1
        if dans_un_sas:
            evacuation.sauves = evacuation.sauves + 1
            if noeud.id not in evacuation.charge:
                evacuation.charge[noeud.id] = 0
            evacuation.charge[noeud.id] = evacuation.charge[noeud.id] + 1
        else:
            evacuation.pieges = evacuation.pieges + 1

    simulation.agents = restent


def pas_pendant_l_incendie(simulation, reseau, evacuation, reglages, reglages_du_feu):
    """Un pas de temps pendant l'incendie : le feu avance, l'alarme sonne à la première
    détection, puis on joue le pas habituel (comme pas_avec_visiteurs, demande.py), avec
    le demi-tour avant les déplacements et l'évacuation avant les départs.

    `reglages` : ceux de la simulation (demande.py) ; `reglages_du_feu` : ceux de
    l'incendie (incendie.py).
    Complexité : O(A + D·(V² + E)), A agents, dont D lancent un Dijkstra pendant ce pas.
    """
    detection = avancer_le_feu(evacuation.incendie, reglages_du_feu)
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
