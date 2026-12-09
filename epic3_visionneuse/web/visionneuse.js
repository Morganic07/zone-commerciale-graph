// Visionneuse : demande le réseau au serveur et le dessine avec Cytoscape.
// Chaque station est une boîte (un « nœud composé ») qui contient ses nœuds.

// Mêmes couleurs que dans style.css.
const COULEURS = {
  fond: "#1C2743",
  station: "#364772",
  encre: "#E8EAF6",
  encreDouce: "#A9AEC9",
  trait: "#6C74A8",
  point: "#B4B9DB",
  arete: "#22D3EE",
  tunnel: "#8FE3F5",
  source: "#FACC15",
  bordSource: "#A16207",
  nonPmr: "#FF7B3D",
  // Occupation, du vert au rouge : niveaux 1 et 2 verts (τ < 0,4), 3 et 4 orange
  // (0,4 ≤ τ < 0,8), 5 rouge (τ ≥ 0,8), comme les trois couleurs de la consigne.
  // Le vert et le rouge sont éclaircis pour rester lisibles sur le bleu des stations.
  niveau1: "#13e55c",
  niveau2: "#c3eb55",
  niveau3: "#ffe83c",
  niveau4: "#fa7929",
  niveau5: "#f21e1e"
};

// Apparence du graphe : tous les nœuds sont des points gris, sans nom.
const STYLE = [
  {
    selector: "node",
    style: {"shape": "ellipse", "width": 14, "height": 14, "background-color": COULEURS.point}
  },
  {
    // Panneau simulation.py : un fin contour, pour que les couleurs pâles (niveaux 2
    // et 3) restent visibles sur le fond sombre. Placé avant les sas, qui gardent leur
    // bord.
    selector: "node.simule",
    style: {"border-width": 1, "border-color": COULEURS.encreDouce}
  },
  {
    selector: ".station",
    style: {
      "label": "data(label)",
      "background-color": COULEURS.station,
      "border-width": 1,
      "border-color": COULEURS.trait,
      "padding": 30,
      "text-valign": "top",
      "text-margin-y": -6,
      "color": COULEURS.encre,
      "font-size": 16,
      "font-weight": 600,
      "font-family": "system-ui, sans-serif"
    }
  },
  {
    // Les sas sont les nœuds sources : les visiteurs arrivent et repartent par eux.
    selector: ".source",
    style: {
      "width": 18,
      "height": 18,
      "background-color": COULEURS.source,
      "border-width": 2,
      "border-color": COULEURS.bordSource
    }
  },
  {
    selector: "edge",
    style: {"width": 2, "line-color": COULEURS.arete, "curve-style": "straight"}
  },
  {
    selector: ".tunnel",
    style: {"width": 5, "line-color": COULEURS.tunnel}
  },
  {
    selector: ".non-pmr",
    style: {"line-style": "dashed", "line-color": COULEURS.nonPmr}
  },
  {
    // Panneau simulation.py : la couleur d'occupation (niveau 1 à 5, palette.py).
    // Placée après les sas et les arêtes non PMR pour les recouvrir : un sas reste
    // reconnaissable à sa taille et à son bord, une arête non PMR à ses tirets.
    selector: "node.niveau-1",
    style: {"background-color": COULEURS.niveau1}
  },
  {
    selector: "node.niveau-2",
    style: {"background-color": COULEURS.niveau2}
  },
  {
    selector: "node.niveau-3",
    style: {"background-color": COULEURS.niveau3}
  },
  {
    selector: "node.niveau-4",
    style: {"background-color": COULEURS.niveau4}
  },
  {
    selector: "node.niveau-5",
    style: {"background-color": COULEURS.niveau5}
  },
  {
    selector: "edge.niveau-1",
    style: {"line-color": COULEURS.niveau1}
  },
  {
    selector: "edge.niveau-2",
    style: {"line-color": COULEURS.niveau2}
  },
  {
    selector: "edge.niveau-3",
    style: {"line-color": COULEURS.niveau3}
  },
  {
    selector: "edge.niveau-4",
    style: {"line-color": COULEURS.niveau4}
  },
  {
    selector: "edge.niveau-5",
    style: {"line-color": COULEURS.niveau5}
  },
  {
    // Élément écarté par la recherche : on le laisse visible, mais très pâle.
    selector: ".estompe",
    style: {"opacity": 0.12}
  },
  {
    // Nœud trouvé par son identifiant : cerclé de noir.
    selector: ".trouve",
    style: {"border-width": 3, "border-color": COULEURS.encre, "width": 22, "height": 22}
  },
  {
    // Panneau navigation.py : ce que graphe_de_navigation a retiré.
    selector: ".hors-nav",
    style: {"opacity": 0.12}
  },
  {
    // Panneau navigation.py : nœud bloqué à la main.
    selector: ".bloque-nav",
    style: {"background-color": COULEURS.nonPmr, "opacity": 1, "width": 18, "height": 18}
  },
  {
    // Panneau navigation.py : nœud cliqué, et les trajets possibles depuis lui.
    selector: ".nav-choisi",
    style: {"border-width": 3, "border-color": COULEURS.encre, "width": 22, "height": 22}
  },
  {
    // La flèche part du nœud cliqué. Selon le sens où l'arête est écrite dans le
    // fichier, elle se dessine au bout « target » ou au bout « source ».
    selector: ".arc-choisi, .arc-choisi-inverse",
    style: {"width": 4, "line-color": COULEURS.encre, "line-style": "solid", "z-index": 10}
  },
  {
    selector: ".arc-choisi",
    style: {"target-arrow-shape": "triangle", "target-arrow-color": COULEURS.encre}
  },
  {
    // Panneau chemins.py : les nœuds et les arêtes du chemin trouvé, en noir et épais.
    selector: "node.chemin",
    style: {"background-color": COULEURS.encre, "width": 18, "height": 18}
  },
  {
    selector: "edge.chemin",
    style: {"width": 6, "line-color": COULEURS.encre, "line-style": "solid", "z-index": 10}
  },
  {
    selector: ".arc-choisi-inverse",
    style: {"source-arrow-shape": "triangle", "source-arrow-color": COULEURS.encre}
  },
  {
    // Panneau simulation.py : le nombre de personnes, écrit à côté du nœud ou de l'arête.
    selector: ".simule",
    style: {
      "label": "data(simulation)",
      "font-size": 11,
      "color": COULEURS.encre,
      "font-family": "system-ui, sans-serif",
      "text-background-color": COULEURS.fond,
      "text-background-opacity": 0.8
    }
  },
  {
    // Panneau simulation.py : un nœud plein est cerclé de blanc.
    selector: ".plein",
    style: {"border-width": 3, "border-color": COULEURS.encre}
  },
  {
    // Panneau incendie.py : la fumée réelle, un halo gris d'autant plus large et opaque
    // qu'elle est épaisse (afficherSimulation). Elle ne passe pas par la couleur du
    // nœud, qui dit l'occupation (PLAN.md § 4.3).
    selector: "node.fumee",
    style: {
      "underlay-color": COULEURS.encreDouce,
      "underlay-opacity": "data(opaciteFumee)",
      "underlay-padding": "data(haloFumee)",
      "underlay-shape": "ellipse"
    }
  },
  {
    // Statut connu « enfumé » : une bordure en tirets. Après « plein », qu'elle remplace.
    selector: "node.enfume",
    style: {"border-width": 3, "border-style": "dashed", "border-color": COULEURS.encre}
  },
  {
    // Statut connu « bloqué » : une bordure double.
    selector: "node.bloque",
    style: {"border-width": 6, "border-style": "double", "border-color": COULEURS.encre}
  },
  {
    // Arête bloquée : une barrière ⊥ en son milieu. Pas de tirets : ils marquent déjà
    // les arêtes interdites aux fauteuils.
    selector: "edge.bloque",
    style: {
      "mid-target-arrow-shape": "tee",
      "mid-target-arrow-color": COULEURS.encre,
      "arrow-scale": 1.5
    }
  }
];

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

