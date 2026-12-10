// Assemble la maquette : ciel, stations, tunnels, étiquettes et encart HUD ; zoom et déplacement
// de la vue ; passage en coupe des stations, par le zoom ou par le mode graphe.

// Position de chaque station à l'écran, dans la disposition de reseau.json (A à gauche, B en haut, C en bas).
// Modifiable : on peut faire glisser chaque station à la souris.
const PLACEMENT = { A: [0, 0], B: [1050, -340], C: [980, 400] };
// Construits à partir des plans JSON, une fois chargés (voir demarrer).
let DESSINS = {};

// Tunnels de reseau.json, avec la courbure de chacun (décalage du point de contrôle, en px).
const TUNNELS = [
  ["A", "A12", "B", "B1", [0, -60]],
  ["A", "A12", "C", "C1", [0, 40]],
  ["A", "A1", "C", "C1", [-260, 230]],
  ["B", "B6", "C", "C5", [150, 0]],
];

function ecran(station, ancre) {
  const p = ISO.projeter(DESSINS[station].ancres[ancre]);
  const o = PLACEMENT[station];
  return [p[0] + o[0], p[1] + o[1]];
}

// Position à l'écran du sas tel que le graphe le place (losange jaune).
function ecranSas(station, id) {
  const p = ISO.projeter(DESSINS[station].sas[id]);
  const o = PLACEMENT[station];
  return [p[0] + o[0], p[1] + o[1]];
}

// Générateur pseudo-aléatoire à graine : le ciel est le même à chaque chargement.
function hasard(graine) {
  return () => {
    graine = (graine * 16807) % 2147483647;
    return graine / 2147483647;
  };
}

// Le ciel, en trois couches qui dérivent lentement, chacune à sa vitesse (une légère profondeur),
// sous une nébuleuse très diffuse dont la luminosité monte et descend. Les halos violets
// respirent et une étoile sur trois scintille, chacun à son rythme. Les animations sont en CSS
// (style.css) ; chaque élément reçoit sa durée et son décalage ici, pour que rien ne batte à l'unisson.
// On dessine un peu au-delà du cadre, pour que la dérive ne découvre jamais un bord vide.
function dessinerCiel() {
  const svg = document.getElementById("ciel");
  const r = hasard(7);
  const x = () => (-100 + r() * 1800).toFixed(0);
  const y = () => (-100 + r() * 1200).toFixed(0);
  const rythme = (duree, base) => `style="--o:${base.toFixed(2)};animation-duration:${duree.toFixed(1)}s;animation-delay:${(-r() * duree).toFixed(1)}s"`;
  let s = `<defs>
    <radialGradient id="nebuleuse-bleue"><stop offset="0" stop-color="#3E6BFF" stop-opacity="0.22"/><stop offset="1" stop-color="#3E6BFF" stop-opacity="0"/></radialGradient>
  </defs>`;

  // une nébuleuse : une grande tache de lumière diffuse, loin des stations
  s += `<g class="nebuleuse" style="animation-duration:14s"><ellipse cx="1250" cy="760" rx="520" ry="340" fill="url(#nebuleuse-bleue)"/></g>`;

  // couche lointaine : les halos violets, qui respirent
  s += `<g class="couche couche-lointaine">`;
  for (let i = 0; i < 80; i++) {
    s += `<circle class="respire" cx="${x()}" cy="${y()}" r="${(2 + r() * 9).toFixed(1)}" fill="#7E407F" ${rythme(7 + r() * 9, 0.15 + r() * 0.35)}/>`;
  }
  s += `</g>`;

  // couche moyenne : les petites étoiles, dont une sur trois scintille
  s += `<g class="couche couche-moyenne">`;
  for (let i = 0; i < 190; i++) {
    const base = 0.4 + r() * 0.6;
    const anim = i % 3 === 0 ? `class="scintille" ${rythme(2 + r() * 3, base)}` : `opacity="${base.toFixed(2)}"`;
    s += `<circle cx="${x()}" cy="${y()}" r="${(0.6 + r() * 1.4).toFixed(1)}" fill="${r() > 0.8 ? "#5DFFF1" : "#C9C3FA"}" ${anim}/>`;
  }
  s += `</g>`;

  // couche proche : les étoiles à quatre branches et quelques astres à halo
  s += `<g class="couche couche-proche">`;
  for (let i = 0; i < 16; i++) {
    const px = +x(), py = +y(), k = 3 + r() * 5;
    s += `<path class="scintille" d="M${px},${py - k}Q${px},${py} ${px + k},${py}Q${px},${py} ${px},${py + k}Q${px},${py} ${px - k},${py}Q${px},${py} ${px},${py - k}Z" fill="${r() > 0.5 ? "#FFFFFF" : "#5DFFF1"}" ${rythme(3 + r() * 4, 0.9)}/>`;
  }
  for (let i = 0; i < 6; i++) {
    const px = x(), py = y();
    s += `<circle class="respire" cx="${px}" cy="${py}" r="9" fill="#FFFFFF" ${rythme(5 + r() * 5, 0.14)}/><circle cx="${px}" cy="${py}" r="3.2" fill="#FFFFFF"/>`;
  }
  s += `</g>`;
  s += planetes(); // planetes.js
  svg.innerHTML = s;
}

