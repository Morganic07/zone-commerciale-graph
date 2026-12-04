"""
Incendie : la fumée se diffuse dans une station, puis les capteurs la détectent.

L'incendie est limité à une station : la fumée ne passe pas par les tunnels. On distingue
(PLAN.md 5.2) :
- l'état réel : `niveau_fumee` d'un nœud, entre 0 et 100 ; c'est lui qui agira sur la
  vitesse et la capacité ;
- le statut connu : `statut` d'un nœud ou d'une arête (« libre », « enfumé » ou
  « bloqué »), déduit de la fumée détectée ; c'est lui qui sert au calcul des chemins,
  car graphe_de_navigation (epic 4) retire ce qui est bloqué.

Les réglages sont un dictionnaire (valeurs de départ dans donnees/incendie.json) :
« alpha » (le coefficient de diffusion α, entre 0 et 1), « intensite » (la fumée ajoutée
à chaque pas aux nœuds en feu, le terme s_v), « theta1 » et « theta2 » (les seuils
« enfumé » et « bloqué », 0 < θ1 < θ2 < 100), et « delta » (le retard de détection des
nœuds sans capteur, en pas).
"""

from dataclasses import dataclass


@dataclass
class Incendie:
    """Tout ce que l'incendie garde d'un pas à l'autre."""

    station: object  # la station en feu
    en_feu: list  # identifiants des nœuds en feu
    historique: list  # fumée des δ + 1 derniers pas, du plus ancien au plus récent


def photographier_la_fumee(station):
    """La fumée de chaque nœud à cet instant : {identifiant: niveau}. Complexité : O(V)."""
    photo = {}
    for noeud in station.noeuds:
        photo[noeud.id] = noeud.niveau_fumee
    return photo


def declencher_l_incendie(station, en_feu):
    """Met le feu aux nœuds `en_feu` de la station, tous à t = 0."""
    return Incendie(station=station, en_feu=en_feu, historique=[photographier_la_fumee(station)])


# Diffusion de la fumée (story 6.1)


def diffuser_la_fumee(incendie, reglages):
    """Un pas de diffusion, par la règle de la consigne (PLAN.md § 5.1) :

        f_v(t+1) = min(100, f_v(t) + α · Σ_u (f_u(t) − f_v(t))⁺ + s_v(t))

    où u parcourt les voisins de v, (x)⁺ = max(x, 0), et s_v vaut « intensite » pour un
    nœud en feu, 0 sinon. Un nœud ne reçoit de la fumée que de ses voisins plus enfumés
    que lui : elle ne diminue jamais.

    Les voisins sont non orientés : la fumée ignore le sens des arêtes, et aussi leur
    statut (une arête bloquée pour les visiteurs laisse passer la fumée).

    Les nouveaux niveaux sont tous calculés à partir des anciens avant d'être écrits :
    l'ordre des nœuds ne change pas le résultat.
    Complexité : O(V + E).
    """
    ancienne = photographier_la_fumee(incendie.station)
    voisins = {}
    for noeud in incendie.station.noeuds:
        voisins[noeud.id] = []
    for arete in incendie.station.aretes:
        voisins[arete.source].append(arete.cible)
        voisins[arete.cible].append(arete.source)

    for noeud in incendie.station.noeuds:
        apport = 0
        for voisin in voisins[noeud.id]:
            apport = apport + max(ancienne[voisin] - ancienne[noeud.id], 0)

        niveau = ancienne[noeud.id] + reglages["alpha"] * apport
        if noeud.id in incendie.en_feu:
            niveau = niveau + reglages["intensite"]
        noeud.niveau_fumee = min(100, niveau)


def fumee_de_l_arete(arete, noeuds):
    """Fumée d'une arête : le maximum de celle de ses deux extrémités (PLAN.md § 5.1),
    car un passage est aussi enfumé que son bout le plus enfumé.
    `noeuds` : identifiant → nœud."""
    return max(noeuds[arete.source].niveau_fumee, noeuds[arete.cible].niveau_fumee)


# Détection (story 6.2)

