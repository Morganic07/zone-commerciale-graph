"""
Routage : par où passe un visiteur pour aller à son lieu suivant.

Critère « moins encombré » (PLAN.md § 3) : le coût d'une arête est
longueur × (1 + β·τ), où τ est son taux d'occupation au dernier pas (simulation.py).
Un visiteur en fauteuil n'emprunte que des arêtes praticables en fauteuil, et personne
ne passe par un nœud ou une arête bloqués : graphe_de_navigation les retire.

Le visiteur recalcule son chemin à chaque nœud : il suit donc toujours le graphe du
moment, même quand une arête se bloque ou s'encombre.
"""

from epic4_algorithmes.moteur.chemins import dijkstra
from epic4_algorithmes.moteur.navigation import graphe_de_navigation


def itineraire(simulation, reseau, beta, en_fauteuil, depart, arrivee):
    """Le chemin le moins encombré de `depart` à `arrivee`, sans arête interdite aux
    fauteuils pour un visiteur en fauteuil. Le chemin commence par `depart`.
    Complexité : O(V² + E), celle de Dijkstra."""
    graphe = graphe_de_navigation(reseau, en_fauteuil, beta, simulation.taux)
    chemin, cout = dijkstra(graphe, depart, arrivee)
    return chemin


def rerouter(simulation, reseau, reglages):
    """Chaque visiteur dans un nœud, qui va prendre une arête, recalcule la fin de son
    chemin vers le même lieu, sur le graphe du moment.
    Complexité : O(P·(V² + E)), P visiteurs prêts à partir."""
    for agent in simulation.agents:
        pret_a_partir = agent.etat == "noeud" and len(agent.chemin) > 0
        if pret_a_partir:
            lieu = agent.chemin[-1]
            chemin = itineraire(simulation, reseau, reglages["beta"], agent.pmr, agent.noeud, lieu)
            # Le chemin commence par le nœud où il est déjà : on le retire.
            chemin.pop(0)
            agent.chemin = chemin
