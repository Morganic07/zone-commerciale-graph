// Les outils de développeur, rangés dans l'onglet « Outils » : la recherche, et les
// panneaux qui lancent navigation.py, chemins.py et le calcul d'évacuation du moteur
// Python, pour vérifier leurs résultats sur le plan.

// ---------------------------------------------------------------------------------------
// Recherche : estompe les nœuds et les arêtes qui ne correspondent pas aux critères.
// ---------------------------------------------------------------------------------------

// Vrai si le nœud correspond à tous les critères de recherche remplis.
// Un critère vide (« tous », « peu importe ») laisse passer tous les nœuds.
function noeudCorrespond(noeud, idCherche, type, capteur) {
  if (idCherche !== "" && noeud.data("idFichier").toUpperCase() !== idCherche) {
    return false;
  }
  if (type !== "" && noeud.data("type") !== type) {
    return false;
  }
  if (capteur === "avec" && !noeud.data("capteur")) {
    return false;
  }
  if (capteur === "sans" && noeud.data("capteur")) {
    return false;
  }
  return true;
}

// Vrai si l'arête correspond au critère « accessible en fauteuil ».
function areteCorrespond(arete, pmr) {
  if (pmr === "oui" && !arete.data("pmr")) {
    return false;
  }
  if (pmr === "non" && arete.data("pmr")) {
    return false;
  }
  return true;
}

// Estompe tout ce qui ne correspond pas à la recherche. Les boîtes des stations restent.
function appliquerFiltres() {
  const idCherche = document.getElementById("filtre-id").value.trim().toUpperCase();
  const type = document.getElementById("filtre-type").value;
  const capteur = document.getElementById("filtre-capteur").value;
  const pmr = document.getElementById("filtre-pmr").value;
  const filtreSurLesNoeuds = idCherche !== "" || type !== "" || capteur !== "";

  let nombreTrouves = 0;
  let dernierTrouve = null;
  for (const noeud of cy.nodes()) {
    if (noeud.hasClass("station")) {
      continue;
    }
    noeud.removeClass("trouve");
    if (noeudCorrespond(noeud, idCherche, type, capteur)) {
      noeud.removeClass("estompe");
      nombreTrouves = nombreTrouves + 1;
      dernierTrouve = noeud;
    } else {
      noeud.addClass("estompe");
    }
  }

  for (const arete of cy.edges()) {
    let visible = areteCorrespond(arete, pmr);
    // Quand on cherche des nœuds, une arête n'est montrée que si ses deux bouts le sont.
    if (filtreSurLesNoeuds) {
      if (arete.source().hasClass("estompe") || arete.target().hasClass("estompe")) {
        visible = false;
      }
    }
    if (visible) {
      arete.removeClass("estompe");
    } else {
      arete.addClass("estompe");
    }
  }

  // Message sous la recherche, et zoom sur le nœud cherché par son identifiant.
  let message = "";
  if (idCherche !== "" && nombreTrouves === 0) {
    message = "Aucun nœud " + idCherche + " ne correspond.";
  } else if (idCherche !== "") {
    dernierTrouve.addClass("trouve");
    // On centre la vue sur le nœud, avec un zoom modéré pour garder sa station visible.
    cy.zoom(1.2);
    cy.center(dernierTrouve);
  } else if (filtreSurLesNoeuds && nombreTrouves === 0) {
    message = "Aucun nœud ne correspond.";
  } else if (filtreSurLesNoeuds && nombreTrouves === 1) {
    message = "1 nœud correspond.";
  } else if (filtreSurLesNoeuds) {
    message = nombreTrouves + " nœuds correspondent.";
  }
  document.getElementById("message-filtre").textContent = message;
}

function empecherEnvoi(evenement) {
  evenement.preventDefault();
}

