// Les trois stations, dessinées en isométrique avec ISO, à partir de leur plan JSON.
// Le plan reçu est { id, noeuds, aretes }, avec les identifiants du fichier (« A5 », sans préfixe).
// Copie de epic7_interface/maquette/stations.js (la maquette de référence), avec un graphe
// adressable élément par élément pour la page.
//
// Chaque station rend { svg, ancres, sas, positions, etiquette } :
// - `svg` superpose, pièce par pièce et dans l'ordre du peintre, la coque (classe `coque`)
//   et l'intérieur coupé (classe `int`), puis le graphe (classe `graphe`). Le zoom fait varier
//   la variable CSS --coupe : la coque s'efface, l'intérieur et le graphe apparaissent ;
// - `ancres` donne la position 3D du bout des ports des sas, pour y accrocher les gaines ;
// - `sas` et `positions` : la position 3D des sas et de tous les nœuds dans le graphe ;
// - `etiquette` place le nom de la station.
//
// Fidélité au graphe : chaque nœud est placé à partir de ses coordonnées du plan, et chaque
// passage physique (tube, porte, trappe) correspond à une arête. Ce qui n'est pas dans le graphe
// (moyeu de B, ailes, poutres) est de la structure : on n'y circule pas.

const MAT = {
  coque: ["#3D3A85", "#6C66C4", "#9C95E6", "#C9C3FA", "#F1EEFF"],
  violet: ["#3A1C45", "#5B2C66", "#7E407F", "#A15FA2", "#C98CC6"],
  or: ["#7A4A1E", "#B57A34", "#D9A24E", "#EBC166", "#FFE39A"],
  nuit: ["#121A30", "#1C2743", "#2A3A63", "#3B4F84", "#5568A6"],
  cellule: ["#1E2370", "#2B33A0", "#3B46C8", "#5663E0", "#7E8BF2"],
  cyan: ["#1E8C8A", "#2FC4C0", "#5DFFF1", "#A8FFF8", "#E6FFFD"],
  // accents du décor intérieur : le cyan y est réservé au graphe
  rose: ["#5B2C66", "#A15FA2", "#C98CC6", "#E8C3E6", "#FBEAF9"],
  // intérieurs
  // intérieurs clairs, comme les capsules éclairées de la référence
  paroi: ["#4A4794", "#6C66C4", "#8D86D8", "#B3ADEE", "#DAD6FA"],
  sol: ["#2E2C6E", "#3D3A85", "#4F4BA0", "#625DB8", "#7D78CC"],
  mur: ["#3D3A85", "#6C66C4", "#9C95E6", "#C9C3FA", "#F1EEFF"],
  // sol du caisson de C, plus sombre : les pièces et le graphe ressortent dessus
  plancher: ["#141C36", "#1C2743", "#26335C", "#2F3F6E", "#3A4C84"],
};

// Teinte du sol de chaque type de pièce (une moquette par usage).
const MOQUETTE = { quartiers: "#5B2C66", laboratoire: "#1E6E78", serre: "#2A5A5C", entrepot: "#6E4A24" };

const CYAN = "#5DFFF1";
const JAUNE = "#EBC166";
const TYPES_MODULE = ["quartiers", "laboratoire", "serre", "entrepot"];

// ---------- pièces communes ----------

// Trappe de sas vue de face : anneau jaune, porte à boulons, voyant.
function trappe(r, t) {
  let s = `<circle r="${r * 0.86}" fill="${t(-1)}"/><circle r="${r * 0.72}" fill="none" stroke="${JAUNE}" stroke-width="${r * 0.14}"/>`;
  s += `<circle r="${r * 0.5}" fill="${t(1)}"/>`;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    s += `<circle cx="${(Math.cos(a) * r * 0.72).toFixed(1)}" cy="${(Math.sin(a) * r * 0.72).toFixed(1)}" r="${r * 0.05}" fill="${MAT.or[1]}"/>`;
  }
  s += `<rect x="${-r * 0.3}" y="${-r * 0.06}" width="${r * 0.6}" height="${r * 0.12}" rx="${r * 0.06}" fill="${t(-1)}"/><circle r="${r * 0.12}" fill="${CYAN}"/>`;
  return s;
}

// Hublot de bout de module.
function bouchon(r, t) {
  return `<circle r="${r * 0.82}" fill="${t(-1)}"/><circle r="${r * 0.62}" fill="${t(1)}"/><circle r="${r * 0.36}" fill="${CYAN}"/><path d="M${-r * 0.2},${-r * 0.12}a${r * 0.24},${r * 0.24} 0 0 1 ${r * 0.24},${-r * 0.16}" stroke="#E6FFFD" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
}

// Parabole : disque dans un plan incliné, avec ses anneaux.
function parabole(O, r) {
  return ISO.dansPlan(
    O,
    [1, 0, 0],
    [0, 0.6, 0.8],
    `<circle r="${r}" fill="${MAT.or[3]}"/><circle r="${r * 0.78}" fill="${MAT.or[2]}"/><circle r="${r * 0.5}" fill="none" stroke="${MAT.or[4]}" stroke-width="1.2"/><circle r="${r * 0.18}" fill="${MAT.or[1]}"/>`
  );
}

// Feu de position : point lumineux avec halo.
function feu(p, couleur) {
  const [x, y] = ISO.projeter(p);
  return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" fill="${couleur}" opacity="0.25"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.4" fill="${couleur}"/>`;
}

