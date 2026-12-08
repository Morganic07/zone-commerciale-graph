// Les stations vues « de l'intérieur », la partie qui ne bouge pas : la coque, les
// panneaux solaires, l'antenne, les tunnels, les couloirs, les pièces (modules), les
// moyeux (carrefours) et les sas. decor.js les dessine dans son calque fixe, en unités
// du plan. Ce qui change à chaque pas (remplissage, alarme, portes fermées) est dans
// marques.js. Les détails (mobilier, hublots, rivets, câbles) n'apparaissent qu'en
// zoomant (camera.js, niveauDeDetail).

// ---- Petits outils de dessin -------------------------------------------------------------

// Un rectangle arrondi à deux tons : son ombre plate, décalée en bas à droite, puis lui.
function formeDouble(pinceau, x, y, largeur, hauteur, rayon, base, ombre, decalage) {
  pinceau.fillStyle = ombre;
  pinceau.beginPath();
  pinceau.roundRect(x + decalage, y + decalage * 1.3, largeur, hauteur, rayon);
  pinceau.fill();
  pinceau.fillStyle = base;
  pinceau.beginPath();
  pinceau.roundRect(x, y, largeur, hauteur, rayon);
  pinceau.fill();
}

// Un bord lumineux blanc, en haut et à gauche d'une forme : la lumière vient de là.
function bordLumineux(pinceau, x, y, largeur, hauteur, rayon, epaisseur) {
  pinceau.save();
  pinceau.beginPath();
  pinceau.roundRect(x, y, largeur, hauteur, rayon);
  pinceau.clip();
  pinceau.strokeStyle = COULEURS.bordLumineux;
  pinceau.globalAlpha = 0.85 * pinceau.globalAlpha;
  pinceau.lineWidth = epaisseur;
  pinceau.beginPath();
  pinceau.roundRect(x + epaisseur / 2, y + epaisseur / 2, largeur + 40, hauteur + 40, rayon);
  pinceau.stroke();
  pinceau.restore();
}

// Un disque plein.
function disque(pinceau, x, y, rayon, couleur) {
  pinceau.fillStyle = couleur;
  pinceau.beginPath();
  pinceau.arc(x, y, rayon, 0, 2 * Math.PI);
  pinceau.fill();
}

// ---- La coque --------------------------------------------------------------------------

// Marges de la coque autour des pièces : en haut, de la place pour le nom.
const MARGES_DE_LA_COQUE = {haut: 54, cote: 30, bas: 30};

// La boîte de la coque d'une station, en unités du plan : celle de ses nœuds (avec la
// taille de leurs pièces), agrandie de ses marges.
function boiteDeLaCoque(station) {
  const boite = station.children().boundingBox({includeLabels: false, includeOverlays: false});
  return {
    x: boite.x1 - MARGES_DE_LA_COQUE.cote,
    y: boite.y1 - MARGES_DE_LA_COQUE.haut,
    largeur: boite.w + 2 * MARGES_DE_LA_COQUE.cote,
    hauteur: boite.h + MARGES_DE_LA_COQUE.haut + MARGES_DE_LA_COQUE.bas
  };
}

// L'arrondi des coins de la coque.
function arrondiDeLaCoque(boite) {
  return Math.min(boite.largeur, boite.hauteur) * 0.2;
}

// Le nom de la station s'écrit sur la coque, en haut à gauche, assez grand pour se lire
// de loin (au moins 16 pixels à l'écran).
function placeDuNom(station) {
  const boite = boiteDeLaCoque(station);
  const taille = Math.max(26, pixels(16));
  return {x: boite.x + arrondiDeLaCoque(boite) * 0.6, y: boite.y + 14, taille: taille};
}

