# DESIGN — l'interface de démonstration (epic 7)

Direction retenue le 2026-12-06 : **A · Indigo profond**. L'illustration est inspirée de
l'animation Kurzgesagt, sans rien en copier : aplats saturés, deux tons par forme (une
base et une ombre décalée), aucun contour noir, formes très arrondies, bords lumineux
blancs, fond d'espace profond. Une seule famille de teintes, l'indigo : les seules
couleurs chaudes de l'écran sont l'occupation, les sas, le feu et l'alarme, donc une
tache chaude veut toujours dire quelque chose.

Itération 2 (2026-12-07) : le plan prend tout l'écran, les stations sont vues « de
l'intérieur » (pièces, couloirs, sas) à partir des données, et la fumée suit les
niveaux de fumée du serveur. Le ciel reste celui de l'itération 1 (préféré au fond du
prototype).

## Disposition

Le plan occupe tout l'écran (`position: fixed; inset: 0`) ; tout le reste flotte
par-dessus, sur un fond translucide sans flou (`--verre`) :

| Où | Quoi |
|---|---|
| en haut à gauche | logo et titre (le titre disparaît sous 1700 px de large) |
| en haut au centre | 5 pastilles de 40 px : icône, nombre, libellé ; le détail (nœud le plus occupé) est dans l'infobulle |
| en haut à droite | « Réglages », « ? » (légende), « Présentation » |
| à gauche, sous le titre | tiroir des réglages (Démonstration, Incendie, Outils), fermé au départ |
| à droite, sous les boutons | tiroir de la légende, sur deux colonnes, fermé au départ |
| en bas à gauche | caméra : « Vue d'ensemble », puis un bouton par station |
| en bas au centre | barre de lecture : une pilule de 52 px de haut |
| en bas à droite | bouton « Courbe » avec une mini-courbe ; la courbe s'ouvre au-dessus |

Sous 1700 px de large et en mode présentation, la caméra et la courbe montent au-dessus
de la barre de lecture. Le plan laisse libres 64 px en haut et 80 px en bas quand il
cadre les stations (`BORDS_LIBRES`, camera.js).

## Palette (variables CSS de `style.css`, reprises dans `dessin.js`)

| Couleur | Valeur | Rôle |
|---|---|---|
| `--fond-profond` | `#0E0B2E` | fond de la page, hublots |
| `--espace` | `#16124A` | ciel du plan |
| `--carte` / `--carte-ombre` | `#1E1960` / `#120E3E` | onglets, outils, infobulle |
| `--verre` | `rgba(30, 25, 96, .86)` | tout ce qui flotte sur le plan |
| `--pilule` / `--pilule-survol` | `#2F2890` / `#3A32A8` | boutons secondaires |
| `coque` / `coqueOmbre` | `#2C2785` / `#221D6B` | coque des stations |
| `paroi` / `paroiOmbre` | `#3A32A8` / `#2A2380` | parois des pièces et des couloirs |
| `sol` | `#7A5A8E` | sol des pièces et des couloirs |
| `bordLumineux` | `#D8D3FF` | bords lumineux, en haut à gauche des formes |
| `--panneau` / `panneauOmbre` | `#9D93FF` / `#6F64E0` | panneaux solaires, accent |
| `--lisere` | `#0B0926` | ombres portées, fond des étiquettes |
| `lampe` | `#FFE3A3` | lampes des couloirs |
| `--sas` | `#FFC845` | anneau des sas, échelles, bouton principal, focus |
| `--tunnel` | `#57E1FF` | impulsions des tunnels, flèches d'évacuation, sauvés |
| `--feu` | `#FF6B4A` | bouton du feu, nœud visé |
| `--alarme` | `#FF3D5E` | lumière d'alarme, gyrophares, badge « bloqué », piégés |
| `--texte` / `--texte-doux` | `#F4F2FF` / `#B9B3F0` | texte |
| `combinaison` / `visiere` | `#E8E5FF` / `#2F2890` | visiteurs |