// Étiquette en pilule centrée sur l'origine du repère courant.
function largeurPilule(texte) {
  return texte.length * 9.2 + 30;
}

function pilule(texte, ouvert) {
  const w = largeurPilule(texte);
  const lisere = ouvert ? ` stroke="#5DFFF1" stroke-width="2.5"` : "";
  return `<rect x="${-w / 2}" y="-15" width="${w}" height="30" rx="15" fill="#7E407F"${lisere}/><rect x="${-w / 2 + 2}" y="-13" width="${w - 4}" height="12" rx="6" fill="#FFFFFF" opacity="0.08"/><text x="0" y="5.5" text-anchor="middle">${texte}</text>`;
}

// Panneaux d'information ouverts, par station : un clic sur le nom de la station les affiche ou les masque.
const PANNEAUX = { A: true, B: false, C: false };
// Valeurs d'exemple de la maquette (212 présents au total, comme dans la barre du haut).
const EXEMPLE = { A: 84, B: 61, C: 67 };
// Taille à l'écran des noms de station et de leurs panneaux (pixels par unité de dessin).
const TAILLE_REPERES = 0.85;

// Encart HUD : cadre blanc, équerres cyan, ligne de rappel vers l'objet décrit.
function encartHud(cible, x, y, w, h, contenu) {
  const coude = [x + w + 40, cible[1]];
  let s = `<g class="hud">`;
  s += `<polyline points="${cible[0]},${cible[1]} ${coude[0]},${coude[1]} ${x + w},${y + h / 2}" fill="none" stroke="#3E6BFF" stroke-width="2.5"/>`;
  s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#1C2743" fill-opacity="0.72" stroke="#FFFFFF" stroke-width="2"/>`;
  s += `<polygon points="${x + w * 0.62},${y} ${x + w},${y} ${x + w},${y + h} ${x + w * 0.34},${y + h}" fill="#3E6BFF" opacity="0.12"/>`;
  const e = 18, d = 9;
  s += `<path d="M${x - d},${y - d + e}V${y - d}H${x - d + e}M${x + w + d - e},${y - d}H${x + w + d}V${y - d + e}M${x + w + d},${y + h + d - e}V${y + h + d}H${x + w + d - e}M${x - d + e},${y + h + d}H${x - d}V${y + h + d - e}" fill="none" stroke="#3E6BFF" stroke-width="3.5"/>`;
  s += `<g transform="translate(${x},${y})">${contenu}</g></g>`;
  return s;
}

