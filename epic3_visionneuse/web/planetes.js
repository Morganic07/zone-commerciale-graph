// Le décor du fond, ajouté par-dessus le ciel (dessinerCiel, scene.js, qui ne change pas) :
// deux planètes qui flottent, une météorite qui traverse le ciel de temps en temps (index.html
// et style.css, en CSS), et des étoiles filantes, lancées ici à des moments au hasard.
// Avec « mouvement réduit », tout reste immobile : pas d'étoile filante, pas de météorite.

const MOUVEMENT_REDUIT = window.matchMedia("(prefers-reduced-motion: reduce)");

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
