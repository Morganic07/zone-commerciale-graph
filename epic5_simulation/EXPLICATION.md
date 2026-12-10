# Epic 5 — La simulation, expliquée

Ce document explique le code de l'epic 5 : des visiteurs arrivent dans le réseau, se
déplacent seconde par seconde, visitent des modules, puis repartent. Il suit l'ordre
dans lequel il vaut mieux le présenter : d'abord comment les gens se déplacent
(`simulation.py`), puis qui arrive, où il va et quand il repart (`demande.py`), et enfin
l'affichage.

| Fichier | Story | Rôle |
|---|---|---|
| `moteur/simulation.py` | 5.1, 5.4 | les agents, le pas de temps, les règles de capacité, le niveau d'occupation (1 à 5) |
| `moteur/demande.py` | 5.2, 5.3 | arrivées, choix des modules, chemin de chaque visiteur (Dijkstra de l'epic 4), visites, départ |
| `donnees/simulation.json` | 5.2 | durée des visites (60 à 600 s) et β = 1 |
| `epic3_visionneuse/serveur/application.py` | 5.4, 5.5 | les routes `/api/simulation/...` |
| `epic3_visionneuse/web/visionneuse.js` (depuis l'epic 7 : `simulation.js`) | 5.5 | lecture, pause, pas à pas, vitesse, couleurs |

---

## 1. L'idée générale

On ne simule pas des « flux » de foule, mais des **personnes une par une** (des
*agents*). Chaque agent sait où il est, où il va, et s'il est en fauteuil. On avance le
temps par **pas d'une seconde** (Δt = 1 s, constante `DUREE_DU_PAS`). À chaque pas, chaque
agent bouge un peu, en respectant deux règles imposées par la consigne :

- **un nœud ne contient jamais plus de personnes que sa capacité** : `o_v ≤ c_v` ;
- **une arête ne laisse pas entrer plus de `c_e · Δt` personnes par pas** : `φ_e ≤ c_e · Δt`.
  La capacité d'une arête est un **débit** (personnes par seconde), pas un nombre de
  places. Une arête de capacité 2 laisse entrer 2 personnes par seconde, mais peut en
  contenir bien plus en même temps.

Pourquoi des agents plutôt que des effectifs (« 12 personnes dans A3 ») ? Parce que la
consigne demande de suivre les déplacements et des itinéraires par profil (valide / PMR) :
avec des effectifs, il faudrait savoir où va chaque groupe. Un agent, lui, porte sa
destination (PLAN.md § 4.2).

---

## 2. `simulation.py` : le moteur de déplacement (story 5.1)

### 2.1 L'agent

```python
@dataclass
class Agent:
    pmr: bool              # vrai pour une personne en fauteuil roulant
    chemin: list           # nœuds qu'il lui reste à atteindre ; le premier = le suivant
    lieux: list            # ses prochains modules, puis son sas d'arrivée
    temps_de_visite: int = 0
    noeud: str = ""        # nœud où il est, ou qu'il vient de quitter
    etat: str = "attente"  # « noeud », « arete » ou « attente »
    position: float = 0    # mètres parcourus sur l'arête
```

Un agent est **toujours dans un de ces trois états** :

| État | Signification | Compte dans |
|---|---|---|
| `"noeud"` | il est dans le nœud `noeud` | l'occupation de ce nœud |
| `"arete"` | il marche de `noeud` vers `chemin[0]`, à `position` mètres | rien (l'arête n'a pas de stock limité) |
| `"attente"` | il est au bout de l'arête, le nœud `chemin[0]` est plein | rien : il fait la queue |

Deux champs demandent une explication :

- **`chemin`** ne contient que ce qu'il reste à faire. Le premier élément est toujours
  le nœud suivant. Quand on y entre, on le retire (`chemin.pop(0)`). Liste vide = arrivé.
  Dans un nœud, il peut ne contenir que la **destination** : `rerouter` (section 3.3)
  trace la route complète juste avant le départ.
- **`noeud`** vaut `""` tant que l'agent n'est entré nulle part : un nouveau visiteur
  commence en `"attente"` **devant son sas**, avec ce sas en tête de `chemin`. Il entre
  donc dans le réseau par la même règle que tout le monde (s'il y a de la place).

### 2.2 La simulation

```python
@dataclass
class Simulation:
    vitesse_valide: float  # 1,34 m/s (parametres.json)
    vitesse_pmr: float     # 0,67 m/s
    noeuds: dict           # identifiant → nœud
    aretes: dict           # (départ, arrivée) → arête
    agents: list
    taux: dict             # « source|cible » → τ_e du dernier pas
    crees: int = 0         # visiteurs arrivés depuis le début
    repartis: int = 0      # visiteurs repartis
```

`creer_simulation` (ligne 60) remplit ces dictionnaires à partir du réseau. Le point à
remarquer : **chaque arête est rangée deux fois**, sous `(source, cible)` et sous
`(cible, source)`. Ainsi, quel que soit le sens dans lequel l'agent la prend, on la
retrouve directement avec `aretes[(agent.noeud, agent.chemin[0])]`. C'est possible parce
que toutes nos arêtes sont bidirectionnelles.

Les vitesses viennent de `epic2_donnees/donnees/parametres.json` (aucune constante
physique en dur dans le code).

### 2.3 Un pas = trois étapes de déplacement

#### Étape 1 — `avancer` (ligne 89)

Chaque agent en `"arete"` avance de `vitesse × Δt` (1,34 m ou 0,67 m selon son profil).
S'il a atteint ou dépassé la longueur de l'arête, il passe en `"attente"` : il est au
bout, il demandera à entrer à l'étape suivante.

#### Étape 2 — `entrer` (ligne 105)

Chaque agent en `"attente"` entre dans le nœud suivant **s'il reste une place**
(`occupation < capacite_max`). S'il entre : l'occupation du nœud augmente de 1, le nœud
est retiré du chemin et devient `agent.noeud`, l'agent passe en `"noeud"`. Sinon, il
reste en attente et réessaiera au pas suivant.

**Le tirage au sort.** Avant la boucle, `random.shuffle(simulation.agents)` mélange les
agents. Quand il reste 1 place et que 3 agents attendent, c'est le premier de la liste
qui passe : le mélange rend donc ce choix aléatoire, comme le demande PLAN.md § 4.2. Pas
de graine (décision du groupe) : deux simulations ne donnent pas le même résultat.

#### Étape 3 — `partir` (ligne 121)

Chaque agent en `"noeud"` qui a encore un chemin prend l'arête suivante, **si elle n'a
pas déjà reçu `c_e · Δt` entrées pendant ce pas**. Le dictionnaire `entrees` compte les
entrées de ce pas, arête par arête (c'est `φ_e`). S'il part : l'occupation du nœud
quitté baisse de 1, l'agent passe en `"arete"` à la position 0.

Les deux sens d'une arête partagent le même compteur : la clé est toujours
`source|cible` dans l'ordre du fichier, même si l'agent marche de la cible vers la source.

Au passage, `partir` calcule le **taux d'occupation de chaque arête** :
`τ_e = φ_e / (c_e · Δt)`, rangé dans `simulation.taux`. C'est ce taux que `rerouter`
utilisera au pas suivant pour choisir les chemins. Une arête où personne n'est entré n'est pas dans `taux` :
son taux vaut 0.

Un agent dont le chemin est vide ne part pas : il est arrivé (en visite, ou à son sas).

### 2.4 Pourquoi cet ordre (avancer → entrer → partir)

- On **entre avant de partir** : une place libérée par un départ ne sert qu'au pas
  suivant. Ça évite qu'un nœud plein « avale » quelqu'un dans le même pas où un autre
  sort, et l'invariant `o_v ≤ c_v` reste vrai à tout instant, pas seulement en fin de pas.
- Un agent qui vient d'entrer dans un nœud de passage (carrefour) peut en repartir dans
  le **même pas** : il ne perd pas une seconde à chaque carrefour.

---

### 2.5 `niveau` : du taux à la couleur (story 5.4, ligne 151)

```python
def niveau(taux):
    if taux < 0.2: return 1
    if taux < 0.4: return 2
    if taux < 0.6: return 3
    if taux < 0.8: return 4
    return 5
```

- Une borne appartient au niveau **du dessus** : 0,2 donne 2, 0,8 donne 5.
- Un taux de 1 ou plus (lieu plein) donne 5.
- Les seuils de la consigne (0,4 et 0,8) tombent sur des bornes : niveaux 1-2 = vert,
  3-4 = orange, 5 = rouge. On retrouve les trois couleurs demandées, avec plus de nuances.

Les deux taux :
- **nœud** : `τ_v = o_v / c_v` (présents / capacité), calculé par le serveur ;
- **arête** : `τ_e = φ_e / (c_e · Δt)` (entrées du pas / débit maximal), calculé par
  `partir`.

La limite du taux d'arête et sa correction à l'affichage sont expliquées en section 4.

---

## 3. `demande.py` : la vie d'un visiteur (stories 5.2 et 5.3)

Le parcours d'un visiteur, du début à la fin :

```
arrive devant un sas  →  entre  →  marche vers le module 1  →  visite (60 à 600 s)
   →  marche vers le module 2  →  visite  →  …  →  retourne à son sas  →  repart
```

### 3.1 Les arrivées (début de `pas_avec_visiteurs`)

À chaque pas, un visiteur arrive **avec la probabilité** `arrivées_par_minute × Δt / 60`.
Avec 30 arrivées par minute : probabilité 0,5 à chaque seconde, donc 30 en moyenne par
minute. Il n'en arrive jamais plus d'un par pas, d'où un maximum de 60 par minute.

### 3.2 `nouveau_visiteur` (ligne 23)

1. **Sas d'arrivée** : tiré au sort parmi tous les sas du réseau.
2. **Station** : tirée au sort (`random.choice(reseau.stations)`).
3. **Modules** : de 1 à 3, tous différents (`random.sample`), parmi les nœuds de type
   `module` de cette station.
4. **Retour** : son sas d'arrivée est ajouté **à la fin** de sa liste de lieux. L'astuce
   est là : le retour se traite exactement comme une visite de plus.
5. **Fauteuil** : `random.random() < part_pmr`. Avec `part_pmr = 0,1`, environ un
   visiteur sur dix est en fauteuil.
6. **Premier chemin** : `[son sas, son premier module]`, sans la route entre les deux.
   L'agent est en `"attente"` : il entre dans le sas à l'étape `entrer`, puis `rerouter`
   trace la route vers le module.
7. **Durée de visite** tirée entre 60 et 600 secondes.
8. `simulation.crees` augmente de 1.

### 3.3 `rerouter` : par où passe un visiteur (story 5.3, ligne 59)

Pour chaque agent **dans un nœud et prêt à partir** (chemin non vide) :

1. sa destination est le dernier nœud de son chemin (`agent.chemin[-1]`) ;
2. on construit le graphe de navigation (`graphe_de_navigation`, epic 4) avec :
   - le critère **« moins encombré »** : coût d'une arête = `longueur × (1 + β·τ)`, où τ
     est pris dans `simulation.taux` (le dernier pas) et β = 1 (`simulation.json`) ;
   - le filtre **PMR** si le visiteur est en fauteuil : aucune arête non praticable ;
   - sans nœud ni arête bloqués (utile pour l'incendie, epic 6) ;
3. on lance `dijkstra` (epic 4) depuis le nœud où il est ;
4. on retire le premier nœud du résultat, puisque c'est celui où il se trouve déjà.

**Une seule règle, et elle suffit** (décision du groupe, 2026-11-29) : le visiteur
recalcule à **chaque nœud**, juste avant d'en partir. Donc :
- si un couloir s'encombre, le visiteur suivant l'évite ;
- si une arête se bloque, Dijkstra ne la voit plus et le visiteur la contourne ;
- pas besoin de détecter « le graphe a changé » : on recalcule toujours.

**Conséquence : le chemin n'est calculé nulle part ailleurs.** Puisque `rerouter` refait
la route avant chaque départ, il suffit, à l'arrivée et en fin de visite, d'écrire la
destination dans le chemin. Calculer la route à ces moments-là serait du travail jeté :
elle serait recalculée avant même que le visiteur ne bouge.

Le prix : un Dijkstra par visiteur prêt à partir et par pas, soit `O(P·(V² + E))`. Avec
nos quelques dizaines de nœuds, c'est négligeable.

Un visiteur déjà **sur** une arête ne se réoriente pas : il est engagé. Ce cas
(demi-tour si l'arête se bloque) relève de l'incendie, epic 6.

### 3.4 `faire_visiter` (ligne 78)

Elle ne s'occupe que des visiteurs **arrivés au bout de leur chemin** (dans un nœud,
chemin vide). Les autres continuent d'avancer. Pour chacun, trois cas :

| Situation | Ce qui se passe |
|---|---|
| plus aucun lieu à voir | il est à son sas : on libère sa place, `repartis` + 1, et il **sort de la liste** des agents |
| encore du temps de visite | on retire 1 seconde à `temps_de_visite` ; il reste dans le module |
| visite terminée | on prend le lieu suivant, qui devient tout son chemin (`rerouter` tracera la route), et on tire une nouvelle durée de visite |

La liste `restent` reconstruit la liste des agents sans ceux qui sont repartis.

Remarque : la durée tirée pour aller au sas ne sert à rien (il repart dès qu'il y
arrive), mais l'écrire à part compliquerait le code pour rien.

### 3.5 `pas_avec_visiteurs` (ligne 113) : le pas complet

C'est **la** fonction appelée à chaque seconde par le serveur :

```python
# 0. un visiteur arrive peut-être (nouveau_visiteur, section 3.1)
avancer(...)         # 1. on marche sur les arêtes
entrer(...)          # 2. on entre dans les nœuds (s'il y a de la place)
rerouter(...)        #    on recalcule son chemin avant de repartir
partir(...)          # 3. on prend l'arête suivante (dans la limite du débit)
faire_visiter(...)   # 4. visites, changements de lieu, départs
```

`rerouter` est placé **entre** `entrer` et `partir` : un visiteur qui vient d'entrer dans
un nœud choisit son chemin juste avant d'en ressortir, avec les taux les plus récents.

**Conservation** (vérifiée par les tests) : à chaque pas,
`créés = présents dans la liste des agents + repartis`. Personne n'apparaît ni ne
disparaît en route.

---

## 4. La limite du taux d'arête, et notre correction (story 5.4)

`τ_e` mesure un **débit d'entrée**. Si le nœud au bout d'un couloir est plein, plus personne n'entre dans le couloir : `τ_e`
tombe à 0 et le couloir paraîtrait vert alors que des gens y font la queue. C'est
pourquoi le serveur :
- expose à part le nombre de personnes **en attente** au bout de chaque arête ;
- passe l'arête au **niveau 5 dès qu'une personne y attend** (écart à la consigne, à
  justifier dans le rapport ; le `τ_e` réel reste affiché dans l'infobulle).

---

## 5. L'affichage (story 5.5)

### Côté serveur (`epic3_visionneuse/serveur/application.py`)

| Route | Rôle |
|---|---|
| `POST /api/simulation/creer` | crée une simulation vide ; reçoit `arrivees_par_minute` et `part_pmr` ; lit la durée des visites et β dans `simulation.json` |
| `POST /api/simulation/pas` | joue un pas (`pas_avec_visiteurs`) et renvoie le nouvel état |
| `POST /api/simulation/affluence` | change le nombre d'arrivées par minute en cours de route (curseur) |

L'état renvoyé (`etat_de_la_simulation`) contient, pour la page :
- le numéro du pas ;
- pour chaque **nœud** : présents, taux, niveau ;
- pour chaque **arête** : en marche, en attente, taux, niveau ;
- des **compteurs** : agents dans chaque état, en visite, créés, repartis ;
- pour chaque **agent** : état, PMR, nœud, nœud suivant, avancement sur l'arête (entre 0
  et 1), de quoi le dessiner au bon endroit.

### Côté page (`epic3_visionneuse/web/visionneuse.js`)

Depuis l'epic 7, cette logique est dans `epic3_visionneuse/web/simulation.js`, avec les mêmes
fonctions (`basculerLecture`, `jouerUnPas`, `creerSimulation`…) ; seul le dessin a changé.

- **Lecture / Pause** (`basculerLecture`) : un minuteur `setInterval` appelle
  `jouerUnPas` plusieurs fois par seconde, selon la vitesse choisie.
- **1 pas** : un seul appel à `jouerUnPas`.
- **Vitesse** (`changerVitesse`) : relance le minuteur au nouveau rythme.
- **Recommencer** (`recommencer`) : arrête la lecture et recrée une simulation vide, avec
  l'affluence et la part de fauteuils du moment.
- **Curseur d'affluence** : appelle `/api/simulation/affluence`.

Deux protections dans `jouerUnPas` :
- **un seul pas à la fois** (`lecture.pasEnRoute`) : si le serveur n'a pas encore
  répondu, on n'en envoie pas un autre. Sinon deux réponses pourraient se croiser, et la
  plus ancienne s'afficherait en dernier ;
- **réponse périmée** (`lecture.numero`) : si on a recommencé pendant qu'un pas était en
  route, sa réponse est ignorée.

Couleurs, du niveau 1 au niveau 5 : `#1A9641`, `#A6D96A`, `#FDAE61`, `#F46D43`,
`#D73027`. L'information ne passe pas que par la couleur (règle de la consigne) :
chaque nœud affiche « présents / capacité », un nœud plein est cerclé de noir,
l'infobulle donne le taux et le niveau.

---

## 6. Un pas à la main, pour comprendre

Réseau minuscule : `S` (sas, capacité 5) — 2,68 m — `C` (carrefour, capacité 1) — `M`
(module). Capacité des arêtes : 1 personne par seconde. Deux visiteurs valides,
Alice et Bob, attendent devant `S` avec le chemin `[S, C, M]`.

| Pas | Étape | Alice | Bob |
|---|---|---|---|
| 1 | entrer | entre dans S | entre dans S (capacité 5) |
| 1 | partir | prend S→C (1ʳᵉ entrée, φ = 1 = c_e·Δt) | **reste dans S** : l'arête a atteint son débit |
| 2 | avancer | position 1,34 m | — |
| 2 | partir | — | prend S→C |
| 3 | avancer | 2,68 m ≥ 2,68 → **attente** devant C | 1,34 m |
| 3 | entrer | entre dans C (C : 1/1, plein) | — |
| 3 | partir | prend C→M | — |
| 4 | avancer | … | 2,68 m → attente devant C |
| 4 | entrer | … | C a été libéré par Alice au pas 3 → **entre** |

On voit les deux règles à l'œuvre : Bob est retenu au pas 1 par le **débit de l'arête**,
et il aurait été retenu devant `C` si Alice y était encore (**capacité du nœud**).

---

## 7. Ce que vérifient les tests (`epic5_simulation/tests/`)

| Story | Critère |
|---|---|
| 5.1 | sur 1000 pas, `o_v ≤ c_v` et `φ_e ≤ c_e·Δt` sont vrais à chaque pas |
| 5.2 | conservation (créés = présents + repartis) à chaque pas ; part de PMR observée conforme au réglage, à une tolérance près |
| 5.3 | aucun agent PMR sur une arête non PMR ; un agent se réoriente quand son arête suivante devient indisponible |
| 5.4 | niveaux exacts aux bornes (0,2 → 2, etc.) ; la file d'attente au bout d'une arête est exposée à part |
| 5.5 | vérifié en lançant l'application : les couleurs changent, pause, pas à pas et « Recommencer » fonctionnent, le curseur change les arrivées |

Comme il n'y a pas de graine, les tests ne vérifient jamais un état précis, seulement
des règles toujours vraies.

---

## 8. Limites connues, à garder en tête pour l'epic 6

- **Nœud bloqué sous les pieds d'un visiteur** : si le nœud où il se trouve, ou sa
  destination, devient bloqué, Dijkstra ne trouve aucun chemin et renvoie une liste
  vide ; `chemin.pop(0)` plante alors dans `rerouter` (`IndexError`). Le projet n'a volontairement pas de
  garde-fou : c'est à l'incendie de décider du sort de ces visiteurs (piégés, nouvelle
  destination) avant de bloquer un nœud (PLAN.md § 4.2).
- **Arêtes bidirectionnelles supposées** : `creer_simulation` range chaque arête dans les
  deux sens. Une arête à sens unique y serait traitée comme une arête à double sens.
- **`τ_e` ne voit pas les files d'attente** : corrigé à l'affichage (niveau 5), mais le
  choix du chemin (`rerouter`), lui, utilise le vrai `τ_e`. Un couloir bouché en aval n'est donc pas pénalisé
  dans le choix du chemin.

---

## En deux minutes

1. Chaque visiteur est un **agent** dans un de trois états : dans un nœud, sur une arête,
   ou en attente au bout d'une arête.
2. Chaque seconde : **avancer**, **entrer** (s'il y a de la place, tirage au sort sinon),
   **recalculer son chemin**, **partir** (dans la limite du débit de l'arête). Les deux
   règles de capacité de la consigne sont ainsi toujours respectées.
3. Le chemin est le **moins encombré** (Dijkstra de l'epic 4 avec `longueur × (1 + β·τ)`),
   recalculé à chaque nœud, sans arête interdite pour les fauteuils.
4. Un visiteur arrive par un sas, visite 1 à 3 modules d'une station, puis retourne à son
   sas — le retour est simplement son dernier lieu.
5. Le taux d'occupation de chaque nœud et arête est rangé en **5 niveaux** de couleur,
   et une arête avec une file d'attente passe au rouge.
