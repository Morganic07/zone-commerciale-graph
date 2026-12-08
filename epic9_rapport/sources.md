# Sources des valeurs physiques

Les valeurs sont dans `donnees/parametres.json`. Chacune cite une source datée, ou bien
est marquée « hypothèse » avec son raisonnement ; le programme refuse de charger une
valeur qui n'a ni l'un ni l'autre.

Hypothèse de modélisation : les stations ont une gravité artificielle. Les occupants se
déplacent donc comme sur Terre, et les valeurs viennent des études de foule et de
mobilité au sol. Une personne à mobilité réduite est une personne en fauteuil roulant.

## Valeurs sourcées

| Paramètre | Valeur | Source |
|---|---|---|
| Vitesse d'une personne valide | 1,34 m/s | Weidmann (1993) |
| Vitesse d'une personne en fauteuil roulant | 0,67 m/s | Huang et al. (2025) |
| Débit maximal par mètre de largeur | 1,37 personne/(m·s) | Green Guide, 5e édition (2008) |
| Surface minimale par personne | 0,25 m² | Green Guide, 5e édition (2008) |

### Vitesse d'une personne valide : 1,34 m/s

U. Weidmann, *Transporttechnik der Fussgänger*, Institut für Verkehrsplanung, ETH Zürich,
Schriftenreihe Nr. 90, 1993.
<https://research-collection.ethz.ch/handle/20.500.11850/242008>

Vitesse moyenne de marche libre, compilée à partir de nombreuses études ; écart-type
d'environ 0,26 m/s.

### Vitesse d'une personne en fauteuil roulant : 0,67 m/s

Y. Huang, C. Shi, S. Dong, S. Zhang, L. Xu, G. Nian, « Measuring spatial accessibility
for wheelchair users: A case study in a Chinese campus », *PLoS One* 20(12), e0335663,
2025. <https://doi.org/10.1371/journal.pone.0335663>

Vitesse moyenne mesurée sur 30 participants en fauteuil roulant manuel, sans aide, sur
un chemin plat. Les fauteuils électriques n'étaient pas étudiés.

### Débit maximal par mètre de largeur : 1,37 personne/(m·s)

*Guide to Safety at Sports Grounds* (« Green Guide »), 5e édition, Department for
Culture, Media and Sport, Royaume-Uni, 2008.

82 personnes par mètre de largeur et par minute sur un passage plat, soit
82 / 60 ≈ 1,37 personne par mètre et par seconde.

### Surface minimale par personne : 0,25 m²

Même source. 4 personnes par mètre carré est la densité maximale retenue pour une foule
en mouvement, soit 1 / 4 = 0,25 m² par personne. C'est un plafond de sécurité : un module
rempli à cette densité est bondé.

**À vérifier dans l'original** : les deux valeurs du Green Guide ont été relevées dans la
thèse de G. K. Still, qui le cite (<https://gkstill.com/CV/PhD/Chapter3.html>), et non
dans le guide lui-même.

## Hypothèses

### Vitesse et débit dans la fumée : la moitié à 100 de fumée

Facteur `1 − f/200` sur la vitesse et le débit, f entre 0 et 100 (`facteur_de_la_fumee`,
`epic6_incendie/moteur/incendie.py`). Raisonnement : la fumée réduit la visibilité, donc
la vitesse de marche, et le débit d'un passage suit la vitesse. La consigne demande une
baisse proportionnelle au niveau de fumée, sans donner de coefficient. Le minimum de 0,5
évite qu'une personne reste immobile au milieu de la fumée, ce qui en ferait une
victime sans que le modèle l'ait décidé. **À confronter dans le rapport** aux mesures
de vitesse de marche dans la fumée publiées par la littérature sur l'évacuation.

### Diffusion de la fumée : α = 0,02 et s = 1

Valeurs de `epic6_incendie/donnees/incendie.json` (décision de l'utilisatrice,
2026-12-02). La consigne ne donne aucune valeur, et α comme s n'ont pas d'unité
physique mesurable. On les règle donc sur des durées que l'on peut comparer à la
réalité :
- **le nœud en feu devient intenable en θ2 / s pas**, car sa fumée ne fait que monter :
  avec s = 1 et θ2 = 60, une minute ;
- **toute la station est intenable en 3 min 30 environ** (station A, feu en A8). C'est
  l'ordre de grandeur de l'embrasement généralisé d'une pièce meublée moderne, moins de
  5 minutes : S. Kerber, « Analysis of Changing Residential Fire Dynamics and Its
  Implications on Firefighter Operational Timeframes », *Fire Technology* 48, 2012.
  **À vérifier dans l'original** : chiffre cité de mémoire ;
- **α est petit devant s** : la fumée s'accumule d'abord dans le module en feu, puis
  gagne ses voisins.

Étude de sensibilité (station A, feu en A8, réseau rempli pendant 600 pas à 60
arrivées par minute, trois essais par réglage, 2026-12-02) :

| α | s | alarme | A8 bloqué | toute la station bloquée | piégés |
|---|---|---|---|---|---|
| 0,1 | 10 | 3 s | 7 s | 37 s | ≈ 89 % |
| 0,05 | 2 | 11 s | 31 s | 1 min 29 | ≈ 53 % |
| 0,02 | 2 | 11 s | 31 s | 3 min | ≈ 50 % |
| 0,05 | 1 | 21 s | 1 min | 2 min | ≈ 31 % |
| **0,02** | **1** | **21 s** | **1 min** | **3 min 29** | **≈ 33 %** |
| 0,05 | 0,5 | 41 s | 2 min | 3 min | ≈ 3 % |
| 0,02 | 0,5 | 41 s | 2 min | 4 min 27 | ≈ 2 % |

Le réglage retenu donne un scénario instructif : une partie des occupants est sauvée,
une partie piégée. Avec 0,1 et 10 (premier réglage), presque tout le monde est piégé ;
avec s = 0,5, presque personne. Dans les deux cas, les questions du rapport n'auraient
rien à comparer.

## Police de l'interface

### Nunito

La page de démonstration (epic 7) utilise la police Nunito, de The Nunito Project
Authors (https://github.com/googlefonts/nunito), copyright 2014. Elle est distribuée
sous la SIL Open Font License, version 1.1, qui permet de la copier et de la
redistribuer avec un logiciel. Le fichier `epic3_visionneuse/web/vendor/nunito.woff2`
(jeu de caractères latin, graisses 400 à 900) a été téléchargé depuis Google Fonts
le 2026-12-06. Le texte de la licence est copié à côté de lui, dans
`epic3_visionneuse/web/vendor/nunito-OFL.txt`.
