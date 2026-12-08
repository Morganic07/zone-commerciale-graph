// Les indicateurs : la rangée de pastilles en haut du plan (les nombres glissent vers
// leur nouvelle valeur), et la courbe des personnes encore à bord, dessinée à la main en
// SVG : en petit dans son bouton, en grand dans son tiroir.

// Pour chaque carte : la valeur visée, la valeur affichée (qui la rejoint peu à peu), et
// la façon de l'écrire. Une valeur null s'écrit « — » : rien à mesurer pour l'instant.
const cartes = {
  presents: {cible: 0, affiche: 0, unite: ""},
  occupation: {cible: 0, affiche: 0, unite: " %"},
  sauves: {cible: null, affiche: 0, unite: ""},
  pieges: {cible: null, affiche: 0, unite: ""},
  duree: {cible: null, affiche: 0, unite: " s"}
};

// L'historique de la courbe : un point par pas. « reseau » : les visiteurs présents dans
// tout le réseau ; « station » : ceux encore à bord de la station en feu, depuis l'alarme.
const historique = {reseau: [], station: []};

// Dernière annonce aux lecteurs d'écran, pour ne pas en faire une à chaque pas.
const annonce = {temps: 0};

// Change la valeur visée d'une carte. Un sauvé ou un piégé de plus fait sauter le nombre
// de sa carte, pour attirer l'œil.
function viser(nom, valeur) {
  const carte = cartes[nom];
  const compteDesPersonnes = nom === "sauves" || nom === "pieges";
  if (compteDesPersonnes && valeur !== null && carte.cible !== null && valeur > carte.cible) {
    const nombre = document.getElementById("ind-" + nom);
    nombre.classList.remove("saute");
    // Lire offsetWidth force le navigateur à oublier l'ancienne animation, pour la rejouer.
    void nombre.offsetWidth;
    nombre.classList.add("saute");
  }
  carte.cible = valeur;
}

// Écrit l'état reçu du serveur dans les cartes, ajoute un point à la courbe, et prépare
// l'annonce pour les lecteurs d'écran.
function mettreAJourIndicateurs(resultat) {
  const compteurs = resultat.compteurs;
  const presents = compteurs.noeud + compteurs.arete + compteurs.attente;
  viser("presents", presents);

  // L'occupation maximale : le plus grand taux d'un nœud, et le nœud qui l'atteint.
  let tauxMaximal = 0;
  let noeudMaximal = "";
  for (const id in resultat.noeuds) {
    if (resultat.noeuds[id].taux > tauxMaximal) {
      tauxMaximal = resultat.noeuds[id].taux;
      noeudMaximal = id;
    }
  }
  viser("occupation", Math.round(tauxMaximal * 100));
  // Le nœud le plus occupé s'écrit dans l'infobulle de la pastille.
  let detail = "Occupation maximale d'un nœud";
  if (noeudMaximal !== "") {
    detail = detail + " : au nœud " + noeudMaximal.replace(":", " · ");
  }
  document.getElementById("pastille-occupation").title = detail;

  const incendie = resultat.incendie;
  if (incendie && incendie.alarme) {
    viser("sauves", incendie.sauves);
    viser("pieges", incendie.pieges);
    viser("duree", incendie.duree);
    historique.station.push([resultat.pas, incendie.a_bord]);
  } else {
    viser("sauves", null);
    viser("pieges", null);
    viser("duree", null);
  }
  const cartePieges = document.querySelector(".indicateur-pieges");
  cartePieges.classList.toggle("alerte", incendie && incendie.alarme && incendie.pieges > 0);

  historique.reseau.push([resultat.pas, presents]);
  dessinerCourbe();
  annoncer(false);
}

// Une phrase qui résume les indicateurs, lue par les lecteurs d'écran. Pendant la
// lecture, au plus une toutes les 5 secondes ; `toutDeSuite` pour un pas joué seul.
function annoncer(toutDeSuite) {
  const maintenant = performance.now();
  if (!toutDeSuite && maintenant - annonce.temps < 5000) {
    return;
  }
  annonce.temps = maintenant;
  let phrase = cartes.presents.cible + " visiteurs présents, occupation maximale "
    + cartes.occupation.cible + " %.";
  if (cartes.sauves.cible !== null) {
    phrase = phrase + " " + cartes.sauves.cible + " sauvés, " + cartes.pieges.cible + " piégés.";
  }
  if (cartes.duree.cible !== null) {
    phrase = phrase + " Évacuation terminée en " + cartes.duree.cible + " secondes.";
  }
  document.getElementById("indicateurs-annonce").textContent = phrase;
}

// À chaque image : chaque nombre fait un bout du chemin vers sa valeur visée (ease-out :
// vite au début, lentement à la fin).
function animerIndicateurs() {
  for (const nom in cartes) {
    const carte = cartes[nom];
    const nombre = document.getElementById("ind-" + nom);
    let texte = "—";
    if (carte.cible !== null) {
      if (MOUVEMENT_REDUIT || Math.abs(carte.cible - carte.affiche) < 0.5) {
        carte.affiche = carte.cible;
      } else {
        carte.affiche = carte.affiche + (carte.cible - carte.affiche) * 0.15;
      }
      texte = Math.round(carte.affiche) + carte.unite;
    }
    if (nombre.textContent !== texte) {
      nombre.textContent = texte;
    }
  }
}

