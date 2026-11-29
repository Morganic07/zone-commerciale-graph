"""
Demande : les visiteurs arrivent par les sas, visitent des modules, puis repartent.

Un visiteur :
1. arrive par un sas tiré au sort, au rythme réglé (tant de visiteurs par minute) ;
2. choisit une station au hasard, puis 1 à 3 modules de cette station ;
3. va à chaque module et y reste un temps tiré au sort ;
4. retourne à son sas d'arrivée, où son vaisseau est amarré, et quitte la simulation.

Le déplacement lui-même (avancer sur les arêtes, attendre une place) est dans
simulation.py : ce fichier ne fait que dire à chaque visiteur où aller.

Les réglages sont un dictionnaire :
- « arrivees_par_minute » : le nombre de visiteurs qui arrivent par minute ;
- « part_pmr » : la part de visiteurs en fauteuil roulant, entre 0 et 1 ;
- « duree_visite_min » et « duree_visite_max » : la durée d'une visite, en secondes.
"""

import random

from epic4_algorithmes.moteur.chemins import chemin_pmr, plus_court_chemin
from epic5_simulation.moteur.simulation import DUREE_DU_PAS, Agent, pas


def chemin_du_visiteur(reseau, en_fauteuil, depart, arrivee):
    """Le chemin de `depart` à `arrivee`, sans arête interdite aux fauteuils pour un
    visiteur en fauteuil. Complexité : celle de Dijkstra."""
    if en_fauteuil:
        chemin, cout = chemin_pmr(reseau, depart, arrivee)
    else:
        chemin, cout = plus_court_chemin(reseau, depart, arrivee)
    return chemin


def duree_de_visite(reglages):
    """Le temps passé dans un module, en secondes, tiré au sort."""
    return random.randint(reglages["duree_visite_min"], reglages["duree_visite_max"])


def tirer_les_modules(station):
    """De 1 à 3 modules de la station, tirés au sort, tous différents."""
    modules = []
    for noeud in station.noeuds:
        # Seuls les modules se visitent : pas les carrefours, ni les sas.
        if noeud.type == "module":
            modules.append(noeud.id)

    # On mélange les modules, puis on garde les premiers : ils sont donc différents.
    random.shuffle(modules)
    nombre = random.randint(1, 3)
    choisis = []
    for numero in range(nombre):
        choisis.append(modules[numero])
    return choisis


def nouveau_visiteur(simulation, reseau, reglages):
    """Crée un visiteur qui attend devant un sas tiré au sort. Il entrera quand il y
    aura de la place (simulation.py)."""
    tous_les_sas = []
    for identifiant in simulation.noeuds:
        if simulation.noeuds[identifiant].type == "sas":
            tous_les_sas.append(identifiant)
    sas_d_arrivee = random.choice(tous_les_sas)

    station_choisie = random.choice(reseau.stations)
    modules = tirer_les_modules(station_choisie.station)
    en_fauteuil = random.random() < reglages["part_pmr"]

    # Il part tout de suite vers son premier module.
    premier_module = modules.pop(0)
    chemin = chemin_du_visiteur(reseau, en_fauteuil, sas_d_arrivee, premier_module)

    visiteur = Agent(
        pmr=en_fauteuil,
        chemin=chemin,
        modules=modules,
        sas=sas_d_arrivee,
        temps_de_visite=duree_de_visite(reglages),
    )
    simulation.agents.append(visiteur)
    simulation.crees = simulation.crees + 1


def faire_arriver(simulation, reseau, reglages):
    """Crée les visiteurs qui arrivent pendant ce pas.

    Avec 30 visiteurs par minute, il en arrive 0,5 par seconde : on ajoute 0,5 au
    compteur `arrivees_a_venir` à chaque pas, et un visiteur arrive chaque fois que le
    compteur atteint 1. Il en arrive donc un toutes les deux secondes.
    """
    par_pas = reglages["arrivees_par_minute"] * DUREE_DU_PAS / 60
    simulation.arrivees_a_venir = simulation.arrivees_a_venir + par_pas
    while simulation.arrivees_a_venir >= 1:
        nouveau_visiteur(simulation, reseau, reglages)
        simulation.arrivees_a_venir = simulation.arrivees_a_venir - 1


def faire_visiter(simulation, reseau, reglages):
    """S'occupe des visiteurs arrivés au bout de leur chemin. Chacun, dans l'ordre :
    - visite le module où il est, tant que son temps de visite n'est pas écoulé ;
    - sinon, part vers le module suivant de sa liste ;
    - sinon, retourne à son sas d'arrivée ;
    - sinon (il y est), repart : il libère sa place et quitte la simulation.
    """
    restent = []
    for agent in simulation.agents:
        # Un visiteur en route (sur une arête, en attente, ou pas encore au bout de son
        # chemin) continue simplement d'avancer.
        au_bout_du_chemin = agent.etat == "noeud" and len(agent.chemin) == 0
        if not au_bout_du_chemin:
            restent.append(agent)
            continue

        if agent.temps_de_visite > 0:
            agent.temps_de_visite = agent.temps_de_visite - DUREE_DU_PAS
            restent.append(agent)
        elif len(agent.modules) > 0:
            module_suivant = agent.modules.pop(0)
            chemin = chemin_du_visiteur(reseau, agent.pmr, agent.noeud, module_suivant)
            # Le chemin commence par le nœud où il est déjà : on le retire.
            chemin.pop(0)
            agent.chemin = chemin
            agent.temps_de_visite = duree_de_visite(reglages)
            restent.append(agent)
        elif agent.noeud != agent.sas:
            chemin = chemin_du_visiteur(reseau, agent.pmr, agent.noeud, agent.sas)
            chemin.pop(0)
            agent.chemin = chemin
            restent.append(agent)
        else:
            # Il est à son sas, sa visite est finie : il remonte dans son vaisseau.
            sas = simulation.noeuds[agent.noeud]
            sas.occupation = sas.occupation - 1
            simulation.repartis = simulation.repartis + 1

    simulation.agents = restent


def pas_avec_visiteurs(simulation, reseau, reglages):
    """Un pas de temps complet (PLAN.md § 4.2) : les arrivées, puis les déplacements
    (simulation.py), puis les visites et les départs.

    Complexité : O(A + D·(V² + E)), A agents, dont D changent de destination pendant
    ce pas (chacun lance un Dijkstra).
    """
    faire_arriver(simulation, reseau, reglages)
    pas(simulation)
    faire_visiter(simulation, reseau, reglages)
