// Le plan : les couleurs, les dimensions des pièces et des couloirs, le rôle de
// Cytoscape (les zones de clic et de survol, les surlignages des outils), et la
// construction des éléments à partir du réseau reçu du serveur. Voir DESIGN.md.
//
// Les stations elles-mêmes (pièces, couloirs, coques) sont dessinées sur des calques
// par station.js, marques.js, agents.js et fumee.js : Cytoscape garde des formes
// invisibles, de la même taille, pour savoir quel élément est sous la souris.

// Mêmes couleurs que dans style.css.
const COULEURS = {
  fondProfond: "#0E0B2E",
  coque: "#2C2785",
  coqueOmbre: "#221D6B",
  bordLumineux: "#D8D3FF",
  panneau: "#9D93FF",
  panneauOmbre: "#6F64E0",
  lisere: "#0B0926",
  paroi: "#3A32A8",
  paroiOmbre: "#2A2380",
  sol: "#7A5A8E",
  lampe: "#FFE3A3",
  sas: "#FFC845",
  tunnel: "#57E1FF",
  feu: "#FF6B4A",
  alarme: "#FF3D5E",
  fumee: "#CFCBE8",
  texte: "#F4F2FF",
  texteDoux: "#B9B3F0",
  combinaison: "#E8E5FF",
  combinaisonOmbre: "#B9B3F0",
  visiere: "#2F2890",
  // Occupation, du vert au rouge : niveaux 1 et 2 verts (τ < 0,4), 3 et 4 orange
  // (0,4 ≤ τ < 0,8), 5 rouge (τ ≥ 0,8), comme les trois couleurs de la consigne.
  niveau1: "#1A9641",
  niveau2: "#A6D96A",
  niveau3: "#FDAE61",
  niveau4: "#F46D43",
  niveau5: "#D73027"
};

// Vrai si le système demande moins d'animations : on coupe alors tout mouvement, mais
// on garde toutes les marques (DESIGN.md, « Mouvement »).
const MOUVEMENT_REDUIT = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const POLICE = "Nunito, Segoe UI, system-ui, sans-serif";

// ---- Les dimensions ----------------------------------------------------------------------

// Échelle du dessin : 1 mètre vaut 20 unités du plan (les positions des fichiers).
const UNITES_PAR_METRE = 20;

// Les valeurs physiques (parametres.json), envoyées avec le réseau. Ces valeurs par
// défaut servent seulement si le serveur ne les envoie pas.
const physique = {debitParMetre: 1.37, surfaceParPersonne: 0.25};

// Une pièce est un rectangle un peu plus large que haut (rapport 0,68). Sa surface
// est celle qu'il faut à sa capacité : capacité × surface par personne.
const RAPPORT_DES_PIECES = 0.68;

// La largeur et la hauteur d'un module, en unités du plan.
function tailleDeLaPiece(capacite) {
  const surface = capacite * physique.surfaceParPersonne;
  const largeur = Math.sqrt(surface / RAPPORT_DES_PIECES) * UNITES_PAR_METRE;
  return {largeur: largeur, hauteur: largeur * RAPPORT_DES_PIECES};
}

// Un carrefour est un moyeu rond, un sas un anneau d'amarrage : tailles fixes, car on
// ne fait qu'y passer.
const RAYON_DU_CARREFOUR = 20;
const RAYON_DU_SAS = 24;

// La largeur d'un couloir : celle qui laisse passer sa capacité (personnes par seconde)
// au débit d'un passage plat, capacité / débit par mètre.
function largeurDuCouloir(capacite) {
  return capacite / physique.debitParMetre * UNITES_PAR_METRE;
}

// Un tunnel entre stations est un long tube de largeur fixe.
const LARGEUR_DU_TUNNEL = 30;

// La largeur et la hauteur d'un nœud, selon son type : ce sont aussi celles de sa zone
// de clic dans Cytoscape.
function tailleDuNoeud(type, capacite) {
  if (type === "module") {
    return tailleDeLaPiece(capacite);
  }
  if (type === "sas") {
    return {largeur: 2 * RAYON_DU_SAS, hauteur: 2 * RAYON_DU_SAS};
  }
  return {largeur: 2 * RAYON_DU_CARREFOUR, hauteur: 2 * RAYON_DU_CARREFOUR};
}

// Le décor intérieur d'un module, choisi d'après son identifiant : purement décoratif,
// sans lien avec les données (DESIGN.md, epic9_rapport/ecarts.md). La même pièce garde
// toujours le même décor.
const VARIANTES = ["serre", "laboratoire", "observatoire", "quartiers", "salon"];

function varianteDe(id) {
  let somme = 0;
  for (let i = 0; i < id.length; i++) {
    somme = somme + id.charCodeAt(i);
  }
  return VARIANTES[somme % VARIANTES.length];
}

