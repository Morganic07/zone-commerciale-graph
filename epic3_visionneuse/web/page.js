// Démarrage de la page : dessine le ciel, demande le réseau au serveur, construit la scène,
// puis branche les commandes. Ordre des fichiers (index.html) : iso.js et stations.js (le dessin),
// scene.js (la scène), planetes.js (le décor du fond), simulation.js, outils.js, puis celui-ci.

// Demande le réseau au serveur, qui relit les fichiers JSON à chaque fois : après une
// modification d'un fichier, recharger la page suffit.
async function chargerReseau() {
  construireScene(await lireReponse(await fetch("/api/reseau")));
}

async function demarrer() {
  dessinerCiel();
  animerPlanetes(); // n'attend pas : la rotation démarre quand ses textures sont chargées
  // Sans réseau (serveur arrêté, fichier JSON invalide, station sans illustration), la page
  // le dit au lieu de rester vide.
  try {
    await chargerReseau();
  } catch (erreur) {
    direMessage("Impossible d'afficher le réseau : " + erreur.message + ". Vérifiez que le serveur tourne (python -m serveur), puis rechargez la page.");
    return;
  }
  activerZoom(document.getElementById("scene"));
  brancherPanneaux();
  document.getElementById("mode-graphe").addEventListener("click", () => choisirModeGraphe(!SCENE.modeGraphe));
  brancherSimulation();
  brancherOutils();
  // les noms et panneaux ont une taille fixe à l'écran : on les recalcule si la fenêtre change
  window.addEventListener("resize", dessinerReperes);
}

demarrer();
