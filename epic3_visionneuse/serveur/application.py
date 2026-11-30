"""Le serveur web : il charge le réseau avec le moteur et l'envoie à la page."""

import json
from pathlib import Path

from fastapi import Body, FastAPI
from fastapi.staticfiles import StaticFiles

from epic2_donnees.moteur.chargement import charger_reseau, station_en_dictionnaire
from epic2_donnees.moteur.modele import Station
from epic4_algorithmes.moteur.chemins import (
    chemin_le_moins_encombre,
    chemin_pmr,
    chemins_d_evacuation,
    plus_court_chemin,
)
from epic4_algorithmes.moteur.navigation import graphe_de_navigation
from epic5_simulation.moteur.demande import pas_avec_visiteurs
from epic5_simulation.moteur.palette import niveau
from epic5_simulation.moteur.simulation import creer_simulation

# Racine du projet : serveur/ est dans epic3_visionneuse/, lui-même à la racine.
RACINE = Path(__file__).resolve().parent.parent.parent
RESEAU_PAR_DEFAUT = RACINE / "epic2_donnees" / "donnees" / "reseau.json"
PARAMETRES = RACINE / "epic2_donnees" / "donnees" / "parametres.json"
REGLAGES_SIMULATION = RACINE / "epic5_simulation" / "donnees" / "simulation.json"
DOSSIER_WEB = RACINE / "epic3_visionneuse" / "web"


def reseau_en_dictionnaire(reseau):
    """Transforme le réseau en dictionnaire, envoyé à la page au format JSON.

    Les nœuds et les arêtes gardent les champs du format imposé, avec leurs
    identifiants préfixés (« A:SAS1 »).
    """
    liste_stations = []
    for station_du_reseau in reseau.stations:
        donnee_station = station_en_dictionnaire(station_du_reseau.station)
        donnee_station["id"] = station_du_reseau.id
        # Pour que la page dise dans quel fichier modifier un nœud ou un passage.
        donnee_station["fichier"] = station_du_reseau.fichier
        donnee_station["x"] = station_du_reseau.x
        donnee_station["y"] = station_du_reseau.y
        liste_stations.append(donnee_station)

    # Les tunnels s'écrivent comme les arêtes d'une station : on les range dans une
    # station sans nœud pour réutiliser station_en_dictionnaire.
    station_des_tunnels = Station(noeuds=[], aretes=reseau.connexions)
    liste_tunnels = station_en_dictionnaire(station_des_tunnels)["aretes"]

    return {"stations": liste_stations, "connexions": liste_tunnels}


# Ce que le serveur garde en mémoire : le chemin du fichier du réseau, la simulation
# en cours (None tant qu'on n'en a pas créé), le réseau sur lequel elle tourne, ses
# réglages (voir demande.py) et le nombre de pas déjà joués.
etat = {"chemin": None, "simulation": None, "reseau": None, "reglages": None, "pas": 0}


def donner_reseau():
    """Route GET /api/reseau : relit les fichiers JSON à chaque demande. La page l'appelle
    à l'ouverture et quand on clique sur « Recharger les fichiers ».

    Le réseau n'est pas gardé en mémoire : sinon, après une modification d'un fichier,
    la page continuerait d'afficher l'ancienne version sans qu'on s'en aperçoive.
    Les fichiers sont petits, les relire est instantané.
    """
    return reseau_en_dictionnaire(charger_reseau(etat["chemin"]))


def calculer_navigation(demande=Body()):
    """Route POST /api/navigation : lance graphe_de_navigation
    (epic4_algorithmes/moteur/navigation.py) sur le réseau des fichiers, dans la situation
    choisie sur la page.

    `demande=Body()` dit à FastAPI que `demande` est le JSON envoyé par la page.

    La demande contient :
    - « pmr » : vrai pour un trajet en fauteuil ;
    - « beta » : le coefficient β du coût longueur × (1 + β·τ) ;
    - « bloques » : la liste des nœuds à bloquer (« A:A5 »), comme pendant un incendie ;
    - « taux » : le taux d'occupation τ de certaines arêtes, sous la forme
      {"A:A2|A:A5": 0.8} (source et cible de l'arête, comme dans le fichier). C'est
      la forme qu'attend le moteur : on la lui passe telle quelle.
    Renvoie {"voisins": {nœud: [[voisin, coût], ...]}}, le résultat tel quel.
    """
    reseau = reseau_avec_bloques(demande["bloques"])
    voisins = graphe_de_navigation(reseau, demande["pmr"], demande["beta"], demande["taux"])
    return {"voisins": voisins}