// Bloc de propulseurs : un boîtier sombre et trois tuyères.
function propulseurs(x, y, z) {
  let s = ISO.pave(x, y, z, 16, 16, 9, MAT.nuit, { gauche: DECOR.lisere(3, 2, JAUNE), haut: DECOR.coutures(2, 2) });
  for (const [dx, dy] of [[3, 12], [9, 12], [13, 7]]) {
    s += ISO.cylindre([x + dx, y + dy, z + 9], [0, 0, 1], 5, 2.6, MAT.coque, { n: 12, couvercle: (r) => `<circle r="${r * 0.6}" fill="${MAT.nuit[0]}"/>` });
  }
  return s;
}

// Une pièce habitable : son intérieur, puis sa coque par-dessus (opaque en vue normale,
// presque transparente en coupe).
function enCoupe(coque, interieur) {
  return `<g class="int">${interieur}</g><g class="coque">${coque}</g>`;
}

// Structure qui masquerait l'intérieur en coupe (équipements de toit, voiles) : elle s'efface avec la coque.
function attenue(svg) {
  return `<g class="coque">${svg}</g>`;
}

// Porte dans un plan vertical (O au sol, U horizontal) : cadre jaune, voyant cyan.
function porte(O, U) {
  return ISO.dansPlan(O, U, [0, 0, -1], `<rect x="-7" y="-20" width="14" height="20" rx="5" fill="#141C36" stroke="${JAUNE}" stroke-width="2.2"/><rect x="-3" y="-17" width="6" height="2" rx="1" fill="${MAT.rose[3]}"/>`);
}

// Cône de lumière d'un plafonnier : un trapèze translucide, du plafond au sol.
function cone(haut, bas, demiHaut, demiBas, axe) {
  const decale = (p, k) => [p[0] + axe[0] * k, p[1] + axe[1] * k, p[2]];
  const coins = [decale(haut, -demiHaut), decale(haut, demiHaut), decale(bas, demiBas), decale(bas, -demiBas)].map(ISO.projeter);
  const pts = coins.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const [l0, l1] = coins;
  return `<polygon points="${pts}" fill="#F1EEFF" opacity="0.1"/><line x1="${l0[0].toFixed(1)}" y1="${l0[1].toFixed(1)}" x2="${l1[0].toFixed(1)}" y2="${l1[1].toFixed(1)}" stroke="#F1EEFF" stroke-width="2.4" stroke-linecap="round"/>`;
}

// Mobilier d'une capsule couchée le long de x ou de y, posé sur son sol (hauteur f, demi-largeur hw).
// Repère local : t le long de l'axe, s en travers (s < 0 du côté du fond, le plus loin de l'observateur).
// Dessiné du fond vers l'avant, et par t croissant : l'ordre du peintre est respecté.
function mobilierCapsule(type, c, axe, L, f, hw) {
  const boite = (t, s, lt, ls, h, mat, decor, z = f) =>
    axe === "y"
      ? ISO.pave(c[0] + s - ls / 2, c[1] + t - lt / 2, z, ls, lt, h, mat, decor)
      : ISO.pave(c[0] + t - lt / 2, c[1] + s - ls / 2, z, lt, ls, h, mat, decor);
  const point = (t, s, z) => (axe === "y" ? [c[0] + s, c[1] + t, z] : [c[0] + t, c[1] + s, z]);
  const dirAxe = axe === "y" ? [0, 1, 0] : [1, 0, 0];
  const plafond = -f * 1.55;
  const lumiere = (t) => cone(point(t, 0, plafond), point(t, 0, f), 3, 11, dirAxe);
  const ecran = { gauche: DECOR.plaque(1, 1, 6, 6, 2, 1), droite: DECOR.plaque(1, 1, 6, 6, 2, 1) };
  let s = "";
  if (type === "quartiers") {
    s += boite(9, -hw + 5, 9, 8, 22, MAT.mur, { gauche: DECOR.coutures(1, 3) });
    for (const t of [L * 0.42, L * 0.74]) {
      s += boite(t, -4, 20, 14, 5, MAT.coque);
      s += boite(t - 7, -4, 5, 11, 3, MAT.rose, {}, f + 5);
      s += boite(t + 3, -4, 9, 13, 1.5, MAT.violet, {}, f + 5);
    }
    s += lumiere(L * 0.42) + lumiere(L * 0.74);
  } else if (type === "laboratoire") {
    s += boite(L / 2, -hw + 6, L - 18, 8, 10, MAT.mur, { haut: DECOR.coutures(4, 1) });
    for (const t of [L * 0.28, L * 0.5, L * 0.72]) s += boite(t, -hw + 4, 9, 2, 9, MAT.rose, ecran, f + 10);
    for (const t of [L * 0.35, L * 0.65]) s += boite(t, 6, 5, 5, 5, MAT.violet);
    s += lumiere(L * 0.35) + lumiere(L * 0.68);
  } else if (type === "serre") {
    for (const sr of [-8, 8]) {
      for (const t of [L * 0.22, L * 0.5, L * 0.78]) {
        s += boite(t, sr, 13, 8, 5, MAT.violet);
        for (const dt of [-3.5, 3.5]) {
          const [x, y] = ISO.projeter(point(t + dt, sr, f + 9));
          s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.2" fill="${MAT.rose[1]}"/><circle cx="${(x + 1).toFixed(1)}" cy="${(y - 1.5).toFixed(1)}" r="2.2" fill="${MAT.rose[3]}"/>`;
        }
      }
    }
    s += lumiere(L * 0.36) + lumiere(L * 0.64);
  } else {
    s += boite(L * 0.2, -9, 11, 11, 11, MAT.or, { haut: DECOR.coutures(2, 2) });
    s += boite(L * 0.2, -9, 9, 9, 8, MAT.violet, {}, f + 11);
    s += boite(L * 0.45, -11, 12, 9, 9, MAT.coque, { gauche: DECOR.lisere(3, 2, MAT.rose[2]) });
    s += boite(L * 0.7, -8, 13, 12, 12, MAT.or, { haut: DECOR.coutures(2, 2) });
    s += boite(L * 0.42, 7, 9, 9, 7, MAT.violet);
    s += lumiere(L * 0.3) + lumiere(L * 0.7);
  }
  return s;
}

