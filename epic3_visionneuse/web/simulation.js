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
  dessinerMiniCourbe(h);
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

// La mini-courbe du bouton « Courbe » : les mêmes deux traits (à bord en blanc, sauvés en cyan),
// en petit, pour suivre la simulation sans ouvrir le panneau.
function dessinerMiniCourbe(h) {
  const mini = document.getElementById("mini-courbe");
  if (h.length < 2) {
    mini.innerHTML = `<path d="M2,21H62" stroke="#C9C3FA" stroke-width="2" stroke-linecap="round" opacity="0.5"/>`;
    return;
  }
  const pasMax = h[h.length - 1][0] - h[0][0] || 1;
  const maximum = Math.max(1, ...h.map((p) => Math.max(p[1], p[2])));
  const trace = (k) => h.map((p) => `${(2 + ((p[0] - h[0][0]) / pasMax) * 60).toFixed(1)},${(21 - (p[k] / maximum) * 18).toFixed(1)}`).join(" ");
  mini.innerHTML =
    `<polyline points="${trace(1)}" stroke="#FFFFFF" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/>` +
    `<polyline points="${trace(2)}" stroke="#5DFFF1" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;
}

// Le bouton « Courbe » ouvre ou referme le panneau « Encore à bord », comme un tiroir
// (aria-expanded), mais sans fermer les tiroirs de gauche : on peut garder les deux ouverts.
function brancherCourbe() {
  const bouton = document.getElementById("ouvrir-courbe");
  const panneau = document.getElementById("panneau-courbe");
  bouton.addEventListener("click", () => {
    const ouvrir = bouton.getAttribute("aria-expanded") !== "true";
    bouton.setAttribute("aria-expanded", String(ouvrir));
    panneau.hidden = !ouvrir;
  });
  dessinerMiniCourbe([]);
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

// ---------- l'incendie : fumée qui se diffuse, flammes, écoutilles fermées, alarme ----------
// Repris de l'ancienne visionneuse (fumee.js et marques.js), redessiné en SVG sur la scène
// isométrique. La fumée suit les nombres du serveur : chaque nœud émet des bouffées selon son
// niveau de fumée (0 à 100), et des bouffées s'écoulent le long de chaque arête, du nœud le plus
// enfumé vers l'autre, comme la règle de diffusion. Pas de fumée là où le serveur dit 0.
// La fumée et les flammes sont dans le calque « incendie », au-dessus des stations et des
// visiteurs : on les voit aussi de l'extérieur. Les écoutilles fermées et les pictogrammes de
// statut sont dans le calque « dynamique » de chaque station, avec le graphe : on les voit en coupe.

// Les bouffées en vol, les étincelles du feu, et l'image d'animation en cours (null : arrêtée).
// Les bouffées sont un peu plus grosses et plus opaques que dans l'ancienne visionneuse : elles
// passent ici sur les coques claires des stations, et non sur un plan sombre.
// « plafond » : le nombre maximal de bouffées à la fois ; il baisse tout seul si les images
// deviennent trop lentes (« dureeImage » : durée moyenne d'une image, en ms).
const animationFeu = { bouffees: [], etincelles: [], image: null, derniere: 0, plafond: 260, dureeImage: 16 };

// Les couleurs de l'incendie (celles de l'ancienne visionneuse).
const ROUGE_ALARME = "#FF3D5E";
const JAUNE_FERMETURE = "#FFC845";

// Les trois tons d'une bouffée, du plus sombre au plus clair : brun violet chaud près du feu
// (fumée épaisse), gris violet froid et plus clair plus loin. « chaleur » va de 0 à 1.
function tonDeFumee(chaleur) {
  if (chaleur > 0.66) return 2;
  if (chaleur > 0.33) return 1;
  return 0;
}
const TONS_DE_FUMEE = [
  ["#6E6A92", "#9A94B8", "#C4BFDA"],
  ["#544A6E", "#766C8E", "#9A90AE"],
  ["#4A3448", "#6B4E5E", "#8F6E70"],
];

// Les formes dessinées une fois et recopiées (<use>) : les bouffées (une par ton, avec ou sans
// reflet orangé), la lueur du feu, l'alarme, les astronautes et les fauteuils. Le rayon d'une
// bouffée vaut 1 : on l'agrandit à sa taille au moment de la recopier.
function preparerDefinitions(svg) {
  if (svg.querySelector("#defs-simulation")) return;
  let s = `<defs id="defs-simulation">`;
  TONS_DE_FUMEE.forEach((tons, k) => {
    for (const reflet of [false, true]) {
      s += `<g id="bouffee-${k}${reflet ? "-reflet" : ""}"><circle cy="0.15" r="1" fill="${tons[0]}"/><circle cx="-0.15" r="0.78" fill="${tons[1]}"/><circle cx="-0.3" cy="-0.2" r="0.45" fill="${tons[2]}"/>`;
      if (reflet) s += `<circle cx="0.3" cy="0.4" r="0.35" fill="#FF9F5A" opacity="0.5"/>`;
      s += `</g>`;
    }
  });
  s += `<radialGradient id="lueur-flamme"><stop offset="0" stop-color="#FF8A3D" stop-opacity="0.45"/><stop offset="1" stop-color="#FF8A3D" stop-opacity="0"/></radialGradient>`;
  s += `<radialGradient id="degrade-alarme"><stop offset="0" stop-color="${ROUGE_ALARME}" stop-opacity="0.4"/><stop offset="1" stop-color="${ROUGE_ALARME}" stop-opacity="0"/></radialGradient>`;
  s += definitionsDesVisiteurs();
  svg.insertAdjacentHTML("afterbegin", s + `</defs>`);
}

// Le calque de l'incendie, au-dessus des stations et des visiteurs (les flammes restent visibles
// au milieu de la foule), sous les noms des stations ; créé au premier besoin
// (la scène est redessinée en entier quand on recharge le réseau).
function calqueIncendie(svg) {
  let calque = svg.querySelector("#calque-incendie");
  if (!calque) {
    svg.querySelector("#calque-visiteurs").insertAdjacentHTML("afterend", `<g id="calque-incendie" pointer-events="none"><g class="bouffees"></g><g class="flammes"></g><g class="gyrophares"></g></g>`);
    calque = svg.querySelector("#calque-incendie");
  }
  return calque;
}

// Le niveau de fumée d'un nœud dans le dernier état reçu (0 à 100).
function fumeeDuNoeud(etat, idComplet) {
  const noeud = etat.noeuds[idComplet];
  return noeud && noeud.fumee ? noeud.fumee : 0;
}

// Position d'un nœud sur le dessin de sa station (sans la position de la station dans la scène).
function pointDansLaStation(idComplet) {
  const [station, id] = decouper(idComplet);
  return ISO.projeter(SCENE.dessins[station].positions[id]);
}

// Vrai s'il y a quelque chose à animer : un feu, ou de la fumée quelque part.
function incendieEnCours(etat) {
  if (!etat) return false;
  if (etat.incendie) return true;
  return Object.keys(etat.noeuds).some((id) => fumeeDuNoeud(etat, id) > 0);
}

// Ajuste le plafond des bouffées : au-dessus de 22 ms par image (moins de 45 images par
// seconde), on en garde moins ; sous 18 ms, on en remet peu à peu.
function ajusterLePlafond(duree) {
  animationFeu.dureeImage = animationFeu.dureeImage * 0.95 + Math.min(100, duree) * 0.05;
  if (animationFeu.dureeImage > 22) animationFeu.plafond = Math.max(40, animationFeu.plafond - 2);
  else if (animationFeu.dureeImage < 18) animationFeu.plafond = Math.min(260, animationFeu.plafond + 1);
}

// Fait naître de nouvelles bouffées : dans chaque nœud enfumé (d'autant plus souvent, plus
// grosses et plus opaques que sa fumée est épaisse), et dans chaque arête dont les deux bouts
// n'ont pas la même fumée, du plus enfumé vers le moins enfumé. `k` : la durée écoulée, en images.
function emettreFumee(etat, k) {
  const enFeu = etat.incendie ? etat.incendie.en_feu : "";
  for (const id of Object.keys(etat.noeuds)) {
    const niveau = fumeeDuNoeud(etat, id);
    if (niveau <= 0 || animationFeu.bouffees.length >= animationFeu.plafond || Math.random() > (niveau / 100) * 0.6 * k) continue;
    const [x, y] = pointDansLaStation(id);
    animationFeu.bouffees.push({
      station: decouper(id)[0], x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 0.15, vy: -0.12, rayon: 6 + (niveau / 100) * 7, angle: Math.random() * 360,
      vie: 1, opacite: 0.3 + (0.4 * niveau) / 100, chaleur: niveau / 100, reflet: id === enFeu,
    });
  }
  for (const cle of Object.keys(etat.aretes)) {
    const [source, cible] = cle.split(" vers ");
    // seulement les arêtes d'une station : la fumée ne passe pas d'une station à l'autre
    if (decouper(source)[0] !== decouper(cible)[0]) continue;
    const fumeeSource = fumeeDuNoeud(etat, source);
    const fumeeCible = fumeeDuNoeud(etat, cible);
    if (Math.abs(fumeeSource - fumeeCible) < 3 || animationFeu.bouffees.length >= animationFeu.plafond || Math.random() > 0.25 * k) continue;
    let de = pointDansLaStation(source);
    let vers = pointDansLaStation(cible);
    if (fumeeCible > fumeeSource) [de, vers] = [vers, de];
    const distance = Math.hypot(vers[0] - de[0], vers[1] - de[1]) || 1;
    const niveau = Math.max(fumeeSource, fumeeCible);
    animationFeu.bouffees.push({
      station: decouper(source)[0], x: de[0], y: de[1], vx: ((vers[0] - de[0]) / distance) * 0.35, vy: ((vers[1] - de[1]) / distance) * 0.35,
      rayon: 4.5 + (niveau / 100) * 4, angle: Math.random() * 360, vie: 1,
      opacite: 0.25 + (0.35 * niveau) / 100, chaleur: (niveau / 100) * 0.8, reflet: false,
    });
  }
}

// Fait avancer les bouffées (elles montent, tournent et grossissent) et retire les mortes.
function avancerBouffees(k) {
  for (let i = animationFeu.bouffees.length - 1; i >= 0; i--) {
    const b = animationFeu.bouffees[i];
    b.x += b.vx * k;
    b.y += b.vy * k;
    b.rayon += 0.025 * k;
    b.angle += 0.25 * k;
    b.vie -= 0.004 * k;
    if (b.vie <= 0) animationFeu.bouffees.splice(i, 1);
  }
}

// Mouvement réduit : une fumée figée, quelques bouffées immobiles par nœud, d'autant plus
// nombreuses que sa fumée est épaisse.
function fumeeFigee(etat) {
  animationFeu.bouffees = [];
  for (const id of Object.keys(etat.noeuds)) {
    const niveau = fumeeDuNoeud(etat, id);
    const [x, y] = pointDansLaStation(id);
    for (let n = 0; n < Math.round(niveau / 25); n++) {
      animationFeu.bouffees.push({ station: decouper(id)[0], x: x - 12 + n * 8, y: y - 8 + (n % 2) * 7, rayon: 5 + niveau / 20, angle: n * 50, vie: 0.5, opacite: 0.3 + (0.5 * niveau) / 100, chaleur: niveau / 100, reflet: false });
    }
  }
}

// Dessine les bouffées : chacune est une copie (<use>) d'une bouffée type, placée, tournée et
// agrandie. Elle apparaît en douceur et s'efface en fin de vie. Les copies sont réutilisées
// d'une image à l'autre : on ne fait que changer leurs attributs.
function dessinerBouffees(calque) {
  const groupe = calque.querySelector(".bouffees");
  while (groupe.children.length < animationFeu.bouffees.length) {
    groupe.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "use"));
  }
  for (let i = 0; i < groupe.children.length; i++) {
    const copie = groupe.children[i];
    const b = animationFeu.bouffees[i];
    if (!b) {
      copie.setAttribute("visibility", "hidden");
      continue;
    }
    const [ox, oy] = SCENE.placement[b.station];
    const opacite = b.opacite * Math.min(1, b.vie * 2) * Math.min(1, (1 - b.vie) * 4 + 0.2);
    copie.setAttribute("href", `#bouffee-${tonDeFumee(b.chaleur)}${b.reflet ? "-reflet" : ""}`);
    copie.setAttribute("transform", `translate(${(b.x + ox).toFixed(1)},${(b.y + oy).toFixed(1)}) rotate(${b.angle.toFixed(0)}) scale(${b.rayon.toFixed(2)})`);
    copie.setAttribute("opacity", opacite.toFixed(2));
    copie.removeAttribute("visibility");
  }
}

