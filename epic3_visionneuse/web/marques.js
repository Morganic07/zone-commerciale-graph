// Le calque « agents », au-dessus du graphe, redessiné à chaque image : tout ce qui
// change pendant la simulation. Dans l'ordre : le remplissage des pièces selon leur
// taux d'occupation, l'alarme (lumière rouge, lampes, gyrophares), les impulsions des
// tunnels, les flèches d'évacuation, les visiteurs (agents.js), la fumée et le feu
// (fumee.js), les écoutilles fermées, puis les étiquettes, toujours lisibles.

// La couleur d'un niveau d'occupation, de 1 à 5.
function couleurDuNiveau(niveau) {
  return COULEURS["niveau" + niveau];
}

// La station en feu, une fois l'alarme donnée ; "" sinon.
function stationEnAlarme() {
  const etat = lecture.dernierEtat;
  if (etat === null || !etat.incendie || !etat.incendie.alarme) {
    return "";
  }
  return stationDuNoeud(etat.incendie.en_feu);
}

// Une valeur qui respire entre 0 et 1 (1 sans animation).
function respiration(temps, periode) {
  if (MOUVEMENT_REDUIT) {
    return 1;
  }
  return 0.5 + 0.5 * Math.sin(temps / periode);
}

// ---- L'occupation --------------------------------------------------------------------

// Le remplissage d'un nœud : une couleur de niveau qui monte du sol avec τ. Il dit
// l'occupation par sa hauteur, pas seulement par sa couleur.
function dessinerRemplissage(pinceau, noeud, etatNoeud) {
  const centre = noeud.position();
  const largeur = noeud.data("largeur");
  const hauteur = noeud.data("hauteur");
  const haut = centre.y - hauteur / 2;
  const montee = hauteur * Math.min(1, etatNoeud.taux);
  pinceau.save();
  pinceau.beginPath();
  if (noeud.data("type") === "module") {
    pinceau.roundRect(centre.x - largeur / 2 + 2, haut + 2, largeur - 4, hauteur - 4, 6);
  } else {
    pinceau.arc(centre.x, centre.y, largeur / 2 * 0.72, 0, 2 * Math.PI);
  }
  pinceau.clip();
  const couleur = couleurDuNiveau(etatNoeud.niveau);
  pinceau.fillStyle = couleur;
  pinceau.globalAlpha = 0.5;
  pinceau.fillRect(centre.x - largeur / 2, haut + hauteur - montee, largeur, montee);
  pinceau.globalAlpha = 1;
  // La surface, un trait plus vif.
  pinceau.fillRect(centre.x - largeur / 2, haut + hauteur - montee, largeur, Math.min(1.6, montee));
  pinceau.restore();
}

// Un nœud plein : un anneau blanc qui s'ouvre et s'efface, en boucle.
function dessinerAnneauPlein(pinceau, noeud, temps) {
  const centre = noeud.position();
  const phase = MOUVEMENT_REDUIT ? 0.3 : enBoucle(temps / 1200, 1);
  const largeur = noeud.data("largeur") + 12 + 16 * phase;
  const hauteur = noeud.data("hauteur") + 12 + 16 * phase;
  pinceau.strokeStyle = COULEURS.texte;
  pinceau.globalAlpha = 1 - phase;
  pinceau.lineWidth = pixels(2);
  pinceau.beginPath();
  pinceau.roundRect(centre.x - largeur / 2, centre.y - hauteur / 2, largeur, hauteur,
    noeud.data("type") === "module" ? 12 : largeur / 2);
  pinceau.stroke();
  pinceau.globalAlpha = 1;
}

// La couleur d'occupation d'un couloir : une bande au milieu de son sol.
function dessinerBandeDuCouloir(pinceau, arete, etatArete) {
  const bouts = boutsDuCouloir(arete);
  const largeur = arete.data("largeur");
  pinceau.save();
  pinceau.translate(bouts.x1, bouts.y1);
  pinceau.rotate(bouts.angle);
  pinceau.fillStyle = couleurDuNiveau(etatArete.niveau);
  pinceau.globalAlpha = 0.55;
  pinceau.fillRect(0, -largeur * 0.18, bouts.longueur, largeur * 0.36);
  pinceau.restore();
}