// Un panneau solaire : une plaque à deux tons, des cellules en grille, un bord lumineux.
function dessinerPanneauSolaire(pinceau, x, y, largeur, hauteur) {
  formeDouble(pinceau, x, y, largeur, hauteur, 5, COULEURS.panneau, COULEURS.panneauOmbre, 5);
  const colonnes = Math.max(3, Math.round(largeur / 26));
  const rangees = 2;
  const marge = 4;
  const largeurCellule = (largeur - marge * (colonnes + 1)) / colonnes;
  const hauteurCellule = (hauteur - marge * (rangees + 1)) / rangees;
  pinceau.fillStyle = "#7C70F0";
  for (let i = 0; i < colonnes; i++) {
    for (let j = 0; j < rangees; j++) {
      pinceau.beginPath();
      pinceau.roundRect(x + marge + i * (largeurCellule + marge),
        y + marge + j * (hauteurCellule + marge), largeurCellule, hauteurCellule, 2);
      pinceau.fill();
    }
  }
  bordLumineux(pinceau, x, y, largeur, hauteur, 5, 2);
}

// La hauteur d'un panneau solaire et son écart à la coque, en unités du plan.
const PANNEAU_SOLAIRE = {hauteur: 34, ecart: 16};

// Deux panneaux solaires, au-dessus et au-dessous de la coque, tenus par un mât (les
// tunnels partent sur les côtés).
function dessinerPanneauxDeLaCoque(pinceau, boite) {
  const largeur = boite.largeur * 0.46;
  const hauteur = PANNEAU_SOLAIRE.hauteur;
  const ecart = PANNEAU_SOLAIRE.ecart;
  const x = boite.x + (boite.largeur - largeur) / 2;
  pinceau.fillStyle = COULEURS.paroiOmbre;
  pinceau.fillRect(boite.x + boite.largeur / 2 - 5, boite.y - ecart, 10, ecart + 4);
  pinceau.fillRect(boite.x + boite.largeur / 2 - 5, boite.y + boite.hauteur - 4, 10, ecart + 4);
  dessinerPanneauSolaire(pinceau, x, boite.y - ecart - hauteur, largeur, hauteur);
  dessinerPanneauSolaire(pinceau, x, boite.y + boite.hauteur + ecart, largeur, hauteur);
}

// Une antenne parabolique sur le haut de la coque (sa lumière clignote : marques.js).
function dessinerAntenne(pinceau, x, y) {
  pinceau.strokeStyle = COULEURS.paroi;
  pinceau.lineWidth = 3;
  pinceau.beginPath();
  pinceau.moveTo(x, y);
  pinceau.lineTo(x, y - 34);
  pinceau.stroke();
  pinceau.fillStyle = COULEURS.bordLumineux;
  pinceau.beginPath();
  pinceau.ellipse(x, y - 36, 12, 5, -0.3, 0, Math.PI);
  pinceau.fill();
}

// La place de la lumière de l'antenne, pour marques.js.
function placeDeLAntenne(station) {
  const boite = boiteDeLaCoque(station);
  return {x: boite.x + boite.largeur * 0.82, y: boite.y + 2};
}

// La coque : panneaux, antenne, ombre plate, corps, bord lumineux, puis le nom.
function dessinerCoque(pinceau, station) {
  const boite = boiteDeLaCoque(station);
  const rayon = arrondiDeLaCoque(boite);
  dessinerPanneauxDeLaCoque(pinceau, boite);
  const antenne = placeDeLAntenne(station);
  dessinerAntenne(pinceau, antenne.x, antenne.y);
  formeDouble(pinceau, boite.x, boite.y, boite.largeur, boite.hauteur, rayon,
    COULEURS.coque, COULEURS.coqueOmbre, 10);
  bordLumineux(pinceau, boite.x, boite.y, boite.largeur, boite.hauteur, rayon, 4);

  const nom = placeDuNom(station);
  pinceau.font = "900 " + nom.taille + "px " + POLICE;
  pinceau.textBaseline = "top";
  pinceau.fillStyle = COULEURS.texte;
  pinceau.fillText(station.data("nom"), nom.x, nom.y);
}

// ---- Les tunnels ---------------------------------------------------------------------

