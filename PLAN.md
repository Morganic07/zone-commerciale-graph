# PLAN — Modélisation et simulation d'un réseau de stations spatiales

Projet de théorie des graphes, 4e année. Sujet : `consignes.pdf`. Travail de groupe, rendu dans 2 à 4 semaines : rapport PDF et soutenance avec démonstration.

Ce document fixe l'architecture, les formats et les décisions de modélisation, chacune avec sa justification. Le découpage du travail est dans `AVANCEMENT.md`.

## 0. Transposition du sujet

La consigne porte sur une zone commerciale. Le groupe la transpose à un réseau de trois stations spatiales habitées, du type de l'ISS, avec l'accord de l'enseignante. La consigne le permet : les choix doivent « rester cohérents avec le socle commun et être clairement justifiés ».

**Principe : on change l'habillage, pas la structure.** Chaque élément imposé par la consigne garde un équivalent, et le rapport donne cette correspondance en toutes lettres.

| Consigne | Transposition |
|---|---|
| Zone commerciale | Réseau de trois stations en orbite |
| Centre commercial (macro-nœud) | Station |
| Zone de connexion entre centres | Tunnel de transfert pressurisé entre deux stations |
| Nœud source (quartier, parking, station de transport) | Les deux sas de chaque station : les visiteurs y arrivent en s'amarrant (décision du 2026-11-20) |
| Magasin | Module (type `module` dans les fichiers) : laboratoire, serre, observatoire, quartiers d'équipage, salon |
| Sanitaire | Module d'hygiène |
| Couloir-carrefour | Nœud de jonction (sur l'ISS, le module Unity) |
| Sortie | Sas, à la fois entrée et sortie de la station |
| Couloir, passage | Passage entre deux modules, à travers une écoutille |
| Visiteurs | Équipage, scientifiques et touristes spatiaux |
| Personne à mobilité réduite | Personne en fauteuil roulant : les stations simulent la gravité (§ 4.1 et 4.2) |
| Propriétaires | Agences spatiales et opérateurs privés (§ 7) |

**Pourquoi des tunnels et pas des navettes entre les stations.** Une navette transporte des groupes à heures fixes : elle casserait le modèle de flux continu de la consigne (capacité par unité de temps, longueur). Un tunnel pressurisé se modélise exactement comme une zone de connexion. C'est la part fantaisiste du sujet, assumée dans le rapport.

## 1. Architecture

Trois couches, dépendantes dans un seul sens : moteur ← serveur ← page.

**Rangement par epic** (décision du 2026-11-24). Un dossier par epic, au nom importable en Python (`epic2_donnees`). Dans chaque epic, les couches gardent leurs sous-dossiers (`moteur/`, `serveur/`, `web/`, `donnees/`, `tests/`). Les fichiers qui grossissent d'epic en epic, comme `modele.py`, le serveur ou la page, restent dans l'epic où ils sont nés.

```
graph-satellites/
├── epic2_donnees/             (l'epic 1, le socle, n'a plus de dossier depuis le 2026-11-24)
│   ├── moteur/                Python pur : aucune dépendance web ni graphe
│   │   ├── modele.py          nœuds, arêtes, stations, réseau, statuts
│   │   └── chargement.py      JSON ↔ modèle (sans validation, décision du 2026-11-20)
│   ├── donnees/               stations/*.json, reseau.json, parametres.json
│   └── tests/
├── epic3_visionneuse/
│   ├── serveur/               FastAPI : expose le moteur à la page
│   ├── web/                   page : index.html, JS (iso, stations, scene, simulation, outils), CSS, vendor/ (police)
│   └── tests/
├── epic4_algorithmes/
│   ├── moteur/
│   │   ├── navigation.py      graphe orienté de navigation : sens, filtres PMR et blocage, poids
│   │   └── chemins.py         Dijkstra, une fonction par critère, distances d'évacuation
│   └── tests/
├── epic5_simulation/
│   ├── moteur/                simulation.py (agents, pas de temps, capacités, admission,
│   │                          niveau d'occupation), demande.py (arrivées, routage, visites),
│   │                          indicateurs.py (mesures, exports CSV)
│   └── donnees/               simulation.json
├── epic6_incendie/moteur/     incendie.py : diffusion, détection, effets, évacuation
├── epic7_interface/
├── epic8_proprietes/          partie 4, exercice de réflexion (§ 7) : donnees/proprietaires.json,
│                              script d'aide facultatif, hors moteur et hors application
└── epic9_rapport/             rapport.md, sources.md, figures générées, construction PDF (pandoc)
```

**Pourquoi un moteur pur.** Les algorithmes doivent être codés à la main et testés unitairement. Isolés de toute interface, ils se testent sans serveur, et le rapport peut produire ses figures en appelant directement le moteur.

**Stack.** Choix issu de la recherche d'antériorité.
- **Python ≥ 3.11.** Dépendances d'exécution : `fastapi`, `uvicorn`. Dépendances de test : `pytest`, `httpx` (pour le client de test FastAPI), `networkx`, `ruff`. `mypy` a été retiré le 2026-11-24, avec les annotations de type, jugées illisibles pour un débutant (décision de l'utilisateur).
- **`networkx` ne sert qu'aux tests**, comme oracle : il vérifie nos propres résultats. Un test garantit qu'aucun dossier `epic*/moteur/` ne l'importe. Seule exception : le script d'aide facultatif de la partie 4 (§ 7), qui n'est ni du moteur ni de l'application.
- **Page.** Du JavaScript sans bibliothèque, sans npm ni étape de compilation. Jusqu'à l'epic 6, Cytoscape.js (MIT) dessinait le graphe, ses nœuds composés représentant les macro-nœuds, avec les agents sur un calque `<canvas>`. Depuis l'epic 7 (2026-12-10), un petit moteur isométrique écrit par nos soins (`web/iso.js`) dessine les stations en SVG à partir de leur plan, avec leur graphe et les visiteurs ; Cytoscape est retiré. Voir `epic7_interface/DESIGN.md`.
- **Transport.** C'est la page qui pilote l'horloge : elle demande un pas au serveur toutes les `1000 / vitesse` ms. Pause = plus de demandes ; pas à pas = une demande. Il n'y a pas de WebSocket.
- **Lancement en une commande** : `python -m serveur` depuis la racine du projet (fichier `serveur.py`, décision de l'utilisateur, 2026-11-24 ; avant : `python -m epic3_visionneuse.serveur`), puis on ouvre la page indiquée.

**Une interface qui grandit avec le moteur** (décision du 2026-11-20). Plutôt qu'une interface faite d'un bloc à la fin, une visionneuse est livrée juste après les données : elle affiche le réseau et les plans des stations, et se recharge après chaque modification d'un fichier JSON. Chaque epic suivant ajoute ensuite ce qu'il faut pour voir son travail : itinéraires, puis simulation, puis incendie. Pourquoi : un plan mal saisi ou un algorithme faux se repère bien plus vite à l'œil que dans un test. Le moteur reste pur : seuls `epic3_visionneuse/serveur/` et `epic3_visionneuse/web/` grandissent.

**Design.** D'abord « super simple » (même décision : une page claire et sobre, sans recherche graphique). Remplacé le 2026-12-10, pour l'interface finale (epic 7), par une charte illustrée : stations dessinées en isométrique à partir de leur plan, coupe transparente au zoom, panneaux d'information, ciel animé. Elle est fixée dans `epic7_interface/DESIGN.md`, et sa maquette est dans `epic7_interface/maquette/`.

**Écartés.** Dash Cytoscape : plus maintenu depuis 2 ans. sigma.js : son rendu WebGL et sa compilation sont superflus pour 80 nœuds. vis-network : pas de nœuds composés. D3 : trop bas niveau pour le délai. NiceGUI : n'a pas de composant de graphe, il aurait fallu intégrer Cytoscape quand même.

## 2. Formats de données

### 2.1 Station

On reprend **exactement le format imposé** (section 2.3 de la consigne) : liste `noeuds` et liste `aretes`, avec les champs imposés. L'exemple de la consigne doit se charger. (La réécriture à l'identique a été abandonnée le 2026-11-24 : le programme ne réécrit jamais de fichier.)

