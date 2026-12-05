# Epic 4 — Les algorithmes de chemin, expliqués

Ce document explique le code de l'epic 4 : comment on passe des fichiers JSON à un graphe,
comment Dijkstra y trouve un chemin, et comment on calcule les distances d'évacuation.

| Fichier | Story | Rôle |
|---|---|---|
| `moteur/navigation.py` | 4.1 | transforme le réseau lu dans les JSON en un graphe que Dijkstra peut parcourir |
| `moteur/chemins.py` | 4.2, 4.4 | Dijkstra, les trois critères d'itinéraire, l'évacuation |

La story 4.3 (itinéraire « région → station ») a été écartée : voir la section 3.3.

---

## 1. `navigation.py` : du fichier au graphe (story 4.1)

### 1.1 Le problème

Les fichiers JSON décrivent des **arêtes** : une source, une cible, une longueur, un
sens, un statut et un indicateur PMR. Dijkstra a besoin d'autre chose : pour chaque
nœud, la liste des endroits où l'on peut aller et le coût de chaque trajet. C'est une
**liste d'adjacence** :

```python
{
    "A:A1": [("A:A2", 12.0), ("A:A3", 8.5)],
    "A:A2": [("A:A1", 12.0)],
    ...
}
```

### 1.2 `cout(arete, beta, taux)` — ligne 11

Elle calcule le coût d'un passage par une arête avec la formule de la consigne :

> **coût = longueur × (1 + β·τ)**

- **τ** est le taux d'occupation de l'arête, entre 0 et 1. On le lit dans le dictionnaire
  `taux`, où chaque arête est rangée sous la clé `"source|cible"`, par exemple
  `"A:A2|A:A5"`. Une arête absente du dictionnaire a un taux de 0.
- **β** règle l'importance donnée à la foule :
  - avec **β = 0**, le coût vaut `longueur × 1`, soit la longueur seule : c'est le
    critère « plus court chemin » ;
  - avec **β > 0**, une arête pleine coûte plus cher : c'est le critère « moins
    encombré ».

| Longueur | β | τ | Coût | Lecture |
|---|---|---|---|---|
| 10 m | 0 | 0,9 | 10 | la foule est ignorée |
| 10 m | 1 | 0 | 10 | arête vide : rien ne change |
| 10 m | 1 | 0,5 | 15 | à moitié pleine : comme si elle faisait 15 m |
| 10 m | 2 | 0,5 | 20 | deux fois plus « longue » |

### 1.3 `graphe_de_navigation(reseau, pmr, beta, taux)` — ligne 27

Elle construit la liste d'adjacence en trois temps.

**Étape 1 — les nœuds (lignes 41-44).** On parcourt les nœuds de toutes les stations.
Chaque nœud qui n'est pas `"bloqué"` reçoit une liste vide. Un nœud bloqué, par exemple
par le feu, n'entre pas du tout dans le graphe.

**Étape 2 — rassembler les arêtes (lignes 47-52).** On met dans une seule liste les
arêtes internes de chaque station et les tunnels (`reseau.connexions`). On obtient ainsi
**un seul graphe pour tout le réseau**, ce qui permet de calculer un trajet qui traverse
plusieurs stations.

**Étape 3 — transformer chaque arête en arcs (lignes 54-75).** Pour chaque arête, quatre
contrôles se suivent :

1. l'arête est bloquée → on l'ignore ;
2. le trajet est en fauteuil (`pmr` vrai) et l'arête n'est pas praticable en fauteuil →
   on l'ignore ;
3. l'arête touche un nœud bloqué → on l'ignore. On le reconnaît au fait que ce nœud
   n'est pas dans `voisins_par_noeud`, puisqu'on ne l'y a pas mis à l'étape 1 ;
4. sinon, on ajoute l'**arc aller** (source → cible). Si l'arête est `"bidirectionnel"`,
   on ajoute aussi l'**arc retour** (cible → source), avec le même coût. Une arête
   `"unique"` ne donne que l'arc aller.

**Complexité : O(V + E).** Chaque nœud et chaque arête n'est vu qu'une fois.

> **Le point à retenir.** On ne modifie jamais Dijkstra pour gérer la PMR, les blocages
> ou la foule. On change le graphe qu'on lui donne, et Dijkstra reste le même pour les
> trois critères.

---

## 2. `chemins.py` : Dijkstra (story 4.2)

### 2.1 `dijkstra(graphe, depart, arrivee)` — ligne 96

C'est le cœur de l'epic, codé à la main comme l'exige la consigne. Il renvoie
`(chemin, coût_total)`, ou `([], None)` s'il n'existe aucun chemin.

**Les trois structures de travail :**

| Variable | Contenu |
|---|---|
| `couts` | pour chaque nœud atteint, le coût du meilleur chemin connu depuis le départ |
| `precedents` | pour chaque nœud, le nœud d'où l'on vient sur ce meilleur chemin (sert à reconstruire le trajet) |
| `a_traiter` | les nœuds atteints mais pas encore traités |