// L'occupation de tous les nœuds et couloirs, pendant une simulation.
function dessinerOccupation(pinceau, etat, temps) {
  for (const arete of cy.edges(".arete")) {
    const etatArete = etat.aretes[arete.id()];
    if (etatArete !== undefined) {
      pinceau.globalAlpha = estEstompe(arete) ? 0.18 : 1;
      dessinerBandeDuCouloir(pinceau, arete, etatArete);
    }
  }
  pinceau.globalAlpha = 1;
  for (const noeud of cy.nodes().not(".station")) {
    const etatNoeud = etat.noeuds[noeud.id()];
    if (etatNoeud === undefined || estEstompe(noeud)) {
      continue;
    }
    dessinerRemplissage(pinceau, noeud, etatNoeud);
    if (etatNoeud.presents >= noeud.data("capacite")) {
      dessinerAnneauPlein(pinceau, noeud, temps);
    }
  }
}

// ---- Les lumières et l'alarme ---------------------------------------------------------

// Ajoute au tracé les lampes au plafond d'un couloir, une tous les 9 unités. En
// alarme, `allumees` dit lesquelles ajouter : les lampes clignotent en vague le long
// du couloir (vrai : celles allumées, faux : les éteintes).
function ajouterLampes(pinceau, arete, alarme, allumees, temps) {
  const bouts = boutsDuCouloir(arete);
  const decalage = -arete.data("largeur") / 2 + 3;
  const cosinus = Math.cos(bouts.angle);
  const sinus = Math.sin(bouts.angle);
  for (let x = 6; x < bouts.longueur - 4; x += 9) {
    const allumee = MOUVEMENT_REDUIT || Math.sin(temps / 250 - x / 20) > 0;
    if (alarme && allumee !== allumees) {
      continue;
    }
    const lampeX = bouts.x1 + cosinus * x - sinus * decalage;
    const lampeY = bouts.y1 + sinus * x + cosinus * decalage;
    pinceau.moveTo(lampeX + 1.3, lampeY);
    pinceau.arc(lampeX, lampeY, 1.3, 0, 2 * Math.PI);
  }
}

// Les lampes de tous les couloirs, de près ; en alarme, celles de la station en feu
// sont rouges et clignotent. Toutes les lampes d'une couleur forment un seul tracé,
// rempli d'un coup (bien plus rapide que lampe par lampe).
function dessinerLampes(pinceau, alarme, temps) {
  const detail = niveauDeDetail();
  const couleurs = [[COULEURS.lampe, false, true], [COULEURS.alarme, true, true], ["#7A2440", true, false]];
  for (const [couleur, enAlarme, allumees] of couleurs) {
    pinceau.beginPath();
    for (const arete of cy.edges(".arete")) {
      const dansLAlarme = stationDuNoeud(arete.source().id()) === alarme;
      if (dansLAlarme === enAlarme && (detail >= 1 || dansLAlarme)) {
        ajouterLampes(pinceau, arete, enAlarme, allumees, temps);
      }
    }
    pinceau.fillStyle = couleur;
    pinceau.fill();
  }
}

// Un gyrophare sur un moyeu : une lumière rouge et son faisceau qui tourne.
function dessinerGyrophare(pinceau, x, y, temps) {
  const angle = MOUVEMENT_REDUIT ? 0 : temps / 300;
  pinceau.fillStyle = "rgba(255, 61, 94, 0.28)";
  pinceau.beginPath();
  pinceau.moveTo(x, y);
  pinceau.arc(x, y, 34, angle - 0.35, angle + 0.35);
  pinceau.closePath();
  pinceau.fill();
  disque(pinceau, x, y, 3.5, COULEURS.alarme);
  disque(pinceau, x - 1, y - 1, 1.2, "#FFFFFF");
}

// L'alarme de la station en feu : une lumière rouge qui respire sur toute la coque,
// et un gyrophare sur chaque moyeu.
function dessinerAlarme(pinceau, station, temps) {
  const boite = boiteDeLaCoque(station);
  const force = 0.4 + 0.6 * respiration(temps, 320);
  pinceau.save();
  pinceau.beginPath();
  pinceau.roundRect(boite.x, boite.y, boite.largeur, boite.hauteur, arrondiDeLaCoque(boite));
  pinceau.fillStyle = "rgba(255, 61, 94, " + 0.1 * force + ")";
  pinceau.fill();
  // La lueur : un trait large et pâle sous un trait fin et vif (un flou coûterait cher).
  pinceau.strokeStyle = "rgba(255, 61, 94, " + 0.25 * force + ")";
  pinceau.lineWidth = pixels(14);
  pinceau.stroke();
  pinceau.strokeStyle = "rgba(255, 61, 94, " + force + ")";
  pinceau.lineWidth = pixels(4);
  pinceau.stroke();
  pinceau.restore();
  for (const noeud of station.children(".carrefour")) {
    dessinerGyrophare(pinceau, noeud.position("x"), noeud.position("y"), temps);
  }
}