**Valeurs de `type` : trois valeurs au lieu des quatre de la consigne** (décisions de l'utilisateur, 2026-11-20 et 2026-11-29). La consigne impose `type ∈ {magasin, sanitaire, carrefour, sortie}`. Nous employons `module`, `carrefour` et `sas` :
- `module` remplace `magasin`, plus réaliste dans une station spatiale (2026-11-20) ;
- `sanitaire` est fondu dans `module` (2026-11-29) : un module d'hygiène se visite comme les autres, et rien dans la simulation ne le distingue ;
- `sas` remplace `sortie` (2026-11-29) : un sas est à la fois l'entrée et la sortie d'une station (les visiteurs y arrivent et en repartent).

Le champ `statut` garde les valeurs de la consigne : un sas a le statut `sortie`. Le programme ne valide pas les valeurs : un fichier au format de la consigne se charge toujours, mais ses magasins et ses sorties ne seront pas reconnus comme modules et comme sas. **Écarts à justifier dans le rapport** (story 9.2).

Champs facultatifs ajoutés, tous justifiés :
- `x`, `y` sur les nœuds : la position sur le plan, pour l'affichage ;
- `nom` sur les nœuds : retiré du programme (décision du 2026-11-24, code simplifié) ; un nœud se désigne par son identifiant (`A4`) ;
- `largeur` sur les arêtes : prévu par la consigne comme facultatif, mais ni lu ni écrit par le programme (décision du 2026-11-24, code simplifié) : un fichier qui le contient se charge, le champ est ignoré. La capacité `capacite_max` est donnée directement.
- **Unités de `capacite_max`** : pour un nœud, c'est un **nombre de personnes** présentes en même temps (un stock) ; pour une arête, c'est un **débit en personnes par seconde**, comme le définit la consigne (« flux maximal de personnes par unité de temps »). Le nom du champ, imposé, est gardé tel quel ; une clé `commentaire` en tête de chaque fichier de données le rappelle (le chargement l'ignore). Pourquoi un débit pour une arête : un passage se traverse, on n'y reste pas, et ce qui le limite est son goulot (une écoutille ne laisse passer que tant de personnes par seconde). C'est ce débit qui ralentit une évacuation.
- **Capacités des arêtes : 2 ou 1 personne par seconde** (décision de l'utilisateur, 2026-11-26) :

  | Passage | `capacite_max` | Largeur équivalente |
  |---|---|---|
  | Arête de sas, passage ordinaire, tunnel entre stations | 2 personnes/s | ≈ 1,5 m |
  | Goulot (A2–A5 dans la station A) et passage non PMR | 1 personne/s | ≈ 0,7 m |

  **Source** : le débit maximal à travers un passage plat est de 82 personnes par mètre de largeur et par minute, soit 1,37 personne/(m·s) (*Guide to Safety at Sports Grounds*, « Green Guide », 5e édition, 2008 ; `parametres.json`, `debit_par_metre`, et `epic9_rapport/sources.md`). La capacité d'une arête vaut donc largeur × 1,37 ; la largeur équivalente du tableau est la capacité divisée par 1,37.

  **Pourquoi arrondir à un entier** : avec Δt = 1 s, une arête admet au plus `c_e · Δt` entrées par pas (§ 4.1), et une entrée compte une personne entière. Les capacités calculées d'abord à partir des largeurs (0,6 m → 0,82 ; 0,8 m → 1,1 ; 1 m → 1,37 ; 1,2 m → 1,64 personne/s) n'étaient pas entières : une arête à 0,82 n'aurait jamais admis personne (0 entrée par pas), et toutes les autres seraient tombées à 1 personne/s, sans plus de différence entre un goulot et un passage ordinaire. On a donc fixé deux valeurs entières, qui gardent cette différence : 2 pour un passage où l'on se croise (≈ 1,5 m, la largeur d'un couloir pour deux personnes), 1 pour un passage où l'on passe un par un (≈ 0,7 m, une écoutille étroite). Une règle intermédiaire, capacité = longueur, a été essayée le même jour puis écartée : elle mélangeait des mètres et des personnes par seconde, et donnait des débits sans réalité physique (300 à 600 personnes/s dans les tunnels).

  Le goulot de la station A (§ 6) est le passage A2–A5, entre deux jonctions : 1 personne/s, moins que les 2 des arêtes des sas.

**Ce qui n'entre pas dans le JSON** : les valeurs calculées (taux d'occupation, coût, trafic, fumée des arêtes). Les stocker les ferait diverger de la simulation.

### 2.2 Réseau

```json
{
  "stations": [{"id": "A", "fichier": "stations/A.json", "x": 0, "y": 0}],
  "connexions": [
    {"source": "A:SAS2", "cible": "B:SAS1", "capacite_max": 2, "longueur": 350.0,
     "statut": "libre", "sens": "bidirectionnel", "pmr": true}
  ]
}
```

- Ce fichier n'est pas imposé par la consigne : ses noms suivent le sujet transposé.
- Au chargement, chaque nœud d'une station est **préfixé par l'identifiant de la station** (`A:LAB1`) : deux stations peuvent ainsi employer les mêmes noms internes sans collision.
- Une connexion (un tunnel) relie le **sas** d'une station au sas d'une autre. Les sas servent d'interface entre le graphe intérieur et le réseau.
- Les attributs exigés par la consigne pour une connexion (capacité, longueur, accessibilité) sont `capacite_max`, `longueur` et `pmr`.
- **Vue macro** : on contracte chaque station en un seul nœud. Elle sert à l'affichage du réseau, où chaque station est dessinée d'un bloc avec ses nœuds (une boîte Cytoscape jusqu'à l'epic 6, une station illustrée depuis l'epic 7), et à la discussion du rapport. Aucune fonction du moteur ne la calcule (retirée le 2026-11-24, faute d'usage hors des tests).
- **Les nœuds sources sont les sas** (décision du 2026-11-20) : chaque station a deux sas, par lesquels les visiteurs arrivent de l'extérieur en s'amarrant, et par lesquels ils repartent. Le réseau n'a donc pas de point d'arrivée à part : la liste `sources`, restée vide, a été retirée du format et du code (décision de l'utilisateur, 2026-11-29).
- **Toutes les arêtes sont bidirectionnelles** dans nos plans (même décision). Le champ `sens` reste dans le format imposé. Le graphe de navigation et les itinéraires savent traiter une arête `unique`, mais pas les distances d'évacuation : elles comptent sur des arêtes bidirectionnelles pour se passer du graphe inversé (décision de l'utilisateur, 2026-11-24). Un plan avec une arête `unique` fausserait l'évacuation.

### 2.3 Réglages de la simulation et paramètres

- `epic2_donnees/donnees/parametres.json` : les valeurs physiques, chacune avec sa source ou sa justification (§ 4.1).
- `epic5_simulation/donnees/simulation.json` : la durée d'une visite, de `duree_visite_min` à `duree_visite_max` secondes (60 à 600 s), et `beta`, le β du critère « moins encombré » (1 : une arête pleine compte double, décision de l'utilisateur, 2026-11-29). Le rythme d'arrivée et la part de PMR se règlent sur la page (décision de l'utilisateur, 2026-11-29).
- La page démarre une simulation unique, dont l'affluence se règle au curseur (visiteurs par minute pour tout le réseau, répartis entre les sas dans les proportions de départ). Le feu se déclenche au clic, avec α, θ₁, θ₂, δ et le mode de connaissance réglés dans le panneau.

## 3. Algorithmes (codés à la main)

| Besoin | Algorithme | Complexité |
|---|---|---|
| Plus court chemin | Dijkstra (recherche du plus proche dans une liste), coût = `longueur` | O(V² + E) |
| Moins encombré | Dijkstra, coût = `longueur × (1 + β·τ_e)` | O(V² + E) |
| Accessible PMR | Dijkstra sur le sous-graphe des arêtes `pmr`, coût = longueur | O(V² + E) |
| Distances d'évacuation | Un seul Dijkstra multi-sources, lancé depuis toutes les sorties (graphe non inversé : toutes les arêtes sont bidirectionnelles) | O(V² + E) |

- **Connexité, points d'articulation, composantes fortement connexes et graphe réduit ne sont pas codés dans le moteur** (décision de l'utilisateur, 2026-11-26 ; l'ancienne story 4.5, qui les prévoyait, est supprimée, et la 4.6 n'affiche plus d'articulations) : seule la partie 4 en a besoin, et elle se traite par écrit (§ 7). La consigne ne demande pas d'articulations sur le réseau des stations.
- **Tous les coûts sont positifs**, condition nécessaire à Dijkstra.
- **Dijkstra sans tas** (décision du 2026-11-24, code simplifié) : à chaque tour, on cherche le nœud le plus proche en parcourant la liste des nœuds à traiter. C'est O(V² + E) au lieu de O((V+E) log V) avec un tas binaire, mais le réseau ne compte que quelques dizaines de nœuds, et le code se lit sans connaître le module `heapq`. Le rapport le justifie.
- **Le graphe de navigation est orienté** : une arête `bidirectionnel` donne deux arcs, une arête `unique` un seul.
- **Les arêtes et nœuds bloqués** (statut connu) sont retirés du graphe de navigation.
- **Critère « moins encombré ».** C'est une longueur pénalisée : la foule ralentit, et β règle à quel point. Avec β = 0, on retrouve le plus court chemin.
- **Alternative écartée : le goulot le plus large.** On maximiserait la capacité restante du tronçon le plus chargé. Rejeté parce que ce critère ignore la distance et peut imposer des détours absurdes. Il est cité dans le rapport avec ce motif.
- **Une somme des τ seule est rejetée** : son résultat dépendrait du découpage des passages en arêtes, pas de la station.
- **Itinéraire d'une région vers une station** (question 2 de la consigne) : une région est un sas, et on entre dans une station par l'un de ses sas. L'itinéraire est donc calculé de nœud à nœud, du sas de départ au sas d'arrivée choisi, par les trois fonctions de `chemins.py`. Le choix automatique du meilleur sas d'entrée, prévu par la story 4.3, est écarté le 2026-11-24 (décision de l'utilisateur) : la destination d'un visiteur est un lieu précis, pas une station abstraite. Motif complet dans `AVANCEMENT.md` (4.3) et `epic9_rapport/ecarts.md`.

