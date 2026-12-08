// Le décor, dessiné sous le graphe sur le calque « decor » : le ciel étoilé et les
// planètes, qui bougent à chaque image, puis les stations (station.js), qui ne bougent
// pas : elles sont dessinées une fois dans un calque gardé en mémoire, et recopiées.

// Prépare un calque pour une image : il prend la taille du plan, en pixels réels de
// l'écran (devicePixelRatio), pour rester net. Renvoie le pinceau, réglé pour qu'on
// dessine ensuite en pixels CSS.
function preparerCalque(calque) {
  const plan = document.getElementById("plan");
  const ratio = window.devicePixelRatio || 1;
  const largeur = Math.round(plan.clientWidth * ratio);
  const hauteur = Math.round(plan.clientHeight * ratio);
  // Changer la taille vide le calque : on ne le fait que si elle a changé.
  if (calque.width !== largeur || calque.height !== hauteur) {
    calque.width = largeur;
    calque.height = hauteur;
  }
  const pinceau = calque.getContext("2d");
  pinceau.setTransform(ratio, 0, 0, ratio, 0, 0);
  pinceau.clearRect(0, 0, plan.clientWidth, plan.clientHeight);
  return pinceau;
}

// Règle le pinceau pour dessiner en unités du plan (les positions des fichiers) : il
// suit le zoom et le déplacement de la vue de Cytoscape.
function poserLeRepere(pinceau) {
  const ratio = window.devicePixelRatio || 1;
  const zoom = cy.zoom();
  const decalage = cy.pan();
  pinceau.setTransform(ratio * zoom, 0, 0, ratio * zoom, ratio * decalage.x, ratio * decalage.y);
}

// Une taille en pixels d'écran, convertie en unités du plan : pour les étiquettes et
// les pictogrammes, qui gardent la même taille à l'écran quel que soit le zoom.
function pixels(taille) {
  return taille / cy.zoom();
}

// ---- Le ciel ---------------------------------------------------------------------------

// Les étoiles, tirées au hasard une fois pour toutes. x et y sont entre 0 et 1 (une
// part de la largeur et de la hauteur) ; « profondeur » dit à quelle vitesse l'étoile
// suit le plan quand on le déplace (parallaxe : les plus lointaines bougent moins).
const ETOILES = [];
for (let i = 0; i < 260; i++) {
  ETOILES.push({
    x: Math.random(),
    y: Math.random(),
    rayon: 0.5 + Math.random() * 1.3,
    profondeur: 0.04 + Math.random() * 0.12,
    phase: Math.random() * 2 * Math.PI,
    rythme: 0.5 + Math.random() * 1.5
  });
}

// Une étoile filante en cours, ou null. Elle part toutes les 9 à 16 secondes.
const filante = {etoile: null, prochaine: 4000};

// Ramène une valeur entre 0 et `limite`, en repartant de l'autre bord : une étoile qui
// sort à droite revient à gauche.
function enBoucle(valeur, limite) {
  return ((valeur % limite) + limite) % limite;
}

// Dessine les étoiles, décalées selon le déplacement du plan, et qui scintillent.
function dessinerEtoiles(pinceau, largeur, hauteur, temps) {
  const decalage = cy.pan();
  pinceau.fillStyle = COULEURS.texte;
  for (const etoile of ETOILES) {
    const x = enBoucle(etoile.x * largeur + decalage.x * etoile.profondeur, largeur);
    const y = enBoucle(etoile.y * hauteur + decalage.y * etoile.profondeur, hauteur);
    let eclat = 0.55;
    if (!MOUVEMENT_REDUIT) {
      eclat = 0.45 + 0.4 * Math.sin(temps / 1000 * etoile.rythme + etoile.phase);
    }
    pinceau.globalAlpha = Math.max(0.1, eclat);
    pinceau.beginPath();
    pinceau.arc(x, y, etoile.rayon, 0, 2 * Math.PI);
    pinceau.fill();
  }
  pinceau.globalAlpha = 1;
}

// Une étoile filante de temps en temps : un trait qui file en diagonale et s'efface.
function dessinerFilante(pinceau, largeur, hauteur, temps) {
  if (MOUVEMENT_REDUIT) {
    return;
  }
  if (filante.etoile === null && temps > filante.prochaine) {
    filante.etoile = {x: Math.random() * largeur * 0.7, y: Math.random() * hauteur * 0.4, debut: temps};
  }
  if (filante.etoile === null) {
    return;
  }
  const part = (temps - filante.etoile.debut) / 900;
  if (part >= 1) {
    filante.etoile = null;
    filante.prochaine = temps + 9000 + Math.random() * 7000;
    return;
  }
  const x = filante.etoile.x + part * 260;
  const y = filante.etoile.y + part * 110;
  const trainee = pinceau.createLinearGradient(x - 90, y - 38, x, y);
  trainee.addColorStop(0, "rgba(244, 242, 255, 0)");
  trainee.addColorStop(1, "rgba(244, 242, 255, " + (1 - part) + ")");
  pinceau.strokeStyle = trainee;
  pinceau.lineWidth = 2;
  pinceau.lineCap = "round";
  pinceau.beginPath();
  pinceau.moveTo(x - 90, y - 38);
  pinceau.lineTo(x, y);
  pinceau.stroke();
}