// Transforme une arête du réseau en arête Cytoscape. Les classes choisissent son style.
function creerArete(arete, genre, infos) {
  let classes = genre;
  if (!arete.pmr) {
    classes = classes + " non-pmr";
  }
  return {
    data: {
      id: arete.source + " vers " + arete.cible,
      source: arete.source,
      target: arete.cible,
      infos: infos,
      // Rempli par la simulation : taux d'occupation, en marche, en attente.
      infosSimulation: "",
      pmr: arete.pmr
    },
    classes: classes
  };
}

// Construit la liste des éléments à dessiner : stations, nœuds, arêtes, tunnels.
function creerElements(reseau) {
  const elements = [];

  for (const station of reseau.stations) {
    elements.push({data: {id: station.id, label: "Station " + station.id}, classes: "station"});

    for (const noeud of station.noeuds) {
      // Les sas sont les nœuds sources : ils sont dessinés en jaune.
      let classe = "";
      if (noeud.type === "sas") {
        classe = "source";
      }
      // La position d'un nœud est donnée dans le plan de sa station :
      // on la décale de la position de la station dans le réseau.
      // idFichier, type et capteur servent à la recherche.
      elements.push({
        data: {
          id: noeud.id,
          parent: station.id,
          infos: decrireNoeud(noeud, station),
          // Rempli par la simulation : taux d'occupation et niveau.
          infosSimulation: "",
          idFichier: idDansLeFichier(noeud.id, station.id),
          type: noeud.type,
          capteur: noeud.capteur_fumee,
          capacite: noeud.capacite_max
        },
        position: {x: station.x + noeud.x, y: station.y + noeud.y},
        classes: classe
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

// Affiche l'infobulle de l'élément survolé, à côté de la souris.
function afficherInfobulle(evenement) {
  const element = evenement.target;
  // Les boîtes des stations n'ont pas d'infobulle : seuls les nœuds et les arêtes en ont.
  if (element.hasClass("station")) {
    return;
  }
  const bulle = document.getElementById("infobulle");
  let texte = element.data("infos");
  // Pendant une simulation, l'infobulle donne aussi le taux d'occupation.
  if (element.data("infosSimulation") !== "") {
    texte = texte + "\n" + element.data("infosSimulation");
  }
  bulle.textContent = texte;
  bulle.style.left = (evenement.renderedPosition.x + 16) + "px";
  bulle.style.top = (evenement.renderedPosition.y + 16) + "px";
  bulle.hidden = false;
}

function cacherInfobulle() {
  document.getElementById("infobulle").hidden = true;
}

// Vrai si le nœud correspond à tous les critères de recherche remplis.
// Un critère vide (« tous », « peu importe ») laisse passer tous les nœuds.
function noeudCorrespond(noeud, idCherche, type, capteur) {
  if (idCherche !== "" && noeud.data("idFichier").toUpperCase() !== idCherche) {
    return false;
  }
  if (type !== "" && noeud.data("type") !== type) {
    return false;
  }
  if (capteur === "avec" && !noeud.data("capteur")) {
    return false;
  }
  if (capteur === "sans" && noeud.data("capteur")) {
    return false;
  }
  return true;
}

// Vrai si l'arête correspond au critère « accessible en fauteuil ».
function areteCorrespond(arete, pmr) {
  if (pmr === "oui" && !arete.data("pmr")) {
    return false;
  }
  if (pmr === "non" && arete.data("pmr")) {
    return false;
  }
  return true;
}

// Estompe tout ce qui ne correspond pas à la recherche. Les boîtes des stations restent.
function appliquerFiltres() {
  const idCherche = document.getElementById("filtre-id").value.trim().toUpperCase();
  const type = document.getElementById("filtre-type").value;
  const capteur = document.getElementById("filtre-capteur").value;
  const pmr = document.getElementById("filtre-pmr").value;
  const filtreSurLesNoeuds = idCherche !== "" || type !== "" || capteur !== "";

  let nombreTrouves = 0;
  let dernierTrouve = null;
  for (const noeud of cy.nodes()) {
    if (noeud.hasClass("station")) {
      continue;
    }
    noeud.removeClass("trouve");
    if (noeudCorrespond(noeud, idCherche, type, capteur)) {
      noeud.removeClass("estompe");
      nombreTrouves = nombreTrouves + 1;
      dernierTrouve = noeud;
    } else {
      noeud.addClass("estompe");
    }
  }

  for (const arete of cy.edges()) {
    let visible = areteCorrespond(arete, pmr);
    // Quand on cherche des nœuds, une arête n'est montrée que si ses deux bouts le sont.
    if (filtreSurLesNoeuds) {
      if (arete.source().hasClass("estompe") || arete.target().hasClass("estompe")) {
        visible = false;
      }
    }
    if (visible) {
      arete.removeClass("estompe");
    } else {
      arete.addClass("estompe");
    }
  }

  // Message sous la recherche, et zoom sur le nœud cherché par son identifiant.
  let message = "";
  if (idCherche !== "" && nombreTrouves === 0) {
    message = "Aucun nœud " + idCherche + " ne correspond.";
  } else if (idCherche !== "") {
    dernierTrouve.addClass("trouve");
    // On centre la vue sur le nœud, avec un zoom modéré pour garder sa station visible.
    cy.zoom(1.2);
    cy.center(dernierTrouve);
  } else if (filtreSurLesNoeuds && nombreTrouves === 0) {
    message = "Aucun nœud ne correspond.";
  } else if (filtreSurLesNoeuds && nombreTrouves === 1) {
    message = "1 nœud correspond.";
  } else if (filtreSurLesNoeuds) {
    message = nombreTrouves + " nœuds correspondent.";
  }
  document.getElementById("message-filtre").textContent = message;
}

function empecherEnvoi(evenement) {
  evenement.preventDefault();
}

// « Tout afficher » vide les champs (bouton de type reset), puis on réapplique.
function toutAfficher() {
  // Le formulaire se vide juste après le clic : on attend qu'il l'ait fait.
  setTimeout(appliquerFiltres, 0);
  // Et on revient à la vue d'ensemble du réseau.
  cy.fit(undefined, 40);
}


// ---------------------------------------------------------------------------------------
// Panneau « navigation.py » : lance graphe_de_navigation du moteur et montre son résultat.
// ---------------------------------------------------------------------------------------

// Le dernier résultat reçu : pour chaque nœud, la liste des [voisin, coût].
// null tant qu'on n'a rien lancé.
const navigation = {voisins: null};

// Retrouve l'identifiant complet (« A:A5 ») d'un nœud écrit comme dans le fichier (« a5 »).
// Renvoie "" si aucun nœud ne porte cet identifiant.
function idComplet(idEcrit) {
  const cherche = idEcrit.trim().toUpperCase();
  for (const noeud of cy.nodes()) {
    if (!noeud.hasClass("station") && noeud.data("idFichier") === cherche) {
      return noeud.id();
    }
  }
  return "";
}

// Lit un champ « Nœuds bloqués » (« A5, B3 ») et renvoie la liste des identifiants complets.
// Les identifiants inconnus sont ajoutés à la liste `erreurs`. Sert aux deux panneaux.
function lireBloques(idChamp, erreurs) {
  const bloques = [];
  const texte = document.getElementById(idChamp).value;
  for (const morceau of texte.split(",")) {
    if (morceau.trim() === "") {
      continue;
    }
    const id = idComplet(morceau);
    if (id === "") {
      erreurs.push("nœud inconnu : " + morceau.trim());
    } else {
      bloques.push(id);
    }
  }
  return bloques;
}

// Lit un champ « Arêtes encombrées » (« A2-A5=0.8, A12-B1=0.5 »). Renvoie un dictionnaire
// {"A:A2|A:A5": 0.8} avec la source et la cible écrites comme dans le fichier.
// Sert aux deux panneaux.
function lireTaux(idChamp, erreurs) {
  const taux = {};
  const texte = document.getElementById(idChamp).value;
  for (const morceau of texte.split(",")) {
    if (morceau.trim() === "") {
      continue;
    }
    const egal = morceau.split("=");
    const bouts = egal[0].split("-");
    // Il faut deux nœuds séparés par un tiret, puis « = » et un taux.
    if (bouts.length !== 2 || egal.length !== 2) {
      erreurs.push("à écrire comme A2-A5=0.8 : " + morceau.trim());
      continue;
    }
    const premier = idComplet(bouts[0]);
    const second = idComplet(bouts[1]);
    // L'arête est écrite dans un sens ou dans l'autre dans le fichier : on cherche les deux.
    let arete = cy.getElementById(premier + " vers " + second);
    if (arete.length === 0) {
      arete = cy.getElementById(second + " vers " + premier);
    }
    if (arete.length === 0) {
      erreurs.push("arête inconnue : " + egal[0].trim());
    } else {
      taux[arete.data("source") + "|" + arete.data("target")] = Number(egal[1]);
    }
  }
  return taux;
}

// Vrai si le résultat contient un trajet de `depart` vers `arrivee`.
function existeTrajet(depart, arrivee) {
  if (!(depart in navigation.voisins)) {
    return false;
  }
  for (const voisinEtCout of navigation.voisins[depart]) {
    if (voisinEtCout[0] === arrivee) {
      return true;
    }
  }
  return false;
}

// Estompe ce que le graphe de navigation a retiré, et marque les nœuds bloqués.
function afficherNavigation(bloques) {
  let nombreDeTrajets = 0;
  for (const id in navigation.voisins) {
    nombreDeTrajets = nombreDeTrajets + navigation.voisins[id].length;
  }

  for (const noeud of cy.nodes()) {
    if (noeud.hasClass("station")) {
      continue;
    }
    noeud.removeClass("hors-nav bloque-nav nav-choisi");
    if (!(noeud.id() in navigation.voisins)) {
      noeud.addClass("hors-nav");
    }
    if (bloques.includes(noeud.id())) {
      noeud.addClass("bloque-nav");
    }
  }

  // Une arête reste nette si au moins un trajet l'emprunte, dans un sens ou dans l'autre.
  for (const arete of cy.edges()) {
    arete.removeClass("hors-nav arc-choisi arc-choisi-inverse");
    const aller = existeTrajet(arete.data("source"), arete.data("target"));
    const retour = existeTrajet(arete.data("target"), arete.data("source"));
    if (!aller && !retour) {
      arete.addClass("hors-nav");
    }
  }

  document.getElementById("nav-resume").textContent = nombreDeTrajets
    + " trajets possibles (un par sens de chaque arête praticable). Cliquez sur un nœud.";
  document.getElementById("nav-voisins").textContent = "";
}

// Envoie la situation choisie au serveur, qui lance graphe_de_navigation.
async function lancerNavigation() {
  const erreurs = [];
  const bloques = lireBloques("nav-bloques", erreurs);
  const taux = lireTaux("nav-taux", erreurs);
  if (erreurs.length > 0) {
    document.getElementById("nav-resume").textContent = "À corriger : " + erreurs.join(", ");
    return;
  }
  const demande = {
    pmr: document.getElementById("nav-pmr").checked,
    beta: Number(document.getElementById("nav-beta").value),
    bloques: bloques,
    taux: taux
  };
  const reponse = await fetch("/api/navigation", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(demande)
  });
  const resultat = await reponse.json();
  navigation.voisins = resultat.voisins;
  afficherNavigation(bloques);
}

// Clic sur un nœud : affiche sa liste de voisins, telle que le moteur l'a calculée,
// et dessine en noir les trajets possibles depuis lui.
function montrerVoisins(evenement) {
  const noeud = evenement.target;
  if (navigation.voisins === null || noeud.hasClass("station")) {
    return;
  }
  for (const element of cy.elements()) {
    element.removeClass("nav-choisi arc-choisi arc-choisi-inverse");
  }
  noeud.addClass("nav-choisi");

  const nom = noeud.data("idFichier");
  if (!(noeud.id() in navigation.voisins)) {
    document.getElementById("nav-voisins").textContent = nom
      + " est bloqué : il n'est pas dans le graphe, on ne peut ni y aller ni en partir.";
    return;
  }

  let texte = "Depuis " + nom + ", on peut aller à :\n";
  if (navigation.voisins[noeud.id()].length === 0) {
    texte = texte + "  (nulle part)";
  }
  for (const voisinEtCout of navigation.voisins[noeud.id()]) {
    const voisin = cy.getElementById(voisinEtCout[0]);
    const cout = Math.round(voisinEtCout[1] * 100) / 100;
    texte = texte + "  → " + voisin.data("idFichier") + "   coût " + cout + "\n";
    // L'arête est écrite dans un sens ou dans l'autre : la flèche suit le trajet.
    let arete = cy.getElementById(noeud.id() + " vers " + voisinEtCout[0]);
    if (arete.length > 0) {
      arete.addClass("arc-choisi");
    } else {
      arete = cy.getElementById(voisinEtCout[0] + " vers " + noeud.id());
      arete.addClass("arc-choisi-inverse");
    }
  }
  document.getElementById("nav-voisins").textContent = texte;
}

// Efface le résultat : le graphe redevient celui des fichiers.
function effacerNavigation() {
  navigation.voisins = null;
  for (const element of cy.elements()) {
    element.removeClass("hors-nav bloque-nav nav-choisi arc-choisi arc-choisi-inverse");
  }
  document.getElementById("nav-resume").textContent = "";
  document.getElementById("nav-voisins").textContent = "";
}

// ---------------------------------------------------------------------------------------
// Panneau « chemins.py » : lance les trois critères sur le même trajet, écrit leurs
// résultats l'un sous l'autre, et dessine le chemin du critère choisi.
// ---------------------------------------------------------------------------------------

// Les trois critères, dans l'ordre où on les écrit, avec leur nom pour la page.
const CRITERES = ["plus_court", "moins_encombre", "pmr"];
const NOMS_DES_CRITERES = {
  plus_court: "plus court",
  moins_encombre: "moins encombré",
  pmr: "en fauteuil"
};

// Les derniers résultats reçus, pour chaque critère : {chemin, cout}.
// null tant qu'on n'a rien lancé.
const comparaison = {resultats: null};

// Retire le chemin dessiné, et vide le texte du résultat.
function effacerChemin() {
  comparaison.resultats = null;
  for (const element of cy.elements()) {
    element.removeClass("chemin");
  }
  document.getElementById("chemin-resultat").textContent = "";
}

// Dessine en noir les nœuds du chemin et les arêtes qui les relient.
function dessinerChemin(chemin) {
  for (let i = 0; i < chemin.length; i = i + 1) {
    cy.getElementById(chemin[i]).addClass("chemin");
    if (i === 0) {
      continue;
    }
    // L'arête est écrite dans un sens ou dans l'autre dans le fichier : on cherche les deux.
    let arete = cy.getElementById(chemin[i - 1] + " vers " + chemin[i]);
    if (arete.length === 0) {
      arete = cy.getElementById(chemin[i] + " vers " + chemin[i - 1]);
    }
    arete.addClass("chemin");
  }
}

// Écrit les résultats des trois critères l'un sous l'autre, et dessine le chemin du
// critère choisi dans la liste. Le critère dessiné est marqué en toutes lettres.
function afficherComparaison() {
  for (const element of cy.elements()) {
    element.removeClass("chemin");
  }
  const critereChoisi = document.getElementById("chemin-critere").value;
  let texte = "";

  for (const critere of CRITERES) {
    const resultat = comparaison.resultats[critere];
    texte = texte + NOMS_DES_CRITERES[critere];
    if (critere === critereChoisi) {
      texte = texte + " (dessiné)";
    }
    texte = texte + " : ";

    // Le moteur a renvoyé une liste vide : aucun chemin pour ce critère.
    if (resultat.chemin.length === 0) {
      texte = texte + "aucun chemin\n";
      continue;
    }
    const noms = [];
    for (const id of resultat.chemin) {
      noms.push(cy.getElementById(id).data("idFichier"));
    }
    const cout = Math.round(resultat.cout * 100) / 100;
    texte = texte + noms.join(" → ") + "\n    coût " + cout + "\n";
    if (critere === critereChoisi) {
      dessinerChemin(resultat.chemin);
    }
  }

  texte = texte + "\nLe coût « moins encombré » compte la longueur pénalisée par l'encombrement ;"
    + " les deux autres, la longueur seule.";
  document.getElementById("chemin-resultat").textContent = texte;
}

// Changer de critère dans la liste dessine son chemin, sans relancer le calcul.
function changerCritere() {
  if (comparaison.resultats !== null) {
    afficherComparaison();
  }
}

// Envoie départ, arrivée et situation au serveur, une fois par critère : la page peut
// ainsi comparer les trois chemins d'un même trajet.
async function lancerChemin() {
  effacerChemin();
  const erreurs = [];
  const texteDepart = document.getElementById("chemin-depart").value;
  const texteArrivee = document.getElementById("chemin-arrivee").value;
  const depart = idComplet(texteDepart);
  const arrivee = idComplet(texteArrivee);
  // Le serveur attend des nœuds qui existent : on prévient avant d'envoyer.
  if (depart === "") {
    erreurs.push("départ inconnu : " + texteDepart.trim());
  }
  if (arrivee === "") {
    erreurs.push("arrivée inconnue : " + texteArrivee.trim());
  }
  const bloques = lireBloques("chemin-bloques", erreurs);
  const taux = lireTaux("chemin-taux", erreurs);
  if (erreurs.length > 0) {
    document.getElementById("chemin-resultat").textContent = "À corriger : " + erreurs.join(", ");
    return;
  }

  const resultats = {};
  for (const critere of CRITERES) {
    const demande = {
      depart: depart,
      arrivee: arrivee,
      critere: critere,
      beta: Number(document.getElementById("chemin-beta").value),
      bloques: bloques,
      taux: taux
    };
    const reponse = await fetch("/api/chemin", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify(demande)
    });
    resultats[critere] = await reponse.json();
  }

  comparaison.resultats = resultats;
  afficherComparaison();
}

// ---------------------------------------------------------------------------------------
// Panneau « chemins.py : évacuation » : lance chemins_d_evacuation du moteur, puis montre
// le chemin vers le sas le plus proche du nœud cliqué.
// ---------------------------------------------------------------------------------------

// Le dernier résultat reçu : pour chaque nœud, son coût et le nœud suivant vers la sortie.
// null tant qu'on n'a rien lancé.
const evacuation = {couts: null, suivants: null};

// Écrit une liste d'identifiants complets comme dans les fichiers (« A5, B3 »).
function nomsDansLeFichier(ids) {
  const noms = [];
  for (const id of ids) {
    noms.push(cy.getElementById(id).data("idFichier"));
  }
  return noms.join(", ");
}

// Envoie la situation choisie au serveur, qui lance chemins_d_evacuation.
async function lancerEvacuation() {
  effacerEvacuation();
  const erreurs = [];
  const bloques = lireBloques("evac-bloques", erreurs);
  if (erreurs.length > 0) {
    document.getElementById("evac-resultat").textContent = "À corriger : " + erreurs.join(", ");
    return;
  }
  const demande = {pmr: document.getElementById("evac-pmr").checked, bloques: bloques};
  const reponse = await fetch("/api/evacuation", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(demande)
  });
  const resultat = await reponse.json();
  evacuation.couts = resultat.couts;
  evacuation.suivants = resultat.suivants;

  let texte = "Aucun nœud piégé : chacun a un chemin vers un sas.";
  if (resultat.pieges.length > 0) {
    texte = resultat.pieges.length + " nœud(s) piégé(s), sans chemin vers un sas : "
      + nomsDansLeFichier(resultat.pieges);
  }
  document.getElementById("evac-resultat").textContent = texte
    + "\nCliquez sur un nœud pour voir son chemin d'évacuation.";
}

// Clic sur un nœud : dessine son chemin vers le sas le plus proche.
function montrerEvacuation(evenement) {
  const noeud = evenement.target;
  if (evacuation.couts === null || noeud.hasClass("station")) {
    return;
  }
  for (const element of cy.elements()) {
    element.removeClass("chemin");
  }
  const nom = noeud.data("idFichier");
  if (!(noeud.id() in evacuation.couts)) {
    document.getElementById("evac-resultat").textContent = nom
      + " est bloqué, ou piégé : aucun chemin ne mène à un sas.";
    return;
  }

  // On suit les nœuds suivants jusqu'au sas, qui n'a pas de suivant.
  const chemin = [noeud.id()];
  let courant = noeud.id();
  while (courant in evacuation.suivants) {
    courant = evacuation.suivants[courant];
    chemin.push(courant);
  }
  dessinerChemin(chemin);
  const cout = Math.round(evacuation.couts[noeud.id()] * 100) / 100;
  document.getElementById("evac-resultat").textContent = nomsDansLeFichier(chemin)
    + "\nCoût jusqu'au sas : " + cout;
}

// Efface le résultat : le graphe redevient celui des fichiers.
function effacerEvacuation() {
  evacuation.couts = null;
  evacuation.suivants = null;
  for (const element of cy.elements()) {
    element.removeClass("chemin");
  }
  document.getElementById("evac-resultat").textContent = "";
}

// ---------------------------------------------------------------------------------------
// Panneau « simulation.py » : crée une simulation sur le serveur, puis joue des pas et
// écrit sur le plan combien de personnes se trouvent dans chaque nœud et sur chaque arête.
// ---------------------------------------------------------------------------------------

// « creee » : vrai quand le serveur a une simulation à jouer.
// « minuteur » : le numéro du minuteur de la lecture automatique, ou null quand elle
// est arrêtée.
// « agents » : les agents du dernier pas reçu, gardés pour replacer les points quand on
// déplace un nœud ou une station à la souris.
// « points » : un point par agent, à dessiner sur le calque (position sur le plan, et
// vrai s'il est en fauteuil).
// « pasEnRoute » : la demande d'un pas envoyée au serveur, tant qu'elle n'a pas reçu
// sa réponse ; null sinon.
// « numero » : augmente à chaque création ou effacement ; une réponse arrivée après
// un changement de numéro vient de l'ancienne simulation, on ne l'affiche pas.
const lecture = {
  creee: false, minuteur: null, agents: [], points: [], pasEnRoute: null, numero: 0
};

// Écart entre deux agents qui font la queue, en unités du plan.
const ECART_DANS_LA_QUEUE = 6;

// Donne à un agent son rang à un endroit (0 pour le premier, 1 pour le deuxième…),
// pour que les agents au même endroit ne se cachent pas les uns les autres.
function prendreRang(rangs, endroit) {
  if (!(endroit in rangs)) {
    rangs[endroit] = 0;
  }
  const rang = rangs[endroit];
  rangs[endroit] = rang + 1;
  return rang;
}

// Calcule, pour chaque agent reçu du serveur, sa position sur le plan.
function placerAgents(agents) {
  lecture.agents = agents;
  const rangs = {};
  const points = [];

  for (const agent of agents) {
    let x = 0;
    let y = 0;

    if (agent.etat === "noeud") {
      // Dans un nœud : les agents s'enroulent en spirale autour du point du nœud.
      // L'angle de 2,4 radians (l'angle d'or) écarte bien chaque agent du précédent.
      const centre = cy.getElementById(agent.noeud).position();
      const rang = prendreRang(rangs, agent.noeud);
      const angle = rang * 2.4;
      const rayon = 10 + 5 * Math.sqrt(rang);
      x = centre.x + rayon * Math.cos(angle);
      y = centre.y + rayon * Math.sin(angle);
    } else if (agent.etat === "arete") {
      // Sur une arête : entre ses deux bouts, selon la part déjà parcourue.
      const depart = cy.getElementById(agent.noeud).position();
      const arrivee = cy.getElementById(agent.suivant).position();
      x = depart.x + (arrivee.x - depart.x) * agent.avance;
      y = depart.y + (arrivee.y - depart.y) * agent.avance;
    } else if (agent.noeud === "") {
      // En attente devant son premier sas : une queue de 10 agents par ligne, sous le sas.
      const sas = cy.getElementById(agent.suivant).position();
      const rang = prendreRang(rangs, "devant " + agent.suivant);
      x = sas.x - 27 + (rang % 10) * ECART_DANS_LA_QUEUE;
      y = sas.y + 20 + Math.floor(rang / 10) * ECART_DANS_LA_QUEUE;
    } else {
      // En attente au bout d'une arête : la queue remonte l'arête depuis le nœud suivant.
      const depart = cy.getElementById(agent.noeud).position();
      const arrivee = cy.getElementById(agent.suivant).position();
      const rang = prendreRang(rangs, agent.noeud + " vers " + agent.suivant);
      const longueur = Math.hypot(arrivee.x - depart.x, arrivee.y - depart.y);
      let part = 1 - (12 + rang * ECART_DANS_LA_QUEUE) / longueur;
      // Queue plus longue que l'arête : les derniers s'entassent au départ.
      if (part < 0) {
        part = 0;
      }
      x = depart.x + (arrivee.x - depart.x) * part;
      y = depart.y + (arrivee.y - depart.y) * part;
    }

    points.push({x: x, y: y, pmr: agent.pmr, evacue: agent.evacue});
  }

  lecture.points = points;
}

// Un nœud a bougé (déplacé à la souris, seul ou avec sa station) : les points des
// agents sont recalculés à partir des nouvelles positions, puis redessinés.
function suivreLesNoeuds() {
  placerAgents(lecture.agents);
  dessinerAgents();
}

// Dessine les agents sur le calque. Les positions sont celles du plan : on les convertit
// en pixels de l'écran avec le zoom et le déplacement actuels de la vue.
function dessinerAgents() {
  const calque = document.getElementById("agents");
  const graphe = document.getElementById("graphe");
  // Le calque prend la taille du graphe (elle change quand on redimensionne la fenêtre).
  calque.width = graphe.clientWidth;
  calque.height = graphe.clientHeight;

  const pinceau = calque.getContext("2d");
  pinceau.clearRect(0, 0, calque.width, calque.height);

  const zoom = cy.zoom();
  const decalage = cy.pan();
  for (const point of lecture.points) {
    const x = point.x * zoom + decalage.x;
    const y = point.y * zoom + decalage.y;
    if (point.evacue) {
      // Pendant l'évacuation : un triangle, orange pour un fauteuil.
      pinceau.fillStyle = point.pmr ? COULEURS.nonPmr : COULEURS.encre;
      pinceau.beginPath();
      pinceau.moveTo(x, y - 4);
      pinceau.lineTo(x + 3.5, y + 3);
      pinceau.lineTo(x - 3.5, y + 3);
      pinceau.fill();
    } else if (point.pmr) {
      // En fauteuil : un carré orange, pour ne pas reposer sur la seule couleur.
      pinceau.fillStyle = COULEURS.nonPmr;
      pinceau.fillRect(x - 3, y - 3, 6, 6);
    } else {
      pinceau.fillStyle = COULEURS.encre;
      pinceau.beginPath();
      pinceau.arc(x, y, 2.5, 0, 2 * Math.PI);
      pinceau.fill();
    }
  }
}

// Retire la couleur d'occupation d'un nœud ou d'une arête.
function enleverNiveau(element) {
  for (let niveau = 1; niveau <= 5; niveau++) {
    element.removeClass("niveau-" + niveau);
  }
}

// Colore un nœud ou une arête selon son niveau d'occupation, de 1 à 5.
function colorerSelonNiveau(element, niveau) {
  enleverNiveau(element);
  element.addClass("niveau-" + niveau);
}

// Écrit l'état reçu du serveur sur le plan et sous les boutons.
function afficherSimulation(resultat) {
  for (const noeud of cy.nodes()) {
    if (noeud.hasClass("station")) {
      continue;
    }
    const etatNoeud = resultat.noeuds[noeud.id()];
    const presents = etatNoeud.presents;
    const capacite = noeud.data("capacite");
    let texte = presents + "/" + capacite;
    if (resultat.incendie !== null && resultat.incendie.en_feu === noeud.id()) {
      texte = "🔥 " + texte;
    }
    noeud.data("simulation", texte);
    noeud.data("infosSimulation", decrireTaux(etatNoeud.taux, etatNoeud.niveau)
      + "\nFumée : " + Math.round(etatNoeud.fumee) + " / 100"
      + "\nStatut connu : " + etatNoeud.statut);
    afficherFumee(noeud, etatNoeud.fumee, etatNoeud.statut);
    noeud.addClass("simule");
    colorerSelonNiveau(noeud, etatNoeud.niveau);
    // Un nœud plein est aussi cerclé de noir : la couleur seule ne suffit pas.
    if (presents >= capacite) {
      noeud.addClass("plein");
    } else {
      noeud.removeClass("plein");
    }
  }

  for (const arete of cy.edges()) {
    const etatArete = resultat.aretes[arete.id()];
    let infos = decrireTaux(etatArete.taux, etatArete.niveau);
    // Le serveur met au niveau 5 une arête où des personnes attendent, même si τ est
    // faible : on dit pourquoi, sinon « τ = 0,00 (niveau 5) » paraît faux.
    if (etatArete.en_attente > 0) {
      infos = infos + ", rouge car une file attend au bout";
    }
    arete.data("infosSimulation", infos
      + "\nEn marche : " + etatArete.en_marche
      + "\nEn attente au bout : " + etatArete.en_attente
      + "\nStatut connu : " + etatArete.statut);
    if (etatArete.statut === "bloqué") {
      arete.addClass("bloque");
    } else {
      arete.removeClass("bloque");
    }
    colorerSelonNiveau(arete, etatArete.niveau);
    // La file d'attente est écrite à part : une arête bouchée en aval ne voit plus
    // entrer personne, et son taux paraît faible.
    let texte = String(etatArete.en_marche);
    if (etatArete.en_attente > 0) {
      texte = texte + " + " + etatArete.en_attente + " en attente";
    }
    // Une arête vide n'affiche rien, pour ne pas surcharger le plan.
    const vide = etatArete.en_marche === 0 && etatArete.en_attente === 0;
    if (vide) {
      arete.removeClass("simule");
    } else {
      arete.data("simulation", texte);
      arete.addClass("simule");
    }
  }

  placerAgents(resultat.agents);
  dessinerAgents();

  const compteurs = resultat.compteurs;
  document.getElementById("sim-resultat").textContent = "Pas " + resultat.pas
    + " (" + resultat.pas + " s)\n"
    + compteurs.crees + " arrivés depuis le début, " + compteurs.repartis + " repartis\n"
    + compteurs.noeud + " dans un nœud, dont " + compteurs.en_visite + " en visite\n"
    + compteurs.arete + " en marche sur une arête\n"
    + compteurs.attente + " en attente d'une place";
  afficherIncendie(resultat.incendie);
  afficherIndicateurs(resultat);
}

// Envoie les réglages au serveur, qui crée la simulation. Les visiteurs arrivent
// ensuite à chaque pas.
async function creerSimulation() {
  // Les réponses des pas de l'ancienne simulation ne doivent plus s'afficher.
  lecture.numero = lecture.numero + 1;
  // Un pas est encore en route : on attend que le serveur l'ait joué. Sinon, il
  // risquerait de tomber sur la nouvelle simulation.
  if (lecture.pasEnRoute !== null) {
    await lecture.pasEnRoute;
  }

  const demande = {
    arrivees_par_minute: Number(document.getElementById("sim-arrivees").value),
    part_pmr: Number(document.getElementById("sim-pmr").value)
  };
  const reponse = await fetch("/api/simulation/creer", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(demande)
  });
  lecture.creee = true;
  // Une nouvelle simulation n'a pas de feu : on peut en allumer un.
  incendie.choixDuNoeud = false;
  document.getElementById("inc-allumer").disabled = false;
  afficherSimulation(await reponse.json());
}

// Bouton « Recommencer » : arrête la lecture et repart d'une simulation vide, avec les
// réglages du moment.
async function recommencer() {
  arreterLecture();
  await creerSimulation();
}

// Curseur d'affluence, pendant qu'on le déplace : écrit sa valeur à côté de lui.
function afficherAffluence() {
  const arrivees = document.getElementById("sim-arrivees").value;
  document.getElementById("sim-arrivees-valeur").textContent = arrivees + "/min";
}

// Curseur d'affluence, une fois lâché : si une simulation tourne, envoie la valeur au
// serveur. Les arrivées changent dès le pas suivant. On attend que le curseur soit
// lâché pour n'envoyer qu'une demande, et non une à chaque cran parcouru.
async function changerAffluence() {
  const arrivees = Number(document.getElementById("sim-arrivees").value);
  // Pas encore de simulation : la valeur servira à sa création.
  if (!lecture.creee) {
    return;
  }
  await fetch("/api/simulation/affluence", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({arrivees_par_minute: arrivees})
  });
}