## 4. Modèle de simulation

### 4.1 Temps et valeurs physiques

- **Δt = 1 s.** Les capacités d'arête de la consigne sont des débits (personnes par unité de temps) : une arête admet au plus `c_e · Δt` entrées par pas (c_e = capacité d'une arete)
- **Pas d'apesanteur : les stations simulent la gravité** (gravité artificielle, par rotation). Les occupants marchent comme sur Terre. Les valeurs physiques sont donc celles d'une personne au sol, tirées des études de foule et de mobilité terrestres :
  - vitesse de marche d'une personne valide (1,34 m/s) ;
  - vitesse d'une personne en fauteuil roulant (0,67 m/s) ;
  - débit de passage par mètre de largeur, d'où les capacités d'arête, arrondies à 1 ou 2 personnes par seconde (§ 2.1) ;
  - surface par personne, d'où la capacité des modules.
- **Sources** (story 2.1) : `epic2_donnees/donnees/parametres.json`, détaillées dans `epic9_rapport/sources.md`.
- **Règle** : chaque valeur cite sa source. Quand aucune source publiée n'existe, la valeur est marquée **hypothèse** dans `parametres.json`, avec son raisonnement (un ordre de grandeur tiré d'une valeur sourcée). Le rapport liste ces hypothèses à part. Aucune valeur n'est donnée sans l'une ou l'autre.