// Contenu du panneau d'une station : nœuds et sas tirés de son plan, présents et occupations d'exemple.
function contenuStation(id) {
  const plan = PLANS[id];
  const nbSas = plan.noeuds.filter((n) => n.type === "sas").length;
  const capacite = plan.noeuds.reduce((somme, n) => somme + n.capacite_max, 0);
  const modules = plan.noeuds.filter((n) => n.type === "module");
  const r = hasard(id.charCodeAt(0));
  const occupations = modules.map(() => 0.15 + r() * 0.75);
  let s = `<text x="20" y="34" class="hud-titre">Station ${id}</text><text x="20" y="54" class="hud-sous">${plan.noeuds.length} nœuds, ${nbSas} sas</text>`;
  s += `<text x="20" y="92" class="hud-chiffre">${EXEMPLE[id]}</text><text x="${EXEMPLE[id] >= 100 ? 92 : 78}" y="92" class="hud-unite">présents sur ${capacite}</text>`;
  s += `<text x="20" y="122" class="hud-sous">occupation des modules</text>`;
  // une barre par module, avec son numéro en bas : blanc sur le fond, bleu nuit sur la partie
  // remplie (le même texte, découpé à la hauteur du remplissage), lisible à toute occupation
  occupations.forEach((o, i) => {
    const x = 20 + i * 26;
    const hb = 44 * o;
    const coul = o > 0.75 ? "#EBC166" : "#5DFFF1";
    const numero = modules[i].id.replace(/^\D+/, "");
    const decoupe = `remplissage-${id}-${i}`;
    const chiffre = (couleur) => `<text x="${x + 8}" y="171" text-anchor="middle" class="hud-numero" fill="${couleur}">${numero}</text>`;
    s += `<clipPath id="${decoupe}"><rect x="${x}" y="${132 + 44 - hb}" width="16" height="${hb}"/></clipPath>`;
    s += `<rect x="${x}" y="${132 + 44 - hb}" width="16" height="${hb}" rx="3" fill="${coul}"/><rect x="${x}" y="132" width="16" height="44" rx="3" fill="none" stroke="#5DFFF1" stroke-opacity="0.25"/>`;
    s += chiffre("#F1EEFF") + `<g clip-path="url(#${decoupe})">${chiffre("#1C2743")}</g>`;
  });
  return s;
}

// Gaine annelée le long de la courbe de Bézier p → m → q (coordonnées de la scène).
// Même langage que les stations : aplats en trois tons de la coque, un reflet clair
// côté lumière (en haut à gauche), une ombre de l'autre côté, et des anneaux réguliers,
// chacun fait d'une crête claire et d'un creux sombre.
const GAINE = { rayon: 15, pasAnneau: 10, lumiere: [-0.5, -0.85] };

