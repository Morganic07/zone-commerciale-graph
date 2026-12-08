// La simulation : crée une simulation sur le serveur, joue des pas, et montre sur le plan
// l'occupation de chaque nœud et de chaque arête. Puis l'incendie : allume un feu au clic,
// et montre la fumée, les statuts détectés et l'évacuation.

// « creee » : vrai quand le serveur a une simulation à jouer.
// « minuteur » : le numéro du minuteur de la lecture automatique, ou null quand elle
// est arrêtée.
// « agents » : les agents du dernier pas reçu, gardés pour replacer les visiteurs quand
// on déplace un nœud ou une station à la souris.
// « dernierEtat » : le dernier état reçu du serveur (voir DESIGN.md), dessiné à chaque
// image par marques.js ; null sans simulation.
// « pasEnRoute » : la demande d'un pas envoyée au serveur, tant qu'elle n'a pas reçu
// sa réponse ; null sinon.
// « numero » : augmente à chaque création ou effacement ; une réponse arrivée après
// un changement de numéro vient de l'ancienne simulation, on ne l'affiche pas.
const lecture = {
  creee: false, minuteur: null, agents: [], dernierEtat: null, pasEnRoute: null, numero: 0
};

// Ce que l'infobulle ajoute pendant une simulation, pour un nœud : son taux, sa fumée
// et son statut connu.
function decrireNoeudSimule(etatNoeud) {
  let infos = decrireTaux(etatNoeud.taux, etatNoeud.niveau);
  if (etatNoeud.fumee !== undefined) {
    infos = infos + "\nFumée : " + Math.round(etatNoeud.fumee) + " / 100";
  }
  if (etatNoeud.statut !== undefined) {
    infos = infos + "\nStatut connu : " + etatNoeud.statut;
  }
  return infos;
}

// Pour une arête : son taux, les personnes qui y marchent et celles qui attendent au
// bout, et son statut connu.
function decrireAreteSimulee(etatArete) {
  let infos = decrireTaux(etatArete.taux, etatArete.niveau);
  // Le serveur met au niveau 5 une arête où des personnes attendent, même si τ est
  // faible : on dit pourquoi, sinon « τ = 0,00 (niveau 5) » paraît faux.
  if (etatArete.en_attente > 0) {
    infos = infos + ", rouge car une file attend au bout";
  }
  infos = infos + "\nEn marche : " + etatArete.en_marche
    + "\nEn attente au bout : " + etatArete.en_attente;
  if (etatArete.statut !== undefined) {
    infos = infos + "\nStatut connu : " + etatArete.statut;
  }
  return infos;
}

// Le texte que l'infobulle ajoute pendant une simulation ; "" sans simulation.
function decrireSimulation(element) {
  const etat = lecture.dernierEtat;
  if (etat === null) {
    return "";
  }
  if (element.isNode() && element.id() in etat.noeuds) {
    return decrireNoeudSimule(etat.noeuds[element.id()]);
  }
  if (element.isEdge() && element.id() in etat.aretes) {
    return decrireAreteSimulee(etat.aretes[element.id()]);
  }
  return "";
}

// Garde l'état reçu du serveur (les calques le dessinent à chaque image : marques.js),
// et l'écrit dans les indicateurs et dans les panneaux.
function afficherSimulation(resultat) {
  lecture.dernierEtat = resultat;

  // Pendant la lecture, les visiteurs glissent jusqu'au pas suivant à vitesse
  // constante ; un pas joué seul glisse en une demi-seconde.
  if (lecture.minuteur !== null) {
    recevoirAgents(resultat.agents, 1000 / pasParSeconde(), true);
  } else {
    recevoirAgents(resultat.agents, 500, false);
    annoncer(true);
  }
  mettreAJourIndicateurs(resultat);

  const compteurs = resultat.compteurs;
  document.getElementById("sim-horloge").textContent = resultat.pas + " s";
  document.getElementById("sim-resultat").textContent = "Pas " + resultat.pas
    + " (" + resultat.pas + " s)\n"
    + compteurs.crees + " arrivés depuis le début, " + compteurs.repartis + " repartis\n"
    + compteurs.noeud + " dans un nœud, dont " + compteurs.en_visite + " en visite\n"
    + compteurs.arete + " en marche sur une arête\n"
    + compteurs.attente + " en attente d'une place";
  afficherIncendie(resultat.incendie);
  mettreAJourEvacuation(resultat);
  suivreLAlarme(resultat);
}