### 4.2 Agents (extension ⋆)

Chaque visiteur est un agent : il a un profil (valide ou PMR), un sas d'arrivée, une station, une liste de 1 à 3 modules, un temps de visite aléatoire, et un itinéraire.

**Pourquoi des agents.** La consigne demande de « suivre leurs déplacements » et de calculer des itinéraires par profil. Avec des effectifs agrégés, il faudrait suivre la destination de chaque groupe. Les contraintes du modèle minimal restent respectées à l'identique.

**Accessibilité.** Les stations ont une gravité artificielle : on y marche comme sur Terre. Le profil « à mobilité réduite » désigne donc, comme dans la consigne, une personne en fauteuil roulant. Une arête est `pmr: false` quand un fauteuil n'y passe pas : écoutille trop étroite ou à seuil, échelle, passage coudé ou encombré d'équipements. Un tel passage reste praticable par une personne valide.

**États d'un agent :**
1. **Dans un nœud**, où il compte dans l'occupation `o_v`.
2. **Sur une arête**, avec sa position (en mètres) depuis l'extrémité de départ.
3. **En attente au bout d'une arête**, parce qu'il a été refusé à l'entrée du nœud suivant.

**Un pas de temps se déroule ainsi :**
1. Les arrivées sont générées aux sas, au rythme fixé par l'affluence réglée.
2. Les agents sur une arête avancent de `v · Δt`, où `v` dépend du profil et de la fumée.
3. Les agents arrivés au bout d'une arête demandent à entrer dans le nœud. Ce nœud offre `c_v − o_v` places. Les candidats sont **tirés au sort** avec le module `random` de Python, sans graine (décision de l'utilisateur, 2026-11-26) : deux simulations ne sont pas identiques. Les refusés attendent et réessaient au pas suivant.
4. Les agents qui quittent un nœud prennent l'arête suivante de leur itinéraire, dans la limite de `c_e · Δt` entrées par pas.
5. Les indicateurs sont mis à jour.

