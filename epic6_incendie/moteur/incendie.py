"""
Incendie : la fumée se diffuse dans une station, puis les capteurs la détectent.

La fumée reste dans la station en feu : elle ne passe pas par les tunnels.
Chaque nœud a deux informations (PLAN.md § 5.2) :
- `niveau_fumee`, la fumée réelle, de 0 à 100 : elle ralentit les visiteurs ;
- `statut`, ce que les capteurs ont vu (« libre », « enfumé » ou « bloqué ») : il sert
  au calcul des chemins, car graphe_de_navigation (epic 4) retire ce qui est bloqué.

Les réglages sont un dictionnaire (valeurs de départ dans donnees/incendie.json) :
- « alpha » : la vitesse de diffusion, entre 0 et 1 ;
- « intensite » : la fumée ajoutée à chaque pas aux nœuds en feu ;
- « theta1 » et « theta2 » : les seuils « enfumé » et « bloqué » ;
- « delta » : le retard, en pas, des nœuds sans capteur.
"""

from dataclasses import dataclass


@dataclass
class Incendie:
    """Tout ce que l'incendie garde d'un pas à l'autre."""

    station: object  # la station en feu
    en_feu: list  # identifiants des nœuds en feu
    historique: list  # la fumée des δ + 1 derniers pas, de la plus ancienne à la plus récente


def photographier_la_fumee(station):
    """La fumée de chaque nœud à cet instant : {identifiant: niveau}. Complexité : O(V)."""
    photo = {}
    for noeud in station.noeuds:
        photo[noeud.id] = noeud.niveau_fumee
    return photo


# Diffusion de la fumée (story 6.1)


def diffuser_la_fumee(incendie, reglages):
    """Un pas de diffusion, avec la règle de la consigne (PLAN.md § 5.1) :

        f_v(t+1) = min(100, f_v(t) + α · Σ_u (f_u(t) − f_v(t))⁺ + s_v(t))

    Un nœud reçoit de la fumée de chaque voisin plus enfumé que lui, et un nœud en feu
    en produit « intensite » de plus. La fumée ne diminue donc jamais.

    La fumée passe dans les deux sens d'une arête, même bloquée : seuls les visiteurs
    sont arrêtés. Tous les niveaux sont calculés avec ceux du pas d'avant, pour que
    l'ordre des nœuds ne change rien.
    Complexité : O(V + E).
    """
    ancienne = photographier_la_fumee(incendie.station)

    # Les voisins de chaque nœud, dans les deux sens.
    voisins = {}
    for noeud in incendie.station.noeuds:
        voisins[noeud.id] = []
    for arete in incendie.station.aretes:
        voisins[arete.source].append(arete.cible)
        voisins[arete.cible].append(arete.source)

    for noeud in incendie.station.noeuds:
        apport = 0
        for voisin in voisins[noeud.id]:
            ecart = ancienne[voisin] - ancienne[noeud.id]
            # Seul un voisin plus enfumé donne de la fumée.
            if ecart > 0:
                apport = apport + ecart

        niveau = ancienne[noeud.id] + reglages["alpha"] * apport
        if noeud.id in incendie.en_feu:
            niveau = niveau + reglages["intensite"]
        # La fumée ne dépasse pas 100.
        if niveau > 100:
            niveau = 100
        noeud.niveau_fumee = niveau


def fumee_de_l_arete(arete, noeuds):
    """Fumée d'une arête : celle de son bout le plus enfumé (PLAN.md § 5.1).
    `noeuds` : identifiant → nœud."""
    fumee_source = noeuds[arete.source].niveau_fumee
    fumee_cible = noeuds[arete.cible].niveau_fumee
    if fumee_source > fumee_cible:
        return fumee_source
    return fumee_cible


# Détection (story 6.2)


def gravite(statut):
    """Gravité d'un statut : 2 pour « bloqué », 1 pour « enfumé », 0 sinon (« libre »,
    ou « sortie » pour un sas)."""
    if statut == "bloqué":
        return 2
    if statut == "enfumé":
        return 1
    return 0