def reseau_avec_bloques(bloques):
    """Charge le réseau des fichiers, puis donne le statut « bloqué » aux nœuds de la
    liste, comme le ferait le feu."""
    reseau = charger_reseau(etat["chemin"])
    for station_du_reseau in reseau.stations:
        for noeud in station_du_reseau.station.noeuds:
            if noeud.id in bloques:
                noeud.statut = "bloqué"
    return reseau


def calculer_chemin(demande=Body()):
    """Route POST /api/chemin : lance la fonction du critère choisi
    (epic4_algorithmes/moteur/chemins.py) sur le réseau des fichiers, dans la situation
    choisie sur la page. Comme pour /api/navigation, `demande` est le JSON de la page.

    La demande contient « depart » et « arrivee » (« A:A5 »), « critere » (« plus_court »,
    « moins_encombre » ou « pmr »), et, comme /api/navigation, « beta », « bloques » et
    « taux » (ces deux derniers ne servent qu'au critère « moins_encombre »).
    Renvoie {"chemin": [nœuds], "cout": coût}, ou {"chemin": [], "cout": None} s'il n'y a
    aucun chemin.
    """
    reseau = reseau_avec_bloques(demande["bloques"])
    depart = demande["depart"]
    arrivee = demande["arrivee"]

    if demande["critere"] == "moins_encombre":
        taux = demande["taux"]
        chemin, cout = chemin_le_moins_encombre(reseau, depart, arrivee, demande["beta"], taux)
    elif demande["critere"] == "pmr":
        chemin, cout = chemin_pmr(reseau, depart, arrivee)
    else:
        chemin, cout = plus_court_chemin(reseau, depart, arrivee)
    return {"chemin": chemin, "cout": cout}


def calculer_evacuation(demande=Body()):
    """Route POST /api/evacuation : lance chemins_d_evacuation
    (epic4_algorithmes/moteur/chemins.py) sur le réseau des fichiers. `demande` est le
    JSON de la page : « pmr » (vrai pour un trajet en fauteuil) et « bloques » (les nœuds
    à bloquer, comme pendant un incendie).

    Renvoie {"couts": {nœud: coût}, "suivants": {nœud: nœud suivant vers la sortie},
    "pieges": [nœuds praticables sans chemin vers une sortie]}.
    """
    reseau = reseau_avec_bloques(demande["bloques"])
    couts, suivants = chemins_d_evacuation(reseau, demande["pmr"])

    # Un nœud piégé n'est ni bloqué, ni atteint par le calcul.
    pieges = []
    for station_du_reseau in reseau.stations:
        for noeud in station_du_reseau.station.noeuds:
            if noeud.statut != "bloqué" and noeud.id not in couts:
                pieges.append(noeud.id)

    return {"couts": couts, "suivants": suivants, "pieges": pieges}


def charger_parametres():
    """Lit les valeurs physiques (parametres.json) et renvoie un dictionnaire
    nom → valeur (par exemple « vitesse_valide » → 1.34). La source de chaque valeur
    reste dans le fichier : le programme n'a besoin que du nombre."""
    with open(PARAMETRES, encoding="utf-8") as fichier:
        donnees = json.load(fichier)

    parametres = {}
    for nom in donnees:
        parametres[nom] = donnees[nom]["valeur"]
    return parametres