// Un tunnel entre deux stations : un long tube segmenté, cerclé d'anneaux. Il passe sous
// les coques (il est dessiné avant elles). Ses impulsions de lumière : marques.js.
function dessinerTunnel(pinceau, tunnel) {
  const debut = tunnel.source().position();
  const fin = tunnel.target().position();
  const longueur = Math.hypot(fin.x - debut.x, fin.y - debut.y);
  const demi = LARGEUR_DU_TUNNEL / 2;
  pinceau.save();
  pinceau.translate(debut.x, debut.y);
  pinceau.rotate(Math.atan2(fin.y - debut.y, fin.x - debut.x));
  pinceau.fillStyle = COULEURS.lisere;
  pinceau.fillRect(0, -demi + 4, longueur, 2 * demi);
  pinceau.fillStyle = COULEURS.paroiOmbre;
  pinceau.fillRect(0, -demi, longueur, 2 * demi);
  pinceau.fillStyle = "#120E3E";
  pinceau.fillRect(0, -demi * 0.45, longueur, demi * 0.9);
  // Les anneaux, tous les 34 unités.
  pinceau.fillStyle = COULEURS.paroi;
  for (let x = 20; x < longueur - 10; x += 34) {
    pinceau.beginPath();
    pinceau.roundRect(x, -demi - 2, 6, 2 * demi + 4, 2);
    pinceau.fill();
  }
  pinceau.fillStyle = COULEURS.bordLumineux;
  pinceau.globalAlpha = 0.6 * pinceau.globalAlpha;
  pinceau.fillRect(0, -demi, longueur, 1.5);
  pinceau.restore();
}

// ---- Les couloirs ----------------------------------------------------------------------

// Distance du centre d'un nœud à son bord, dans une direction donnée : une pièce est
// un rectangle, un moyeu et un sas sont ronds.
function rayonDuNoeud(noeud, angle) {
  const type = noeud.data("type");
  if (type === "sas") {
    return RAYON_DU_SAS;
  }
  if (type === "carrefour") {
    return RAYON_DU_CARREFOUR;
  }
  const demiLargeur = noeud.data("largeur") / 2;
  const demiHauteur = noeud.data("hauteur") / 2;
  const cosinus = Math.abs(Math.cos(angle));
  const sinus = Math.abs(Math.sin(angle));
  let rayon = Infinity;
  if (cosinus > 0.001) {
    rayon = demiLargeur / cosinus;
  }
  if (sinus > 0.001) {
    rayon = Math.min(rayon, demiHauteur / sinus);
  }
  return rayon;
}

// Les deux bouts d'un couloir, au bord de ses deux nœuds, son angle et sa longueur.
// Sert aussi à marques.js et à agents.js.
function boutsDuCouloir(arete) {
  const a = arete.source();
  const b = arete.target();
  const pa = a.position();
  const pb = b.position();
  const angle = Math.atan2(pb.y - pa.y, pb.x - pa.x);
  const ra = rayonDuNoeud(a, angle);
  const rb = rayonDuNoeud(b, angle);
  return {
    x1: pa.x + Math.cos(angle) * ra, y1: pa.y + Math.sin(angle) * ra,
    x2: pb.x - Math.cos(angle) * rb, y2: pb.y - Math.sin(angle) * rb,
    angle: angle,
    longueur: Math.max(0, Math.hypot(pb.x - pa.x, pb.y - pa.y) - ra - rb)
  };
}

// Une écoutille ouverte : un cadre épais en travers du couloir.
function dessinerEcoutille(pinceau, x, y, angle, largeur) {
  pinceau.save();
  pinceau.translate(x, y);
  pinceau.rotate(angle);
  formeDouble(pinceau, -4, -largeur / 2 - 4, 8, largeur + 8, 3, COULEURS.paroi, COULEURS.lisere, 1.5);
  disque(pinceau, 0, 0, 2, COULEURS.sas);
  pinceau.restore();
}

// Ce qui interdit le couloir aux fauteuils : une échelle, avec des bandes de danger.
function dessinerEchelle(pinceau, longueur, largeur) {
  const debut = longueur * 0.35;
  const fin = longueur * 0.65;
  const demi = largeur * 0.32;
  pinceau.strokeStyle = COULEURS.sas;
  pinceau.lineWidth = 1.6;
  pinceau.beginPath();
  pinceau.moveTo(debut, -demi);
  pinceau.lineTo(fin, -demi);
  pinceau.moveTo(debut, demi);
  pinceau.lineTo(fin, demi);
  for (let x = debut; x <= fin; x += 5) {
    pinceau.moveTo(x, -demi);
    pinceau.lineTo(x, demi);
  }
  pinceau.stroke();
}