**Le déroulement :**

1. **Garde de départ (ligne 109).** Si le départ n'est pas dans le graphe (nœud bloqué),
   il n'y a pas de chemin.
2. **Initialisation.** Le coût du départ vaut 0 et le départ entre dans `a_traiter`.
3. **Boucle principale.** Tant qu'il reste des nœuds à traiter :
   - **choisir le nœud le moins coûteux** de `a_traiter` (lignes 121-124). On parcourt
     toute la liste en gardant le minimum. C'est la version simple, sans file de
     priorité (`heapq`) ;
   - **le retirer** de `a_traiter`. Son coût est maintenant **définitif** : comme tous
     les coûts sont positifs, aucun autre chemin ne pourra arriver moins cher en passant
     par des nœuds qui coûtent déjà plus ;
   - **si c'est l'arrivée, s'arrêter** (ligne 128). Inutile d'explorer le reste du graphe ;
   - **examiner ses voisins** (lignes 131-141) : c'est le « relâchement ». Pour chaque
     voisin, `nouveau_cout = coût du nœud + coût du passage`, puis :
     - si le voisin n'a encore jamais été atteint, on note son coût et son précédent, et
       on l'ajoute à `a_traiter` ;
     - s'il a déjà été atteint mais que ce chemin est moins cher, on met à jour son coût
       et son précédent. Pas besoin de l'ajouter à nouveau : il est forcément encore dans
       `a_traiter`, puisqu'un nœud déjà traité a un coût définitif.
4. **Arrivée jamais atteinte (ligne 144).** On renvoie `([], None)`.
5. **Reconstruction du chemin (lignes 149-154).** On part de l'arrivée, on remonte de
   précédent en précédent jusqu'au départ, puis on retourne la liste (`reverse`),
   puisqu'on l'a construite à l'envers.

**Complexité : O(V² + E).** Chacun des V tours cherche le minimum dans une liste qui
peut contenir jusqu'à V nœuds, d'où V². Chaque arc est relâché une fois, d'où E. Avec
une file de priorité, on descendrait à O((V + E) log V). Pour nos quelques dizaines de
nœuds, la différence ne compte pas, et la version liste est plus facile à lire.

### 2.2 Un exemple à dérouler au tableau

```
        4         1
   A ─────── B ─────── D
    \                 /
   2 \               / 5
      \             /
       └─── C ─────┘
```

On cherche le chemin de A à D.

| Tour | Nœud traité | Mises à jour | `a_traiter` après le tour |
|---|---|---|---|
| 1 | A (0) | B = 4, C = 2 | B, C |
| 2 | C (2) | D = 2 + 5 = 7 | B, D |
| 3 | B (4) | D : 4 + 1 = 5 < 7, donc D = 5 et son précédent devient B | D |
| 4 | D (5) | c'est l'arrivée, on s'arrête | — |

Reconstruction : D ← B ← A, ce qui donne **[A, B, D], de coût 5**.

Le tour 3 montre un coût qui s'améliore : D avait été atteint par C (coût 7), puis on
trouve mieux en passant par B (coût 5).

---

## 3. Les trois critères d'itinéraire (story 4.2)

### 3.1 Trois fonctions, une seule recette — lignes 159-178

Les trois font la même chose : construire un graphe de navigation avec les bons
réglages, puis lancer Dijkstra.

| Fonction | `pmr` | `beta` | `taux` | Effet |
|---|---|---|---|---|
| `plus_court_chemin` | False | 0 | `{}` | le coût est la longueur |
| `chemin_le_moins_encombre` | False | β choisi | taux réels | les arêtes chargées coûtent plus cher |
| `chemin_pmr` | True | 0 | `{}` | longueur seule, sans les arêtes interdites aux fauteuils |

### 3.2 Ce que les trois critères garantissent

- Avec **β = 0**, « moins encombré » redonne exactement le plus court chemin.
- Le chemin **PMR** coûte toujours **au moins autant** que le plus court : on a retiré des
  arêtes, on ne peut donc pas trouver mieux.
- Si aucun chemin n'existe (destination isolée, bloquée, ou inaccessible en fauteuil),
  les trois renvoient `([], None)`.

### 3.3 Pourquoi la story 4.3 a été écartée

La question 2 de la consigne demande un itinéraire « d'une région vers une station ». Or
une région arrive par un sas, et on entre dans une station par ses sas : c'est donc un
trajet **de sas à sas**, que les trois fonctions calculent déjà. Seul le choix
automatique du sas d'entrée de la station a été abandonné : la destination d'un visiteur
est un lieu précis (sas ou module), pas une station abstraite. Écart justifié dans
`epic9_rapport/ecarts.md`.

---

## 4. L'évacuation (story 4.4)

### 4.1 `dijkstra_multi_sources(graphe, departs)` — ligne 181