// Nombre de pas joués par seconde pendant la lecture, lu dans la liste « Vitesse ».
function pasParSeconde() {
  return Number(document.getElementById("sim-vitesse").value);
}

// Liste « Vitesse » : pendant la lecture, on relance le minuteur au nouveau rythme.
function changerVitesse() {
  if (lecture.minuteur !== null) {
    clearInterval(lecture.minuteur);
    lecture.minuteur = setInterval(jouerUnPas, 1000 / pasParSeconde());
  }
}

// Joue un pas sur le serveur et affiche le nouvel état.
async function jouerUnPas() {
  // Le pas précédent (ou la création) n'a pas encore répondu : on attend. Sinon deux
  // réponses pourraient se croiser, et la plus ancienne s'afficherait en dernier.
  if (lecture.pasEnRoute !== null) {
    return;
  }
  // Pas encore de simulation : « Lecture » ou « 1 pas » la crée d'abord. Elle est
  // rangée dans pasEnRoute, pour qu'un second clic ne la crée pas une deuxième fois.
  if (!lecture.creee) {
    lecture.pasEnRoute = creerSimulation();
    await lecture.pasEnRoute;
    lecture.pasEnRoute = null;
  }
  const numero = lecture.numero;
  lecture.pasEnRoute = fetch("/api/simulation/pas", {method: "POST"});
  const reponse = await lecture.pasEnRoute;
  const resultat = await reponse.json();
  lecture.pasEnRoute = null;
  // La simulation a été recréée ou effacée pendant ce pas : la réponse est périmée.
  if (numero !== lecture.numero) {
    return;
  }
  afficherSimulation(resultat);
}

