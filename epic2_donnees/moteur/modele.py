"""Modèle de données d'une station : nœuds et arêtes.

Les noms des champs sont ceux du format JSON imposé par la consigne (§ 2.3).
"""

from dataclasses import dataclass


@dataclass
class Noeud:
    """Un nœud d'une station : un module (« module », qu'on visite), une jonction
    (« carrefour ») ou un sas (« sas »), par où l'on entre dans la station et par où
    l'on en sort. Ces trois valeurs remplacent celles de la consigne (magasin, sanitaire,
    carrefour, sortie) : voir PLAN.md § 2.1."""

    id: str
    type: str  # « module », « carrefour » ou « sas »
    capacite_max: int  # nombre maximal de personnes
    occupation: int  # nombre de personnes présentes
    capteur_fumee: bool
    niveau_fumee: float  # entre 0 et 100
    statut: str  # « libre », « enfumé », « bloqué » ou « sortie » (celui des sas)
    x: float = 0  # position sur le plan (0 si le fichier n'en donne pas)
    y: float = 0


@dataclass
class Arete:
    """Un passage entre deux nœuds.
    Si `sens` vaut « unique », on ne peut aller que de `source` vers `cible`."""

    source: str
    cible: str
    capacite_max: float  # nombre maximal de personnes par seconde
    longueur: float  # en mètres
    statut: str  # « libre », « enfumé » ou « bloqué »
    sens: str  # « bidirectionnel » ou « unique »
    pmr: bool  # praticable en fauteuil roulant


@dataclass
class Station:
    """Le graphe d'une station."""

    noeuds: list[Noeud]
    aretes: list[Arete]


@dataclass
class StationDuReseau:
    """Une station placée dans le réseau. Ses nœuds ont des identifiants préfixés
    par celui de la station : « A:LAB1 » est le nœud LAB1 de la station A."""

    id: str
    station: Station
    fichier: str  # chemin du plan, relatif au dossier du réseau (« stations/A.json »)
    x: float = 0  # position sur la vue d'ensemble (0 si le fichier n'en donne pas)
    y: float = 0


@dataclass
class Reseau:
    """Le réseau : des stations, et les tunnels (connexions) qui relient le sas d'une
    station au sas d'une autre. Les visiteurs arrivent par les sas (PLAN.md § 2.2)."""

    stations: list[StationDuReseau]
    connexions: list[Arete]