**Occupation, inchangée** (`PLAN.md` § 4.3) : `#1A9641`, `#A6D96A`, `#FDAE61`, `#F46D43`,
`#D73027`, niveaux 1 à 5, bornes 0,2 / 0,4 / 0,6 / 0,8. L'occupation ne se lit jamais
par la couleur seule : la hauteur du remplissage et l'étiquette « présents / capacité »
la disent aussi. Étiquettes : texte `--texte` sur pilule `rgba(11, 9, 38, .88)`, plus de
15:1. Texte : `--texte` sur `--carte` 13,9:1, `--texte-doux` sur `--carte` 7,9:1, texte
sombre sur `--sas` 11,3:1.

## Typographie

Nunito (OFL, `vendor/nunito.woff2`, licence dans `vendor/nunito-OFL.txt`), graisses 400
à 900, repli `"Segoe UI", system-ui, sans-serif` (les lettres grecques τ, α, θ, δ en
viennent). Étiquettes du plan : 13 px à l'écran quel que soit le zoom. Nom des
stations : au moins 16 px. Interface : 13 à 20 px. Mode présentation : × 1,25.

## Dimensions des stations (en unités du plan, celles des fichiers)

Échelle : **1 m = 20 unités**. Les valeurs physiques viennent de `parametres.json`,
envoyées par le serveur avec le réseau (champ facultatif `parametres`).

| Élément | Taille | D'où |
|---|---|---|
| Module (pièce) | surface = capacité × 0,25 m², rapport hauteur / largeur 0,68 | `surface_par_personne` ; 40 places → 76 × 52 |
| Couloir | largeur = capacité / 1,37 m | `debit_par_metre` ; capacité 2 → 29, capacité 1 → 15 |
| Carrefour | moyeu de rayon 20 | fixe : on y passe |
| Sas | anneau de rayon 24 | fixe |
| Tunnel | tube de 30 de large | fixe |
| Coque | boîte des pièces + 30 sur les côtés et en bas, 54 en haut (le nom) | |
| Panneaux solaires | 34 de haut, à 16 de la coque, au-dessus et au-dessous | les tunnels partent sur les côtés |
| Visiteur | environ 12 de haut, au moins 7 px à l'écran | |

Les zones de clic et de survol (Cytoscape) ont exactement ces tailles : une pièce, un
moyeu, un sas ou un couloir réagit sur toute sa surface.

## Les stations vues de l'intérieur

- **Module** : parois à deux tons, sol chaud, lumière du plafond, hublots, rivets, et un
  mobilier choisi d'après l'identifiant du nœud (serre, laboratoire, observatoire,
  quartiers, salon). **Ce décor est purement décoratif** : il ne dit rien des données
  (voir `epic9_rapport/ecarts.md`).
- **Carrefour** : un moyeu rond, ses écoutilles marquées tout autour.
- **Sas** : anneau d'amarrage jaune, porte étanche côté extérieur ; un petit vaisseau
  (original) y est amarré quand aucun tunnel ne part de ce côté (A1, B6, C5).
- **Couloir** : parois, sol, bord lumineux, lampes au plafond, câbles, une écoutille à
  chaque bout. **Interdit aux fauteuils** : une échelle jaune au milieu.
- **Tunnel** : long tube segmenté par des anneaux, parcouru d'impulsions cyan ; il passe
  sous les coques.
- **Coque** : deux tons, ombre décalée, bord lumineux, deux panneaux solaires à cellules,
  une antenne dont la lumière clignote, deux étincelles ; le nom en haut à gauche, puis
  la pastille et le taux d'occupation de la station.
- **Visiteurs** : petits astronautes dont les jambes se balancent en marche ; **en
  fauteuil**, une silhouette assise sur une grande roue à rayons qui tournent ; **qui
  évacue**, une flèche cyan au-dessus de la tête. Dans une pièce, les visiteurs se
  rangent sur une grille de « capacité » places qui remplit le sol ; dans un moyeu ou
  un sas, en spirale ; dans un couloir de capacité 2, sur deux files.
- **Occupation** : la pièce se remplit d'une couleur de niveau qui monte avec τ ; un
  nœud plein est entouré d'un anneau blanc qui pulse ; un couloir porte une bande de la
  couleur de son niveau (niveau 5 quand une file attend au bout). Étiquettes
  « présents / capacité » en haut des pièces, sous les moyeux et les sas ; les couloirs
  ne s'écrivent que de près (zoom ≥ 1,6) : de loin, leurs étiquettes se chevauchaient.