// « Tout afficher » vide les champs (bouton de type reset), puis on réapplique.
function toutAfficher() {
  // Le formulaire se vide juste après le clic : on attend qu'il l'ait fait.
  setTimeout(appliquerFiltres, 0);
  // Et on revient à la vue d'ensemble du réseau.
  cadrer(true);
}

// ---------------------------------------------------------------------------------------
// Panneau « navigation.py » : lance graphe_de_navigation du moteur et montre son résultat.
// ---------------------------------------------------------------------------------------

// Le dernier résultat reçu : pour chaque nœud, la liste des [voisin, coût].
// null tant qu'on n'a rien lancé.
const navigation = {voisins: null};

// Retrouve l'identifiant complet (« A:A5 ») d'un nœud écrit comme dans le fichier (« a5 »).
// Renvoie "" si aucun nœud ne porte cet identifiant.
function idComplet(idEcrit) {
  const cherche = idEcrit.trim().toUpperCase();
  for (const noeud of cy.nodes()) {
    if (!noeud.hasClass("station") && noeud.data("idFichier") === cherche) {
      return noeud.id();
    }
  }
  return "";
}

// Lit un champ « Nœuds bloqués » (« A5, B3 ») et renvoie la liste des identifiants complets.
// Les identifiants inconnus sont ajoutés à la liste `erreurs`. Sert aux deux panneaux.
function lireBloques(idChamp, erreurs) {
  const bloques = [];
  const texte = document.getElementById(idChamp).value;
  for (const morceau of texte.split(",")) {
    if (morceau.trim() === "") {
      continue;
    }
    const id = idComplet(morceau);
    if (id === "") {
      erreurs.push("nœud inconnu : " + morceau.trim());
    } else {
      bloques.push(id);
    }
  }
  return bloques;
}

// Lit un champ « Arêtes encombrées » (« A2-A5=0.8, A12-B1=0.5 »). Renvoie un dictionnaire
// {"A:A2|A:A5": 0.8} avec la source et la cible écrites comme dans le fichier.
// Sert aux deux panneaux.
function lireTaux(idChamp, erreurs) {
  const taux = {};
  const texte = document.getElementById(idChamp).value;
  for (const morceau of texte.split(",")) {
    if (morceau.trim() === "") {
      continue;
    }
    const egal = morceau.split("=");
    const bouts = egal[0].split("-");
    // Il faut deux nœuds séparés par un tiret, puis « = » et un taux.
    if (bouts.length !== 2 || egal.length !== 2) {
      erreurs.push("à écrire comme A2-A5=0.8 : " + morceau.trim());
      continue;
    }
    const premier = idComplet(bouts[0]);
    const second = idComplet(bouts[1]);
    // L'arête est écrite dans un sens ou dans l'autre dans le fichier : on cherche les deux.
    let arete = cy.getElementById(premier + " vers " + second);
    if (arete.length === 0) {
      arete = cy.getElementById(second + " vers " + premier);
    }
    if (arete.length === 0) {
      erreurs.push("arête inconnue : " + egal[0].trim());
    } else {
      taux[arete.data("source") + "|" + arete.data("target")] = Number(egal[1]);
    }
  }
  return taux;
}

// Vrai si le résultat contient un trajet de `depart` vers `arrivee`.
function existeTrajet(depart, arrivee) {
  if (!(depart in navigation.voisins)) {
    return false;
  }
  for (const voisinEtCout of navigation.voisins[depart]) {
    if (voisinEtCout[0] === arrivee) {
      return true;
    }
  }
  return false;
}

