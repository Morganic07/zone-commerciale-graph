// Les visiteurs : leur place sur le plan (dans la grille d'une pièce, dans un couloir,
// dans une file d'attente), leur glissement d'un pas à l'autre, et leur dessin : de
// petits astronautes qui marchent, ou assis dans un fauteuil roulant. Ils sont dessinés
// sur le calque « agents » (au-dessus du graphe) par marques.js, à chaque image.

// Écart entre deux agents qui font la queue, en unités du plan.
const ECART_DANS_LA_QUEUE = 6;

// Les mouvements en cours. « agents » : pour chaque agent (rangé sous sa clé), sa
// position de départ, sa position d'arrivée et de quoi le dessiner. « debut » et
// « duree » (en millisecondes) : le glissement du départ vers l'arrivée. « lineaire » :
// vrai pendant la lecture, où la marche doit garder une vitesse constante.
const mouvements = {agents: new Map(), debut: 0, duree: 0, lineaire: false};

// Les petites animations de départ : un visiteur sauvé par un sas, ou piégé.
const effets = [];

// Les flèches d'évacuation de la station en feu (« suivants » : nœud → nœud suivant vers
// le sas le plus proche) et ses nœuds piégés. Remplis par simulation.js.
const evacuationAffichee = {suivants: null, pieges: [], cle: null};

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

// La place d'un visiteur dans une pièce : les places forment une grille qui remplit le
// sol, avec autant de places que la capacité (la pièce est à sa taille : dessin.js).
// `rang` : 0 pour le premier visiteur de la pièce, 1 pour le deuxième…
function placeDansLaPiece(noeud, rang) {
  const sol = solDeLaPiece(noeud);
  const capacite = noeud.data("capacite");
  const marge = 5;
  // En haut, on laisse la place des hublots.
  const largeur = sol.largeur - 2 * marge;
  const hauteur = sol.hauteur - 2 * marge - 6;
  const colonnes = Math.max(1, Math.round(Math.sqrt(capacite * largeur / hauteur)));
  const rangees = Math.ceil(capacite / colonnes);
  const colonne = rang % colonnes;
  const rangee = Math.floor(rang / colonnes) % rangees;
  return {
    x: sol.x + marge + (colonne + 0.5) * largeur / colonnes,
    y: sol.y + marge + 6 + (rangee + 0.5) * hauteur / rangees
  };
}

// La place d'un visiteur dans un moyeu ou un sas, qui sont ronds : une spirale de
// tournesol (angle d'or, 2,4 radians), qui remplit le disque sans trou.
function placeDansLeDisque(noeud, rang) {
  const centre = noeud.position();
  let rayon = RAYON_DU_CARREFOUR;
  if (noeud.data("type") === "sas") {
    rayon = RAYON_DU_SAS;
  }
  const distance = rayon * 0.62 * Math.sqrt((rang % noeud.data("capacite") + 0.5) / noeud.data("capacite"));
  return {x: centre.x + distance * Math.cos(rang * 2.4), y: centre.y + distance * Math.sin(rang * 2.4)};
}

// Un point d'un passage (couloir ou tunnel), entre ses deux bouts : `part` vaut 0 au
// départ, 1 à l'arrivée. `voie` décale les visiteurs sur le côté : un couloir de
// capacité 2 a deux files côte à côte.
function pointDuPassage(depart, arrivee, part, voie) {
  const a = cy.getElementById(depart);
  const b = cy.getElementById(arrivee);
  const arete = a.edgesWith(b);
  let x1 = a.position("x");
  let y1 = a.position("y");
  let x2 = b.position("x");
  let y2 = b.position("y");
  let largeur = LARGEUR_DU_TUNNEL;
  if (arete.length > 0 && arete.hasClass("arete")) {
    // Dans un couloir, on marche d'une écoutille à l'autre.
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const ra = rayonDuNoeud(a, angle);
    const rb = rayonDuNoeud(b, angle);
    x1 = x1 + Math.cos(angle) * ra;
    y1 = y1 + Math.sin(angle) * ra;
    x2 = x2 - Math.cos(angle) * rb;
    y2 = y2 - Math.sin(angle) * rb;
    largeur = arete.data("largeur");
  }
  const longueur = Math.max(1, Math.hypot(x2 - x1, y2 - y1));
  // Le décalage sur le côté, perpendiculaire au passage.
  let cote = 0;
  if (largeur > 20) {
    cote = voie * largeur * 0.22;
  }
  return {
    x: x1 + (x2 - x1) * part - (y2 - y1) / longueur * cote,
    y: y1 + (y2 - y1) * part + (x2 - x1) / longueur * cote,
    longueur: longueur
  };
}

