// La simulation et l'incendie : crée la simulation sur le serveur, joue des pas, et affiche
// l'état reçu — compteurs, courbe « Encore à bord », occupation des nœuds et des arêtes,
// visiteurs, fumée et feu. La logique de lecture est celle de l'ancienne visionneuse
// (epic 5 et 6) ; seul le dessin a changé (charte : epic7_interface/DESIGN.md).

// « creee » : vrai quand le serveur a une simulation à jouer.
// « minuteur » : le minuteur de la lecture automatique, ou null quand elle est arrêtée.
// « pasEnRoute » : la demande envoyée au serveur, tant qu'elle n'a pas reçu sa réponse.
// « numero » : augmente à chaque création ou effacement ; une réponse arrivée après un
// changement de numéro vient de l'ancienne simulation, on ne l'affiche pas.
// « dernier » : le dernier état reçu (null sans simulation).
// « historique » : pour la courbe, [pas, encore à bord, sauvés] à chaque état reçu.
const lecture = { creee: false, minuteur: null, pasEnRoute: null, numero: 0, dernier: null, historique: [] };

// « choixDuNoeud » : vrai entre le clic sur « Allumer un feu » et le clic sur un nœud.
const incendie = { choixDuNoeud: false };

function etatSimulation() {
  return lecture.dernier;
}

// Une ligne d'état, en bas de l'écran, au-dessus des commandes.
function direMessage(texte) {
  document.getElementById("message").textContent = texte;
}

async function envoyer(adresse, donnees) {
  const options = { method: "POST" };
  if (donnees !== undefined) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(donnees);
  }
  return fetch(adresse, options);
}

// Lit la réponse du serveur ; une erreur (serveur arrêté, erreur 500…) devient une exception
// au message lisible, plutôt qu'un JSON illisible.
async function lireReponse(reponse) {
  if (!reponse.ok) throw new Error(`le serveur a répondu ${reponse.status} (${reponse.statusText})`);
  return reponse.json();
}

// Quand une demande de simulation échoue : on arrête la lecture, on libère la place et on le dit,
// au lieu de rester bloqué sans rien afficher.
function echecDeLaSimulation(erreur) {
  arreterLecture();
  lecture.pasEnRoute = null;
  direMessage("La simulation s'est arrêtée : " + erreur.message + ". Relancez le serveur, puis « Recommencer ».");
}

// ---------- lecture ----------

// Envoie les réglages au serveur, qui crée la simulation. Les visiteurs arrivent ensuite à chaque pas.
async function creerSimulation() {
  lecture.numero = lecture.numero + 1;
  // Un pas est encore en route : on attend que le serveur l'ait joué, sinon il risquerait
  // de tomber sur la nouvelle simulation.
  if (lecture.pasEnRoute !== null) await lecture.pasEnRoute.catch(() => {});
  const resultat = await lireReponse(await envoyer("/api/simulation/creer", {
    arrivees_par_minute: Number(document.getElementById("affluence").value),
    part_pmr: Number(document.getElementById("fauteuils").value),
  }));
  lecture.creee = true;
  lecture.historique = [];
  // Une nouvelle simulation n'a pas de feu : on peut en allumer un.
  incendie.choixDuNoeud = false;
  document.getElementById("allumer-feu").disabled = false;
  afficherSimulation(resultat);
}

// Joue un pas sur le serveur et affiche le nouvel état.
async function jouerUnPas() {
  // Le pas précédent n'a pas encore répondu : deux réponses pourraient se croiser.
  if (lecture.pasEnRoute !== null) return;
  try {
    // Pas encore de simulation : « Lancer » ou « 1 pas » la crée d'abord. Elle est rangée dans
    // pasEnRoute, pour qu'un second clic ne la crée pas une deuxième fois.
    if (!lecture.creee) {
      lecture.pasEnRoute = creerSimulation();
      await lecture.pasEnRoute;
      lecture.pasEnRoute = null;
    }
    const numero = lecture.numero;
    const demande = envoyer("/api/simulation/pas");
    lecture.pasEnRoute = demande;
    const resultat = await lireReponse(await demande);
    // On ne libère la place que si c'est encore notre demande : un feu allumé pendant ce pas a pu
    // ranger la sienne dans pasEnRoute entre-temps, il ne faut pas l'effacer.
    if (lecture.pasEnRoute === demande) lecture.pasEnRoute = null;
    // La simulation a été recréée pendant ce pas : la réponse est périmée.
    if (numero !== lecture.numero) return;
    afficherSimulation(resultat);
  } catch (erreur) {
    echecDeLaSimulation(erreur);
  }
}

