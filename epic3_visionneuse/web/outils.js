// Les tiroirs « Outils », « Incendie » et « Légende », et les outils de l'ancienne visionneuse
// (epics 3 et 4) : navigation.py, chemins.py et l'évacuation. Leur logique est inchangée ;
// leurs résultats se dessinent sur le graphe, en coupe (le mode graphe s'active).
// Les filtres et « Recharger les fichiers » ont été retirés (décision de l'utilisateur,
// 2026-12-10) ; recharger la page relit les fichiers, le serveur les lisant à chaque demande.

// ---------- tiroirs ----------

// Un seul tiroir ouvert à la fois ; le bouton qui l'ouvre le dit (aria-expanded).
function brancherTiroirs() {
  const boutons = document.querySelectorAll("[data-tiroir]");
  for (const bouton of boutons) {
    bouton.addEventListener("click", () => {
      const ouvrir = bouton.getAttribute("aria-expanded") !== "true";
      for (const autre of boutons) {
        autre.setAttribute("aria-expanded", "false");
        document.getElementById(autre.dataset.tiroir).hidden = true;
      }
      if (ouvrir) {
        bouton.setAttribute("aria-expanded", "true");
        document.getElementById(bouton.dataset.tiroir).hidden = false;
      }
    });
  }
  // Échap referme le tiroir ouvert.
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape") return;
    for (const bouton of boutons) {
      if (bouton.getAttribute("aria-expanded") === "true") {
        bouton.click();
        bouton.focus();
      }
    }
  });
}

// ---------- éléments du graphe ----------

function elementNoeud(idComplet) {
  return document.querySelector(`.noeud-graphe[data-noeud="${idComplet}"]`);
}

// L'arête est écrite dans un sens ou dans l'autre dans les fichiers : on cherche les deux.
// Renvoie [élément, vrai si elle est écrite dans l'autre sens].
function elementArete(a, b) {
  const aller = document.querySelector(`.arete-graphe[data-arete="${a} vers ${b}"]`);
  if (aller) return [aller, false];
  return [document.querySelector(`.arete-graphe[data-arete="${b} vers ${a}"]`), true];
}

function retirerClasses(classes) {
  for (const el of document.querySelectorAll(".noeud-graphe, .arete-graphe")) el.classList.remove(...classes);
}

// Retrouve l'identifiant complet (« A:A5 ») d'un nœud écrit comme dans le fichier (« a5 »).
// Renvoie "" si aucun nœud ne porte cet identifiant.
function idComplet(idEcrit) {
  const cherche = idEcrit.trim().toUpperCase();
  for (const id of Object.keys(SCENE.noeuds)) {
    if (SCENE.noeuds[id].id.toUpperCase() === cherche) return id;
  }
  return "";
}

function nomDansLeFichier(id) {
  return SCENE.noeuds[id] ? SCENE.noeuds[id].id : id;
}

// Lit un champ « Nœuds bloqués » (« A5, B3 ») et renvoie la liste des identifiants complets.
function lireBloques(idChamp, erreurs) {
  const bloques = [];
  for (const morceau of document.getElementById(idChamp).value.split(",")) {
    if (morceau.trim() === "") continue;
    const id = idComplet(morceau);
    if (id === "") erreurs.push("nœud inconnu : " + morceau.trim());
    else bloques.push(id);
  }
  return bloques;
}

// Lit un champ « Arêtes encombrées » (« A2-A5=0.8, A12-B1=0.5 ») et renvoie
// {"A:A2|A:A5": 0.8}, avec la source et la cible dans le sens du fichier.
function lireTaux(idChamp, erreurs) {
  const taux = {};
  for (const morceau of document.getElementById(idChamp).value.split(",")) {
    if (morceau.trim() === "") continue;
    const egal = morceau.split("=");
    const bouts = egal[0].split("-");
    if (bouts.length !== 2 || egal.length !== 2) {
      erreurs.push("à écrire comme A2-A5=0.8 : " + morceau.trim());
      continue;
    }
    const premier = idComplet(bouts[0]);
    const second = idComplet(bouts[1]);
    const [arete] = elementArete(premier, second);
    if (!premier || !second || !arete) {
      erreurs.push("arête inconnue : " + egal[0].trim());
      continue;
    }
    const [source, cible] = arete.dataset.arete.split(" vers ");
    taux[source + "|" + cible] = Number(egal[1]);
  }
  return taux;
}

// ---------- navigation.py ----------

// Le dernier résultat reçu : pour chaque nœud, la liste des [voisin, coût] ; null sinon.
const navigation = { voisins: null };

function existeTrajet(depart, arrivee) {
  return depart in navigation.voisins && navigation.voisins[depart].some((v) => v[0] === arrivee);
}