// ---- Le style de Cytoscape --------------------------------------------------------------

// Les nœuds et les arêtes sont invisibles : ils ne servent qu'à la souris. Seuls les
// surlignages des outils (recherche, navigation.py, chemins.py) se voient.
const STYLE = [
  {
    selector: "node",
    style: {"shape": "ellipse", "background-opacity": 0, "border-width": 0}
  },
  {
    // La taille d'un nœud (les stations, elles, prennent celle de leurs nœuds).
    selector: "node[largeur]",
    style: {"width": "data(largeur)", "height": "data(hauteur)"}
  },
  {
    selector: ".station",
    style: {"shape": "round-rectangle", "padding": 30}
  },
  {
    selector: ".module",
    style: {"shape": "round-rectangle", "corner-radius": 8}
  },
  {
    // La zone de survol d'une arête a la largeur de son couloir.
    selector: "edge",
    style: {"width": "data(largeur)", "line-opacity": 0, "curve-style": "straight"}
  },
  {
    // Un tunnel passe sous les coques : là où une coque le cache, c'est elle qu'on survole.
    selector: ".tunnel",
    style: {"z-compound-depth": "bottom"}
  },
  {
    // Nœud trouvé par son identifiant, ou cliqué dans navigation.py : cerclé de jaune.
    selector: ".trouve, .nav-choisi",
    style: {"outline-width": 5, "outline-color": COULEURS.sas}
  },
  {
    // Choix du feu : le nœud survolé, où le feu prendra au clic.
    selector: ".cible-du-feu",
    style: {
      "outline-width": 4, "outline-color": COULEURS.feu,
      "background-color": COULEURS.feu, "background-opacity": 0.25
    }
  },
  {
    // navigation.py : nœud bloqué à la main, voilé d'orange.
    selector: ".bloque-nav",
    style: {"background-color": COULEURS.feu, "background-opacity": 0.6}
  },
  {
    // navigation.py : les trajets possibles depuis le nœud cliqué. La flèche part du
    // nœud : selon le sens où l'arête est écrite, au bout « target » ou « source ».
    selector: ".arc-choisi, .arc-choisi-inverse",
    style: {"width": 6, "line-opacity": 1, "line-color": COULEURS.texte, "z-index": 10}
  },
  {
    selector: ".arc-choisi",
    style: {"target-arrow-shape": "triangle", "target-arrow-color": COULEURS.texte}
  },
  {
    selector: ".arc-choisi-inverse",
    style: {"source-arrow-shape": "triangle", "source-arrow-color": COULEURS.texte}
  },
  {
    // chemins.py : le chemin trouvé, en blanc et épais.
    selector: "node.chemin",
    style: {"outline-width": 5, "outline-color": COULEURS.texte}
  },
  {
    selector: "edge.chemin",
    style: {"width": 9, "line-opacity": 1, "line-color": COULEURS.texte, "z-index": 10}
  }
];

// Vrai si un élément est écarté par la recherche ou par navigation.py : les calques le
// dessinent alors très pâle.
function estEstompe(element) {
  return element.hasClass("estompe") || element.hasClass("hors-nav");
}

// ---- Les éléments ---------------------------------------------------------------------

// Le fichier du réseau, où sont décrits les tunnels.
const FICHIER_RESEAU = "donnees/reseau.json";

// Écrit « oui » ou « non » pour un booléen.
function ouiNon(valeur) {
  if (valeur) {
    return "oui";
  }
  return "non";
}

// Retire le préfixe de la station : « A:SERRE » devient « SERRE », comme dans le fichier.
function idDansLeFichier(idPrefixe, idStation) {
  return idPrefixe.substring(idStation.length + 1);
}

// La station d'un nœud : le début de son identifiant, avant les deux-points.
function stationDuNoeud(idNoeud) {
  return idNoeud.split(":")[0];
}

// Texte de l'infobulle d'un nœud : de quel nœud il s'agit, où le modifier, ses valeurs.
function decrireNoeud(noeud, station) {
  // Seul l'identifiant est affiché : c'est lui qu'on cherche dans le fichier.
  const titre = "Nœud " + idDansLeFichier(noeud.id, station.id);
  return titre + "\n"
    + "Fichier : donnees/" + station.fichier + "\n"
    + "Type : " + noeud.type + "\n"
    + "Capacité : " + noeud.capacite_max + " personnes\n"
    + "Capteur de fumée : " + ouiNon(noeud.capteur_fumee);
}

// Texte de l'infobulle d'une arête. Les tunnels gardent les identifiants préfixés,
// car c'est ainsi qu'ils sont écrits dans reseau.json.
function decrireArete(titre, fichier, arete) {
  return titre + "\n"
    + "Fichier : " + fichier + "\n"
    + "Longueur : " + arete.longueur + " m\n"
    + "Capacité : " + arete.capacite_max + " personnes par seconde\n"
    + "Accessible en fauteuil : " + ouiNon(arete.pmr);
}

