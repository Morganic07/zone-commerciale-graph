// La scène : le ciel, les trois stations, les tunnels, les visiteurs, les noms des stations
// et leurs panneaux ; le zoom et le déplacement de la vue ; le passage en coupe des stations,
// par le zoom ou par le mode graphe. Repris de la maquette (epic7_interface/maquette/app.js),
// branché sur le réseau du serveur. Charte : epic7_interface/DESIGN.md.

// Ce qu'on tire du réseau reçu du serveur (/api/reseau).
const SCENE = {
  // Pour chaque station : son plan, avec les identifiants du fichier (« A5 », sans préfixe).
  plans: {},
  // Pour chaque station : son dessin (stations.js).
  dessins: {},
  // Position de chaque station dans la scène ; on peut les faire glisser à la souris.
  placement: {},
  // Les tunnels : [station, sas, station, sas, identifiant de l'arête, accessible en fauteuil].
  tunnels: [],
  // Le nœud complet (« A:A5 ») : sa station, son identifiant du fichier, ses données.
  noeuds: {},
  // Panneaux d'information ouverts : un clic sur le nom d'une station l'affiche ou le masque.
  panneaux: {},
  modeGraphe: false,
  // Appelés par simulation.js et outils.js.
  surClicNoeud: null,
};

// Courbure de chaque tunnel (décalage du point de contrôle de sa courbe, en unités de la scène).
// Les tunnels absents de cette liste sont droits.
const COURBURE_DES_TUNNELS = {
  "A:A12|B:B1": [0, -60],
  "A:A12|C:C1": [0, 40],
  "A:A1|C:C1": [-260, 230],
  "B:B6|C:C5": [150, 0],
};

// Taille à l'écran des noms de station et de leurs panneaux (pixels par unité de dessin).
const TAILLE_REPERES = 0.85;
// Hauteur du panneau d'information d'une station : de quoi loger, sous les barres d'occupation,
// l'identifiant de chaque module (contenuStation).
const HAUTEUR_PANNEAU = 206;

// « A:A5 » → ["A", "A5"].
function decouper(idComplet) {
  const deuxPoints = idComplet.indexOf(":");
  return [idComplet.substring(0, deuxPoints), idComplet.substring(deuxPoints + 1)];
}

// Point 3D d'une station → point de la scène (projection, puis position de la station).
function versScene(station, point) {
  const p = ISO.projeter(point);
  const o = SCENE.placement[station];
  return [p[0] + o[0], p[1] + o[1]];
}

// Position d'un nœud du graphe dans la scène.
function positionNoeud(idComplet) {
  const [station, id] = decouper(idComplet);
  return versScene(station, SCENE.dessins[station].positions[id]);
}

// Bout du port d'un sas, où s'accroche la gaine (ou, à défaut, le sas lui-même).
function boutDuPort(station, sas) {
  const dessin = SCENE.dessins[station];
  return versScene(station, dessin.ancres[sas] || dessin.sas[sas]);
}

// Le point de contrôle de la courbe d'un tunnel, entre p et q.
function controleTunnel(tunnel, p, q) {
  const [cx, cy] = COURBURE_DES_TUNNELS[tunnel[0] + ":" + tunnel[1] + "|" + tunnel[2] + ":" + tunnel[3]] || [0, 0];
  return [(p[0] + q[0]) / 2 + cx, (p[1] + q[1]) / 2 + cy];
}

// Le trajet d'un tunnel, d'un sas du graphe à l'autre : un bout droit du sas au bout de son port,
// la courbe de la gaine (la même que celle dessinée), puis un bout droit jusqu'à l'autre sas.
// La ligne cyan et les visiteurs suivent ce trajet : ils restent ainsi au centre de la gaine.
function trajetTunnel(tunnel) {
  const sasA = positionNoeud(tunnel[0] + ":" + tunnel[1]);
  const sasB = positionNoeud(tunnel[2] + ":" + tunnel[3]);
  const p = boutDuPort(tunnel[0], tunnel[1]);
  const q = boutDuPort(tunnel[2], tunnel[3]);
  return { sasA, p, m: controleTunnel(tunnel, p, q), q, sasB };
}