// La voie d'un visiteur dans un couloir à deux files : -1 ou 1, selon sa clé.
function voieDe(cle) {
  if (typeof cle === "number" && cle % 2 === 0) {
    return -1;
  }
  return 1;
}

// Calcule, pour chaque agent reçu du serveur, sa position sur le plan, et la clé qui le
// suit d'un pas à l'autre (son numéro ; à défaut, son rang dans la liste).
function placerAgents(agents) {
  const rangs = {};
  const places = [];

  for (let i = 0; i < agents.length; i++) {
    const agent = agents[i];
    let cle = "rang " + i;
    if (agent.numero !== undefined) {
      cle = agent.numero;
    }
    let place;

    if (agent.etat === "noeud") {
      // Dans un nœud : dans la grille d'une pièce, ou la spirale d'un moyeu ou d'un sas.
      const noeud = cy.getElementById(agent.noeud);
      const rang = prendreRang(rangs, agent.noeud);
      if (noeud.data("type") === "module") {
        place = placeDansLaPiece(noeud, rang);
      } else {
        place = placeDansLeDisque(noeud, rang);
      }
    } else if (agent.etat === "arete") {
      // Dans un passage : entre ses deux bouts, selon la part déjà parcourue.
      place = pointDuPassage(agent.noeud, agent.suivant, agent.avance, voieDe(cle));
    } else if (agent.noeud === "") {
      // En attente devant son premier sas : une file dehors, 8 par rangée, qui part du
      // sas vers l'extérieur de la station.
      const sas = cy.getElementById(agent.suivant);
      const rang = prendreRang(rangs, "devant " + agent.suivant);
      const dehors = directionDeLExterieur(sas);
      const distance = RAYON_DU_SAS + 12 + (rang % 8) * ECART_DANS_LA_QUEUE;
      const cote = (Math.floor(rang / 8) - 1) * ECART_DANS_LA_QUEUE;
      place = {
        x: sas.position("x") + Math.cos(dehors) * distance - Math.sin(dehors) * cote,
        y: sas.position("y") + Math.sin(dehors) * distance + Math.cos(dehors) * cote
      };
    } else {
      // En attente au bout d'un passage : la file remonte le passage depuis le nœud
      // suivant. Plus longue que lui, les derniers s'entassent au départ.
      const rang = prendreRang(rangs, agent.noeud + " vers " + agent.suivant);
      const passage = pointDuPassage(agent.noeud, agent.suivant, 1, 0);
      const part = Math.max(0, 1 - (6 + rang * ECART_DANS_LA_QUEUE) / passage.longueur);
      place = pointDuPassage(agent.noeud, agent.suivant, part, voieDe(cle));
    }

    places.push({
      cle: cle, x: place.x, y: place.y, pmr: agent.pmr, evacue: agent.evacue,
      suivant: agent.suivant, suivi: agent.numero !== undefined, marche: agent.etat === "arete"
    });
  }
  return places;
}

// Avancement du glissement en cours, entre 0 et 1. En lecture, il est linéaire (une
// marche régulière) ; pour un pas joué seul, il ralentit en arrivant (ease-out).
function avancement(temps) {
  if (mouvements.duree <= 0) {
    return 1;
  }
  const part = Math.min(1, Math.max(0, (temps - mouvements.debut) / mouvements.duree));
  if (mouvements.lineaire) {
    return part;
  }
  return 1 - Math.pow(1 - part, 3);
}

// La position d'un agent à l'instant donné, sur le plan.
function positionAuTemps(agent, temps) {
  const part = avancement(temps);
  return {
    x: agent.depart.x + (agent.arrivee.x - agent.depart.x) * part,
    y: agent.depart.y + (agent.arrivee.y - agent.depart.y) * part
  };
}

// Le type d'un nœud (« sas », « carrefour » ou « module »), "" s'il n'existe pas.
function typeDuNoeud(id) {
  const noeud = cy.getElementById(id);
  if (noeud.length === 0) {
    return "";
  }
  return noeud.data("type");
}