function gaine(p, m, q) {
  const R = GAINE.rayon;
  const T = MAT.coque; // ["#3D3A85", "#6C66C4", "#9C95E6", "#C9C3FA", "#F1EEFF"]

  // échantillonnage de la courbe : point, tangente, normale tournée vers la lumière
  const N_ECH = 240;
  const ech = [];
  let longueur = 0;
  for (let i = 0; i <= N_ECH; i++) {
    const t = i / N_ECH;
    const u = 1 - t;
    const x = u * u * p[0] + 2 * u * t * m[0] + t * t * q[0];
    const y = u * u * p[1] + 2 * u * t * m[1] + t * t * q[1];
    let tx = 2 * u * (m[0] - p[0]) + 2 * t * (q[0] - m[0]);
    let ty = 2 * u * (m[1] - p[1]) + 2 * t * (q[1] - m[1]);
    const l = Math.hypot(tx, ty) || 1;
    tx /= l;
    ty /= l;
    let nx = -ty, ny = tx;
    if (nx * GAINE.lumiere[0] + ny * GAINE.lumiere[1] < 0) { nx = -nx; ny = -ny; }
    if (i > 0) longueur += Math.hypot(x - ech[i - 1].x, y - ech[i - 1].y);
    ech.push({ x, y, tx, ty, nx, ny, s: longueur });
  }

  // une bande parallèle à l'axe, décalée de `d` vers la lumière
  const bande = (d, epaisseur, couleur, debut = 0, fin = longueur, bout = "round") => {
    const pts = ech.filter((e) => e.s >= debut && e.s <= fin).map((e) => `${(e.x + e.nx * d).toFixed(1)},${(e.y + e.ny * d).toFixed(1)}`);
    return `<polyline points="${pts.join(" ")}" fill="none" stroke="${couleur}" stroke-width="${epaisseur}" stroke-linecap="${bout}" stroke-linejoin="round"/>`;
  };

  let s = "";
  s += bande(0, 2 * R + 4, T[0]); // contour sombre
  s += bande(0, 2 * R, T[2]); // corps
  s += bande(-R * 0.5, R * 0.8, T[1]); // côté ombre
  s += bande(R * 0.42, R * 0.7, T[3]); // côté lumière

  // anneaux : une crête claire bombée et son creux sombre, à pas régulier
  const marge = 14; // on laisse la place des colliers aux deux bouts
  let j = 0;
  let cretes = "";
  let creux = "";
  for (let cible = marge; cible < longueur - marge; cible += GAINE.pasAnneau) {
    while (j < ech.length - 1 && ech[j].s < cible) j++;
    const e = ech[j];
    const bomb = 3.2; // l'anneau se courbe vers l'avant, comme une ellipse vue de biais
    const a = [e.x + e.nx * (R - 1), e.y + e.ny * (R - 1)];
    const b = [e.x - e.nx * (R - 1), e.y - e.ny * (R - 1)];
    const c = [e.x + e.tx * bomb, e.y + e.ty * bomb];
    const d = (k) => `M${(a[0] - e.tx * k).toFixed(1)},${(a[1] - e.ty * k).toFixed(1)}Q${(c[0] - e.tx * k).toFixed(1)},${(c[1] - e.ty * k).toFixed(1)} ${(b[0] - e.tx * k).toFixed(1)},${(b[1] - e.ty * k).toFixed(1)}`;
    creux += d(2.6);
    cretes += d(0);
  }
  s += `<path d="${creux}" fill="none" stroke="${T[1]}" stroke-width="1.8" stroke-linecap="round"/>`;
  s += `<path d="${cretes}" fill="none" stroke="${T[4]}" stroke-width="2" stroke-linecap="round" opacity="0.9"/>`;

  // reflet continu par-dessus les anneaux, comme sur les cylindres des stations
  s += bande(R * 0.55, 1.6, T[4]);

  // colliers dorés aux deux bouts, et un collier à mi-longueur
  // bouts droits : un collier est une bague, pas une pastille
  const collier = (debut, fin) =>
    bande(0, 2 * R + 8, MAT.or[1], debut, fin, "butt") +
    bande(0, 2 * R + 4, MAT.or[3], debut + 1.5, fin - 1.5, "butt") +
    bande(-R * 0.5, R * 0.7, MAT.or[2], debut + 1.5, fin - 1.5, "butt") +
    bande(R * 0.5, R * 0.45, MAT.or[4], debut + 1.5, fin - 1.5, "butt");
  s += collier(0, 12) + collier(longueur - 12, longueur) + collier(longueur / 2 - 6, longueur / 2 + 6);
  return `<g class="gaine">${s}</g>`;
}

// La scène a trois calques : les tunnels dessous, les stations, puis les repères (sas, noms, encart).
// Quand on déplace une station, seuls son `transform` et les deux calques de liens sont recalculés :
// le dessin de la station, lui, ne bouge pas.
function dessinerGlobal() {
  const svg = document.getElementById("scene");
  let s = `<defs><filter id="lueur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter></defs>`;
  s += `<g id="tunnels"></g>`;
  for (const id of ["A", "B", "C"]) {
    s += `<g class="station" data-station="${id}" tabindex="0" aria-label="Station ${id} : glisser ou flèches pour déplacer">${DESSINS[id].svg}</g>`;
  }
  s += `<g id="reperes" pointer-events="none"></g>`;
  svg.innerHTML = s;
  placerStations();
  cadrer(svg, 20);

  for (const g of svg.querySelectorAll(".station")) brancherGlisser(svg, g);
}

// ---------- zoom et déplacement de la vue ----------
// La vue d'un SVG est sa viewBox, gardée dans svg._vue : `base` (cadrage d'origine) et `vb` (courante).
// Le zoom vaut base.largeur / vb.largeur. En vue globale, passé ZOOM.coupeDebut, les coques
// s'effacent et l'intérieur apparaît ; la coupe est complète à ZOOM.coupeFin.
const ZOOM = { min: 0.6, max: 12, coupeDebut: 1.9, coupeFin: 2.8 };

function borne(v, a, b) {
  return Math.min(b, Math.max(a, v));
}

function cadrer(svg, marge) {
  const b = svg.getBBox();
  const vb = [b.x - marge, b.y - marge, b.width + 2 * marge, b.height + 2 * marge];
  svg._vue = { base: vb, vb: [...vb] };
  appliquerVue(svg);
}