// Une langue de flamme qui vacille : sa hauteur et sa pointe bougent avec le temps.
function langueDeFlamme(x, y, hauteur, largeur, couleur, temps, phase, echelle) {
  let vacille = 0;
  if (!MOUVEMENT_REDUIT.matches) vacille = Math.sin(temps / 90 + phase) * 0.15 + Math.sin(temps / 37 + phase) * 0.08;
  const h = hauteur * (1 + vacille);
  const pointe = x + vacille * 25 * echelle;
  const f = (v) => v.toFixed(1);
  return `<path fill="${couleur}" d="M${f(x - largeur)},${f(y)}C${f(x - largeur)},${f(y - h * 0.5)} ${f(x + vacille * 20 * echelle - largeur * 0.2)},${f(y - h * 0.7)} ${f(pointe)},${f(y - h)}C${f(x + largeur * 0.3)},${f(y - h * 0.6)} ${f(x + largeur)},${f(y - h * 0.4)} ${f(x + largeur)},${f(y)}Z"/>`;
}

// Le feu sur le nœud en feu : une lueur orangée, trois langues à trois tons (rouge, orange,
// jaune), et des étincelles qui montent.
function dessinerFlammes(calque, etat, temps, k) {
  const groupe = calque.querySelector(".flammes");
  if (!etat.incendie) {
    groupe.innerHTML = "";
    animationFeu.etincelles = [];
    return;
  }
  const [cx, cy] = positionNoeud(etat.incendie.en_feu);
  const echelle = 0.8;
  const bas = cy + 4;
  let s = `<circle cx="${cx.toFixed(1)}" cy="${(bas - 10).toFixed(1)}" r="${(40 * echelle).toFixed(1)}" fill="url(#lueur-flamme)"/>`;
  for (const [dx, phase] of [[-12, 0], [0, 1], [11, 2]]) {
    const x = cx + dx * echelle;
    const ecart = Math.abs(dx);
    s += langueDeFlamme(x, bas, (26 - ecart) * echelle, 7 * echelle, "#E8453C", temps, phase, echelle);
    s += langueDeFlamme(x, bas, (18 - ecart * 0.7) * echelle, 5 * echelle, "#FF8A3D", temps, phase + 1, echelle);
    s += langueDeFlamme(x, bas, (10 - ecart * 0.4) * echelle, 3 * echelle, JAUNE_FERMETURE, temps, phase + 2, echelle);
  }
  if (!MOUVEMENT_REDUIT.matches) {
    if (Math.random() < 0.3 * k) animationFeu.etincelles.push({ x: cx + (Math.random() - 0.5) * 24 * echelle, y: bas - 10 * echelle, vie: 1 });
    for (let i = animationFeu.etincelles.length - 1; i >= 0; i--) {
      const e = animationFeu.etincelles[i];
      e.y -= 0.5 * k;
      e.x += Math.sin(e.y / 4) * 0.3 * k;
      e.vie -= 0.02 * k;
      if (e.vie <= 0) animationFeu.etincelles.splice(i, 1);
      else s += `<circle cx="${e.x.toFixed(1)}" cy="${e.y.toFixed(1)}" r="1" fill="${JAUNE_FERMETURE}" opacity="${e.vie.toFixed(2)}"/>`;
    }
  }
  groupe.innerHTML = s;
}

