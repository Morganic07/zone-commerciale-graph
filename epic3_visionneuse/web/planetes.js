// Le décor du fond : deux planètes dans le ciel (dessinées par dessinerCiel, scene.js, qui appelle
// planetes() ; leur rotation est lancée par page.js), et des étoiles filantes, lancées ici à des
// moments au hasard. Avec « mouvement réduit », tout reste immobile : planètes au repos, pas
// d'étoile filante.

const MOUVEMENT_REDUIT = window.matchMedia("(prefers-reduced-motion: reduce)");

// ---------- les planètes ----------
//
// Peintes par-dessus les étoiles (elles les cachent, comme un astre réel). Leurs couleurs d'origine
// sortent de la charte : elles sont repeintes en bichromie, la luminosité de chaque pixel choisissant
// une teinte d'une gamme de MAT (stations.js). Le voile mélange cette gamme au bleu nuit du fond :
// plus une planète est loin, plus elle s'y fond.
//
// Deux couches par planète :
// - l'image fixe (détourée, fond noir retiré), repeinte par un filtre SVG : elle porte ce qui est
//   hors du disque (poussière de la grande, petites lunes de la petite), et tient lieu de planète
//   si la rotation ne peut pas tourner (pas de WebGL, texture manquante) ;
// - par-dessus, la surface qui tourne : un canevas WebGL, posé exactement sur le disque, qui
//   reprojette la surface sur une sphère. La surface oscille lentement de part et d'autre
//   (une libration) plutôt que de faire le tour : l'illustration n'a qu'une face, et ses bords,
//   très comprimés, deviendraient flous en passant au centre. L'ombre en croissant, elle, reste
//   fixe : la lumière vient toujours du haut à gauche.
//
// Mesures (faites sur les images d'origine, à la préparation des fichiers de images/) :
// - `disque` = diamètre de la planète / côté de l'image fixe ; `hauteur` = position verticale de son
//   centre dans l'image (0 en haut, 1 en bas) ;
// - `surface` = la texture de la surface sans son ombre peinte, carrée, couvrant exactement le disque ;
// - `eclaire` = le cercle éclairé [x, y, rayon], en rayons du disque depuis son centre (y vers le
//   bas) : le croissant d'ombre est le disque moins ce cercle ; `ombre` = luminance de l'ombre /
//   luminance de l'éclairé, dans l'original.
// (cx, cy, diametre) sont en unités du ciel (viewBox 1600 × 1000).
const PLANETES = [
  // la grande, proche, coupée par le coin bas gauche de l'écran : bleu-violet de la coque
  { image: "images/planete-verte.webp", disque: 0.475, hauteur: 0.5, cx: 40, cy: 1030, diametre: 720, voile: 0.32,
    gamme: [MAT.nuit[1], MAT.nuit[2], MAT.coque[0], MAT.coque[1], MAT.coque[2]], classe: "planete-proche",
    surface: "images/surface-verte.webp", eclaire: [-0.24, -0.16, 0.87], ombre: 0.626,
    // amplitude de la libration (radians) et durée d'un aller-retour (s)
    amplitude: 0.31, periode: 48 },
  // la petite, lointaine, dans le vide à droite, entre la station B et le bord : violet du décor
  { image: "images/planete-rose.webp", disque: 0.648, hauteur: 0.534, cx: 1415, cy: 440, diametre: 92, voile: 0.45,
    gamme: [MAT.nuit[1], MAT.violet[1], MAT.violet[2], MAT.violet[3], MAT.violet[4], MAT.rose[3], MAT.rose[3], MAT.rose[4], MAT.rose[4]],
    classe: "planete-lointaine",
    surface: "images/surface-rose.webp", eclaire: [-0.24, -0.15, 0.87], ombre: 0.939,
    amplitude: 0.35, periode: 70 },
];

function rvb(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}

// La gamme voilée d'une planète : chaque teinte tirée vers le bleu nuit du fond.
function tonsVoiles(p) {
  const nuit = rvb(MAT.nuit[1]);
  return p.gamme.map((hex) => rvb(hex).map((c, k) => c * (1 - p.voile) + nuit[k] * p.voile));
}

