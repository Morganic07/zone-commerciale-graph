// Moteur isométrique minimal : projette des volumes 3D en polygones SVG plats.
// Chaque face reçoit une teinte selon son orientation (aplats, pas de dégradé),
// et peut porter un décor dessiné dans son propre repère 2D (grilles, hublots…).

const ISO = (() => {
  const COS30 = Math.cos(Math.PI / 6);
  const VUE = [1, 1, 1]; // une face est visible si sa normale pointe vers l'observateur
  const LUMIERE = normaliser([0.25, 0.6, 1]);
  const SEUILS = [0.15, 0.4, 0.7]; // 4 bandes d'éclairage

  function normaliser(v) {
    const l = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / l, v[1] / l, v[2] / l];
  }
  function plus(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function fois(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function scalaire(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function vectoriel(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }

  function projeter(p) {
    return [(p[0] - p[1]) * COS30, (p[0] + p[1]) * 0.5 - p[2]];
  }

  function visible(normale) { return scalaire(normale, VUE) > 1e-6; }

  // 0 (ombre) à 3 (pleine lumière)
  function bande(normale) {
    const v = scalaire(normaliser(normale), LUMIERE);
    let i = 0;
    while (i < SEUILS.length && v >= SEUILS[i]) i++;
    return i;
  }

  // Un matériau a 5 tons, du plus sombre au plus clair ; une face de bande b prend le ton b+1.
  function teinteur(materiau, b) {
    return (decalage = 0) => materiau[Math.max(0, Math.min(4, b + 1 + decalage))];
  }

  function points(liste) {
    return liste.map((p) => projeter(p).map((c) => c.toFixed(1)).join(",")).join(" ");
  }

  // Matrice SVG qui envoie le repère local (u, v), en unités du monde, sur le parallélogramme O + uU + vV.
  function repere(O, U, V) {
    const o = projeter(O);
    const u = projeter(plus(O, U));
    const v = projeter(plus(O, V));
    const lu = Math.hypot(U[0], U[1], U[2]);
    const lv = Math.hypot(V[0], V[1], V[2]);
    const m = [(u[0] - o[0]) / lu, (u[1] - o[1]) / lu, (v[0] - o[0]) / lv, (v[1] - o[1]) / lv, o[0], o[1]];
    return `matrix(${m.map((c) => c.toFixed(4)).join(",")})`;
  }

  // Une face plane : parallélogramme O, U, V, de normale donnée (sinon U × V).
  function face(O, U, V, materiau, decor, normale) {
    const n = normale || vectoriel(U, V);
    if (!visible(n)) return "";
    const t = teinteur(materiau, bande(n));
    const coins = [O, plus(O, U), plus(plus(O, U), V), plus(O, V)];
    let svg = `<polygon points="${points(coins)}" fill="${t(0)}" stroke="${t(0)}" stroke-width="0.6" stroke-linejoin="round"/>`;
    if (decor) {
      const lu = Math.hypot(U[0], U[1], U[2]);
      const lv = Math.hypot(V[0], V[1], V[2]);
      svg += `<g transform="${repere(O, U, V)}">${decor(lu, lv, t)}</g>`;
    }
    return svg;
  }

  // Pavé aligné sur les axes. Faces vues : dessus, avant gauche (+y), avant droite (+x).
  // `mat` est un matériau ou un objet {haut, gauche, droite} ; `decor` de même forme.
  function pave(x, y, z, w, d, h, mat, decor = {}) {
    const m = Array.isArray(mat) ? { haut: mat, gauche: mat, droite: mat } : mat;
    const x1 = x + w, y1 = y + d, z1 = z + h;
    // arêtes avant du dessus, plus claires : le bord lumineux des illustrations de référence
    const arete = `<polyline points="${points([[x, y1, z1], [x1, y1, z1], [x1, y, z1]])}" fill="none" stroke="${m.haut[4]}" stroke-width="1.2" stroke-linejoin="round" opacity="0.8"/>`;
    return (
      face([x, y1, z1], [w, 0, 0], [0, 0, -h], m.gauche, decor.gauche, [0, 1, 0]) +
      face([x1, y1, z1], [0, -d, 0], [0, 0, -h], m.droite, decor.droite, [1, 0, 0]) +
      face([x, y, z1], [w, 0, 0], [0, d, 0], m.haut, decor.haut, [0, 0, 1]) +
      arete
    );
  }

  // Base orthonormée perpendiculaire à un axe, choisie pour que e2 « descende » à l'écran.
  function basePerpendiculaire(a) {
    const ref = Math.abs(a[2]) > 0.9 ? [1, -1, 0] : [0, 0, 1];
    const e1 = normaliser(vectoriel(a, ref));
    const e2 = normaliser(vectoriel(a, e1));
    return [e1, e2];
  }

  // Cylindre facetté : départ c, axe unitaire a, longueur L, rayon r.
  // options : n (facettes), anneaux [t…], bandes [{de, a, mat}], hublots [{t, angle, r}], couvercle(fn), mat du couvercle
  function cylindre(c, a, L, r, mat, options = {}) {
    const n = options.n || 28;
    a = normaliser(a);
    const [e1, e2] = basePerpendiculaire(a);
    const rayon = (theta, t) => plus(plus(c, fois(a, t)), plus(fois(e1, Math.cos(theta) * r), fois(e2, Math.sin(theta) * r)));
    const facettes = [];
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * Math.PI * 2;
      const t1 = ((i + 1) / n) * Math.PI * 2;
      const mid = (t0 + t1) / 2;
      const normale = plus(fois(e1, Math.cos(mid)), fois(e2, Math.sin(mid)));
      if (visible(normale)) facettes.push({ t0, t1, mid, normale, b: bande(normale) });
    }
    const troncon = (de, jusqua, materiau) =>
      facettes
        .map((f) => {
          const coul = materiau[f.b + 1];
          const pts = [rayon(f.t0, de), rayon(f.t1, de), rayon(f.t1, jusqua), rayon(f.t0, jusqua)];
          return `<polygon points="${points(pts)}" fill="${coul}" stroke="${coul}" stroke-width="0.7"/>`;
        })
        .join("");
    let svg = troncon(0, L, mat);
    for (const bd of options.bandes || []) svg += troncon(bd.de, bd.a, bd.mat);
    // reflet : un filet clair le long de la génératrice la plus éclairée
    let meilleure = null;
    for (const f of facettes) {
      const v = scalaire(f.normale, LUMIERE);
      if (!meilleure || v > meilleure.v) meilleure = { v, theta: f.mid };
    }
    if (meilleure && L > 12) {
      const p0 = projeter(rayon(meilleure.theta, 3));
      const p1 = projeter(rayon(meilleure.theta, L - 3));
      svg += `<line x1="${p0[0].toFixed(1)}" y1="${p0[1].toFixed(1)}" x2="${p1[0].toFixed(1)}" y2="${p1[1].toFixed(1)}" stroke="${mat[4]}" stroke-width="${Math.max(1, r * 0.12).toFixed(1)}" stroke-linecap="round" opacity="0.75"/>`;
    }
    for (const t of options.anneaux || []) {
      const segs = facettes.map((f) => {
        const p0 = projeter(rayon(f.t0, t));
        const p1 = projeter(rayon(f.t1, t));
        return `M${p0[0].toFixed(1)},${p0[1].toFixed(1)}L${p1[0].toFixed(1)},${p1[1].toFixed(1)}`;
      });
      svg += `<path d="${segs.join("")}" stroke="${mat[1]}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
    }
    for (const h of options.hublots || []) {
      const normale = plus(fois(e1, Math.cos(h.angle)), fois(e2, Math.sin(h.angle)));
      if (!visible(normale)) continue;
      const tangente = vectoriel(a, normale);
      const O = rayon(h.angle, h.t);
      const rh = h.r || r * 0.32;
      svg += `<g transform="${repere(O, a, tangente)}"><circle r="${rh + 2}" fill="${mat[1]}"/><circle r="${rh}" fill="${h.couleur || "#5DFFF1"}"/><path d="M${-rh * 0.5},${-rh * 0.2}a${rh * 0.6},${rh * 0.6} 0 0 1 ${rh * 0.6},${-rh * 0.4}" stroke="#E6FFFD" stroke-width="1.2" fill="none" stroke-linecap="round"/></g>`;
    }
    // Le couvercle visible est celui de l'extrémité dont la normale (+a) regarde l'observateur.
    const bout = visible(a) ? L : 0;
    const normaleBout = visible(a) ? a : fois(a, -1);
    if (visible(normaleBout)) {
      const mc = options.matCouvercle || mat;
      const t = teinteur(mc, bande(normaleBout));
      const cercle = [];
      for (let i = 0; i < n; i++) cercle.push(rayon((i / n) * Math.PI * 2, bout));
      svg += `<polygon points="${points(cercle)}" fill="${t(0)}"/>`;
      if (options.couvercle) svg += `<g transform="${repere(plus(c, fois(a, bout)), e1, e2)}">${options.couvercle(r, t)}</g>`;
    }
    return svg;
  }

  // Cylindre coupé : on retire la moitié tournée vers l'observateur pour montrer l'intérieur.
  // Restent la paroi du fond (vue de l'intérieur), un sol plat, le mobilier, et des liserés
  // blanc et cyan sur les bords de la coupe.
  // options : parois (matériau intérieur), sol (matériau), decorSol, mobilier({f, hw, p}), n
  function cylindreCoupe(c, a, L, r, options = {}) {
    const n = options.n || 28;
    a = normaliser(a);
    const [e1, e2] = basePerpendiculaire(a);
    const rayon = (theta, t) => plus(plus(c, fois(a, t)), plus(fois(e1, Math.cos(theta) * r), fois(e2, Math.sin(theta) * r)));
    const parois = options.parois;
    let svg = "";
    const vis = [];
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * Math.PI * 2;
      const t1 = ((i + 1) / n) * Math.PI * 2;
      const mid = (t0 + t1) / 2;
      const normale = plus(fois(e1, Math.cos(mid)), fois(e2, Math.sin(mid)));
      vis.push(visible(normale));
      if (visible(normale)) continue;
      // facette du fond, vue de l'intérieur : éclairée selon sa normale retournée
      const coul = parois[bande(fois(normale, -1)) + 1];
      const pts = [rayon(t0, 0), rayon(t1, 0), rayon(t1, L), rayon(t0, L)];
      svg += `<polygon points="${points(pts)}" fill="${coul}" stroke="${coul}" stroke-width="0.7"/>`;
    }

    // sol plat, à mi-hauteur basse, seulement pour un cylindre couché
    if (Math.abs(a[2]) < 0.5) {
      const f = -r * 0.5;
      const hw = Math.sqrt(r * r - f * f);
      const p = normaliser([-a[1], a[0], 0]);
      const O = plus(plus(c, fois(p, -hw)), [0, 0, f]);
      svg += face(O, fois(a, L), fois(p, 2 * hw), options.sol, options.decorSol, [0, 0, 1]);
      if (options.mobilier) svg += options.mobilier({ f, hw, p });
    }

    // liserés de coupe : les deux génératrices où la coque est tranchée, et les anneaux des bouts
    const traits = [];
    for (let i = 0; i < n; i++) {
      if (vis[i] !== vis[(i + 1) % n]) {
        const th = ((i + 1) / n) * Math.PI * 2;
        traits.push([projeter(rayon(th, 0)), projeter(rayon(th, L))]);
      }
    }
    let d = traits.map(([p0, p1]) => `M${p0[0].toFixed(1)},${p0[1].toFixed(1)}L${p1[0].toFixed(1)},${p1[1].toFixed(1)}`).join("");
    for (const t of [0, L]) {
      const cercle = [];
      for (let i = 0; i <= n; i++) cercle.push(projeter(rayon((i / n) * Math.PI * 2, t)));
      d += "M" + cercle.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join("L");
    }
    svg += `<path d="${d}" fill="none" stroke="#F1EEFF" stroke-width="${Math.max(2, r * 0.13).toFixed(1)}" stroke-linejoin="round" stroke-linecap="round"/>`;
    // filet violet clair au cœur du liseré blanc (le cyan est réservé au graphe)
    svg += `<path d="${d}" fill="none" stroke="#A15FA2" stroke-width="${Math.max(0.8, r * 0.05).toFixed(1)}" stroke-linejoin="round" stroke-linecap="round"/>`;
    return svg;
  }

  function ligne(p1, p2, couleur, epaisseur = 2) {
    const a = projeter(p1);
    const b = projeter(p2);
    return `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${couleur}" stroke-width="${epaisseur}" stroke-linecap="round"/>`;
  }

  // Décor dessiné dans un plan quelconque (cercle, boucle d'antenne…).
  function dansPlan(O, U, V, contenu) {
    return `<g transform="${repere(O, U, V)}">${contenu}</g>`;
  }

  return { projeter, pave, cylindre, cylindreCoupe, face, ligne, dansPlan, normaliser };
})();