// La station en alarme : celle du nœud en feu, une fois l'alarme donnée ("" sinon).
function stationEnAlarme(etat) {
  if (!etat || !etat.incendie || !etat.incendie.alarme) return "";
  return decouper(etat.incendie.en_feu)[0];
}

// Pendant l'alarme, un gyrophare sur chaque carrefour de la station en feu : un faisceau
// rouge qui tourne autour d'une lampe rouge.
function dessinerGyrophares(calque, etat, temps) {
  const station = stationEnAlarme(etat);
  let s = "";
  if (station !== "") {
    const angle = MOUVEMENT_REDUIT.matches ? 0 : ((temps / 300) * 180) / Math.PI;
    for (const n of SCENE.plans[station].noeuds) {
      if (n.type !== "carrefour") continue;
      const [x, y] = positionNoeud(station + ":" + n.id);
      s += `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)})"><path d="M0,0L${(34 * Math.cos(-0.35)).toFixed(1)},${(34 * Math.sin(-0.35)).toFixed(1)}A34,34 0 0 1 ${(34 * Math.cos(0.35)).toFixed(1)},${(34 * Math.sin(0.35)).toFixed(1)}Z" fill="${ROUGE_ALARME}" opacity="0.28" transform="rotate(${angle.toFixed(0)})"/>`;
      s += `<circle r="3.5" fill="${ROUGE_ALARME}"/><circle cx="-1" cy="-1" r="1.2" fill="#FFFFFF"/></g>`;
    }
  }
  calque.querySelector(".gyrophares").innerHTML = s;
}