// Le SVG des planètes, inséré dans le ciel par dessinerCiel (scene.js).
function planetes() {
  let defs = "", corps = "";
  PLANETES.forEach((p, i) => {
    const tons = tonsVoiles(p);
    const table = (k) => tons.map((t) => t[k].toFixed(3)).join(" ");
    defs += `<filter id="bichromie-${i}" color-interpolation-filters="sRGB">
      <feColorMatrix type="matrix" values="0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0"/>
      <feComponentTransfer><feFuncR type="table" tableValues="${table(0)}"/><feFuncG type="table" tableValues="${table(1)}"/><feFuncB type="table" tableValues="${table(2)}"/></feComponentTransfer>
    </filter>
    <radialGradient id="atmosphere-${i}">
      <stop offset="0.86" stop-color="${MAT.violet[3]}" stop-opacity="0.2"/><stop offset="1" stop-color="${MAT.violet[3]}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="ombre-${i}" cx="0.3" cy="0.28" r="0.85">
      <stop offset="0.45" stop-color="${MAT.nuit[0]}" stop-opacity="0"/><stop offset="1" stop-color="${MAT.nuit[0]}" stop-opacity="0.55"/>
    </radialGradient>
    <clipPath id="disque-${i}"><circle cx="${p.cx}" cy="${p.cy}" r="${p.diametre / 2 - 1}"/></clipPath>
    <mask id="hors-disque-${i}" maskUnits="userSpaceOnUse" x="-200" y="-200" width="2000" height="1400">
      <rect x="-200" y="-200" width="2000" height="1400" fill="#FFF"/><circle cx="${p.cx}" cy="${p.cy}" r="${p.diametre * 0.515}" fill="#000"/>
    </mask>`;
    const cote = p.diametre / p.disque;
    const d = p.diametre;
    // l'atmosphère ne déborde que d'un liseré : le bord de la planète tombe à 0,89 de son rayon
    const rAtm = d * 0.56;
    corps += `<g class="${p.classe}">
      <circle cx="${p.cx}" cy="${p.cy}" r="${rAtm}" fill="url(#atmosphere-${i})"/>
      <image href="${p.image}" x="${p.cx - cote / 2}" y="${p.cy - cote * p.hauteur}" width="${cote}" height="${cote}" filter="url(#bichromie-${i})"/>
      <foreignObject class="surface-tournante" data-planete="${i}" x="${p.cx - d / 2}" y="${p.cy - d / 2}" width="${d}" height="${d}"><canvas xmlns="http://www.w3.org/1999/xhtml"></canvas></foreignObject>
      <circle cx="${p.cx}" cy="${p.cy}" r="${d / 2}" fill="url(#ombre-${i})" clip-path="url(#disque-${i})"/>
    </g>`;
  });
  return `<defs>${defs}</defs>${corps}`;
}

// ---------- la rotation des planètes ----------

const SOMMETS = `
attribute vec2 a;
varying vec2 p;
void main() { p = vec2(a.x, -a.y); gl_Position = vec4(a, 0.0, 1.0); }`;

// p : point du disque, en rayons (y vers le bas). On remonte de l'écran à la sphère (latitude,
// longitude), on décale la longitude de l'angle courant, et on relit la surface à l'endroit où ce
// point se trouvait dans l'illustration. Au-delà du bord de l'illustration (± 90°), on relit en
// miroir : une mince bande au limbe, invisible à cette amplitude.
const FRAGMENTS = `
precision mediump float;
varying vec2 p;
uniform sampler2D surface, gamme;
uniform float angle, ombre, pixel;
uniform vec3 eclaire;
const float PI = 3.14159265;
void main() {
  float r = length(p);
  float alpha = 1.0 - smoothstep(1.0 - 1.5 * pixel, 1.0, r);
  if (alpha <= 0.0) discard;
  float z = sqrt(max(0.0, 1.0 - r * r));
  float lon = atan(p.x, z) + angle;
  if (lon > PI * 0.5) lon = PI - lon;
  if (lon < -PI * 0.5) lon = -PI - lon;
  float x = sqrt(max(0.0, 1.0 - p.y * p.y)) * sin(lon);
  float l = texture2D(surface, vec2(x, p.y) * 0.5 + 0.5).r;
  float e = distance(p, eclaire.xy);
  l *= mix(ombre, 1.0, 1.0 - smoothstep(eclaire.z - pixel, eclaire.z + pixel, e));
  vec3 c = texture2D(gamme, vec2(l, 0.5)).rgb;
  gl_FragColor = vec4(c * alpha, alpha);
}`;

function chargerImage(src) {
  return new Promise((ok, echec) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => echec(new Error(`image introuvable : ${src}`));
    im.src = src;
  });
}

function compiler(gl, type, source) {
  const s = gl.createShader(type);
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

function texture(gl, unite, source, largeur) {
  gl.activeTexture(gl.TEXTURE0 + unite);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  if (largeur) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, largeur, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, source);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
  // les textures ne sont pas en puissances de 2 : pas de mipmap, bords bloqués
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

// La gamme en texture de 256 × 1, interpolée comme feFuncX type="table" : même rendu que le filtre.
function texelsGamme(tons) {
  const n = tons.length - 1;
  const t = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const v = (i / 255) * n;
    const k = Math.min(Math.floor(v), n - 1);
    const f = v - k;
    for (let c = 0; c < 3; c++) t[i * 3 + c] = Math.round((tons[k][c] * (1 - f) + tons[k + 1][c] * f) * 255);
  }
  return t;
}