**Invariants vérifiés à chaque pas** par les tests : `o_v ≤ c_v` et `φ_e ≤ c_e · Δt`. **Conservation** : agents créés = agents présents + agents repartis + agents sauvés.

**Demande** (`demande.py`) : arrivée à un sas, choix d'une station puis de 1 à 3 modules, visite d'une durée aléatoire, départ par un sas. La part de PMR est réglable. Choix de l'utilisateur (2026-11-29) : le sas d'arrivée est tiré au sort uniformément parmi tous les sas ; le visiteur repart par son sas d'arrivée, où son vaisseau est amarré ; à chaque pas, un visiteur arrive avec la probabilité `arrivées par minute / 60`, d'où 60 arrivées par minute au plus (code simplifié, 2026-11-29). Son sas d'arrivée est ajouté en fin de sa liste de lieux : le retour se traite comme une visite de plus, et il repart dès qu'il atteint ce dernier lieu.

**Routage** (`rerouter`, dans `demande.py`) : par défaut, le critère « moins encombré ». Un agent PMR n'emprunte que des arêtes `pmr`. L'itinéraire est recalculé quand l'objectif change ou que le graphe de navigation est modifié. Mise en œuvre (décision de l'utilisateur, 2026-11-29) : une seule règle, le visiteur recalcule la fin de son chemin à chaque nœud, juste avant d'en repartir, sur le graphe du moment ; un nœud ou une arête bloqués sont ainsi contournés sans détecter le changement. Ce recalcul étant systématique, le chemin n'est jamais calculé ailleurs (simplification du 2026-12-01) : à l'arrivée, le chemin d'un visiteur vaut [son sas, son premier module], et en fin de visite [son lieu suivant] ; `rerouter` trace la route avant le départ. Le pas se joue donc en trois étapes séparées (`avancer`, `entrer`, puis recalcul, puis `partir`). τ_e est celui du dernier pas, φ_e / (c_e · Δt) : il compte les entrées sur l'arête, pas la file d'attente à son bout. Seuls les visiteurs dans un nœud se réorientent ; un visiteur déjà engagé sur une arête qui se bloque relève de l'incendie (§ 5.4). **Traité à l'epic 6 (6.4)** : si le nœud où se trouve un visiteur, ou le lieu où il va, devient bloqué, il n'a plus aucun chemin, et Dijkstra renvoie un chemin vide. Une personne présente dans la station en feu évacue et ne passe plus par `rerouter` (§ 5.4). Les autres ne vont plus dans la station fermée, sauf à ses sas : seul le sas où leur vaisseau est amarré peut être bloqué sur leur route. Elles repartent alors par le sas ouvert le plus proche, ou par celui où elles se trouvent (décision de l'utilisatrice, 2026-12-02).

### 4.3 Taux d'occupation et couleurs