// Une image de l'incendie : nouvelles bouffées, bouffées en vol, flammes, gyrophares.
// `k` : le temps écoulé depuis l'image précédente, compté en images de 1/60 s.
function dessinerImageIncendie(temps, k) {
  const svg = document.getElementById("scene");
  const etat = lecture.dernier;
  const calque = calqueIncendie(svg);
  if (!incendieEnCours(etat)) {
    animationFeu.bouffees = [];
    animationFeu.etincelles = [];
  } else if (MOUVEMENT_REDUIT.matches) {
    fumeeFigee(etat);
  } else {
    emettreFumee(etat, k);
    avancerBouffees(k);
  }
  dessinerBouffees(calque);
  if (etat) dessinerFlammes(calque, etat, temps, k);
  dessinerGyrophares(calque, etat, temps);
}

// L'animation de l'incendie, image par image, tant qu'il y a un feu ou de la fumée. Avec
// « mouvement réduit », pas d'animation : une seule image, figée, à chaque pas reçu.
function animerIncendie() {
  if (MOUVEMENT_REDUIT.matches || !incendieEnCours(lecture.dernier)) {
    dessinerImageIncendie(performance.now(), 1);
    return;
  }
  if (animationFeu.image !== null) return;
  animationFeu.derniere = performance.now();
  const image = (temps) => {
    // au plus 4 images d'un coup (onglet en arrière-plan, par exemple)
    const k = Math.min(4, (temps - animationFeu.derniere) / (1000 / 60));
    ajusterLePlafond(temps - animationFeu.derniere);
    animationFeu.derniere = temps;
    dessinerImageIncendie(temps, k);
    animationFeu.image = incendieEnCours(lecture.dernier) ? requestAnimationFrame(image) : null;
  };
  animationFeu.image = requestAnimationFrame(image);
}

