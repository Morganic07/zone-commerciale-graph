"""
Demande : les visiteurs arrivent par un sas, visitent 1 à 3 modules d'une station,
puis repartent par leur sas d'arrivée, où leur vaisseau est amarré.

Le déplacement (avancer, attendre une place) est dans simulation.py. Le choix du chemin
est ici (rerouter) : critère « moins encombré » (PLAN.md § 3), le coût d'une arête est
longueur × (1 + β·τ), où τ est son taux d'occupation au dernier pas. Un visiteur en
fauteuil n'emprunte que des arêtes praticables en fauteuil, et personne ne passe par un
nœud ou une arête bloqués : graphe_de_navigation les retire.

Pendant un incendie (epic 6), la station en feu est fermée : plus personne n'y arrive,
et seuls ses sas restent sur les trajets des visiteurs (PLAN.md § 5.4).

Les réglages sont un dictionnaire : « arrivees_par_minute » (60 au plus), « part_pmr »
(entre 0 et 1), « duree_visite_min » et « duree_visite_max » (en secondes), et « beta »
(le poids de l'encombrement dans le choix du chemin).
"""

import random

from epic4_algorithmes.moteur.chemins import chemins_d_evacuation, dijkstra
from epic4_algorithmes.moteur.navigation import graphe_de_navigation
from epic5_simulation.moteur.simulation import (
    DUREE_DU_PAS,
    Agent,
    avancer,
    dans_la_station_fermee,
    entrer,
    ferme_aux_visiteurs,
    partir,
)


def nouveau_visiteur(simulation, reseau, reglages):
    """Crée un visiteur qui attend devant un sas tiré au sort. La station fermée n'en
    reçoit aucun, ni par ses sas, ni dans ses modules."""
    tous_les_sas = []
    for identifiant in simulation.noeuds:
        ferme = dans_la_station_fermee(simulation, identifiant)
        if simulation.noeuds[identifiant].type == "sas" and not ferme:
            tous_les_sas.append(identifiant)
    sas_d_arrivee = random.choice(tous_les_sas)

    # De 1 à 3 modules d'une station tirée au sort. Seuls les modules se visitent :
    # pas les carrefours, ni les sas.
    stations_ouvertes = []
    for station_placee in reseau.stations:
        if station_placee.id != simulation.station_fermee:
            stations_ouvertes.append(station_placee)
    station_choisie = random.choice(stations_ouvertes)
    modules = []
    for noeud in station_choisie.station.noeuds:
        if noeud.type == "module":
            modules.append(noeud.id)
    # random.sample tire des éléments tous différents.
    lieux = random.sample(modules, random.randint(1, 3))
    # Après ses modules, il retourne à son sas.
    lieux.append(sas_d_arrivee)

    # Son chemin : entrer dans son sas, puis aller à son premier module. Il ne contient
    # que ces deux lieux : rerouter trace la route une fois qu'il est dans le sas.
    premier_module = lieux.pop(0)
    en_fauteuil = random.random() < reglages["part_pmr"]
    duree_min = reglages["duree_visite_min"]
    duree_max = reglages["duree_visite_max"]
    visiteur = Agent(
        pmr=en_fauteuil,
        chemin=[sas_d_arrivee, premier_module],
        lieux=lieux,
        temps_de_visite=random.randint(duree_min, duree_max),
    )
    simulation.agents.append(visiteur)
    simulation.crees = simulation.crees + 1


def sans_la_station_fermee(graphe, simulation):
    """Le graphe sans les nœuds de la station fermée, sauf ses sas : on ne la traverse
    plus, mais on peut encore s'amarrer à ses sas. Complexité : O(V + E)."""
    ouvert = {}
    for noeud in graphe:
        if not ferme_aux_visiteurs(simulation, noeud):
            ouvert[noeud] = []
            for voisin, cout_du_passage in graphe[noeud]:
                if not ferme_aux_visiteurs(simulation, voisin):
                    ouvert[noeud].append((voisin, cout_du_passage))
    return ouvert