- **Taux d'un nœud** : `τ_v = o_v / c_v`.
- **Taux d'une arête** : `τ_e = φ_e / (c_e · Δt)`, la définition de la consigne, où `φ_e` est le nombre d'entrées sur l'arête pendant le pas. La contrainte de débit en découle directement.
- **Limite assumée, à discuter dans le rapport.** Une arête saturée en aval, où plus personne n'entre, paraît peu chargée. La file d'attente au bout de l'arête est donc affichée à part.
- **Palette à 5 niveaux partout**, bornes 0,2 / 0,4 / 0,6 / 0,8. Les seuils imposés de 0,4 et 0,8 tombent sur des bornes : la lecture vert / orange / rouge de la consigne reste possible. Le dégradé répond à la palette « graduelle » demandée pour les connexions.
- **Mise en œuvre (5.4)** : `niveau` (`simulation.py`) range un taux dans son niveau (une borne appartient au niveau du dessus, 1 ou plus donne 5). Le serveur envoie, à chaque pas, le taux et le niveau de chaque nœud et de chaque arête, et pour une arête le nombre de personnes en marche et en attente au bout. La page écrit la file à part sur l'arête et le taux dans l'infobulle.
- **Couleurs (5.5, choix de l'utilisateur le 2026-11-30 : du vert au rouge)** : `#1A9641`, `#A6D96A`, `#FDAE61`, `#F46D43`, `#D73027`, du niveau 1 au niveau 5. Les niveaux 1-2 sont verts, 3-4 orange, 5 rouge : on retrouve exactement les trois couleurs de la consigne. Elles colorent les nœuds et les arêtes pendant la simulation, avec une légende à 5 cases. **Limite pour les daltoniens, à dire dans le rapport** : le vert du niveau 1 et le rouge du niveau 5 ont une luminance voisine (0,22 et 0,17), donc se confondent pour une personne qui ne distingue pas le rouge du vert. L'information n'est pas portée par la seule couleur : chaque nœud affiche « présents / capacité », un nœud plein est cerclé de noir, l'infobulle donne τ et le niveau. Les niveaux 2 et 3 sont pâles sur le fond blanc (contraste 1,5 à 1,7) : les nœuds reçoivent un fin contour pendant la simulation.
- **Arête avec une file d'attente : niveau 5** (écart à la consigne, décision de l'utilisateur le 2026-11-30, à justifier dans le rapport). τ_e mesure un débit : quand le nœud d'arrivée est plein, plus personne n'entre dans l'arête, τ_e tombe à 0 et l'arête paraissait verte alors que des personnes y attendent. Dès qu'au moins une personne attend au bout d'une arête, celle-ci passe donc au niveau 5. Le τ_e de la consigne reste affiché tel quel dans l'infobulle.
- **La fumée et le blocage** passent par un autre canal que la couleur (bordure, icône), pour ne jamais être confondus avec l'occupation.
  Mise en œuvre (6.6) : la fumée réelle est un halo gris autour du nœud, d'autant plus large et opaque qu'elle est épaisse ; un nœud enfumé (statut connu) a une bordure en tirets, un nœud bloqué une bordure double ; une arête bloquée porte une barrière ⊥ en son milieu (pas de tirets, déjà pris par les arêtes non PMR) ; le nœud en feu porte 🔥 ; une personne qui évacue est un triangle. Le feu s'allume au clic, un seul par simulation (« Recommencer » l'éteint) ; α, θ₁, θ₂ et δ se règlent dans le panneau « incendie.py », pré-remplis depuis `incendie.json`.

## 5. Incendie

Il est limité à une station. Un agent qui atteint un sas est **sauvé** et quitte la simulation : il a quitté la station en feu, vers un tunnel ou un vaisseau amarré. C'est la procédure réelle de l'ISS, où l'équipage se regroupe dans les vaisseaux amarrés. Le rapport peut citer l'incendie de la station Mir en 1997.

### 5.1 Diffusion de la fumée

On applique la règle de la consigne :

`f_v(t+1) = min(100, f_v(t) + α Σ_{u ∈ N(v)} (f_u(t) − f_v(t))⁺ + s_v(t))`

- `N(v)` désigne les voisins **non orientés** : la fumée ignore le sens de circulation.
- `s_v > 0` seulement pour les nœuds en feu.
- La règle ne fait qu'augmenter la fumée, qui finit à 100 partout où elle diffuse. Le rapport le signale.
- **Fumée d'une arête** = le maximum de ses deux extrémités : un passage est aussi dangereux que son bout le plus enfumé. Le format JSON n'a pas besoin d'être étendu.
- **Limite à discuter dans le rapport** : dans une station, la fumée suit aussi la ventilation. La règle de la consigne, symétrique, ne le représente pas. Une diffusion orientée selon la ventilation est une extension possible, non prévue.

### 5.2 Détection

On distingue l'**état réel** et le **statut connu** :
- L'**état réel** est le niveau de fumée. C'est lui qui agit sur la vitesse et sur la capacité.
- Le **statut connu** est `enfumé` au-delà de θ₁ et `bloqué` au-delà de θ₂. C'est lui qui sert au calcul des chemins.
- Un nœud **avec capteur** met à jour son statut connu immédiatement.
- Un nœud **sans capteur** le met à jour δ pas après le franchissement du seuil.

### 5.3 Effets (réponses aux questions du rapport)