// ---- les statuts connus : écoutilles fermées et pictogrammes, dans le calque « dynamique » ----

// Une pastille ronde sur un liseré sombre.
function pastille(x, y, rayon, couleur) {
  return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rayon + 1.5}" fill="#141C33"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rayon}" fill="${couleur}"/>`;
}

// « Bloqué » : un badge rouge à croix blanche.
function badgeBloque(x, y) {
  const t = 2.6;
  return pastille(x, y, 5.5, ROUGE_ALARME) + `<path d="M${(x - t).toFixed(1)},${(y - t).toFixed(1)}l${2 * t},${2 * t}m0,${-2 * t}l${-2 * t},${2 * t}" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round"/>`;
}

// « Enfumé » : un petit nuage clair sur une pastille sombre.
function pictoNuage(x, y) {
  const f = (v) => v.toFixed(1);
  return pastille(x, y, 5.5, "#141C33") + `<g fill="#CFCBE8"><circle cx="${f(x - 2)}" cy="${f(y + 1)}" r="2.1"/><circle cx="${f(x + 0.6)}" cy="${f(y - 1)}" r="2.5"/><circle cx="${f(x + 2.5)}" cy="${f(y + 1.2)}" r="1.9"/></g>`;
}

// Une écoutille fermée et verrouillée, en travers d'une arête : pleine et hachurée de jaune.
function ecoutilleFermee(x, y, angle) {
  const largeur = 14;
  let hachures = "";
  for (let v = -largeur / 2; v < largeur / 2; v += 3.5) hachures += `M-2.4,${v}l4.8,2.6`;
  return `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${angle.toFixed(0)})"><rect x="-3" y="${-largeur / 2 - 2}" width="6" height="${largeur + 4}" rx="1.8" fill="#5B5480" stroke="#141C33" stroke-width="1.2"/><path d="${hachures}" stroke="${JAUNE_FERMETURE}" stroke-width="1"/></g>`;
}

// Un nœud bloqué : ses écoutilles se ferment (un disque sombre hachuré de jaune par-dessus).
function noeudFerme(x, y, idComplet) {
  let hachures = "";
  for (let v = -14; v < 10; v += 4.5) hachures += `M${(x + v).toFixed(1)},${(y + 8).toFixed(1)}l8,-16`;
  const id = "ferme-" + idComplet.replace(":", "-");
  return `<clipPath id="${id}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8"/></clipPath><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8" fill="rgba(11, 9, 38, 0.55)"/><path d="${hachures}" stroke="${JAUNE_FERMETURE}" stroke-opacity="0.8" stroke-width="1.4" clip-path="url(#${id})"/>`;
}