// Estompe ce que le graphe de navigation a retiré, et marque les nœuds bloqués.
function afficherNavigation(bloques) {
  let nombreDeTrajets = 0;
  for (const id in navigation.voisins) {
    nombreDeTrajets = nombreDeTrajets + navigation.voisins[id].length;
  }

  for (const noeud of cy.nodes()) {
    if (noeud.hasClass("station")) {
      continue;
    }
    noeud.removeClass("hors-nav bloque-nav nav-choisi");
    if (!(noeud.id() in navigation.voisins)) {
      noeud.addClass("hors-nav");
    }
    if (bloques.includes(noeud.id())) {
      noeud.addClass("bloque-nav");
    }
  }

  // Une arête reste nette si au moins un trajet l'emprunte, dans un sens ou dans l'autre.
  for (const arete of cy.edges()) {
    arete.removeClass("hors-nav arc-choisi arc-choisi-inverse");
    const aller = existeTrajet(arete.data("source"), arete.data("target"));
    const retour = existeTrajet(arete.data("target"), arete.data("source"));
    if (!aller && !retour) {
      arete.addClass("hors-nav");
    }
  }

  document.getElementById("nav-resume").textContent = nombreDeTrajets
    + " trajets possibles (un par sens de chaque arête praticable). Cliquez sur un nœud.";
  document.getElementById("nav-voisins").textContent = "";
}

// Envoie la situation choisie au serveur, qui lance graphe_de_navigation.
async function lancerNavigation() {
  const erreurs = [];
  const bloques = lireBloques("nav-bloques", erreurs);
  const taux = lireTaux("nav-taux", erreurs);
  if (erreurs.length > 0) {
    document.getElementById("nav-resume").textContent = "À corriger : " + erreurs.join(", ");
    return;
  }
  const demande = {
    pmr: document.getElementById("nav-pmr").checked,
    beta: Number(document.getElementById("nav-beta").value),
    bloques: bloques,
    taux: taux
  };
  const reponse = await fetch("/api/navigation", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(demande)
  });
  const resultat = await reponse.json();
  navigation.voisins = resultat.voisins;
  afficherNavigation(bloques);
}

// Clic sur un nœud : affiche sa liste de voisins, telle que le moteur l'a calculée,
// et dessine en blanc les trajets possibles depuis lui.
function montrerVoisins(evenement) {
  const noeud = evenement.target;
  if (navigation.voisins === null || noeud.hasClass("station")) {
    return;
  }
  for (const element of cy.elements()) {
    element.removeClass("nav-choisi arc-choisi arc-choisi-inverse");
  }
  noeud.addClass("nav-choisi");

  const nom = noeud.data("idFichier");
  if (!(noeud.id() in navigation.voisins)) {
    document.getElementById("nav-voisins").textContent = nom
      + " est bloqué : il n'est pas dans le graphe, on ne peut ni y aller ni en partir.";
    return;
  }

  let texte = "Depuis " + nom + ", on peut aller à :\n";
  if (navigation.voisins[noeud.id()].length === 0) {
    texte = texte + "  (nulle part)";
  }
  for (const voisinEtCout of navigation.voisins[noeud.id()]) {
    const voisin = cy.getElementById(voisinEtCout[0]);
    const cout = Math.round(voisinEtCout[1] * 100) / 100;
    texte = texte + "  → " + voisin.data("idFichier") + "   coût " + cout + "\n";
    // L'arête est écrite dans un sens ou dans l'autre : la flèche suit le trajet.
    let arete = cy.getElementById(noeud.id() + " vers " + voisinEtCout[0]);
    if (arete.length > 0) {
      arete.addClass("arc-choisi");
    } else {
      arete = cy.getElementById(voisinEtCout[0] + " vers " + noeud.id());
      arete.addClass("arc-choisi-inverse");
    }
  }
  document.getElementById("nav-voisins").textContent = texte;
}

// Efface le résultat : le graphe redevient celui des fichiers.
function effacerNavigation() {
  navigation.voisins = null;
  for (const element of cy.elements()) {
    element.removeClass("hors-nav bloque-nav nav-choisi arc-choisi arc-choisi-inverse");
  }
  document.getElementById("nav-resume").textContent = "";
  document.getElementById("nav-voisins").textContent = "";
}

// ---------------------------------------------------------------------------------------
// Panneau « chemins.py » : lance les trois critères sur le même trajet, écrit leurs
// résultats l'un sous l'autre, et dessine le chemin du critère choisi.
// ---------------------------------------------------------------------------------------