async function lancerNavigation() {
  const erreurs = [];
  const bloques = lireBloques("nav-bloques", erreurs);
  const taux = lireTaux("nav-taux", erreurs);
  if (erreurs.length > 0) {
    document.getElementById("nav-resume").textContent = "À corriger : " + erreurs.join(", ");
    return;
  }
  try {
    const reponse = await envoyer("/api/navigation", {
      pmr: document.getElementById("nav-pmr").checked,
      beta: Number(document.getElementById("nav-beta").value),
      bloques: bloques,
      taux: taux,
    });
    navigation.voisins = (await lireReponse(reponse)).voisins;
  } catch (erreur) {
    document.getElementById("nav-resume").textContent = "Le calcul a échoué : " + erreur.message + ".";
    return;
  }

  // Ce que le graphe de navigation a retiré s'estompe ; les nœuds bloqués sont marqués.
  retirerClasses(["hors-nav", "bloque-nav", "nav-choisi", "arc-choisi"]);
  let nombreDeTrajets = 0;
  for (const id of Object.keys(navigation.voisins)) nombreDeTrajets += navigation.voisins[id].length;
  for (const g of document.querySelectorAll(".noeud-graphe")) {
    g.classList.toggle("hors-nav", !(g.dataset.noeud in navigation.voisins));
    g.classList.toggle("bloque-nav", bloques.includes(g.dataset.noeud));
  }
  // Une arête reste nette si au moins un trajet l'emprunte, dans un sens ou dans l'autre.
  for (const p of document.querySelectorAll(".arete-graphe")) {
    const [source, cible] = p.dataset.arete.split(" vers ");
    p.classList.toggle("hors-nav", !existeTrajet(source, cible) && !existeTrajet(cible, source));
  }
  document.getElementById("nav-resume").textContent = nombreDeTrajets + " trajets possibles (un par sens de chaque arête praticable). Cliquez sur un nœud.";
  document.getElementById("nav-voisins").textContent = "";
  choisirModeGraphe(true);
}

// Clic sur un nœud : sa liste de voisins telle que le moteur l'a calculée, et ses trajets surlignés.
function montrerVoisins(id) {
  if (navigation.voisins === null) return;
  retirerClasses(["nav-choisi", "arc-choisi"]);
  elementNoeud(id).classList.add("nav-choisi");
  const nom = nomDansLeFichier(id);
  if (!(id in navigation.voisins)) {
    document.getElementById("nav-voisins").textContent = nom + " est bloqué : il n'est pas dans le graphe, on ne peut ni y aller ni en partir.";
    return;
  }
  let texte = "Depuis " + nom + ", on peut aller à :\n";
  if (navigation.voisins[id].length === 0) texte += "  (nulle part)";
  for (const [voisin, cout] of navigation.voisins[id]) {
    texte += "  → " + nomDansLeFichier(voisin) + "   coût " + Math.round(cout * 100) / 100 + "\n";
    const [arete] = elementArete(id, voisin);
    if (arete) arete.classList.add("arc-choisi");
  }
  document.getElementById("nav-voisins").textContent = texte;
}

function effacerNavigation() {
  navigation.voisins = null;
  retirerClasses(["hors-nav", "bloque-nav", "nav-choisi", "arc-choisi"]);
  document.getElementById("nav-resume").textContent = "";
  document.getElementById("nav-voisins").textContent = "";
}

// ---------- chemins.py ----------

const CRITERES = ["plus_court", "moins_encombre", "pmr"];
const NOMS_DES_CRITERES = { plus_court: "plus court", moins_encombre: "moins encombré", pmr: "en fauteuil" };
// Les derniers résultats reçus, pour chaque critère : {chemin, cout} ; null sinon.
const comparaison = { resultats: null };

function dessinerChemin(chemin) {
  retirerClasses(["chemin"]);
  for (let i = 0; i < chemin.length; i++) {
    elementNoeud(chemin[i]).classList.add("chemin");
    if (i === 0) continue;
    const [arete] = elementArete(chemin[i - 1], chemin[i]);
    if (arete) arete.classList.add("chemin");
  }
}

function effacerChemin() {
  comparaison.resultats = null;
  retirerClasses(["chemin"]);
  document.getElementById("chemin-resultat").textContent = "";
}

// Écrit les résultats des trois critères l'un sous l'autre, et dessine celui du critère choisi.
function afficherComparaison() {
  retirerClasses(["chemin"]);
  const critereChoisi = document.getElementById("chemin-critere").value;
  let texte = "";
  for (const critere of CRITERES) {
    const resultat = comparaison.resultats[critere];
    texte += NOMS_DES_CRITERES[critere] + (critere === critereChoisi ? " (dessiné)" : "") + " : ";
    if (resultat.chemin.length === 0) {
      texte += "aucun chemin\n";
      continue;
    }
    texte += resultat.chemin.map(nomDansLeFichier).join(" → ") + "\n    coût " + Math.round(resultat.cout * 100) / 100 + "\n";
    if (critere === critereChoisi) dessinerChemin(resultat.chemin);
  }
  texte += "\nLe coût « moins encombré » compte la longueur pénalisée par l'encombrement ; les deux autres, la longueur seule.";
  document.getElementById("chemin-resultat").textContent = texte;
}