// Bouton « Lecture » : lance ou arrête la lecture automatique.
function basculerLecture() {
  if (lecture.minuteur === null) {
    lecture.minuteur = setInterval(jouerUnPas, 1000 / pasParSeconde());
    document.getElementById("sim-lecture").textContent = "Pauser";
    // Le premier pas part tout de suite, sans attendre le minuteur.
    jouerUnPas();
  } else {
    arreterLecture();
  }
}

function arreterLecture() {
  if (lecture.minuteur !== null) {
    clearInterval(lecture.minuteur);
    lecture.minuteur = null;
  }
  document.getElementById("sim-lecture").textContent = "Lancer";
}

// Efface la simulation du plan, quand on recharge les fichiers du réseau.
function effacerSimulation() {
  arreterLecture();
  // La réponse d'un pas encore en route ne doit pas redessiner la simulation effacée.
  lecture.numero = lecture.numero + 1;
  lecture.creee = false;
  for (const element of cy.elements()) {
    element.removeClass("simule");
    element.removeClass("plein");
    element.removeClass("fumee");
    element.removeClass("enfume");
    element.removeClass("bloque");
    enleverNiveau(element);
    element.data("infosSimulation", "");
  }
  lecture.agents = [];
  lecture.points = [];
  dessinerAgents();
  document.getElementById("sim-resultat").textContent = "";
  document.getElementById("inc-resultat").textContent = "";
  effacerIndicateurs();
  incendie.choixDuNoeud = false;
  document.getElementById("inc-allumer").disabled = false;
}