// Les trois critères, dans l'ordre où on les écrit, avec leur nom pour la page.
const CRITERES = ["plus_court", "moins_encombre", "pmr"];
const NOMS_DES_CRITERES = {
  plus_court: "plus court",
  moins_encombre: "moins encombré",
  pmr: "en fauteuil"
};

// Les derniers résultats reçus, pour chaque critère : {chemin, cout}.
// null tant qu'on n'a rien lancé.
const comparaison = {resultats: null};

// Retire le chemin dessiné, et vide le texte du résultat.
function effacerChemin() {
  comparaison.resultats = null;
  for (const element of cy.elements()) {
    element.removeClass("chemin");
  }
  document.getElementById("chemin-resultat").textContent = "";
}

// Dessine en blanc les nœuds du chemin et les arêtes qui les relient.
function dessinerChemin(chemin) {
  for (let i = 0; i < chemin.length; i = i + 1) {
    cy.getElementById(chemin[i]).addClass("chemin");
    if (i === 0) {
      continue;
    }
    // L'arête est écrite dans un sens ou dans l'autre dans le fichier : on cherche les deux.
    let arete = cy.getElementById(chemin[i - 1] + " vers " + chemin[i]);
    if (arete.length === 0) {
      arete = cy.getElementById(chemin[i] + " vers " + chemin[i - 1]);
    }
    arete.addClass("chemin");
  }
}

// Écrit les résultats des trois critères l'un sous l'autre, et dessine le chemin du
// critère choisi dans la liste. Le critère dessiné est marqué en toutes lettres.
function afficherComparaison() {
  for (const element of cy.elements()) {
    element.removeClass("chemin");
  }
  const critereChoisi = document.getElementById("chemin-critere").value;
  let texte = "";

  for (const critere of CRITERES) {
    const resultat = comparaison.resultats[critere];
    texte = texte + NOMS_DES_CRITERES[critere];
    if (critere === critereChoisi) {
      texte = texte + " (dessiné)";
    }
    texte = texte + " : ";

    // Le moteur a renvoyé une liste vide : aucun chemin pour ce critère.
    if (resultat.chemin.length === 0) {
      texte = texte + "aucun chemin\n";
      continue;
    }
    const noms = [];
    for (const id of resultat.chemin) {
      noms.push(cy.getElementById(id).data("idFichier"));
    }
    const cout = Math.round(resultat.cout * 100) / 100;
    texte = texte + noms.join(" → ") + "\n    coût " + cout + "\n";
    if (critere === critereChoisi) {
      dessinerChemin(resultat.chemin);
    }
  }

  texte = texte + "\nLe coût « moins encombré » compte la longueur pénalisée par l'encombrement ;"
    + " les deux autres, la longueur seule.";
  document.getElementById("chemin-resultat").textContent = texte;
}

// Changer de critère dans la liste dessine son chemin, sans relancer le calcul.
function changerCritere() {
  if (comparaison.resultats !== null) {
    afficherComparaison();
  }
}

// Envoie départ, arrivée et situation au serveur, une fois par critère : la page peut
// ainsi comparer les trois chemins d'un même trajet.
async function lancerChemin() {
  effacerChemin();
  const erreurs = [];
  const texteDepart = document.getElementById("chemin-depart").value;
  const texteArrivee = document.getElementById("chemin-arrivee").value;
  const depart = idComplet(texteDepart);
  const arrivee = idComplet(texteArrivee);
  // Le serveur attend des nœuds qui existent : on prévient avant d'envoyer.
  if (depart === "") {
    erreurs.push("départ inconnu : " + texteDepart.trim());
  }
  if (arrivee === "") {
    erreurs.push("arrivée inconnue : " + texteArrivee.trim());
  }
  const bloques = lireBloques("chemin-bloques", erreurs);
  const taux = lireTaux("chemin-taux", erreurs);
  if (erreurs.length > 0) {
    document.getElementById("chemin-resultat").textContent = "À corriger : " + erreurs.join(", ");
    return;
  }

  const resultats = {};
  for (const critere of CRITERES) {
    const demande = {
      depart: depart,
      arrivee: arrivee,
      critere: critere,
      beta: Number(document.getElementById("chemin-beta").value),
      bloques: bloques,
      taux: taux
    };
    const reponse = await fetch("/api/chemin", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify(demande)
    });
    resultats[critere] = await reponse.json();
  }

  comparaison.resultats = resultats;
  afficherComparaison();
}