// Des câbles le long de la paroi, en légère vague (détail de près).
function dessinerCables(pinceau, longueur, largeur) {
  pinceau.strokeStyle = COULEURS.panneauOmbre;
  pinceau.lineWidth = 0.9;
  for (const decalage of [-0.36, -0.28]) {
    pinceau.beginPath();
    for (let x = 0; x <= longueur; x += 4) {
      pinceau.lineTo(x, largeur * decalage + Math.sin(x / 7) * 0.8);
    }
    pinceau.stroke();
  }
}

// Un couloir : ombre, parois, sol, bord lumineux, câbles et rampe de lampes (de près),
// l'échelle s'il est interdit aux fauteuils, et une écoutille à chaque bout.
function dessinerCouloir(pinceau, arete, detail) {
  const bouts = boutsDuCouloir(arete);
  const largeur = arete.data("largeur");
  pinceau.save();
  pinceau.translate(bouts.x1, bouts.y1);
  pinceau.rotate(bouts.angle);
  pinceau.fillStyle = COULEURS.lisere;
  pinceau.fillRect(0, -largeur / 2 + 2, bouts.longueur, largeur + 4);
  pinceau.fillStyle = COULEURS.paroi;
  pinceau.fillRect(0, -largeur / 2 - 2, bouts.longueur, largeur + 4);
  pinceau.fillStyle = COULEURS.sol;
  pinceau.fillRect(0, -largeur / 2 + 1.5, bouts.longueur, largeur - 3);
  pinceau.fillStyle = COULEURS.bordLumineux;
  pinceau.globalAlpha = 0.7 * pinceau.globalAlpha;
  pinceau.fillRect(0, -largeur / 2 - 2, bouts.longueur, 1.2);
  pinceau.globalAlpha = pinceau.globalAlpha / 0.7;
  if (detail >= 2) {
    dessinerCables(pinceau, bouts.longueur, largeur);
  }
  if (!arete.data("pmr")) {
    dessinerEchelle(pinceau, bouts.longueur, largeur);
  }
  pinceau.restore();
  dessinerEcoutille(pinceau, bouts.x1, bouts.y1, bouts.angle, largeur);
  dessinerEcoutille(pinceau, bouts.x2, bouts.y2, bouts.angle, largeur);
}

// ---- Le mobilier des pièces (décoratif) -----------------------------------------------

function dessinerPlante(pinceau, x, y, taille) {
  pinceau.fillStyle = "#5A3F7A";
  pinceau.beginPath();
  pinceau.roundRect(x - taille, y, taille * 2, taille * 1.2, 1.5);
  pinceau.fill();
  pinceau.fillStyle = "#6EE7C8";
  for (const [dx, dy, rayon] of [[-0.6, -0.3, 0.6], [0.5, -0.5, 0.7], [0, -0.9, 0.6]]) {
    pinceau.beginPath();
    pinceau.ellipse(x + dx * taille, y + dy * taille, rayon * taille * 0.6, rayon * taille, dx, 0, 2 * Math.PI);
    pinceau.fill();
  }
}

function dessinerPaillasse(pinceau, x, y, largeur) {
  formeDouble(pinceau, x, y, largeur, 6, 2, "#8C84E8", "#5B52C4", 1.5);
  pinceau.fillStyle = COULEURS.tunnel;
  pinceau.fillRect(x + 4, y - 6, 3, 6);
  disque(pinceau, x + largeur - 6, y - 2.5, 2.5, COULEURS.sas);
}