def creer_la_simulation(demande=Body()):
    """Route POST /api/simulation/creer : crée une simulation vide (epic5_simulation/
    moteur/simulation.py) sur le réseau des fichiers. Les visiteurs arriveront ensuite,
    pas après pas (demande.py).

    La demande contient « arrivees_par_minute » et « part_pmr » (entre 0 et 1). La durée
    des visites est lue dans epic5_simulation/donnees/simulation.json.
    Renvoie l'état de la simulation (voir etat_de_la_simulation).
    """
    reseau = charger_reseau(etat["chemin"])
    parametres = charger_parametres()
    simulation = creer_simulation(reseau, parametres["vitesse_valide"], parametres["vitesse_pmr"])

    with open(REGLAGES_SIMULATION, encoding="utf-8") as fichier:
        reglages = json.load(fichier)
    reglages["arrivees_par_minute"] = demande["arrivees_par_minute"]
    reglages["part_pmr"] = demande["part_pmr"]

    etat["reseau"] = reseau
    etat["reglages"] = reglages
    etat["simulation"] = simulation
    etat["pas"] = 0
    return etat_de_la_simulation(simulation)


def jouer_un_pas():
    """Route POST /api/simulation/pas : joue un pas de temps (arrivées, déplacements,
    visites) et renvoie le nouvel état."""
    pas_avec_visiteurs(etat["simulation"], etat["reseau"], etat["reglages"])
    etat["pas"] = etat["pas"] + 1
    return etat_de_la_simulation(etat["simulation"])


def changer_l_affluence(demande=Body()):
    """Route POST /api/simulation/affluence : change le nombre d'arrivées par minute
    de la simulation en cours (« arrivees_par_minute », 60 au plus). Les visiteurs déjà
    là ne changent pas ; les arrivées suivent dès le prochain pas (demande.py)."""
    etat["reglages"]["arrivees_par_minute"] = demande["arrivees_par_minute"]


def etat_de_la_simulation(simulation):
    """Ce que la page affiche :
    - « pas » : le nombre de pas joués (un pas = une seconde) ;
    - « noeuds » : pour chaque nœud, le nombre de personnes présentes, son taux
      d'occupation τ_v = o_v / c_v et le niveau de ce taux (palette.py) ;
    - « aretes » : pour chaque arête, rangée sous « source vers cible » comme dans la
      page, le nombre de personnes qui y marchent, celui qui attend une place à son bout
      (montré à part : une arête bouchée en aval ne voit plus entrer personne, son τ_e
      paraît donc faible), son taux τ_e du dernier pas et le niveau de ce taux ;
    - « compteurs » : le nombre d'agents dans chaque état, dont ceux en visite dans un
      module, et le nombre de visiteurs arrivés (« crees ») et repartis depuis le début ;
    - « agents » : pour chaque agent, de quoi le dessiner (voir agent_en_dictionnaire).
    """
    noeuds = {}
    for identifiant in simulation.noeuds:
        noeud = simulation.noeuds[identifiant]
        taux_noeud = noeud.occupation / noeud.capacite_max
        donnee_noeud = {}
        donnee_noeud["presents"] = noeud.occupation
        donnee_noeud["taux"] = taux_noeud
        donnee_noeud["niveau"] = niveau(taux_noeud)
        noeuds[identifiant] = donnee_noeud

    # Chaque arête est rangée deux fois dans simulation.aretes (une par sens) : la
    # seconde fois, elle est déjà dans le dictionnaire.
    aretes = {}
    for couple in simulation.aretes:
        arete = simulation.aretes[couple]
        cle = arete.source + " vers " + arete.cible
        if cle in aretes:
            continue
        # Absente de simulation.taux : personne n'y est entré au dernier pas.
        taux_arete = 0
        if arete.source + "|" + arete.cible in simulation.taux:
            taux_arete = simulation.taux[arete.source + "|" + arete.cible]
        donnee_arete = {}
        donnee_arete["en_marche"] = 0
        donnee_arete["en_attente"] = 0
        donnee_arete["taux"] = taux_arete
        donnee_arete["niveau"] = niveau(taux_arete)
        aretes[cle] = donnee_arete

    compteurs = {"noeud": 0, "arete": 0, "attente": 0, "en_visite": 0}
    compteurs["crees"] = simulation.crees
    compteurs["repartis"] = simulation.repartis
    for agent in simulation.agents:
        compteurs[agent.etat] = compteurs[agent.etat] + 1
        # En visite : au bout de son chemin, donc dans un module (un visiteur revenu à
        # son sas repart pendant le pas où il y arrive).
        if agent.etat == "noeud" and len(agent.chemin) == 0:
            compteurs["en_visite"] = compteurs["en_visite"] + 1

        # Un agent qui attend devant son premier sas n'est sur aucune arête.
        sur_une_arete = agent.etat == "arete" or agent.etat == "attente"
        if sur_une_arete and agent.noeud != "":
            arete = simulation.aretes[(agent.noeud, agent.chemin[0])]
            donnee_arete = aretes[arete.source + " vers " + arete.cible]
            if agent.etat == "arete":
                donnee_arete["en_marche"] = donnee_arete["en_marche"] + 1
            else:
                donnee_arete["en_attente"] = donnee_arete["en_attente"] + 1
                # Une file au bout du couloir : le nœud d'arrivée est plein et plus
                # personne n'entre, donc τ_e tombe à 0. Le couloir est pourtant saturé :
                # il passe au niveau 5 (écart à la consigne, PLAN.md § 4.3).
                donnee_arete["niveau"] = 5

    liste_agents = []
    for agent in simulation.agents:
        liste_agents.append(agent_en_dictionnaire(simulation, agent))

    return {
        "pas": etat["pas"],
        "noeuds": noeuds,
        "aretes": aretes,
        "compteurs": compteurs,
        "agents": liste_agents,
    }