// La lumière de chaque antenne, qui clignote, et deux étincelles sur chaque coque.
function dessinerLumieresDesCoques(pinceau, temps) {
  for (const station of cy.nodes(".station")) {
    const antenne = placeDeLAntenne(station);
    const allumee = MOUVEMENT_REDUIT || Math.sin(temps / 300) > 0;
    disque(pinceau, antenne.x, antenne.y - 44, 2.6, allumee ? COULEURS.alarme : "#5A1E3A");
    const boite = boiteDeLaCoque(station);
    dessinerEtincelle(pinceau, boite.x + 22, boite.y + 6, 9, temps, 0);
    dessinerEtincelle(pinceau, boite.x + boite.largeur - 30, boite.y + boite.hauteur - 4, 7, temps, 2);
  }
}

// Une petite étincelle blanche à quatre branches, qui scintille.
function dessinerEtincelle(pinceau, x, y, taille, temps, phase) {
  let echelle = 1;
  if (!MOUVEMENT_REDUIT) {
    echelle = 0.6 + 0.4 * Math.abs(Math.sin(temps / 700 + phase));
  }
  const t = taille * echelle;
  pinceau.fillStyle = "#FFFFFF";
  pinceau.beginPath();
  pinceau.moveTo(x, y - t);
  pinceau.lineTo(x + t * 0.15, y - t * 0.15);
  pinceau.lineTo(x + t, y);
  pinceau.lineTo(x + t * 0.15, y + t * 0.15);
  pinceau.lineTo(x, y + t);
  pinceau.lineTo(x - t * 0.15, y + t * 0.15);
  pinceau.lineTo(x - t, y);
  pinceau.lineTo(x - t * 0.15, y - t * 0.15);
  pinceau.fill();
}

// Vrai si un point du plan est sous la coque d'une station : un tunnel y passe dessous,
// ses impulsions ne s'y voient pas.
function sousUneCoque(x, y, coques) {
  for (const boite of coques) {
    if (x > boite.x && x < boite.x + boite.largeur && y > boite.y && y < boite.y + boite.hauteur) {
      return true;
    }
  }
  return false;
}

// Des impulsions lumineuses qui parcourent les tunnels, dans les deux sens.
function dessinerImpulsions(pinceau, temps) {
  const coques = [];
  for (const station of cy.nodes(".station")) {
    coques.push(boiteDeLaCoque(station));
  }
  for (const tunnel of cy.edges(".tunnel")) {
    const debut = tunnel.source().position();
    const fin = tunnel.target().position();
    pinceau.globalAlpha = estEstompe(tunnel) ? 0.18 : 1;
    for (let k = 0; k < 3; k++) {
      let part = 0.25 + k * 0.25;
      if (!MOUVEMENT_REDUIT) {
        part = enBoucle(temps / 3200 + k / 3, 1);
      }
      // Une impulsion sur deux va dans l'autre sens.
      if (k % 2 === 1) {
        part = 1 - part;
      }
      const x = debut.x + (fin.x - debut.x) * part;
      const y = debut.y + (fin.y - debut.y) * part;
      if (sousUneCoque(x, y, coques)) {
        continue;
      }
      const alpha = pinceau.globalAlpha;
      pinceau.globalAlpha = alpha * 0.25;
      disque(pinceau, x, y, 12, COULEURS.tunnel);
      pinceau.globalAlpha = alpha;
      disque(pinceau, x, y, 4.5, COULEURS.tunnel);
    }
  }
  pinceau.globalAlpha = 1;
}

// ---- L'évacuation ------------------------------------------------------------------

// Un chevron (>) au point donné, tourné selon l'angle.
function dessinerChevron(pinceau, x, y, angle, taille) {
  pinceau.save();
  pinceau.translate(x, y);
  pinceau.rotate(angle);
  pinceau.beginPath();
  pinceau.moveTo(-taille * 0.6, -taille);
  pinceau.lineTo(taille * 0.5, 0);
  pinceau.lineTo(-taille * 0.6, taille);
  pinceau.stroke();
  pinceau.restore();
}