function pasParSeconde() {
  return Number(document.getElementById("vitesse").value);
}

// « Lancer » : lance ou met en pause la lecture automatique.
function basculerLecture() {
  if (lecture.minuteur === null) {
    lecture.minuteur = setInterval(jouerUnPas, 1000 / pasParSeconde());
    document.getElementById("lancer").textContent = "Pause";
    jouerUnPas();
  } else {
    arreterLecture();
  }
}

function arreterLecture() {
  if (lecture.minuteur !== null) {
    clearInterval(lecture.minuteur);
    lecture.minuteur = null;
  }
  document.getElementById("lancer").textContent = "Lancer";
}

// Pendant la lecture, un changement de vitesse relance le minuteur au nouveau rythme.
function changerVitesse() {
  if (lecture.minuteur !== null) {
    clearInterval(lecture.minuteur);
    lecture.minuteur = setInterval(jouerUnPas, 1000 / pasParSeconde());
  }
}

async function recommencer() {
  arreterLecture();
  try {
    await creerSimulation();
  } catch (erreur) {
    echecDeLaSimulation(erreur);
  }
}

function afficherAffluence() {
  document.getElementById("affluence-valeur").textContent = document.getElementById("affluence").value + "/min";
}

// Une fois le curseur lâché, si une simulation tourne, les arrivées changent dès le pas suivant.
async function changerAffluence() {
  if (!lecture.creee) return;
  try {
    await lireReponse(await envoyer("/api/simulation/affluence", { arrivees_par_minute: Number(document.getElementById("affluence").value) }));
  } catch (erreur) {
    echecDeLaSimulation(erreur);
  }
}

// ---------- incendie ----------

// Pré-remplit α, θ₁, θ₂ et δ avec les valeurs de incendie.json.
async function chargerReglagesDuFeu() {
  let reglages;
  try {
    reglages = await lireReponse(await fetch("/api/incendie/reglages"));
  } catch (erreur) {
    direMessage("Les réglages de l'incendie n'ont pas pu être lus : " + erreur.message + ".");
    return;
  }
  document.getElementById("inc-alpha").value = reglages.alpha;
  document.getElementById("inc-theta1").value = reglages.theta1;
  document.getElementById("inc-theta2").value = reglages.theta2;
  document.getElementById("inc-delta").value = reglages.delta;
}

// « Allumer un feu » : passe en mode graphe (les nœuds deviennent visibles et cliquables) ;
// le prochain clic sur un nœud y mettra le feu.
function choisirLeFeu() {
  incendie.choixDuNoeud = true;
  choisirModeGraphe(true);
  direMessage("Cliquez sur le nœud à enflammer.");
}

// Clic sur un nœud après « Allumer un feu » : envoie le nœud et les réglages au serveur.
// Sans simulation en cours, elle est d'abord créée. Renvoie vrai si le clic a servi.
async function allumerAuClic(idNoeud) {
  if (!incendie.choixDuNoeud) return false;
  incendie.choixDuNoeud = false;
  try {
    if (lecture.pasEnRoute !== null) await lecture.pasEnRoute.catch(() => {});
    if (!lecture.creee) await creerSimulation();
    const numero = lecture.numero;
    const demande = envoyer("/api/incendie/allumer", {
      noeud: idNoeud,
      alpha: Number(document.getElementById("inc-alpha").value),
      theta1: Number(document.getElementById("inc-theta1").value),
      theta2: Number(document.getElementById("inc-theta2").value),
      delta: Number(document.getElementById("inc-delta").value),
    });
    lecture.pasEnRoute = demande;
    const resultat = await lireReponse(await demande);
    if (lecture.pasEnRoute === demande) lecture.pasEnRoute = null;
    if (numero !== lecture.numero) return true;
    // Un seul feu par simulation : « Recommencer » rend le bouton.
    document.getElementById("allumer-feu").disabled = true;
    afficherSimulation(resultat);
  } catch (erreur) {
    echecDeLaSimulation(erreur);
  }
  return true;
}

