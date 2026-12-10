---
auteurs: ATMANI Rania<br>ABBADI Cheïma<br>PINA Morgane
cours: Théorie des graphes
titre: Modélisation et simulation d'un réseau de stations spatiales
sous_titre: Graphes, flux de personnes et évacuation en cas d'incendie
formation: Double diplôme ingénieur informatique / designer
annee: 4e année
etablissement: CY École de Design / CY Tech
date: 09/12/2026
---

## Résumé

Ce rapport présente la modélisation par les graphes d'un réseau de trois stations spatiales habitées. Il présente aussi la simulation des déplacements de leurs visiteurs et de l'évacuation en cas d'incendie. Le sujet imposé porte sur une zone commerciale. Nous l'avons transposé sans en changer la structure : un centre commercial devient une station, une zone de connexion un tunnel pressurisé, une sortie un sas. Chaque station est un graphe d'une douzaine de nœuds (modules, carrefours, sas), décrit au format JSON imposé. Le réseau complet compte 36 nœuds et 49 arêtes.

Le moteur, écrit en Python sans bibliothèque de graphes, comprend :

- un graphe de navigation orienté ;
- l'algorithme de Dijkstra pour trois critères d'itinéraire (le plus court, le moins encombré, l'accessible en fauteuil roulant) ;
- un Dijkstra multi-sources pour les distances d'évacuation ;
- une simulation multi-agents à pas de temps d'une seconde, qui respecte à chaque pas les contraintes de capacité de la consigne ;
- la diffusion de la fumée par la règle de la consigne, sa détection avec un retard pour les nœuds sans capteur, et ses effets sur la circulation.

Une interface web affiche l'état du réseau en temps simulé.

Les résultats sont mesurés sur 20 essais par scénario. Un feu dans le carrefour central A8 de la station A piège en moyenne 29 % des occupants présents à l'alarme ; un feu dans le carrefour A2, près d'un sas, en piège 12 %. Ces deux taux sont obtenus avec nos réglages, ceux qui produisent l'embrasement le plus rapide que nous jugeons plausible. Dans les deux cas, l'évacuation dure entre une et deux minutes. Les effets mesurés de la fumée et d'un retard de détection répondent aux trois questions de modélisation de la consigne.

Enfin, le graphe des propriétés est étudié sur une flotte de douze stations. Il a deux composantes connexes, trois stations et sept propriétaires y sont des points d'articulation, et le graphe orienté du contrôle majoritaire a trois cycles de contrôle croisé et une chaîne de contrôle de longueur 3.

## 1. Introduction

### 1.1 Contexte et objectifs

La consigne demande de modéliser par un graphe une zone composée de plusieurs centres commerciaux. Chaque centre est lui-même un graphe de salles, de couloirs et de sorties. Il faut ensuite simuler des flux de visiteurs, puis un incendie et l'évacuation qui s'ensuit. Les objectifs sont :

1. modéliser la zone sous forme de macro-nœuds reliés par des zones de connexion, avec des nœuds sources d'où partent les visiteurs (consigne, § 1) ;
2. définir une palette de couleurs graduelle selon le taux d'occupation, et calculer des itinéraires optimaux selon trois critères, avec leur fonction de coût et leur complexité (§ 1) ;
3. modéliser le graphe d'un centre au format JSON imposé, et simuler en temps discret les déplacements dans le respect des capacités (§ 2) ;
4. simuler la propagation de la fumée, sa détection, la mise à jour du graphe de navigation et l'évacuation, puis répondre à trois questions de modélisation (§ 3) ;
5. étudier le graphe des propriétés des centres (§ 4) ;
6. livrer le code, les tests, une simulation visuelle pas à pas et ce rapport (§ 5).

### 1.2 Démarche

Le travail a été découpé en neuf lots (« epics »), chacun livré et vérifié avant le suivant. Leur ordre est le suivant : socle, données, visionneuse, algorithmes, simulation, incendie, interface, graphe des propriétés, rapport. Chaque lot s'achève par l'affichage de ce qu'il a produit : un plan mal saisi ou un algorithme faux se repère plus vite à l'œil que dans un test. Chaque décision de modélisation a été consignée avec sa date et son motif dans le plan du projet (`PLAN.md`). Les écarts à la consigne sont rassemblés en annexe A.

Le code, les données, ce rapport et les scripts qui produisent ses chiffres et ses figures sont sur le dépôt git du projet : <https://github.com/Morganic07/zone-commerciale-graph>.

### 1.3 Organisation du rapport

La partie 2 présente la transposition du sujet et la modélisation (formats, plans, valeurs physiques). La partie 3 décrit le modèle de flux et la palette d'occupation. La partie 4 est consacrée aux itinéraires et à leurs algorithmes, la partie 5 à l'incendie et aux réponses aux questions de la consigne. La partie 6 répond aux quatre questions sur le graphe des propriétés. La partie 7 présente l'interface. La partie 8 conclut, et la partie 9 discute les limites du travail et ses prolongements possibles.

## 2. Transposition du sujet et modélisation

### 2.1 Un réseau de stations spatiales

La consigne autorise les étudiants à « modifier, enrichir ou approfondir » le socle commun, à condition que leurs choix restent cohérents et soient justifiés. Avec l'accord de l'enseignante, nous avons transposé la zone commerciale en un réseau de trois stations spatiales en orbite, du type de la Station spatiale internationale. **Le principe de la transposition est de changer l'habillage, pas la structure** : chaque élément imposé garde un équivalent exact (tableau 1).

| Consigne | Transposition |
|---|---|
| Zone commerciale | Réseau de trois stations en orbite |
| Centre commercial (macro-nœud) | Station (A, B, C) |
| Zone de connexion entre centres | Tunnel de transfert pressurisé entre deux sas |
| Nœud source (quartier, parking…) | Sas : les visiteurs y arrivent en s'amarrant |
| Magasin, sanitaire | Module (laboratoire, serre, quartiers, module d'hygiène…) |
| Couloir-carrefour | Nœud de jonction (carrefour) |
| Sortie | Sas, à la fois entrée et sortie de la station |
| Couloir, passage | Passage entre deux modules, à travers une écoutille |
| Personne à mobilité réduite | Personne en fauteuil roulant |
| Propriétaires | Agences spatiales et opérateurs privés |

Table : Tableau 1 — Correspondance entre la consigne et le sujet transposé.

**Hypothèse de gravité.** Les stations simulent la gravité par rotation : on y marche comme sur Terre. Cette hypothèse rend utilisables les données de foule et de mobilité mesurées au sol (§ 2.5) et garde son sens au profil PMR : un fauteuil roulant ne franchit ni une échelle ni une écoutille étroite.

**Pourquoi des tunnels plutôt que des navettes.** Une navette transporte des groupes à heures fixes : elle romprait le modèle de flux continu de la consigne, où une connexion a une capacité (un débit) et une longueur. Un tunnel pressurisé se modélise exactement comme une zone de connexion. C'est la part fantaisiste du sujet, que nous assumons.

### 2.2 Le réseau : macro-nœuds et tunnels

Au niveau macroscopique, chaque station est un macro-nœud qui contient son graphe interne. Les tunnels relient le sas d'une station au sas d'une autre (figure 1). Le fichier `reseau.json` donne la liste des stations, chacune avec le fichier de son plan, et celle des tunnels. Ces derniers portent les attributs exigés pour une zone de connexion : capacité, longueur et accessibilité (tableau 2).

![Vue macroscopique du réseau : trois stations (macro-nœuds) et quatre tunnels entre leurs sas, avec leur longueur et leur capacité.](figures/reseau.svg 82%)

| Tunnel | Longueur | Capacité | PMR |
|---|---:|---:|:---:|
| A12 – B1 | 100 m | 8 pers./s | oui |
| A12 – C1 | 150 m | 8 pers./s | oui |
| A1 – C1 | 200 m | 8 pers./s | oui |
| B6 – C5 | 100 m | 8 pers./s | oui |

Table : Tableau 2 — Les zones de connexion (tunnels) du réseau.

Au chargement, chaque nœud est préfixé par l'identifiant de sa station (`A:A8`), de sorte que deux stations peuvent employer les mêmes noms internes. Le réseau forme alors un seul graphe de 36 nœuds et 49 arêtes : 45 arêtes internes et 4 tunnels. Le macro-nœud n'est pas une structure de données à part : c'est le regroupement des nœuds d'une même station, que l'interface dessine comme une coque.

**Les nœuds sources sont les sas.** Chaque station a deux sas, par lesquels les visiteurs arrivent de l'extérieur en s'amarrant et par lesquels ils repartent. Une « région » de la consigne (quartier, parking) correspond donc à un sas d'arrivée.

### 2.3 Le graphe d'une station

Le format de station reprend exactement l'exemple imposé (consigne, § 2.3) : une liste `noeuds` et une liste `aretes`, avec les champs imposés. L'exemple de la consigne se charge tel quel. Les champs ajoutés sont facultatifs : `x` et `y` donnent la position d'un nœud sur le plan, pour l'affichage. L'extrait suivant montre un nœud et une arête de la station A.

```json
{"id": "A2", "type": "carrefour", "capacite_max": 48, "occupation": 0,
 "capteur_fumee": true, "niveau_fumee": 0, "statut": "libre", "x": 150, "y": 200}

{"source": "A2", "cible": "A5", "capacite_max": 1, "longueur": 12.0,
 "statut": "libre", "sens": "bidirectionnel", "pmr": true}
```

**Types de nœuds.** La consigne impose `type ∈ {magasin, sanitaire, carrefour, sortie}`. Nous employons trois valeurs :

- `module` remplace `magasin` ;
- le module d'hygiène est un `module` comme les autres, car rien dans la simulation ne le distingue d'un autre lieu de visite ;
- `sas` remplace `sortie`, car un sas est à la fois une entrée et une sortie.

Le champ `statut` garde les valeurs imposées : un sas a le statut `sortie`.

**Unités de `capacite_max`.** Le nom du champ est imposé pour les nœuds comme pour les arêtes, mais il ne mesure pas la même grandeur :

- pour un nœud, c'est un **stock** : le nombre de personnes présentes en même temps ;
- pour une arête, c'est un **débit** en personnes par seconde, comme le définit la consigne (« flux maximal de personnes par unité de temps »). Un passage se traverse, on n'y reste pas : ce qui le limite est son goulot, et c'est ce débit qui ralentit une évacuation.

**Capacités des nœuds.** Elles découlent de la surface au sol et de la densité maximale de sécurité d'une foule en mouvement, 4 personnes par m² (§ 2.5) : `c_v = surface / 0,25 m²`. Un carrefour de 12 m² accueille ainsi 48 personnes, un sas de 8 m² en accueille 32. La capacité d'un module va de 8 (module d'hygiène, 2 m²) à 40 (10 m²).

**Capacités des arêtes : 2 ou 1 personne par seconde.** Le débit d'un passage plat est de 1,37 personne par mètre de largeur et par seconde (§ 2.5) : `c_e = largeur × 1,37`. Avec un pas de temps de Δt = 1 s, une arête admet au plus `c_e · Δt` entrées par pas, et une entrée compte une personne entière. Les capacités calculées directement depuis des largeurs réalistes (0,6 m → 0,82 ; 1 m → 1,37 ; 1,2 m → 1,64) ne sont pas entières. Une arête à 0,82 n'aurait admis personne, et toutes les autres seraient tombées à une entrée par pas. Nous avons donc retenu deux valeurs entières, qui gardent la différence physique entre deux sortes de passage :

- 2 personnes/s pour un passage où l'on se croise, soit environ 1,5 m de large ;
- 1 personne/s pour un passage où l'on passe un par un, soit environ 0,7 m.

Les tunnels, plus larges, laissent passer 8 personnes/s, soit environ 5,8 m.

**Accessibilité.** Une arête est `pmr: false` quand un fauteuil n'y passe pas : écoutille étroite ou à seuil, échelle, passage coudé ou encombré. Un tel passage reste praticable par une personne valide.

**Sens.** Toutes nos arêtes sont bidirectionnelles. Le champ `sens` est lu, et le graphe de navigation sait traiter une arête `unique` (§ 4.1).

**Valeurs calculées.** Le taux d'occupation, le coût, le trafic et la fumée des arêtes n'entrent pas dans le JSON : les y stocker les ferait diverger de la simulation.

### 2.4 Les plans des trois stations

Le plan de la station A a été dessiné par le groupe (figure 2). Il réunit, par construction, tous les cas dont la simulation a besoin :

- deux sas aux deux extrémités : A1 et A12 ;
- sept modules, dont le module d'hygiène A9 ;
- trois cycles indépendants (14 arêtes, 12 nœuds), donc des chemins alternatifs ;
- un goulot sur un passage fréquenté : A2–A5, à 1 personne/s ;
- deux passages non PMR contournables : A3–A4 et A5–A8 ;
- deux nœuds sans capteur de fumée, A5 et A10, dont A5 sur un chemin d'évacuation ;
- un départ de feu possible près de chaque sas, en A2 et en A8.

Les stations B et C, plus simples, comptent chacune 12 nœuds et deux sas (figures 3 et 4).

![Plan de la station A. Carré vert : sas ; cercle : carrefour ; rectangle : module. Trait plein épais : 2 pers./s ; trait fin : 1 pers./s (goulot) ; tirets : passage non PMR. Un astérisque marque un nœud sans capteur de fumée ; c est la capacité.](figures/plan_A.svg 74%)

![Plan de la station B (mêmes conventions).](figures/plan_B.svg 62%)

![Plan de la station C (mêmes conventions).](figures/plan_C.svg 62%)

| Station | Nœuds (sas / carrefours / modules) | Arêtes | Cycles indép. | Non PMR | Sans capteur | Capacité totale |
|---|---|---:|---:|---|---|---:|
| A | 12 (2 / 3 / 7) | 14 | 3 | A3–A4, A5–A8 | A5, A10 | 409 |
| B | 12 (2 / 4 / 6) | 15 | 4 | B4–B5, B11–B7, B9–B10 | — | 431 |
| C | 12 (2 / 3 / 7) | 16 | 5 | C3–C4, C6–C7, C8–C9 | — | 389 |

Table : Tableau 3 — Caractéristiques des trois stations. Le nombre de cycles indépendants (nombre cyclomatique) d'un graphe connexe vaut m − n + 1.

**L'accessibilité est une contrainte forte.** La simulation suppose qu'un visiteur en fauteuil trouve toujours un chemin, de n'importe quel sas vers n'importe quel module et retour. Nous avons vérifié que le graphe de navigation est **fortement connexe**, aussi bien pour une personne valide que sans les arêtes non PMR. Chaque passage non PMR est donc contournable.

### 2.5 Valeurs physiques et sources

Chaque valeur physique est rangée dans `parametres.json` avec sa source et son année. Quand aucune source publiée n'existe, la valeur est marquée « hypothèse » avec son raisonnement.

| Paramètre | Valeur | Source |
|---|---|---|
| Vitesse de marche d'une personne valide | 1,34 m/s | Weidmann (1993) |
| Vitesse d'une personne en fauteuil roulant manuel | 0,67 m/s | Huang et al. (2025) |
| Débit maximal par mètre de largeur | 1,37 pers./(m·s) | Green Guide, 5e éd. (2008) |
| Surface minimale par personne | 0,25 m² | Green Guide, 5e éd. (2008) |

Table : Tableau 4 — Valeurs physiques sourcées (détail des références en fin de rapport).

Le débit de 1,37 pers./(m·s) correspond aux 82 personnes par mètre et par minute du *Guide to Safety at Sports Grounds*. La surface de 0,25 m² correspond à la densité maximale de 4 personnes par m² retenue pour une foule en mouvement : c'est un plafond de sécurité, et un module rempli à cette densité est bondé. Les hypothèses, qui n'ont pas de source directe, sont réunies en annexe C : l'effet de la fumée sur la vitesse et les coefficients de diffusion.

## 3. Flux de personnes : le modèle de simulation

### 3.1 Du modèle minimal imposé à un modèle multi-agents

Le modèle minimal imposé fixe trois règles :

- le temps est discret, de pas Δt ;
- une arête transporte au plus `c_e · Δt` personnes par pas ;
- un nœud accepte au plus `c_v − o_v(t)` nouvelles personnes.

Nous conservons ces règles à l'identique, avec Δt = 1 s. En revanche, nous simulons des **personnes une par une** (des agents), et non des effectifs agrégés. C'est l'une des extensions que la consigne cite (⋆). Elle se justifie par ce que la consigne demande par ailleurs : « suivre les déplacements » et calculer des itinéraires selon le profil (valide ou PMR). Avec des effectifs, il faudrait suivre la destination et le profil de chaque groupe. Un agent porte lui-même son profil, sa destination et son itinéraire.

Un agent est toujours dans l'un de trois états :

1. **dans un nœud**, où il compte dans l'occupation `o_v` ;
2. **sur une arête**, à une position donnée en mètres depuis son extrémité de départ ;
3. **en attente au bout d'une arête**, parce que le nœud suivant est plein.

### 3.2 Déroulement d'un pas de temps

Un pas se joue en étapes séparées (`pas_avec_visiteurs`, `demande.py`) :

1. **Arrivées.** Un visiteur arrive avec la probabilité `λ · Δt`, où λ est l'affluence réglée, de 0 à 60 arrivées par minute. Il apparaît devant un sas tiré au sort.
2. **Avancer.** Chaque agent sur une arête avance de `v · Δt`, où v vaut 1,34 m/s ou 0,67 m/s selon son profil, réduit par la fumée (§ 5.3). Au bout de l'arête, il passe en attente.
3. **Entrer.** Chaque agent en attente entre dans le nœud suivant s'il reste de la place. Quand la place manque, l'ordre des agents est tiré au sort : le hasard décide qui entre, et les refusés réessaient au pas suivant.
4. **Choisir son chemin.** Chaque agent qui s'apprête à quitter un nœud recalcule son itinéraire sur le graphe du moment (§ 3.3).
5. **Partir.** Chaque agent prend l'arête suivante, dans la limite de `c_e · Δt` entrées par pas.
6. **Visiter.** Un agent arrivé à destination visite le module pendant un temps tiré entre 60 et 600 s, puis part vers le lieu suivant. Revenu à son sas d'arrivée, il repart.

L'ordre « avancer, entrer, partir » garantit les deux contraintes de la consigne :

- `o_v ≤ c_v` est vérifié à l'entrée, et une sortie ne fait que libérer de la place ;
- `φ_e ≤ c_e · Δt` est vérifié au départ, par un compteur d'entrées propre à chaque arête et remis à zéro à chaque pas.

Une arête n'a pas de stock limité : elle contient autant de personnes qu'en ont laissé entrer ses débits successifs.

### 3.3 Demande et routage

Un visiteur arrive à un sas tiré au sort uniformément. Il choisit une station au hasard, puis 1 à 3 de ses modules, et repart par son sas d'arrivée, où son vaisseau est amarré. Une part réglable des visiteurs est en fauteuil roulant (10 % dans nos mesures).

Le **routage** suit par défaut le critère « moins encombré » (§ 4.3), avec les taux d'occupation des arêtes au pas précédent. Un agent en fauteuil n'emprunte que des arêtes praticables. Le chemin est recalculé à chaque nœud, juste avant d'en repartir. Cette règle unique a deux effets :

- un nœud ou une arête qui se bloque est contourné sans mécanisme particulier de détection du changement ;
- l'encombrement observé oriente les visiteurs vers les passages libres.

Son coût, un Dijkstra par départ, reste négligeable sur un graphe de 36 nœuds.

### 3.4 Taux d'occupation et palette de couleurs

Pour un nœud, le taux d'occupation est celui de la consigne :

$$ τ<sub>v</sub>(t) = o<sub>v</sub>(t) / c<sub>v</sub> $$

Pour une arête, φ<sub>e</sub> est le nombre d'entrées sur l'arête pendant le pas, et le taux vaut :

$$ τ<sub>e</sub>(t) = φ<sub>e</sub>(t) / (c<sub>e</sub> · Δt) $$

La contrainte de débit garantit τ<sub>e</sub> ≤ 1.

**Une palette à cinq niveaux** (figure 5). La consigne demande une palette « graduelle » pour les connexions, et propose trois couleurs aux seuils 0,4 et 0,8 pour les nœuds. Nous employons partout cinq niveaux, aux bornes 0,2 / 0,4 / 0,6 / 0,8 ; une borne appartient au niveau du dessus. Ce choix se justifie de quatre façons :

- **Compatibilité avec la consigne.** Les seuils de la consigne tombent sur des bornes. Les niveaux 1–2 correspondent au vert, 3–4 à l'orange et 5 au rouge : on retrouve exactement les trois classes imposées.
- **Sens physique.** Comme `c_v` correspond à 4 personnes par m², un taux τ correspond à une densité de 4τ personnes par m² :
  - τ = 0,2 : 0,8 pers./m², une circulation libre ;
  - τ = 0,4 : 1,6 pers./m², une marche déjà gênée ;
  - τ = 0,6 : 2,4 pers./m², une marche contrainte, au-delà des 2 pers./m² que les niveaux de service piétons de Fruin (1971) placent à la limite de la marche normale ;
  - τ = 0,8 : 3,2 pers./m², une foule proche du plafond de sécurité.
- **Résolution.** Les deux niveaux intermédiaires séparent « gêné » de « contraint » : c'est là que se forment les files, et donc que la décision d'un routage « moins encombré » importe.
- **Palette séquentielle, sans rouge.** Elle va du cyan pâle `#5DFFF1` (vide) au jaune `#EBC166` (plein), en passant par `#8CF3D2`, `#B5E5A9` et `#D6D485`. C'est un écart assumé aux couleurs de la consigne : dans l'interface, l'orange et le rouge sont réservés au feu et à l'alarme. Un nœud rouge doit vouloir dire « danger », pas « plein ». Une échelle séquentielle, qui monte d'une teinte froide vers une teinte chaude, se lit dans l'ordre sans légende.

![Palette d'occupation à cinq niveaux, celle de l'interface, et sa correspondance avec les trois classes de couleur de la consigne.](figures/palette.svg 80%)

**Une arête avec une file d'attente passe au niveau 5.** C'est un écart assumé à la consigne. τ<sub>e</sub> mesure un débit d'entrée : quand le nœud d'arrivée est plein, plus personne n'entre dans l'arête. τ<sub>e</sub> tombe alors à 0, et l'arête paraîtrait vide alors que des personnes y attendent. Dès qu'une personne attend au bout d'une arête, celle-ci passe donc au niveau 5. Le nombre total de personnes en attente est donné à part, dans le détail du pas (« En attente d'une place »).

**L'information ne passe jamais par la seule couleur.** Le vert du niveau 1 et le rouge du niveau 5 ont une luminance voisine, et se confondent pour une personne qui ne distingue pas le rouge du vert. L'interface double donc la couleur par d'autres repères :

- un nœud plein (niveau 5) est cerclé d'un anneau jaune ;
- le panneau de chaque station donne ses présents sur sa capacité, et une barre par module dont la hauteur suit τ ;
- l'infobulle d'un nœud donne ses présents, τ et le niveau ;
- la fumée et le blocage passent par d'autres canaux : bouffées et voile de fumée, nuage, hachures, badge rouge, écoutilles fermées, arête en tirets.

### 3.5 Validation du modèle de flux

Nous avons joué 1 800 pas, soit 30 minutes simulées, pour trois affluences, et vérifié les contraintes à chaque pas (tableau 5).

| Affluence | Visiteurs présents (moyenne après 10 min) | Violations `o_v ≤ c_v` | Violations `φ_e ≤ c_e·Δt` | Agent PMR sur arête non PMR | Conservation fausse | File d'attente max. |
|---:|---:|---:|---:|---:|---:|---:|
| 10 / min | 130 | 0 | 0 | 0 | 0 | 0 |
| 30 / min | 430 | 0 | 0 | 0 | 0 | 179 |
| 60 / min | 931 (croissant) | 0 | 0 | 0 | 0 | 659 |

Table : Tableau 5 — Contraintes vérifiées à chaque pas sur 1 800 pas. « Conservation » : visiteurs créés = présents + repartis.

**Cohérence avec la loi de Little.** En régime stationnaire, le nombre moyen de visiteurs présents vaut L = λ·W, où W est le temps moyen passé dans le réseau (Little, 1961). Un visiteur visite en moyenne 2 modules pendant 330 s chacun, soit 660 s, auxquelles s'ajoutent ses trajets. Ces trajets durent d'une à quelques minutes quand il change de station par un tunnel, d'où W ≈ 700 à 900 s.

- À 10 arrivées par minute, la loi prédit L ≈ 120 à 150 visiteurs ; nous en mesurons 130.
- À 30 arrivées par minute, la mesure (430) se situe dans le haut de la fourchette prédite (350 à 450), car les files d'attente commencent à allonger W.
- À 60 arrivées par minute, λ·W ≈ 700 à 900 dépasse la capacité totale des modules (557 places). Le réseau ne peut pas absorber cette demande : le nombre de présents croît sans cesse et les files s'allongent (figure 6).

Ce régime saturé est celui de la démonstration « affluence au maximum ».

![Nombre de visiteurs présents dans le réseau au cours de 30 minutes simulées, pour trois affluences.](figures/visiteurs.svg 78%)

| Affluence | Niveau 1 | Niveau 2 | Niveau 3 | Niveau 4 | Niveau 5 | Nœuds pleins |
|---:|---:|---:|---:|---:|---:|---:|
| 10 / min | 74 % | 18 % | 4 % | 3 % | < 1 % | < 1 % |
| 30 / min | 46 % | 19 % | 15 % | 6 % | 14 % | 12 % |
| 60 / min | 44 % | 1 % | 11 % | 16 % | 27 % | 20 % |

Table : Tableau 6 — Répartition des taux d'occupation des nœuds dans les cinq niveaux (tous les nœuds, de la 10e à la 30e minute).

La répartition montre que les cinq niveaux sont tous atteints et distinguent bien les régimes. À faible affluence, presque tout est vert. À forte affluence, la distribution devient bimodale : les carrefours restent vides (on ne fait qu'y passer), tandis que les modules saturent. La proportion stable d'environ 44 % au niveau 1 correspond à ces lieux de passage, carrefours et sas.

## 4. Itinéraires optimaux

### 4.1 Le graphe de navigation

Les fichiers décrivent des arêtes ; les algorithmes de chemin ont besoin, pour chaque nœud, de la liste des voisins où l'on peut aller et du coût pour s'y rendre. La fonction `graphe_de_navigation` construit cette **liste d'adjacence orientée** de la façon suivante :

- une arête `bidirectionnel` donne deux arcs, une arête `unique` un seul ;
- pour un trajet en fauteuil, les arêtes non PMR sont retirées ;
- les nœuds et arêtes de statut `bloqué` sont retirés, ainsi que les arêtes qui touchent un nœud bloqué ;
- les arêtes des stations et les tunnels forment un seul graphe.

Chaque arête est examinée une fois : la construction est en O(V + E).

### 4.2 L'algorithme de Dijkstra

Tous nos coûts sont des longueurs positives, éventuellement multipliées par un facteur ≥ 1. L'algorithme de Dijkstra (1959) s'applique donc. Son invariant est le suivant : quand un nœud est retiré de l'ensemble « à traiter » parce qu'il est le moins coûteux, son coût est définitif. En effet, tout autre chemin vers lui passerait par un nœud au moins aussi coûteux, puis par des arcs de coût positif. Le chemin se reconstruit en remontant les prédécesseurs depuis l'arrivée.

```
dijkstra(graphe, départ, arrivée)
    coût[départ] ← 0 ; à_traiter ← {départ}
    tant que à_traiter n'est pas vide
        u ← le nœud de à_traiter de coût minimal      (parcours de la liste : O(V))
        retirer u de à_traiter
        si u = arrivée : arrêter
        pour chaque (w, c) dans graphe[u]
            si w n'a pas de coût ou coût[u] + c < coût[w]
                coût[w] ← coût[u] + c ; précédent[w] ← u ; ajouter w à à_traiter
    remonter précédent[] depuis arrivée ; renvoyer (chemin, coût[arrivée])
```

**Complexité : O(V² + E).** Il y a au plus V tours, la recherche du minimum parcourt une liste d'au plus V nœuds, et chaque arc est relâché au plus une fois. Avec un tas binaire, on obtiendrait O((V + E) log V), et O(E + V log V) avec un tas de Fibonacci (Fredman et Tarjan, 1987). Nous avons choisi la version sans tas pour deux raisons :

- sur notre graphe (V = 36, E = 98 arcs), la différence est négligeable ;
- le code se lit sans connaître de structure de tas.

Sur un graphe peu dense de plusieurs milliers de nœuds, le tas s'imposerait.

### 4.3 Trois critères, trois fonctions de coût

Les trois critères de la consigne ne diffèrent que par le graphe de navigation et le coût d'une arête. Les trois fonctions de `chemins.py` construisent ce graphe, puis lancent le même Dijkstra (tableau 7).

| Critère | Graphe | Coût d'une arête e | Complexité |
|---|---|---|---|
| Plus court | tous les arcs non bloqués | ℓ<sub>e</sub> (longueur, m) | O(V² + E) |
| Moins encombré | tous les arcs non bloqués | ℓ<sub>e</sub> · (1 + β · τ<sub>e</sub>) | O(V² + E) |
| Accessible PMR | arcs `pmr` non bloqués | ℓ<sub>e</sub> | O(V² + E) |

Table : Tableau 7 — Les trois critères d'itinéraire.

**Le coût « moins encombré » est une longueur pénalisée** : la foule ralentit, et β règle à quel point. Avec β = 1, notre réglage, une arête pleine (τ<sub>e</sub> = 1) compte double. Avec β = 0, on retrouve exactement le plus court chemin. Le coût reste positif, ce qui préserve la validité de Dijkstra. Deux autres définitions ont été écartées :

- **Une somme des τ seule.** Le résultat dépendrait du découpage des couloirs en arêtes : couper un couloir en deux doublerait son poids. Il ne refléterait donc pas la station elle-même.
- **Le goulot le plus large** (chemin qui maximise la capacité restante de son tronçon le plus chargé). Ce critère ignore la distance et peut imposer des détours absurdes pour éviter un seul passage chargé.

Le critère PMR est un plus court chemin dans le sous-graphe praticable en fauteuil. Comme ce sous-graphe est inclus dans le graphe complet, son coût est toujours supérieur ou égal à celui du plus court chemin.

### 4.4 Les trois critères sur un même trajet

La figure 7 montre les trois itinéraires du sas A1 au sas A12 de la station A. Pour le critère « moins encombré », le goulot A2–A5 et le passage A5–A8 sont supposés saturés (τ = 1, β = 1).

- **Plus court** : A1 → A2 → A5 → A8 → A12, 40 m. Il emprunte le goulot A2–A5 et le passage non PMR A5–A8.
- **Moins encombré** : A1 → A2 → A3 → A4 → A7 → A8 → A12, 60 m, de coût 60. Le chemin direct coûterait 8 + 24 + 24 + 8 = 64 : il est contourné. Ce chemin emprunte le passage non PMR A3–A4, que rien n'interdit à une personne valide.
- **Accessible PMR** : A1 → A2 → A5 → A4 → A7 → A8 → A12, 60 m. Il évite A3–A4 et A5–A8, mais garde le goulot A2–A5, praticable en fauteuil.

![Les trois itinéraires du sas A1 au sas A12 : plus court (rouge, trait plein), moins encombré quand A2–A5 et A5–A8 sont saturés (bleu, tirets longs), accessible en fauteuil (vert, pointillés).](figures/trois_criteres.svg 80%)

Entre deux stations, l'itinéraire le plus court du sas A1 au sas B6 mesure 180 m, dont 100 m de tunnel. L'itinéraire PMR en mesure 200 : il contourne le passage A5–A8.

### 4.5 D'une région vers une station

La consigne demande un itinéraire « d'une région vers un centre commercial ». Dans notre transposition, une région est un sas d'arrivée, et l'on entre dans une station par l'un de ses sas. L'itinéraire est donc calculé de nœud à nœud, du sas de départ au lieu visé : un sas ou un module de la station de destination. Nous avons renoncé à choisir automatiquement le « meilleur » sas d'entrée d'une station, car la destination d'un visiteur est un lieu précis et non une station abstraite. Les trois critères, leurs fonctions de coût et leurs complexités restent traités en entier.

### 4.6 Distances d'évacuation : un Dijkstra multi-sources

Pour évacuer, chaque nœud doit connaître le chemin le plus court vers le sas le plus proche. Lancer un Dijkstra par sas puis prendre le minimum coûterait S fois plus, avec S sas. Nous lançons à la place **un seul Dijkstra depuis tous les sas à la fois**, tous de coût initial 0. Chaque nœud est alors atteint en premier par le sas le plus proche de lui, et son coût est la distance à ce sas. Ce calcul revient à un Dijkstra classique depuis une source fictive reliée à chaque sas par un arc de coût nul. Sa complexité est donc celle d'un seul Dijkstra, O(V² + E).

Le calcul donne la distance *du sas vers le nœud*. Elle égale la distance *du nœud vers le sas* parce que toutes nos arêtes sont bidirectionnelles et de même coût dans les deux sens. Le prédécesseur d'un nœud, vu depuis le sas, est alors le nœud suivant sur son chemin d'évacuation. Avec des arêtes à sens unique, il faudrait lancer ce calcul sur le graphe inversé.

### 4.7 Vérification

Nous avons comparé nos distances à celles de la bibliothèque `networkx`, utilisée seulement comme oracle, jamais dans le moteur. Sur les trois ensembles de test, nous n'avons trouvé **aucun écart** :

- 50 graphes orientés aléatoires de 5 à 40 nœuds (graine fixée), soit 26 542 paires (départ, arrivée) ;
- toutes les paires de nœuds du réseau pour les trois critères, soit 3 888 paires ;
- les 36 nœuds du réseau pour le Dijkstra multi-sources, comparé au minimum des distances calculées sas par sas.

## 5. Simulation d'incendie

### 5.1 Départ de feu et périmètre

Un feu s'allume dans un ou plusieurs nœuds d'une même station. Dans l'interface, on choisit le nœud en cliquant sur le plan. L'incendie reste limité à sa station : la fumée ne passe pas par les tunnels. Un agent qui atteint un sas est **sauvé**, car il a quitté la station en feu vers un tunnel ou un vaisseau amarré. C'est la procédure suivie sur la Station spatiale internationale, où l'équipage se replie vers les vaisseaux amarrés. L'incendie de la station Mir, en février 1997, a montré l'importance de ce chemin de repli.

### 5.2 Diffusion de la fumée

Nous appliquons la règle proposée par la consigne, un automate cellulaire sur le graphe :

$$ f<sub>v</sub>(t+1) = min( 100, f<sub>v</sub>(t) + α · Σ<sub>u ∈ N(v)</sub> (f<sub>u</sub>(t) − f<sub>v</sub>(t))<sup>+</sup> + s<sub>v</sub>(t) ) $$

Dans cette règle :

- N(v) est l'ensemble des voisins **non orientés** de v : la fumée ignore le sens de circulation, et traverse même une arête bloquée pour les visiteurs ;
- s<sub>v</sub> vaut l'intensité du feu pour un nœud en feu, et 0 sinon.

Les nouveaux niveaux sont tous calculés à partir des anciens avant d'être écrits : le résultat ne dépend pas de l'ordre des nœuds. Chaque pas coûte O(V + E).

La règle a trois propriétés, que les tests vérifient :

1. **La fumée ne diminue jamais**, puisque seuls les écarts positifs comptent.
2. **Elle reste bornée par 100.**
3. **Elle se diffuse depuis tous les foyers à la fois.**

Une conséquence de la première propriété est que tout nœud relié au foyer finit à 100. **La fumée d'une arête est le maximum de celle de ses deux extrémités** : un passage est aussi dangereux que son bout le plus enfumé, et le format JSON n'a pas besoin d'être étendu.

**Réglage de α et de s.** La consigne ne donne aucune valeur, et ces coefficients n'ont pas d'unité physique mesurable. Nous les avons donc réglés sur des durées comparables à la réalité. Avec α = 0,02 et s = 1 :

- le nœud en feu devient intenable (θ₂ = 60) en une minute ;
- toute la station A est bloquée en 3 min 29 s, soit l'ordre de grandeur de l'embrasement généralisé d'une pièce meublée moderne, moins de 5 minutes (Kerber, 2012).

α est petit devant s : la fumée s'accumule d'abord dans le module en feu, puis gagne ses voisins. Le tableau 8, tiré de notre étude de sensibilité, montre pourquoi ce réglage a été retenu. Avec des valeurs plus fortes, presque tout le monde est piégé ; avec s = 0,5, presque personne. Dans les deux cas, il n'y aurait rien à comparer.

| α | s | Alarme | A8 bloqué | Station bloquée | Piégés |
|---:|---:|---:|---:|---:|---:|
| 0,1 | 10 | 3 s | 7 s | 37 s | ≈ 89 % |
| 0,05 | 2 | 11 s | 31 s | 1 min 29 | ≈ 53 % |
| 0,05 | 1 | 21 s | 1 min | 2 min | ≈ 31 % |
| **0,02** | **1** | **21 s** | **1 min** | **3 min 29** | **≈ 33 %** |
| 0,02 | 0,5 | 41 s | 2 min | 4 min 27 | ≈ 2 % |

Table : Tableau 8 — Sensibilité aux coefficients de diffusion (station A, feu en A8, trois essais par réglage).

La figure 8 montre la diffusion obtenue avec le réglage retenu : la fumée progresse par vagues, au rythme de la distance au foyer dans le graphe.

- Le foyer A8 passe « enfumé » à 21 s et « bloqué » à 61 s.
- Ses voisins directs A7, A11 et le sas A12 sont enfumés à 53 s et bloqués à 105 s.
- A2, à deux arêtes du foyer, est enfumé à 88 s et bloqué à 156 s.
- Le sas opposé A1, à trois arêtes, est enfumé à 125 s et bloqué à 209 s.

![Niveau de fumée de quatre nœuds de la station A, situés à 0, 1, 2 et 3 arêtes du foyer A8 (α = 0,02, s = 1). Les seuils θ₁ = 20 et θ₂ = 60 sont en pointillés.](figures/diffusion.svg 80%)

### 5.3 Détection, mise à jour du graphe, recalcul

Nous distinguons l'**état réel** d'un nœud de son **statut connu** :

- l'**état réel** est son niveau de fumée, qui agit sur la vitesse et le débit ;
- le **statut connu** sert au calcul des chemins. Il passe à `enfumé` au-delà de θ₁ = 20, à `bloqué` au-delà de θ₂ = 60, et ne fait que s'aggraver.

Un nœud avec capteur lit sa fumée du moment. Un nœud sans capteur lit celle d'il y a δ pas (δ = 10 s par défaut) : son statut change exactement δ pas plus tard. Une arête prend le statut le plus grave de ses deux extrémités.

Les éléments `bloqué` sont **retirés** du graphe de navigation (§ 4.1). Comme chaque agent recalcule son chemin à chaque nœud, et que les distances d'évacuation sont recalculées à chaque pas, **les chemins d'évacuation sont recalculés à chaque mise à jour du graphe**, comme le demande la consigne.

### 5.4 Évacuation

À la première détection dans la station en feu, l'alarme sonne :

- **Évacuation des présents.** Toute personne présente dans la station évacue vers le sas le plus proche, en suivant à chaque nœud le nœud suivant donné par le Dijkstra multi-sources du moment (critère « plus court »). Une personne en fauteuil le suit sur le graphe sans arêtes non PMR.
- **Fermeture de la station.** Plus personne n'y entre. Les autres visiteurs rayent de leur programme les modules de cette station et la contournent ; ses sas restent accessibles à ceux dont le vaisseau y est amarré.
- **Sauvés et piégés.** Une personne qui évacue est **sauvée** en entrant dans un sas. Elle est **piégée** quand le nœud où elle se trouve n'a plus aucun chemin vers un sas, ce qui est toujours le cas d'un nœud bloqué.

Les indicateurs sont les suivants : présents à l'alarme, sauvés, piégés, charge de chaque sas, courbe des personnes encore à bord et durée de l'évacuation. On vérifie à chaque essai que sauvés + piégés = présents à l'alarme.

### 5.5 Résultats

Chaque scénario est joué 20 fois. Le réseau est d'abord rempli pendant 10 minutes à 60 arrivées par minute (10 % de fauteuils), puis le feu est allumé. Comme la simulation est aléatoire (ordre d'admission, arrivées, programmes de visite), nous donnons la moyenne ± l'écart-type. La durée est comptée de l'alarme à la sortie du dernier occupant, sauvé ou piégé.

| Scénario | Présents à l'alarme | Sauvés | Piégés | Part piégée | Durée de l'évacuation | Sortie par A1 / A12 |
|---|---:|---:|---:|---:|---:|---:|
| Feu en A2 (près du sas A1) | 158 ± 12 | 140 ± 10 | 18 ± 7 | 12 % ± 4 | 89 ± 26 s | 29 % / 71 % |
| Feu en A8 (carrefour central, près de A12) | 157 ± 9 | 112 ± 9 | 45 ± 8 | 29 % ± 5 | 78 ± 22 s | 58 % / 42 % |

Table : Tableau 9 — Évacuation de la station A (20 essais par scénario, alarme à 21 s dans les deux cas).

**Un feu près d'un sas en reporte la charge sur l'autre sas.** Avec un feu en A2, voisin de A1, 71 % des sauvés sortent par A12. Avec un feu en A8, voisin de A12, 58 % sortent par A1. Le sas le plus proche du feu est bloqué en premier, et ne reçoit plus personne ensuite.

**La position du feu compte davantage que sa distance aux sas.** A8 est le nœud de plus haut degré de la station : il touche cinq arêtes (A5, A7, A10, A11, A12) et se trouve sur la plupart des chemins vers A12. Quand il est bloqué, les modules A10 et A11 n'ont plus d'issue que par des chemins longs ou déjà enfumés. Un feu en A8 piège ainsi 2,5 fois plus de monde qu'un feu en A2. Le graphe permet de prévoir ce résultat : un nœud dont la suppression allonge fortement les distances aux sorties est un point critique de la station. Il faut y placer les capteurs et les moyens d'extinction en priorité.

![Personnes encore à bord de la station A depuis l'alarme (essai de durée médiane de chaque scénario).](figures/evacuation.svg 80%)

La figure 9 montre la forme typique de la courbe d'évacuation, en trois phases :

1. Pendant une dizaine de secondes, la courbe reste presque plate : les occupants rejoignent les passages, et les sas sont à plusieurs dizaines de mètres.
2. Elle décroît ensuite rapidement, au rythme du débit des passages qui mènent aux sas.
3. Vient enfin une traîne, formée par les occupants des modules du fond et par ceux qui patientent derrière un goulot.

Les chutes brutales correspondent aux personnes piégées, retirées d'un coup quand leur nœud se bloque (vers 40 s pour un feu en A8, quand A8 devient intenable).

### 5.6 Réponses aux questions de modélisation

#### Q1 — Que deviennent les personnes engagées sur une arête qui devient bloquée ?

**Règle de la moitié.** Une personne qui a parcouru moins de la moitié de l'arête fait demi-tour vers le nœud qu'elle vient de quitter. Celle qui en a parcouru la moitié ou plus continue. Dans les deux cas, elle recalcule son chemin au nœud où elle arrive.

C'est le statut connu de l'arête qui décide : une personne ne réagit qu'à ce qui est détecté. Cette règle minimise la distance parcourue dans le passage dangereux, puisque chacun en sort par le bout le plus proche. Elle évite aussi l'oscillation : après un demi-tour, la personne a parcouru plus de la moitié dans l'autre sens, et ne refait donc jamais demi-tour sur la même arête.

Les tests vérifient qu'une personne à 40 % d'une arête bloquée fait demi-tour, et qu'une personne à 60 % continue. En simulation, la règle concerne en moyenne 26 personnes par incendie : 8 ± 2 demi-tours et 18 ± 5 personnes qui continuent (feu en A2). Le cas n'est donc pas marginal.

L'autre option, figer la personne sur l'arête ou la déclarer piégée, aurait été plus simple. Elle aurait surestimé le nombre de victimes, puisqu'une personne au milieu d'un couloir peut toujours en sortir par l'un des deux bouts.

#### Q2 — Une arête enfumée voit-elle sa capacité ou sa vitesse diminuer ?

**Les deux.** La fumée réduit la visibilité, donc la vitesse de marche ; et le débit d'un passage suit la vitesse de ceux qui l'empruntent. Nous multiplions la vitesse et le débit d'une arête par le même facteur, où f est la fumée de l'arête :

$$ k(f) = 1 − f / 200 $$

Ce facteur vaut 1 sans fumée et 1/2 à f = 100.

Le minimum de 1/2 est une hypothèse (annexe C). Il ne tombe pas à 0, pour qu'une personne ne reste jamais immobile dans la fumée, ce qui ferait d'elle une victime sans que le modèle l'ait décidé. La capacité des **nœuds**, elle, ne change pas : un module enfumé ne contient pas moins de place, on le traverse moins vite.

Le débit réduit, c<sub>e</sub> · Δt · k(f), n'est plus entier, alors qu'une entrée compte une personne entière. Sa partie décimale devient donc la probabilité d'une entrée de plus : avec 1,5, il entre 1 ou 2 personnes, à pile ou face. Le débit moyen est respecté, et la contrainte φ<sub>e</sub> ≤ c<sub>e</sub> · Δt reste vraie. Arrondir vers le bas aurait fermé toute arête de 1 personne/s dès la première trace de fumée.

**Effet mesuré.** Nous avons rejoué les deux scénarios en neutralisant l'effet de la fumée (k = 1), toutes choses égales par ailleurs (tableau 10).

| Scénario | Piégés avec effet | Piégés sans effet | Durée avec effet | Durée sans effet |
|---|---:|---:|---:|---:|
| Feu en A2 | 18 ± 7 (12 %) | 9 ± 4 (5 %) | 89 ± 26 s | 77 ± 18 s |
| Feu en A8 | 45 ± 8 (29 %) | 38 ± 10 (23 %) | 78 ± 22 s | 63 ± 19 s |

Table : Tableau 10 — Effet de la fumée sur la vitesse et le débit (20 essais par cas).

Le ralentissement dans la fumée allonge l'évacuation de 15 à 25 %. Il augmente aussi le nombre de piégés : de 20 % pour un feu en A8, et du simple au double pour un feu en A2. Cet écart s'explique sans doute par la géométrie. Avec un feu en A2, la plupart des occupants rejoignent A12, loin du foyer, en traversant longtemps des passages enfumés, et leur vitesse décide de leur sort. Avec un feu en A8, la plupart des piégés le sont parce que le carrefour central se bloque, quelle que soit leur vitesse.

#### Q3 — Les occupants connaissent-ils l'état global du graphe, ou seulement l'état local ?

**Notre choix : la connaissance globale de l'état détecté.** Les occupants connaissent le statut connu de tous les nœuds et arêtes, c'est-à-dire ce que les capteurs ont détecté, avec le retard δ pour les nœuds sans capteur. Ils ne connaissent pas la fumée réelle. Ce modèle est celui d'une alarme centrale qui diffuse les fermetures dans toute la station, comme le ferait un système d'annonce ou une signalétique dynamique. Il se situe entre deux extrêmes :

- un oracle qui connaîtrait l'état réel, ce qu'aucun occupant ne peut faire ;
- une connaissance purement locale, où chacun ne verrait que la fumée de son nœud et de ses voisins.

Le mode local, avec la comparaison des deux modes, était prévu en extension (⋆). Il n'a pas été réalisé : il aurait fallu un graphe de navigation propre à chaque agent, ce qui multiplie le coût du routage par le nombre d'agents.

**Ce que la connaissance coûte : le retard de détection.** Dans notre modèle, l'écart entre ce que savent les occupants et la réalité vient des capteurs. Nous l'avons mesuré en allumant le feu dans le module A10, qui n'a pas de capteur, et en faisant varier son retard δ (tableau 11).

| Retard δ | Alarme | Piégés | Part piégée | Durée |
|---:|---:|---:|---:|---:|
| 0 s (capteur) | 21 s | 0 | 0 % | 78 ± 7 s |
| 10 s | 31 s | 0,7 ± 1,4 | 0,4 % | 77 ± 6 s |
| 30 s | 51 s | 32 ± 10 | 19 % ± 5 | 68 ± 5 s |
| 60 s | 53 s | 36 ± 12 | 21 % ± 6 | 70 ± 22 s |

Table : Tableau 11 — Feu dans le module A10, sans capteur : effet du retard de détection (20 essais par valeur).

Trois enseignements se dégagent :

1. **Le retard de détection a un effet de seuil.** Jusqu'à 10 s, il est presque sans conséquence. À 30 s, l'alarme sonne quand A8, l'unique voisin de A10, est déjà très enfumé : près d'un occupant sur cinq est piégé. Vingt secondes d'information en moins font passer les pertes de presque rien à 19 %.
2. **Les capteurs voisins bornent le retard.** Avec δ = 60 s, l'alarme sonne à 53 s et non à 81 s : c'est le capteur de A8 qui détecte la fumée venue de A10. Un nœud sans capteur, entouré de nœuds équipés, ne retarde l'alarme que du temps que met la fumée à les atteindre.
3. **Une connaissance purement locale serait pire encore.** Dans ce mode, un occupant éloigné du feu ne serait averti qu'en voyant la fumée arriver, ce qui revient à un δ grand pour lui. La comparaison chiffrée reste à faire, mais le tableau 11 en donne la tendance.

La durée diminue quand δ augmente. Ce n'est pas un gain : les personnes piégées sont retirées de la simulation plus tôt, et il reste moins de monde à faire sortir.

## 6. Graphe des propriétés

La partie 4 de la consigne pose des questions de théorie des graphes sur la relation de propriété R ⊆ P × C entre propriétaires et stations. Nous y répondons par écrit, avec des démonstrations appuyées sur les données. Chaque réponse est vérifiée sur le fichier par un petit script (`epic8_proprietes/analyse.py`, qui s'appuie sur NetworkX). Ce script ne fait partie ni du moteur ni de l'application : il ne livre aucun algorithme, il contrôle ce que nous affirmons et dessine les figures de cette partie.

### 6.1 Les données

**Le fichier `proprietaires.json` est écrit par le groupe**, à la demande de l'enseignante. Avec nos trois seules stations, G<sub>P</sub> n'aurait que trois sommets : connexité, cliques et articulations y seraient triviales. Le fichier décrit donc une flotte de douze stations en orbite, nommées de A à L, dont les trois stations simulées A, B et C. Elles appartiennent à douze propriétaires : sept agences spatiales et cinq opérateurs privés. Les parts sont fictives ; elles ont été choisies pour que chaque question ait une réponse non triviale. Les parts de chaque station font 100 %, et le script le vérifie. « Majoritaire » veut dire strictement plus de 50 %.

| Station | Propriétaires (parts) | Majoritaire |
|---|---|---|
| A | NASA 55 %, ESA 25 %, CSA 20 % | NASA |
| B | ESA 60 %, JAXA 25 %, NASA 15 % | ESA |
| C | JAXA 65 %, ESA 35 % | JAXA |
| D | Orbitis 70 %, NASA 30 % | Orbitis |
| E | Kosmotel 60 %, Orbitis 40 % | Kosmotel |
| F | NovaDock 70 %, Kosmotel 15 %, Roscosmos 15 % | NovaDock |
| G | Roscosmos 75 %, ISRO 25 % | Roscosmos |
| H | ISRO 55 %, Roscosmos 45 % | ISRO |
| I | ISRO 100 % | ISRO |
| J | Helios Orbital 60 %, JAXA 40 % | Helios Orbital |
| K | CNSA 100 % | CNSA |
| L | CNSA 65 %, Sinorbit 35 % | CNSA |

Table : Tableau 12 — Le jeu de données `proprietaires.json` (Orbitis, Kosmotel, NovaDock, Helios Orbital et Sinorbit sont des opérateurs privés fictifs).

### 6.2 Q1 — G<sub>P</sub> est-il connexe ?

G<sub>P</sub> a 12 sommets et 15 arêtes (figure 10). **Il n'est pas connexe : il a deux composantes connexes**, {A, B, C, D, E, F, G, H, I, J} et {K, L}.

- **{K, L} est séparée du reste.** Une arête qui en sortirait relierait K ou L à une autre station par un propriétaire commun. Or les propriétaires de K et L (CNSA et Sinorbit) ne détiennent aucune autre station. Aucune arête ne sort donc de {K, L}.
- **Les dix autres stations sont reliées.** Il suffit d'exhiber un chemin qui les passe toutes : J – B (JAXA), B – A (NASA ou ESA), A – C (ESA), A – D (NASA), D – E (Orbitis), E – F (Kosmotel), F – G (Roscosmos), G – H et G – I (ISRO).

Les stations K et L forment ainsi un bloc de propriété autonome : aucune décision de leurs propriétaires ne touche le reste de la flotte, et inversement.

![Le graphe des propriétés G<sub>P</sub> : une arête entre deux stations qui ont au moins un propriétaire commun. Les stations cerclées deux fois sont des points d'articulation (§ 6.4).](figures/gp.svg 80%)

### 6.3 Q2 — Les stations d'un même propriétaire forment une clique

**Propriété.** Pour un propriétaire p, notons S<sub>p</sub> = { c ∈ C : (p, c) ∈ R } son portefeuille et k<sub>p</sub> = |S<sub>p</sub>| sa taille. Alors S<sub>p</sub> est une clique de G<sub>P</sub>.

**Démonstration.** Soient c<sub>1</sub> ≠ c<sub>2</sub> deux stations de S<sub>p</sub>. Par définition du portefeuille, (p, c<sub>1</sub>) ∈ R et (p, c<sub>2</sub>) ∈ R. La définition de E<sub>P</sub> est alors satisfaite avec ce même p, donc {c<sub>1</sub>, c<sub>2</sub>} ∈ E<sub>P</sub>. Deux sommets distincts quelconques de S<sub>p</sub> sont adjacents : S<sub>p</sub> induit le graphe complet K<sub>k<sub>p</sub></sub>, qui a C(k<sub>p</sub>, 2) = k<sub>p</sub>(k<sub>p</sub> − 1)/2 arêtes. ∎

**Borne sur le nombre d'arêtes.** Toute arête de G<sub>P</sub> vient d'au moins un propriétaire commun à ses deux extrémités : elle appartient à la clique de ce propriétaire. E<sub>P</sub> est donc la réunion des arêtes des cliques S<sub>p</sub>, et le cardinal d'une réunion est au plus la somme des cardinaux :

$$ |E<sub>P</sub>| ≤ Σ<sub>p ∈ P</sub> C(k<sub>p</sub>, 2) = Σ<sub>p ∈ P</sub> k<sub>p</sub>(k<sub>p</sub> − 1)/2 $$

C'est une inégalité et non une égalité : **une arête est comptée une fois par propriétaire qui la produit.** Deux propriétaires qui ont deux stations en commun produisent la même arête, que la somme compte deux fois. Plus précisément, si m<sub>e</sub> est le nombre de propriétaires communs aux deux extrémités de l'arête e, alors |E<sub>P</sub>| = Σ<sub>p</sub> C(k<sub>p</sub>, 2) − Σ<sub>e</sub> (m<sub>e</sub> − 1). L'égalité a lieu exactement quand deux propriétaires distincts n'ont jamais plus d'une station en commun. Par ailleurs, |E<sub>P</sub>| est au moins le plus grand des C(k<sub>p</sub>, 2), puisque chaque clique est contenue dans G<sub>P</sub>.

**Application au fichier.** Cinq propriétaires détiennent trois stations (NASA, ESA, JAXA, Roscosmos, ISRO), trois en détiennent deux (Orbitis, Kosmotel, CNSA) et quatre une seule (CSA, NovaDock, Helios Orbital, Sinorbit), qui ne produisent aucune arête. La borne vaut 5 × 3 + 3 × 1 = 18. G<sub>P</sub> a 15 arêtes : l'écart de 3 correspond exactement aux trois arêtes produites par deux propriétaires, A – B (NASA et ESA), B – C (ESA et JAXA) et G – H (Roscosmos et ISRO).

### 6.4 Q3 — Points d'articulation

Un point d'articulation est un sommet dont la suppression augmente le nombre de composantes connexes. Ils se trouvent tous par un seul parcours en profondeur, en O(V + E) (Hopcroft et Tarjan, 1973).

**Les stations articulation de G<sub>P</sub> sont D, E et F** (figure 10). La grande composante est en effet une chaîne de blocs : {A, B, C, J} – D – E – F – {G, H, I}. Chacune de ces trois stations est le seul lien entre ce qui la précède et ce qui la suit.

| Station | Ce que sa disparition sépare | Interprétation |
|---|---|---|
| D | {A, B, C, J} et {E, F, G, H, I} | seule station qui relie le bloc {A, B, C, J} au reste : NASA y côtoie Orbitis |
| E | {A, B, C, D, J} et {F, G, H, I} | seul lien entre Orbitis et Kosmotel |
| F | {A, B, C, D, E, J} et {G, H, I} | seule station partagée entre Kosmotel et Roscosmos : sans elle, le bloc russo-indien est isolé |

Table : Tableau 13 — Stations articulation de G<sub>P</sub>.

**Les propriétaires articulation se cherchent dans un autre graphe.** La disparition d'un propriétaire ne retire aucun sommet de G<sub>P</sub> : elle retire les arêtes de sa clique, sauf celles qu'un autre propriétaire produit aussi. Elle ne se lit donc pas comme une suppression de sommet dans G<sub>P</sub>. Nous la lisons dans le graphe biparti B = (P ∪ C, R), qui relie chaque propriétaire aux stations dont il détient une part. Un propriétaire est articulation s'il est un point d'articulation de B. Sept propriétaires le sont :

| Propriétaire | Ce que sa disparition sépare | Interprétation |
|---|---|---|
| NASA | {A, B, C, J} et {D, …, I} | sa part de D est le seul lien entre le bloc {A, B, C, J} et le reste |
| Orbitis | {A, …, D, J} et {E, …, I} | il porte seul le lien D – E |
| Kosmotel | {A, …, E, J} et {F, …, I} | il porte seul le lien E – F |
| Roscosmos | {A, …, F, J} et {G, H, I} | sa part de F est le seul lien du bloc russo-indien avec le reste |
| JAXA | J du reste | sa part de J est le seul lien de J ; Helios Orbital resterait seul propriétaire de J |
| ISRO | I du reste | seul propriétaire de I : la station n'aurait plus de propriétaire |
| CNSA | K de L | seul propriétaire de K ; L ne garderait que Sinorbit |

Table : Tableau 14 — Propriétaires articulation, dans le graphe biparti propriétaires–stations.

Ces articulations sont les points fragiles du réseau de propriété : le retrait d'un seul acteur ou la fermeture d'une seule station coupe la flotte en blocs qui n'ont plus aucun propriétaire en commun.

### 6.5 Q4 — Le graphe orienté G⃗<sub>P</sub> et son graphe réduit

**Construction.** Il y a un arc c<sub>1</sub> → c<sub>2</sub> si le propriétaire majoritaire de c<sub>1</sub> détient une part de c<sub>2</sub>, avec c<sub>1</sub> ≠ c<sub>2</sub>. Dans notre fichier, chaque station a un propriétaire majoritaire (tableau 12). G⃗<sub>P</sub> a 16 arcs (figure 11). Chaque arc suit une arête de G<sub>P</sub>, mais toutes les arêtes ne donnent pas d'arc : A et C partagent ESA, qui n'est majoritaire ni de A ni de C, et il n'y a donc aucun arc entre elles.

![Le graphe orienté G⃗<sub>P</sub> : un arc c<sub>1</sub> → c<sub>2</sub> quand le propriétaire majoritaire de c<sub>1</sub> détient une part de c<sub>2</sub>. Les cadres en tirets entourent les composantes fortement connexes de plus d'une station.](figures/gp_oriente.svg 80%)

**Composantes fortement connexes.** Elles se calculent en O(V + E) par l'algorithme de Tarjan (1972). Il y en a sept :

- **{A, B, C}** : un contrôle croisé entre agences. NASA, majoritaire de A, détient une part de B (A → B), et ESA, majoritaire de B, détient une part de A (B → A) ; de même B → C (ESA) et C → B (JAXA).
- **{G, H, I}** : Roscosmos, majoritaire de G, détient une part de H (G → H) ; ISRO, majoritaire de H et de I, détient des parts de G, H et I (H → G, H → I, I → G, I → H).
- **{K, L}** : CNSA est majoritaire des deux (K → L, L → K).
- **{D}, {E}, {F} et {J}**, chacune seule.

**Le graphe réduit** contracte chaque composante en un sommet (figure 12). Il a 7 sommets et 5 arcs : {A, B, C} → D, {A, B, C} → J, D → E, E → F et {G, H, I} → F ; {K, L} est isolé.

**Il est acyclique, et il l'est toujours.** Supposons un cycle K<sub>1</sub> → K<sub>2</sub> → … → K<sub>r</sub> → K<sub>1</sub> entre composantes distinctes. Chaque sommet de K<sub>1</sub> atteindrait alors chaque sommet de K<sub>2</sub>, en passant par l'arc qui les relie, et réciproquement en faisant le tour du cycle. K<sub>1</sub> et K<sub>2</sub> seraient dans la même composante fortement connexe, ce qui contredit leur maximalité. Le graphe réduit de tout graphe orienté est donc acyclique ; le script le confirme sur nos données. La question porte alors sur sa structure.

![Le graphe réduit de G⃗<sub>P</sub> : une composante fortement connexe par sommet. La ligne du haut est la plus longue chaîne de contrôle.](figures/gp_reduit.svg 80%)

- **Sources** (aucun arc entrant) : {A, B, C}, {G, H, I} et {K, L}. Ce sont les pôles de contrôle : aucune station extérieure n'a un majoritaire qui détienne une part chez eux.
- **Puits** (aucun arc sortant) : {F}, {J} et {K, L}. Leurs majoritaires, NovaDock et Helios Orbital, ne détiennent rien d'autre : ces stations subissent une influence sans en exercer. {K, L}, à la fois source et puits, est un bloc autonome.
- **Chaînes de contrôle.** La plus longue se trouve par un plus long chemin dans l'ordre topologique, en O(V + E). C'est {A, B, C} → D → E → F, de longueur 3. NASA, majoritaire de A, a une part de D ; Orbitis, majoritaire de D, a une part de E ; Kosmotel, majoritaire de E, a une part de F. L'influence descend du bloc des agences vers les opérateurs privés. La station F est au carrefour de deux chaînes, puisque {G, H, I} y arrive aussi par la part de Roscosmos.

## 7. L'interface graphique

### 7.1 Architecture

L'application a trois couches, dépendantes dans un seul sens :

- **le moteur** (`epic*/moteur/`), en Python pur, sans aucune dépendance web ni graphe ;
- **le serveur** (FastAPI), qui expose le moteur par quelques routes JSON : réseau, itinéraires, évacuation, création de la simulation, pas de temps, affluence, feu ;
- **la page web**, qui affiche l'état.

C'est la page qui pilote l'horloge : elle demande un pas au serveur à la vitesse choisie, de 1 à 20 pas par seconde. La pause consiste à ne plus en demander, le pas à pas à en demander un seul. Le « temps réel » de la consigne est donc un temps simulé, avancé automatiquement ou pas à pas, avec une vitesse réglable. L'application se lance en une commande (`python -m serveur`) et fonctionne hors ligne. La page est écrite en JavaScript, sans bibliothèque ni étape de construction : tout est dessiné en SVG, par une petite projection isométrique écrite pour le projet. Sa seule ressource externe, la police Saira (licence OFL), est copiée dans le dépôt.

### 7.2 Ce que montre l'interface

**Les stations.** Les trois stations sont dessinées en illustration isométrique (figure 13). Chaque illustration est faite à la main, mais elle suit le graphe : chaque nœud est placé à partir de ses coordonnées sur le plan, et chaque passage dessiné (tube, porte, trappe) correspond à une arête. Les tunnels sont des gaines annelées entre les sas. On peut glisser une station pour la déplacer, et cliquer sur son nom pour ouvrir son panneau : ses présents sur sa capacité, et une barre par module dont la hauteur suit τ.

**La coupe et le graphe.** En zoomant, la coque d'une station s'efface progressivement et laisse voir l'intérieur, avec le graphe par-dessus : arêtes en trait cyan, en pointillés si elles sont interdites aux fauteuils, carrefours et modules en disques, sas en losanges. Le bouton « Graphe » ouvre toutes les stations d'un coup. En simulation, chaque nœud et chaque arête prend la couleur de son niveau d'occupation (§ 3.4), et un nœud plein est cerclé de jaune. L'infobulle d'un nœud donne ses données, ses présents, τ, son niveau, sa fumée et son statut connu.

**Les visiteurs** sont des astronautes ; ceux en fauteuil roulant sont dessinés assis dans leur fauteuil, une autre silhouette et pas seulement une autre couleur. Dans les tunnels, ils circulent sur une lueur cyan, visible même de loin ; dans les stations, on les voit en coupe.

**Les indicateurs.** Une barre donne en permanence les présents, les sauvés, les piégés et la durée de l'évacuation. La courbe des personnes encore à bord et le détail du dernier pas (arrivés, repartis, en visite, en marche, en attente) sont repliés derrière le bouton « Courbe », qui en montre une miniature. L'indicateur « occupation maximale » a été retiré de la barre : l'occupation se lit nœud par nœud sur le graphe, et module par module dans le panneau de chaque station. Les outils des algorithmes (navigation, trois critères d'itinéraire, évacuation) et les paramètres de l'incendie (α, θ₁, θ₂, δ) sont rangés dans des tiroirs ; leurs résultats se dessinent sur le graphe.

Pendant un incendie, l'interface montre (figure 14) :

- la fumée, en bouffées qui suivent `niveau_fumee` et s'écoulent le long des arêtes, des nœuds les plus enfumés vers les moins enfumés ;
- le nœud en feu, marqué de flammes ;
- l'alarme, signalée par une lumière rouge derrière la station, un liseré rouge autour d'elle et des gyrophares sur ses carrefours ;
- les nœuds enfumés, marqués d'un nuage ;
- les éléments bloqués : un nœud hachuré de jaune avec un badge rouge, une arête en tirets fermée par une écoutille à chaque bout ;
- les personnes qui évacuent, signalées par une flèche cyan au-dessus de la tête, tournée vers où elles vont.

Le mobilier des pièces et le fond (ciel étoilé, planètes, météorite, étoiles filantes) sont purement décoratifs et ne doivent pas être lus comme des données.

![Vue d'ensemble du réseau après 500 s à 60 arrivées par minute, en mode graphe. Chaque nœud et chaque arête a la couleur de son niveau d'occupation ; le panneau de la station A donne ses présents et l'occupation de chaque module ; la courbe « Encore à bord » est ouverte.](figures/ensemble.png 100%)

![Station A en coupe, 70 s après un feu allumé en A2 près du sas A1 : flammes sur A2, fumée qui s'écoule le long des arêtes, badges rouges sur les éléments bloqués, liseré rouge et gyrophares de l'alarme. Les occupants évacuent vers le sas A12 (flèches cyan) et repartent par les tunnels.](figures/feu-A2.png 100%)

### 7.3 Accessibilité et performances

L'interface vise les critères suivants :

- le contraste AA ;
- des repères redondants, puisque la couleur ne porte jamais seule une information (§ 3.4) ;
- un focus visible et une utilisation au clavier : la touche Tab parcourt les commandes et les stations, Entrée ouvre le panneau d'une station, les flèches déplacent la station choisie, Échap referme le tiroir ouvert ; le zoom se fait à la molette ou au pavé tactile, et le bouton « Graphe » donne la vue en coupe sans zoomer ;
- le respect de la préférence « réduire les animations » : le ciel et les planètes restent immobiles, la météorite et les étoiles filantes disparaissent, la fumée et les flammes sont figées, et les astronautes gardent la pose à l'arrêt.

La scène est un seul dessin SVG très détaillé : tout ce qui s'anime en continu oblige le navigateur à le repeindre. Deux choix en découlent. Les silhouettes des visiteurs sont dessinées une seule fois puis recopiées, et un astronaute change de pas à chaque pas de simulation plutôt que de bouger en continu. Les bouffées de fumée sont réutilisées d'une image à l'autre, et leur nombre maximal baisse tout seul quand les images ralentissent. Nous n'avons mesuré les performances que dans un navigateur sans carte graphique : 50 images par seconde pendant une simulation de 150 visiteurs (60 sans simulation), et environ 40 pendant un incendie, une fois le nombre de bouffées stabilisé. Les mêmes animations en continu faisaient tomber la simulation à 13 images par seconde.

## 8. Conclusion

Nous avons transposé le sujet de la zone commerciale en un réseau de trois stations spatiales, sans en perdre la structure. Chaque élément imposé garde son équivalent : macro-nœuds, zones de connexion, nœuds sources, format JSON, attributs des nœuds et des arêtes. Les algorithmes ont été écrits à la main et vérifiés contre une bibliothèque de référence :

- le graphe de navigation ;
- Dijkstra pour trois critères, en O(V² + E) ;
- le Dijkstra multi-sources pour l'évacuation ;
- la diffusion de la fumée et la détection.

La simulation multi-agents respecte à chaque pas les contraintes de capacité de la consigne, et son comportement global concorde avec la loi de Little.

Les expériences d'incendie montrent que la gravité d'un feu dépend avant tout de sa position dans le graphe. Un feu dans le carrefour de plus haut degré piège 2,5 fois plus de monde qu'un feu près d'un sas. Elles montrent aussi qu'un retard de détection de 30 s suffit à faire passer les pertes de presque rien à près de 20 %. La fumée, en ralentissant les occupants et en réduisant le débit des passages, allonge l'évacuation de 15 à 25 %. Ces résultats illustrent l'intérêt de la modélisation par les graphes pour la sécurité d'un bâtiment : elle désigne les nœuds critiques où placer en priorité capteurs, sorties et passages larges.

Le graphe des propriétés applique les mêmes outils à un autre réseau, celui des propriétaires. Les cliques des portefeuilles donnent une borne sur le nombre d'arêtes, atteinte quand deux propriétaires n'ont jamais plus d'une station en commun. Les points d'articulation désignent les stations et les propriétaires dont le retrait couperait la flotte en blocs. Le graphe réduit du contrôle majoritaire, toujours acyclique, fait apparaître les pôles de contrôle et les chaînes par lesquelles l'influence se transmet.

## 9. Limites et perspectives

**Modèle de fumée.** La règle de la consigne ne fait qu'augmenter la fumée : elle finit à 100 partout où elle diffuse, sans extraction ni ventilation. Dans une station réelle, la fumée suit la circulation d'air forcée ; une diffusion orientée selon la ventilation serait une extension naturelle. Les coefficients α et s ont été réglés sur un ordre de grandeur, pas mesurés. Le facteur de ralentissement 1 − f/200 reste à confronter aux mesures de vitesse de marche dans la fumée publiées dans la littérature sur l'évacuation.

**Définition d'un piégé.** Une personne est déclarée piégée dès que son nœud est bloqué (θ₂ = 60). Cette définition est prudente : dans la réalité, on traverse parfois une zone très enfumée pour atteindre une sortie proche. Les taux de piégés sont donc des majorants, à lire comme des comparaisons entre scénarios plutôt que comme des prévisions.

**Taux d'occupation d'une arête.** τ<sub>e</sub> mesure un débit d'entrée : une arête saturée en aval paraît vide. Nous l'avons corrigé à l'affichage (niveau 5 dès qu'une file existe). Une mesure de densité sur l'arête (personnes présentes / longueur) serait plus fidèle, mais sortirait de la définition de la consigne.

**Connaissance des occupants.** Le mode local (§ 5.6, Q3) n'est pas réalisé. Les évacués suivent le plus court chemin sans tenir compte de l'encombrement des sas ; un routage d'évacuation « moins encombré » répartirait mieux la charge entre les sorties.

**Données.** La capacité des tunnels (8 pers./s) est une valeur de modélisation, sans source. La plupart des valeurs du *Green Guide* ont été relevées dans une source secondaire et restent à vérifier dans l'original. Les parts de `proprietaires.json` sont fictives : la partie 6 illustre des méthodes sur un jeu de données construit pour elles, elle ne décrit pas la propriété réelle de stations existantes.

**Reproductibilité.** La simulation n'a pas de graine, par choix : deux exécutions diffèrent. Nos chiffres sont donc des moyennes sur 20 essais. Une graine réglable rendrait chaque essai rejouable à l'identique.

## Références

- Cormen, T. H., Leiserson, C. E., Rivest, R. L., Stein, C. (2009). *Introduction to Algorithms*, 3e éd. MIT Press.
- Department for Culture, Media and Sport (2008). *Guide to Safety at Sports Grounds* (« Green Guide »), 5e éd. Royaume-Uni. Valeurs relevées dans G. K. Still, thèse de doctorat, chap. 3 : <https://gkstill.com/CV/PhD/Chapter3.html>
- Dijkstra, E. W. (1959). A note on two problems in connexion with graphs. *Numerische Mathematik*, 1, 269–271.
- Fredman, M. L., Tarjan, R. E. (1987). Fibonacci heaps and their uses in improved network optimization algorithms. *Journal of the ACM*, 34(3), 596–615.
- Fruin, J. J. (1971). *Pedestrian Planning and Design*. Metropolitan Association of Urban Designers and Environmental Planners, New York.
- Hagberg, A. A., Schult, D. A., Swart, P. J. (2008). Exploring network structure, dynamics, and function using NetworkX. *Proceedings of the 7th Python in Science Conference*, 11–15.
- Hopcroft, J., Tarjan, R. (1973). Algorithm 447: efficient algorithms for graph manipulation. *Communications of the ACM*, 16(6), 372–378.
- Huang, Y., Shi, C., Dong, S., Zhang, S., Xu, L., Nian, G. (2025). Measuring spatial accessibility for wheelchair users: A case study in a Chinese campus. *PLoS One*, 20(12), e0335663. <https://doi.org/10.1371/journal.pone.0335663>
- Kerber, S. (2012). Analysis of Changing Residential Fire Dynamics and Its Implications on Firefighter Operational Timeframes. *Fire Technology*, 48, 865–891.
- Little, J. D. C. (1961). A Proof for the Queuing Formula: L = λW. *Operations Research*, 9(3), 383–387.
- Tarjan, R. (1972). Depth-first search and linear graph algorithms. *SIAM Journal on Computing*, 1(2), 146–160.
- Weidmann, U. (1993). *Transporttechnik der Fussgänger*. Schriftenreihe des IVT Nr. 90, ETH Zürich. <https://research-collection.ethz.ch/handle/20.500.11850/242008>

## Annexe A — Écarts à la consigne

Chaque écart est justifié dans le corps du rapport, à l'endroit indiqué.

| Consigne | Notre choix | Justification |
|---|---|---|
| Zone commerciale, centres, sorties | Réseau de stations, modules, sas | § 2.1 : même structure, autre habillage, accord de l'enseignante |
| `type ∈ {magasin, sanitaire, carrefour, sortie}` | `{module, carrefour, sas}` | § 2.3 : le sanitaire ne se distingue pas d'un module ; un sas est entrée et sortie |
| Nœuds sources (régions) à part | Les sas sont les nœuds sources | § 2.2 : on arrive dans une station en s'amarrant à un sas |
| Trois couleurs, seuils 0,4 et 0,8 | Cinq niveaux, bornes 0,2 / 0,4 / 0,6 / 0,8 | § 3.4 : les seuils imposés sont conservés ; la palette est graduelle |
| Vert, orange, rouge | Du cyan pâle au jaune, mêmes classes | § 3.4 : l'orange et le rouge sont réservés au feu et à l'alarme |
| τ<sub>e</sub> = φ<sub>e</sub> / c<sub>e</sub> pour la couleur | Niveau 5 dès qu'une file attend au bout de l'arête | § 3.4 : une arête saturée en aval paraîtrait vide |
| Modèle minimal par effectifs | Agents (extension ⋆) | § 3.1 : suivre les déplacements et les profils |
| Itinéraire « région → centre » | Itinéraire de sas à lieu précis | § 4.5 : la destination d'un visiteur est un lieu, pas une station |
| Champs ajoutés | `x`, `y` (facultatifs) | § 2.3 : position sur le plan, pour l'affichage |
| Champ `largeur` des arêtes | Ignoré à la lecture | § 2.3 : la capacité est donnée directement |
| Connaissance globale ou locale | Globale de l'état détecté ; mode local non réalisé | § 5.6 (Q3) |
| `proprietaires.json` fourni | Écrit par le groupe : douze stations, parts fictives | § 6.1 : avec trois stations, les questions seraient triviales |

Table : Tableau A1 — Écarts à la consigne et leur justification.

## Annexe B — Reproduire les résultats

Depuis la racine du dépôt, avec Python 3.11 ou plus récent :

```
python -m venv .venv
source .venv/bin/activate              (Windows : .venv\Scripts\activate)
pip install -e ".[test]"
pytest                                 tests unitaires
ruff check .                           analyse statique
python -m serveur                      application, sur http://localhost:8000
python epic9_rapport/mesures.py        chiffres et figures du rapport (10 min environ)
python epic8_proprietes/analyse.py     graphe des propriétés : vérifications et figures de la partie 6
python epic9_rapport/construire.py     ce rapport, en HTML et en PDF (build/)
```

Les chiffres bruts sont écrits dans `epic9_rapport/resultats/mesures.json` et `proprietes.json`, les figures dans `epic9_rapport/figures/`. Comme la simulation n'a pas de graine, un nouveau lancement donne des moyennes voisines, mais pas identiques à celles de ce rapport.

## Annexe C — Hypothèses de modélisation

| Hypothèse | Valeur | Raisonnement |
|---|---|---|
| Gravité artificielle | marche terrestre | Rend utilisables les données de foule au sol ; garde son sens au profil PMR |
| Capacité d'un passage | 2 ou 1 pers./s | Arrondi entier de largeur × 1,37 (≈ 1,5 m ou 0,7 m), § 2.3 |
| Capacité d'un tunnel | 8 pers./s | Tunnel large (≈ 5,8 m), valeur de modélisation |
| Durée d'une visite | 60 à 600 s, uniforme | Ordre de grandeur d'une visite de module |
| Poids de l'encombrement | β = 1 | Une arête pleine compte double |
| Effet de la fumée | k(f) = 1 − f/200 | Baisse proportionnelle, plancher 1/2 pour qu'on ne s'arrête jamais |
| Diffusion | α = 0,02, s = 1 | Foyer intenable en 1 min, station en 3 min 30 (§ 5.2) |
| Seuils de détection | θ₁ = 20, θ₂ = 60 | Enfumé dès une fumée nette, bloqué quand le passage devient intenable |
| Retard sans capteur | δ = 10 s | Délai de perception par un occupant ou un capteur voisin |
| Fumée d'une arête | maximum des extrémités | Un passage est aussi dangereux que son bout le plus enfumé |

Table : Tableau C1 — Hypothèses sans source directe.
