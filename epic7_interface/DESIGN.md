# Charte de l'interface — trois stations spatiales

Arrêtée le 2026-12-10, à partir de la maquette `epic7_interface/maquette/` (ouvrir `index.html`
via un serveur lancé à la racine du dépôt : `python3 -m http.server`, la maquette lit les plans JSON).
Toute nouvelle partie de l'interface suit ce document ; un écart se décide et s'écrit ici.

Références d'origine : disposition en barres violettes et pastilles nuit ; stations en illustration
vectorielle plate isométrique (style « cubesats ») ; vue en coupe des modules (capsules ouvertes,
pièces éclairées) ; panneaux d'information au trait, façon HUD.

## 1. Couleurs

Cinq couleurs, chacune avec un rôle. Une couleur ne sort pas de son rôle.

| Couleur | Valeur | Rôle |
|---|---|---|
| Nuit | `#1C2743` | fond de l'écran, cartouches, contours |
| Violet | `#7E407F` | barres et boutons secondaires (fond à 50 %), noms des stations |
| Orange | `#F68834` | **le feu, et rien d'autre** (bouton « Allumer un feu », incendie) |
| Jaune | `#EBC166` | actions de lecture (Lancer, 1 pas, Recommencer), sas, alertes d'occupation |
| Cyan | `#5DFFF1` | **les données** : valeurs, courbes, graphe, tunnels en coupe |

Règles :
- **À l'intérieur des stations, le cyan est réservé au graphe.** Le décor intérieur n'en utilise jamais :
  ses accents sont en rose-violet (`MAT.rose`), ses liserés de coupe en blanc et violet.