function cheminTunnel(tunnel) {
  const { sasA, p, m, q, sasB } = trajetTunnel(tunnel);
  const c = (v) => `${v[0].toFixed(1)},${v[1].toFixed(1)}`;
  return `M${c(sasA)}L${c(p)}Q${c(m)} ${c(q)}L${c(sasB)}`;
}

// Un point du trajet d'un tunnel, de t = 0 (sas de la première station) à t = 1 (sas de la seconde),
// réparti selon la longueur parcourue : c'est là que circulent les visiteurs qui l'empruntent.
function pointSurTunnel(tunnel, t) {
  const { sasA, p, m, q, sasB } = trajetTunnel(tunnel);
  const N = 40;
  const points = [sasA];
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const u = 1 - s;
    points.push([u * u * p[0] + 2 * u * s * m[0] + s * s * q[0], u * u * p[1] + 2 * u * s * m[1] + s * s * q[1]]);
  }
  points.push(sasB);
  const longueurs = [0];
  for (let i = 1; i < points.length; i++) longueurs.push(longueurs[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const cible = borne(t, 0, 1) * longueurs[longueurs.length - 1];
  let i = 1;
  while (i < points.length - 1 && longueurs[i] < cible) i++;
  const morceau = longueurs[i] - longueurs[i - 1] || 1;
  const k = (cible - longueurs[i - 1]) / morceau;
  return [points[i - 1][0] + (points[i][0] - points[i - 1][0]) * k, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * k];
}

// ---------- construction, à partir du réseau ----------

const CONSTRUCTEURS = { A: stationA, B: stationB, C: stationC };

function construireScene(reseau) {
  SCENE.plans = {};
  SCENE.dessins = {};
  SCENE.noeuds = {};
  for (const station of reseau.stations) {
    // Le moteur isométrique travaille avec les identifiants du fichier.
    const sansPrefixe = (id) => decouper(id)[1];
    const plan = {
      id: station.id,
      noeuds: station.noeuds.map((n) => ({ ...n, id: sansPrefixe(n.id) })),
      aretes: station.aretes.map((a) => ({ ...a, source: sansPrefixe(a.source), cible: sansPrefixe(a.cible) })),
    };
    SCENE.plans[station.id] = plan;
    // Chaque station est illustrée à la main (stations.js) : une station ajoutée à reseau.json
    // doit d'abord avoir son dessin.
    if (!(station.id in CONSTRUCTEURS)) throw new Error(`la station ${station.id} n'a pas d'illustration (CONSTRUCTEURS, scene.js)`);
    SCENE.dessins[station.id] = CONSTRUCTEURS[station.id](plan);
    if (!(station.id in SCENE.placement)) SCENE.placement[station.id] = [station.x, station.y];
    if (!(station.id in SCENE.panneaux)) SCENE.panneaux[station.id] = station.id === "A";
    for (const n of station.noeuds) SCENE.noeuds[n.id] = { station: station.id, id: sansPrefixe(n.id), donnees: n, fichier: station.fichier };
  }
  SCENE.tunnels = reseau.connexions.map((c) => [...decouper(c.source), ...decouper(c.cible), c.source + " vers " + c.cible, c.pmr]);
  dessinerScene();
}

// La scène a ses calques, de bas en haut : lueur d'une station en feu, tunnels, stations, visiteurs,
// repères (sas, noms, panneaux).
// Quand on déplace une station, seuls son `transform` et les calques de liens sont recalculés.
function dessinerScene() {
  const svg = document.getElementById("scene");
  let s = `<defs><filter id="lueur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter>`;
  s += `<radialGradient id="degrade-feu"><stop offset="0" stop-color="#F68834" stop-opacity="0.55"/><stop offset="1" stop-color="#F68834" stop-opacity="0"/></radialGradient></defs>`;
  s += `<g id="lueurs-feu"></g><g id="tunnels"></g>`;
  for (const id of Object.keys(SCENE.dessins)) {
    s += `<g class="station" data-station="${id}" tabindex="0" aria-label="Station ${id} : glisser ou flèches pour déplacer">${SCENE.dessins[id].svg}</g>`;
  }
  s += `<g id="calque-visiteurs" pointer-events="none"></g>`;
  s += `<g id="reperes" pointer-events="none"></g>`;
  svg.innerHTML = s;
  placerStations();
  cadrer(svg, 20);
  for (const g of svg.querySelectorAll(".station")) brancherGlisser(svg, g);
  brancherNoeuds(svg);
}

function placerStations() {
  const svg = document.getElementById("scene");
  for (const g of svg.querySelectorAll(".station")) {
    const [ox, oy] = SCENE.placement[g.dataset.station];
    g.setAttribute("transform", `translate(${ox},${oy})`);
  }

  // tunnels : des gaines annelées entre les sas ; en coupe (zoom ou mode graphe), elles s'effacent
  // et laissent voir des traits cyan courbes qui partent des sas du graphe, pour qu'il se lise
  // d'un seul tenant d'une station à l'autre
  let gaines = "";
  let traits = "";
  let traitsSeuls = "";
  for (const tunnel of SCENE.tunnels) {
    const p = boutDuPort(tunnel[0], tunnel[1]);
    const q = boutDuPort(tunnel[2], tunnel[3]);
    gaines += gaine(p, controleTunnel(tunnel, p, q), q);
    const d = cheminTunnel(tunnel);
    traits += `<path d="${d}"/>`;
    // un tunnel interdit aux fauteuils se dessine en pointillés, comme les arêtes des stations
    traitsSeuls += `<path class="arete-graphe${tunnel[5] === false ? " non-pmr" : ""}" data-arete="${tunnel[4]}" d="${d}"/>`;
  }
  svg.querySelector("#tunnels").innerHTML =
    `<g class="gaines">${gaines}</g>` +
    `<g class="traits-tunnels"><g fill="none" stroke="#5DFFF1" stroke-width="10" opacity="0.35" filter="url(#lueur)">${traits}</g>${traitsSeuls}</g>`;
  dessinerReperes();
  if (typeof redessinerSimulation === "function") redessinerSimulation();
}

// ---------- le ciel ----------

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
  s += `<g class="nebuleuse" style="animation-duration:14s"><ellipse cx="1250" cy="760" rx="520" ry="340" fill="url(#nebuleuse-bleue)"/></g>`;

  s += `<g class="couche couche-lointaine">`;
  for (let i = 0; i < 80; i++) {
    s += `<circle class="respire" cx="${x()}" cy="${y()}" r="${(2 + r() * 9).toFixed(1)}" fill="#7E407F" ${rythme(7 + r() * 9, 0.15 + r() * 0.35)}/>`;
  }
  s += `</g><g class="couche couche-moyenne">`;
  for (let i = 0; i < 190; i++) {
    const base = 0.4 + r() * 0.6;
    const anim = i % 3 === 0 ? `class="scintille" ${rythme(2 + r() * 3, base)}` : `opacity="${base.toFixed(2)}"`;
    s += `<circle cx="${x()}" cy="${y()}" r="${(0.6 + r() * 1.4).toFixed(1)}" fill="${r() > 0.8 ? "#5DFFF1" : "#C9C3FA"}" ${anim}/>`;
  }
  s += `</g><g class="couche couche-proche">`;
  for (let i = 0; i < 16; i++) {
    const px = +x(), py = +y(), k = 3 + r() * 5;
    s += `<path class="scintille" d="M${px},${py - k}Q${px},${py} ${px + k},${py}Q${px},${py} ${px},${py + k}Q${px},${py} ${px - k},${py}Q${px},${py} ${px},${py - k}Z" fill="${r() > 0.5 ? "#FFFFFF" : "#5DFFF1"}" ${rythme(3 + r() * 4, 0.9)}/>`;
  }
  for (let i = 0; i < 6; i++) {
    const px = x(), py = y();
    s += `<circle class="respire" cx="${px}" cy="${py}" r="9" fill="#FFFFFF" ${rythme(5 + r() * 5, 0.14)}/><circle cx="${px}" cy="${py}" r="3.2" fill="#FFFFFF"/>`;
  }
  s += `</g>`;
  s += planetes(); // planetes.js : par-dessus les étoiles
  svg.innerHTML = s;
}