// Reçoit les agents d'un nouveau pas : chacun part de là où il est dessiné maintenant
// et glisse vers sa nouvelle place pendant `duree` millisecondes. Un agent qui
// disparaît pendant l'évacuation laisse une petite animation : sauvé s'il allait vers
// un sas, piégé sinon.
function recevoirAgents(agents, duree, lineaire) {
  lecture.agents = agents;
  const maintenant = performance.now();
  const places = placerAgents(agents);
  const nouveaux = new Map();

  for (const place of places) {
    const ancien = mouvements.agents.get(place.cle);
    let depart = {x: place.x, y: place.y};
    let naissance = maintenant;
    // La phase du pas : tous ne marchent pas au même rythme.
    let phase = Math.random() * 2 * Math.PI;
    if (ancien !== undefined) {
      depart = positionAuTemps(ancien, maintenant);
      naissance = ancien.naissance;
      phase = ancien.phase;
    }
    nouveaux.set(place.cle, {
      depart: depart, arrivee: {x: place.x, y: place.y}, naissance: naissance,
      pmr: place.pmr, evacue: place.evacue, suivant: place.suivant, suivi: place.suivi,
      marche: place.marche, phase: phase
    });
  }

  for (const [cle, ancien] of mouvements.agents) {
    if (nouveaux.has(cle) || !ancien.suivi || !ancien.evacue) {
      continue;
    }
    let genre = "piege";
    if (typeDuNoeud(ancien.suivant) === "sas") {
      genre = "sauve";
    }
    const position = positionAuTemps(ancien, maintenant);
    effets.push({x: position.x, y: position.y, genre: genre, debut: maintenant});
  }

  mouvements.agents = nouveaux;
  mouvements.debut = maintenant;
  mouvements.duree = MOUVEMENT_REDUIT ? 0 : duree;
  mouvements.lineaire = lineaire;
}

// Un nœud a bougé (déplacé à la souris, seul ou avec sa station) : les agents sont
// replacés tout de suite à partir des nouvelles positions.
function suivreLesNoeuds() {
  if (lecture.agents.length === 0) {
    return;
  }
  const places = placerAgents(lecture.agents);
  for (const place of places) {
    const agent = mouvements.agents.get(place.cle);
    if (agent !== undefined) {
      agent.depart = {x: place.x, y: place.y};
      agent.arrivee = {x: place.x, y: place.y};
    }
  }
}

// Efface tous les agents, par exemple quand la simulation est effacée.
function oublierAgents() {
  lecture.agents = [];
  mouvements.agents = new Map();
  effets.length = 0;
  evacuationAffichee.suivants = null;
  evacuationAffichee.pieges = [];
  evacuationAffichee.cle = null;
}

// ---- Les astronautes ----------------------------------------------------------------

// Les silhouettes sont dessinées dans un repère de 12 unités de haut environ, centré
// sur les hanches. `balancement` : l'angle des jambes ; `detail` 0 : de très loin, sans
// jambes ni sac.
function dessinerAstronaute(pinceau, balancement, detail) {
  if (detail >= 1) {
    pinceau.fillStyle = COULEURS.combinaisonOmbre;
    for (const sens of [1, -1]) {
      pinceau.save();
      pinceau.translate(sens * 1.6, 2);
      pinceau.rotate(balancement * sens);
      pinceau.fillRect(-1.4, 0, 2.8, 5.5);
      pinceau.restore();
    }
    pinceau.fillStyle = "#8C84E8";
    pinceau.fillRect(-4.6, -5, 3, 6);
  }
  pinceau.fillStyle = COULEURS.combinaison;
  pinceau.beginPath();
  pinceau.roundRect(-3.4, -5.5, 6.8, 8.5, 3);
  pinceau.arc(0, -8.5, 4, 0, 2 * Math.PI);
  pinceau.fill();
  pinceau.fillStyle = COULEURS.visiere;
  pinceau.beginPath();
  pinceau.ellipse(1, -8.6, 2.6, 1.9, 0, 0, 2 * Math.PI);
  pinceau.fill();
}