def agent_en_dictionnaire(simulation, agent):
    """Ce qu'il faut à la page pour dessiner un agent :
    - « etat » : « noeud », « arete » ou « attente » ;
    - « pmr » : vrai s'il est en fauteuil ;
    - « noeud » : le nœud où il est, ou celui qu'il vient de quitter ("" s'il n'est
      encore entré nulle part) ;
    - « suivant » : le nœud suivant de son chemin ("" s'il est arrivé) ;
    - « avance » : la part de l'arête déjà parcourue, entre 0 et 1 (0 hors d'une arête).
    """
    suivant = ""
    if len(agent.chemin) > 0:
        suivant = agent.chemin[0]

    avance = 0
    if agent.etat == "arete":
        arete = simulation.aretes[(agent.noeud, suivant)]
        # Toujours inférieur à 1 : au bout de l'arête, l'agent passe en attente.
        avance = agent.position / arete.longueur

    donnee_agent = {}
    donnee_agent["etat"] = agent.etat
    donnee_agent["pmr"] = agent.pmr
    donnee_agent["noeud"] = agent.noeud
    donnee_agent["suivant"] = suivant
    donnee_agent["avance"] = avance
    return donnee_agent


def creer_application(chemin_reseau):
    """Crée le serveur, qui lira le réseau dans ce fichier."""
    etat["chemin"] = chemin_reseau

    application = FastAPI(title="Réseau de stations spatiales")
    application.add_api_route("/api/reseau", donner_reseau, methods=["GET"])
    application.add_api_route("/api/navigation", calculer_navigation, methods=["POST"])
    application.add_api_route("/api/chemin", calculer_chemin, methods=["POST"])
    application.add_api_route("/api/evacuation", calculer_evacuation, methods=["POST"])
    application.add_api_route("/api/simulation/creer", creer_la_simulation, methods=["POST"])
    application.add_api_route("/api/simulation/pas", jouer_un_pas, methods=["POST"])
    application.add_api_route("/api/simulation/affluence", changer_l_affluence,
                              methods=["POST"])

    # Tout le reste est la page : web/index.html et ses fichiers.
    application.mount("/", StaticFiles(directory=DOSSIER_WEB, html=True))
    application.middleware("http")(sans_cache)
    return application


async def sans_cache(requete, suite):
    """Demande au navigateur de revérifier chaque fichier à chaque chargement de la page.
    Sans cela, il garde l'ancien visionneuse.js après une modification, et la page
    n'a pas les dernières corrections. Un fichier inchangé n'est pas renvoyé (réponse
    304), donc le chargement reste rapide."""
    reponse = await suite(requete)
    reponse.headers["Cache-Control"] = "no-cache"
    return reponse
