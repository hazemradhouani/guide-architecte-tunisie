/* Mouvement du guide (v5) : ressort, durées, vibration, passage d'une page à l'autre.
   Chaque mouvement a un métier, peut être interrompu, et devient immédiat en mode calme. Rien ici ne touche les éléments d'un dessin. */
"use strict";
(() => {
const H = document.documentElement, reduit = matchMedia("(prefers-reduced-motion: reduce)");
const bouge = () => !("calme" in H.dataset) && !reduit.matches;
/* Durées et courbes : une seule source, les jetons de styles.css */
let style = null; const jeton = n => (style ||= getComputedStyle(H)).getPropertyValue(n).trim();
const duree = n => { const v = jeton("--d-" + n); return parseFloat(v) * (/ms$/.test(v) ? 1 : 1000) || 0; }, courbe = n => jeton("--" + n) || "ease-out";

/* Ressort à la manière d'un objet : reponse = temps de réaction en secondes, amorti = 1 sans rebond.
   Il part de la vitesse du doigt et s'arrête où l'on veut : { vitesse, arreter() }. Unités par seconde. */
function ressort({ de, vers, vitesse = 0, reponse = .3, amorti = 1, precision, surPas, fin }) {
  const w = 2 * Math.PI / reponse, seuil = precision ?? Math.max(1e-4, Math.abs(de - vers) * .002); let x = de - vers, v = vitesse, t0 = 0, raf = 0;
  const pas = t => {
    const dt = Math.min(.064, t0 ? (t - t0) / 1000 : .016), n = Math.ceil(dt / .004), h = dt / n; t0 = t;
    for (let i = 0; i < n; i++) { v += (-w * w * x - 2 * amorti * w * v) * h; x += v * h; }
    if (Math.abs(x) < seuil && Math.abs(v) < seuil * 30) { raf = 0; surPas(vers); fin?.(); return; }
    raf = requestAnimationFrame(pas); surPas(vers + x);
  };
  raf = requestAnimationFrame(pas);
  return { get vitesse() { return v; }, arreter() { cancelAnimationFrame(raf); raf = 0; } };
}
/* Où s'arrêterait un objet lancé à cette vitesse (px/s) */
const elan = (v, frein = .994) => v / 1000 * frein / (1 - frein);
/* Vitesse du doigt sur les 80 dernières millisecondes */
function suivi() { let l = []; return { noter(x, y) { const t = performance.now(); l.push([t, x, y]); while (l.length > 2 && t - l[0][0] > 80) l.shift(); }, vitesse() { const a = l[0], b = l[l.length - 1], d = b ? (b[0] - a[0]) / 1000 : 0; return !b || performance.now() - b[0] > 60 || d < .008 ? [0, 0] : [(b[1] - a[1]) / d, (b[2] - a[2]) / d]; } }; }
/* Agrandissement posé par index.html sur un téléphone en vue ordinateur : le doigt et getBoundingClientRect parlent en pixels agrandis, les styles non */
const grossi = () => H.style.zoom ? H.getBoundingClientRect().width / H.offsetWidth : 1;
/* Vibration courte : Android seulement, jamais en mode calme ni sans geste */
const vibrer = ms => { if (bouge() && navigator.vibrate && (navigator.userActivation?.hasBeenActive ?? true)) navigator.vibrate(ms); };
/* Apparition d'un bloc HTML là où il n'y avait rien */
const entrer = (el, { dx = 0, dy = 0, ms = duree("court") } = {}) => bouge() ? el.animate([{ opacity: 0, transform: `translate(${dx}px,${dy}px)` }, { opacity: 1, transform: "none" }], { duration: ms, easing: courbe("sortie") }) : null;
/* Un texte ou une page en remplace un autre au même endroit : il part d'une encre pâle, jamais de rien. Aucune image n'est vide */
const remplacer = (el, { dx = 0, dy = 0, de = `translate(${dx}px,${dy}px)`, ms = duree("court") } = {}) => bouge() ? el.animate([{ opacity: .4, transform: de }, { opacity: 1, transform: "none" }], { duration: ms, easing: courbe("sortie") }) : null;

/* Passage d'une page à l'autre. avant() et apres() rendent l'élément partagé (vignette, dessin) ou null ; changer() remplace la page.
   Sans élément partagé, ou si le navigateur ne sait pas faire : un fondu court. */
let enCours = null;
function passer({ sens, main, avant, apres, changer }) {
  const direct = () => { changer(); if (sens === "depart") return; if (sens === "suivante" || sens === "precedente") remplacer(main.firstElementChild || main, { dx: sens === "suivante" ? 28 : -28, ms: duree("moyen") }); else remplacer(main, { ms: duree(sens === "onglet" ? "appui" : "court") }); };
  const source = bouge() && avant && document.startViewTransition && !document.hidden ? avant() : null;
  enCours?.skipTransition?.(); enCours = null;
  if (!source) return direct();
  let cible = null; H.dataset.passage = sens; source.style.viewTransitionName = "planche";
  const t = enCours = document.startViewTransition(() => { source.style.viewTransitionName = ""; if (enCours !== t) return; /* doublé par une autre page : ne plus rien changer */ changer(); cible = apres?.(); if (cible) cible.style.viewTransitionName = "planche"; });
  t.ready.catch(() => {});
  t.finished.catch(() => {}).then(() => { if (cible) cible.style.viewTransitionName = ""; if (enCours === t) { enCours = null; delete H.dataset.passage; } });
}
window.Mouvement = { bouge, grossi, duree, courbe, ressort, elan, suivi, vibrer, entrer, remplacer, passer };
})();