// Un visiteur en fauteuil roulant : une grande roue jaune à rayons (`tour` : l'angle
// des rayons), une petite roue avant, le dossier et la personne assise. Une autre
// silhouette qu'un visiteur debout, pas seulement une autre couleur.
function dessinerFauteuil(pinceau, tour) {
  pinceau.strokeStyle = COULEURS.sas;
  pinceau.lineWidth = 1.4;
  pinceau.beginPath();
  pinceau.arc(-1, 2.5, 4.2, 0, 2 * Math.PI);
  for (let k = 0; k < 3; k++) {
    const angle = tour + k * 2.1;
    pinceau.moveTo(-1, 2.5);
    pinceau.lineTo(-1 + Math.cos(angle) * 4, 2.5 + Math.sin(angle) * 4);
  }
  pinceau.stroke();
  pinceau.fillStyle = COULEURS.sas;
  pinceau.beginPath();
  pinceau.arc(5, 5.5, 1.3, 0, 2 * Math.PI);
  pinceau.fill();
  pinceau.fillStyle = "#8C84E8";
  pinceau.fillRect(-4.5, -6, 1.6, 8);
  pinceau.fillRect(-3, 0, 7, 1.6);
  pinceau.fillStyle = COULEURS.combinaison;
  pinceau.beginPath();
  pinceau.roundRect(-3, -6, 5.5, 6.5, 2.4);
  pinceau.rect(1, -0.4, 4.5, 2.2);
  pinceau.arc(0, -9, 3.6, 0, 2 * Math.PI);
  pinceau.fill();
  pinceau.fillStyle = COULEURS.visiere;
  pinceau.beginPath();
  pinceau.ellipse(1, -9.1, 2.3, 1.7, 0, 0, 2 * Math.PI);
  pinceau.fill();
}

// ---- Les lutins ----------------------------------------------------------------------

// Chaque silhouette est dessinée une seule fois dans une petite image (un « lutin »),
// puis recopiée pour chaque visiteur : bien plus rapide que de redessiner 200
// astronautes à chaque image. Les lutins sont refaits quand leur taille à l'écran
// change (zoom). « pixels » : leur hauteur de référence (12 unités) en pixels.
const lutins = {pixels: 0, images: new Map()};

// Le cadre d'un lutin, dans le repère des silhouettes : de -7 à 7 en largeur, de -13 à
// 9 en hauteur.
const CADRE_DU_LUTIN = {gauche: 7, haut: 13, largeur: 14, hauteur: 22};

// Les poses : l'angle des jambes d'un astronaute (à l'arrêt, puis quatre temps de la
// marche), et celui des rayons d'un fauteuil (trois positions suffisent : ses trois
// rayons se ressemblent tous les 120°).
const POSES_DES_JAMBES = [0, -0.45, -0.15, 0.15, 0.45];
const POSES_DES_ROUES = [0, 0.7, 1.4];

// Le lutin d'une silhouette, créé s'il n'existe pas encore. `genre` : « debout » ou
// « fauteuil » ; `pose` : son rang dans les poses ci-dessus.
function lutin(genre, pose, versLaGauche, detail) {
  const cle = genre + pose + versLaGauche + detail;
  if (!lutins.images.has(cle)) {
    const echelle = lutins.pixels / 12;
    const image = document.createElement("canvas");
    image.width = Math.ceil(CADRE_DU_LUTIN.largeur * echelle);
    image.height = Math.ceil(CADRE_DU_LUTIN.hauteur * echelle);
    const pinceau = image.getContext("2d");
    pinceau.scale(echelle, echelle);
    pinceau.translate(CADRE_DU_LUTIN.gauche, CADRE_DU_LUTIN.haut);
    if (versLaGauche) {
      pinceau.scale(-1, 1);
    }
    if (genre === "fauteuil") {
      dessinerFauteuil(pinceau, POSES_DES_ROUES[pose]);
    } else {
      dessinerAstronaute(pinceau, POSES_DES_JAMBES[pose], detail);
    }
    lutins.images.set(cle, image);
  }
  return lutins.images.get(cle);
}

// Prépare les lutins pour la taille des visiteurs à l'écran. La taille est arrondie
// par paliers (un quart d'octave) : un zoom ne refait pas les lutins à chaque image.
function preparerLesLutins(taille) {
  const ratio = window.devicePixelRatio || 1;
  const voulus = taille * cy.zoom() * ratio;
  const palier = Math.pow(2, Math.ceil(Math.log2(voulus) * 4) / 4);
  if (palier !== lutins.pixels) {
    lutins.pixels = palier;
    lutins.images.clear();
  }
}