## Calques et performances

| Calque | Contenu | Redessiné |
|---|---|---|
| `#decor` | ciel (étoiles en parallaxe, étoile filante, planètes), puis copie du calque fixe | à chaque image |
| calque fixe (hors écran) | coques, panneaux, tunnels, couloirs, pièces, moyeux, sas (`station.js`) | au chargement, au redimensionnement, quand la vue bouge (zoom, déplacement, donc aussi quand le niveau de détail change), quand un nœud est déplacé, quand la recherche estompe des éléments |
| `#graphe` (Cytoscape) | formes invisibles pour la souris ; surlignages des outils | par Cytoscape |
| `#agents` | remplissage, lampes et alarme, impulsions, flèches, visiteurs, fumée, feu, fermetures, étiquettes (`marques.js`) | à chaque image |

- Les visiteurs et les bouffées sont des **lutins** : chaque silhouette (5 poses des
  jambes, 3 des roues, 2 sens) et chaque ton de bouffée est dessiné une fois dans une
  petite image, puis recopié. Les lutins des visiteurs sont refaits quand leur taille à
  l'écran change d'un quart d'octave.
- Les lampes d'une même couleur forment un seul tracé.
- Aucun flou (`shadowBlur`, `backdrop-filter`) : la lueur d'alarme est un trait large
  et pâle sous un trait fin.

## Zoom sémantique et caméra

| Zoom (`cy.zoom()`) | Niveau | Ce qui apparaît |
|---|---|---|
| < 0,5 | 0 | coques, pièces, couloirs, moyeux, sas ; visiteurs sans jambes |
| 0,5 à 1,6 | 1 | + mobilier, hublots, lampes des couloirs, jambes des visiteurs |
| ≥ 1,6 | 2 | + rivets, câbles, nombre de personnes et file de chaque couloir, badge « bloqué » des couloirs |

Vue d'ensemble à 1920 × 1080 : zoom ≈ 0,7. Une station : zoom ≈ 1,5 à 1,9.

- Molette et glisser : ceux de Cytoscape (zoom de 0,2 à 6).
- « Vue d'ensemble » ou Échap : tout le réseau. Boutons A, B, C, touches 1 à 3 ou
  double-clic sur une station : la caméra y glisse en 600 ms (`ease-in-out-cubic`).
  Double-clic sur le vide : vue d'ensemble.
- Case « Entrer dans la station en feu à l'alarme » (onglet Incendie), décochée au
  départ : à l'alarme, la caméra entre dans la station en feu.

## Fumée et feu

La fumée suit les nombres du serveur (`fumee` de chaque nœud, 0 à 100), sans hasard qui
les contredise : pas de fumée là où le serveur dit 0.

| Paramètre | Valeur |
|---|---|
| Naissance dans un nœud, par image | probabilité `fumee / 100 × 0,6` |
| Rayon d'une bouffée | `4 + 5 × fumee / 100` unités, +0,025 par image |
| Opacité | `0,15 + 0,3 × fumee / 100`, en fondu à la naissance et à la fin |
| Vie | 250 images ; monte de 0,12 unité par image, tourne de 0,004 rad |
| Écoulement dans un couloir | si les deux bouts diffèrent d'au moins 3 : une bouffée sur 4 images part du bout le plus enfumé vers l'autre, à 0,35 unité par image (la règle de diffusion, rendue visible) |
| Tons | fumée > 66 : brun violet chaud `#4A3448 / #6B4E5E / #8F6E70` ; > 33 : `#544A6E / #766C8E / #9A90AE` ; sinon gris violet froid et clair `#6E6A92 / #9A94B8 / #C4BFDA` ; reflet orangé `#FF9F5A` sur les bouffées du nœud en feu |
| Plafond | 260 bouffées ; baisse de 2 par image tant qu'une image dure plus de 22 ms (moins de 45 images par seconde), jusqu'à 60 ; remonte de 1 sous 18 ms |
| Voile | sur chaque nœud enfumé, `rgba(154, 148, 184, 0,45 × fumee / 100)` ; il passe sur les visiteurs, pas sur les étiquettes |

