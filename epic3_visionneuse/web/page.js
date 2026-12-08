// La page : crée le graphe, relie chaque bouton à sa fonction, gère les tiroirs, les
// onglets, les raccourcis clavier et le mode présentation, puis lance la boucle
// d'animation.
// Chargé en dernier : il utilise les fonctions de tous les autres fichiers.

const cy = cytoscape({
  container: document.getElementById("graphe"),
  style: STYLE,
  layout: {name: "preset"},
  minZoom: 0.2,
  maxZoom: 6
});

// Remplace tout le dessin par le réseau reçu, crée les boutons de la caméra, puis
// montre la vue d'ensemble.
function dessiner(reseau) {
  cy.elements().remove();
  cy.add(creerElements(reseau));
  creerBoutonsDeCamera();
  cadrer(false);
  salirLeDecor();
  // Après un rechargement, la recherche en cours s'applique au nouveau dessin.
  appliquerFiltres();
  // Les résultats des outils et de la simulation portaient sur l'ancien dessin : on les
  // efface.
  effacerNavigation();
  effacerChemin();
  effacerEvacuation();
  effacerSimulation();
}

// Demande le réseau au serveur, qui relit les fichiers JSON à chaque fois : sert à
// l'ouverture de la page et au bouton « Recharger les fichiers ».
async function chargerReseau() {
  const reponse = await fetch("/api/reseau");
  dessiner(await reponse.json());
}

// ---- Les onglets de la barre latérale ----------------------------------------------------

const ONGLETS = ["demo", "incendie", "outils"];

// Montre le panneau d'un onglet et cache les autres.
function choisirOnglet(nom) {
  for (const autre of ONGLETS) {
    const onglet = document.getElementById("onglet-" + autre);
    const choisi = autre === nom;
    onglet.setAttribute("aria-selected", String(choisi));
    // Seul l'onglet choisi est atteint par Tab ; les flèches passent aux autres.
    onglet.tabIndex = choisi ? 0 : -1;
    document.getElementById("panneau-" + autre).hidden = !choisi;
  }
}

// Flèches gauche et droite dans la rangée d'onglets : passe à l'onglet voisin.
function naviguerOnglets(evenement) {
  if (evenement.key !== "ArrowLeft" && evenement.key !== "ArrowRight") {
    return;
  }
  // On part de l'onglet qui a le focus clavier.
  let rang = 0;
  for (let i = 0; i < ONGLETS.length; i++) {
    if (evenement.target.id === "onglet-" + ONGLETS[i]) {
      rang = i;
    }
  }
  if (evenement.key === "ArrowRight") {
    rang = (rang + 1) % ONGLETS.length;
  } else {
    rang = (rang + ONGLETS.length - 1) % ONGLETS.length;
  }
  choisirOnglet(ONGLETS[rang]);
  document.getElementById("onglet-" + ONGLETS[rang]).focus();
  // La touche a servi aux onglets : elle ne joue pas un pas en plus.
  evenement.stopPropagation();
}

// ---- Les tiroirs ----------------------------------------------------------------------

// Ouvre ou ferme un tiroir (réglages, légende, courbe) depuis son bouton.
function basculerTiroir(bouton) {
  const tiroir = document.getElementById(bouton.getAttribute("aria-controls"));
  tiroir.hidden = !tiroir.hidden;
  bouton.setAttribute("aria-expanded", String(!tiroir.hidden));
  // La courbe ne se dessine qu'à la taille de son tiroir ouvert.
  if (!tiroir.hidden) {
    dessinerCourbe();
  }
}

// ---- Le mode présentation -----------------------------------------------------------------

// Ferme les tiroirs et agrandit indicateurs, boutons et légende (lisibles de loin sur
// un vidéoprojecteur). Les étiquettes du plan gardent leur taille à l'écran.
function basculerPresentation() {
  const racine = document.documentElement;
  racine.classList.toggle("presentation");
  const actif = racine.classList.contains("presentation");
  document.getElementById("mode-presentation").setAttribute("aria-pressed", String(actif));
  if (actif) {
    for (const bouton of document.querySelectorAll("[aria-expanded='true']")) {
      basculerTiroir(bouton);
    }
  }
  dessinerCourbe();
}

// ---- Les raccourcis clavier ---------------------------------------------------------------

// Vrai si la touche est tapée dans un champ, une liste ou sur un bouton : elle lui revient,
// pas aux raccourcis (Espace sur un bouton l'active déjà).
function toucheReservee(cible) {
  const nom = cible.tagName;
  return nom === "INPUT" || nom === "SELECT" || nom === "TEXTAREA" || nom === "BUTTON"
    || nom === "SUMMARY";
}

// Espace = lecture / pause, → = 1 pas, R = recommencer, F = allumer un feu,
// P = mode présentation, 1 à 3 = entrer dans une station, Échap = annuler le choix du
// feu, sinon revenir à la vue d'ensemble.
function raccourci(evenement) {
  if (evenement.key === "Escape") {
    if (incendie.choixDuNoeud) {
      annulerLeChoixDuFeu();
    } else {
      cadrer(true);
    }
    return;
  }
  if (toucheReservee(evenement.target) || evenement.ctrlKey || evenement.metaKey || evenement.altKey) {
    return;
  }
  const touche = evenement.key.toLowerCase();
  if (touche === " ") {
    evenement.preventDefault();
    basculerLecture();
  } else if (touche === "arrowright") {
    jouerUnPas();
  } else if (touche === "r") {
    recommencer();
  } else if (touche === "f" && !document.getElementById("inc-allumer").disabled) {
    choisirLeFeu();
  } else if (touche === "p") {
    basculerPresentation();
  } else if (touche >= "1" && touche <= "9") {
    entrerParLeClavier(Number(touche));
  }
}

