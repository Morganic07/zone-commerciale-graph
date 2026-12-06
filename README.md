# Réseau de stations spatiales

Modélisation et simulation d'un réseau de trois stations spatiales reliées par des tunnels :
graphes, flux de personnes, évacuation en cas d'incendie. Projet de théorie des graphes.
Le détail des choix est dans `PLAN.md`, l'avancement dans `AVANCEMENT.md`.

## Installation

Il faut Python 3.11 ou plus récent. Depuis la racine du projet :

```
python -m venv .venv
```

Activer l'environnement :

- Linux et macOS : `source .venv/bin/activate`
- Windows (PowerShell) : `.venv\Scripts\Activate.ps1`

Puis installer le projet :

```
pip install -e .
```

## Lancer le serveur

```
python -m serveur
```

Ouvrir ensuite <http://localhost:8000> dans un navigateur. Pour arrêter le serveur :
`Ctrl + C` dans le terminal.

## Faire la démonstration

La page affiche le réseau, une rangée d'indicateurs (visiteurs arrivés, sauvés, piégés,
durée d'évacuation) et la courbe des personnes encore à bord. Les réglages sont dans les
panneaux à droite, repliés au départ : cliquer sur un titre pour l'ouvrir.

1. **Journée calme.** Ouvrir le panneau `simulation.py`, laisser l'affluence à 30 par
   minute et cliquer sur « ▶ Lecture ». Les visiteurs arrivent par les sas, visitent des
   modules et repartent. Le compteur « visiteurs arrivés » monte.
2. **Affluence au maximum.** Pendant la lecture, mettre le curseur d'affluence à 60 par
   minute. Les nœuds et les arêtes passent du vert au rouge, et des files d'attente se
   forment (voir la légende à gauche).
3. **Un feu près d'un sas.** Ouvrir le panneau `incendie.py`, cliquer sur « 🔥 Allumer un
   feu », puis sur un nœud d'une station, près d'un sas. La fumée se diffuse, l'alarme
   sonne à la première détection, et la station évacue. Les indicateurs « sauvés »,
   « piégés » et « durée d'évacuation » se remplissent, et la courbe descend jusqu'à zéro.
4. **Recommencer.** Le bouton « ↻ Recommencer » repart d'une simulation vide, sans feu.

Rien ne doit s'afficher en rouge dans la console du navigateur (touche F12).

## Lancer les tests

```
pip install -e ".[test]"
pytest
ruff check .
```

# Hypothèse : pas d'apesanteur

Les stations simulent la gravité (gravité artificielle). On y marche comme sur Terre :
les vitesses, débits et capacités de `epic2_donnees/donnees/parametres.json` sont donc
ceux d'une personne au sol (vitesse de marche normale : 1,34 m/s). Une personne à
mobilité réduite est une personne en fauteuil roulant.