// ---------- affichage ----------

// Les visiteurs à bord : tous les agents, sauf ceux qui attendent encore devant leur premier sas
// (« noeud » vide, agent_en_dictionnaire du serveur) : ils ne sont pas encore entrés.
function aBord(resultat) {
  return resultat.agents.filter((a) => a.noeud !== "").length;
}

function afficherSimulation(resultat) {
  lecture.dernier = resultat;
  const inc = resultat.incendie;
  lecture.historique.push([resultat.pas, aBord(resultat), inc && inc.alarme ? inc.sauves : 0]);
  afficherCompteurs(resultat);
  dessinerCourbe();
  colorerGraphe(resultat);
  dessinerFumee(resultat);
  dessinerVisiteurs(resultat);
  dessinerReperes();

  afficherDetails(resultat);
  // la ligne du bas ne sert plus qu'à l'incendie et aux consignes : celle d'« Allumer un feu »
  // reste affichée tant qu'on n'a pas choisi le nœud, même si la lecture continue
  if (incendie.choixDuNoeud) direMessage("Cliquez sur le nœud à enflammer.");
  else direMessage(inc === null ? "" : `Feu en ${decouper(inc.en_feu)[1]} (station ${decouper(inc.en_feu)[0]}) ; ` + texteIncendie(inc));
}

// Le détail du dernier pas, sous la courbe « Encore à bord », une information par ligne.
function afficherDetails(resultat) {
  const c = resultat.compteurs;
  const valeurs = {
    "det-temps": `${resultat.pas} s`,
    "det-arrives": c.crees,
    "det-repartis": c.repartis,
    "det-noeud": c.noeud,
    "det-visite": c.en_visite,
    "det-marche": c.arete,
    "det-attente": c.attente,
  };
  for (const id of Object.keys(valeurs)) document.getElementById(id).textContent = valeurs[id];
}

// Les indicateurs de l'évacuation (etat_de_l_incendie, serveur).
function texteIncendie(inc) {
  if (!inc.alarme) return "pas encore d'alarme (aucun capteur n'a détecté la fumée).";
  const sas = Object.keys(inc.charge).map((id) => decouper(id)[1] + " : " + inc.charge[id]);
  let texte = `alarme donnée pour ${inc.presents} présents ; ${inc.sauves} sauvés, ${inc.pieges} piégés, ${inc.a_bord} encore à bord ; sauvés par sas : ${sas.length > 0 ? sas.join(", ") : "aucun pour l'instant"}`;
  if (inc.duree !== null) texte += ` ; évacuation terminée en ${inc.duree} s`;
  return texte + ".";
}

// Barre du haut : présents, sauvés, piégés, durée d'évacuation.
function afficherCompteurs(resultat) {
  const inc = resultat.incendie;
  document.getElementById("nb-presents").textContent = aBord(resultat);
  document.getElementById("nb-sauves").textContent = inc && inc.alarme ? inc.sauves : 0;
  document.getElementById("nb-pieges").textContent = inc && inc.alarme ? inc.pieges : 0;
  document.getElementById("duree-evacuation").textContent = inc && inc.duree !== null ? inc.duree + " s" : "–";
}