def plus_grave(statut, autre):
    """Le plus grave des deux statuts ; à égalité, le premier. Un sas garde ainsi son
    statut « sortie » tant qu'il n'est pas enfumé."""
    if gravite(autre) > gravite(statut):
        return autre
    return statut


def detecter(incendie, reglages):
    """Met à jour les statuts d'après la fumée (PLAN.md § 5.2), et renvoie vrai si un
    nœud de la station est enfumé ou bloqué : c'est l'alarme.

    - Au-dessus de θ2, un nœud est « bloqué » ; au-dessus de θ1, il est « enfumé ».
    - Un nœud avec capteur lit sa fumée du moment.
    - Un nœud sans capteur lit la fumée d'il y a δ pas : il voit le danger en retard.
    - Un statut ne fait que s'aggraver.
    - Une arête prend le statut le plus grave de ses deux bouts.
    Complexité : O(V + E).
    """
    alarme = False
    noeuds = {}
    for noeud in incendie.station.noeuds:
        fumee_lue = noeud.niveau_fumee
        # Sans capteur, on lit la plus ancienne fumée gardée, celle d'il y a δ pas.
        if not noeud.capteur_fumee:
            fumee_lue = incendie.historique[0][noeud.id]

        statut_lu = "libre"
        if fumee_lue > reglages["theta2"]:
            statut_lu = "bloqué"
        elif fumee_lue > reglages["theta1"]:
            statut_lu = "enfumé"
        noeud.statut = plus_grave(noeud.statut, statut_lu)

        if gravite(noeud.statut) > 0:
            alarme = True
        noeuds[noeud.id] = noeud

    for arete in incendie.station.aretes:
        statut_des_bouts = plus_grave(noeuds[arete.source].statut, noeuds[arete.cible].statut)
        arete.statut = plus_grave(arete.statut, statut_des_bouts)

    return alarme


def avancer_le_feu(incendie, reglages):
    """Un pas de l'incendie : la fumée se diffuse, puis les capteurs la détectent.
    Renvoie vrai si un nœud est détecté (voir detecter). Complexité : O(V + E)."""
    diffuser_la_fumee(incendie, reglages)

    # On garde la fumée des δ + 1 derniers pas : la plus ancienne est celle d'il y a δ pas.
    incendie.historique.append(photographier_la_fumee(incendie.station))
    if len(incendie.historique) > reglages["delta"] + 1:
        incendie.historique.pop(0)

    return detecter(incendie, reglages)


# Effets sur la circulation (story 6.3)


def facteur_de_la_fumee(fumee):
    """Part de la vitesse et du débit qui reste dans la fumée : 1 sans fumée, 0,5 à 100
    (PLAN.md § 5.3). Le 0,5 est une hypothèse (epic9_rapport/sources.md) : personne ne
    reste immobile dans la fumée."""
    return 1 - fumee / 200


def faire_demi_tour(simulation):
    """Règle de la moitié (PLAN.md § 5.3) : sur une arête qui vient d'être bloquée, une
    personne continue si elle en a fait au moins la moitié, sinon elle fait demi-tour.

    Après un demi-tour, elle a fait plus de la moitié dans l'autre sens : elle ne fait
    donc demi-tour qu'une fois. Elle recalculera son chemin au nœud où elle arrive.
    Complexité : O(A), A agents.
    """
    for agent in simulation.agents:
        if agent.etat == "arete":
            arete = simulation.aretes[(agent.noeud, agent.chemin[0])]
            bloquee = arete.statut == "bloqué"
            moins_de_la_moitie = agent.position < arete.longueur / 2
            if bloquee and moins_de_la_moitie:
                destination = agent.chemin[-1]
                retour = agent.noeud
                agent.noeud = agent.chemin[0]
                agent.chemin = [retour, destination]
                agent.position = arete.longueur - agent.position