function zoomDe(svg) {
  return svg._vue ? svg._vue.base[2] / svg._vue.vb[2] : 1;
}

function appliquerVue(svg) {
  svg.setAttribute("viewBox", svg._vue.vb.map((v) => v.toFixed(2)).join(" "));
  if (svg.id === "scene") majCoupe(svg);
}

// Zoome d'un facteur k (> 1 : on se rapproche) en gardant fixe le point (px, py) de la scène.
function zoomerAutour(svg, k, px, py) {
  const z = zoomDe(svg);
  k = borne(z * k, ZOOM.min, ZOOM.max) / z;
  const v = svg._vue.vb;
  svg._vue.vb = [px - (px - v[0]) / k, py - (py - v[1]) / k, v[2] / k, v[3] / k];
  appliquerVue(svg);
}

function pointSvg(svg, ev) {
  const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse());
  return [p.x, p.y];
}

// Molette (et pincement du pavé tactile, qui arrive en molette avec ctrlKey) pour zoomer,
// glisser le fond pour déplacer la vue. Glisser une station reste réservé au déplacement de la station.
function activerZoom(svg) {
  svg.addEventListener(
    "wheel",
    (ev) => {
      if (!svg._vue) return;
      ev.preventDefault();
      const lignes = ev.deltaMode === 1 ? 16 : 1;
      const k = Math.exp(-ev.deltaY * lignes * (ev.ctrlKey ? 0.01 : 0.0015));
      const [px, py] = pointSvg(svg, ev);
      zoomerAutour(svg, k, px, py);
    },
    { passive: false }
  );

  let prise = null;
  svg.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0 || !svg._vue || ev.target.closest(".station, .pilule")) return;
    prise = { x: ev.clientX, y: ev.clientY, vb: [...svg._vue.vb], echelle: svg.getScreenCTM().a };
    svg.setPointerCapture(ev.pointerId);
    svg.classList.add("deplace");
  });
  const finir = (ev) => {
    if (!prise) return;
    prise = null;
    svg.classList.remove("deplace");
    if (svg.hasPointerCapture(ev.pointerId)) svg.releasePointerCapture(ev.pointerId);
  };
  svg.addEventListener("pointermove", (ev) => {
    if (!prise) return;
    if (ev.buttons === 0) return finir(ev);
    const dx = (ev.clientX - prise.x) / prise.echelle;
    const dy = (ev.clientY - prise.y) / prise.echelle;
    svg._vue.vb = [prise.vb[0] - dx, prise.vb[1] - dy, prise.vb[2], prise.vb[3]];
    appliquerVue(svg);
  });
  svg.addEventListener("pointerup", finir);
  svg.addEventListener("pointercancel", finir);
}

// Mode graphe : les stations restent en coupe, avec leur graphe, quel que soit le zoom.
let modeGraphe = false;
function brancherModeGraphe() {
  const bouton = document.getElementById("mode-graphe");
  bouton.addEventListener("click", () => {
    modeGraphe = !modeGraphe;
    bouton.setAttribute("aria-pressed", String(modeGraphe));
    bouton.querySelector(".valeur").textContent = modeGraphe ? "oui" : "non";    majCoupe(document.getElementById("scene"));
  });
}

// Le degré de coupe suit le zoom (lissé), sauf en mode graphe où il est complet ;
// les repères sont redessinés à la prochaine image.
let repereEnAttente = false;
function majCoupe(svg) {
  const t = borne((zoomDe(svg) - ZOOM.coupeDebut) / (ZOOM.coupeFin - ZOOM.coupeDebut), 0, 1);
  const lisse = modeGraphe ? 1 : t * t * (3 - 2 * t);
  svg.style.setProperty("--coupe", lisse.toFixed(3));
  svg.classList.toggle("en-coupe", lisse > 0);
  if (!repereEnAttente) {
    repereEnAttente = true;
    requestAnimationFrame(() => {
      repereEnAttente = false;
      dessinerReperes();
    });
  }
}