// Courbe « Encore à bord » : les personnes à bord (blanc) et les sauvés (cyan), pas après pas.
function dessinerCourbe() {
  const calque = document.getElementById("courbe-donnees");
  const h = lecture.historique;
  if (h.length < 2) {
    calque.innerHTML = "";
    return;
  }
  const X0 = 14, X1 = 250, Y0 = 104, Y1 = 14;
  const pasMax = h[h.length - 1][0] - h[0][0] || 1;
  const maximum = Math.max(1, ...h.map((p) => Math.max(p[1], p[2])));
  const trace = (k) => h.map((p) => `${(X0 + ((p[0] - h[0][0]) / pasMax) * (X1 - X0)).toFixed(1)},${(Y0 - (p[k] / maximum) * (Y0 - Y1)).toFixed(1)}`).join(" ");
  const fin = h[h.length - 1];
  const yFin = (k) => (Y0 - (fin[k] / maximum) * (Y0 - Y1)).toFixed(1);
  calque.innerHTML =
    `<polyline points="${trace(1)}" stroke="#FFFFFF" stroke-width="3" fill="none" stroke-linejoin="round" stroke-linecap="round"/>` +
    `<polyline points="${trace(2)}" stroke="#5DFFF1" stroke-width="3" fill="none" stroke-linejoin="round" stroke-linecap="round"/>` +
    `<circle cx="${X1}" cy="${yFin(1)}" r="5" fill="#3E6BFF"/><circle cx="${X1}" cy="${yFin(2)}" r="5" fill="#5DFFF1"/>` +
    // le nombre à bord, au-dessus du dernier point, sans sortir du cadre par le haut
    `<text x="${X1 - 8}" y="${Math.max(12, Number(yFin(1)) - 8)}" text-anchor="end" class="courbe-valeur">${fin[1]}</text>`;
}

// Occupation : chaque nœud (hors sas) et chaque arête prend la couleur de son niveau de τ,
// du cyan pâle au jaune ; un nœud au niveau 5 est cerclé de jaune. La couleur passe par la
// variable CSS --occupation, et non par un style écrit sur l'élément : un style écrit l'emporterait
// sur les règles des outils (arêtes empruntables et chemins en blanc, nœuds bloqués).
function colorerGraphe(resultat) {
  const svg = document.getElementById("scene");
  for (const g of svg.querySelectorAll(".noeud-graphe")) {
    const e = resultat.noeuds[g.dataset.noeud];
    if (!e) continue;
    if (g.dataset.type !== "sas") g.style.setProperty("--occupation", COULEUR_NIVEAU[e.niveau]);
    g.classList.toggle("plein", e.niveau === 5);
  }
  for (const p of svg.querySelectorAll(".arete-graphe")) {
    const e = resultat.aretes[p.dataset.arete];
    if (!e) continue;
    p.style.setProperty("--occupation", COULEUR_NIVEAU[e.niveau]);
    p.classList.toggle("bloquee", e.statut === "bloqué");
  }
}

// Fumée réelle (halo gris, d'autant plus large qu'elle est épaisse), statut connu (anneau en
// tirets : enfumé ; anneau double : bloqué), nœud en feu (flamme orange), arêtes bloquées
// (barrière en leur milieu). Dessinés dans le calque « dynamique » de chaque station.
function dessinerFumee(resultat) {
  const svg = document.getElementById("scene");
  const enFeu = resultat.incendie ? resultat.incendie.en_feu : null;
  const parStation = {};
  for (const station of Object.keys(SCENE.dessins)) parStation[station] = "";

  for (const idComplet of Object.keys(resultat.noeuds)) {
    const e = resultat.noeuds[idComplet];
    const [station, id] = decouper(idComplet);
    const [x, y] = ISO.projeter(SCENE.dessins[station].positions[id]);
    let s = "";
    if (e.fumee > 0) s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(7 + (22 * e.fumee) / 100).toFixed(1)}" class="fumee" opacity="${(0.15 + (0.5 * e.fumee) / 100).toFixed(2)}"/>`;
    if (e.statut === "enfumé") s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10" class="anneau-enfume"/>`;
    if (e.statut === "bloqué") s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10" class="anneau-bloque"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="13.5" class="anneau-bloque"/>`;
    // deux groupes : l'animation CSS (transform: scale) remplacerait le translate s'ils n'en faisaient qu'un
    if (idComplet === enFeu) s += `<g transform="translate(${x.toFixed(1)},${(y - 4).toFixed(1)})"><g class="flamme"><circle r="13" fill="#F68834" opacity="0.3"/><path d="M0,-12C6,-5 7,1 4,6C2,9 -2,9 -4,6C-7,1 -5,-4 0,-12Z" fill="#F68834"/><path d="M0,-4C3,0 3,3 1.5,5C0.5,6 -0.5,6 -1.5,5C-3,3 -2,0 0,-4Z" fill="#EBC166"/></g></g>`;
    parStation[station] += s;
  }
  for (const cle of Object.keys(resultat.aretes)) {
    if (resultat.aretes[cle].statut !== "bloqué") continue;
    const [source, cible] = cle.split(" vers ");
    const [sa, ia] = decouper(source);
    const [sb, ib] = decouper(cible);
    if (sa !== sb) continue; // un tunnel bloqué se lit déjà à sa couleur
    const a = ISO.projeter(SCENE.dessins[sa].positions[ia]);
    const b = ISO.projeter(SCENE.dessins[sa].positions[ib]);
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const n = [(-(b[1] - a[1]) / l) * 8, ((b[0] - a[0]) / l) * 8];
    parStation[sa] += `<line x1="${(m[0] - n[0]).toFixed(1)}" y1="${(m[1] - n[1]).toFixed(1)}" x2="${(m[0] + n[0]).toFixed(1)}" y2="${(m[1] + n[1]).toFixed(1)}" class="barriere"/>`;
  }
  for (const station of Object.keys(parStation)) {
    svg.querySelector(`.station[data-station="${station}"] .dynamique`).innerHTML = parStation[station];
  }
  dessinerLueurFeu();
}

