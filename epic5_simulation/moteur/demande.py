"""
Demande : les visiteurs arrivent par un sas, visitent 1 à 3 modules d'une station,
puis repartent par leur sas d'arrivée, où leur vaisseau est amarré.

Le déplacement (avancer, attendre une place) est dans simulation.py, le choix du
chemin dans routage.py.

Les réglages sont un dictionnaire : « arrivees_par_minute » (60 au plus), « part_pmr »
(entre 0 et 1), « duree_visite_min » et « duree_visite_max » (en secondes), et « beta »
(le poids de l'encombrement dans le choix du chemin, routage.py).
"""

import random

from epic5_simulation.moteur.routage import itineraire, rerouter
from epic5_simulation.moteur.simulation import DUREE_DU_PAS, Agent, avancer, entrer, partir


def tirer_les_modules(station):
    """De 1 à 3 modules de la station, tirés au sort, tous différents."""
    modules = []
    for noeud in station.noeuds:
        # Seuls les modules se visitent : pas les carrefours, ni les sas.
        if noeud.type == "module":
            modules.append(noeud.id)
    # random.sample tire des éléments tous différents.
    return random.sample(modules, random.randint(1, 3))


def nouveau_visiteur(simulation, reseau, reglages):
    """Crée un visiteur qui attend devant un sas tiré au sort."""
    tous_les_sas = []
    for identifiant in simulation.noeuds:
        if simulation.noeuds[identifiant].type == "sas":
            tous_les_sas.append(identifiant)
    sas_d_arrivee = random.choice(tous_les_sas)

    station_choisie = random.choice(reseau.stations)
    lieux = tirer_les_modules(station_choisie.station)
    # Après ses modules, il retourne à son sas.
    lieux.append(sas_d_arrivee)
    en_fauteuil = random.random() < reglages["part_pmr"]

    # Il part tout de suite vers son premier module.
    premier_module = lieux.pop(0)
    beta = reglages["beta"]
    chemin = itineraire(simulation, reseau, beta, en_fauteuil, sas_d_arrivee, premier_module)

    duree_min = reglages["duree_visite_min"]
    duree_max = reglages["duree_visite_max"]
    visiteur = Agent(
        pmr=en_fauteuil,
        chemin=chemin,
        lieux=lieux,
        sas=sas_d_arrivee,
        temps_de_visite=random.randint(duree_min, duree_max),
    )
    simulation.agents.append(visiteur)
    simulation.crees = simulation.crees + 1


def faire_arriver(simulation, reseau, reglages):
    """Un visiteur arrive pendant ce pas, ou aucun, au hasard.

    Avec 30 visiteurs par minute, il en arrive un avec la probabilité 30 / 60 = 0,5 à
    chaque pas d'une seconde. Il n'en arrive jamais plus d'un par pas : 60 par minute
    au plus.
    """
    probabilite = reglages["arrivees_par_minute"] * DUREE_DU_PAS / 60
    if random.random() < probabilite:
        nouveau_visiteur(simulation, reseau, reglages)


def faire_visiter(simulation, reseau, reglages):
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
            lieu_suivant = agent.lieux.pop(0)
            beta = reglages["beta"]
            chemin = itineraire(simulation, reseau, beta, agent.pmr, agent.noeud, lieu_suivant)
            # Le chemin commence par le nœud où il est déjà : on le retire.
            chemin.pop(0)
            agent.chemin = chemin
            # Pour le sas, ce temps ne sert pas : il repart dès qu'il y arrive.
            duree_min = reglages["duree_visite_min"]
            duree_max = reglages["duree_visite_max"]
            agent.temps_de_visite = random.randint(duree_min, duree_max)
            restent.append(agent)

    simulation.agents = restent


def pas_avec_visiteurs(simulation, reseau, reglages):
    """Un pas de temps complet (PLAN.md § 4.2) : arrivées, déplacements (simulation.py),
    avec le choix du chemin juste avant de partir (routage.py), puis visites.
    Complexité : O(A + D·(V² + E)), A agents, dont D lancent un Dijkstra pendant ce pas."""
    faire_arriver(simulation, reseau, reglages)
    avancer(simulation)
    entrer(simulation)
    # Entre « entrer » et « partir » : un visiteur qui vient d'entrer dans un nœud
    # choisit son chemin avant d'en ressortir.
    rerouter(simulation, reseau, reglages)
    partir(simulation)
    faire_visiter(simulation, reseau, reglages)