// ---------------------------------------------------------------------------------------
// Panneau « incendie.py » : allume un feu au clic dans la simulation en cours, puis montre
// la fumée, les statuts détectés et les indicateurs de l'évacuation.
// ---------------------------------------------------------------------------------------

// « choixDuNoeud » : vrai entre le clic sur « Allumer un feu » et le clic sur un nœud.
const incendie = {choixDuNoeud: false};

// Montre la fumée réelle (halo) et le statut connu (bordure) d'un nœud, sans couleur.
// Le halo grandit et fonce avec la fumée : 0 à 12 unités du plan, opacité 0 à 0,5.
function afficherFumee(noeud, fumee, statut) {
  if (fumee > 0) {
    noeud.data("haloFumee", 12 * fumee / 100);
    noeud.data("opaciteFumee", 0.5 * fumee / 100);
    noeud.addClass("fumee");
  } else {
    noeud.removeClass("fumee");
  }
  if (statut === "enfumé") {
    noeud.addClass("enfume");
  } else {
    noeud.removeClass("enfume");
  }
  if (statut === "bloqué") {
    noeud.addClass("bloque");
  } else {
    noeud.removeClass("bloque");
  }
}

// Écrit les indicateurs de l'évacuation sous le bouton (etat_de_l_incendie, serveur).
function afficherIncendie(etatIncendie) {
  const resultat = document.getElementById("inc-resultat");
  if (etatIncendie === null) {
    // Pas (ou plus) de feu : le message de l'ancien feu s'efface, sauf pendant le choix du
    // nœud, où il dit « Cliquez sur le nœud à enflammer ».
    if (!incendie.choixDuNoeud) {
      resultat.textContent = "";
    }
    return;
  }
  let texte = "Feu en " + etatIncendie.en_feu + "\n";
  if (!etatIncendie.alarme) {
    resultat.textContent = texte + "Alarme : pas encore (aucun capteur n'a détecté la fumée)";
    return;
  }
  const sas = [];
  for (const identifiant in etatIncendie.charge) {
    sas.push(identifiant + " : " + etatIncendie.charge[identifiant]);
  }
  texte = texte + "Alarme donnée : " + etatIncendie.presents + " présents dans la station\n"
    + etatIncendie.sauves + " sauvés, " + etatIncendie.pieges + " piégés, "
    + etatIncendie.a_bord + " encore à bord\n"
    + "Sauvés par sas : " + (sas.length > 0 ? sas.join(", ") : "aucun pour l'instant");
  if (etatIncendie.duree !== null) {
    texte = texte + "\nÉvacuation terminée en " + etatIncendie.duree + " s";
  }
  resultat.textContent = texte;
}