// Une station en feu se signale aussi de l'extérieur : une lueur orange qui pulse derrière elle.
function dessinerLueurFeu() {
  const calque = document.getElementById("lueurs-feu");
  const etat = lecture.dernier;
  if (!calque) return;
  if (!etat || !etat.incendie) {
    calque.innerHTML = "";
    return;
  }
  const station = decouper(etat.incendie.en_feu)[0];
  const points = Object.values(SCENE.dessins[station].positions).map((p) => versScene(station, p));
  const cx = points.reduce((s, p) => s + p[0], 0) / points.length;
  const cy = points.reduce((s, p) => s + p[1], 0) / points.length;
  calque.innerHTML = `<g class="lueur-feu"><ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="330" ry="220" fill="url(#degrade-feu)"/></g>`;
}

// Écart entre deux visiteurs qui font la queue, en unités du plan 3D.
const ECART_DANS_LA_QUEUE = 4;

function prendreRang(rangs, endroit) {
  if (!(endroit in rangs)) rangs[endroit] = 0;
  const rang = rangs[endroit];
  rangs[endroit] = rang + 1;
  return rang;
}

// Le tunnel qui relie deux sas, s'il y en a un, et le sens où on le parcourt.
function tunnelEntre(a, b) {
  for (const t of SCENE.tunnels) {
    if (t[0] + ":" + t[1] === a && t[2] + ":" + t[3] === b) return [t, false];
    if (t[0] + ":" + t[1] === b && t[2] + ":" + t[3] === a) return [t, true];
  }
  return [null, false];
}

// Position d'un point entre deux nœuds, à la part `part` du trajet : le long de l'arête dans
// une station (en 3D), ou le long de la courbe du tunnel entre deux stations.
function entreDeuxNoeuds(a, b, part) {
  const [sa, ia] = decouper(a);
  const [sb, ib] = decouper(b);
  if (sa === sb) {
    const pa = SCENE.dessins[sa].positions[ia];
    const pb = SCENE.dessins[sa].positions[ib];
    return { point: versScene(sa, [pa[0] + (pb[0] - pa[0]) * part, pa[1] + (pb[1] - pa[1]) * part, pa[2] + (pb[2] - pa[2]) * part]), tunnel: false };
  }
  const [tunnel, inverse] = tunnelEntre(a, b);
  if (!tunnel) return { point: positionNoeud(a), tunnel: false };
  return { point: pointSurTunnel(tunnel, inverse ? 1 - part : part), tunnel: true };
}

// Longueur d'une arête, en unités du plan 3D (pour espacer une file d'attente).
function longueurArete(a, b) {
  const [sa, ia] = decouper(a);
  const [sb, ib] = decouper(b);
  if (sa !== sb) return 400;
  const pa = SCENE.dessins[sa].positions[ia];
  const pb = SCENE.dessins[sa].positions[ib];
  return Math.hypot(pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]) || 1;
}