// Prépare le canevas d'une planète ; renvoie la fonction qui la dessine à un angle donné.
async function preparerSurface(p, canevas) {
  const gl = canevas.getContext("webgl", { premultipliedAlpha: true, antialias: false });
  if (!gl) throw new Error("WebGL indisponible");
  const prog = gl.createProgram();
  gl.attachShader(prog, compiler(gl, gl.VERTEX_SHADER, SOMMETS));
  gl.attachShader(prog, compiler(gl, gl.FRAGMENT_SHADER, FRAGMENTS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(prog, "a");
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);

  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  texture(gl, 0, await chargerImage(p.surface));
  texture(gl, 1, texelsGamme(tonsVoiles(p)), 256);
  const u = (nom) => gl.getUniformLocation(prog, nom);
  gl.uniform1i(u("surface"), 0);
  gl.uniform1i(u("gamme"), 1);
  gl.uniform1f(u("ombre"), p.ombre);
  gl.uniform3f(u("eclaire"), ...p.eclaire);

  return (angle) => {
    // résolution du canevas = sa taille réelle à l'écran (le ciel est mis à l'échelle de la fenêtre)
    const boite = canevas.getBoundingClientRect();
    const cote = Math.max(1, Math.round(boite.width * devicePixelRatio));
    if (canevas.width !== cote) {
      canevas.width = canevas.height = cote;
      gl.viewport(0, 0, cote, cote);
    }
    gl.uniform1f(u("pixel"), 2 / cote);
    gl.uniform1f(u("angle"), angle);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}

// Lance la rotation. Sans WebGL, ou si une texture manque, la planète reste l'image fixe : on retire
// alors le canevas (et on le signale en console). En mouvement réduit, la surface est dessinée une
// fois, au repos, et ne bouge plus.
async function animerPlanetes() {
  const objets = [...document.querySelectorAll("#ciel .surface-tournante")];
  const dessins = [];
  for (const fo of objets) {
    const p = PLANETES[+fo.dataset.planete];
    try {
      dessins.push({ p, dessiner: await preparerSurface(p, fo.querySelector("canvas")) });
      // l'image fixe ne garde que l'extérieur du disque (poussière, lunes) : ses bosses de bord, qui
      // ne tournent pas, trahiraient la surface qui tourne
      fo.previousElementSibling.setAttribute("mask", `url(#hors-disque-${fo.dataset.planete})`);
    } catch (err) {
      console.warn(`Planète fixe (${p.image}) :`, err.message);
      fo.remove();
    }
  }
  if (!dessins.length) return;

  const debut = performance.now();
  let demande = 0, derniere = -Infinity;
  const image = (t) => {
    // 25 images par seconde suffisent : au plus vite, la surface glisse de 15 px par seconde
    if (!MOUVEMENT_REDUIT.matches && t - derniere < 40) {
      demande = requestAnimationFrame(image);
      return;
    }
    derniere = t;
    for (const { p, dessiner } of dessins) {
      const angle = MOUVEMENT_REDUIT.matches ? 0 : p.amplitude * Math.sin((2 * Math.PI * (t - debut)) / 1000 / p.periode);
      dessiner(angle);
    }
    demande = MOUVEMENT_REDUIT.matches ? 0 : requestAnimationFrame(image);
  };
  const relancer = () => {
    cancelAnimationFrame(demande);
    image(performance.now());
  };
  MOUVEMENT_REDUIT.addEventListener("change", relancer);
  // le canevas suit la taille de la fenêtre ; en mouvement réduit, il faut le redessiner soi-même
  window.addEventListener("resize", () => { if (MOUVEMENT_REDUIT.matches) relancer(); });
  relancer();
}

// ---------- les étoiles filantes ----------

// Une étoile filante : un trait lumineux qui file en diagonale puis s'éteint. Son départ,
// sa longueur et sa durée sont tirés au hasard ; elle se retire à la fin de son animation.
function lancerEtoileFilante() {
  const calque = document.getElementById("etoiles-filantes");
  if (!calque || MOUVEMENT_REDUIT.matches) return;
  const etoile = document.createElement("span");
  etoile.className = "etoile-filante";
  // départ dans le haut de l'écran, vers la droite : elle file vers le bas à gauche
  etoile.style.left = 25 + Math.random() * 75 + "%";
  etoile.style.top = Math.random() * 45 + "%";
  etoile.style.setProperty("--longueur", 90 + Math.random() * 110 + "px");
  etoile.style.animationDuration = 0.9 + Math.random() * 0.8 + "s";
  etoile.addEventListener("animationend", () => etoile.remove());
  calque.appendChild(etoile);
}

// Une étoile filante toutes les 2 à 6 secondes, parfois deux d'affilée.
function programmerEtoilesFilantes() {
  setTimeout(() => {
    lancerEtoileFilante();
    if (Math.random() < 0.25) setTimeout(lancerEtoileFilante, 250);
    programmerEtoilesFilantes();
  }, 2000 + Math.random() * 4000);
}

programmerEtoilesFilantes();