// ---------------------------------------------------------------------------------------
// Rangée d'indicateurs et courbe (story 7.1) : ce que le serveur renvoie à chaque pas,
// mis en avant au-dessus du plan.
// ---------------------------------------------------------------------------------------

// Écrit les quatre indicateurs (présents à l'alarme, sauvés, piégés, durée). Sans feu, ou avant l'alarme, les trois qui dépendent de
// l'évacuation restent à « — » : ils n'ont pas encore de sens.
function afficherIndicateurs(resultat) {
  const etatIncendie = resultat.incendie;
  let presents = "—";
  let sauves = "—";
  let pieges = "—";
  let duree = "—";
  let courbe = [];
  if (etatIncendie !== null && etatIncendie.alarme) {
    presents = etatIncendie.presents;
    sauves = etatIncendie.sauves;
    pieges = etatIncendie.pieges;
    // Tant que des personnes sont à bord, la durée n'est pas connue.
    duree = etatIncendie.duree !== null ? etatIncendie.duree + " s" : "en cours";
    courbe = etatIncendie.courbe;
  }
  document.getElementById("ind-presents").textContent = presents;
  document.getElementById("ind-sauves").textContent = sauves;
  document.getElementById("ind-pieges").textContent = pieges;
  document.getElementById("ind-duree").textContent = duree;
  dessinerCourbe(courbe);
}