// ---------------------------------------------------------------------------------------
// Panneau « chemins.py : évacuation » : lance chemins_d_evacuation du moteur, puis montre
// le chemin vers le sas le plus proche du nœud cliqué.
// ---------------------------------------------------------------------------------------

// Le dernier résultat reçu : pour chaque nœud, son coût et le nœud suivant vers la sortie.
// null tant qu'on n'a rien lancé.
const evacuation = {couts: null, suivants: null};

// Écrit une liste d'identifiants complets comme dans les fichiers (« A5, B3 »).
function nomsDansLeFichier(ids) {
  const noms = [];
  for (const id of ids) {
    noms.push(cy.getElementById(id).data("idFichier"));
  }
  return noms.join(", ");
}

// Envoie la situation choisie au serveur, qui lance chemins_d_evacuation.
async function lancerEvacuation() {
  effacerEvacuation();
  const erreurs = [];
  const bloques = lireBloques("evac-bloques", erreurs);
  if (erreurs.length > 0) {
    document.getElementById("evac-resultat").textContent = "À corriger : " + erreurs.join(", ");
    return;
  }
  const demande = {pmr: document.getElementById("evac-pmr").checked, bloques: bloques};
  const reponse = await fetch("/api/evacuation", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(demande)
  });
  const resultat = await reponse.json();
  evacuation.couts = resultat.couts;
  evacuation.suivants = resultat.suivants;

  let texte = "Aucun nœud piégé : chacun a un chemin vers un sas.";
  if (resultat.pieges.length > 0) {
    texte = resultat.pieges.length + " nœud(s) piégé(s), sans chemin vers un sas : "
      + nomsDansLeFichier(resultat.pieges);
  }
  document.getElementById("evac-resultat").textContent = texte
    + "\nCliquez sur un nœud pour voir son chemin d'évacuation.";
}

// Clic sur un nœud : dessine son chemin vers le sas le plus proche.
function montrerEvacuation(evenement) {
  const noeud = evenement.target;
  if (evacuation.couts === null || noeud.hasClass("station")) {
    return;
  }
  for (const element of cy.elements()) {
    element.removeClass("chemin");
  }
  const nom = noeud.data("idFichier");
  if (!(noeud.id() in evacuation.couts)) {
    document.getElementById("evac-resultat").textContent = nom
      + " est bloqué, ou piégé : aucun chemin ne mène à un sas.";
    return;
  }

  // On suit les nœuds suivants jusqu'au sas, qui n'a pas de suivant.
  const chemin = [noeud.id()];
  let courant = noeud.id();
  while (courant in evacuation.suivants) {
    courant = evacuation.suivants[courant];
    chemin.push(courant);
  }
  dessinerChemin(chemin);
  const cout = Math.round(evacuation.couts[noeud.id()] * 100) / 100;
  document.getElementById("evac-resultat").textContent = nomsDansLeFichier(chemin)
    + "\nCoût jusqu'au sas : " + cout;
}

// Efface le résultat : le graphe redevient celui des fichiers.
function effacerEvacuation() {
  evacuation.couts = null;
  evacuation.suivants = null;
  for (const element of cy.elements()) {
    element.removeClass("chemin");
  }
  document.getElementById("evac-resultat").textContent = "";
}