// Pendant l'alarme : des chevrons qui filent le long des chemins d'évacuation de la
// station en feu, de chaque nœud vers le suivant, jusqu'au sas le plus proche.
function dessinerFlechesDEvacuation(pinceau, temps) {
  const station = stationEnAlarme();
  if (station === "" || evacuationAffichee.suivants === null) {
    return;
  }
  const taille = Math.max(5, pixels(5));
  pinceau.strokeStyle = COULEURS.tunnel;
  pinceau.lineWidth = taille * 0.5;
  pinceau.lineCap = "round";
  pinceau.lineJoin = "round";
  for (const noeud of cy.getElementById(station).children()) {
    const suivant = evacuationAffichee.suivants[noeud.id()];
    if (suivant === undefined || stationDuNoeud(suivant) !== station) {
      continue;
    }
    const debut = noeud.position();
    const fin = cy.getElementById(suivant).position();
    const angle = Math.atan2(fin.y - debut.y, fin.x - debut.x);
    for (let k = 0; k < 2; k++) {
      let part = 0.5;
      if (!MOUVEMENT_REDUIT) {
        part = 0.2 + 0.6 * enBoucle(temps / 1500 + k / 2, 1);
      }
      // Le chevron apparaît et s'efface aux deux bouts du couloir.
      pinceau.globalAlpha = MOUVEMENT_REDUIT ? 1 : Math.sin((part - 0.2) / 0.6 * Math.PI);
      dessinerChevron(pinceau, debut.x + (fin.x - debut.x) * part,
        debut.y + (fin.y - debut.y) * part, angle, taille);
      if (MOUVEMENT_REDUIT) {
        break;
      }
    }
  }
  pinceau.globalAlpha = 1;
}

// ---- Les écoutilles fermées et les pictogrammes --------------------------------------

// Une pastille ronde à la taille fixe à l'écran (rayon en pixels), sur un liseré sombre.
function pastille(pinceau, x, y, rayon, couleur) {
  disque(pinceau, x, y, pixels(rayon + 2), COULEURS.lisere);
  disque(pinceau, x, y, pixels(rayon), couleur);
}

// « Bloqué » : un badge rouge à croix blanche.
function dessinerBadgeBloque(pinceau, x, y) {
  pastille(pinceau, x, y, 9, COULEURS.alarme);
  const t = pixels(4);
  pinceau.strokeStyle = "#FFFFFF";
  pinceau.lineWidth = pixels(2.4);
  pinceau.lineCap = "round";
  pinceau.beginPath();
  pinceau.moveTo(x - t, y - t);
  pinceau.lineTo(x + t, y + t);
  pinceau.moveTo(x + t, y - t);
  pinceau.lineTo(x - t, y + t);
  pinceau.stroke();
}

// « Enfumé » : un petit nuage clair sur une pastille sombre.
function dessinerPictoNuage(pinceau, x, y) {
  pastille(pinceau, x, y, 8, COULEURS.lisere);
  const s = pixels(1);
  pinceau.fillStyle = COULEURS.fumee;
  pinceau.beginPath();
  pinceau.arc(x - 3 * s, y + 1.5 * s, 3.2 * s, 0, 2 * Math.PI);
  pinceau.arc(x + 1 * s, y - 1.5 * s, 3.8 * s, 0, 2 * Math.PI);
  pinceau.arc(x + 3.8 * s, y + 1.8 * s, 2.8 * s, 0, 2 * Math.PI);
  pinceau.fill();
}

// « Piégé » : un triangle d'alerte rouge, plus aucun chemin vers un sas.
function dessinerAlerte(pinceau, x, y) {
  const s = pixels(1);
  pinceau.fillStyle = COULEURS.alarme;
  pinceau.beginPath();
  pinceau.moveTo(x, y - 10 * s);
  pinceau.lineTo(x + 10 * s, y + 7 * s);
  pinceau.lineTo(x - 10 * s, y + 7 * s);
  pinceau.closePath();
  pinceau.fill();
  pinceau.fillStyle = "#FFFFFF";
  pinceau.fillRect(x - 1.3 * s, y - 4 * s, 2.6 * s, 6 * s);
  pinceau.fillRect(x - 1.3 * s, y + 3 * s, 2.6 * s, 2.4 * s);
}