// Envoie les réglages au serveur, qui crée la simulation. Les visiteurs arrivent
// ensuite à chaque pas.
async function creerSimulation() {
  // Les réponses des pas de l'ancienne simulation ne doivent plus s'afficher.
  lecture.numero = lecture.numero + 1;
  // Un pas est encore en route : on attend que le serveur l'ait joué. Sinon, il
  // risquerait de tomber sur la nouvelle simulation.
  if (lecture.pasEnRoute !== null) {
    await lecture.pasEnRoute;
  }

  const demande = {
    arrivees_par_minute: Number(document.getElementById("sim-arrivees").value),
    part_pmr: Number(document.getElementById("sim-pmr").value)
  };
  const reponse = await fetch("/api/simulation/creer", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(demande)
  });
  // On lit la réponse avant d'effacer l'ancienne simulation : pendant l'attente, les
  // images dessinent encore l'ancien état (et sa fumée).
  const resultat = await reponse.json();
  lecture.creee = true;
  // Une nouvelle simulation n'a pas de feu : on peut en allumer un.
  annulerLeChoixDuFeu();
  document.getElementById("inc-allumer").disabled = false;
  document.getElementById("inc-resultat").textContent = "";
  oublierAgents();
  oublierFumee();
  effacerIndicateurs();
  afficherSimulation(resultat);
}

// Bouton « Recommencer » : arrête la lecture et repart d'une simulation vide, avec les
// réglages du moment.
async function recommencer() {
  arreterLecture();
  await creerSimulation();
}

// Curseur d'affluence, pendant qu'on le déplace : écrit sa valeur à côté de lui.
function afficherAffluence() {
  const arrivees = document.getElementById("sim-arrivees").value;
  document.getElementById("sim-arrivees-valeur").textContent = arrivees + "/min";
}

// Curseur d'affluence, une fois lâché : si une simulation tourne, envoie la valeur au
// serveur. Les arrivées changent dès le pas suivant. On attend que le curseur soit
// lâché pour n'envoyer qu'une demande, et non une à chaque cran parcouru.
async function changerAffluence() {
  const arrivees = Number(document.getElementById("sim-arrivees").value);
  // Pas encore de simulation : la valeur servira à sa création.
  if (!lecture.creee) {
    return;
  }
  await fetch("/api/simulation/affluence", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({arrivees_par_minute: arrivees})
  });
}

// Nombre de pas joués par seconde pendant la lecture, lu dans la liste « Vitesse ».
function pasParSeconde() {
  return Number(document.getElementById("sim-vitesse").value);
}

// Liste « Vitesse » : pendant la lecture, on relance le minuteur au nouveau rythme.
function changerVitesse() {
  if (lecture.minuteur !== null) {
    clearInterval(lecture.minuteur);
    lecture.minuteur = setInterval(jouerUnPas, 1000 / pasParSeconde());
  }
}