// Remet les cartes et la courbe à zéro, pour une nouvelle simulation.
function effacerIndicateurs() {
  cartes.presents.cible = 0;
  cartes.occupation.cible = 0;
  cartes.sauves.cible = null;
  cartes.pieges.cible = null;
  cartes.duree.cible = null;
  historique.reseau = [];
  historique.station = [];
  document.getElementById("pastille-occupation").title = "Occupation maximale d'un nœud";
  document.querySelector(".indicateur-pieges").classList.remove("alerte");
  dessinerCourbe();
}

// ---- La courbe -------------------------------------------------------------------------

// Un « joli » pas de graduation, pour qu'un axe qui va jusqu'à `maximum` ait 3 à 5 traits :
// 1, 2 ou 5, multiplié par une puissance de 10.
function pasDeGraduation(maximum) {
  const brut = maximum / 4;
  const puissance = Math.pow(10, Math.floor(Math.log10(brut)));
  for (const facteur of [1, 2, 5, 10]) {
    if (facteur * puissance >= brut) {
      return facteur * puissance;
    }
  }
  return 10 * puissance;
}

// Une ligne de la courbe, en SVG : la liste de ses points, à l'échelle du dessin.
function points(serie, versX, versY) {
  const morceaux = [];
  for (const [temps, nombre] of serie) {
    morceaux.push(versX(temps).toFixed(1) + "," + versY(nombre).toFixed(1));
  }
  return morceaux.join(" ");
}

// La petite courbe du bouton du tiroir : les personnes à bord, sans graduations.
function dessinerMiniCourbe() {
  const svg = document.getElementById("mini-courbe");
  const serie = historique.reseau;
  if (serie.length < 2) {
    svg.innerHTML = "<line x1='2' y1='20' x2='62' y2='20' stroke='#9D93FF' stroke-width='2'/>";
    return;
  }
  let maximum = 1;
  for (const [, nombre] of serie) {
    maximum = Math.max(maximum, nombre);
  }
  const debut = serie[0][0];
  const duree = Math.max(1, serie[serie.length - 1][0] - debut);
  const morceaux = [];
  for (const [temps, nombre] of serie) {
    morceaux.push((2 + (temps - debut) / duree * 60).toFixed(1) + "," + (21 - nombre / maximum * 18).toFixed(1));
  }
  svg.innerHTML = "<polyline points='" + morceaux.join(" ") + "' fill='none' stroke='#9D93FF'"
    + " stroke-width='2' stroke-linejoin='round' stroke-linecap='round'/>";
}

// Dessine la courbe : le temps (s) en abscisse, les personnes en ordonnée, avec les
// graduations. Le tracé est fait à la main, en écrivant le SVG.
function dessinerCourbe() {
  dessinerMiniCourbe();
  const svg = document.getElementById("courbe");
  const largeur = svg.clientWidth;
  const hauteur = svg.clientHeight;
  if (largeur === 0 || hauteur === 0) {
    return;
  }
  const marge = {gauche: 34, droite: 22, haut: 8, bas: 20};

  let tempsMax = 60;
  let nombreMax = 10;
  for (const serie of [historique.reseau, historique.station]) {
    for (const [temps, nombre] of serie) {
      tempsMax = Math.max(tempsMax, temps);
      nombreMax = Math.max(nombreMax, nombre);
    }
  }
  const pasY = pasDeGraduation(nombreMax);
  nombreMax = Math.ceil(nombreMax / pasY) * pasY;
  const pasX = pasDeGraduation(tempsMax);

  function versX(temps) {
    return marge.gauche + temps / tempsMax * (largeur - marge.gauche - marge.droite);
  }
  function versY(nombre) {
    return hauteur - marge.bas - nombre / nombreMax * (hauteur - marge.haut - marge.bas);
  }

  let contenu = "";
  // Graduations horizontales, avec le nombre de personnes.
  for (let nombre = 0; nombre <= nombreMax; nombre = nombre + pasY) {
    const y = versY(nombre);
    contenu += "<line x1='" + marge.gauche + "' x2='" + (largeur - marge.droite) + "' y1='" + y
      + "' y2='" + y + "' stroke='#2F2890' stroke-width='1'/>";
    contenu += "<text x='" + (marge.gauche - 6) + "' y='" + (y + 4) + "' text-anchor='end'>"
      + nombre + "</text>";
  }
  // Graduations du temps, en secondes.
  for (let temps = 0; temps <= tempsMax; temps = temps + pasX) {
    contenu += "<text x='" + versX(temps) + "' y='" + (hauteur - 4) + "' text-anchor='middle'>"
      + temps + " s</text>";
  }
  if (historique.reseau.length > 1) {
    const ligne = points(historique.reseau, versX, versY);
    const debut = versX(historique.reseau[0][0]);
    const fin = versX(historique.reseau[historique.reseau.length - 1][0]);
    const sol = versY(0);
    // La surface sous la courbe, très légère, puis la courbe.
    contenu += "<polygon points='" + debut + "," + sol + " " + ligne + " " + fin + "," + sol
      + "' fill='#9D93FF' fill-opacity='0.15'/>";
    contenu += "<polyline points='" + ligne + "' fill='none' stroke='#9D93FF' stroke-width='3'"
      + " stroke-linejoin='round' stroke-linecap='round'/>";
  }
  if (historique.station.length > 1) {
    contenu += "<polyline points='" + points(historique.station, versX, versY) + "' fill='none'"
      + " stroke='#FFC845' stroke-width='3' stroke-linejoin='round' stroke-linecap='round'/>";
  }
  svg.innerHTML = contenu;
}
