// La fumée et le feu, sur le calque « agents ». La fumée suit les nombres du serveur :
// chaque nœud émet des bouffées selon son niveau de fumée (0 à 100), et des bouffées
// s'écoulent dans chaque couloir, du bout le plus enfumé vers l'autre, comme la règle
// de diffusion (la fumée va du plus enfumé vers le moins enfumé). Pas de fumée là où
// le serveur dit 0. Voir DESIGN.md, « Fumée ».

// Les bouffées en vol. « plafond » : leur nombre maximal ; il baisse tout seul si les
// images deviennent trop lentes (« dureeImage » : durée moyenne d'une image, en ms).
const fumee = {bouffees: [], plafond: 260, dureeImage: 16, derniereImage: 0, etincelles: []};

// Les trois tons d'une bouffée, du plus sombre au plus clair : brun violet chaud près
// du feu (fumée épaisse), gris violet froid et plus clair plus loin.
function tonsDeFumee(chaleur) {
  if (chaleur > 0.66) {
    return ["#4A3448", "#6B4E5E", "#8F6E70"];
  }
  if (chaleur > 0.33) {
    return ["#544A6E", "#766C8E", "#9A90AE"];
  }
  return ["#6E6A92", "#9A94B8", "#C4BFDA"];
}

// Les images des bouffées, dessinées une fois (comme les lutins des visiteurs) : une
// par ton de fumée, avec ou sans reflet orangé. Le rayon d'une bouffée y fait
// 32 pixels.
const IMAGES_DES_BOUFFEES = new Map();
const PIXELS_D_UNE_BOUFFEE = 32;

// Trois disques étagés à plat, et un reflet orangé près du feu.
function imageDeBouffee(chaleur, reflet) {
  const tons = tonsDeFumee(chaleur);
  const cle = tons[0] + reflet;
  if (!IMAGES_DES_BOUFFEES.has(cle)) {
    const r = PIXELS_D_UNE_BOUFFEE;
    const image = document.createElement("canvas");
    image.width = 2.4 * r;
    image.height = 2.4 * r;
    const pinceau = image.getContext("2d");
    pinceau.translate(1.2 * r, 1.2 * r);
    disque(pinceau, 0, r * 0.15, r, tons[0]);
    disque(pinceau, -r * 0.15, 0, r * 0.78, tons[1]);
    disque(pinceau, -r * 0.3, -r * 0.2, r * 0.45, tons[2]);
    if (reflet) {
      pinceau.globalAlpha = 0.5;
      disque(pinceau, r * 0.3, r * 0.4, r * 0.35, "#FF9F5A");
    }
    IMAGES_DES_BOUFFEES.set(cle, image);
  }
  return IMAGES_DES_BOUFFEES.get(cle);
}

// Une bouffée, tournée de son angle. Elle apparaît en douceur et s'efface en fin de vie.
function dessinerBouffee(pinceau, bouffee) {
  const image = imageDeBouffee(bouffee.chaleur, bouffee.reflet);
  const r = bouffee.rayon;
  pinceau.save();
  pinceau.translate(bouffee.x, bouffee.y);
  pinceau.rotate(bouffee.angle);
  pinceau.globalAlpha = bouffee.opacite * Math.min(1, bouffee.vie * 2) * Math.min(1, (1 - bouffee.vie) * 4 + 0.2);
  pinceau.drawImage(image, -1.2 * r, -1.2 * r, 2.4 * r, 2.4 * r);
  pinceau.restore();
}

// Ajuste le plafond des bouffées : au-dessus de 22 ms par image (moins de 45 images
// par seconde), on en garde moins ; sous 18 ms, on en remet peu à peu.
function ajusterLePlafond(temps) {
  if (fumee.derniereImage > 0) {
    const duree = Math.min(100, temps - fumee.derniereImage);
    fumee.dureeImage = fumee.dureeImage * 0.95 + duree * 0.05;
  }
  fumee.derniereImage = temps;
  if (fumee.dureeImage > 22) {
    fumee.plafond = Math.max(60, fumee.plafond - 2);
  } else if (fumee.dureeImage < 18) {
    fumee.plafond = Math.min(260, fumee.plafond + 1);
  }
}

// Le niveau de fumée d'un nœud dans le dernier état reçu, 0 s'il n'y en a pas.
function fumeeDuNoeud(etat, id) {
  const noeud = etat.noeuds[id];
  if (noeud === undefined || noeud.fumee === undefined) {
    return 0;
  }
  return noeud.fumee;
}