// Joue un pas sur le serveur et affiche le nouvel état.
async function jouerUnPas() {
  // Le pas précédent (ou la création) n'a pas encore répondu : on attend. Sinon deux
  // réponses pourraient se croiser, et la plus ancienne s'afficherait en dernier.
  if (lecture.pasEnRoute !== null) {
    return;
  }
  // Pas encore de simulation : « Lecture » ou « 1 pas » la crée d'abord. Elle est
  // rangée dans pasEnRoute, pour qu'un second clic ne la crée pas une deuxième fois.
  if (!lecture.creee) {
    lecture.pasEnRoute = creerSimulation();
    await lecture.pasEnRoute;
    lecture.pasEnRoute = null;
  }
  const numero = lecture.numero;
  lecture.pasEnRoute = fetch("/api/simulation/pas", {method: "POST"});
  const reponse = await lecture.pasEnRoute;
  const resultat = await reponse.json();
  lecture.pasEnRoute = null;
  // La simulation a été recréée ou effacée pendant ce pas : la réponse est périmée.
  if (numero !== lecture.numero) {
    return;
  }
  afficherSimulation(resultat);
}

// Bouton « Lecture » : lance ou arrête la lecture automatique.
function basculerLecture() {
  if (lecture.minuteur === null) {
    lecture.minuteur = setInterval(jouerUnPas, 1000 / pasParSeconde());
    document.getElementById("sim-lecture").textContent = "❚❚ Pause";
    // Le premier pas part tout de suite, sans attendre le minuteur.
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
  document.getElementById("sim-lecture").textContent = "▶ Lecture";
}

// Efface la simulation du plan, quand on recharge les fichiers du réseau.
function effacerSimulation() {
  arreterLecture();
  // La réponse d'un pas encore en route ne doit pas redessiner la simulation effacée.
  lecture.numero = lecture.numero + 1;
  lecture.creee = false;
  lecture.dernierEtat = null;
  oublierAgents();
  oublierFumee();
  effacerIndicateurs();
  document.getElementById("sim-horloge").textContent = "0 s";
  document.getElementById("sim-resultat").textContent = "";
  document.getElementById("inc-resultat").textContent = "";
  annulerLeChoixDuFeu();
  document.getElementById("inc-allumer").disabled = false;
}

// ---------------------------------------------------------------------------------------
// Incendie : allume un feu au clic dans la simulation en cours, puis montre la fumée,
// les statuts détectés et les indicateurs de l'évacuation.
// ---------------------------------------------------------------------------------------

// « choixDuNoeud » : vrai entre le clic sur « Allumer un feu » et le clic sur un nœud.
const incendie = {choixDuNoeud: false};

// Écrit les indicateurs de l'évacuation dans l'onglet Incendie (etat_de_l_incendie, serveur).
function afficherIncendie(etatIncendie) {
  const resultat = document.getElementById("inc-resultat");
  if (!etatIncendie) {
    return;
  }
  let texte = "Feu en " + etatIncendie.en_feu + "\n";
  if (!etatIncendie.alarme) {
    resultat.textContent = texte + "Alarme : pas encore (aucun capteur n'a détecté la fumée)";
    return;
  }
  const sas = [];
  for (const identifiant in etatIncendie.charge) {
    sas.push(identifiant + " : " + etatIncendie.charge[identifiant]);
  }
  texte = texte + "Alarme donnée : " + etatIncendie.presents + " présents dans la station\n"
    + etatIncendie.sauves + " sauvés, " + etatIncendie.pieges + " piégés, "
    + etatIncendie.a_bord + " encore à bord\n"
    + "Sauvés par sas : " + (sas.length > 0 ? sas.join(", ") : "aucun pour l'instant");
  if (etatIncendie.duree !== null) {
    texte = texte + "\nÉvacuation terminée en " + etatIncendie.duree + " s";
  }
  resultat.textContent = texte;
}

// Pendant l'alarme, demande au serveur les chemins d'évacuation (chemins_d_evacuation)
// avec les nœuds bloqués du moment, pour dessiner les flèches et les piégés. On ne la
// refait que quand la liste des nœuds bloqués change.
async function mettreAJourEvacuation(resultat) {
  if (!resultat.incendie || !resultat.incendie.alarme) {
    return;
  }
  const bloques = [];
  for (const id in resultat.noeuds) {
    if (resultat.noeuds[id].statut === "bloqué") {
      bloques.push(id);
    }
  }
  const cle = bloques.join(",");
  if (cle === evacuationAffichee.cle) {
    return;
  }
  evacuationAffichee.cle = cle;
  const numero = lecture.numero;
  const reponse = await fetch("/api/evacuation", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({pmr: false, bloques: bloques})
  });
  const chemins = await reponse.json();
  if (numero !== lecture.numero) {
    return;
  }
  evacuationAffichee.suivants = chemins.suivants;
  evacuationAffichee.pieges = chemins.pieges;
}