// Chaque visiteur : un point blanc (un carré rose-violet s'il est en fauteuil, un triangle s'il évacue).
// Dans les stations, ils n'apparaissent qu'en coupe ; dans les tunnels, ce sont des lueurs
// visibles même de l'extérieur.
function dessinerVisiteurs(resultat) {
  const calque = document.getElementById("calque-visiteurs");
  const rangs = {};
  let dedans = "";
  let tunnels = "";
  for (const agent of resultat.agents) {
    let point;
    let dansUnTunnel = false;
    if (agent.etat === "noeud") {
      // Dans un nœud : les visiteurs s'enroulent en spirale autour du point du nœud
      // (2,4 radians, l'angle d'or, écarte bien chacun du précédent).
      const [station, id] = decouper(agent.noeud);
      const c = SCENE.dessins[station].positions[id];
      const rang = prendreRang(rangs, agent.noeud);
      const rayon = 5 + 2.4 * Math.sqrt(rang);
      point = versScene(station, [c[0] + rayon * Math.cos(rang * 2.4), c[1] + rayon * Math.sin(rang * 2.4), c[2]]);
    } else if (agent.etat === "arete") {
      const r = entreDeuxNoeuds(agent.noeud, agent.suivant, agent.avance);
      point = r.point;
      dansUnTunnel = r.tunnel;
    } else if (agent.noeud === "") {
      // En attente devant son premier sas : une file sous le sas, 10 par ligne.
      const sas = positionNoeud(agent.suivant);
      const rang = prendreRang(rangs, "devant " + agent.suivant);
      point = [sas[0] - 18 + (rang % 10) * 4, sas[1] + 14 + Math.floor(rang / 10) * 4];
    } else {
      // En attente au bout d'une arête : la file remonte l'arête depuis le nœud suivant.
      const rang = prendreRang(rangs, agent.noeud + " vers " + agent.suivant);
      const part = Math.max(0, 1 - (8 + rang * ECART_DANS_LA_QUEUE) / longueurArete(agent.noeud, agent.suivant));
      const r = entreDeuxNoeuds(agent.noeud, agent.suivant, part);
      point = r.point;
      dansUnTunnel = r.tunnel;
    }
    const [x, y] = point.map((v) => v.toFixed(1));
    // en fauteuil : en rose-violet (classe « fauteuil »), en plus du carré ; les autres restent blancs
    const classe = agent.pmr ? ` class="fauteuil"` : "";
    let forme;
    if (agent.evacue) forme = `<path${classe} d="M${x},${(+y - 3.6).toFixed(1)}l3.2,6h-6.4z"/>`;
    else if (agent.pmr) forme = `<rect${classe} x="${(+x - 2.4).toFixed(1)}" y="${(+y - 2.4).toFixed(1)}" width="4.8" height="4.8"/>`;
    else forme = `<circle cx="${x}" cy="${y}" r="2.4"/>`;
    if (dansUnTunnel) tunnels += `<circle cx="${x}" cy="${y}" r="7" class="halo"/>` + forme;
    else dedans += forme;
  }
  calque.innerHTML = `<g class="visiteurs-dedans">${dedans}</g><g class="visiteurs-tunnels">${tunnels}</g>`;
}

// Une station a bougé (glissée à la souris) : on replace ce qui dépend de sa position.
function redessinerSimulation() {
  if (lecture.dernier === null) return;
  dessinerVisiteurs(lecture.dernier);
  dessinerLueurFeu();
}

function brancherSimulation() {
  document.getElementById("lancer").addEventListener("click", basculerLecture);
  document.getElementById("un-pas").addEventListener("click", jouerUnPas);
  document.getElementById("recommencer").addEventListener("click", recommencer);
  document.getElementById("allumer-feu").addEventListener("click", choisirLeFeu);
  document.getElementById("vitesse").addEventListener("change", changerVitesse);
  document.getElementById("affluence").addEventListener("input", afficherAffluence);
  document.getElementById("affluence").addEventListener("change", changerAffluence);
  afficherAffluence();
  chargerReglagesDuFeu();
}