// ---------- les gaines entre stations ----------

// Gaine annelée le long de la courbe de Bézier p → m → q (coordonnées de la scène).
// Même langage que les stations : aplats en trois tons de la coque, un reflet clair
// côté lumière (en haut à gauche), une ombre de l'autre côté, et des anneaux réguliers,
// chacun fait d'une crête claire et d'un creux sombre.
const GAINE = { rayon: 15, pasAnneau: 10, lumiere: [-0.5, -0.85] };

function gaine(p, m, q) {
  const R = GAINE.rayon;
  const T = MAT.coque;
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
  let s = bande(0, 2 * R + 4, T[0]) + bande(0, 2 * R, T[2]) + bande(-R * 0.5, R * 0.8, T[1]) + bande(R * 0.42, R * 0.7, T[3]);
  // anneaux : une crête claire bombée et son creux sombre, à pas régulier
  let j = 0;
  let cretes = "";
  let creux = "";
  for (let cible = 14; cible < longueur - 14; cible += GAINE.pasAnneau) {
    while (j < ech.length - 1 && ech[j].s < cible) j++;
    const e = ech[j];
    const a = [e.x + e.nx * (R - 1), e.y + e.ny * (R - 1)];
    const b = [e.x - e.nx * (R - 1), e.y - e.ny * (R - 1)];
    const c = [e.x + e.tx * 3.2, e.y + e.ty * 3.2];
    const d = (k) => `M${(a[0] - e.tx * k).toFixed(1)},${(a[1] - e.ty * k).toFixed(1)}Q${(c[0] - e.tx * k).toFixed(1)},${(c[1] - e.ty * k).toFixed(1)} ${(b[0] - e.tx * k).toFixed(1)},${(b[1] - e.ty * k).toFixed(1)}`;
    creux += d(2.6);
    cretes += d(0);
  }
  s += `<path d="${creux}" fill="none" stroke="${T[1]}" stroke-width="1.8" stroke-linecap="round"/>`;
  s += `<path d="${cretes}" fill="none" stroke="${T[4]}" stroke-width="2" stroke-linecap="round" opacity="0.9"/>`;
  s += bande(R * 0.55, 1.6, T[4]);
  // colliers dorés aux deux bouts et à mi-longueur : bouts droits, un collier est une bague
  const collier = (debut, fin) =>
    bande(0, 2 * R + 8, MAT.or[1], debut, fin, "butt") +
    bande(0, 2 * R + 4, MAT.or[3], debut + 1.5, fin - 1.5, "butt") +
    bande(-R * 0.5, R * 0.7, MAT.or[2], debut + 1.5, fin - 1.5, "butt") +
    bande(R * 0.5, R * 0.45, MAT.or[4], debut + 1.5, fin - 1.5, "butt");
  s += collier(0, 12) + collier(longueur - 12, longueur) + collier(longueur / 2 - 6, longueur / 2 + 6);
  return `<g class="gaine">${s}</g>`;
}

