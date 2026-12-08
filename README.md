# Réseau de stations spatiales

Trois stations spatiales reliées par des tunnels : on y simule la circulation des
visiteurs, puis un incendie et l'évacuation.

## Installation

Il faut Python 3.11 ou plus récent. Depuis la racine du projet :

```
python -m venv .venv
.venv\Scripts\activate          (Windows)
source .venv/bin/activate       (Linux, macOS)
pip install -e .
```

Pour lancer aussi les tests : `pip install -e ".[test]"`, puis `pytest` et `ruff check .`.

## Lancement

```
python -m serveur
```

puis ouvrir http://localhost:8000 dans le navigateur. La page marche sans connexion à
Internet : Cytoscape et la police sont copiés dans `epic3_visionneuse/web/vendor/`.

## Démonstration

Le plan occupe tout l'écran : trois stations vues de l'intérieur, avec leurs pièces,
leurs couloirs et leurs sas. La molette zoome, on glisse pour se déplacer ; les boutons
A, B, C en bas à gauche (ou les touches 1, 2, 3, ou un double-clic) entrent dans une
station, « Vue d'ensemble » (ou Échap) revient au réseau entier.

1. **Une journée calme.** Cliquez sur « ▶ Lecture » (ou appuyez sur Espace). Les
   visiteurs arrivent par les sas, visitent des pièces, puis repartent. Chaque pièce se
   remplit d'une couleur qui monte avec son taux d'occupation (5 niveaux) et écrit
   « présents / capacité » ; chaque couloir prend la couleur de son niveau.
2. **L'affluence au maximum.** Poussez le curseur « Affluence » à 60 par minute :
   les pièces se remplissent, des files d'attente se forment, et la courbe
   « Personnes encore à bord » (bouton « Courbe », en bas à droite) monte.
3. **Un feu près d'un sas.** Cliquez sur « Allumer un feu » (ou appuyez sur F), puis
   sur le carrefour A2, voisin du sas A1. La fumée se diffuse ; à la première
   détection, l'alarme sonne et la station A évacue vers ses sas. Les pastilles du haut
   comptent les sauvés et les piégés, puis donnent la durée de l'évacuation.

« ↻ » (ou R) repart d'une simulation vide. Le bouton « Présentation » (ou P) ferme les
tiroirs et agrandit tout, pour un vidéoprojecteur. Les réglages du feu (α, θ₁, θ₂, δ)
et les outils de vérification du moteur (recherche, `navigation.py`, `chemins.py`,
évacuation) sont dans le tiroir « Réglages », en haut à droite ; la légende, sous « ? ».

## Hypothèse : pas d'apesanteur

Les stations simulent la gravité (gravité artificielle). On y marche comme sur Terre :
les vitesses, débits et capacités de `epic2_donnees/donnees/parametres.json` sont donc
ceux d'une personne au sol (vitesse de marche normale : 1,34 m/s). Une personne à
mobilité réduite est une personne en fauteuil roulant.