// Le voile de fumée sur un nœud : la visibilité baisse avec la fumée.
function voileDeFumee(x, y, niveau) {
  return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(8 + (12 * niveau) / 100).toFixed(1)}" fill="#9A94B8" opacity="${((0.45 * niveau) / 100).toFixed(2)}"/>`;
}

// Les statuts connus de chaque station, dans son calque « dynamique » : voile de fumée sur
// chaque nœud enfumé, nœuds bloqués (hachurés, badge rouge), nœuds enfumés (nuage), arêtes
// bloquées (une écoutille fermée à chaque bout, un badge rouge au milieu). Puis l'animation
// de la fumée et du feu, et l'alarme.
function dessinerFumee(resultat) {
  const svg = document.getElementById("scene");
  preparerDefinitions(svg);
  const parStation = {};
  for (const station of Object.keys(SCENE.dessins)) parStation[station] = "";

  for (const idComplet of Object.keys(resultat.noeuds)) {
    const e = resultat.noeuds[idComplet];
    const station = decouper(idComplet)[0];
    const [x, y] = pointDansLaStation(idComplet);
    let s = "";
    if (e.fumee > 0) s += voileDeFumee(x, y, e.fumee);
    if (e.statut === "bloqué") s += noeudFerme(x, y, idComplet) + badgeBloque(x + 8, y - 8);
    else if (e.statut === "enfumé") s += pictoNuage(x + 8, y - 8);
    parStation[station] += s;
  }
  for (const cle of Object.keys(resultat.aretes)) {
    if (resultat.aretes[cle].statut !== "bloqué") continue;
    const [source, cible] = cle.split(" vers ");
    const station = decouper(source)[0];
    if (station !== decouper(cible)[0]) continue; // un tunnel bloqué se lit déjà à sa couleur
    const a = pointDansLaStation(source);
    const b = pointDansLaStation(cible);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const angle = (Math.atan2(u[1], u[0]) * 180) / Math.PI;
    // les écoutilles, à 11 unités de chaque nœud (ou au tiers d'une arête courte)
    const d = Math.min(11, l / 3);
    parStation[station] += ecoutilleFermee(a[0] + u[0] * d, a[1] + u[1] * d, angle) + ecoutilleFermee(b[0] - u[0] * d, b[1] - u[1] * d, angle);
    parStation[station] += badgeBloque((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  }
  for (const station of Object.keys(parStation)) {
    svg.querySelector(`.station[data-station="${station}"] .dynamique`).innerHTML = parStation[station];
  }
  dessinerLueurFeu();
  animerIncendie();
}

// L'alarme se voit aussi de l'extérieur : une lumière rouge qui respire derrière la station en
// feu, et un liseré rouge autour d'elle (style.css, .station.en-alarme).
function dessinerLueurFeu() {
  const calque = document.getElementById("lueurs-feu");
  if (!calque) return;
  const station = stationEnAlarme(lecture.dernier);
  for (const g of document.querySelectorAll("#scene .station")) g.classList.toggle("en-alarme", g.dataset.station === station);
  if (station === "") {
    calque.innerHTML = "";
    return;
  }
  const points = Object.values(SCENE.dessins[station].positions).map((p) => versScene(station, p));
  const cx = points.reduce((s, p) => s + p[0], 0) / points.length;
  const cy = points.reduce((s, p) => s + p[1], 0) / points.length;
  calque.innerHTML = `<g class="lueur-alarme"><ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="330" ry="220" fill="url(#degrade-alarme)"/></g>`;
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

// ---------- les visiteurs : des astronautes ----------
// Repris de l'ancienne visionneuse (agents.js), redessiné en SVG et en plus grand : un
// astronaute debout, ou assis dans un fauteuil roulant pour un visiteur à mobilité réduite (une
// autre silhouette, pas seulement une autre couleur). Celui qui marche change de pas à chaque
// pas de simulation (jambes en avant, puis en arrière), la roue d'un fauteuil qui roule tourne
// d'un cran ; une flèche cyan au-dessus de la tête montre où va celui qui évacue. Chaque
// silhouette est dessinée une fois (dans les <defs>) puis recopiée (<use>). Pas d'animation
// continue : la scène, très détaillée, ne se redessine ainsi qu'à chaque pas reçu.

const COMBINAISON = "#E8E5FF";
const COMBINAISON_OMBRE = "#B9B3F0";
const VISIERE = "#2F2890";
const SAC_ET_CADRE = "#8C84E8";
const CONTOUR = "#141C33";
// La taille des silhouettes sur la scène : elles mesurent environ 20 unités dans leur repère.
const TAILLE_VISITEUR = 0.75;

// Les poses : l'angle des jambes d'un astronaute (à l'arrêt, puis les deux temps de la marche),
// et celui des rayons d'un fauteuil (trois positions suffisent : ses trois rayons se ressemblent
// tous les 120°).
const POSES_DES_JAMBES = [0, 26, -26];
const POSES_DES_ROUES = [0, 40, 80];

// Une jambe d'astronaute, accrochée à la hanche, écartée de l'angle donné (degrés).
function jambe(sens, angle) {
  return `<g transform="translate(${1.6 * sens},2) rotate(${angle * sens})"><rect x="-1.4" y="0" width="2.8" height="5.5" rx="1" fill="${COMBINAISON_OMBRE}"/></g>`;
}

// Un astronaute debout, centré sur ses hanches, tourné vers la droite (sa visière).
function astronaute(id, angle) {
  const trait = `stroke="${CONTOUR}" stroke-width="1" paint-order="stroke"`;
  return `<g id="${id}"><g stroke="${CONTOUR}" stroke-width="1" paint-order="stroke">${jambe(1, angle)}${jambe(-1, angle)}</g>` +
    `<rect x="-4.6" y="-5" width="3" height="6" rx="0.8" fill="${SAC_ET_CADRE}" ${trait}/>` +
    `<rect x="-3.4" y="-5.5" width="6.8" height="8.5" rx="3" fill="${COMBINAISON}" ${trait}/>` +
    `<circle cy="-8.5" r="4" fill="${COMBINAISON}" ${trait}/>` +
    `<ellipse cx="1" cy="-8.6" rx="2.6" ry="1.9" fill="${VISIERE}"/></g>`;
}

// Un visiteur en fauteuil roulant : une grande roue jaune à rayons (`tour` : l'angle des
// rayons, en degrés), une petite roue avant, le dossier et la personne assise.
function fauteuil(id, tour) {
  let rayons = "";
  for (let k = 0; k < 3; k++) {
    const angle = (tour * Math.PI) / 180 + k * 2.1;
    rayons += `M-1,2.5l${(Math.cos(angle) * 4).toFixed(2)},${(Math.sin(angle) * 4).toFixed(2)}`;
  }
  const trait = `stroke="${CONTOUR}" stroke-width="1" paint-order="stroke"`;
  return `<g id="${id}">` +
    `<rect x="-4.5" y="-6" width="1.6" height="8" fill="${SAC_ET_CADRE}" ${trait}/><rect x="-3" y="0" width="7" height="1.6" fill="${SAC_ET_CADRE}" ${trait}/>` +
    `<rect x="-3" y="-6" width="5.5" height="6.5" rx="2.4" fill="${COMBINAISON}" ${trait}/><rect x="1" y="-0.4" width="4.5" height="2.2" rx="0.8" fill="${COMBINAISON}" ${trait}/>` +
    `<circle cy="-9" r="3.6" fill="${COMBINAISON}" ${trait}/><ellipse cx="1" cy="-9.1" rx="2.3" ry="1.7" fill="${VISIERE}"/>` +
    `<circle cx="-1" cy="2.5" r="4.2" fill="none" stroke="${CONTOUR}" stroke-width="3"/>` +
    `<g fill="none" stroke="${JAUNE_FERMETURE}" stroke-width="1.4"><circle cx="-1" cy="2.5" r="4.2"/><path d="${rayons}"/></g>` +
    `<circle cx="5" cy="5.5" r="1.3" fill="${JAUNE_FERMETURE}" stroke="${CONTOUR}" stroke-width="0.8" paint-order="stroke"/></g>`;
}

// Les silhouettes des visiteurs, pour preparerDefinitions : une par pose (« astronaute-0 » :
// à l'arrêt), et la flèche d'évacuation.
function definitionsDesVisiteurs() {
  let s = "";
  POSES_DES_JAMBES.forEach((angle, pose) => (s += astronaute(`astronaute-${pose}`, angle)));
  POSES_DES_ROUES.forEach((tour, pose) => (s += fauteuil(`fauteuil-${pose}`, tour)));
  return s + `<path id="fleche-evacuation" d="M6.6,0L-4.2,-5.4L-4.2,5.4Z" fill="#5DFFF1" stroke="${CONTOUR}" stroke-width="1" paint-order="stroke"/>`;
}

// La pose d'un visiteur à ce pas : à l'arrêt (0), ou l'un des temps de sa marche, qui change à
// chaque pas (décalé d'un visiteur à l'autre, pour qu'ils ne marchent pas tous au même rythme).
// Avec « mouvement réduit », tout le monde garde la pose à l'arrêt.
function poseDuVisiteur(agent, marche, numero) {
  if (!marche || MOUVEMENT_REDUIT.matches) return 0;
  const pas = lecture.dernier ? lecture.dernier.pas : 0;
  if (agent.pmr) return (pas + numero) % POSES_DES_ROUES.length;
  return 1 + ((pas + numero) % 2);
}

// Un visiteur, au point (x, y) de la scène. `dx` : le sens de son déplacement (vers la gauche
// s'il est négatif : on le retourne) ; `direction` : l'angle de sa flèche s'il évacue (degrés).
function silhouette(agent, x, y, marche, dx, direction, numero) {
  const forme = (agent.pmr ? "fauteuil-" : "astronaute-") + poseDuVisiteur(agent, marche, numero);
  let s = `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${TAILLE_VISITEUR})">`;
  s += `<use href="#${forme}"${dx < 0 ? ` transform="scale(-1,1)"` : ""}/>`;
  if (agent.evacue) s += `<use href="#fleche-evacuation" transform="translate(0,-19) rotate(${direction.toFixed(0)})"/>`;
  return s + `</g>`;
}

// Le sens d'un visiteur sur une arête, autour de la part `part` du trajet : [dx, dy].
function sensSurLArete(a, b, part) {
  const avant = entreDeuxNoeuds(a, b, Math.max(0, part - 0.02)).point;
  const apres = entreDeuxNoeuds(a, b, Math.min(1, part + 0.02)).point;
  return [apres[0] - avant[0], apres[1] - avant[1]];
}

// Chaque visiteur : un astronaute (ou un fauteuil), à la même place qu'avant. Dans les stations,
// ils n'apparaissent qu'en coupe ; dans les tunnels, ils sont visibles même de l'extérieur, sur
// une lueur cyan.
function dessinerVisiteurs(resultat) {
  const svg = document.getElementById("scene");
  preparerDefinitions(svg);
  const calque = document.getElementById("calque-visiteurs");
  const rangs = {};
  let dedans = "";
  let tunnels = "";
  resultat.agents.forEach((agent, numero) => {
    let point;
    let dansUnTunnel = false;
    // le sens de son déplacement, et s'il marche
    let sens = [numero % 2 === 0 ? 1 : -1, 0];
    let marche = false;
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
      sens = sensSurLArete(agent.noeud, agent.suivant, agent.avance);
      marche = true;
    } else if (agent.noeud === "") {
      // En attente devant son premier sas : une file sous le sas, 10 par ligne.
      const sas = positionNoeud(agent.suivant);
      const rang = prendreRang(rangs, "devant " + agent.suivant);
      point = [sas[0] - 18 + (rang % 10) * 4, sas[1] + 14 + Math.floor(rang / 10) * 4];
      sens = [sas[0] - point[0], sas[1] - point[1]];
    } else {
      // En attente au bout d'une arête : la file remonte l'arête depuis le nœud suivant.
      const rang = prendreRang(rangs, agent.noeud + " vers " + agent.suivant);
      const part = Math.max(0, 1 - (8 + rang * ECART_DANS_LA_QUEUE) / longueurArete(agent.noeud, agent.suivant));
      const r = entreDeuxNoeuds(agent.noeud, agent.suivant, part);
      point = r.point;
      dansUnTunnel = r.tunnel;
      sens = sensSurLArete(agent.noeud, agent.suivant, part);
    }
    // la flèche d'un visiteur qui évacue : dans le sens de sa marche, vers le haut s'il attend
    let direction = -90;
    if (marche && Math.hypot(sens[0], sens[1]) > 0.01) direction = (Math.atan2(sens[1], sens[0]) * 180) / Math.PI;
    const forme = silhouette(agent, point[0], point[1], marche, sens[0], direction, numero);
    if (dansUnTunnel) tunnels += `<circle cx="${point[0].toFixed(1)}" cy="${(point[1] - 3).toFixed(1)}" r="11" class="halo"/>` + forme;
    else dedans += forme;
  });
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
  brancherCourbe();
}