// ---------- noms des stations et panneaux d'information ----------

function largeurPilule(texte) {
  return texte.length * 9.2 + 30;
}

function pilule(texte, ouvert) {
  const w = largeurPilule(texte);
  const lisere = ouvert ? ` stroke="#5DFFF1" stroke-width="2.5"` : "";
  return `<rect x="${-w / 2}" y="-15" width="${w}" height="30" rx="15" fill="#7E407F"${lisere}/><rect x="${-w / 2 + 2}" y="-13" width="${w - 4}" height="12" rx="6" fill="#FFFFFF" opacity="0.08"/><text x="0" y="5.5" text-anchor="middle">${texte}</text>`;
}

// Encart HUD : cadre blanc, équerres bleues, ligne de rappel vers l'objet décrit.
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

// Contenu du panneau d'une station : nœuds et sas tirés de son plan ; présents et occupation
// des modules tirés du dernier pas de simulation (ou vides tant qu'aucune ne tourne).
function contenuStation(id) {
  const plan = SCENE.plans[id];
  const etat = typeof etatSimulation === "function" ? etatSimulation() : null;
  const nbSas = plan.noeuds.filter((n) => n.type === "sas").length;
  const capacite = plan.noeuds.reduce((somme, n) => somme + n.capacite_max, 0);
  const modules = plan.noeuds.filter((n) => n.type === "module");
  let presents = "–";
  if (etat) presents = plan.noeuds.reduce((somme, n) => somme + etat.noeuds[id + ":" + n.id].presents, 0);
  let s = `<text x="20" y="34" class="hud-titre">Station ${id}</text><text x="20" y="54" class="hud-sous">${plan.noeuds.length} nœuds, ${nbSas} sas</text>`;
  s += `<text x="20" y="92" class="hud-chiffre">${presents}</text><text x="${String(presents).length >= 3 ? 92 : 78}" y="92" class="hud-unite">présents sur ${capacite}</text>`;
  s += `<text x="20" y="122" class="hud-sous">occupation des modules</text>`;
  // une barre par module, et sous elle l'identifiant du module (« C6 »), comme sur le graphe
  modules.forEach((m, i) => {
    const x = 20 + i * 26;
    const taux = etat ? Math.min(1, etat.noeuds[id + ":" + m.id].taux) : 0;
    const niveau = etat ? etat.noeuds[id + ":" + m.id].niveau : 1;
    const hb = 44 * taux;
    s += `<rect x="${x}" y="${132 + 44 - hb}" width="16" height="${hb}" rx="3" fill="${COULEUR_NIVEAU[niveau]}"/><rect x="${x}" y="132" width="16" height="44" rx="3" fill="none" stroke="#5DFFF1" stroke-opacity="0.25"/>`;
    s += `<text x="${x + 8}" y="191" text-anchor="middle" class="hud-numero">${m.id}</text>`;
  });
  return s;
}

