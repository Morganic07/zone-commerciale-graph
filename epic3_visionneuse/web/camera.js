// La caméra : la vue d'ensemble, l'entrée dans une station (bouton, double-clic ou
// touches 1 à 3) avec un mouvement animé, et le niveau de détail du dessin selon le
// zoom (zoom sémantique). La molette et le glisser sont ceux de Cytoscape.

// « station » : la station regardée de près, "" pour la vue d'ensemble.
// « alarmeVue » : vrai une fois l'alarme de la simulation en cours remarquée.
const camera = {station: "", alarmeVue: false};

// Le niveau de détail selon le zoom : 0 de très loin (pièces, couloirs, coques),
// 1 de loin (plus le mobilier et les hublots), 2 de près (plus les rivets et les câbles).
function niveauDeDetail() {
  const zoom = cy.zoom();
  if (zoom < 0.5) {
    return 0;
  }
  if (zoom < 1.6) {
    return 1;
  }
  return 2;
}

// La place prise à l'écran par les éléments qui flottent sur le plan, en pixels : la
// vue cadre les stations dans ce qui reste.
const BORDS_LIBRES = {haut: 64, bas: 80, cote: 16};

// La boîte à montrer pour des stations : leurs coques, avec les panneaux solaires
// au-dessus et au-dessous (station.js), et l'antenne.
function boiteDesStations(stations) {
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const station of stations) {
    const boite = boiteDeLaCoque(station);
    x1 = Math.min(x1, boite.x);
    const panneau = PANNEAU_SOLAIRE.hauteur + PANNEAU_SOLAIRE.ecart + 6;
    y1 = Math.min(y1, boite.y - panneau);
    x2 = Math.max(x2, boite.x + boite.largeur);
    y2 = Math.max(y2, boite.y + boite.hauteur + panneau);
  }
  return {x1: x1, y1: y1, x2: x2, y2: y2};
}

// Cadre la vue sur une boîte du plan, au milieu de la place libre. `anime` : la caméra
// glisse en 600 ms au lieu de sauter.
function viserLaBoite(boite, anime) {
  const graphe = document.getElementById("graphe");
  const largeurLibre = graphe.clientWidth - 2 * BORDS_LIBRES.cote;
  const hauteurLibre = graphe.clientHeight - BORDS_LIBRES.haut - BORDS_LIBRES.bas;
  const zoom = Math.min(largeurLibre / (boite.x2 - boite.x1), hauteurLibre / (boite.y2 - boite.y1));
  const pan = {
    x: BORDS_LIBRES.cote + largeurLibre / 2 - (boite.x1 + boite.x2) / 2 * zoom,
    y: BORDS_LIBRES.haut + hauteurLibre / 2 - (boite.y1 + boite.y2) / 2 * zoom
  };
  cy.stop();
  if (anime && !MOUVEMENT_REDUIT) {
    cy.animate({zoom: zoom, pan: pan}, {duration: 600, easing: "ease-in-out-cubic"});
  } else {
    cy.zoom(zoom);
    cy.pan(pan);
  }
}

// Montre que le bouton de la vue choisie est enfoncé.
function marquerLaVue() {
  for (const bouton of document.querySelectorAll(".camera button")) {
    bouton.setAttribute("aria-pressed", String(bouton.dataset.station === camera.station));
  }
}

// Vue d'ensemble : tout le réseau. Sans animation au chargement (`anime` faux).
function cadrer(anime) {
  camera.station = "";
  if (cy.nodes(".station").length > 0) {
    viserLaBoite(boiteDesStations(cy.nodes(".station")), anime);
  }
  marquerLaVue();
}

// Entre dans une station : la caméra glisse jusqu'à elle.
function entrerDansLaStation(id, anime) {
  const station = cy.getElementById(id);
  if (station.length === 0) {
    return;
  }
  camera.station = id;
  viserLaBoite(boiteDesStations(station), anime);
  marquerLaVue();
}

// Double-clic sur un élément d'une station : on y entre. Sur le vide : vue d'ensemble.
function entrerAuDoubleClic(evenement) {
  if (evenement.target === cy) {
    cadrer(true);
    return;
  }
  let station = evenement.target;
  if (station.isEdge()) {
    station = station.source();
  }
  if (!station.hasClass("station")) {
    station = station.parent();
  }
  entrerDansLaStation(station.id(), true);
}

// La fenêtre change de taille : on garde la même vue, recadrée.
function recadrer() {
  if (camera.station === "") {
    cadrer(false);
  } else {
    entrerDansLaStation(camera.station, false);
  }
}

// Crée les boutons de la caméra, en bas à gauche : « Vue d'ensemble », puis un bouton
// par station du réseau.
function creerBoutonsDeCamera() {
  const groupe = document.getElementById("camera");
  groupe.replaceChildren();
  const ensemble = document.createElement("button");
  ensemble.type = "button";
  ensemble.className = "pilule";
  ensemble.dataset.station = "";
  ensemble.textContent = "Vue d'ensemble";
  ensemble.addEventListener("click", function () {
    cadrer(true);
  });
  groupe.append(ensemble);
  let rang = 1;
  for (const station of cy.nodes(".station")) {
    const bouton = document.createElement("button");
    bouton.type = "button";
    bouton.className = "pilule";
    bouton.dataset.station = station.id();
    bouton.textContent = station.id();
    bouton.title = "Entrer dans la station " + station.id() + " (touche " + rang + ")";
    bouton.setAttribute("aria-label", "Entrer dans la station " + station.id());
    bouton.addEventListener("click", function () {
      entrerDansLaStation(station.id(), true);
    });
    groupe.append(bouton);
    rang = rang + 1;
  }
  marquerLaVue();
}

// Touches 1, 2, 3… : entre dans la station de ce rang.
function entrerParLeClavier(chiffre) {
  const stations = cy.nodes(".station");
  if (chiffre >= 1 && chiffre <= stations.length) {
    entrerDansLaStation(stations[chiffre - 1].id(), true);
  }
}

// À l'alarme, si la case « Cadrer la station en feu » est cochée, la caméra y entre
// (une seule fois par simulation).
function suivreLAlarme(resultat) {
  const alarme = Boolean(resultat.incendie && resultat.incendie.alarme);
  if (alarme && !camera.alarmeVue && document.getElementById("cadrer-alarme").checked) {
    entrerDansLaStation(stationDuNoeud(resultat.incendie.en_feu), true);
  }
  camera.alarmeVue = alarme;
}