- **La fumée réduit à la fois la vitesse et la capacité**, en proportion de son niveau. Moins de visibilité veut dire moins de vitesse, donc moins de débit. Mise en œuvre (6.3) : vitesse et débit sont multipliés par `1 − f/200`, où f est la fumée de l'arête (le maximum de ses extrémités) : rien ne change sans fumée, il reste la moitié à 100. Le 0,5 est une hypothèse (`epic9_rapport/sources.md`) : il ne tombe pas à 0, pour que personne ne reste immobile dans la fumée. Seul le débit des arêtes baisse, pas la capacité des nœuds : un module enfumé ne contient pas moins de place, on le traverse moins vite.
- **Débit réduit et personnes entières.** Le débit réduit `c_e · Δt · (1 − f/200)` n'est plus entier (§ 2.1) : sa partie décimale est la chance d'une entrée de plus (1,5 donne 1 ou 2 entrées, à pile ou face). Arrondir vers le bas aurait fermé toute arête de 1 personne/s dès la première trace de fumée. `φ_e ≤ c_e · Δt` reste vrai.
- **Une personne engagée sur une arête qui devient bloquée** continue si elle a dépassé la moitié, et fait demi-tour sinon. Dans les deux cas, elle recalcule ensuite son chemin. Mise en œuvre (6.3) : le statut connu de l'arête décide (§ 5.2) ; à la moitié exacte, elle continue. Après un demi-tour, elle a parcouru plus de la moitié dans l'autre sens : elle ne refait jamais demi-tour sur la même arête.
- **La connaissance des occupants** est un paramètre, comparé dans le rapport :
  - **global** : chacun connaît l'état réel de toute la station ;
  - **local** : chacun connaît les statuts détectés (capteurs et retard δ) et la fumée réelle de son nœud et de ses voisins.

### 5.4 Évacuation