// Occupation (5 niveaux de τ, palette.py) : du cyan pâle au jaune ; l'orange reste au feu.
const COULEUR_NIVEAU = { 1: "#5DFFF1", 2: "#8CF3D2", 3: "#B5E5A9", 4: "#D6D485", 5: "#EBC166" };

// Sas, noms des stations et panneaux. Les noms et panneaux gardent leur taille à l'écran
// quand on zoome ; un panneau qui sortirait de l'écran glisse verticalement.
function dessinerReperes() {
  const svg = document.getElementById("scene");
  const calque = svg.querySelector("#reperes");
  if (!calque) return;
  const coupe = Number(svg.style.getPropertyValue("--coupe") || 0);
  let s = "";
  // en coupe, le graphe montre déjà les sas : les points de la vue extérieure s'effacent
  if (coupe < 1) {
    s += `<g opacity="${(1 - coupe).toFixed(2)}">`;
    // un sas peut servir à plusieurs tunnels : on ne le dessine qu'une fois (les lueurs se cumuleraient)
    const dejaDessines = new Set();
    for (const tunnel of SCENE.tunnels) {
      for (const [station, sas] of [[tunnel[0], tunnel[1]], [tunnel[2], tunnel[3]]]) {
        if (dejaDessines.has(station + ":" + sas)) continue;
        dejaDessines.add(station + ":" + sas);
        const [x, y] = boutDuPort(station, sas);
        s += `<circle cx="${x}" cy="${y}" r="14" fill="#EBC166" opacity="0.3" filter="url(#lueur)"/><circle cx="${x}" cy="${y}" r="6" fill="#EBC166"/><circle cx="${x}" cy="${y}" r="2.4" fill="#FFF6D8"/>`;
      }
    }
    s += `</g>`;
  }
  const ctm = svg.getScreenCTM();
  const echelle = ctm ? TAILLE_REPERES / ctm.a : 1;
  for (const id of Object.keys(SCENE.dessins)) {
    const e = ISO.projeter(SCENE.dessins[id].etiquette);
    const x = e[0] + SCENE.placement[id][0];
    const y = e[1] + SCENE.placement[id][1] - 40;
    const texte = `Station ${id}`;
    const demi = largeurPilule(texte) / 2;
    let g = "";
    if (SCENE.panneaux[id]) {
      const yEcran = ctm ? ctm.d * y + ctm.f : 0;
      const HAUT_LIBRE = 100;
      const BAS_LIBRE = window.innerHeight - 100;
      let decalage = 0;
      const demiHauteur = HAUTEUR_PANNEAU / 2;
      if (yEcran - demiHauteur * TAILLE_REPERES < HAUT_LIBRE) decalage = (HAUT_LIBRE - yEcran) / TAILLE_REPERES + demiHauteur;
      else if (yEcran + demiHauteur * TAILLE_REPERES > BAS_LIBRE) decalage = (BAS_LIBRE - yEcran) / TAILLE_REPERES - demiHauteur;
      g += encartHud([-demi - 3, 0], -demi - 300, -demiHauteur + decalage, 230, HAUTEUR_PANNEAU, contenuStation(id));
    }
    g += `<g class="pilule" data-station="${id}" role="button" tabindex="0" aria-pressed="${SCENE.panneaux[id]}" aria-label="Station ${id} : afficher ou masquer son panneau">${pilule(texte, SCENE.panneaux[id])}</g>`;
    s += `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${echelle.toFixed(3)})">${g}</g>`;
  }
  calque.innerHTML = s;
}