# Gravité des statuts détectés ; « libre » et « sortie » (celui des sas) n'y sont pas :
# leur gravité est nulle.
GRAVITE = {"enfumé": 1, "bloqué": 2}


def plus_grave(statut, autre):
    """Le plus grave des deux statuts ; à gravité égale, le premier. Un sas garde ainsi
    son statut « sortie » tant qu'il n'est pas enfumé."""
    if GRAVITE.get(autre, 0) > GRAVITE.get(statut, 0):
        return autre
    return statut


def detecter(incendie, reglages):
    """Met à jour les statuts connus d'après la fumée (PLAN.md § 5.2).

    - Un nœud est « bloqué » au-delà de θ2, « enfumé » au-delà de θ1 (au-delà =
      strictement plus).
    - Un nœud avec capteur lit sa fumée du moment : son statut change au pas où il
      franchit un seuil.
    - Un nœud sans capteur lit la plus ancienne fumée de l'historique, celle d'il y a
      δ pas (ou de t = 0 avant le pas δ) : son statut change exactement δ pas plus tard.
    - Un statut ne fait que s'aggraver : un nœud déjà bloqué dans le fichier le reste.
    - Une arête prend le statut le plus grave de ses deux extrémités.

    Complexité : O(V + E).
    """
    noeuds = {}
    for noeud in incendie.station.noeuds:
        fumee_lue = noeud.niveau_fumee
        if not noeud.capteur_fumee:
            fumee_lue = incendie.historique[0][noeud.id]
        statut_lu = "libre"
        if fumee_lue > reglages["theta2"]:
            statut_lu = "bloqué"
        elif fumee_lue > reglages["theta1"]:
            statut_lu = "enfumé"
        noeud.statut = plus_grave(noeud.statut, statut_lu)
        noeuds[noeud.id] = noeud

    for arete in incendie.station.aretes:
        extremites = plus_grave(noeuds[arete.source].statut, noeuds[arete.cible].statut)
        arete.statut = plus_grave(arete.statut, extremites)


def avancer_le_feu(incendie, reglages):
    """Un pas de l'incendie : la fumée se diffuse, puis les capteurs la détectent.
    Complexité : O(V + E)."""
    diffuser_la_fumee(incendie, reglages)

    # On garde la fumée des δ + 1 derniers pas : la plus ancienne est celle d'il y a δ pas.
    incendie.historique.append(photographier_la_fumee(incendie.station))
    if len(incendie.historique) > reglages["delta"] + 1:
        incendie.historique.pop(0)

    detecter(incendie, reglages)


# Effets sur la circulation (story 6.3)

def facteur_de_la_fumee(fumee):
    """Part de la vitesse et du débit qui reste dans une fumée de niveau `fumee` :
    1 sans fumée, 0,5 à 100, en proportion entre les deux (PLAN.md § 5.3). Moins de
    visibilité, moins de vitesse, donc moins de débit. Le 0,5 est une hypothèse
    (epic9_rapport/sources.md) : il ne tombe pas à 0, pour que personne ne reste
    immobile dans la fumée."""
    return 1 - fumee / 200


def faire_demi_tour(simulation):
    """Règle de la moitié (PLAN.md § 5.3) : une personne engagée sur une arête bloquée
    continue si elle en a parcouru au moins la moitié, et fait demi-tour sinon.

    Après un demi-tour, elle a parcouru plus de la moitié de l'arête dans l'autre sens :
    elle ne fait donc demi-tour qu'une fois. Dans les deux cas, elle recalcule son chemin
    au nœud où elle arrive (rerouter, demande.py), vers la même destination.
    Complexité : O(A), A agents.
    """
    for agent in simulation.agents:
        if agent.etat == "arete":
            arete = simulation.aretes[(agent.noeud, agent.chemin[0])]
            if arete.statut == "bloqué" and agent.position < arete.longueur / 2:
                destination = agent.chemin[-1]
                retour = agent.noeud
                agent.noeud = agent.chemin[0]
                agent.chemin = [retour, destination]
                agent.position = arete.longueur - agent.position