function placerStations() {
  const svg = document.getElementById("scene");
  for (const g of svg.querySelectorAll(".station")) {
    const [ox, oy] = PLACEMENT[g.dataset.station];
    g.setAttribute("transform", `translate(${ox},${oy})`);
  }

  // tunnels : des gaines annelées entre les sas ; en coupe (zoom ou mode graphe), elles s'effacent
  // et laissent voir des traits cyan courbes qui partent des sas du graphe, pour qu'il se lise
  // d'un seul tenant d'une station à l'autre
  let gaines = "";
  let traits = "";
  for (const [s1, a1, s2, a2, [cx, cy]] of TUNNELS) {
    const p = ecran(s1, a1);
    const q = ecran(s2, a2);
    gaines += gaine(p, [(p[0] + q[0]) / 2 + cx, (p[1] + q[1]) / 2 + cy], q);
    const pg = ecranSas(s1, a1);
    const qg = ecranSas(s2, a2);
    traits += `<path d="M${pg[0].toFixed(1)},${pg[1].toFixed(1)}Q${((pg[0] + qg[0]) / 2 + cx).toFixed(1)},${((pg[1] + qg[1]) / 2 + cy).toFixed(1)} ${qg[0].toFixed(1)},${qg[1].toFixed(1)}"/>`;
  }
  svg.querySelector("#tunnels").innerHTML =
    `<g class="gaines">${gaines}</g>` +
    `<g class="traits-tunnels" fill="none" stroke="#5DFFF1" stroke-linecap="round"><g stroke-width="10" opacity="0.35" filter="url(#lueur)">${traits}</g><g stroke-width="4">${traits}</g></g>`;
  dessinerReperes();
}

// Sas, noms des stations et encart HUD. Les noms gardent leur taille à l'écran quand on zoome ;
// l'encart s'efface dès qu'on se rapproche, pour laisser voir l'intérieur.
function dessinerReperes() {
  const svg = document.getElementById("scene");
  const calque = svg.querySelector("#reperes");
  if (!calque) return;
  const z = zoomDe(svg);
  // en coupe, le graphe montre déjà les sas : les points de la vue extérieure s'effacent
  const coupe = Number(svg.style.getPropertyValue("--coupe") || 0);
  let s = "";
  for (const id of ["A", "B", "C"]) {
    if (coupe >= 1) break;
    s += `<g opacity="${(1 - coupe).toFixed(2)}">`;
    for (const ancre of Object.keys(DESSINS[id].ancres)) {
      const [x, y] = ecran(id, ancre);
      s += `<circle cx="${x}" cy="${y}" r="14" fill="#EBC166" opacity="0.3" filter="url(#lueur)"/><circle cx="${x}" cy="${y}" r="6" fill="#EBC166"/><circle cx="${x}" cy="${y}" r="2.4" fill="#FFF6D8"/>`;
    }
    s += `</g>`;
  }
  // Nom de chaque station, et son panneau s'il est ouvert. Les deux sont dessinés dans le repère
  // du nom, à taille constante à l'écran (TAILLE_REPERES px par unité), quel que soit le zoom.
  // Le panneau se place à gauche du nom, sa ligne de rappel part du bord gauche de la pilule.
  const ctm = svg.getScreenCTM();
  const echelle = ctm ? TAILLE_REPERES / ctm.a : 1;
  for (const id of ["A", "B", "C"]) {
    const e = ISO.projeter(DESSINS[id].etiquette);
    const x = e[0] + PLACEMENT[id][0];
    const y = e[1] + PLACEMENT[id][1] - 40;
    const texte = `Station ${id}`;
    const demi = largeurPilule(texte) / 2;
    let g = "";
    if (PANNEAUX[id]) {
      // centré sur le nom, sauf s'il passerait sous les barres du haut ou du bas : il glisse alors
      // verticalement, et sa ligne de rappel fait un coude pour rejoindre le nom
      const yEcran = ctm ? ctm.d * y + ctm.f : 0;
      const HAUT_LIBRE = 100;
      const BAS_LIBRE = window.innerHeight - 100;
      let decalage = 0;
      if (yEcran - 98 * TAILLE_REPERES < HAUT_LIBRE) decalage = (HAUT_LIBRE - yEcran) / TAILLE_REPERES + 98;
      else if (yEcran + 98 * TAILLE_REPERES > BAS_LIBRE) decalage = (BAS_LIBRE - yEcran) / TAILLE_REPERES - 98;
      g += encartHud([-demi - 3, 0], -demi - 300, -98 + decalage, 230, 196, contenuStation(id));
    }
    g += `<g class="pilule" data-station="${id}" role="button" tabindex="0" aria-pressed="${PANNEAUX[id]}" aria-label="Station ${id} : afficher ou masquer son panneau">${pilule(texte, PANNEAUX[id])}</g>`;
    s += `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${echelle.toFixed(3)})">${g}</g>`;
  }
  calque.innerHTML = s;
}