// Le graphe en 3D : arêtes et nœuds aux positions données, par-dessus la station.
// Chaque arête et chaque nœud est un élément à part, repéré par son identifiant complet
// (« A:A5 », arête « A:A2 vers A:A5 », comme le serveur les écrit) : la page peut ainsi
// colorer l'occupation, estomper ce que la navigation a retiré, ou surligner un chemin.
// Le calque « dynamique », vide au départ, reçoit la fumée et le feu pendant la simulation.
// Les couleurs sont dans style.css (.arete-graphe, .noeud-graphe).
function grapheIso(plan, pos) {
  const P = Object.fromEntries(plan.noeuds.map((n) => [n.id, ISO.projeter(pos(n))]));
  const complet = (id) => plan.id + ":" + id;
  let s = `<g class="graphe">`;
  for (const e of plan.aretes) {
    const [a, b] = [P[e.source], P[e.cible]];
    // une arête interdite aux fauteuils (pmr faux) se dessine en pointillés (style.css)
    s += `<path class="arete-graphe${e.pmr === false ? " non-pmr" : ""}" data-arete="${complet(e.source)} vers ${complet(e.cible)}" d="M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}"/>`;
  }
  s += `<g class="dynamique"></g>`;
  // sas en losange jaune ; carrefours et modules en disque cyan plein ; une cible invisible
  // plus large que la forme, pour viser le nœud à la souris
  for (const n of plan.noeuds) {
    const [x, y] = P[n.id].map((c) => +c.toFixed(1));
    s += `<g class="noeud-graphe" data-noeud="${complet(n.id)}" data-type="${n.type}">`;
    s += `<circle class="cible" cx="${x}" cy="${y}" r="12" fill="transparent"/>`;
    if (n.type === "sas") {
      const k = 6.5;
      s += `<polygon class="forme" points="${x},${y - k} ${x + k},${y} ${x},${y + k} ${x - k},${y}"/>`;
    } else {
      s += `<circle class="forme" cx="${x}" cy="${y}" r="5.4"/>`;
    }
    const w = n.id.length * 5.4 + 8;
    s += `<rect x="${x + 7}" y="${y - 17}" width="${w.toFixed(1)}" height="12" rx="6" fill="#1C2743" stroke="${CYAN}" stroke-width="0.8"/><text x="${(x + 7 + w / 2).toFixed(1)}" y="${y - 8.4}" text-anchor="middle" class="etiquette-iso">${n.id}</text>`;
    s += `</g>`;
  }
  return s + `</g>`;
}

// Position 3D de chaque nœud (identifiant du fichier, sans préfixe) : pour placer les
// visiteurs, la fumée et le feu.
function positionsNoeuds(plan, pos) {
  return Object.fromEntries(plan.noeuds.map((n) => [n.id, pos(n)]));
}

const guideSol = (w, h) => `<line x1="4" y1="${h / 2}" x2="${w - 4}" y2="${h / 2}" stroke="${MAT.coque[3]}" stroke-width="1.4" stroke-dasharray="6 6" opacity="0.35"/>`;

// Position 3D des sas dans le graphe : en mode graphe, les tunnels partent de là.
function positionsSas(plan, pos) {
  return Object.fromEntries(plan.noeuds.filter((n) => n.type === "sas").map((n) => [n.id, pos(n)]));
}

function lies(plan, a, b) {
  return plan.aretes.some((e) => (e.source === a && e.cible === b) || (e.source === b && e.cible === a));
}

function voisins(plan, id) {
  return plan.aretes.flatMap((e) => (e.source === id ? [e.cible] : e.cible === id ? [e.source] : []));
}

