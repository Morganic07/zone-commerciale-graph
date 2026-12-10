# Réseau de trois stations spatiales

Modélisation et simulation d'un réseau de trois stations reliées par des tunnels : graphes,
itinéraires, flux de visiteurs, puis évacuation en cas d'incendie. L'interface montre les stations
en illustration isométrique ; en zoomant, elles s'ouvrent et laissent voir leur graphe.

## Installation

Il faut Python 3.11 ou plus récent.

```bash
python3 -m venv .venv
.venv/bin/pip install -e .
```

Pour les tests et le lint, installer aussi les dépendances de test :

```bash
.venv/bin/pip install -e ".[test]"
```

## Lancement

Depuis la racine du projet :

```bash
.venv/bin/python -m serveur
```

puis ouvrir http://localhost:8000. Le serveur relit les fichiers JSON à chaque chargement de la page :
après une modification d'un fichier, il suffit de recharger la page.

## Démonstration

1. **Voir les stations.** Zoomez à la molette sur une station : sa coque s'efface et son graphe
   apparaît (modules, carrefours, sas). Le bouton « Graphe » (en haut à gauche) ouvre toutes les
   stations d'un coup. Glissez le fond pour déplacer la vue, une station pour la déplacer ; cliquez
   sur le nom d'une station pour son panneau d'information.
2. **Une journée calme.** Réglez l'affluence vers 10 par minute, la vitesse à 20 pas/s, puis
   « Lancer ». Les visiteurs, des astronautes (assis dans un fauteuil roulant pour les personnes à
   mobilité réduite), arrivent par les sas, circulent dans les tunnels (sur une lueur cyan), visitent
   des modules et repartent ; dans les stations, on les voit en coupe. La barre du haut, la courbe
   « Encore à bord » (bouton « Courbe », en haut à droite) et les panneaux suivent ; en coupe,
   chaque nœud prend la couleur de son occupation, du cyan (vide) au jaune (plein).
3. **L'affluence au maximum.** Poussez l'affluence à 60 par minute : les nœuds jaunissent, des files
   se forment au bout des arêtes saturées.
4. **Un feu près d'un sas.** « Allumer un feu », puis cliquez sur un nœud voisin d'un sas (A2, par
   exemple). Les flammes montent du nœud ; la fumée se diffuse en bouffées, du nœud le plus enfumé
   vers les moins enfumés. Quand un capteur la détecte, l'alarme se déclenche : la station luit en
   rouge et des gyrophares tournent sur ses carrefours. Les nœuds enfumés (nuage) puis bloqués
   (hachures, badge rouge) se marquent, les écoutilles des arêtes bloquées se ferment, et les
   occupants évacuent vers le sas le plus proche (flèche cyan au-dessus de la tête). La barre du
   haut donne les sauvés, les piégés, puis la durée de l'évacuation.
   « Recommencer » éteint le feu et repart d'une station vide.

Les outils des algorithmes (navigation, comparaison des trois chemins, évacuation) sont
dans le tiroir « Outils » ; les paramètres de l'incendie (α, θ₁, θ₂, δ) dans « Incendie » ; la
légende dans « Légende ».

## Hypothèse : pas d'apesanteur

Les stations simulent la gravité (gravité artificielle). On y marche comme sur Terre :
les vitesses, débits et capacités de `epic2_donnees/donnees/parametres.json` sont donc
ceux d'une personne au sol (vitesse de marche normale : 1,34 m/s). Une personne à
mobilité réduite est une personne en fauteuil roulant.