// Pré-remplit α, θ₁, θ₂ et δ avec les valeurs de incendie.json.
async function chargerReglagesDuFeu() {
  const reponse = await fetch("/api/incendie/reglages");
  const reglages = await reponse.json();
  document.getElementById("inc-alpha").value = reglages.alpha;
  document.getElementById("inc-theta1").value = reglages.theta1;
  document.getElementById("inc-theta2").value = reglages.theta2;
  document.getElementById("inc-delta").value = reglages.delta;
}

// Bouton « Allumer un feu » : le prochain clic sur un nœud y mettra le feu. Un second
// clic sur le bouton annule.
function choisirLeFeu() {
  if (incendie.choixDuNoeud) {
    annulerLeChoixDuFeu();
    return;
  }
  incendie.choixDuNoeud = true;
  document.getElementById("inc-allumer").setAttribute("aria-pressed", "true");
  document.getElementById("consigne-feu").hidden = false;
  document.getElementById("plan").classList.add("choix-du-feu");
}

// Pendant le choix du feu, le nœud survolé s'entoure d'orange : on voit où il prendra.
function viserUnNoeud(evenement) {
  if (incendie.choixDuNoeud && !evenement.target.hasClass("station")) {
    evenement.target.addClass("cible-du-feu");
  }
}

function quitterUnNoeud(evenement) {
  evenement.target.removeClass("cible-du-feu");
}

// Range le viseur : plus de feu au prochain clic.
function annulerLeChoixDuFeu() {
  incendie.choixDuNoeud = false;
  cy.nodes(".cible-du-feu").removeClass("cible-du-feu");
  document.getElementById("inc-allumer").setAttribute("aria-pressed", "false");
  document.getElementById("consigne-feu").hidden = true;
  document.getElementById("plan").classList.remove("choix-du-feu");
}

// Clic sur un nœud après « Allumer un feu » : envoie le nœud et les réglages au serveur.
// Sans simulation en cours, elle est d'abord créée.
async function allumerAuClic(evenement) {
  const noeud = evenement.target;
  if (!incendie.choixDuNoeud || noeud.hasClass("station")) {
    return;
  }
  annulerLeChoixDuFeu();
  // Comme pour un pas (jouerUnPas) : on attend la réponse en cours, et la demande est
  // rangée dans pasEnRoute pour qu'aucun pas ne parte avant que le feu soit allumé.
  if (lecture.pasEnRoute !== null) {
    await lecture.pasEnRoute;
  }
  if (!lecture.creee) {
    await creerSimulation();
  }
  const numero = lecture.numero;
  const demande = {
    noeud: noeud.id(),
    alpha: Number(document.getElementById("inc-alpha").value),
    theta1: Number(document.getElementById("inc-theta1").value),
    theta2: Number(document.getElementById("inc-theta2").value),
    delta: Number(document.getElementById("inc-delta").value)
  };
  lecture.pasEnRoute = fetch("/api/incendie/allumer", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(demande)
  });
  const reponse = await lecture.pasEnRoute;
  const resultat = await reponse.json();
  lecture.pasEnRoute = null;
  if (numero !== lecture.numero) {
    return;
  }
  // Un seul feu par simulation : « Recommencer » rend le bouton.
  document.getElementById("inc-allumer").disabled = true;
  afficherSimulation(resultat);
}