// ---------- Station A : la longue poutre habitée, deux grandes ailes solaires ----------
// Plan → monde : les sas aux deux bouts de la poutre, les carrefours dessus, les modules
// en capsules de part et d'autre, exactement à l'abscisse de leur nœud.
function stationA(plan) {
  const C = MAT;
  const N = Object.fromEntries(plan.noeuds.map((n) => [n.id, n]));
  const pos = (n) => {
    if (n.type === "sas") return [n.x < 375 ? -30 : 370, 0, -13];
    return [-30 + n.x * 0.5333, (n.y - 200) * 0.44, n.type === "module" ? -11 : -13];
  };
  const R = 24;
  const L = 72;
  const modules = plan.noeuds.filter((n) => n.type === "module").map((n, i) => ({ n, p: pos(n), type: TYPES_MODULE[i % 4], k: i }));
  const versCouloir = (m) => voisins(plan, m.n.id).some((v) => N[v].type !== "module");

  const capsule = (m) => {
    const loin = m.p[1] < 0;
    const c = [m.p[0], loin ? -102 : 30, 0];
    const mat = m.k % 2 ? C.violet : C.coque;
    const bande = [C.or, C.cyan, C.coque, C.or][m.k % 4];
    const coque = ISO.cylindre(c, [0, 1, 0], L, R, mat, {
      anneaux: [10, 36, 62],
      bandes: [{ de: 20, a: 30, mat: bande }],
      hublots: [{ t: 48, angle: (7 * Math.PI) / 4, r: 5 }],
      couvercle: bouchon,
    });
    let int = ISO.cylindreCoupe(c, [0, 1, 0], L, R, { parois: C.paroi, sol: C.sol, mobilier: ({ f, hw }) => mobilierCapsule(m.type, c, "y", L, f, hw) });
    // trappe vers la poutre, seulement si le graphe relie ce module à un nœud de la poutre
    if (versCouloir(m)) int += porte([m.p[0], loin ? -30 : 30, -R * 0.5], [1, 0, 0]);
    return { x: m.p[0], svg: enCoupe(coque, int) };
  };

  // tube de liaison entre deux capsules voisines, seulement si le graphe les relie
  const liaison = (m1, m2) => {
    const [a, b] = m1.p[0] < m2.p[0] ? [m1, m2] : [m2, m1];
    const y = a.p[1] < 0 ? -66 : 66;
    const c = [a.p[0] + R - 3, y, 0];
    const Lc = b.p[0] - a.p[0] - 2 * R + 6;
    const coque = ISO.cylindre(c, [1, 0, 0], Lc, 9, C.coque, { anneaux: [Lc / 2], n: 18 });
    const int = ISO.cylindreCoupe(c, [1, 0, 0], Lc, 9, { parois: C.paroi, sol: C.sol, n: 18 });
    return { x: (a.p[0] + b.p[0]) / 2, svg: enCoupe(coque, int) };
  };

  const aile = (x, y) => ISO.pave(x, y, 23.5, 120, 58, 3, C.coque, { haut: DECOR.cellules(9, 4, C.cellule) });
  const poutreY = (x, y0, y1) => ({ x, svg: ISO.pave(x - 4, y0, 22, 8, y1 - y0, 6, C.coque, { haut: DECOR.coutures(1, 6) }) });

  const cote = (signe) => {
    const items = [];
    const ms = modules.filter((m) => Math.sign(m.p[1]) === signe);
    for (const m of ms) items.push(capsule(m));
    for (let i = 0; i < ms.length; i++) {
      for (let j = i + 1; j < ms.length; j++) {
        if (lies(plan, ms[i].n.id, ms[j].n.id)) items.push(liaison(ms[i], ms[j]));
      }
    }
    items.push(signe < 0 ? poutreY(90, -268, -22) : poutreY(90, 22, 268));
    items.push(signe < 0 ? poutreY(250, -268, -22) : poutreY(250, 22, 268));
    // par x croissant : du plus lointain au plus proche
    return items.sort((p, q) => p.x - q.x).map((it) => it.svg).join("");
  };

  let s = "";
  for (const x of [30, 190]) s += aile(x, -262) + aile(x, -200);
  s += cote(-1);

  // sas A1 : port, collerette, puis la poutre centrale
  s += enCoupe(ISO.cylindre([-42, 0, 0], [1, 0, 0], 24, 15, C.coque, { anneaux: [8] }), ISO.cylindreCoupe([-42, 0, 0], [1, 0, 0], 24, 15, { parois: C.paroi, sol: C.sol, n: 20 }));
  s += ISO.cylindre([-18, 0, 0], [1, 0, 0], 18, 34, C.or, { anneaux: [9], matCouvercle: C.or });
  s += enCoupe(
    ISO.cylindre([0, 0, 0], [1, 0, 0], 340, 28, C.coque, {
      anneaux: [34, 68, 102, 136, 204, 238, 272, 306],
      bandes: [
        { de: 0, a: 12, mat: C.violet },
        { de: 166, a: 174, mat: C.cyan },
        { de: 328, a: 340, mat: C.violet },
      ],
      hublots: [70, 110, 150, 230, 270, 310].flatMap((t) => [
        { t, angle: Math.PI, r: 5 },
        { t: t + 17, angle: (5 * Math.PI) / 4, r: 4, couleur: JAUNE },
      ]),
    }),
    ISO.cylindreCoupe([0, 0, 0], [1, 0, 0], 340, 28, { parois: C.paroi, sol: C.sol, decorSol: guideSol })
  );
  // ce qui est posé sur le dos de la poutre s'efface en coupe
  s += attenue(
    ISO.pave(86, -22, 26, 8, 44, 6, C.coque) +
      ISO.pave(246, -22, 26, 8, 44, 6, C.coque) +
      ISO.pave(150, -4, 24, 64, 8, 40, C.coque, { gauche: DECOR.avec(DECOR.coutures(4, 1), DECOR.lisere(6, 3, CYAN)), droite: DECOR.lisere(6, 3, CYAN) }) +
      ISO.ligne([30, 0, 26], [30, 0, 74], C.coque[2], 3) +
      parabole([30, 0, 78], 17) +
      propulseurs(4, -8, 22) +
      propulseurs(318, -8, 22)
  );
  s += ISO.cylindre([340, 0, 0], [1, 0, 0], 18, 34, C.or, { anneaux: [9], matCouvercle: C.or });
  s += enCoupe(
    ISO.cylindre([358, 0, 0], [1, 0, 0], 24, 15, C.coque, { anneaux: [8], couvercle: trappe, matCouvercle: C.nuit }),
    ISO.cylindreCoupe([358, 0, 0], [1, 0, 0], 24, 15, { parois: C.paroi, sol: C.sol, n: 20 })
  );

  s += cote(1);
  for (const x of [30, 190]) s += aile(x, 142) + aile(x, 204);
  s += feu([90, -268, 25], JAUNE) + feu([250, -268, 25], CYAN) + feu([90, 268, 25], JAUNE) + feu([250, 268, 25], CYAN);
  s += grapheIso(plan, pos);
  return { svg: s, ancres: { A1: [-42, 0, 0], A12: [382, 0, 0] }, sas: positionsSas(plan, pos), positions: positionsNoeuds(plan, pos), etiquette: [170, -40, 205] }; // au-dessus des ailes lointaines
}