// Une planète à deux tons : un disque de base, et un disque d'ombre décalé, coupé au
// bord du premier. Avec un anneau si on le demande.
function dessinerPlanete(pinceau, x, y, rayon, base, ombre, anneau) {
  pinceau.save();
  pinceau.beginPath();
  pinceau.arc(x, y, rayon, 0, 2 * Math.PI);
  pinceau.fillStyle = base;
  pinceau.fill();
  pinceau.clip();
  pinceau.beginPath();
  pinceau.arc(x + rayon * 0.35, y + rayon * 0.3, rayon, 0, 2 * Math.PI);
  pinceau.fillStyle = ombre;
  pinceau.fill();
  pinceau.restore();
  if (anneau) {
    pinceau.save();
    pinceau.translate(x, y);
    pinceau.rotate(-0.25);
    pinceau.strokeStyle = COULEURS.panneau;
    pinceau.globalAlpha = 0.55;
    pinceau.lineWidth = Math.max(2, rayon * 0.05);
    pinceau.beginPath();
    pinceau.ellipse(0, 0, rayon * 1.5, rayon * 0.24, 0, 0, 2 * Math.PI);
    pinceau.stroke();
    pinceau.restore();
  }
}

// Trois planètes au loin, qui suivent à peine le plan et flottent doucement.
function dessinerPlanetes(pinceau, largeur, hauteur, temps) {
  const decalage = cy.pan();
  let flotte = 0;
  if (!MOUVEMENT_REDUIT) {
    flotte = Math.sin(temps / 3000) * 6;
  }
  const dx = decalage.x * 0.03;
  const dy = decalage.y * 0.03;
  dessinerPlanete(pinceau, largeur * 0.92 + dx, hauteur * 0.9 + dy + flotte,
    hauteur * 0.32, "#2A2380", "#211B68", true);
  dessinerPlanete(pinceau, largeur * 0.06 + dx, hauteur * 0.12 + dy - flotte,
    hauteur * 0.07, "#5B43D6", "#4632B0", false);
  dessinerPlanete(pinceau, largeur * 0.55 + dx, hauteur * 0.06 + dy + flotte * 0.5,
    hauteur * 0.025, "#3A32A8", "#2F2890", false);
}

// ---- Le calque fixe des stations ------------------------------------------------------

// Les stations sont dessinées dans ce calque, hors de l'écran, seulement quand il est
// « sale » : au chargement, quand la vue bouge (zoom, déplacement), quand un nœud est
// déplacé, quand la fenêtre change de taille, ou quand la recherche estompe d'autres
// éléments. Le reste du temps, il est seulement recopié : c'est bien plus rapide.
// « estompes » : les éléments pâles au dernier dessin.
const calqueFixe = {toile: document.createElement("canvas"), sale: true, estompes: new Set()};

// Demande un nouveau dessin des stations à la prochaine image.
function salirLeDecor() {
  calqueFixe.sale = true;
}

// Un élément change de classes : le calque fixe n'est à refaire que s'il passe de net à
// pâle ou l'inverse (les couleurs d'occupation sont dessinées ailleurs, à chaque image).
function verifierLEstompe(evenement) {
  const element = evenement.target;
  if (estEstompe(element) !== calqueFixe.estompes.has(element.id())) {
    salirLeDecor();
  }
}

// Redessine les stations dans le calque fixe.
function redessinerLeCalqueFixe() {
  const pinceau = preparerCalque(calqueFixe.toile);
  poserLeRepere(pinceau);
  dessinerLesStations(pinceau);
  calqueFixe.estompes = new Set();
  for (const element of cy.elements()) {
    if (estEstompe(element)) {
      calqueFixe.estompes.add(element.id());
    }
  }
  calqueFixe.sale = false;
}

// ---- Une image du décor ----------------------------------------------------------------

function dessinerDecor(temps) {
  const plan = document.getElementById("plan");
  const largeur = plan.clientWidth;
  const hauteur = plan.clientHeight;
  const pinceau = preparerCalque(document.getElementById("decor"));

  dessinerEtoiles(pinceau, largeur, hauteur, temps);
  dessinerFilante(pinceau, largeur, hauteur, temps);
  dessinerPlanetes(pinceau, largeur, hauteur, temps);

  if (calqueFixe.sale) {
    redessinerLeCalqueFixe();
  }
  pinceau.drawImage(calqueFixe.toile, 0, 0, largeur, hauteur);
}