- **Feu** : lueur orangée radiale, trois langues de flamme à trois tons (`#E8453C`,
  `#FF8A3D`, `#FFC845`) qui vacillent, étincelles qui montent. Les flammes passent devant
  la fumée et les hachures.
- **Alarme** : la coque de la station en feu respire en rouge, les lampes de ses
  couloirs clignotent en rouge en vague, un gyrophare tourne sur chaque moyeu.
- **Enfumé** : pictogramme nuage sur une pastille sombre, en haut à droite du nœud.
- **Bloqué** : nœud couvert de hachures jaunes (ses écoutilles sont fermées) et badge
  rouge à croix blanche ; couloir bloqué : une écoutille fermée et hachurée à chaque bout,
  et le badge au milieu de près.
- **Piégé** : triangle d'alerte rouge ; **chemin d'évacuation** : chevrons cyan qui
  filent vers le sas le plus proche ; **sauvé** / **piégé** au départ d'un visiteur :
  anneau cyan / rouge qui s'ouvre.
- Choix du feu : après « Allumer un feu » (ou F), le nœud survolé s'entoure d'orange.

## Mouvement

| Variable | Valeur | Usage |
|---|---|---|
| `--rapide` | 150 ms | survol, appui |
| `--normale` | 300 ms | tiroirs, panneaux |
| `--lente` | 600 ms | entrée des pastilles |
| `--sortie` | `cubic-bezier(.22, 1, .36, 1)` | ease-out, par défaut |
| `--rebond` | `cubic-bezier(.34, 1.56, .64, 1)` | léger dépassement |

- Jamais de mouvement linéaire, sauf la marche des visiteurs pendant la lecture (une
  vitesse constante paraît naturelle) ; un pas joué seul glisse en ease-out.
- Les visiteurs sont interpolés entre deux pas avec `requestAnimationFrame` : le serveur
  donne à chaque agent un `numero` stable.
- Étoiles en parallaxe lente : elles suivent le déplacement du plan à 4 à 16 % de sa
  vitesse selon leur profondeur ; planètes à 3 %.
- **`prefers-reduced-motion`** : plus d'interpolation, de scintillement, de parallaxe,
  d'impulsion ni de mouvement de caméra ; la fumée est figée (des bouffées immobiles,
  d'autant plus nombreuses que la fumée est épaisse) ; toutes les marques restent.

## Données attendues du serveur

`GET /api/reseau` renvoie les stations et les tunnels, et un champ facultatif
`parametres` (`debit_par_metre`, `surface_par_personne`… de `parametres.json`) ; sans
lui, la page prend 1,37 et 0,25.

`POST /api/simulation/pas` (et `/creer`, `/incendie/allumer`) renvoie :

```json
{
  "pas": 120,
  "noeuds": {"A:A1": {"presents": 3, "taux": 0.37, "niveau": 2,
                      "fumee": 0, "statut": "libre"}},
  "aretes": {"A:A1 vers A:A2": {"en_marche": 2, "en_attente": 0, "taux": 0.25,
                                "niveau": 2, "statut": "libre"}},
  "compteurs": {"noeud": 40, "arete": 12, "attente": 3, "en_visite": 20,
                "crees": 80, "repartis": 25},
  "agents": [{"numero": 140234, "etat": "arete", "pmr": false, "noeud": "A:A1",
              "suivant": "A:A2", "avance": 0.4, "evacue": false}],
  "incendie": {"en_feu": "A:A8", "alarme": true, "presents": 60, "sauves": 12,
               "pieges": 1, "a_bord": 47, "charge": {"A:A1": 7, "A:A12": 5},
               "duree": null},
  "stations": {"A": {"presents": 40, "capacite": 120, "taux": 0.33, "niveau": 2}}
}
```

`statut` vaut `libre`, `enfumé` ou `bloqué`. `incendie` vaut `null` sans feu. La page
fonctionne si `fumee`, `statut`, `numero`, `stations` ou `incendie` manquent : sans
`numero`, les visiteurs sautent d'une position à l'autre au lieu de glisser ; sans les
autres, rien de l'incendie ni la pastille des stations ne s'affiche. Les flèches
d'évacuation viennent de `POST /api/evacuation` (`suivants`, `pieges`), appelé quand les
nœuds bloqués changent.