- Les volumes des stations utilisent des teintes dérivées (lavande de la coque, bleu-violet des cellules
  solaires, or des feuilles d'isolation) : elles sont dans `MAT` (`stations.js`), cinq tons chacune.
- Bleu HUD `#3E6BFF` : équerres et lignes de rappel des panneaux d'information uniquement.

## 2. Typographie

Une seule famille, **Saira** (OFL, servie localement depuis `vendor/`).
- Libellés d'interface : 13 px, gras, majuscules, espacement 0,1 em.
- Valeurs : 15 px, extra-gras, cyan, chiffres tabulaires, **sans pastille de fond**.
- Panneaux : titre 19 px gras, chiffre clé 34 px extra-gras cyan, texte secondaire 13 px lavande.

## 3. Disposition

Le plan occupe tout l'écran ; tout le reste flotte par-dessus.

| Où | Quoi |
|---|---|
| en haut à gauche | « Mode graphe », et dessous Outils / Incendie / Légende (trois boutons égaux, même largeur que la barre du dessus) |
| en haut à droite | les statistiques (présents, sauvés, piégés, durée d'évacuation), collées à la courbe « Encore à bord » |
| coin haut droit | la courbe « Encore à bord », en panneau HUD |
| en bas | la barre de commandes : Lancer, 1 pas, Recommencer, Allumer un feu, vitesse, affluence, fauteuils |

Barres et boutons secondaires : fond violet à 50 %, contenu plein. Cartouches : fond nuit, rayon 8 px.

## 4. Les stations

Dessinées en code, en SVG, par le moteur isométrique `iso.js` : projection isométrique, lumière venant
du haut à gauche, **aplats en trois tons par face** (pas de dégradé), arêtes claires sur les dessus,
filet de reflet sur les cylindres, aucun contour noir.

| Station | Silhouette |
|---|---|
| A | une longue poutre, des capsules de part et d'autre, quatre ailes solaires plates |
| B | un anneau, six modules autour, un moyeu doré et un parasol solaire |
| C | un caisson à coque grise (touches dorées : trappe, plaques, liseré), deux ailes articulées inclinées |

Les tunnels entre stations sont des gaines annelées (tons de la coque, colliers dorés).

**Fidélité au graphe — règle absolue.** Chaque station est construite à partir de son plan JSON :
chaque nœud est placé à partir de ses coordonnées, et chaque passage physique (tube, porte, trappe)
correspond à une arête. On n'invente aucun module, aucun passage. Ce qui n'est pas dans le graphe
(ailes, moyeu de B, poutres) est de la structure : on n'y circule pas.

## 5. La coupe

En zoomant, les stations passent en coupe transparente : la coque s'efface (voile à 10 %), l'intérieur
apparaît, avec le graphe par-dessus. Début à ×1,9, coupe complète à ×2,8. Le bouton « Mode graphe »
force la coupe à tous les niveaux de zoom.

- Intérieur : capsules ouvertes côté observateur, paroi du fond claire, sol, mobilier selon l'usage
  (couchettes, labo, serre, entrepôt), cônes de lumière. Il est **assombri et désaturé** en coupe :
  le décor passe au second plan.
- Ce qui masquerait l'intérieur s'efface avec la coque : équipements de toit, moyeu de B, parasol de B.
- Graphe : arêtes en trait cyan, en pointillés ronds si elles sont interdites aux fauteuils (`pmr`
  faux ; exigence de la story 3.2) ; carrefours et modules en disque cyan plein ; sas en losange jaune ;
  identifiants en pastille nuit à liseré cyan. Aucun contour sombre autour du graphe.
- Les gaines s'effacent avec la coque et laissent voir des traits cyan courbes, qui partent des sas du graphe.

## 6. Panneaux d'information

Style HUD : cadre blanc 2 px sur fond nuit translucide, équerres bleues aux coins, reflet en biais,
ligne de rappel bleue (sans pastille au bout). Le panneau d'une station se rattache à son nom ;
un clic sur le nom l'affiche ou le masque. Noms et panneaux gardent une taille constante à l'écran
et restent dans la zone visible.

## 7. Le ciel

Fond nuit, en trois couches d'étoiles qui dérivent lentement à des vitesses différentes, une nébuleuse
bleue diffuse dont la luminosité varie, des halos violets qui respirent, des étoiles qui scintillent,
chacun à son rythme. Pas de halo derrière les stations. Rien ne bouge si le système demande de
réduire les animations.

Deux planètes illustrées (`maquette/ciel/`, fond noir retiré) font partie du ciel, peintes par-dessus
les étoiles :
- une grande, proche, coupée par le coin bas gauche de l'écran, comme un horizon ; une petite,
  lointaine, dans le vide à droite, entre la station B et le bord. Au cadrage d'origine, aucune ne
  passe derrière une station ni sous un bandeau (le ciel ne suit ni le zoom ni le déplacement : une
  station déplacée passe devant elles) ;
- leurs couleurs d'origine ne sont pas gardées : un filtre SVG les repeint en bichromie dans une gamme
  de `MAT` (bleu-violet de la coque pour la grande, violet et rose-violet du décor pour la petite),
  mêlée au bleu nuit selon la distance (voile de 32 % et 45 %). Jamais de cyan ni d'orange ;
- lumière venant du haut à gauche, comme les stations : un dégradé nuit assombrit le côté opposé,
  une atmosphère violette très douce les détache du fond ;
- elles dérivent plus lentement que les étoiles (la lointaine presque pas), et s'arrêtent avec le reste
  du ciel si le système demande de réduire les animations ;
- leur surface tourne très légèrement (`planetes.js`, WebGL) : elle oscille de ± 18° (la grande, aller-retour
  en 48 s) et ± 20° (la petite, 70 s), avec le bombé d'une sphère ; l'ombre en croissant et l'atmosphère
  restent fixes. Une oscillation et non un tour complet : l'illustration n'a qu'une face. Sans WebGL,
  la planète reste l'image fixe ; en mouvement réduit, la surface est dessinée au repos.

## 8. Simulation et incendie (décisions du 2026-12-10)

- **Occupation** (5 niveaux de τ, `palette.py`) : échelle propre à la charte, du cyan pâle (vide) au
  jaune (plein), avec un anneau jaune vif au niveau 5. Pas de vert ni de rouge : l'orange reste au feu.
  `palette.py` n'est pas modifié, seule la page traduit les niveaux en couleurs.
- **Visiteurs** : en coupe, un point blanc par visiteur qui suit le graphe ; s'il est en fauteuil, un
  carré rose-violet clair (`#E8C3E6`, palette du décor), pour le distinguer d'un coup d'œil ;
  un triangle s'il évacue (rose-violet aussi s'il est en fauteuil). En vue extérieure, seulement des lueurs qui circulent dans les tunnels ;
  l'occupation se lit dans les panneaux et la barre des statistiques.
- **Outils** : tous les outils de la visionneuse sont gardés, rangés dans deux tiroirs au style HUD.
  « Outils » : navigation, chemins (trois critères), évacuation (les filtres et « Recharger les
  fichiers » ont été retirés le même jour : recharger la page relit les fichiers) ; « Incendie » : paramètres de
  l'incendie (α, θ₁, θ₂, δ). Leurs résultats se dessinent sur le graphe, en coupe.

## 9. Interactions

- Molette (ou pincement du pavé tactile) : zoom autour du pointeur. Glisser le fond : déplacer la vue.
- Glisser une station (ou flèches au clavier) : la déplacer ; ses tunnels suivent.
- Clic ou Entrée sur le nom d'une station : son panneau d'information.
- Focus clavier visible partout (contour cyan).