// Fait naître de nouvelles bouffées : dans chaque nœud enfumé (d'autant plus souvent,
// plus grosses et plus opaques que sa fumée est épaisse), et dans chaque couloir dont
// les deux bouts n'ont pas la même fumée, du plus enfumé vers le moins enfumé.
function emettreFumee(etat, enFeu) {
  for (const noeud of cy.nodes().not(".station")) {
    const niveau = fumeeDuNoeud(etat, noeud.id());
    if (niveau <= 0 || fumee.bouffees.length >= fumee.plafond || Math.random() > niveau / 100 * 0.6) {
      continue;
    }
    const centre = noeud.position();
    fumee.bouffees.push({
      x: centre.x + (Math.random() - 0.5) * noeud.data("largeur") * 0.5,
      y: centre.y + (Math.random() - 0.5) * noeud.data("hauteur") * 0.3,
      vx: (Math.random() - 0.5) * 0.15, vy: -0.12,
      rayon: 4 + niveau / 100 * 5, angle: Math.random() * 6, vie: 1,
      opacite: 0.15 + 0.3 * niveau / 100, chaleur: niveau / 100, reflet: noeud.id() === enFeu
    });
  }
  for (const arete of cy.edges(".arete")) {
    const fumeeSource = fumeeDuNoeud(etat, arete.source().id());
    const fumeeCible = fumeeDuNoeud(etat, arete.target().id());
    if (Math.abs(fumeeSource - fumeeCible) < 3 || fumee.bouffees.length >= fumee.plafond || Math.random() > 0.25) {
      continue;
    }
    let de = arete.source().position();
    let vers = arete.target().position();
    if (fumeeCible > fumeeSource) {
      de = arete.target().position();
      vers = arete.source().position();
    }
    const distance = Math.hypot(vers.x - de.x, vers.y - de.y);
    const niveau = Math.max(fumeeSource, fumeeCible);
    fumee.bouffees.push({
      x: de.x, y: de.y, vx: (vers.x - de.x) / distance * 0.35, vy: (vers.y - de.y) / distance * 0.35,
      rayon: 3 + niveau / 100 * 3, angle: Math.random() * 6, vie: 1,
      opacite: 0.12 + 0.25 * niveau / 100, chaleur: niveau / 100 * 0.8, reflet: false
    });
  }
}

// Fait avancer les bouffées (elles montent, tournent et grossissent), retire les
// mortes, et dessine les autres.
function dessinerBouffees(pinceau) {
  for (let i = fumee.bouffees.length - 1; i >= 0; i--) {
    const bouffee = fumee.bouffees[i];
    bouffee.x = bouffee.x + bouffee.vx;
    bouffee.y = bouffee.y + bouffee.vy;
    bouffee.rayon = bouffee.rayon + 0.025;
    bouffee.angle = bouffee.angle + 0.004;
    bouffee.vie = bouffee.vie - 0.004;
    if (bouffee.vie <= 0) {
      fumee.bouffees.splice(i, 1);
      continue;
    }
    dessinerBouffee(pinceau, bouffee);
  }
}

// Mouvement réduit : une fumée figée, quelques bouffées immobiles par nœud, d'autant
// plus nombreuses que sa fumée est épaisse.
function dessinerFumeeFigee(pinceau, etat) {
  for (const noeud of cy.nodes().not(".station")) {
    const niveau = fumeeDuNoeud(etat, noeud.id());
    const centre = noeud.position();
    for (let k = 0; k < Math.round(niveau / 25); k++) {
      dessinerBouffee(pinceau, {
        x: centre.x - 12 + k * 9, y: centre.y - 8 + (k % 2) * 8, rayon: 5 + niveau / 20,
        angle: k, vie: 0.5, opacite: 0.3 + 0.5 * niveau / 100, chaleur: niveau / 100, reflet: false
      });
    }
  }
}

// Le voile de fumée sur chaque nœud : la visibilité baisse avec la fumée. Il passe
// sur les visiteurs, mais pas sur les étiquettes, dessinées après.
function dessinerVoiles(pinceau, etat) {
  for (const noeud of cy.nodes().not(".station")) {
    const niveau = fumeeDuNoeud(etat, noeud.id());
    if (niveau <= 0) {
      continue;
    }
    const centre = noeud.position();
    const largeur = noeud.data("largeur");
    const hauteur = noeud.data("hauteur");
    pinceau.fillStyle = "rgba(154, 148, 184, " + (0.45 * niveau / 100) + ")";
    pinceau.beginPath();
    pinceau.roundRect(centre.x - largeur / 2, centre.y - hauteur / 2, largeur, hauteur,
      noeud.data("type") === "module" ? 7 : largeur / 2);
    pinceau.fill();
  }
}