// La pose d'un visiteur à cet instant : à l'arrêt (0), ou l'un des temps de sa marche.
function poseDuVisiteur(agent, marche, temps) {
  if (!marche || MOUVEMENT_REDUIT) {
    return 0;
  }
  if (agent.pmr) {
    return Math.floor(enBoucle(temps / 120 + agent.phase, POSES_DES_ROUES.length));
  }
  // La jambe va et vient : 1, 2, 3, 4, 3, 2, 1…
  const instant = Math.floor(enBoucle(temps / 70 + agent.phase * 3, 6));
  return [1, 2, 3, 4, 3, 2][instant];
}

// Au-dessus d'une personne qui évacue : une petite flèche cyan, tournée vers où elle va.
function dessinerFlecheDEvacuation(pinceau, x, y, taille, direction) {
  pinceau.save();
  pinceau.translate(x, y - taille * 1.9);
  pinceau.rotate(direction);
  pinceau.fillStyle = COULEURS.tunnel;
  pinceau.beginPath();
  pinceau.moveTo(taille * 0.55, 0);
  pinceau.lineTo(-taille * 0.35, -taille * 0.45);
  pinceau.lineTo(-taille * 0.35, taille * 0.45);
  pinceau.closePath();
  pinceau.fill();
  pinceau.restore();
}

// L'échelle d'un nouvel agent : de 0 à 1 en 350 ms, avec un léger dépassement.
function echelleDeNaissance(agent, temps) {
  if (MOUVEMENT_REDUIT) {
    return 1;
  }
  // L'image peut dater d'un peu avant l'arrivée de l'agent : on ramène entre 0 et 1.
  const part = Math.min(1, Math.max(0, (temps - agent.naissance) / 350));
  // Courbe « ease-out-back » : monte au-delà de 1, puis revient.
  const depassement = 1.7;
  const p = part - 1;
  return Math.max(0, 1 + (depassement + 1) * p * p * p + depassement * p * p);
}

// Dessine tous les visiteurs, à leur place du moment. Un visiteur mesure environ 12
// unités du plan, et jamais moins de 7 pixels à l'écran.
function dessinerLesVisiteurs(pinceau, temps) {
  const tailleDeBase = Math.max(7, pixels(4));
  const part = avancement(temps);
  const detail = Math.min(1, niveauDeDetail());
  preparerLesLutins(tailleDeBase);
  for (const agent of mouvements.agents.values()) {
    const position = positionAuTemps(agent, temps);
    const dx = agent.arrivee.x - agent.depart.x;
    const dy = agent.arrivee.y - agent.depart.y;
    const bouge = part < 1 && Math.hypot(dx, dy) > 1;
    const marche = agent.marche || bouge;
    const taille = tailleDeBase * echelleDeNaissance(agent, temps);
    const genre = agent.pmr ? "fauteuil" : "debout";
    const image = lutin(genre, poseDuVisiteur(agent, marche, temps), dx < 0, detail);
    // Le lutin recopié à la taille du visiteur, centré sur ses hanches.
    const echelle = taille / 12;
    pinceau.drawImage(image, position.x - CADRE_DU_LUTIN.gauche * echelle,
      position.y - CADRE_DU_LUTIN.haut * echelle,
      CADRE_DU_LUTIN.largeur * echelle, CADRE_DU_LUTIN.hauteur * echelle);
    if (agent.evacue) {
      let direction = -Math.PI / 2;
      if (Math.hypot(dx, dy) > 0.5) {
        direction = Math.atan2(dy, dx);
      }
      dessinerFlecheDEvacuation(pinceau, position.x, position.y, taille, direction);
    }
  }
}

// Les animations de départ : un anneau cyan qui s'ouvre (sauvé par un sas), rouge
// (piégé). Elles durent 800 ms, puis sont retirées de la liste.
function dessinerEffets(pinceau, temps) {
  for (let i = effets.length - 1; i >= 0; i--) {
    const effet = effets[i];
    const part = (temps - effet.debut) / 800;
    if (part >= 1 || MOUVEMENT_REDUIT) {
      effets.splice(i, 1);
      continue;
    }
    pinceau.strokeStyle = effet.genre === "sauve" ? COULEURS.tunnel : COULEURS.alarme;
    pinceau.globalAlpha = 1 - part;
    pinceau.lineWidth = pixels(3);
    pinceau.beginPath();
    pinceau.arc(effet.x, effet.y, pixels(4 + 18 * (1 - Math.pow(1 - part, 3))), 0, 2 * Math.PI);
    pinceau.stroke();
  }
  pinceau.globalAlpha = 1;
}