// Remet les indicateurs à zéro, quand la simulation est effacée.
function effacerIndicateurs() {
  document.getElementById("ind-presents").textContent = "—";
  document.getElementById("ind-sauves").textContent = "—";
  document.getElementById("ind-pieges").textContent = "—";
  document.getElementById("ind-duree").textContent = "—";
  dessinerCourbe([]);
}

// Dessine la courbe des personnes encore à bord : une valeur par pas depuis l'alarme,
// soit une valeur par seconde. L'axe vertical va de 0 au nombre de présents à l'alarme.
function dessinerCourbe(courbe) {
  const dessin = document.getElementById("ind-courbe");
  const texte = document.getElementById("ind-courbe-texte");
  if (courbe.length === 0) {
    dessin.innerHTML = "";
    texte.textContent = "Pas d'évacuation en cours.";
    return;
  }
  // Le moteur continue d'ajouter des zéros après la fin de l'évacuation : la courbe
  // s'arrête à son premier zéro, qui est aussi la durée d'évacuation (PLAN.md § 5.4).
  const premierZero = courbe.indexOf(0);
  if (premierZero !== -1) {
    courbe = courbe.slice(0, premierZero + 1);
  }

  // Zone de tracé dans le cadre 300 × 70 : de la place à gauche pour les nombres.
  const gauche = 28;
  const droite = 292;
  const haut = 8;
  const bas = 58;
  const maximum = Math.max(...courbe, 1);

  const points = [];
  for (let i = 0; i < courbe.length; i++) {
    // Un seul point : on le met à gauche, il n'y a pas encore de ligne à tracer.
    const part = courbe.length > 1 ? i / (courbe.length - 1) : 0;
    const x = gauche + part * (droite - gauche);
    const y = bas - (courbe[i] / maximum) * (bas - haut);
    points.push(x.toFixed(1) + "," + y.toFixed(1));
  }

  dessin.innerHTML =
    '<line class="axe" x1="' + gauche + '" y1="' + bas + '" x2="' + droite + '" y2="' + bas + '"/>'
    + '<line class="axe" x1="' + gauche + '" y1="' + haut + '" x2="' + gauche + '" y2="' + bas + '"/>'
    + '<polyline class="trace" points="' + points.join(" ") + '"/>'
    + '<text x="' + (gauche - 4) + '" y="' + (haut + 3) + '" text-anchor="end">' + maximum + '</text>'
    + '<text x="' + (gauche - 4) + '" y="' + (bas + 3) + '" text-anchor="end">0</text>'
    + '<text x="' + gauche + '" y="' + (bas + 12) + '">0 s</text>'
    + '<text x="' + droite + '" y="' + (bas + 12) + '" text-anchor="end">'
    + courbe.length + ' s</text>';

  const aBord = courbe[courbe.length - 1];
  texte.textContent = aBord === 0
    ? "Évacuation terminée : plus personne à bord."
    : aBord + " personne(s) encore à bord après " + courbe.length + " s.";
}

// Pré-remplit α, θ₁, θ₂ et δ avec les valeurs de incendie.json.
async function chargerReglagesDuFeu() {
  const reponse = await fetch("/api/incendie/reglages");
  const reglages = await reponse.json();
  document.getElementById("inc-alpha").value = reglages.alpha;
  document.getElementById("inc-theta1").value = reglages.theta1;
  document.getElementById("inc-theta2").value = reglages.theta2;
  document.getElementById("inc-delta").value = reglages.delta;
}

// Bouton « Allumer un feu » : le prochain clic sur un nœud y mettra le feu.
function choisirLeFeu() {
  incendie.choixDuNoeud = true;
  document.getElementById("inc-resultat").textContent = "Cliquez sur le nœud à enflammer.";
}