// Ligne de l'infobulle pendant une simulation : le taux d'occupation, écrit avec une
// virgule et deux chiffres après elle, et son niveau de 1 à 5 (palette.py).
function decrireTaux(taux, niveau) {
  return "τ = " + taux.toFixed(2).replace(".", ",") + " (niveau " + niveau + ")";
}

// Transforme une arête du réseau en arête Cytoscape. Les classes disent son genre
// (arete ou tunnel) et si elle est interdite aux fauteuils.
function creerArete(arete, genre, infos) {
  let classes = genre;
  if (!arete.pmr) {
    classes = classes + " non-pmr";
  }
  let largeur = LARGEUR_DU_TUNNEL;
  if (genre === "arete") {
    largeur = largeurDuCouloir(arete.capacite_max);
  }
  return {
    data: {
      id: arete.source + " vers " + arete.cible,
      source: arete.source,
      target: arete.cible,
      infos: infos,
      pmr: arete.pmr,
      capacite: arete.capacite_max,
      largeur: largeur
    },
    classes: classes
  };
}

// Construit la liste des éléments : stations, nœuds, arêtes, tunnels.
function creerElements(reseau) {
  // Les valeurs physiques, si le serveur les envoie (champ facultatif).
  if (reseau.parametres) {
    physique.debitParMetre = reseau.parametres.debit_par_metre;
    physique.surfaceParPersonne = reseau.parametres.surface_par_personne;
  }
  const elements = [];

  for (const station of reseau.stations) {
    elements.push({data: {id: station.id, nom: "STATION " + station.id}, classes: "station"});

    for (const noeud of station.noeuds) {
      // La position d'un nœud est donnée dans le plan de sa station :
      // on la décale de la position de la station dans le réseau.
      // idFichier, type et capteur servent à la recherche ; la classe (sas, carrefour
      // ou module) choisit sa forme.
      const taille = tailleDuNoeud(noeud.type, noeud.capacite_max);
      elements.push({
        data: {
          id: noeud.id,
          parent: station.id,
          infos: decrireNoeud(noeud, station),
          idFichier: idDansLeFichier(noeud.id, station.id),
          type: noeud.type,
          capteur: noeud.capteur_fumee,
          capacite: noeud.capacite_max,
          largeur: taille.largeur,
          hauteur: taille.hauteur
        },
        position: {x: station.x + noeud.x, y: station.y + noeud.y},
        classes: noeud.type
      });
    }

    for (const arete of station.aretes) {
      const titre = "Arête " + idDansLeFichier(arete.source, station.id)
        + " – " + idDansLeFichier(arete.cible, station.id);
      const infos = decrireArete(titre, "donnees/" + station.fichier, arete);
      elements.push(creerArete(arete, "arete", infos));
    }
  }

  for (const tunnel of reseau.connexions) {
    const titre = "Tunnel " + tunnel.source + " – " + tunnel.cible;
    elements.push(creerArete(tunnel, "tunnel", decrireArete(titre, FICHIER_RESEAU, tunnel)));
  }

  return elements;
}

// ---- L'infobulle ------------------------------------------------------------------------

// Affiche l'infobulle de l'élément survolé, à côté de la souris. Près du bord droit ou
// du bas du plan, elle passe de l'autre côté pour rester visible.
function afficherInfobulle(evenement) {
  const element = evenement.target;
  // Les stations n'ont pas d'infobulle : seuls les nœuds et les arêtes en ont.
  if (element.hasClass("station")) {
    return;
  }
  const bulle = document.getElementById("infobulle");
  let texte = element.data("infos");
  // Pendant une simulation, l'infobulle donne aussi le taux d'occupation. Il est écrit
  // au moment du survol, à partir du dernier état reçu (simulation.js).
  const supplement = decrireSimulation(element);
  if (supplement !== "") {
    texte = texte + "\n" + supplement;
  }
  bulle.textContent = texte;
  bulle.hidden = false;

  const plan = document.getElementById("plan");
  let x = evenement.renderedPosition.x + 18;
  let y = evenement.renderedPosition.y + 18;
  if (x + bulle.offsetWidth > plan.clientWidth - 8) {
    x = evenement.renderedPosition.x - bulle.offsetWidth - 18;
  }
  if (y + bulle.offsetHeight > plan.clientHeight - 8) {
    y = evenement.renderedPosition.y - bulle.offsetHeight - 18;
  }
  bulle.style.left = x + "px";
  bulle.style.top = y + "px";
}

function cacherInfobulle() {
  document.getElementById("infobulle").hidden = true;
}