// Une écoutille fermée et verrouillée, en travers d'un couloir : pleine et hachurée.
function dessinerEcoutilleFermee(pinceau, x, y, angle, largeur) {
  pinceau.save();
  pinceau.translate(x, y);
  pinceau.rotate(angle);
  formeDouble(pinceau, -5, -largeur / 2 - 5, 10, largeur + 10, 3, "#5B5480", COULEURS.lisere, 1.5);
  pinceau.strokeStyle = COULEURS.sas;
  pinceau.lineWidth = 1.4;
  pinceau.beginPath();
  for (let y = -largeur / 2; y < largeur / 2; y += 5) {
    pinceau.moveTo(-4, y);
    pinceau.lineTo(4, y + 4);
  }
  pinceau.stroke();
  pinceau.restore();
}

// Un nœud bloqué : ses écoutilles se ferment (des hachures jaunes sur sa forme) ; un
// sas bloqué ferme sa porte étanche.
function dessinerNoeudFerme(pinceau, noeud) {
  const centre = noeud.position();
  const largeur = noeud.data("largeur");
  const hauteur = noeud.data("hauteur");
  pinceau.save();
  pinceau.beginPath();
  pinceau.roundRect(centre.x - largeur / 2, centre.y - hauteur / 2, largeur, hauteur,
    noeud.data("type") === "module" ? 7 : largeur / 2);
  pinceau.clip();
  pinceau.fillStyle = "rgba(11, 9, 38, 0.45)";
  pinceau.fill();
  pinceau.strokeStyle = "rgba(255, 200, 69, 0.7)";
  pinceau.lineWidth = 2;
  pinceau.beginPath();
  for (let x = -hauteur; x < largeur; x += 9) {
    pinceau.moveTo(centre.x - largeur / 2 + x, centre.y + hauteur / 2);
    pinceau.lineTo(centre.x - largeur / 2 + x + hauteur, centre.y - hauteur / 2);
  }
  pinceau.stroke();
  pinceau.restore();
}

// Les statuts connus : nœuds et couloirs bloqués (écoutilles fermées et badge rouge).
// Le badge d'un couloir ne se montre que de près : de loin, ses écoutilles fermées
// suffisent, et des dizaines de badges cacheraient la station.
function dessinerFermetures(pinceau, etat) {
  const detail = niveauDeDetail();
  for (const arete of cy.edges(".arete")) {
    const etatArete = etat.aretes[arete.id()];
    if (etatArete === undefined || etatArete.statut !== "bloqué") {
      continue;
    }
    const bouts = boutsDuCouloir(arete);
    dessinerEcoutilleFermee(pinceau, bouts.x1, bouts.y1, bouts.angle, arete.data("largeur"));
    dessinerEcoutilleFermee(pinceau, bouts.x2, bouts.y2, bouts.angle, arete.data("largeur"));
    if (detail >= 2) {
      dessinerBadgeBloque(pinceau, (bouts.x1 + bouts.x2) / 2, (bouts.y1 + bouts.y2) / 2);
    }
  }
  for (const noeud of cy.nodes().not(".station")) {
    const etatNoeud = etat.noeuds[noeud.id()];
    if (etatNoeud !== undefined && etatNoeud.statut === "bloqué") {
      dessinerNoeudFerme(pinceau, noeud);
    }
  }
}

// ---- Les étiquettes ------------------------------------------------------------------

// Une étiquette lisible sur tout : un texte blanc sur une pilule sombre, de 13 pixels
// à l'écran quel que soit le zoom.
function dessinerEtiquette(pinceau, texte, x, y) {
  const taille = pixels(13);
  pinceau.font = "900 " + taille + "px " + POLICE;
  pinceau.textAlign = "center";
  pinceau.textBaseline = "middle";
  const largeur = pinceau.measureText(texte).width + taille * 0.9;
  pinceau.fillStyle = "rgba(11, 9, 38, 0.88)";
  pinceau.beginPath();
  pinceau.roundRect(x - largeur / 2, y - taille * 0.75, largeur, taille * 1.5, taille * 0.75);
  pinceau.fill();
  pinceau.fillStyle = COULEURS.texte;
  pinceau.fillText(texte, x, y + taille * 0.05);
  pinceau.textAlign = "start";
}