// Clic sur un nœud après « Allumer un feu » : envoie le nœud et les réglages au serveur.
// Sans simulation en cours, elle est d'abord créée.
async function allumerAuClic(evenement) {
  const noeud = evenement.target;
  if (!incendie.choixDuNoeud || noeud.hasClass("station")) {
    return;
  }
  incendie.choixDuNoeud = false;
  // Comme pour un pas (jouerUnPas) : on attend la réponse en cours, et la demande est
  // rangée dans pasEnRoute pour qu'aucun pas ne parte avant que le feu soit allumé.
  if (lecture.pasEnRoute !== null) {
    await lecture.pasEnRoute;
  }
  if (!lecture.creee) {
    await creerSimulation();
  }
  const numero = lecture.numero;
  const demande = {
    noeud: noeud.id(),
    alpha: Number(document.getElementById("inc-alpha").value),
    theta1: Number(document.getElementById("inc-theta1").value),
    theta2: Number(document.getElementById("inc-theta2").value),
    delta: Number(document.getElementById("inc-delta").value)
  };
  lecture.pasEnRoute = fetch("/api/incendie/allumer", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(demande)
  });
  const reponse = await lecture.pasEnRoute;
  const resultat = await reponse.json();
  lecture.pasEnRoute = null;
  if (numero !== lecture.numero) {
    return;
  }
  // Un seul feu par simulation : « Recommencer » rend le bouton.
  document.getElementById("inc-allumer").disabled = true;
  afficherSimulation(resultat);
}

// Remplace tout le dessin par le réseau reçu, puis cadre la vue.
function dessiner(cy, reseau) {
  cy.elements().remove();
  cy.add(creerElements(reseau));
  remplirLesVues();
  cy.fit(undefined, 80);
  // Après un rechargement, la recherche en cours s'applique au nouveau dessin.
  appliquerFiltres();
  // Les résultats de navigation.py et de chemins.py portaient sur l'ancien dessin :
  // on les efface.
  effacerNavigation();
  effacerChemin();
  effacerEvacuation();
  effacerSimulation();
}

// Menu « Vue » : le réseau entier, ou le zoom sur une station.
function remplirLesVues() {
  const menu = document.getElementById("vue");
  menu.innerHTML = "";
  const global = document.createElement("option");
  global.value = "";
  global.textContent = "Global";
  menu.appendChild(global);
  for (const station of cy.nodes(".station")) {
    const option = document.createElement("option");
    option.value = station.id();
    option.textContent = station.data("label");
    menu.appendChild(option);
  }
}

function changerLaVue() {
  const identifiant = document.getElementById("vue").value;
  let cible = cy.elements();
  if (identifiant !== "") {
    cible = cy.getElementById(identifiant);
  }
  cy.animate({fit: {eles: cible, padding: 80}, duration: 300});
}

const cy = cytoscape({
  container: document.getElementById("graphe"),
  style: STYLE,
  layout: {name: "preset"},
  minZoom: 0.2,
  maxZoom: 4
});

// Demande le réseau au serveur, qui relit les fichiers JSON à chaque fois : sert à
// l'ouverture de la page et au bouton « Recharger les fichiers ».
async function chargerReseau() {
  const reponse = await fetch("/api/reseau");
  dessiner(cy, await reponse.json());
}

// L'infobulle suit la souris tant qu'elle est sur un nœud ou une arête.
cy.on("mouseover mousemove", "node, edge", afficherInfobulle);
cy.on("mouseout", "node, edge", cacherInfobulle);
// Cytoscape ne prévient pas quand la souris quitte le graphe directement depuis un élément.
document.getElementById("graphe").addEventListener("mouseleave", cacherInfobulle);

document.getElementById("recharger").addEventListener("click", chargerReseau);

// La recherche s'applique dès qu'on tape ou qu'on change un critère.
document.getElementById("filtre-id").addEventListener("input", appliquerFiltres);
document.getElementById("filtre-type").addEventListener("change", appliquerFiltres);
document.getElementById("filtre-capteur").addEventListener("change", appliquerFiltres);
document.getElementById("filtre-pmr").addEventListener("change", appliquerFiltres);
document.getElementById("tout-afficher").addEventListener("click", toutAfficher);
// Panneau navigation.py.
document.getElementById("nav-lancer").addEventListener("click", lancerNavigation);
document.getElementById("nav-effacer").addEventListener("click", effacerNavigation);
cy.on("tap", "node", montrerVoisins);
// Panneau chemins.py.
document.getElementById("chemin-lancer").addEventListener("click", lancerChemin);
document.getElementById("chemin-effacer").addEventListener("click", effacerChemin);
document.getElementById("chemin-critere").addEventListener("change", changerCritere);
// Panneau chemins.py : évacuation.
document.getElementById("evac-lancer").addEventListener("click", lancerEvacuation);
document.getElementById("evac-effacer").addEventListener("click", effacerEvacuation);
cy.on("tap", "node", montrerEvacuation);
// Panneau simulation.py.
document.getElementById("sim-lecture").addEventListener("click", basculerLecture);
document.getElementById("sim-pas").addEventListener("click", jouerUnPas);
document.getElementById("sim-recommencer").addEventListener("click", recommencer);
document.getElementById("sim-arrivees").addEventListener("input", afficherAffluence);
document.getElementById("sim-arrivees").addEventListener("change", changerAffluence);
document.getElementById("sim-vitesse").addEventListener("change", changerVitesse);
// Panneau incendie.py.
document.getElementById("inc-allumer").addEventListener("click", choisirLeFeu);
cy.on("tap", "node", allumerAuClic);
chargerReglagesDuFeu();
// Après F5, le navigateur peut remettre le curseur à sa dernière position : le texte
// à côté de lui doit dire la même valeur.
afficherAffluence();
// Le calque des agents suit le graphe : on le redessine à chaque zoom ou déplacement.
cy.on("viewport", dessinerAgents);
window.addEventListener("resize", dessinerAgents);
// Il suit aussi les nœuds déplacés à la souris : déplacer une station déplace ses nœuds.
cy.on("position", "node", suivreLesNoeuds);

// Menu « Vue ».
document.getElementById("vue").addEventListener("change", changerLaVue);

// Boutons Outils, Réglages et « ? » : chacun ouvre ou ferme son tiroir, un seul à la fois.
const tiroirs = [
  {bouton: "bouton-outils", panneau: "tiroir-outils"},
  {bouton: "bouton-reglages", panneau: "tiroir-reglages"},
  {bouton: "bouton-aide", panneau: "legende"}
];

function basculerTiroir(choisi) {
  for (const tiroir of tiroirs) {
    const panneau = document.getElementById(tiroir.panneau);
    const bouton = document.getElementById(tiroir.bouton);
    // Le tiroir choisi s'ouvre s'il était fermé ; tous les autres se ferment.
    const etaitOuvert = bouton.getAttribute("aria-expanded") === "true";
    const ouvrir = tiroir === choisi && !etaitOuvert;
    panneau.hidden = !ouvrir;
    bouton.setAttribute("aria-expanded", String(ouvrir));
  }
}

for (const tiroir of tiroirs) {
  document.getElementById(tiroir.bouton).addEventListener("click", function () {
    basculerTiroir(tiroir);
  });
}

// Échap referme tout.
document.addEventListener("keydown", function (evenement) {
  if (evenement.key === "Escape") {
    basculerTiroir(null);
  }
});

// Le « ? » montre la légende au survol, et la garde ouverte si on a cliqué dessus.
const boutonAide = document.getElementById("bouton-aide");
const legende = document.getElementById("legende");

boutonAide.addEventListener("mouseenter", function () {
  legende.hidden = false;
});
boutonAide.addEventListener("mouseleave", function () {
  if (boutonAide.getAttribute("aria-expanded") !== "true") {
    legende.hidden = true;
  }
});

// Entrée dans le champ de recherche ne doit pas recharger la page.
document.getElementById("filtres").addEventListener("submit", empecherEnvoi);
chargerReseau();