C'est le même algorithme que `dijkstra`, avec deux différences :

- **plusieurs départs** démarrent ensemble avec un coût de 0. Chaque nœud est donc
  atteint en premier par le départ le plus proche de lui ;
- **pas d'arrivée** : on parcourt tout le graphe et on renvoie les dictionnaires `couts`
  et `precedents` en entier.

Image simple pour l'expliquer : c'est comme ajouter une « super-source » fictive, reliée
à chaque sortie par un arc de coût 0, et lancer un Dijkstra ordinaire depuis elle.

### 4.2 `chemins_d_evacuation(reseau, pmr)` — ligne 224

Pour chaque nœud, elle donne la distance jusqu'au **sas le plus proche** et le nœud à
prendre ensuite pour s'y rendre.

1. Elle construit le graphe (longueur seule, sans arête interdite si `pmr` est vrai).
2. Elle liste les **sorties** : les nœuds de type `"sas"` encore présents dans le graphe,
   donc non bloqués.
3. Elle lance **un seul** Dijkstra multi-sources depuis toutes les sorties.

**L'astuce.** On calcule le chemin *de la sortie vers le nœud*, alors qu'on cherche
celui *du nœud vers la sortie*. Les deux reviennent au même ici, parce que toutes nos
arêtes sont bidirectionnelles (`PLAN.md` § 2). Du coup :

- le coût sortie → nœud est égal au coût nœud → sortie ;
- le « précédent » d'un nœud, vu depuis la sortie, est exactement le **nœud suivant** à
  prendre pour fuir. C'est pour cela que le résultat est renommé `suivants`.

On évite ainsi deux solutions plus lourdes : lancer un Dijkstra par sortie puis garder le
minimum, ou construire le graphe inversé (décision du 2026-11-24).

**Limite, écrite dans la docstring.** Si une arête à sens unique apparaissait un jour, ce
calcul la prendrait à contresens.

**Les nœuds piégés.** Un nœud praticable absent de `couts` n'a aucun chemin vers une
sortie : une personne qui s'y trouve est piégée. C'est la route `/api/evacuation` du
serveur qui en fait la liste.

**Complexité : O(V² + E)**, celle d'un seul Dijkstra, au lieu d'un par sortie.

### 4.3 Exemple

```
   S1 ── 3 ── X ── 2 ── Y ── 6 ── S2
```

Les deux sas S1 et S2 partent avec un coût de 0.

| Nœud | Coût | Suivant | Pourquoi |
|---|---|---|---|
| X | 3 | S1 | 3 par S1 contre 8 par S2 |
| Y | 5 | X | 5 par X puis S1, contre 6 par S2 |

Une personne en Y va vers X, puis de X vers S1 : en suivant `suivants` de proche en
proche, chacun arrive à sa sortie la plus proche.

---

## 5. Qui utilise ce code

- **La visionneuse** (`epic3_visionneuse/serveur/application.py`) :
  - `/api/navigation` affiche le graphe de navigation ;
  - `/api/chemin` lance l'un des trois critères ;
  - `/api/evacuation` calcule les distances d'évacuation et les nœuds piégés.

  Ces routes peuvent bloquer des nœuds à la main (`reseau_avec_bloques`) pour simuler un
  feu.
- **La simulation** (`rerouter`, dans `epic5_simulation/moteur/demande.py`) : chaque visiteur recalcule
  son itinéraire « moins encombré » à chaque nœud, avec les taux d'occupation du moment.
- **L'incendie** (epic 6, à venir) s'appuiera sur `chemins_d_evacuation`.

---

## 6. Ce que vérifient les tests (`epic4_algorithmes/tests/`)

| Story | Critère |
|---|---|
| 4.1 | une arête `unique` donne un arc, une `bidirectionnel` en donne deux ; aucun arc non PMR dans la vue PMR ; aucun élément bloqué |
| 4.2 | distances identiques à celles de `networkx` (l'oracle) sur 50 graphes aléatoires et sur le réseau ; β = 0 redonne le plus court chemin ; une destination inaccessible renvoie « aucun chemin » |
| 4.4 | pour chaque nœud, la distance multi-sources égale le minimum des distances calculées sortie par sortie |

`networkx` n'existe que dans les tests : le code de l'application n'en dépend pas.

---

## En deux minutes

1. On transforme les arêtes en arcs, en retirant d'avance tout ce qui est interdit
   (bloqué, non PMR). Dijkstra n'a ainsi jamais à s'en occuper.
2. Le critère se règle par le coût : β = 0 donne le plus court chemin, β > 0 le moins
   encombré, et retirer les arêtes non PMR donne le chemin PMR.
3. Pour l'évacuation, un seul Dijkstra part de toutes les sorties en même temps. Comme
   toutes nos arêtes sont bidirectionnelles, il donne directement à chaque nœud sa
   distance et sa direction de fuite.