- **Déclenchement** : à la première détection, tous les agents de la station passent en évacuation.
- **Cible** : la sortie la plus proche, obtenue par le Dijkstra multi-sources (§ 3).
- **Recalcul** à chaque mise à jour du graphe de navigation.
- **Agent piégé** : un agent qui n'a plus aucun chemin vers une sortie (distance infinie).
- **Station fermée** : à l'alarme, la station en feu ne reçoit plus personne. Ses nœuds, sauf ses sorties, sont retirés des trajets des visiteurs : qui allait y entrer fait demi-tour au sas et repart, qui ne faisait que la traverser la contourne. Sauvés, piégés, courbe et charge des sorties ne portent donc que sur les présents à l'alarme : sauvés + piégés = présents.
- **Mise en œuvre (6.4, `epic6_incendie/moteur/evacuation.py`)** :
  - est **présente** à l'alarme une personne dans un nœud de la station, ou sur une arête qui mène d'un nœud de la station à un autre ; celle qui arrive par un tunnel n'y est pas encore ;
  - les autres visiteurs rayent de leurs lieux les modules de la station ; si l'un d'eux était leur destination, ils vont au lieu suivant (au pire leur sas d'arrivée) ;
  - une personne qui évacue suit, à chaque nœud, le nœud suivant vers le sas le plus proche (`chemins_d_evacuation`, critère « plus court ») ; elle est **sauvée** en entrant dans un sas, **piégée** dans un nœud qui n'a plus de chemin vers un sas, ce qui est toujours le cas d'un nœud bloqué (décision de l'utilisatrice, 2026-12-02). Sauvés et piégés quittent la simulation ;
  - le pas pendant l'incendie : feu (diffusion puis détection), alarme, règle de la moitié, puis le pas de l'epic 5, avec l'évacuation entre les entrées et les départs ;
  - la durée d'évacuation est la longueur de la courbe jusqu'à son premier zéro.

**Indicateurs :**
- temps d'évacuation total, et courbe des personnes encore à bord ;
- nombre de personnes piégées ;
- charge de chaque sortie.

Pas d'indicateurs de fréquentation hors incendie (occupation moyenne, temps de trajet, goulots) : la consigne ne les demande pas, la story a été abandonnée (décision de l'utilisateur, 2026-11-30).

Tous s'exportent en CSV pour le rapport.

## 6. Plan des stations

**Le plan de la station détaillée A est dessiné par le groupe** (consigne § 5). Une station est en trois dimensions, mais son plan est dessiné à plat (positions `x`, `y`) : seules comptent les liaisons entre modules, pas leur disposition dans l'espace. Les arêtes non PMR viennent d'écoutilles étroites ou de passages encombrés (§ 4.2).

Le plan de A doit contenir, et un test le vérifie :
- au moins 2 sas (sorties, qui sont aussi les points d'arrivée), situés aux deux extrémités de la station ;
- au moins 7 modules (type `module`), dont un module d'hygiène, A9 (il n'a plus de type à part depuis le 2026-11-29) ;
- au moins un cycle, pour qu'il existe des chemins alternatifs ;
- au moins un goulot : une écoutille étroite sur un passage fréquenté ;
- au moins une arête non PMR, contournable par un chemin PMR plus long ;
- au moins 2 nœuds sans capteur, dont un sur un chemin d'évacuation ;
- un départ de feu possible près d'une sortie, pour la démonstration.

Toutes les arêtes sont bidirectionnelles, et il n'y a pas de capsule de sauvetage (décision du 2026-11-20).

Les deux stations simples, B et C, comptent au moins 12 nœuds et 2 sas chacune. Chacune des trois stations a au moins 2 passages non PMR, tous contournables : le réseau entier reste accessible en fauteuil (décision du 2026-11-20).

**Attention, cette accessibilité est obligatoire.** La simulation (story 5.2) suppose qu'un visiteur en fauteuil trouve toujours un chemin, de n'importe quel sas vers n'importe quel module, et retour. Le code ne le vérifie pas (aucun garde-fou, règle du projet) : si un plan rend un module inaccessible en fauteuil, son chemin est vide et la simulation s'arrête sur une erreur (`IndexError` dans `simulation.py` ou `demande.py`). Après toute modification d'un plan, en particulier du plan définitif de A (story 2.4), vérifier que chaque module reste accessible en fauteuil depuis chaque sas. Le réseau comporte 3 stations, reliées par des tunnels entre leurs sas ; les sas sont les nœuds sources.

## 7. Graphe des propriétés (partie 4)

**`proprietaires.json` est écrit par le groupe**, à la demande de l'enseignante.

**Problème : avec 3 stations, G_P n'a que 3 sommets.** Connexité, cliques et articulations y deviennent triviales, et la partie 4 ne démontrerait rien. Décision : le fichier décrit une **flotte plus large**, d'une douzaine de stations en orbite, dont les 3 simulées. La partie 4 est une analyse du réseau de propriété, indépendante de la simulation : elle n'a pas besoin des plans des autres stations.

**Contenu du fichier :**
- les propriétaires : agences spatiales (NASA, ESA, Roscosmos, JAXA, CSA…) et opérateurs privés ;
- les stations ;
- les parts de chaque propriétaire dans chaque station, en pourcentage, dont la somme vaut 100 par station.

« Majoritaire » veut alors dire strictement plus de 50 %.

**Le jeu de données est construit pour que chaque question ait une réponse intéressante**, et le rapport le dit :
- au moins deux composantes connexes, ou une seule composante justifiée ;
- au moins une station articulation, et un propriétaire articulation ;
- dans G⃗_P, au moins un cycle de contrôle (donc une composante fortement connexe de plus d'un sommet) et une chaîne de contrôle de longueur au moins 3.

**Nature de la partie 4 : un exercice de réflexion** (décision de l'utilisateur, 2026-11-26). La consigne y pose des questions de théorie des graphes, auxquelles on répond **par écrit dans le rapport** : démonstrations, raisonnements, justifications sur les données. Les livrables de la consigne (§ 5) réclament l'implémentation des algorithmes de chemin, de flux et de fumée, pas celle de cette partie. **On peut s'aider de code** pour calculer ou vérifier les réponses sur `proprietaires.json` : un petit script facultatif dans `epic8_proprietes/`, qui peut utiliser `networkx`, puisqu'il ne livre aucun algorithme. Ce script n'entre ni dans le moteur ni dans l'application. Avec une douzaine de stations, tout se vérifie aussi à la main sur un dessin.

**Une story par question de la consigne** (détail dans `AVANCEMENT.md`, epic 8) :

| Story | Question de la consigne (§ 4) | Ce qu'on rédige |
|---|---|---|
| 8.1 | aucune : prépare les « données fournies » des questions 1, 3 et 4 | le fichier et la notice qui explique sa construction |
| 8.2 | Q1 — G_P est-il connexe ? | G_P dessiné, la réponse justifiée, ses composantes connexes |
| 8.3 | Q2 — clique et borne | la preuve que les stations d'un même propriétaire forment une clique, d'où la borne `|E_P| ≤ Σ_p C(k_p, 2)`, appliquée au fichier |
| 8.4 | Q3 — points d'articulation | les stations articulation de G_P, puis les propriétaires articulation, et ce que la disparition de chacun scinde |
| 8.5 | Q4 — G⃗_P et graphe réduit | G⃗_P, ses composantes fortement connexes, son graphe réduit, son acyclicité, ses sources, ses puits et ses chaînes de contrôle |

Points de méthode :
- **Propriétaires articulation (Q3)** : ils se cherchent dans le graphe biparti propriétaires–stations. La disparition d'un propriétaire retire une clique d'arêtes et non un sommet de G_P : c'est pourquoi il faut ce second graphe.
- **G⃗_P (Q4)** : pas d'arc d'une station vers elle-même. Le graphe réduit est toujours acyclique : la réponse découle d'un théorème. L'analyse porte donc sur sa structure : sources, puits, chaînes de contrôle (plus long chemin dans l'ordre topologique).

## 8. Priorités en cas de retard

On sacrifie dans cet ordre :
1. la comparaison des modes global et local ;
2. le feu déclenché au clic ;
3. les agents, remplacés par des effectifs, ce qui reste le modèle minimal imposé.

Le socle commun de la consigne passe toujours en premier.

## 9. Rapport

Il est rédigé en Markdown dans `epic9_rapport/`, converti en PDF par pandoc. Figures et tableaux sont générés par des scripts qui appellent le moteur.

Il contient :
- la transposition du sujet et sa table de correspondance (§ 0) ;
- la justification de chaque choix ;
- les fonctions de coût et les complexités ;
- les preuves (clique, borne) ;
- les sources des valeurs physiques, et la liste des hypothèses ;
e- les réponses aux trois questions de l'incendie, appuyées sur des résultats chiffrés ;
- les réponses rédigées aux quatre questions de la partie 4 (§ 7), une par question.