// La fumée d'une image : nouvelles bouffées, bouffées en vol, voiles.
function dessinerFumee(pinceau, etat, enFeu, temps) {
  ajusterLePlafond(temps);
  if (MOUVEMENT_REDUIT) {
    dessinerFumeeFigee(pinceau, etat);
  } else {
    emettreFumee(etat, enFeu);
    dessinerBouffees(pinceau);
  }
  dessinerVoiles(pinceau, etat);
}

// Efface la fumée en vol (nouvelle simulation).
function oublierFumee() {
  fumee.bouffees.length = 0;
  fumee.etincelles.length = 0;
}

// ---- Le feu --------------------------------------------------------------------------

// Une langue de flamme qui vacille.
function dessinerLangue(pinceau, x, y, hauteur, largeur, couleur, temps, phase) {
  let vacille = 0;
  if (!MOUVEMENT_REDUIT) {
    vacille = Math.sin(temps / 90 + phase) * 0.15 + Math.sin(temps / 37 + phase) * 0.08;
  }
  const h = hauteur * (1 + vacille);
  pinceau.fillStyle = couleur;
  pinceau.beginPath();
  pinceau.moveTo(x - largeur, y);
  pinceau.bezierCurveTo(x - largeur, y - h * 0.5, x + vacille * 20 - largeur * 0.2, y - h * 0.7, x + vacille * 25, y - h);
  pinceau.bezierCurveTo(x + largeur * 0.3, y - h * 0.6, x + largeur, y - h * 0.4, x + largeur, y);
  pinceau.fill();
}

// Le feu dans un nœud : une lueur orangée, trois langues à trois tons (rouge, orange,
// jaune), et des étincelles qui montent. Sa taille suit celle du nœud.
function dessinerFeu(pinceau, noeud, temps) {
  const centre = noeud.position();
  const largeur = noeud.data("largeur");
  const hauteur = noeud.data("hauteur");
  const echelle = Math.min(1, hauteur / 50);
  const bas = centre.y + hauteur / 2 - 6 * echelle;
  const lueur = pinceau.createRadialGradient(centre.x, bas - 10, 2, centre.x, bas - 10, largeur * 0.8);
  lueur.addColorStop(0, "rgba(255, 138, 61, 0.45)");
  lueur.addColorStop(1, "rgba(255, 138, 61, 0)");
  pinceau.fillStyle = lueur;
  pinceau.fillRect(centre.x - largeur, centre.y - hauteur, largeur * 2, hauteur * 2);
  for (const [dx, phase] of [[-12, 0], [0, 1], [11, 2]]) {
    const x = centre.x + dx * echelle;
    const ecart = Math.abs(dx);
    dessinerLangue(pinceau, x, bas, (26 - ecart) * echelle, 7 * echelle, "#E8453C", temps, phase);
    dessinerLangue(pinceau, x, bas, (18 - ecart * 0.7) * echelle, 5 * echelle, "#FF8A3D", temps, phase + 1);
    dessinerLangue(pinceau, x, bas, (10 - ecart * 0.4) * echelle, 3 * echelle, COULEURS.sas, temps, phase + 2);
  }
  if (MOUVEMENT_REDUIT) {
    return;
  }
  if (Math.random() < 0.3) {
    fumee.etincelles.push({x: centre.x + (Math.random() - 0.5) * 24 * echelle, y: bas - 10 * echelle, vie: 1});
  }
  pinceau.fillStyle = COULEURS.sas;
  for (let i = fumee.etincelles.length - 1; i >= 0; i--) {
    const etincelle = fumee.etincelles[i];
    etincelle.y = etincelle.y - 0.5;
    etincelle.x = etincelle.x + Math.sin(etincelle.y / 4) * 0.3;
    etincelle.vie = etincelle.vie - 0.02;
    if (etincelle.vie <= 0) {
      fumee.etincelles.splice(i, 1);
      continue;
    }
    pinceau.globalAlpha = etincelle.vie;
    pinceau.beginPath();
    pinceau.arc(etincelle.x, etincelle.y, 1, 0, 2 * Math.PI);
    pinceau.fill();
  }
  pinceau.globalAlpha = 1;
}