function dessinerTelescope(pinceau, x, y, taille) {
  pinceau.strokeStyle = "#8C84E8";
  pinceau.lineWidth = 1.5;
  pinceau.beginPath();
  pinceau.moveTo(x, y);
  pinceau.lineTo(x - taille * 0.4, y + taille * 0.8);
  pinceau.moveTo(x, y);
  pinceau.lineTo(x + taille * 0.4, y + taille * 0.8);
  pinceau.stroke();
  pinceau.save();
  pinceau.translate(x, y);
  pinceau.rotate(-0.6);
  formeDouble(pinceau, -taille, -taille * 0.25, taille * 2, taille * 0.5, taille * 0.2,
    COULEURS.bordLumineux, COULEURS.texteDoux, 1);
  pinceau.restore();
}

function dessinerCouchette(pinceau, x, y, largeur) {
  formeDouble(pinceau, x, y, largeur, 5, 2, "#8C84E8", "#5B52C4", 1.2);
  pinceau.fillStyle = COULEURS.bordLumineux;
  pinceau.fillRect(x + 1.5, y + 1, 5, 3);
}

function dessinerTableRonde(pinceau, x, y, rayon) {
  disque(pinceau, x + 1, y + 1.5, rayon, "#5B52C4");
  disque(pinceau, x, y, rayon, "#8C84E8");
  disque(pinceau, x, y, rayon * 0.25, COULEURS.sas);
}

// Le mobilier d'une pièce, selon sa variante décorative (dessin.js, varianteDe).
function dessinerMobilier(pinceau, variante, x, y, largeur, hauteur) {
  if (variante === "serre") {
    for (let i = 1; i <= 4; i++) {
      dessinerPlante(pinceau, x + largeur * i / 5, y + hauteur * 0.72, Math.min(5, largeur / 18));
    }
  } else if (variante === "laboratoire") {
    dessinerPaillasse(pinceau, x + largeur * 0.1, y + hauteur * 0.7, largeur * 0.35);
    dessinerPaillasse(pinceau, x + largeur * 0.55, y + hauteur * 0.7, largeur * 0.35);
  } else if (variante === "observatoire") {
    dessinerTelescope(pinceau, x + largeur * 0.5, y + hauteur * 0.55, Math.min(10, largeur / 7));
  } else if (variante === "quartiers") {
    for (let i = 0; i < 3; i++) {
      dessinerCouchette(pinceau, x + largeur * (0.1 + i * 0.28), y + hauteur * 0.72, largeur * 0.22);
    }
  } else {
    dessinerTableRonde(pinceau, x + largeur * 0.32, y + hauteur * 0.66, Math.min(5, largeur / 14));
    dessinerTableRonde(pinceau, x + largeur * 0.68, y + hauteur * 0.66, Math.min(5, largeur / 14));
  }
}

// Un hublot rond, avec un reflet et une étoile au loin.
function dessinerHublot(pinceau, x, y, rayon) {
  disque(pinceau, x, y, rayon + 1.6, COULEURS.bordLumineux);
  disque(pinceau, x, y, rayon, COULEURS.fondProfond);
  disque(pinceau, x - rayon * 0.3, y - rayon * 0.2, rayon * 0.14, COULEURS.texte);
}

// Des rivets le long du haut et du bas d'une paroi.
function dessinerRivets(pinceau, x, y, largeur, hauteur) {
  pinceau.fillStyle = COULEURS.panneauOmbre;
  for (let i = x + 5; i < x + largeur - 3; i += 7) {
    pinceau.beginPath();
    pinceau.arc(i, y + 2.2, 0.8, 0, 2 * Math.PI);
    pinceau.arc(i, y + hauteur - 2.2, 0.8, 0, 2 * Math.PI);
    pinceau.fill();
  }
}

// ---- Les nœuds ---------------------------------------------------------------------

// Le rectangle intérieur d'une pièce (son sol), en unités du plan.
function solDeLaPiece(noeud) {
  const centre = noeud.position();
  const largeur = noeud.data("largeur");
  const hauteur = noeud.data("hauteur");
  return {x: centre.x - largeur / 2, y: centre.y - hauteur / 2, largeur: largeur, hauteur: hauteur};
}