// ---- La boucle d'animation ----------------------------------------------------------------

// Une image : le décor sous le graphe, le calque animé au-dessus, et les nombres des
// indicateurs. Le navigateur la rappelle environ 60 fois par seconde. L'image suivante
// est demandée d'abord : une erreur dans le dessin n'arrête pas l'animation.
function image(temps) {
  requestAnimationFrame(image);
  dessinerDecor(temps);
  dessinerAgents(temps);
  animerIndicateurs();
}

// ---- Les liens entre la page et les fonctions ------------------------------------------

// L'infobulle suit la souris tant qu'elle est sur un nœud ou une arête.
cy.on("mouseover mousemove", "node, edge", afficherInfobulle);
cy.on("mouseout", "node, edge", cacherInfobulle);
// Cytoscape ne prévient pas quand la souris quitte le graphe directement depuis un élément.
document.getElementById("graphe").addEventListener("mouseleave", cacherInfobulle);
// Les visiteurs et le décor suivent les nœuds déplacés à la souris (déplacer une
// station déplace ses nœuds).
cy.on("position", "node", suivreLesNoeuds);
cy.on("position", "node", salirLeDecor);
// Le calque fixe des stations est à refaire quand la vue bouge, ou quand la recherche
// estompe d'autres éléments (decor.js).
cy.on("viewport", salirLeDecor);
cy.on("class", "*", verifierLEstompe);
// La caméra : double-clic pour entrer dans une station ; la fenêtre change de taille.
cy.on("dbltap", entrerAuDoubleClic);
window.addEventListener("resize", function () {
  recadrer();
  salirLeDecor();
  dessinerCourbe();
});

// Choix du feu : le nœud survolé s'entoure d'orange.
cy.on("mouseover", "node", viserUnNoeud);
cy.on("mouseout", "node", quitterUnNoeud);

// Tiroirs, onglets et mode présentation.
for (const id of ["ouvrir-outils", "ouvrir-legende", "ouvrir-courbe"]) {
  document.getElementById(id).addEventListener("click", function (evenement) {
    basculerTiroir(evenement.currentTarget);
  });
}
for (const nom of ONGLETS) {
  document.getElementById("onglet-" + nom).addEventListener("click", function () {
    choisirOnglet(nom);
  });
}
document.querySelector(".onglets").addEventListener("keydown", naviguerOnglets);
document.getElementById("mode-presentation").addEventListener("click", basculerPresentation);
document.addEventListener("keydown", raccourci);

// Outils : recherche.
document.getElementById("recharger").addEventListener("click", chargerReseau);
document.getElementById("filtre-id").addEventListener("input", appliquerFiltres);
document.getElementById("filtre-type").addEventListener("change", appliquerFiltres);
document.getElementById("filtre-capteur").addEventListener("change", appliquerFiltres);
document.getElementById("filtre-pmr").addEventListener("change", appliquerFiltres);
document.getElementById("tout-afficher").addEventListener("click", toutAfficher);
// Entrée dans le champ de recherche ne doit pas recharger la page.
document.getElementById("filtres").addEventListener("submit", empecherEnvoi);
// Outils : navigation.py.
document.getElementById("nav-lancer").addEventListener("click", lancerNavigation);
document.getElementById("nav-effacer").addEventListener("click", effacerNavigation);
cy.on("tap", "node", montrerVoisins);
// Outils : chemins.py.
document.getElementById("chemin-lancer").addEventListener("click", lancerChemin);
document.getElementById("chemin-effacer").addEventListener("click", effacerChemin);
document.getElementById("chemin-critere").addEventListener("change", changerCritere);
// Outils : chemins.py, évacuation.
document.getElementById("evac-lancer").addEventListener("click", lancerEvacuation);
document.getElementById("evac-effacer").addEventListener("click", effacerEvacuation);
cy.on("tap", "node", montrerEvacuation);

// Barre de lecture.
document.getElementById("sim-lecture").addEventListener("click", basculerLecture);
document.getElementById("sim-pas").addEventListener("click", jouerUnPas);
document.getElementById("sim-recommencer").addEventListener("click", recommencer);
document.getElementById("sim-arrivees").addEventListener("input", afficherAffluence);
document.getElementById("sim-arrivees").addEventListener("change", changerAffluence);
document.getElementById("sim-vitesse").addEventListener("change", changerVitesse);
// Incendie.
document.getElementById("inc-allumer").addEventListener("click", choisirLeFeu);
cy.on("tap", "node", allumerAuClic);

chargerReglagesDuFeu();
// Après F5, le navigateur peut remettre le curseur à sa dernière position : le texte
// à côté de lui doit dire la même valeur.
afficherAffluence();
chargerReseau();
requestAnimationFrame(image);