// Les étiquettes des nœuds (« présents / capacité ») et des couloirs (personnes en
// marche, file d'attente), et les pictogrammes des statuts. Les couloirs ne
// s'écrivent que de près : de loin, leurs étiquettes se chevaucheraient (une file se
// voit alors à sa bande rouge et aux visiteurs alignés ; l'infobulle donne le nombre).
function dessinerEtiquettes(pinceau, etat) {
  const station = stationEnAlarme();
  const detail = niveauDeDetail();
  for (const arete of cy.edges(".arete")) {
    const etatArete = etat.aretes[arete.id()];
    if (etatArete === undefined || estEstompe(arete)) {
      continue;
    }
    if (detail >= 2 && (etatArete.en_marche > 0 || etatArete.en_attente > 0)) {
      let texte = String(etatArete.en_marche);
      if (etatArete.en_attente > 0) {
        texte = texte + " + " + etatArete.en_attente + " en attente";
      }
      const bouts = boutsDuCouloir(arete);
      dessinerEtiquette(pinceau, texte, (bouts.x1 + bouts.x2) / 2, (bouts.y1 + bouts.y2) / 2);
    }
  }
  for (const noeud of cy.nodes().not(".station")) {
    const etatNoeud = etat.noeuds[noeud.id()];
    if (etatNoeud === undefined || estEstompe(noeud)) {
      continue;
    }
    const centre = noeud.position();
    const demiLargeur = noeud.data("largeur") / 2;
    const demiHauteur = noeud.data("hauteur") / 2;
    // Une pièce porte son étiquette en haut ; un moyeu ou un sas, en dessous.
    let y = centre.y + demiHauteur + pixels(10);
    if (noeud.data("type") === "module") {
      y = centre.y - demiHauteur + pixels(4);
    }
    dessinerEtiquette(pinceau, etatNoeud.presents + "/" + noeud.data("capacite"), centre.x, y);
    const coinX = centre.x + demiLargeur;
    const coinY = centre.y - demiHauteur;
    if (etatNoeud.statut === "bloqué") {
      dessinerBadgeBloque(pinceau, coinX, coinY);
    } else if (etatNoeud.statut === "enfumé") {
      dessinerPictoNuage(pinceau, coinX, coinY);
    }
    if (evacuationAffichee.pieges.includes(noeud.id()) && stationDuNoeud(noeud.id()) === station) {
      dessinerAlerte(pinceau, centre.x - demiLargeur, coinY);
    }
  }
}

// Le taux d'occupation de chaque station, à côté de son nom : une pastille de la
// couleur du niveau, et le taux écrit (la couleur seule ne suffit pas).
function dessinerOccupationDesStations(pinceau, etat) {
  if (etat.stations === undefined) {
    return;
  }
  for (const station of cy.nodes(".station")) {
    const occupation = etat.stations[station.id()];
    if (occupation === undefined) {
      continue;
    }
    const nom = placeDuNom(station);
    pinceau.font = "900 " + nom.taille + "px " + POLICE;
    const x = nom.x + pinceau.measureText(station.data("nom")).width + nom.taille * 0.8;
    const y = nom.y + nom.taille * 0.5;
    disque(pinceau, x, y, nom.taille * 0.42 + pixels(3), COULEURS.lisere);
    disque(pinceau, x, y, nom.taille * 0.42, couleurDuNiveau(occupation.niveau));
    pinceau.font = "800 " + nom.taille * 0.8 + "px " + POLICE;
    pinceau.fillStyle = COULEURS.texteDoux;
    pinceau.textBaseline = "middle";
    pinceau.fillText(Math.round(occupation.taux * 100) + " %", x + nom.taille * 0.65, y);
  }
}

// ---- Une image du calque ---------------------------------------------------------------

function dessinerAgents(temps) {
  const pinceau = preparerCalque(document.getElementById("agents"));
  poserLeRepere(pinceau);
  const etat = lecture.dernierEtat;
  const alarme = stationEnAlarme();

  if (etat !== null) {
    dessinerOccupation(pinceau, etat, temps);
  }
  dessinerLampes(pinceau, alarme, temps);
  if (alarme !== "") {
    dessinerAlarme(pinceau, cy.getElementById(alarme), temps);
  }
  dessinerImpulsions(pinceau, temps);
  dessinerLumieresDesCoques(pinceau, temps);
  dessinerFlechesDEvacuation(pinceau, temps);
  dessinerLesVisiteurs(pinceau, temps);
  if (etat !== null) {
    let enFeu = "";
    if (etat.incendie) {
      enFeu = etat.incendie.en_feu;
    }
    dessinerFumee(pinceau, etat, enFeu, temps);
    dessinerFermetures(pinceau, etat);
    // Les flammes passent devant la fumée et les hachures : le foyer reste visible.
    if (enFeu !== "") {
      dessinerFeu(pinceau, cy.getElementById(enFeu), temps);
    }
    dessinerEtiquettes(pinceau, etat);
    dessinerOccupationDesStations(pinceau, etat);
  }
  dessinerEffets(pinceau, temps);
}