// Un clic (ou Entrée) sur le nom d'une station affiche ou masque son panneau.
// Le calque des repères est redessiné à chaque zoom : on écoute donc sur la scène.
function brancherPanneaux() {
  const svg = document.getElementById("scene");
  const basculer = (cible) => {
    const p = cible.closest(".pilule");
    if (!p) return false;
    const id = p.dataset.station;
    PANNEAUX[id] = !PANNEAUX[id];
    dessinerReperes();
    svg.querySelector(`.pilule[data-station="${id}"]`).focus();
    return true;
  };
  svg.addEventListener("click", (ev) => basculer(ev.target));
  svg.addEventListener("keydown", (ev) => {
    if ((ev.key === "Enter" || ev.key === " ") && basculer(ev.target)) ev.preventDefault();
  });
}

// Glisser une station au pointeur, ou la déplacer aux flèches quand elle a le focus.
function brancherGlisser(svg, g) {
  const id = g.dataset.station;
  const SEUIL = 4; // px d'écran en dessous desquels on considère un clic, pas un glisser
  let depart = null;

  // convertit un point de l'écran en coordonnées de la scène (tient compte de la viewBox)
  const versScene = (ev) => {
    const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return [p.x, p.y];
  };

  g.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    depart = { ecran: [ev.clientX, ev.clientY], scene: versScene(ev), origine: [...PLACEMENT[id]], glisse: false };
    g.setPointerCapture(ev.pointerId);
  });

  g.addEventListener("pointermove", (ev) => {
    if (!depart) return;
    // relâchement perdu (bouton lâché hors de la fenêtre, par exemple) : on arrête là
    if (ev.buttons === 0) return lacher(ev);
    if (!depart.glisse && Math.hypot(ev.clientX - depart.ecran[0], ev.clientY - depart.ecran[1]) < SEUIL) return;
    depart.glisse = true;
    g.classList.add("glisse");
    const [x, y] = versScene(ev);
    PLACEMENT[id] = [depart.origine[0] + x - depart.scene[0], depart.origine[1] + y - depart.scene[1]];
    placerStations();
  });

  const lacher = (ev) => {
    if (!depart) return;
    depart = null;
    g.classList.remove("glisse");
    if (g.hasPointerCapture(ev.pointerId)) g.releasePointerCapture(ev.pointerId);
  };
  g.addEventListener("pointerup", lacher);
  g.addEventListener("pointercancel", lacher);

  const FLECHES = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  g.addEventListener("keydown", (ev) => {
    if (FLECHES[ev.key]) {
      ev.preventDefault();
      const pas = ev.shiftKey ? 60 : 20;
      PLACEMENT[id] = [PLACEMENT[id][0] + FLECHES[ev.key][0] * pas, PLACEMENT[id][1] + FLECHES[ev.key][1] * pas];
      placerStations();
    }
  });
}

const PLANS = {};

async function chargerPlans() {
  for (const id of ["A", "B", "C"]) {
    const rep = await fetch(`../../epic2_donnees/donnees/stations/${id}.json`);
    PLANS[id] = await rep.json();
  }
}

async function demarrer() {
  dessinerCiel();
  animerPlanetes(); // n'attend pas : la rotation démarre quand ses textures sont chargées
  // les stations se construisent à partir de leur plan : il faut les plans d'abord
  await chargerPlans();
  DESSINS = { A: stationA(PLANS.A), B: stationB(PLANS.B), C: stationC(PLANS.C) };
  dessinerGlobal();
  activerZoom(document.getElementById("scene"));
  brancherModeGraphe();
  brancherPanneaux();
  // les noms et panneaux ont une taille fixe à l'écran : on les recalcule si la fenêtre change
  window.addEventListener("resize", dessinerReperes);
}

demarrer();