async function lancerChemin() {
  effacerChemin();
  const erreurs = [];
  const texteDepart = document.getElementById("chemin-depart").value;
  const texteArrivee = document.getElementById("chemin-arrivee").value;
  const depart = idComplet(texteDepart);
  const arrivee = idComplet(texteArrivee);
  if (depart === "") erreurs.push("départ inconnu : " + texteDepart.trim());
  if (arrivee === "") erreurs.push("arrivée inconnue : " + texteArrivee.trim());
  const bloques = lireBloques("chemin-bloques", erreurs);
  const taux = lireTaux("chemin-taux", erreurs);
  if (erreurs.length > 0) {
    document.getElementById("chemin-resultat").textContent = "À corriger : " + erreurs.join(", ");
    return;
  }
  const resultats = {};
  try {
    for (const critere of CRITERES) {
      const reponse = await envoyer("/api/chemin", {
        depart: depart,
        arrivee: arrivee,
        critere: critere,
        beta: Number(document.getElementById("chemin-beta").value),
        bloques: bloques,
        taux: taux,
      });
      resultats[critere] = await lireReponse(reponse);
    }
  } catch (erreur) {
    document.getElementById("chemin-resultat").textContent = "Le calcul a échoué : " + erreur.message + ".";
    return;
  }
  comparaison.resultats = resultats;
  afficherComparaison();
  choisirModeGraphe(true);
}

function changerCritere() {
  if (comparaison.resultats !== null) afficherComparaison();
}

// ---------- chemins.py : évacuation ----------

const evacuation = { couts: null, suivants: null };

async function lancerEvacuation() {
  effacerEvacuation();
  const erreurs = [];
  const bloques = lireBloques("evac-bloques", erreurs);
  if (erreurs.length > 0) {
    document.getElementById("evac-resultat").textContent = "À corriger : " + erreurs.join(", ");
    return;
  }
  let resultat;
  try {
    resultat = await lireReponse(await envoyer("/api/evacuation", { pmr: document.getElementById("evac-pmr").checked, bloques: bloques }));
  } catch (erreur) {
    document.getElementById("evac-resultat").textContent = "Le calcul a échoué : " + erreur.message + ".";
    return;
  }
  evacuation.couts = resultat.couts;
  evacuation.suivants = resultat.suivants;
  let texte = "Aucun nœud piégé : chacun a un chemin vers un sas.";
  if (resultat.pieges.length > 0) texte = resultat.pieges.length + " nœud(s) piégé(s), sans chemin vers un sas : " + resultat.pieges.map(nomDansLeFichier).join(", ");
  document.getElementById("evac-resultat").textContent = texte + "\nCliquez sur un nœud pour voir son chemin d'évacuation.";
  choisirModeGraphe(true);
}

// Clic sur un nœud : son chemin vers le sas le plus proche.
function montrerEvacuation(id) {
  if (evacuation.couts === null) return;
  retirerClasses(["chemin"]);
  const nom = nomDansLeFichier(id);
  if (!(id in evacuation.couts)) {
    document.getElementById("evac-resultat").textContent = nom + " est bloqué, ou piégé : aucun chemin ne mène à un sas.";
    return;
  }
  // On suit les nœuds suivants jusqu'au sas, qui n'a pas de suivant.
  const chemin = [id];
  let courant = id;
  while (courant in evacuation.suivants) {
    courant = evacuation.suivants[courant];
    chemin.push(courant);
  }
  dessinerChemin(chemin);
  document.getElementById("evac-resultat").textContent = chemin.map(nomDansLeFichier).join(", ") + "\nCoût jusqu'au sas : " + Math.round(evacuation.couts[id] * 100) / 100;
}

function effacerEvacuation() {
  evacuation.couts = null;
  evacuation.suivants = null;
  retirerClasses(["chemin"]);
  document.getElementById("evac-resultat").textContent = "";
}

// ---------- branchements ----------

// Un clic sur un nœud du graphe sert d'abord à allumer le feu, si on l'a demandé ; sinon aux
// outils qui attendent un nœud (voisins de navigation, chemin d'évacuation).
async function cliquerNoeud(id) {
  if (await allumerAuClic(id)) return;
  montrerVoisins(id);
  montrerEvacuation(id);
}

function brancherOutils() {
  brancherTiroirs();
  SCENE.surClicNoeud = cliquerNoeud;
  document.getElementById("nav-lancer").addEventListener("click", lancerNavigation);
  document.getElementById("nav-effacer").addEventListener("click", effacerNavigation);
  document.getElementById("chemin-lancer").addEventListener("click", lancerChemin);
  document.getElementById("chemin-effacer").addEventListener("click", effacerChemin);
  document.getElementById("chemin-critere").addEventListener("change", changerCritere);
  document.getElementById("evac-lancer").addEventListener("click", lancerEvacuation);
  document.getElementById("evac-effacer").addEventListener("click", effacerEvacuation);
}