// Décors réutilisables, en coordonnées locales d'une face (largeur w, hauteur h, teinteur t).
const DECOR = {
  // Grille de cellules solaires avec quelques reflets en diagonale.
  cellules(cols, rangs, palette, marge = 3, jeu = 1.6) {
    return (w, h, t) => {
      const cw = (w - 2 * marge - (cols - 1) * jeu) / cols;
      const ch = (h - 2 * marge - (rangs - 1) * jeu) / rangs;
      let s = `<rect x="0" y="0" width="${w}" height="${h}" fill="${t(-1)}"/>`;
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rangs; j++) {
          const reflet = (i + j * 2) % 7 === 0 || (i * 3 + j) % 11 === 0;
          const coul = reflet ? palette[4] : (i + j) % 2 ? palette[2] : palette[3];
          s += `<rect x="${(marge + i * (cw + jeu)).toFixed(1)}" y="${(marge + j * (ch + jeu)).toFixed(1)}" width="${cw.toFixed(1)}" height="${ch.toFixed(1)}" rx="0.8" fill="${coul}"/>`;
        }
      }
      // longeron central clair
      s += `<rect x="0" y="${(h / 2 - 0.9).toFixed(1)}" width="${w}" height="1.8" fill="${t(1)}" opacity="0.7"/>`;
      return s;
    };
  },

  // Coutures de panneaux de coque + rivets aux coins.
  coutures(nx, ny) {
    return (w, h, t) => {
      let s = "";
      for (let i = 1; i < nx; i++) s += `<line x1="${(w * i) / nx}" y1="2" x2="${(w * i) / nx}" y2="${h - 2}" stroke="${t(-1)}" stroke-width="1"/>`;
      for (let j = 1; j < ny; j++) s += `<line x1="2" y1="${(h * j) / ny}" x2="${w - 2}" y2="${(h * j) / ny}" stroke="${t(-1)}" stroke-width="1"/>`;
      for (const [x, y] of [[4, 4], [w - 4, 4], [4, h - 4], [w - 4, h - 4]]) s += `<circle cx="${x}" cy="${y}" r="1.3" fill="${t(1)}"/>`;
      return s;
    };
  },

  // Plusieurs décors superposés.
  avec(...decors) {
    return (w, h, t) => decors.map((d) => d(w, h, t)).join("");
  },

  // Rectangle inséré (trappe, plaque d'équipement).
  plaque(x, y, pw, ph, decalage = -1, rayon = 2) {
    return (w, h, t) => `<rect x="${x}" y="${y}" width="${pw}" height="${ph}" rx="${rayon}" fill="${t(decalage)}"/>`;
  },

  // Rangée de fenêtres éclairées.
  fenetres(n, y, fh, couleurs) {
    return (w, h, t) => {
      let s = "";
      const fw = (w - 16) / n - 6;
      for (let i = 0; i < n; i++) {
        const x = 8 + i * (fw + 6) + 3;
        s += `<rect x="${x}" y="${y - 2}" width="${fw}" height="${fh + 4}" rx="4" fill="${t(-2)}"/>`;
        s += `<rect x="${x + 2}" y="${y}" width="${fw - 4}" height="${fh}" rx="3" fill="${couleurs[i % couleurs.length]}"/>`;
        s += `<rect x="${x + 4}" y="${y + 2}" width="${(fw - 8) * 0.35}" height="2" rx="1" fill="#FFFFFF" opacity="0.7"/>`;
      }
      return s;
    };
  },

  // Feuille d'or froissée : facettes plus claires ou plus sombres.
  feuilleOr() {
    return (w, h, t) => {
      let s = "";
      const pas = 22;
      for (let x = 0; x < w - 4; x += pas) {
        for (let y = 0; y < h - 4; y += pas * 0.8) {
          const k = (x * 7 + y * 13) % 5;
          if (k === 0) s += `<polygon points="${x + 3},${y + 4} ${x + pas - 2},${y + 2} ${x + pas * 0.6},${y + pas * 0.7}" fill="${t(1)}" opacity="0.8"/>`;
          if (k === 2) s += `<polygon points="${x + 6},${y + pas * 0.7} ${x + pas},${y + 6} ${x + pas * 0.9},${y + pas * 0.75}" fill="${t(-1)}" opacity="0.6"/>`;
        }
      }
      return s;
    };
  },

  // Bande lumineuse (cyan) le long d'une face.
  lisere(y, epaisseur, couleur) {
    return (w) => `<rect x="4" y="${y}" width="${w - 8}" height="${epaisseur}" rx="${epaisseur / 2}" fill="${couleur}"/>`;
  },
};