def rerouter(simulation, reseau, reglages):
    """Chaque visiteur dans un nœud, qui va prendre une arête, calcule son chemin vers
    sa destination (le dernier nœud de son chemin), sur le graphe du moment.

    Il le recalcule donc à chaque nœud : il suit toujours le graphe du moment, même
    quand une arête se bloque ou s'encombre. Les personnes qui évacuent suivent un autre
    chemin (evacuation.py, epic 6).

    Pendant un incendie, la destination d'un visiteur peut être un sas bloqué par la
    fumée, celui où son vaisseau est amarré : il repart alors par le sas ouvert le plus
    proche, ou par celui où il est déjà (décision de l'utilisatrice, 2026-12-02).
    Complexité : O(P·(V² + E)), P visiteurs prêts à partir (un Dijkstra chacun).
    """
    for agent in simulation.agents:
        pret_a_partir = agent.etat == "noeud" and len(agent.chemin) > 0 and not agent.evacue
        if pret_a_partir:
            destination = agent.chemin[-1]
            graphe = graphe_de_navigation(reseau, agent.pmr, reglages["beta"], simulation.taux)
            graphe = sans_la_station_fermee(graphe, simulation)
            chemin, cout = dijkstra(graphe, agent.noeud, destination)

            if len(chemin) == 0:
                if simulation.noeuds[agent.noeud].type == "sas":
                    # Il repart par ce sas, sans finir sa visite.
                    agent.lieux = []
                    chemin = [agent.noeud]
                else:
                    # Le chemin du sas le plus proche : on suit les nœuds suivants
                    # (chemins_d_evacuation, epic 4) jusqu'à un sas.
                    couts, suivants = chemins_d_evacuation(reseau, agent.pmr)
                    chemin = [agent.noeud]
                    while chemin[-1] in suivants:
                        chemin.append(suivants[chemin[-1]])

            # Le chemin commence par le nœud où il est déjà : on le retire.
            chemin.pop(0)
            agent.chemin = chemin


def faire_visiter(simulation, reglages):
    """S'occupe des visiteurs arrivés au bout de leur chemin. Chacun :
    - repart s'il n'a plus de lieu à voir : il est alors à son sas ;
    - sinon, visite le module où il est, tant que son temps n'est pas écoulé ;
    - sinon, part vers le lieu suivant de sa liste.
    """
    restent = []
    for agent in simulation.agents:
        # Un visiteur en route continue simplement d'avancer.
        au_bout_du_chemin = agent.etat == "noeud" and len(agent.chemin) == 0
        if not au_bout_du_chemin:
            restent.append(agent)
            continue

        if len(agent.lieux) == 0:
            # Il est à son sas : il libère sa place et remonte dans son vaisseau.
            sas = simulation.noeuds[agent.noeud]
            sas.occupation = sas.occupation - 1
            simulation.repartis = simulation.repartis + 1
        elif agent.temps_de_visite > 0:
            agent.temps_de_visite = agent.temps_de_visite - DUREE_DU_PAS
            restent.append(agent)
        else:
            # Sa destination seulement : rerouter trace la route avant son départ.
            lieu_suivant = agent.lieux.pop(0)
            agent.chemin = [lieu_suivant]
            # Pour le sas, ce temps ne sert pas : il repart dès qu'il y arrive.
            duree_min = reglages["duree_visite_min"]
            duree_max = reglages["duree_visite_max"]
            agent.temps_de_visite = random.randint(duree_min, duree_max)
            restent.append(agent)

    simulation.agents = restent


def faire_arriver(simulation, reseau, reglages):
    """Un visiteur arrive pendant ce pas, ou aucun, au hasard. Avec 30 visiteurs par
    minute, il en arrive un avec la probabilité 30 / 60 = 0,5 à chaque pas d'une
    seconde. Jamais plus d'un par pas : 60 par minute au plus."""
    probabilite = reglages["arrivees_par_minute"] * DUREE_DU_PAS / 60
    if random.random() < probabilite:
        nouveau_visiteur(simulation, reseau, reglages)


def pas_avec_visiteurs(simulation, reseau, reglages):
    """Un pas de temps complet (PLAN.md § 4.2) : arrivées, déplacements (simulation.py),
    avec le choix du chemin juste avant de partir, puis visites.
    Complexité : O(A + D·(V² + E)), A agents, dont D lancent un Dijkstra pendant ce pas.
    """
    faire_arriver(simulation, reseau, reglages)
    avancer(simulation)
    entrer(simulation)
    # Entre « entrer » et « partir » : un visiteur qui vient d'entrer dans un nœud
    # choisit son chemin avant d'en ressortir.
    rerouter(simulation, reseau, reglages)
    partir(simulation)
    faire_visiter(simulation, reglages)