// Un clic (ou Entrée) sur le nom d'une station affiche ou masque son panneau.
function brancherPanneaux() {
  const svg = document.getElementById("scene");
  const basculer = (cible) => {
    const p = cible.closest(".pilule");
    if (!p) return false;
    const id = p.dataset.station;
    SCENE.panneaux[id] = !SCENE.panneaux[id];
    dessinerReperes();
    svg.querySelector(`.pilule[data-station="${id}"]`).focus();
    return true;
  };
  svg.addEventListener("click", (ev) => basculer(ev.target));
  svg.addEventListener("keydown", (ev) => {
    if ((ev.key === "Enter" || ev.key === " ") && basculer(ev.target)) ev.preventDefault();
  });
}

// ---------- les nœuds du graphe : infobulle et clic ----------

// Survoler un nœud en coupe affiche son infobulle ; cliquer dessus le transmet aux outils
// (allumer un feu, voisins de navigation, chemin d'évacuation). Un nœud ne se fait pas glisser :
// le clic ne doit pas démarrer le déplacement de sa station.
function brancherNoeuds(svg) {
  for (const g of svg.querySelectorAll(".noeud-graphe")) {
    g.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    g.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (SCENE.surClicNoeud) SCENE.surClicNoeud(g.dataset.noeud);
    });
    g.addEventListener("pointerenter", (ev) => montrerInfobulle(g.dataset.noeud, ev));
    g.addEventListener("pointermove", (ev) => placerInfobulle(ev));
    g.addEventListener("pointerleave", cacherInfobulle);
  }
}

function montrerInfobulle(idComplet, ev) {
  const noeud = SCENE.noeuds[idComplet];
  const n = noeud.donnees;
  let texte = `Nœud ${noeud.id}\nFichier : donnees/${noeud.fichier}\nType : ${n.type}\nCapacité : ${n.capacite_max} personnes\nCapteur de fumée : ${n.capteur_fumee ? "oui" : "non"}`;
  const etat = typeof etatSimulation === "function" ? etatSimulation() : null;
  if (etat) {
    const e = etat.noeuds[idComplet];
    texte += `\n\nPrésents : ${e.presents} / ${n.capacite_max}\nτ = ${e.taux.toFixed(2).replace(".", ",")} (niveau ${e.niveau})\nFumée : ${Math.round(e.fumee)} / 100\nStatut connu : ${e.statut}`;
  }
  const bulle = document.getElementById("infobulle");
  bulle.textContent = texte;
  bulle.hidden = false;
  placerInfobulle(ev);
}