// ---------- Station B : l'anneau habité, six modules autour, un parasol solaire ----------
// Les quatre carrefours sont sur l'anneau, les sas aux bouts est et ouest. Les six modules
// sont à l'extérieur, à la place de leur nœud ; chaque arête qui les touche devient un tube.
// Le moyeu doré et ses rayons sont un cœur technique : aucun nœud, aucun passage.
function stationB(plan) {
  const C = MAT;
  const R = 120;
  const RT = 17; // rayon du tube de l'anneau
  const RM = 24; // rayon d'un module
  const LM = 64; // longueur d'un module (le long de x)
  const N = Object.fromEntries(plan.noeuds.map((n) => [n.id, n]));
  const pos = (n) => {
    if (n.type === "sas") return [n.x < 240 ? -150 : 150, 0, -6];
    const x = n.x - 240;
    const y = (n.y - 150) * 1.2;
    if (n.type === "carrefour") {
      const l = Math.hypot(x, y) || 1;
      return [(x / l) * R, (y / l) * R, -RT * 0.5];
    }
    return [x, y, -RM * 0.5 + 1];
  };

  const pieces = [];
  const ajoute = (centre, svg) => pieces.push({ cle: centre[0] + centre[1] + centre[2], svg });
  const coupeSimple = (c, a, L, r, n) => ISO.cylindreCoupe(c, a, L, r, { parois: C.paroi, sol: C.sol, n });

  // anneau en 16 tronçons tangents
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const p0 = [Math.cos(a0) * R, Math.sin(a0) * R, 0];
    const p1 = [Math.cos(a1) * R, Math.sin(a1) * R, 0];
    const dir = [p1[0] - p0[0], p1[1] - p0[1], 0];
    const L = Math.hypot(dir[0], dir[1]);
    const versVue = dir[0] + dir[1] > 0;
    const depart = versVue ? p0 : p1;
    const axe = versVue ? dir : [-dir[0], -dir[1], 0];
    const mat = i % 4 === 1 ? C.violet : C.coque;
    const centre = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, 0];
    ajoute(centre, enCoupe(
      ISO.cylindre(depart, axe, L + 1.5, RT, mat, { anneaux: [L / 2], hublots: i % 2 ? [{ t: L / 2 + 8, angle: Math.PI, r: 4 }] : [] }),
      coupeSimple(depart, axe, L + 1.5, RT, 20)
    ));
  }
  // rayons du moyeu : structure
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const depart = dx + dy > 0 ? [dx * 32, dy * 32, 6] : [dx * (R - 12), dy * (R - 12), 6];
    ajoute([dx * 70, dy * 70, -1], attenue(ISO.cylindre(depart, [Math.abs(dx), Math.abs(dy), 0], R - 44, 7, C.coque, { anneaux: [20, 44, 66], n: 16 })));
  }

  // les six modules, couchés le long de x, centrés sur leur nœud
  const modules = plan.noeuds.filter((m) => m.type === "module");
  modules.forEach((m, k) => {
    const p = pos(m);
    const c = [p[0] - LM / 2, p[1], 0];
    const mat = k % 2 ? C.violet : C.coque;
    ajoute([p[0], p[1], 0], enCoupe(
      ISO.cylindre(c, [1, 0, 0], LM, RM, mat, {
        anneaux: [10, 54],
        bandes: [{ de: 26, a: 34, mat: k % 2 ? C.or : C.cyan }],
        hublots: [{ t: 18, angle: Math.PI, r: 5 }, { t: 46, angle: Math.PI, r: 5 }],
        couvercle: bouchon,
      }),
      ISO.cylindreCoupe(c, [1, 0, 0], LM, RM, { parois: C.paroi, sol: C.sol, mobilier: ({ f, hw }) => mobilierCapsule(TYPES_MODULE[k % 4], c, "x", LM, f, hw) })
    ));
  });

  // un tube par arête qui touche un module (anneau → module, ou module → module)
  const rogne = (n, dir) => (n.type === "module" ? (Math.abs(dir[0]) > Math.abs(dir[1]) ? LM / 2 - 2 : RM - 2) : RT - 2);
  for (const e of plan.aretes) {
    const u = N[e.source];
    const v = N[e.cible];
    if (u.type !== "module" && v.type !== "module") continue;
    const P = pos(u);
    const Q = pos(v);
    const d = [Q[0] - P[0], Q[1] - P[1], 0];
    const l = Math.hypot(d[0], d[1]);
    const dir = [d[0] / l, d[1] / l, 0];
    const a = [P[0] + dir[0] * rogne(u, dir), P[1] + dir[1] * rogne(u, dir), 0];
    const b = [Q[0] - dir[0] * rogne(v, dir), Q[1] - dir[1] * rogne(v, dir), 0];
    // on part du bout le plus lointain, pour que le couvercle visible soit caché par le module d'arrivée
    const [depart, arrivee] = dir[0] + dir[1] > 0 ? [a, b] : [b, a];
    const axe = [arrivee[0] - depart[0], arrivee[1] - depart[1], 0];
    const L = Math.hypot(axe[0], axe[1]);
    ajoute([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0], enCoupe(
      ISO.cylindre(depart, axe, L, 9, C.coque, { anneaux: [L / 3, (2 * L) / 3], n: 18 }),
      coupeSimple(depart, axe, L, 9, 18)
    ));
  }

  // sas B1 (ouest) et B6 (est)
  ajoute([-R - 26, 0, 0], enCoupe(ISO.cylindre([-R - 44, 0, 0], [1, 0, 0], 30, 12, C.coque, { anneaux: [10] }), coupeSimple([-R - 44, 0, 0], [1, 0, 0], 30, 12, 20)) + ISO.cylindre([-R - 20, 0, 0], [1, 0, 0], 8, 21, C.or));
  ajoute([R + 30, 0, 0], ISO.cylindre([R + 8, 0, 0], [1, 0, 0], 8, 21, C.or, { matCouvercle: C.or }) + enCoupe(ISO.cylindre([R + 14, 0, 0], [1, 0, 0], 30, 12, C.coque, { couvercle: trappe, matCouvercle: C.nuit }), coupeSimple([R + 14, 0, 0], [1, 0, 0], 30, 12, 20)));

  // moyeu doré et sa coupole : structure, sans nœud ; il s'efface en coupe pour ne pas cacher le graphe
  ajoute([0, 0, 0], attenue(ISO.pave(-34, -34, -34, 68, 68, 62, { haut: C.coque, gauche: C.or, droite: C.or }, {
    haut: DECOR.avec(DECOR.coutures(2, 2), DECOR.plaque(10, 10, 20, 14, -1)),
    gauche: DECOR.avec(DECOR.feuilleOr(), DECOR.lisere(8, 3, CYAN)),
    droite: DECOR.avec(DECOR.feuilleOr(), DECOR.plaque(14, 14, 26, 18, -2, 4)),
  }) + ISO.cylindre([0, 0, 28], [0, 0, 1], 22, 22, C.coque, {
    bandes: [{ de: 14, a: 18, mat: C.violet }],
    couvercle: (r) => `<circle r="${r * 0.9}" fill="${C.cyan[1]}"/><circle r="${r * 0.7}" fill="${CYAN}"/><path d="M${-r * 0.4},${-r * 0.2}a${r * 0.5},${r * 0.5} 0 0 1 ${r * 0.5},${-r * 0.3}" stroke="#E6FFFD" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  })));

  pieces.sort((p, q) => p.cle - q.cle);
  let s = pieces.map((p) => p.svg).join("");

  // parasol solaire : un mât sur la coupole, une traverse, deux voiles pendantes (s'efface en coupe)
  const voile = (x) => ISO.pave(x, -2, 98, 180, 4, 120, C.coque, { gauche: DECOR.cellules(10, 7, C.cellule, 4, 2), haut: DECOR.coutures(4, 1) });
  s += attenue(
    ISO.pave(-3, -3, 50, 6, 6, 172, C.coque) +
      ISO.pave(-240, -3, 222, 480, 6, 6, C.coque, { haut: DECOR.coutures(8, 1) }) +
      voile(-230) +
      voile(50) +
      feu([-240, 0, 228], CYAN) +
      feu([240, 0, 228], JAUNE)
  );
  s += grapheIso(plan, pos);
  return { svg: s, ancres: { B1: [-R - 44, 0, 0], B6: [R + 44, 0, 0] }, sas: positionsSas(plan, pos), positions: positionsNoeuds(plan, pos), etiquette: [0, -20, 262] };
}

// Touches dorées sur une face : une trappe cerclée d'or, et de petites plaques aux quatre coins.
function cadreDore(x, y, w, h) {
  return (largeur, hauteur, t) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${t(-1)}" stroke="${MAT.or[3]}" stroke-width="2.5"/><rect x="${x + w / 2 - 5}" y="${y + h / 2 - 1.5}" width="10" height="3" rx="1.5" fill="${MAT.or[3]}"/>`;
}

function coinsDores(taille) {
  return (w, h) => [[3, 3], [w - 3 - taille, 3], [3, h - 3 - taille], [w - 3 - taille, h - 3 - taille]].map(([x, y]) => `<rect x="${x}" y="${y}" width="${taille}" height="${taille}" rx="1.5" fill="${MAT.or[3]}"/>`).join("");
}

// ---------- Station C : le caisson à coque grise, touches dorées, et ses deux ailes articulées ----------
// L'intérieur est une maison de poupée : un couloir central d'un sas à l'autre, une rangée de
// pièces derrière, une devant, une pièce par module. Une porte n'existe que là où le graphe
// a une arête : entre le couloir et une pièce, ou entre deux pièces voisines.
function stationC(plan) {
  const C = MAT;
  const N = Object.fromEntries(plan.noeuds.map((n) => [n.id, n]));
  const X1 = 280;
  const Y = 80; // demi-profondeur du caisson
  const F = -28; // niveau du sol
  const HM = 18; // hauteur des cloisons, coupées bas pour laisser voir les pièces
  const COULOIR = 16; // demi-largeur du couloir
  const pos = (n) => {
    if (n.type === "sas") return [n.x < 260 ? -24 : 306, 0, F + 2];
    return [8 + n.x * 0.52, (n.y - 150) * 0.45, F + 2];
  };

  // ---- l'aménagement, déduit du graphe ----
  const modules = plan.noeuds.filter((n) => n.type === "module").map((n, i) => ({ n, p: pos(n), type: TYPES_MODULE[i % 4] }));
  const rangees = { fond: modules.filter((m) => m.p[1] < 0), avant: modules.filter((m) => m.p[1] > 0) };
  for (const r of Object.values(rangees)) {
    r.sort((a, b) => a.p[0] - b.p[0]);
    r.forEach((m, i) => {
      m.xa = i === 0 ? 0 : (r[i - 1].p[0] + m.p[0]) / 2;
      m.xb = i === r.length - 1 ? X1 : (m.p[0] + r[i + 1].p[0]) / 2;
    });
  }
  const parId = Object.fromEntries(modules.map((m) => [m.n.id, m]));
  const portesCouloir = { fond: [], avant: [] };
  const portesCloison = new Set(); // "x|rangée" des cloisons percées
  for (const e of plan.aretes) {
    const mu = parId[e.source];
    const mv = parId[e.cible];
    if (mu && mv) {
      const g = mu.p[0] < mv.p[0] ? mu : mv; // la cloison percée est à droite du module de gauche
      portesCloison.add(`${g.xb.toFixed(1)}|${g.p[1] < 0 ? "fond" : "avant"}`);
    } else if (mu || mv) {
      const m = mu || mv;
      const autre = pos(N[mu ? e.cible : e.source]);
      const x = Math.min(Math.max(autre[0], m.xa + 10), m.xb - 10);
      portesCouloir[m.p[1] < 0 ? "fond" : "avant"].push(x);
    }
  }

  const cloison = { haut: C.coque, gauche: C.mur, droite: C.mur };
  // mur le long de x, percé de portes larges de 16
  const murX = (y0, y1, portes) => {
    const bords = [0, ...portes.sort((a, b) => a - b).flatMap((x) => [x - 8, x + 8]), X1];
    let s = "";
    for (let i = 0; i < bords.length; i += 2) {
      if (bords[i + 1] - bords[i] > 0.5) s += ISO.pave(bords[i], y0, F, bords[i + 1] - bords[i], y1 - y0, HM, cloison);
    }
    for (const x of portes) s += ISO.face([x - 8, y0, F + 0.2], [16, 0, 0], [0, y1 - y0, 0], C.or, null, [0, 0, 1]);
    return s;
  };
  // cloison le long de y entre deux pièces, percée au milieu si le graphe les relie
  const murY = (x, ya, yb, percee) => {
    if (!percee) return ISO.pave(x - 2, ya, F, 4, yb - ya, HM, cloison);
    const ym = (ya + yb) / 2;
    return ISO.pave(x - 2, ya, F, 4, ym - 8 - ya, HM, cloison) + ISO.face([x - 2, ym - 8, F + 0.2], [4, 0, 0], [0, 16, 0], C.or, null, [0, 0, 1]) + ISO.pave(x - 2, ym + 8, F, 4, yb - ym - 8, HM, cloison);
  };

  const mobilierPiece = (m, ya, yb) => {
    const xa = m.xa + 5, xb = m.xb - 5;
    const w = xb - xa, d = yb - ya;
    const xc = (xa + xb) / 2, yc = (ya + yb) / 2;
    let s = ISO.face([m.xa + 2, ya - 1, F + 0.1], [m.xb - m.xa - 4, 0, 0], [0, yb - ya + 2, 0], Array(5).fill(MOQUETTE[m.type]), null, [0, 0, 1]);
    if (m.type === "quartiers") {
      s += ISO.pave(xa + 2, ya + 3, F, Math.min(24, w - 6), 12, 6, C.coque) + ISO.pave(xa + 2, ya + 3, F + 6, 6, 12, 3, C.rose);
      s += ISO.pave(xa + 2, yb - 15, F, Math.min(24, w - 6), 12, 6, C.coque) + ISO.pave(xa + 2, yb - 15, F + 6, 6, 12, 3, C.rose);
      if (w > 34) s += ISO.pave(xb - 9, ya + 3, F, 7, 9, 22, C.mur, { gauche: DECOR.coutures(1, 3) });
    } else if (m.type === "laboratoire") {
      s += ISO.pave(xa + 2, ya + 3, F, w - 4, 9, 11, C.mur, { haut: DECOR.coutures(3, 1) });
      for (let x = xa + 5; x < xb - 10; x += 14) s += ISO.pave(x, ya + 3, F + 11, 9, 2, 9, C.rose, { gauche: DECOR.plaque(1, 1, 7, 7, 2, 1) });
      s += ISO.pave(xc - 3, yc + 6, F, 6, 6, 6, C.violet);
    } else if (m.type === "serre") {
      for (const y of [ya + 4, yc + 2]) {
        s += ISO.pave(xa + 3, y, F, w - 6, 9, 5, C.violet);
        for (let x = xa + 8; x < xb - 4; x += 8) {
          const [px, py] = ISO.projeter([x, y + 4.5, F + 9]);
          s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4" fill="${C.rose[1]}"/><circle cx="${(px + 1).toFixed(1)}" cy="${(py - 1.5).toFixed(1)}" r="2" fill="${C.rose[3]}"/>`;
        }
      }
    } else {
      s += ISO.pave(xa + 3, ya + 4, F, 12, 12, 12, C.or, { haut: DECOR.coutures(2, 2) }) + ISO.pave(xa + 4, ya + 5, F + 12, 9, 9, 8, C.violet);
      if (w > 30) s += ISO.pave(xb - 16, ya + 6, F, 12, 11, 10, C.coque, { gauche: DECOR.lisere(3, 2, C.rose[2]) });
      s += ISO.pave(xc - 5, yb - 16, F, 11, 11, 9, C.or);
    }
    s += cone([xc, yc, 30], [xc, yc, F], 3, Math.min(14, w / 2 - 2), [1, 0, 0]);
    return s;
  };

  // pièces d'une rangée, cloisons comprises, par x croissant (du plus loin au plus proche)
  const rangee = (nom) => {
    const r = rangees[nom];
    const [ya, yb] = nom === "fond" ? [-Y, -COULOIR - 2] : [COULOIR + 2, Y];
    let s = "";
    r.forEach((m, i) => {
      s += mobilierPiece(m, ya + 2, yb - 2);
      if (i < r.length - 1) s += murY(m.xb, ya, yb, portesCloison.has(`${m.xb.toFixed(1)}|${nom}`));
    });
    return s;
  };

  let int = "";
  int += ISO.face([0, -Y, 32], [X1, 0, 0], [0, 0, -60], C.mur, DECOR.coutures(7, 2), [0, 1, 0]); // mur du fond, vu de l'intérieur
  int += ISO.face([0, Y, 32], [0, -2 * Y, 0], [0, 0, -60], C.mur, DECOR.coutures(4, 2), [1, 0, 0]); // mur ouest
  int += ISO.face([0, -Y, F], [X1, 0, 0], [0, 2 * Y, 0], C.plancher, guideSol, [0, 0, 1]);
  int += rangee("fond");
  int += murX(-COULOIR - 2, -COULOIR + 2, portesCouloir.fond);
  int += murX(COULOIR - 2, COULOIR + 2, portesCouloir.avant);
  int += rangee("avant");

  // ---- la coque et la structure ----
  const AXE = { x: 140, z: 8 };
  const theta = (22 * Math.PI) / 180;
  const largeur = 96;
  const longueur = 78;
  const jeu = 6;
  const cos = Math.cos(theta), sin = Math.sin(theta);
  const V = [largeur * cos, 0, largeur * sin];
  const dessous = [sin * 4, 0, -cos * 4];
  const panneau = (ya) => {
    const O = [AXE.x - (largeur / 2) * cos, ya, AXE.z - (largeur / 2) * sin];
    const U = [0, longueur, 0];
    return (
      ISO.face([O[0] + V[0], O[1], O[2] + V[2]], U, dessous, C.coque, null, [cos, 0, sin]) +
      ISO.face([O[0], O[1] + longueur, O[2]], V, dessous, C.coque, null, [0, 1, 0]) +
      ISO.face(O, U, V, C.coque, DECOR.cellules(6, 7, C.cellule, 3, 1.6), [-sin, 0, cos])
    );
  };
  const charniere = (y) => ISO.cylindre([AXE.x, y, AXE.z], [0, 1, 0], jeu, 4, C.coque, { n: 14 });
  const depart = Y + 40;
  const aile = (cote) => {
    const debuts = [0, 1, 2].map((k) => (cote > 0 ? depart + k * (longueur + jeu) : -(depart + k * (longueur + jeu) + longueur))).sort((a, b) => a - b);
    return debuts.map((ya, k) => panneau(ya) + (k < 2 ? charniere(ya + longueur) : "")).join("");
  };
  const bras = (y0) =>
    ISO.pave(AXE.x - 4, y0, AXE.z - 4, 8, 40, 8, C.coque, { haut: DECOR.coutures(1, 3) }) +
    ISO.cylindre([AXE.x, y0 > 0 ? y0 + 30 : y0, AXE.z], [0, 1, 0], 10, 9, C.or, { anneaux: [5] });

  let s = "";
  s += aile(-1) + bras(-Y - 40);
  s += enCoupe(ISO.cylindre([-36, 0, 0], [1, 0, 0], 26, 14, C.coque, { anneaux: [9] }), ISO.cylindreCoupe([-36, 0, 0], [1, 0, 0], 26, 14, { parois: C.paroi, sol: C.sol, n: 20 }));
  s += ISO.cylindre([-12, 0, 0], [1, 0, 0], 12, 21, C.or);
  const caisson =
    // coque grise comme les autres stations ; l'or n'est plus qu'une touche (trappe, plaques, liseré)
    ISO.pave(0, -Y, -32, X1, 2 * Y, 64, C.coque, {
      haut: DECOR.avec(DECOR.coutures(5, 2), DECOR.plaque(22, 26, 60, 44, -1, 4), cadreDore(30, 34, 44, 28), coinsDores(6)),
      gauche: DECOR.avec(DECOR.coutures(4, 1), DECOR.lisere(6, 4, C.violet[2]), DECOR.fenetres(5, 18, 18, [CYAN, JAUNE, CYAN, CYAN, JAUNE]), DECOR.lisere(50, 3, C.or[3])),
      droite: DECOR.avec(DECOR.coutures(2, 1), DECOR.lisere(6, 4, C.violet[2]), DECOR.plaque(30, 18, 50, 28, -1, 4), cadreDore(92, 18, 36, 28)),
    }) +
    ISO.cylindre([118, -30, 48], [1, 0, 0], 96, 15, C.coque, { anneaux: [16, 80], bandes: [{ de: 40, a: 56, mat: C.or }], couvercle: bouchon }) +
    ISO.pave(150, 26, 32, 70, 30, 12, C.nuit, { gauche: DECOR.lisere(4, 3, CYAN), haut: DECOR.coutures(5, 1) }) +
    propulseurs(250, -56, 32) +
    propulseurs(20, 44, 32) +
    ISO.ligne([60, -40, 32], [60, -40, 72], C.coque[3], 3) +
    feu([60, -40, 74], CYAN);
  s += enCoupe(caisson, int);
  s += ISO.cylindre([280, 0, 0], [1, 0, 0], 12, 21, C.or, { matCouvercle: C.or });
  s += enCoupe(ISO.cylindre([292, 0, 0], [1, 0, 0], 28, 14, C.coque, { anneaux: [10], couvercle: trappe, matCouvercle: C.nuit }), ISO.cylindreCoupe([292, 0, 0], [1, 0, 0], 28, 14, { parois: C.paroi, sol: C.sol, n: 20 }));
  s += bras(Y) + aile(1);
  const bout = depart + 3 * longueur + 2 * jeu;
  s += feu([AXE.x, -bout, AXE.z], CYAN) + feu([AXE.x, bout, AXE.z], JAUNE);
  s += grapheIso(plan, pos);
  return { svg: s, ancres: { C1: [-36, 0, 0], C5: [320, 0, 0] }, sas: positionsSas(plan, pos), positions: positionsNoeuds(plan, pos), etiquette: [140, -30, 135] }; // au-dessus du toit et de ses équipements
}