// Une pièce : parois à deux tons, sol chaud, lumière du plafond, puis, de près, le
// mobilier, les hublots et les rivets.
function dessinerPiece(pinceau, noeud, detail) {
  const sol = solDeLaPiece(noeud);
  formeDouble(pinceau, sol.x - 3, sol.y - 3, sol.largeur + 6, sol.hauteur + 6, 9,
    COULEURS.paroi, COULEURS.lisere, 3);
  pinceau.fillStyle = COULEURS.sol;
  pinceau.beginPath();
  pinceau.roundRect(sol.x, sol.y, sol.largeur, sol.hauteur, 7);
  pinceau.fill();
  // La lumière chaude du plafond.
  pinceau.fillStyle = "rgba(255, 217, 160, 0.14)";
  pinceau.beginPath();
  pinceau.ellipse(sol.x + sol.largeur / 2, sol.y + sol.hauteur * 0.3, sol.largeur * 0.38,
    sol.hauteur * 0.3, 0, 0, 2 * Math.PI);
  pinceau.fill();
  if (detail >= 1) {
    dessinerMobilier(pinceau, varianteDe(noeud.id()), sol.x, sol.y, sol.largeur, sol.hauteur);
    const nombre = Math.max(1, Math.floor(sol.largeur / 30));
    for (let i = 1; i <= nombre; i++) {
      dessinerHublot(pinceau, sol.x + sol.largeur * i / (nombre + 1), sol.y + 7, Math.min(4.5, sol.hauteur / 9));
    }
  }
  if (detail >= 2) {
    dessinerRivets(pinceau, sol.x - 3, sol.y - 3, sol.largeur + 6, sol.hauteur + 6);
  }
  bordLumineux(pinceau, sol.x - 3, sol.y - 3, sol.largeur + 6, sol.hauteur + 6, 9, 1.6);
}

// Un carrefour : un moyeu rond, avec des écoutilles marquées tout autour.
function dessinerCarrefour(pinceau, noeud) {
  const c = noeud.position();
  const r = RAYON_DU_CARREFOUR;
  formeDouble(pinceau, c.x - r, c.y - r, 2 * r, 2 * r, r, COULEURS.paroi, COULEURS.lisere, 2.5);
  disque(pinceau, c.x, c.y, r * 0.72, COULEURS.sol);
  // Les écoutilles du moyeu : quatre petits rectangles sur l'anneau.
  pinceau.fillStyle = COULEURS.paroiOmbre;
  for (let k = 0; k < 4; k++) {
    const angle = k * Math.PI / 2 + Math.PI / 4;
    pinceau.save();
    pinceau.translate(c.x + Math.cos(angle) * r * 0.86, c.y + Math.sin(angle) * r * 0.86);
    pinceau.rotate(angle);
    pinceau.fillRect(-1.5, -3.5, 3, 7);
    pinceau.restore();
  }
  pinceau.strokeStyle = COULEURS.panneauOmbre;
  pinceau.lineWidth = 1.2;
  pinceau.beginPath();
  pinceau.arc(c.x, c.y, r * 0.35, 0, 2 * Math.PI);
  pinceau.stroke();
  bordLumineux(pinceau, c.x - r, c.y - r, 2 * r, 2 * r, r, 1.5);
}

// Un petit vaisseau amarré (original) : une capsule, un hublot, deux ailerons. Il est
// dessiné pointe vers la gauche : on le tourne vers l'extérieur de la station.
function dessinerVaisseau(pinceau) {
  pinceau.fillStyle = COULEURS.panneauOmbre;
  pinceau.beginPath();
  pinceau.moveTo(-22, -10);
  pinceau.lineTo(-34, -20);
  pinceau.lineTo(-28, -4);
  pinceau.moveTo(-22, 10);
  pinceau.lineTo(-34, 20);
  pinceau.lineTo(-28, 4);
  pinceau.fill();
  formeDouble(pinceau, -34, -11, 40, 22, 11, COULEURS.bordLumineux, COULEURS.texteDoux, 2);
  disque(pinceau, -10, 0, 5, COULEURS.visiere);
  disque(pinceau, -11.5, -1.5, 1.4, COULEURS.tunnel);
  pinceau.fillStyle = COULEURS.sas;
  pinceau.fillRect(-40, -4, 6, 8);
}