function placerInfobulle(ev) {
  const bulle = document.getElementById("infobulle");
  bulle.style.left = ev.clientX + 16 + "px";
  bulle.style.top = ev.clientY + 16 + "px";
}

function cacherInfobulle() {
  document.getElementById("infobulle").hidden = true;
}

// ---------- zoom et déplacement de la vue ----------
// La vue d'un SVG est sa viewBox, gardée dans svg._vue : `base` (cadrage d'origine) et `vb` (courante).
// Le zoom vaut base.largeur / vb.largeur. Passé ZOOM.coupeDebut, les coques s'effacent et
// l'intérieur apparaît ; la coupe est complète à ZOOM.coupeFin.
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
  majCoupe(svg);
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
// glisser le fond pour déplacer la vue. Glisser une station reste réservé à son déplacement.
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
// Les outils l'activent eux-mêmes quand leur résultat se dessine sur le graphe.
function choisirModeGraphe(actif) {
  SCENE.modeGraphe = actif;
  const bouton = document.getElementById("mode-graphe");
  bouton.setAttribute("aria-pressed", String(actif));
  bouton.querySelector(".valeur").textContent = actif ? "oui" : "non";
  majCoupe(document.getElementById("scene"));
}

// Le degré de coupe suit le zoom (lissé), sauf en mode graphe où il est complet ;
// les repères sont redessinés à la prochaine image.
let repereEnAttente = false;
function majCoupe(svg) {
  const t = borne((zoomDe(svg) - ZOOM.coupeDebut) / (ZOOM.coupeFin - ZOOM.coupeDebut), 0, 1);
  const lisse = SCENE.modeGraphe ? 1 : t * t * (3 - 2 * t);
  svg.style.setProperty("--coupe", lisse.toFixed(3));
  svg.classList.toggle("en-coupe", lisse > 0);
  // le graphe disparaît : la souris ne « quitte » plus le nœud survolé, on cache son infobulle nous-mêmes
  if (lisse === 0) cacherInfobulle();
  if (!repereEnAttente) {
    repereEnAttente = true;
    requestAnimationFrame(() => {
      repereEnAttente = false;
      dessinerReperes();
    });
  }
}

// ---------- déplacer une station ----------

// Glisser une station au pointeur, ou la déplacer aux flèches quand elle a le focus.
function brancherGlisser(svg, g) {
  const id = g.dataset.station;
  const SEUIL = 4; // px d'écran en dessous desquels on considère un clic, pas un glisser
  let depart = null;

  g.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    depart = { ecran: [ev.clientX, ev.clientY], scene: pointSvg(svg, ev), origine: [...SCENE.placement[id]], glisse: false };
    g.setPointerCapture(ev.pointerId);
  });

  g.addEventListener("pointermove", (ev) => {
    if (!depart) return;
    // relâchement perdu (bouton lâché hors de la fenêtre, par exemple) : on arrête là
    if (ev.buttons === 0) return lacher(ev);
    if (!depart.glisse && Math.hypot(ev.clientX - depart.ecran[0], ev.clientY - depart.ecran[1]) < SEUIL) return;
    depart.glisse = true;
    g.classList.add("glisse");
    const [x, y] = pointSvg(svg, ev);
    SCENE.placement[id] = [depart.origine[0] + x - depart.scene[0], depart.origine[1] + y - depart.scene[1]];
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
      SCENE.placement[id] = [SCENE.placement[id][0] + FLECHES[ev.key][0] * pas, SCENE.placement[id][1] + FLECHES[ev.key][1] * pas];
      placerStations();
    }
  });
}