// La direction de l'extérieur pour un sas : du centre de sa coque vers lui.
function directionDeLExterieur(noeud) {
  const boite = boiteDeLaCoque(noeud.parent());
  const p = noeud.position();
  return Math.atan2(p.y - (boite.y + boite.hauteur / 2), p.x - (boite.x + boite.largeur / 2));
}

// Écart entre deux angles, entre 0 et π.
function ecartDAngle(a, b) {
  const ecart = Math.abs(a - b) % (2 * Math.PI);
  return Math.min(ecart, 2 * Math.PI - ecart);
}

// Vrai si un vaisseau peut s'amarrer au sas : aucun tunnel ne part vers l'extérieur
// (à moins de 60° de cette direction).
function placePourUnVaisseau(noeud) {
  const dehors = directionDeLExterieur(noeud);
  for (const tunnel of noeud.connectedEdges(".tunnel")) {
    const autre = tunnel.source().id() === noeud.id() ? tunnel.target() : tunnel.source();
    const angle = Math.atan2(autre.position("y") - noeud.position("y"), autre.position("x") - noeud.position("x"));
    if (ecartDAngle(angle, dehors) < Math.PI / 3) {
      return false;
    }
  }
  return true;
}

// Un sas : l'anneau d'amarrage jaune, la chambre, la porte étanche vers l'extérieur
// (ouverte ici ; fermée par marques.js), et un vaisseau amarré s'il a la place.
function dessinerSas(pinceau, noeud) {
  const c = noeud.position();
  const r = RAYON_DU_SAS;
  const dehors = directionDeLExterieur(noeud);
  if (placePourUnVaisseau(noeud)) {
    pinceau.save();
    pinceau.translate(c.x, c.y);
    pinceau.rotate(dehors + Math.PI);
    pinceau.fillStyle = COULEURS.paroiOmbre;
    pinceau.fillRect(-r - 44, -5, 44, 10);
    pinceau.translate(-r - 44, 0);
    dessinerVaisseau(pinceau);
    pinceau.restore();
  }
  formeDouble(pinceau, c.x - r, c.y - r, 2 * r, 2 * r, r, COULEURS.sas, "#D9971A", 3);
  disque(pinceau, c.x, c.y, r * 0.7, COULEURS.sol);
  // L'ouverture de la porte, côté extérieur.
  pinceau.save();
  pinceau.translate(c.x, c.y);
  pinceau.rotate(dehors);
  pinceau.fillStyle = COULEURS.lisere;
  pinceau.beginPath();
  pinceau.roundRect(r * 0.62, -8, 7, 16, 3);
  pinceau.fill();
  pinceau.restore();
  bordLumineux(pinceau, c.x - r, c.y - r, 2 * r, 2 * r, r, 2);
}

// ---- Toutes les stations -------------------------------------------------------------

// Dessine un élément très pâle s'il est écarté par la recherche.
function avecEstompe(pinceau, element, dessiner) {
  pinceau.globalAlpha = estEstompe(element) ? 0.18 : 1;
  dessiner();
  pinceau.globalAlpha = 1;
}

// Dessine tout ce qui ne bouge pas, des tunnels (dessous) aux nœuds (dessus).
function dessinerLesStations(pinceau) {
  const detail = niveauDeDetail();
  for (const tunnel of cy.edges(".tunnel")) {
    avecEstompe(pinceau, tunnel, function () {
      dessinerTunnel(pinceau, tunnel);
    });
  }
  for (const station of cy.nodes(".station")) {
    dessinerCoque(pinceau, station);
  }
  for (const arete of cy.edges(".arete")) {
    avecEstompe(pinceau, arete, function () {
      dessinerCouloir(pinceau, arete, detail);
    });
  }
  for (const noeud of cy.nodes().not(".station")) {
    avecEstompe(pinceau, noeud, function () {
      const type = noeud.data("type");
      if (type === "module") {
        dessinerPiece(pinceau, noeud, detail);
      } else if (type === "carrefour") {
        dessinerCarrefour(pinceau, noeud);
      } else {
        dessinerSas(pinceau, noeud);
      }
    });
  }
}
