/* Guide de l'architecte en Tunisie, v8 : coque, espaces, fiches, visas, fiche A4.
   Interactions sur le HTML seulement (transform, opacity). Les dessins SVG n'animent que opacity et stroke-dashoffset.
   Autour : rendu.js dessine, feuille.js donne la tête et le pied de chaque page, tri.js choisit dans une liste, mouvement.js bouge, planche.js fait avancer et agrandit un dessin. */
"use strict";
{
const H = document.documentElement;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const { fr, brut, esc, ico, tete } = window.Feuille;
const R = window.Rendu;
const NIVEAU = R.MOT;
const ORDRE_ST = ["T", "C", "R", "M", "P", "U"];
const CHANTIER = "principal";
const DUREE_MAINTIEN = 700, DUREE_EFFACER = 1200;
const pointeurFin = matchMedia("(hover: hover) and (pointer: fine)");
const { bouge, grossi, vibrer, duree, courbe, remplacer } = window.Mouvement;
const plier = Recherche.plier;
const dateFr = t => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const FORMATS = {}; // un format par nombre de décimales : le construire coûte 20 ms sur un téléphone lent
const nombre = (n, d = 2) => Number.isFinite(n) ? (FORMATS[d] ||= new Intl.NumberFormat("fr-FR", { maximumFractionDigits: d })).format(n) : "0";
const lsLire = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
const ssLire = (k, d) => { try { return JSON.parse(sessionStorage.getItem(k)) ?? d; } catch (e) { return d; } }, ssEcrire = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* rien à faire */ } };
const lsEcrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }; // faux : stockage absent ou plein
document.body.addEventListener("touchstart", () => {}, { passive: true }); // Safari sur iPhone ne montre l'appui (:active) que si la page écoute le doigt
const annoncer = m => { const a = $("#annonce"); a.textContent = ""; setTimeout(() => { a.textContent = m; }, 40); };

/* ---------- État ---------- */
// Ce qui est relu sur l'appareil n'est jamais cru sur parole : une autre page de la même adresse, une extension ou une panne a pu l'écrire
const objet = x => x && typeof x === "object" && !Array.isArray(x) ? x : {};
const reglagesSurs = r => ({ calme: objet(r).calme === true, soleil: objet(r).soleil === true, sources: objet(r).sources === true, papier: ["calque", "bleu"].includes(objet(r).papier) ? r.papier : "appareil", taille: ["115", "130"].includes(objet(r).taille) ? r.taille : "100" });
const visasSurs = v => Object.fromEntries(Object.entries(objet(v)).filter(([k, x]) => /^[\w-]{1,80}$/.test(k) && Number.isFinite(new Date(objet(x).le ?? NaN).getTime())).map(([k, x]) => [k, { le: new Date(x.le).getTime() }]));
const souvenirSur = m => { m = objet(m); return { y: Number.isFinite(m.y) ? m.y : 0, ...(Number.isInteger(m.pas) && m.pas > 0 ? { pas: m.pas } : {}), ...(Array.isArray(m.volets) ? { volets: m.volets } : {}), ...(typeof m.pli === "string" ? { pli: m.pli } : {}) }; };
let G = null;
const CACHE = {};
const etat = {
  reglages: reglagesSurs(lsLire("guide-v4-reglages", {})),
  visas: visasSurs(lsLire("guide-v4-visas", {})),
  stockage: "attente", outils: {}, vu: String(lsLire("guide-v4-vu", "")), coupeVue: false, dl: null
};
let nettoyages = [], vie = new AbortController(); // vie : écouteurs posés sur <main>, coupés au changement de vue
const auNettoyage = f => nettoyages.push(f);

function appliquerReglages() {
  const r = etat.reglages;
  if (r.calme) H.dataset.calme = ""; else delete H.dataset.calme;
  if (r.soleil) H.dataset.soleil = ""; else delete H.dataset.soleil;
  if (r.taille && r.taille !== "100") H.dataset.taille = r.taille; else delete H.dataset.taille;
  poserPapier(); lsEcrire("guide-v4-reglages", r);
}
/* Le papier : celui de l'appareil, calque ou bleu. La couverture est toujours un tirage bleu ; le plein soleil passe avant tout (styles) */
function poserPapier() {
  const p = H.dataset.vue === "accueil" ? "bleu" : etat.reglages.papier; if (p === "appareil") delete H.dataset.papier; else H.dataset.papier = p;
  self.teinterBarre?.(); // index.html : la barre du téléphone prend la couleur du papier affiché, plein soleil compris
}

/* Reprise après une nouvelle version : champs des outils */
const hot = self.claude?.hot;
const photo = () => hot?.snapshot?.(() => ({ outils: etat.outils }));

/* ---------- Données ---------- */
const etapeDe = h => G.etapes.find(e => e.id.toLowerCase() === h);
/* Un lot de matériaux a la forme d'une étape : ses fiches se chargent, se cherchent et se visent de la même façon. Seuls son numéro (série M) et sa place changent */
const dossiers = () => [...G.etapes, ...G.lots];
function ficheMeta(id) { for (const e of dossiers()) { const f = e.fiches.find(x => x.id === id); if (f) return { etape: e, fiche: f }; } return null; }
async function chargerEtape(eid) {
  if (CACHE[eid]) return CACHE[eid];
  const r = await fetch(`data/etapes/${eid}.json`);
  if (!r.ok) throw new Error("etape");
  const d = await r.json(), deGuide = new Map(dossiers().find(e => e.id === eid).fiches.flatMap(f => f.arrets.map(a => [a.id, [a, f.id]]))); // les points d'arrêt sont écrits une fois, dans guide.json
  for (const f of d.fiches) f.arrets = f.arrets.map(id => { const [a, fiche] = deGuide.get(id); return fiche === f.id ? a : { ...a, repris: fiche }; });
  for (const [id, c] of Object.entries(d.cotes || {})) G.claims[id] ||= c; // ce qu'il faut pour écrire les cotes
  return (CACHE[eid] = d);
}
/* La planche d'une fiche : ses vues tirées du modèle Blender. Elle voyage à part, seulement avec sa page */
const PLANCHES = {}, chargerPlanche = async id => PLANCHES[id] ||= await lireJson(`planches/${id}.json`);
const chargerFiche = meta => Promise.all([chargerEtape(meta.etape.id), meta.fiche.planche && chargerPlanche(meta.fiche.id)]).then(l => l[0]), fichePrete = meta => !!CACHE[meta.etape.id] && (!meta.fiche.planche || !!PLANCHES[meta.fiche.id]);
const statut = id => G.statuts[id] || G.claims[id]?.statut || "U";
/* Le premier écran n'attend que l'essentiel (guide.json). Les preuves et l'index de recherche arrivent ensuite, ou dès qu'on les demande. */
const lireJson = f => fetch("data/" + f).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
const unefois = f => { let p = null; return () => p ||= f().catch(e => { p = null; throw e; }); };
/* Une page ne charge que les preuves de son étape ou de son lot ; le fichier entier n'est demandé que par la recherche, les sources et ce qui manque encore */
const CONFLITS = [], PREUVES_DE = {}, poserPreuves = d => { Object.assign(G.claims, d.claims); for (const c of d.conflits) if (!CONFLITS.some(x => x.id === c.id)) CONFLITS.push(c); };
const chargerPreuves = unefois(() => lireJson("preuves.json").then(d => { poserPreuves(d); G.conflits = d.conflits; }));
const chargerPreuvesDe = eid => (PREUVES_DE[eid] ||= unefois(() => G.conflits ? Promise.resolve() : lireJson(`preuves/${eid}.json`).then(poserPreuves)))();
const manquent = (ids, conflit) => ids.some(id => !G.claims[id]?.id) || (!!conflit && !CONFLITS.some(c => c.id === conflit)); // une cote seule n'a pas encore sa source
async function chargerPour(ids, conflit) { const h = routeDe(), eid = (ficheMeta(h === "accueil" ? FICHE_ESSAI : h)?.etape || etapeDe(h))?.id; if (eid) await chargerPreuvesDe(eid).catch(() => {}); if (manquent(ids, conflit)) await chargerPreuves(); }
/* La recherche répond dès que les pages sont là ; les valeurs du registre la rejoignent quand on l'ouvre */
const chargerRecherche = unefois(() => lireJson("recherche.json").then(l => { G.recherche = Recherche.avecArrets(l, dossiers()); indexer(); }));
const chargerValeurs = unefois(() => Promise.all([chargerRecherche(), chargerPreuves()]).then(() => { ATTENTE.unshift(...valeursDeRecherche().reverse()); indexerLaSuite(); }));
const chargerVignettes = unefois(() => lireJson("vignettes.json").then(d => { G.vignettes = d; }));
const fichesEnOrdre = () => FICHES_ORDRE ||= [...G.etapes.flatMap(e => e.fiches.map((f, i) => ({ fiche: f, etape: e, rang: i + 1, num: `${String(e.n).padStart(2, "0")}.${i + 1}` }))), ...G.lots.flatMap(e => e.fiches.map(f => ({ fiche: f, etape: e }))).map((x, i) => ({ ...x, rang: i + 1, num: `M.${i + 1}` }))]; let FICHES_ORDRE = null;
const ditFiche = x => x.etape.lot ? `Matériau ${x.rang}` : `Fiche ${x.rang} de l’étape ${x.etape.n}`;
const ouFiche = x => x.etape.lot ? x.etape.titre : `Étape ${x.etape.n}`; // où tombe une fiche, en deux mots
const vues = () => { const l = lsLire("guide-v6-vues", []); return Array.isArray(l) ? l.filter(id => typeof id === "string" && ficheMeta(id)) : []; }, noterVue = id => lsEcrire("guide-v6-vues", [id, ...vues().filter(x => x !== id)].slice(0, 4)); // les dernières fiches ouvertes, pour l'index
const rangDe = id => fichesEnOrdre().findIndex(x => x.fiche.id === id);
const tousArrets = () => dossiers().flatMap(e => e.fiches.flatMap(f => f.arrets.map(a => ({ ...a, etape: e, fiche: f }))));

/* ---------- Preuves : vue claire par défaut, statuts affichés sur demande (Réglages) ----------
   En vue claire, rien que le « ? » de ce qui n'est pas vérifié ou en conflit ; un appui sur la règle, la valeur ou la cote ouvre la preuve. */
const avecSources = () => etat.reglages.sources;
const doute = (ids, conflit) => `<button class="doute" type="button" data-claims="${brut(ids.join(" "))}"${conflit ? ` data-conflit="${brut(conflit)}"` : ""} aria-label="${conflit ? "Les sources se contredisent" : "À vérifier"}\u00a0: voir pourquoi"><span aria-hidden="true">?</span></button>`;
const EXEMPLE = { C: "exemple d’un CCTP", R: "guide étranger", M: "fiche fabricant", P: "usage", U: "à vérifier", T: "texte officiel" };
/* Ce qu'il faut savoir pour lire un dessin, dans son cartouche : son échelle, puis l'origine des cotes seulement quand elle change leur portée */
function piedDessin(sp) {
  const s = new Set((sp.dims || []).map(d => statut(d.claim))), bouts = [sp.echelle || "Schéma sans échelle."];
  if (avecSources()) bouts.push("Trait plein\u00a0: valeur lue. Tirets\u00a0: usage. Gris\u00a0: à vérifier.");
  else { if (s.has("C") && !/CCTP/.test(bouts[0])) bouts.push("Cotes\u00a0: exemple d’un CCTP."); else if (s.has("R") && !/guide|norme|français/i.test(bouts[0])) bouts.push("Cotes\u00a0: guide étranger."); if (s.has("U")) bouts.push("«\u202f?\u202f»\u00a0: à vérifier."); }
  return esc(bouts.join(" "));
}
function piedPlanche(D) {
  const s = new Set(Object.values(D.vues).flatMap(v => (v.c || []).map(c => statut(c.claim)))), bouts = [D.note, D.schema ? "Schéma sans échelle." : "À\u00a0l’échelle\u00a0; sans cote, un exemple."];
  if (avecSources()) bouts.push("Trait plein\u00a0: valeur lue. Tirets\u00a0: usage. Gris\u00a0: à vérifier."); else if (s.has("U")) bouts.push("«\u202f?\u202f»\u00a0: à vérifier.");
  return esc(bouts.filter(Boolean).join(" "));
}
function puces(ids) {
  if (!avecSources()) return ids?.length && ids.every(id => statut(id) === "U") ? doute(ids) : "";
  const groupes = {};
  for (const id of ids || []) (groupes[statut(id)] ||= []).push(id);
  return ORDRE_ST.filter(s => groupes[s]).map(s => `<button class="puce st-${s}" type="button" data-claims="${brut(groupes[s].join(" "))}">${NIVEAU[s]}</button>`).join("");
}
function puceRegle(r) {
  if (!avecSources()) return r.conflit || r.doute ? doute(r.c, r.conflit) : "";
  if (r.conflit) return `<button class="puce st-P" type="button" data-claims="${brut(r.c.join(" "))}" data-conflit="${brut(r.conflit)}">Conflit ${esc(r.conflit)}</button>`;
  return puces(r.c);
}

/* ---------- Coque : onglets, pastille qui glisse ---------- */
/* Son bord avant part tout de suite vers le choix, son bord arrière le rejoint. Elle part toujours d'où on la voit : un choix changé en pleine course ne la fait pas sauter */
const BORDS = Array.from({ length: 13 }, (_, i) => { const t = i / 12, a = Math.min(1, t / .7), b = Math.max(0, (t - .3) / .7); return [1 - (1 - a) ** 3, b < .5 ? 4 * b ** 3 : 1 - (2 - 2 * b) ** 3 / 2]; });
function glisser(pilule, cible, anime = true) {
  if (!pilule) return;
  const pos = pilule._pos, course = pilule._course?.playState === "running" ? pilule._course : null;
  if (!cible) { course?.cancel(); pilule.style.opacity = "0"; pilule._pos = null; return; }
  // offset* : la mesure ignore le bouton encore pressé (scale .97)
  const n = { x: cible.offsetLeft, y: cible.offsetTop, w: cible.offsetWidth, h: cible.offsetHeight };
  if (course && anime && pos && ["x", "y", "w", "h"].every(k => pos[k] === n[k])) return; // elle y va déjà
  const m = course && pos && new DOMMatrixReadOnly(getComputedStyle(pilule).transform), o = m ? { x: m.e, y: m.f, w: pos.w * m.a, h: pos.h * m.d } : pos;
  course?.cancel();
  pilule.style.opacity = "1";
  pilule.style.width = n.w + "px"; pilule.style.height = n.h + "px";
  pilule.style.transform = `translate(${n.x}px,${n.y}px)`;
  pilule._pos = n;
  if (!o || !anime || !bouge() || (o.x === n.x && o.y === n.y)) return;
  const hor = Math.abs(n.x - o.x) >= Math.abs(n.y - o.y), [p, l] = hor ? ["x", "w"] : ["y", "h"], avance = n[p] + n[l] / 2 > o[p] + o[l] / 2, vers = (a, b, u) => a + (b - a) * u;
  pilule._course = pilule.animate(BORDS.map(([avant, arriere]) => {
    const a = vers(o[p], n[p], avance ? arriere : avant), b = vers(o[p] + o[l], n[p] + n[l], avance ? avant : arriere), e = (b - a) / n[l];
    return { transform: hor ? `translate(${a}px,${n.y}px) scale(${e},1)` : `translate(${n.x}px,${a}px) scale(1,${e})` };
  }), { duration: duree("long"), easing: "linear" }); // la courbe est dans les treize images
}
function majOnglets(espace) {
  let actif = null;
  for (const a of $$("#onglets a")) { const on = a.dataset.espace === espace; a.toggleAttribute("aria-current", on); if (on) { a.setAttribute("aria-current", "page"); actif = a; } }
  glisser($("#pilule"), actif);
}
const LIVRE = "Guide de l’architecte";
/* La suite (« · fiche 5 sur 9 ») passe à la ligne quand la place manque : on la retire, et le chevron reste contre son mot */
const tenirMarque = () => { const s = $("#marque [data-suite]"); if (s) { s.hidden = false; s.hidden = s.offsetTop > s.previousElementSibling.offsetTop + 4; } };
addEventListener("resize", tenirMarque); document.fonts?.ready.then(tenirMarque);
/* L'en-tête tient en une ligne : le retour, où l'on est, la recherche, le menu. Une page principale n'y répète pas son titre */
function majHaut(marque = LIVRE, retour = null) {
  const [m, suite = ""] = [marque].flat(); $("#marque").innerHTML = `<span>${esc(m)}</span>${suite ? `<span data-suite>${esc(suite)}</span>` : ""}`;
  const r = $("#retour"); r.hidden = !retour; if (retour) { r.href = retour.lien; r.setAttribute("aria-label", "Retour\u00a0: " + retour.vers); } tenirMarque();
}
/* Le pied de la page : son numéro, l'auteur, l'édition. Posé ici une fois pour toutes, aucune page ne peut l'oublier */
const TITRES = { parcours: "Parcours", atlas: "Atlas", materiaux: "Matériaux", controles: "Contrôles", outils: "Outils", reglages: "Réglages", sources: "Sources et preuves", lexique: "Lexique", remarque: "Laisser une remarque" }, SET = "Guide de l’architecte en Tunisie";
const edition = () => dateFr(G.genere + "T12:00:00");
const planche = h => { const x = fichesEnOrdre()[rangDe(h)], e = etapeDe(h), o = outilDe(h);
  return x ? { num: x.num, quoi: "Fiche\u00a0" + x.num, titre: x.fiche.titre, sous: SET } : e ? { num: String(e.n).padStart(2, "0"), quoi: "Étape\u00a0" + e.n, titre: e.titre, sous: SET } : { titre: o ? o.titre : h === "accueil" ? "Présentation" : Object.hasOwn(TITRES, h) ? TITRES[h] : TITRES.parcours, sous: SET }; };
const poserPied = h => { H.dataset.haut = ""; const x = planche(h), f = $("#pied").cloneNode(false); f.innerHTML = window.Feuille.pied({ quoi: x.quoi, titre: esc(x.titre), sous: esc(x.sous), edition: edition(), remarque: !!G.remarque && h !== "remarque" }); $("#pied").replaceWith(f); }; // une page neuve a son pied à elle : l'ancien ne glisse pas

/* ---------- Ce qui s'ouvre par-dessus la page, et le bouton retour ----------
   La pile dit ce qui est ouvert ; l'historique la suit (une entrée par couche). Retour ferme donc la couche du dessus avant de quitter la page,
   et fermer à la main retire l'entrée : aucun pas mort. */
const pile = []; let enRetour = false;
const empiler = fermer => { if (!pile.includes(fermer)) pile.push(fermer); queueMicrotask(accorder); };
const depiler = fermer => { const i = pile.indexOf(fermer); if (i >= 0) { while (pile.length > i + 1) pile.pop()(true); pile.pop(); } queueMicrotask(accorder); };
function accorder() {
  if (enRetour) return; const n = history.state?.couche || 0;
  if (n > pile.length) { enRetour = true; history.go(pile.length - n); }
  else for (let i = n; i < pile.length; i++) history.pushState({ ...history.state, couche: i + 1 }, "");
}
addEventListener("popstate", e => {
  if (routeDe() !== courante.h) { enRetour = false; return; } // la page change : le routeur s'en charge
  if (enRetour) { enRetour = false; return accorder(); }
  const n = e.state?.couche || 0; while (pile.length > n) { const x = pile[pile.length - 1]; x(); if (pile[pile.length - 1] === x) pile.pop(); } accorder();
});

/* ---------- Flottants : carte de preuve, menus, ancrés au point touché ---------- */
let FL = null;
function pointDe(e, el) {
  const z = grossi(); if (e && e.detail !== 0 && Number.isFinite(e.clientX) && (e.clientX || e.clientY)) return { x: e.clientX / z, y: e.clientY / z };
  const r = (el || e.target).getBoundingClientRect(); return { x: (r.left + r.width / 2) / z, y: (r.top + r.height / 2) / z };
}
function focusables(el) { return $$('a[href],button:not([disabled]),input,select,summary,[tabindex="0"]', el).filter(x => x.offsetParent !== null || x === document.activeElement || x.ownerSVGElement); }
/* Tab reste dans la couche ouverte */
const pieger = el => el.addEventListener("keydown", e => { if (e.key !== "Tab") return; const l = focusables(el); if (!l.length) return; const a = l[0], z = l[l.length - 1];
  if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } });
function ouvrirFlottant({ html, depuis, etiquette, titre }) {
  const retour = FL ? FL.retour : document.activeElement, garde = FL?.voile; if (FL) retirerFlottant(true, 0, true); // une carte en remplace une autre : le même voile reste, la page ne s'éclaire pas entre les deux
  const couche = $("#couche"), voile = garde || document.createElement("div"), f = document.createElement("div");
  voile.className = garde ? "voile ouvert" : "voile"; voile.style.cssText = "";
  f.className = garde ? "flottant suite" : "flottant"; f.setAttribute("role", "dialog"); f.setAttribute("aria-modal", "true"); f.setAttribute("aria-label", etiquette); f.tabIndex = -1;
  f.innerHTML = `<div class="prise"><h2>${esc(titre)}</h2><button class="icone fermer" type="button" aria-label="Fermer">${ico("fermer")}</button></div>${html}`;
  garde ? couche.append(f) : couche.append(voile, f);
  const z = grossi(), vw = H.clientWidth / z, vh = innerHeight / z, m = 12, r = { width: f.offsetWidth, height: f.offsetHeight }; // taille finale, sans le scale d'ouverture
  const x = depuis ? depuis.x : vw / 2, y = depuis ? depuis.y : vh / 2;
  let left = Math.min(Math.max(m, x - r.width / 2), vw - r.width - m), top;
  if (!depuis) top = Math.max(m, (vh - r.height) / 2);
  else { const bas = $("#haut").getBoundingClientRect().bottom / z; top = y < bas ? bas + 8 : y + 14; /* ouverte depuis l'en-tête, elle pend dessous : son bouton reste entier */ if (top + r.height > vh - m) top = y - 14 - r.height; if (top < m) top = Math.max(m, vh - m - r.height); }
  f.style.left = left + "px"; f.style.top = top + "px";
  f.style.setProperty("--origine", `${Math.round(x - left)}px ${Math.round(y - top)}px`);
  FL = { f, voile, retour };
  requestAnimationFrame(() => { voile.classList.add("ouvert"); f.classList.add("ouvert"); });
  $(".fermer", f).addEventListener("click", () => fermerFlottant());
  if (!garde) voile.addEventListener("click", () => fermerFlottant());
  f.addEventListener("keydown", e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fermerFlottant(); } });
  pieger(f); tirerPourFermer(f, voile);
  f.focus({ preventScroll: true }); empiler(fermerFlottant);
  return f;
}
/* Tirer la carte vers le bas la ferme : elle suit le doigt, garde sa vitesse au lâcher, revient si le geste est court */
function tirerPourFermer(f, voile) {
  const prise = $(".prise", f), vit = window.Mouvement.suivi(); let y0 = null, dy = 0, r = null, z = 1;
  const poser = v => { dy = v; f.style.transform = v ? `translateY(${v.toFixed(1)}px)` : ""; voile.style.opacity = v > 0 ? Math.max(.2, 1 - v / 420) : ""; };
  prise.addEventListener("pointerdown", e => { if (e.button || e.target.closest("button")) return; r?.arreter(); z = grossi(); y0 = e.clientY / z - dy; vit.noter(0, e.clientY / z); try { prise.setPointerCapture(e.pointerId); } catch (x) { /* rien */ } });
  prise.addEventListener("pointermove", e => { if (y0 === null) return; vit.noter(0, e.clientY / z); const d = e.clientY / z - y0; f.style.transition = voile.style.transition = "none"; poser(d < 0 ? d * .2 : d); });
  for (const ev of ["pointerup", "pointercancel"]) prise.addEventListener(ev, () => {
    if (y0 === null) return; y0 = null; const v = vit.vitesse()[1]; if (!dy) return;
    if (dy > 90 || (dy > 12 && v > 600)) return fermerFlottant(false, Math.max(v, 500));
    if (!bouge()) return poser(0); r = window.Mouvement.ressort({ de: dy, vers: 0, vitesse: v, precision: .3, surPas: poser, fin: () => { f.style.transition = voile.style.transition = ""; } });
  });
}
function retirerFlottant(instant, vitesse, gardeVoile) {
  if (!FL) return; const { f, voile, retour, fin: suite } = FL; FL = null; suite?.(); $("#contexte").setAttribute("aria-expanded", "false"); f.style.pointerEvents = "none"; if (!gardeVoile) voile.style.pointerEvents = "none";
  const fin = () => { f.remove(); if (!gardeVoile) voile.remove(); };
  if (instant || !bouge()) fin();
  else if (vitesse) { const a = parseFloat(f.style.transform.slice(11)) || 0, d = innerHeight / grossi() - f.offsetTop - a, ms = Math.min(duree("long"), Math.max(duree("appui"), 1000 * d / vitesse)); f.animate([{ transform: `translateY(${a}px)` }, { transform: `translateY(${a + d}px)` }], { duration: ms, easing: "ease-out", fill: "forwards" }); voile.animate([{ opacity: getComputedStyle(voile).opacity }, { opacity: 0 }], { duration: ms, fill: "forwards" }); setTimeout(fin, ms); }
  else { f.classList.add("part"); f.classList.remove("ouvert"); voile.classList.remove("ouvert"); setTimeout(fin, duree("court")); }
  if (!instant && retour && document.contains(retour)) retour.focus({ preventScroll: true });
}
function fermerFlottant(instant, vitesse) { if (!FL) return; retirerFlottant(instant === true, vitesse); depiler(fermerFlottant); }

function blocConflit(cf) {
  return `<div class="conflit"><strong>${cf.etat === "résolu" ? "Question réglée\u00a0: " : "Conflit\u00a0: "}${esc(cf.sujet)}</strong>${esc(cf.regle)}<span class="petit">Valeurs en présence\u00a0: ${esc(cf.valeurs)}</span></div>`;
}
/* Une valeur, ce qu'elle vaut, les mots du texte, d'où elle vient. Les références de l'atelier restent, repliées. */
const PORTEE = { T: "Texte officiel tunisien lu.", C: "Exemple d’un projet : votre CCTP fait foi.", R: "Norme ou guide étranger : un repère, pas une règle tunisienne.", M: "Fiche du fabricant : vaut pour ce produit.", P: "Usage de chantier relevé, sans texte qui l’impose.", U: "Non vérifié : ne l’appliquez pas sans confirmation." };
const CODE = /\b(?:F(?:[1-9]|1[0-3])|V3|DJ)(?:-\d{3})?\b|\bv[23]\b|\[N?V\]/; // référence de travail : elle reste dans le volet « Au registre »
function carteClaim(c, montres) {
  const lien = /^https:\/\//.test(c.lien) ? `<a class="vers-fiche" href="${brut(c.lien)}" rel="noopener">Lire le texte${ico("agrandir")}</a>` : "";
  const lu = c.lu && !/\blu|relu|lue\b/i.test(c.origine) ? ` · lu le ${esc(c.lu)}` : "";
  const cit = c.citation ? `<blockquote class="citation"><span class="ouvre">«\u202f</span>${esc(c.citation)}\u202f»</blockquote>` : "";
  const cf = c.conflit && !montres.has(c.conflit) ? CONFLITS.find(x => x.id === c.conflit) : null; if (cf) montres.add(cf.id);
  const origine = c.origine || c.fichier, interne = CODE.test(origine);
  return `<article class="preuve">
    <p class="portee-preuve st-${c.statut}"><span class="puce st-${c.statut}">${NIVEAU[c.statut]}</span></p>
    ${c.valeur ? `<p class="valeur">${esc(c.valeur).replace(/\u202f/g, "\u00a0")}</p>` : ""}<p>${esc(c.texte)}</p><p class="petit">${esc(PORTEE[c.statut])}</p>${cit}
    <p class="petit">${esc(interne ? c.fichier : origine)}${lu}</p>${c.reserve ? `<p class="petit">${esc(c.reserve)}</p>` : ""}${lien}${cf ? blocConflit(cf) : ""}
    <details class="registre"><summary>Au registre${ico("bas")}</summary><p class="petit"><span class="mono">${esc(c.id)}</span>${interne ? ` · ${esc(origine)}` : ""}${c.brut ? ` · ${esc(c.brut)}` : ""}</p></details></article>`;
}
/* Un mot de darija : la forme, le sens lu dans la source, et d'où il vient */
const motAr = m => m.ar ? `<span class="ar" lang="aeb" dir="rtl">${esc(m.ar)}</span>` : "", motLa = m => m.la ? `<span class="la" lang="aeb-Latn">${esc(m.la)}</span>` : "";
const enAr = t => esc(t).replace(/[\u0600-\u06ff\u0750-\u077f]+(?: [\u0600-\u06ff\u0750-\u077f]+)*/g, x => `<bdi class="ar" lang="aeb">${x}</bdi>`);
const formes = m => `${motLa(m)} ${m.un ? `<span class="seul" aria-hidden="true">?</span><span class="vh">, à confirmer</span> ` : ""}${motAr(m)}`;
function carteMot(c) {
  const m = G.darija.find(x => x.id === c.id) || {};
  return `<article class="preuve"><div class="mot-grand">${motAr(m)}${motLa(m)}</div>${c.citation ? `<p>Sens dans la source\u00a0: ${esc(c.citation)}.</p>` : ""}
    <p class="petit">${c.statut === "U" ? "Lu dans une seule source\u00a0: demandez confirmation sur le chantier." : "Lu dans deux sources au moins."}</p>
    <p class="petit">${enAr(c.reserve)}</p><p class="petit">${esc(c.origine)}</p></article>${courante.h === "lexique" ? "" : `<ul class="menu"><li><a href="#lexique"><span>Ouvrir le lexique</span>${ico("suiv", "fin")}</a></li></ul>`}`;
}
let LEXIQUE = null;
const chargerLexique = () => LEXIQUE ||= fetch("data/lexique.json").then(r => { if (!r.ok) throw new Error("lexique"); return r.json(); }).then(d => Object.assign(G.claims, d)).catch(() => { LEXIQUE = null; });
async function ouvrirMot(id, depuis, titre) {
  if (!G.claims[id]?.origine) await chargerLexique();
  const c = G.claims[id], m = G.darija.find(x => x.id === id);
  ouvrirFlottant({ titre: titre || m?.fr || "Darija", html: `${c ? carteMot(c) : `<p>La source de ce mot n’a pas pu se charger. Vérifiez la connexion.</p>`}`, depuis, etiquette: "Mot de darija" });
}
async function ouvrirPreuves(ids, depuis, conflit, titre) {
  if (ids[0]?.startsWith("DJ-")) return ouvrirMot(ids[0], depuis, titre);
  if (manquent(ids, conflit)) { // les preuves sont encore en route : la carte s'ouvre quand même, tout de suite
    const attente = ouvrirFlottant({ titre: titre || "Source", html: '<div class="squelette" aria-busy="true"><div class="os ligne"></div><div class="os ligne" style="width:80%"></div></div>', depuis, etiquette: "Sources de la valeur" });
    const ok = await chargerPour(ids, conflit).then(() => true, () => false); if (FL?.f !== attente) return;
    if (!ok) return ouvrirFlottant({ titre: titre || "Source", html: "<p>Cette source n’a pas pu se charger. Vérifiez la connexion.</p>", depuis, etiquette: "Sources de la valeur" });
  }
  const cl = ids.map(id => G.claims[id]).filter(Boolean).sort((a, b) => ORDRE_ST.indexOf(a.statut) - ORDRE_ST.indexOf(b.statut));
  const cf = conflit ? CONFLITS.find(c => c.id === conflit) : null;
  const montres = new Set(cf ? [cf.id] : []);
  const html = `${cf ? blocConflit(cf) + `<p class="petit">Exemples, avec leur origine\u00a0:</p>` : ""}${cl.map(c => carteClaim(c, montres)).join("")}`;
  ouvrirFlottant({ titre: titre || (cf ? "Valeur en conflit" : cl.length > 1 ? "Sources" : "Source"), html, depuis, etiquette: "Sources de la valeur" });
}

/* ---------- Recherche qui s'ouvre depuis la loupe ---------- */
let INDEX = null;
let ATTENTE = [];
// L'index se construit par petites tranches, quand la page ne fait rien d'autre ; ouvrir la recherche finit le reste
function indexer() {
  if (!G.recherche) return;
  INDEX = Recherche.nouvelIndex(); ATTENTE = entreesDeRecherche().reverse(); indexerLaSuite();
}
function indexerLaSuite() {
  const repos = window.requestIdleCallback || (f => setTimeout(() => f({ timeRemaining: () => 0 }), 60)), mien = INDEX;
  const tranche = d => { if (INDEX !== mien) return; let n = 0; while (ATTENTE.length && (n < 40 || d.timeRemaining() > 6)) { Recherche.ajouter(INDEX, ATTENTE.pop()); n++; } if (ATTENTE.length) repos(tranche); };
  repos(tranche);
}
const indexPret = () => { while (ATTENTE.length) Recherche.ajouter(INDEX, ATTENTE.pop()); return INDEX; };
function entreesDeRecherche() {
  const l = [];
  for (const r of G.recherche) l.push({ type: r.type, titre: r.titre, sous: r.sous, ...(r.arret ? { arret: r.arret, code: r.code } : {}), ...(r.claim ? { claim: r.claim } : { lien: "#" + r.lien }), cles: r.mots, corps: r.texte, pieces: r.pieces });
  for (const e of G.etapes) l.push({ type: "Étape " + e.n, titre: e.titre, sous: e.phase, lien: "#" + e.id.toLowerCase(), corps: `${e.synthese} ${e.prevues.join(" ")}` });
  return l;
}
function valeursDeRecherche() {
  const l = [];
  for (const c of G.conflits) l.push({ type: "Conflit", titre: `${c.id} : ${c.sujet}`, sous: c.regle, lien: "#sources", corps: `${c.valeurs} ${c.regle}` });
  for (const [id, c] of Object.entries(G.claims)) if (!id.startsWith("DJ-")) l.push({ type: "Valeur, " + NIVEAU[c.statut].toLowerCase(), titre: c.texte, sous: avecSources() ? (c.valeur ? `${c.valeur} · ${id}` : id) : c.valeur || "", claim: id, corps: `${id} ${c.valeur || ""}` });
  return l;
}
function surligner(txt, mots) {
  const p = plier(txt); if (p.length !== txt.length) mots = [];
  let d = -1, f = 0; // le premier mot du texte qui commence par un mot cherché
  for (const m of p.matchAll(/[\p{L}\p{N}]+/gu)) { const w = mots.find(w => m[0].startsWith(w)); if (w) { d = m.index; f = d + (m[0].length - w.length < 2 ? m[0].length : w.length); break; } }
  let i = 0, j = txt.length; // un texte long du registre se réduit à un extrait autour du mot trouvé
  if (j > 130) { if (d > 60) { i = txt.indexOf(" ", d - 45) + 1; if (i > d || !i) i = d; } if (j - i > 120) { j = txt.lastIndexOf(" ", i + 115); if (j < f) j = f; } }
  const debut = i ? "… " : "", fin = j < txt.length ? " …" : "";
  return debut + (d < 0 ? esc(txt.slice(i, j)) : esc(txt.slice(i, d)) + "<mark>" + esc(txt.slice(d, f)) + "</mark>" + esc(txt.slice(f, j))) + fin;
}
/* L'index : la meilleure réponse avec son dessin, puis des groupes dans un ordre qui ne change jamais, chacun avec son compte exact.
   Champ vide ou recherche sans réponse : il reste toujours un chemin (dernières fiches, urgences, les ouvrages de la maison). */
let GROUPE = "", REPONSE = null, OEIL = null, OUVRAGE_VOULU = null, ARRET_VOULU = null, PIECE_VOULUE = null, montrerPieces = null, choisirOuvrage = null, surCompte = null;
const grandEcran = matchMedia("(min-width:1024px)"), nbPoints = n => `${n}\u00a0point${n > 1 ? "s" : ""} d’arrêt`;
function ligneReponse(x, mots, seule) {
  const id = (x.lien || "").slice(1), m = ficheMeta(id), t = surligner(x.titre, mots), fiche = (x.type === "Fiche" || x.type === "Matériau") && m;
  const pc = fiche && Recherche.piece(x, mots), sous = fiche ? `${esc(ouFiche(m))} · ${pc ? surDessin(pc, mots) : nbPoints(m.fiche.nbArrets)}` : x.type === "Règle" || x.type === "Choix" ? (seule ? esc(x.sous) : "") : enAr(x.sous || "");
  return `<li><a class="reponse${x.code ? " code" : ""}" ${x.claim ? `href="#" data-claims="${brut(x.claim)}"` : `href="${brut(x.lien)}"`}${m ? ` data-apercu="${brut(id)}"` : ""}${x.arret ? ` data-arret="${brut(x.arret)}"` : ""}${pc ? ` data-piece="${brut(pc.id)}"` : ""}>${x.code ? `<span class="n">${esc(x.code)}</span>` : ""}<span>${t}</span>${sous ? `<span class="sous-reponse">${sous}</span>` : ""}</a></li>`;
}
/* Une page trouvée par une pièce de son dessin le dit, et s'ouvre dessus */
const surDessin = (pc, mots) => `sur le dessin\u00a0: ${surligner(pc.nom, mots)}`;
const carteTrouvee = (x, mots, plus) => { const id = x.lien.slice(1), pc = Recherche.piece(x, mots); return carteFiche(ficheMeta(id).fiche, { avecEtape: true, attr: ` data-apercu="${brut(id)}"${pc ? ` data-piece="${brut(pc.id)}"` : ""}`, titre: surligner(x.titre, mots), dessin: pc && surDessin(pc, mots), ...plus }); };
/* Les règles se lisent sous le nom de leur fiche */
function listeReponses(g, l, mots) {
  if (g.id !== "regles") return `<ol>${l.map(x => ligneReponse(x, mots)).join("")}</ol>`;
  const parFiche = new Map(); for (const x of l) parFiche.set(x.lien, [...(parFiche.get(x.lien) || []), x]);
  return [...parFiche].map(([lien, r]) => `<p class="sous-fiche">${esc(r[0].sous)}</p><ol>${r.map(x => ligneReponse(x, mots)).join("")}</ol>`).join("");
}
const groupe = (id, nom, n, corps) => `<section class="groupe" aria-labelledby="groupe-${id}"><h2 id="groupe-${id}">${nom}${n ? ` <span class="petit">${n}</span>` : ""}</h2>${corps}</section>`;
const parOuvrage = () => groupe("ouvrages", "Par ouvrage", 0, `<div class="tri"><div class="tri-cases">${G.familles.map(x => `<a href="#atlas" data-vers-ouvrage="${x.id}">${esc(x.court)}</a>`).join("")}</div></div>`);
function peindreReponses() {
  const { groupes, mots, liste } = REPONSE, zone = $("#reponses"), g = groupes.find(x => x.id === GROUPE), n1 = liste[0], id1 = (n1.lien || "").slice(1);
  if (g) zone.innerHTML = `<button class="voir-tout" type="button" data-voir="">${ico("prec", "debut")}Toutes les réponses</button>` + groupe(g.id, g.nom, g.liste.length, g.id === "fiches" || g.id === "materiaux" ? `<ol class="cartes">${g.liste.map(x => `<li>${carteTrouvee(x, mots)}</li>`).join("")}</ol>` : listeReponses(g, g.liste, mots));
  else zone.innerHTML = `<ol class="meilleure" aria-label="Meilleure réponse">${n1.type === "Fiche" || n1.type === "Matériau" ? `<li>${carteTrouvee(n1, mots, { niveau: "h2" })}</li>` : ligneReponse(n1, mots, true)}</ol>
    ${groupes.map(x => [x, x.liste.filter(y => y !== n1)]).filter(([, l]) => l.length).map(([x, l]) => groupe(x.id, l.length < x.liste.length ? "Autres " + x.nom.toLowerCase() : x.nom, l.length, listeReponses(x, l.slice(0, 3), mots) + (l.length > 3 ? `<button class="voir-tout" type="button" data-voir="${x.id}">Voir les ${x.liste.length}${ico("suiv")}</button>` : ""))).join("")}`;
  vignettesIndex(); { const a = $("[data-apercu]", zone)?.dataset; apercevoir(a?.apercu, a?.piece); }
}
function vignettesIndex() {
  OEIL?.disconnect(); const l = $$("#resultats [data-vignette]"); if (!l.length) return;
  chargerVignettes().then(() => { OEIL = new IntersectionObserver(v => { for (const x of v) if (x.isIntersecting) { OEIL.unobserve(x.target); dessinerVignette(x.target); } }, { rootMargin: "200px 0px" }); l.forEach(x => OEIL.observe(x)); }, () => {});
}
/* Grand écran : le dessin de la réponse choisie, à droite de la liste. Le trait d'abord, puis ses mots et ses cotes dès que l'étape est lue. Les repères numérotés n'y sont pas : leur légende est sur la fiche */
function apercevoir(id, piece = "") {
  const z = $("#apercu"), cle = id + " " + piece; if (!z || !id || !grandEcran.matches || z.dataset.id === cle) return; z.dataset.id = cle;
  const x = fichesEnOrdre()[rangDe(id)], ici = () => z.dataset.id === cle;
  chargerVignettes().then(() => { if (!ici()) return null; const sp = { titre: x.fiche.titre, ...G.vignettes[id] };
    z.innerHTML = `<div class="apercu-dessin feuille"></div><div class="apercu-nom"><strong>${esc(x.fiche.titre)}</strong><span class="petit">${esc(ouFiche(x))} · ${nbPoints(x.fiche.nbArrets)}</span></div>`; G.vignettes[id].r ? $(".apercu-dessin", z).innerHTML = R.vignette(G.vignettes[id]) : dessinerDans($(".apercu-dessin", z), sp, { mini: true, titre: false }); return chargerFiche(x); }).then(d => { if (!d || !ici()) return;
    const zone = $(".apercu-dessin", z), D = PLANCHES[id]; if (D) { const v = vuesDe(D), la = piece && v.find(v => D.vues[v].n.some(n => n[0] === piece)); dessinerVue(zone, D, la || v[0], { titre: false }); allumer($("svg", zone), la && [piece]); } else dessinerDans(zone, { ...d.dessins[d.fiches.find(f => f.id === id).dessin], callouts: [] }, { titre: false }); for (const e of $$("[tabindex]", zone)) { e.removeAttribute("tabindex"); e.removeAttribute("role"); } }).catch(() => {}); // une image : rien à y toucher
}
function chercher(q) {
  const res = $("#resultats"), page = html => { res.innerHTML = `<div class="index-grille"><div class="index">${html}</div><aside class="apercu" id="apercu" aria-hidden="true"></aside></div>`; res.scrollTop = 0; }, dire = m => { clearTimeout(chercher.dit); chercher.dit = setTimeout(() => annoncer(m), 500); };
  REPONSE = null;
  if (!q.trim() || Recherche.question(q)) { // champ vide, ou « quelle » en attente de son mot : ce qu'on vient d'ouvrir, ce qui presse, la maison
    const l = vues(); page(`<p class="index-note">Fiches, règles, points d’arrêt, valeurs, mots.</p>${l.length ? groupe("vues", "Dernières fiches ouvertes", 0, `<ol>${l.map(id => ligneReponse({ type: "Fiche", titre: ficheMeta(id).fiche.titre, lien: "#" + id }, [])).join("")}</ol>`) : ""}
      ${groupe("urgences", "Urgences", 0, `<a class="reponse urgences" href="#e05-alerte" data-apercu="e05-alerte">${G.urgences.map(u => `<span><strong>${u.n}</strong> ${esc(u.nom)}</span>`).join("")}</a>`)}${parOuvrage()}`);
    apercevoir(l[0] || "e05-alerte"); avecValeurs(); return; }
  if (!G.recherche) { page('<p class="index-note">Un instant, la recherche se prépare.</p>'); chargerRecherche().then(() => $("#haut").classList.contains("cherche") && chercher($("#champ-recherche").value), () => page('<p class="index-note">La recherche n’a pas pu se charger. Vérifiez la connexion.</p>')); return; }
  avecValeurs(); const { liste, mots, corrige, partiel } = Recherche.chercher(indexPret(), q, Infinity);
  if (!liste.length) { const p = Recherche.proches(INDEX, q);
    page(`<p class="index-note">Aucun résultat pour «\u202f${esc(q.trim())}\u202f».</p>${p.length ? groupe("proches", "Mots proches", 0, `<div class="tri"><div class="tri-cases">${p.map(w => `<button type="button" data-proche="${brut(w)}">${esc(w)}</button>`).join("")}</div></div>`) : ""}${parOuvrage()}`); dire("Aucun résultat."); return; }
  const groupes = Recherche.grouper(liste), note = corrige ? `Résultats pour «\u202f${esc(mots.map(w => Recherche.ecrit(INDEX, w)).join(" "))}\u202f».` : partiel ? "Aucune page ne réunit tous ces mots. Les plus proches\u00a0:" : "";
  if (!groupes.some(g => g.id === GROUPE)) GROUPE = "";
  REPONSE = { groupes, mots, liste };
  page(`${note ? `<p class="index-note">${note}</p>` : ""}<div id="reponses"></div>`); peindreReponses(); dire(`${liste.length} réponse${liste.length > 1 ? "s" : ""}.`);
}
/* Les valeurs arrivent une fois la recherche ouverte : si une réponse est déjà affichée, elle se complète, le choix en cours reste */
const avecValeurs = () => { if (G.conflits || avecValeurs.parti) return; avecValeurs.parti = true; chargerValeurs().then(() => { const c = $("#champ-recherche"); if (REPONSE && $("#haut").classList.contains("cherche") && !$("#resultats").contains(document.activeElement)) chercher(c.value); }, () => { avecValeurs.parti = false; }); };
/* Clavier : les flèches passent d'une réponse à l'autre, une lettre tapée retourne au champ */
function clavierIndex(e) {
  const champ = $("#champ-recherche"), l = $$("#resultats :is(.carte,.reponse,.voir-tout)"), i = l.indexOf(document.activeElement);
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { if (!l.length || (i < 0 && e.target !== champ)) return; const j = e.key === "ArrowDown" ? i + 1 : i - 1; if (j >= l.length || j < -1) return; e.preventDefault(); if (j < 0) champ.focus(); else { l[j].focus({ preventScroll: true }); l[j].scrollIntoView({ block: "nearest" }); } }
  else if (e.target !== champ && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === "Backspace" || (e.key.length === 1 && e.key !== " "))) champ.focus();
}
const eclairer = el => { clearTimeout(el._eclaire); el.classList.add("on"); el._eclaire = setTimeout(() => el.classList.remove("on"), 2000); }; // ce que l'on vient de chercher reste teinté le temps de le lire
function montrerArret(id) { const el = $("#arret-" + CSS.escape(id)); if (!el) return; el.scrollIntoView({ block: "center" }); eclairer(el); }
// La moitié invisible de la barre du haut sort aussi du clavier et du lecteur d'écran
const partagerHaut = cherche => { for (const x of $("#haut").children) x.inert = (x.id === "recherche") !== cherche; $("#vue").inert = $("#pied").inert = cherche; };
function ouvrirRecherche(clavier = false) {
  const haut = $("#haut"), loupe = $("#ouvrir-recherche"), hr = haut.getBoundingClientRect(), lr = loupe.getBoundingClientRect();
  $("#recherche").style.setProperty("--origine", `${Math.round((lr.left + lr.width / 2 - hr.left) / grossi())}px 50%`);
  GROUPE = ""; haut.classList.toggle("clavier", clavier === true); haut.classList.add("cherche"); loupe.setAttribute("aria-expanded", "true"); partagerHaut(true); figer(true);
  const champ = $("#champ-recherche"); champ.focus(); champ.select(); chercher(champ.value); empiler(fermerRecherche);
}
function fermerRecherche(rendreFocus = true) {
  const haut = $("#haut"); if (!haut.classList.contains("cherche")) return; depiler(fermerRecherche);
  OEIL?.disconnect(); haut.classList.remove("cherche"); $("#ouvrir-recherche").setAttribute("aria-expanded", "false"); partagerHaut(false); if (barreGardee() && bouge()) setTimeout(defiler, duree("court")); else defiler(); // l'index s'efface à sa largeur
  if (rendreFocus) $("#ouvrir-recherche").focus();
}

/* ---------- Menus ---------- */
function menuEtapes(e) {
  const bouton = e.currentTarget, h = routeDe(), meta = ficheMeta(h), courant = meta ? meta.etape.id : etapeDe(h)?.id, materiaux = bouton.id === "contexte" && (h === "materiaux" || !!meta?.etape.lot); // le titre ouvre la liste de l'espace où l'on est
  let rang = 0;
  const html = materiaux ? G.lots.map(l => `<p class="petit phase-menu">${esc(l.titre)}</p><ul class="menu etapes-liste">${l.fiches.map(f => `<li><a href="#${brut(f.id)}"${f.id === h ? ' aria-current="page"' : ""}><span class="n">${++rang}</span><span>${esc(f.titre)}</span>${ico("suiv", "fin")}</a></li>`).join("")}</ul>`).join("") : PHASES().map(p => `<p class="petit phase-menu">${esc(p)}</p><ul class="menu etapes-liste">${G.etapes.filter(x => x.phase === p).map(x =>
    `<li><a href="#${x.id.toLowerCase()}"${x.id === courant ? ' aria-current="page"' : ""}><span class="n">${x.n}</span><span>${esc(x.titre)}</span>${ico("suiv", "fin")}</a></li>`).join("")}</ul>`).join("");
  const nom = materiaux ? "Matériaux" : "Étapes du chantier", f = ouvrirFlottant({ titre: nom, html, depuis: pointDe(e, bouton), etiquette: nom }), ici = $('[aria-current="page"]', f);
  if (ici) f.scrollTop = Math.max(0, ici.offsetTop - f.clientHeight / 2); // la liste s'ouvre sur la page où l'on est
  bouton.setAttribute("aria-expanded", "true");
}
async function menuGeneral(e) {
  // La liste des sources d'une fiche vit dans le fichier de son étape, pas dans l'index : on l'attend (déjà en mémoire quand la fiche est affichée).
  const depuis = pointDe(e, $("#ouvrir-menu")), route = location.hash.slice(1).toLowerCase(), meta = ficheMeta(route);
  const fiche = meta && await chargerEtape(meta.etape.id).then(d => d.fiches.find(x => x.id === route)).catch(() => null);
  if (route !== location.hash.slice(1).toLowerCase()) return;
  const lien = (vers, texte) => `<li><a href="#${vers}"><span>${texte}</span>${ico("suiv", "fin")}</a></li>`;
  const html = `<ul class="menu">${lien("e05-alerte", "Numéros d’urgence")}${lien("lexique", "Lexique")}
    ${lien("reglages", "Réglages")}${lien("sources", "Sources et preuves")}${lien("accueil", "Présentation du guide")}</ul>
    <ul class="menu">${fiche ? `<li><button type="button" data-claims="${brut(fiche.claims.join(" "))}" data-titre="Sources de la fiche"><span>Sources de cette fiche</span>${ico("suiv", "fin")}</button></li>` : ""}${G.remarque ? lien("remarque", "Laisser une remarque") : ""}</ul>`; // ce qui touche le guide, puis ce qui touche la page ouverte
  ouvrirFlottant({ titre: "Menu", html, depuis, etiquette: "Menu" });
}

/* ---------- Dessins : échelle k et redessin au changement de largeur ---------- */
const enMarge = (sp, W, opts) => !!opts.marges && !sp.surPlace && W >= 560 && (sp.callouts || []).length > 0, echelle = W => W >= 860 ? 1.25 : W >= 700 ? 1.12 : 1;
/* Coupe de maison plus étroite que sa zone : le terrain, le trait de sol et l'arrivée d'eau continuent jusqu'aux bords */
function elargir(sp, m) {
  const [x, y, w, h] = sp.view, bord = p => [p[0] <= x ? x - m : p[0] >= x + w ? x + w + m : p[0], p[1]];
  return { ...sp, view: [x - m, y, w + 2 * m, h], layers: sp.layers.map(l => l.mat !== "terre" || l.e ? l : l.poly ? { ...l, poly: l.poly.map(bord) } : { ...l, rect: [bord([l.rect[0]])[0], l.rect[1], bord([l.rect[0] + l.rect[2]])[0] - bord([l.rect[0]])[0], l.rect[3]] }), lines: (sp.lines || []).map(l => ({ ...l, pts: l.pts.map(bord) })) };
}
// Un trait qui vient de se fermer redevient d'un seul tenant : en tirets, il garderait une fente là où ses deux bouts se rejoignent
addEventListener("animationend", e => { if (e.animationName === "fermer") e.target.style.strokeDasharray = "none"; });
/* Imprimer : une feuille A4 laisse 182 mm, soit 688 px. Chaque dessin y est retracé à cette largeur, sinon ses mots garderaient l'échelle de l'écran ; il reprend la sienne après. Les vignettes qu'on n'a pas encore fait défiler sont dessinées aussi */
const PEINTRES = new Set(); let PAPIER = 0, remettreMotifs = null;
for (const [ev, l] of [["beforeprint", 688], ["afterprint", 0]]) addEventListener(ev, () => { remettreMotifs?.(); remettreMotifs = null; PAPIER = l; PEINTRES.forEach(f => f()); if (!l) return; $$("main [data-vignette]").forEach(dessinerVignette); remettreMotifs = R.enTraits(document.body); });
const largeurZone = zone => !PAPIER ? zone.clientWidth : zone.closest(".fj") ? PAPIER / 2 : PAPIER;
/* Largeur du dessin : celle de sa zone, réduite s'il le faut pour tenir dans la hauteur permise (max-height de .zone-dessin) */
function largeurUtile(zone, sp, opts) {
  const W = largeurZone(zone) || 340, h = PAPIER ? 0 : parseFloat(getComputedStyle(zone).maxHeight); if (!(h > 0)) return W;
  const [, , vw, vh] = sp.view, nu = h * vw / vh, x = Math.min(W, nu + 220 * echelle(W)); return Math.floor(enMarge(sp, x, opts) ? x : Math.min(W, nu));
}
function kPour(sp, W, large) {
  const vw = sp.view[2], s = echelle(W);
  return large ? vw * s / Math.max(200, W - 220 * s) : vw * s / Math.max(120, W);
}
function dessinerDans(zone, sp, opts = {}) {
  const W = largeurUtile(zone, sp, opts), large = enMarge(sp, W, opts), k = kPour(sp, W, large), reste = largeurZone(zone) - W, plein = reste > 0 && (sp.type === "coupe" || opts.prolonger);
  zone.innerHTML = R.dessin(plein ? elargir(sp, reste / 2 * sp.view[2] / W) : sp, { claims: G.claims, ...opts, k, large }); if (reste > 0 && !plein) zone.firstElementChild.style.cssText += `;width:${W}px${large ? ";margin-left:0" : ""}`;
  zone.closest(".planche")?.classList.toggle("large", large);
  zone._mesure = () => Math.round(largeurUtile(zone, sp, opts) / 8); zone._seau = zone._mesure();
  return large;
}
/* La largeur d'un mot avec les lettres du PDF, pour un corps de 1 */
const lettresPdf = t => { toile.font = '400 100px "IBM Plex Sans"'; return toile.measureText(t).width / 100; };
/* Une vue du modèle, à la largeur de sa zone et dans la hauteur permise. Sur un grand dessin, les mots grandissent un peu */
const vuesDe = D => Object.keys(D.vues).filter(v => v !== "faux" && v !== "juste"), hauteurPermise = zone => { const h = PAPIER ? 0 : parseFloat(getComputedStyle(zone).maxHeight); return h > 0 ? h : 0; };
const POSES = new Map();
function dessinerVue(zone, D, vue, opts = {}) {
  zone.classList.add("du-modele"); const W = largeurZone(zone) || 340, s = echelle(W);
  // chercher la place des noms est le seul long calcul : fait une fois par vue et par taille, puis gardé
  const o = { claims: G.claims, largeur: W / s, hmax: hauteurPermise(zone) / s, noms: opts.noms }, cle = [D.id, vue, opts.noms, Math.round(o.largeur * 4), Math.round(o.hmax * 4), Object.keys(G.claims).length].join(), pose = POSES.get(cle) || R.placer(D, vue, o.largeur, o);
  if (POSES.size > 60) POSES.clear(); POSES.set(cle, pose);
  zone._mesure = () => Math.round(largeurZone(zone) / 8) + " " + Math.round(hauteurPermise(zone) / 16); zone._seau = zone._mesure(); // mesurer avant d'écrire : lue après, la page calculerait un dessin sans son étape ni ses pièces choisies, puis fondrait 300 traits vers le bon état
  zone.innerHTML = R.planche(D, vue, { ...o, pose, ...opts });
}
/* La pièce sous le doigt : son nom, ou son dessin. L'acier, une cale, une membrane sont fins : ils répondent aussi quand on touche juste à côté */
const FINES = ".m-acier,.m-cale,.m-etanch,.m-etanch-2,.m-metal,.m-souple";
function pieceSous(svg, D, e) {
  const nom = e.target.closest(".nom"); if (nom) return nom.dataset.piece; if (!e.detail && !e.pointerType) return null; const vise = e.target.closest(".r[data-o]")?.dataset.o; let bon = D.pieces[vise] ? vise : null; // les coordonnées d'un clic sont arrondies : au bord d'une pièce, c'est elle qui a reçu le doigt
  for (const r of [0, 6, 11]) for (let i = 0; i < (r ? 8 : 1); i++) { const x = document.elementFromPoint(e.clientX + r * Math.cos(i * Math.PI / 4), e.clientY + r * Math.sin(i * Math.PI / 4))?.closest(".r[data-o]"); if (!x || !svg.contains(x) || !D.pieces[x.dataset.o]) continue; if (x.matches(FINES)) return x.dataset.o; if (!r) bon = x.dataset.o; }
  return bon;
}
/* Allumer des pièces : le reste du dessin s'efface à demi. Sans pièce, tout revient */
function allumer(svg, ids) { if (!svg) return; svg.classList.toggle("choisi", !!ids?.length); for (const x of $$(".r[data-o],.nom", svg)) x.classList.toggle("on", !!ids?.includes(x.dataset.o || x.dataset.piece)); }
const taillePiece = p => p.v ? `${esc(p.v)}${statut(p.c[0]) === "U" && !/\?$/.test(p.v) ? "\u202f?" : ""}` : "";
function cartePiece(p, arret) {
  const lien = (attr, t) => `<li><button type="button" ${attr}><span>${t}</span>${ico("suiv", "fin")}</button></li>`, liens = [p.c.length ? lien(`data-claims="${brut(p.c.join(" "))}" data-titre="${brut(p.n)}"`, p.v ? "D’où vient cette taille" : "Voir la source") : "", arret ? lien("data-vers-arret", "Aller au point d’arrêt") : ""].join("");
  return `${p.v ? `<div class="preuve"><p class="valeur">${taillePiece(p)}</p><p class="petit">${EXEMPLE[statut(p.c[0])]}</p></div>` : p.c.length ? "" : `<p class="petit">Sa taille est celle de vos plans.</p>`}${arret ? `<p>${esc(arret.ordre)}</p>` : ""}${liens ? `<ul class="menu">${liens}</ul>` : ""}`;
}
/* Ouvrir la carte de la pièce touchée. Rend null si le doigt n'est sur aucune pièce */
function toucherPiece(zone, D, e, arrets, allume) {
  const id = pieceSous($("svg", zone), D, e), p = id && D.pieces[id]; if (!p) return null; const a = arrets.find(x => x.id === p.check);
  const c = ouvrirFlottant({ titre: p.n, html: cartePiece(p, a), depuis: pointDe(e, e.target), etiquette: "Pièce du dessin" }); allume([id]); FL.fin = () => allume(null); return { c, a };
}
function observerLargeur(zone, redessin) {
  const voir = () => { if (zone.clientWidth && zone._mesure && zone._mesure() !== zone._seau) redessin(); }, ro = new ResizeObserver(voir);
  ro.observe(zone); addEventListener("resize", voir); PEINTRES.add(redessin); auNettoyage(() => { ro.disconnect(); removeEventListener("resize", voir); PEINTRES.delete(redessin); });
}

/* ---------- Visas : stockage privé, repli sur l'appareil ---------- */
const TEXTE_STOCKAGE = {
  attente: "Connexion à votre espace privé…",
  db: "Coches enregistrées dans votre espace privé, sur tous vos appareils.",
  local: "Coches enregistrées sur cet appareil seulement."
};
const Stock = {
  db: null, base: null, files: new Map(), attente: new Map(Object.entries(lsLire("guide-v4-attente", {}))),
  garder() { lsEcrire("guide-v4-attente", Object.fromEntries(this.attente)); },
  async brancher() {
    majStockage();
    if (!self.claude?.use) { etat.stockage = "local"; majStockage(); return; }
    const minuteur = setTimeout(() => { if (etat.stockage === "attente") { etat.stockage = "local"; majStockage(); } }, 10000);
    try {
      const [db, user] = await Promise.all([self.claude.use("db"), self.claude.use("user")]);
      if (!db || !user) throw new Error("absent");
      const id = await user.id(); if (!id) throw new Error("anonyme");
      this.db = db; this.base = "data/users/" + id;
      const snap = await db.collection(this.base).get();
      clearTimeout(minuteur);
      const distants = {};
      for (const d of snap.docs) { const x = d.data(); if (x && x.type === "visa" && x.chantier === CHANTIER && x.point) distants[x.point] = { le: x.le }; }
      etat.stockage = "db";
      for (const [p, v] of this.attente) { if (v) distants[p] = v; else delete distants[p]; this.distant(p, v); }
      this.attente.clear(); this.garder();
      etat.visas = visasSurs(distants); lsEcrire("guide-v4-visas", etat.visas);
      majStockage(); rafraichirVisas();
    } catch (e) { clearTimeout(minuteur); etat.stockage = "local"; majStockage(); }
  },
  ecrire(point) {
    const v = etat.visas[point] || null;
    lsEcrire("guide-v4-visas", etat.visas);
    if (etat.stockage === "db") this.distant(point, v); else { this.attente.set(point, v); this.garder(); }
  },
  distant(point, v) {
    const cle = `v-${CHANTIER}-${point}`, ref = this.db.doc(`${this.base}/${cle}`);
    const suite = (this.files.get(cle) || Promise.resolve())
      .then(() => v ? ref.set({ type: "visa", chantier: CHANTIER, point, le: v.le }) : ref.delete())
      .catch(() => { this.attente.set(point, v); this.garder(); etat.stockage = "local"; majStockage(); annoncer("Enregistrement en ligne impossible\u00a0: coche gardée sur cet appareil."); });
    this.files.set(cle, suite);
  }
};
function majStockage() { for (const el of $$("[data-stockage]")) { el.textContent = TEXTE_STOCKAGE[etat.stockage]; if (el.hasAttribute("data-si-local")) el.hidden = etat.stockage !== "local"; } }

function viser(point, oui) {
  if (oui) etat.visas[point] = { le: Date.now() }; else delete etat.visas[point];
  Stock.ecrire(point);
  majArret(point); if (oui) vibrer(14);
  annoncer(oui ? "Point d’arrêt visé." : "Visa retiré.");
}
/* Un point d'arrêt se vise sur son octogone rouge : tenu, le trait vert en fait le tour ; visé, il est plein et coché */
const OCTOGONE = `<svg class="octo" viewBox="0 0 48 48" aria-hidden="true"><path class="fond" d="M16.13 5h15.74L43 16.13v15.74L31.87 43H16.13L5 31.87V16.13z"/><path class="remplit" pathLength="1" d="M24 5h7.87L43 16.13v15.74L31.87 43H16.13L5 31.87V16.13L16.13 5z"/><path class="coche" pathLength="1" d="m15.5 24.8 6 6L33 18.6"/></svg>`;
const nomVisa = (v, ordre) => `${v ? "Visé. Retirer le visa" : "Maintenir pour viser"}\u00a0: ${ordre}`;
const htmlStop = (a, v) => `<button class="maintenir stop" type="button" data-point="${brut(a.id)}" data-ordre="${brut(a.ordre)}" aria-pressed="${!!v}" aria-label="${brut(nomVisa(v, a.ordre))}">${OCTOGONE}</button>`;
const htmlEffacer = () => `<button class="maintenir effacer" type="button" data-point="tout" data-action="effacer" aria-pressed="false" aria-label="Maintenir pour effacer toutes les coches"><svg class="anneau" viewBox="0 0 28 28" aria-hidden="true"><circle class="piste" cx="14" cy="14" r="11"/><path class="remplit" pathLength="1" d="M14 3a11 11 0 1 1 0 22a11 11 0 1 1 0-22z"/></svg>Maintenir pour effacer</button>`;
/* Dite une fois, au-dessus de la liste. En mode calme, un appui suffit : la question suit */
const consigne = () => bouge() ? "Vérifié ? Maintenez l’octogone pour viser." : "Vérifié ? Touchez l’octogone pour viser.";
const motArret = v => v ? "Visé le " + dateFr(v.le) : "";
function htmlArret(a, avecFiche, ici) {
  const tenu = ici && a.code && !a.code.startsWith(ici + " ") ? fichesEnOrdre().find(x => a.code.startsWith(x.num + " ")) : null; // point tenu par une autre fiche
  const v = etat.visas[a.id];
  const renvois = a.pieces?.length ? `<button class="pastille" type="button" data-vers-pieces="${brut(a.pieces.map(p => p[0]).join(" "))}" aria-label="Voir sur le dessin\u00a0: ${esc(a.pieces.map(p => p[1].n).join(", "))}">${ico("situer")}</button>` : (a.reperes || []).map(n => `<button class="pastille" type="button" data-vers-repere="${n}" aria-label="Voir le repère ${n} sur le dessin">${n}</button>`).join("");
  const reste = a.c.filter(id => !a.tol || id !== a.tol.c);
  return `<li class="arret${v ? " vise" : ""}" id="arret-${brut(a.id)}" data-point="${brut(a.id)}"${avecFiche ? ` data-fiche="${brut(a.fiche.id)}"` : ""}>
    ${htmlStop(a, v)}<div class="arret-dit"><p class="ordre">${esc(a.ordre)}</p><p class="verif">${esc(a.verif)}</p>
    <div class="arret-bas">${a.tol ? `<span class="tol">${a.tol.v.split(/\s*;\s*/).map(v => `<strong>${esc(v)}</strong>`).join('<span class="vh"> ; </span>')}${avecSources() ? puces([a.tol.c]) : `<button class="portee" type="button" data-claims="${brut(a.tol.c)}">${EXEMPLE[statut(a.tol.c)]}</button>`}</span>` : ""}${avecSources() ? `<span class="puces">${puces(reste)}</span>` : a.doute ? doute(a.c) : ""}${tenu ? `<a class="code" href="#${brut(tenu.fiche.id)}">${esc(a.code)} · ${esc(tenu.fiche.titre)}</a>` : a.code ? `<span class="code">${esc(a.code)}</span>` : ""}${renvois && `<span class="renvois">${renvois}</span>`}<span class="mot">${motArret(v)}</span></div></div></li>`;
}
/* La ligne reste la même : l'octogone et la date changent sur place, le focus ne bouge pas */
function peindreArret(li, v) {
  const mot = $(".mot", li), b = $(".maintenir", li), change = li.classList.contains("vise") !== !!v; clearTimeout(li._court); li.classList.toggle("vise", !!v);
  if (change) $(".confirmer", li)?.remove(); // visé en maintenant : la question posée au clavier n'a plus lieu d'être
  if (mot.textContent !== motArret(v)) { mot.textContent = motArret(v); if (change && v) remplacer(mot, { dy: 3 }); }
  b.setAttribute("aria-pressed", String(!!v)); b.setAttribute("aria-label", nomVisa(v, b.dataset.ordre));
}
/* Un appui trop court le dit là où l'on regarde, le temps de le lire */
function tropCourt(b) {
  const li = b.closest(".arret"); annoncer(li ? "Maintenez l’octogone appuyé pour viser." : "Maintenez le bouton pour effacer."); if (!li) return;
  const mot = $(".mot", li); mot.textContent = "Maintenez appuyé."; clearTimeout(li._court); li._court = setTimeout(() => { mot.textContent = motArret(etat.visas[li.dataset.point]); }, 2200);
}
function majArret(point) { for (const li of $$(`.arret[data-point="${CSS.escape(point)}"]`)) peindreArret(li, etat.visas[point]); majCompteurs(); }
function rafraichirVisas() { for (const a of tousArrets()) if ($(`.arret[data-point="${CSS.escape(a.id)}"]`)) majArret(a.id); majCompteurs(); }
function majCompteurs() {
  for (const el of $$("[data-compte]")) {
    const ids = el.dataset.compte.split(" ").filter(Boolean), n = ids.filter(id => etat.visas[id]).length;
    const dit = el.hasAttribute("data-court") ? n ? `${n} sur ${ids.length}` : `${ids.length} point${ids.length > 1 ? "s" : ""}` : `${n} visé${n > 1 ? "s" : ""} sur ${ids.length}`; if (el.textContent === dit) continue;
    if (el.textContent) remplacer(el, { dy: 3 }); el.textContent = dit;
  }
  // Fiche entièrement visée : on le dit, sans jamais dire que les travaux peuvent continuer
  for (const x of $$("[data-tout-vise]")) { const ids = x.dataset.toutVise.split(" "), fini = ids.every(id => etat.visas[id]); if (x.hidden === !fini) continue; x.hidden = !fini; if (fini && x.dataset.pret) { window.Mouvement.entrer(x, { dy: 10, ms: duree("long") }); vibrer([12, 60, 12]); } }
  for (const x of $$("[data-tout-vise]")) x.dataset.pret = "1";
  for (const b of $$("[data-barre]")) { const ids = b.dataset.barre.split(" ").filter(Boolean); const n = ids.filter(id => etat.visas[id]).length; b.style.width = (ids.length ? 100 * n / ids.length : 0) + "%"; b.parentElement.hidden = !n; }
  surCompte?.();
}

/* Maintenir pour viser : appui lent et délibéré, relâché rapide. Clavier, lecteur d'écran, mode calme : confirmation en ligne.
   Un bouton d'essai (page de présentation) porte sa propre suite dans _essai : il n'écrit jamais de visa. */
const poserVisa = (b, oui) => b._essai ? b._essai(oui) : viser(b.dataset.point, oui);
function brancherMaintien(racine) {
  for (const b of racine.matches?.(".maintenir") ? [racine] : $$(".maintenir", racine)) {
    if (b._branche) continue; b._branche = true;
    const effacer = b.dataset.action === "effacer", duree = effacer ? DUREE_EFFACER : DUREE_MAINTIEN;
    b.style.setProperty("--duree-maintien", duree + "ms");
    let t = null;
    const lacher = () => { clearTimeout(t); t = null; b.classList.remove("appui"); };
    b.addEventListener("contextmenu", e => e.preventDefault());
    b.addEventListener("pointerdown", e => {
      b._fait = false; b.classList.remove("fait"); // un doigt qui a glissé hors du bouton n'a pas donné de clic : l'appui suivant compte
      if (e.button !== 0 || b.getAttribute("aria-pressed") === "true" || !bouge()) return;
      try { b.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
      b.classList.add("appui");
      t = setTimeout(() => { t = null; b.classList.replace("appui", "fait"); b._fait = true; effacer ? toutEffacer() : poserVisa(b, true); }, duree);
    });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, () => { if (t) { lacher(); if (ev === "pointerup") tropCourt(b); } });
    b.addEventListener("click", e => {
      if (b._fait) { b._fait = false; return; }
      if (b.getAttribute("aria-pressed") === "true" || e.detail === 0 || !bouge()) confirmerEnLigne(b);
    });
  }
}
function confirmerEnLigne(b) {
  const retirer = b.getAttribute("aria-pressed") === "true", effacer = b.dataset.action === "effacer";
  const q = effacer ? "Effacer toutes les coches\u202f?" : retirer ? "Retirer ce visa\u202f?" : "Viser ce point\u202f?";
  const oui = effacer ? "Effacer" : retirer ? "Retirer" : "Viser";
  const box = document.createElement("span"); box.className = "confirmer"; box.setAttribute("role", "group"); box.setAttribute("aria-label", q);
  box.innerHTML = `<span>${fr(q)}</span><button class="btn primaire" type="button">${oui}</button><button class="btn" type="button">Annuler</button>`;
  // L'octogone reste en place, la question vient sous le point ; seul « effacer » laisse sa place à la sienne
  const li = b.closest(".arret"); if (li) { if ($(".confirmer", li)) return; $(".arret-dit", li).append(box); } else b.replaceWith(box);
  const [bo, bn] = $$("button", box), fin = () => li ? box.remove() : box.replaceWith(b);
  bo.addEventListener("click", () => { fin(); if (effacer) toutEffacer(); else poserVisa(b, !retirer); b.focus({ preventScroll: true }); });
  bn.addEventListener("click", () => { fin(); b.focus({ preventScroll: true }); });
  bo.focus();
}
function toutEffacer() {
  for (const p of Object.keys(etat.visas)) { delete etat.visas[p]; Stock.ecrire(p); }
  rafraichirVisas(); annoncer("Coches effacées.");
}

/* ---------- Bouton aimanté (pointeur fin seulement) et inclinaison des cartes ---------- */
let rafAimant = 0, dernierPointeur = null;
document.addEventListener("pointermove", e => {
  if (e.pointerType !== "mouse" || !pointeurFin.matches) return;
  dernierPointeur = e;
  if (rafAimant) return;
  rafAimant = requestAnimationFrame(() => {
    rafAimant = 0; const p = dernierPointeur;
    for (const b of $$(".btn.primaire.aimant")) {
      if (!bouge() || b.disabled) { b.style.translate = ""; continue; }
      const r = b.getBoundingClientRect(), [tx, ty] = (b.style.translate || "0px 0px").split(" ").map(parseFloat);
      const cx = r.left - (tx || 0) + r.width / 2, cy = r.top - (ty || 0) + r.height / 2, dx = p.clientX - cx, dy = p.clientY - cy;
      if (Math.abs(dx) < r.width / 2 + 48 && Math.abs(dy) < r.height / 2 + 36) b.style.translate = `${Math.max(-4, Math.min(4, dx * 0.14)).toFixed(1)}px ${Math.max(-4, Math.min(4, dy * 0.2)).toFixed(1)}px`;
      else if (b.style.translate) b.style.translate = "";
    }
  });
}, { passive: true });
function brancherInclinaison(grille) {
  if (!bouge()) return;
  let y0 = null, t0 = 0, cible = 0, incl = 0, raf = 0;
  const pas = () => {
    incl += (cible - incl) * 0.2; cible *= 0.86;
    grille.style.setProperty("--incl", incl.toFixed(2) + "deg");
    if (Math.abs(incl) > 0.03 || Math.abs(cible) > 0.03) raf = requestAnimationFrame(pas); else { raf = 0; grille.style.setProperty("--incl", "0deg"); }
  };
  const surDefil = () => {
    const t = performance.now(), v = y0 === null ? 0 : (scrollY - y0) / Math.max(16, t - t0); y0 = scrollY; t0 = t;
    cible = Math.max(-2, Math.min(2, v * 1.5));
    if (!raf) raf = requestAnimationFrame(pas);
  };
  addEventListener("scroll", surDefil, { passive: true });
  auNettoyage(() => { removeEventListener("scroll", surDefil); cancelAnimationFrame(raf); });
}

/* ---------- Lecteur : une seule commande pour faire avancer un dessin ---------- */
const { arreterLecture } = window.Planche;
const BOUTON_GRAND = `<button class="agrandir" type="button" data-agrandir aria-label="Agrandir le dessin">${ico("agrandir")}</button>`;
/* D'abord ce que l'on voit, avec lecture et agrandir ; dessous, la réglette entre ses deux flèches */
const htmlLecteur = (N, quoi, grand = true) => `<div class="lecteur"><div class="seq-dit"><p class="seq-titre" aria-live="polite"></p><button class="icone" type="button" data-l="lire" aria-label="${quoi}">${ico("lire")}</button>${grand ? BOUTON_GRAND : ""}</div>
  <div class="seq"><button class="icone" type="button" data-l="prec" aria-label="Étape précédente">${ico("prec")}</button><div class="regle"><span class="parcouru" aria-hidden="true"></span><input type="range" min="1" max="${N}" value="${N}" step="1" aria-label="Avancement"><span class="porte" aria-hidden="true"><b class="bulle"></b></span></div><button class="icone" type="button" data-l="suiv" aria-label="Étape suivante">${ico("suiv")}</button></div></div>`;
const reglette = (el, o) => { const l = window.Planche.reglette(el, { ico, esc, ...o }); auNettoyage(() => l.arreter()); return l; };
/* Légende d'un dessin : ce que son titre ne dit pas déjà, et l'agrandir quand aucune réglette ne le porte */
const legende = (note, grand = false) => note || grand ? `<figcaption class="legende"><span class="note">${note}</span>${grand ? BOUTON_GRAND : ""}</figcaption>` : "";
let GRANDE = null;
/* La page sous une planche en grand ou sous l'index ne défile plus. Sur un ordinateur, elle garde la place de sa barre de défilement : ce qui la couvre prend toute la fenêtre et rien ne bouge derrière */
function figer(oui) {
  if (oui && !H.classList.contains("fige")) { const b = innerWidth / grossi() - document.body.offsetWidth; H.style.setProperty("--barre", (b > 0 && b < 30 ? b : 0) + "px"); }
  H.classList.toggle("fige", oui);
}
const barreGardee = () => parseFloat(H.style.getPropertyValue("--barre")) > 0, defiler = () => { if (!GRANDE && !$("#haut").classList.contains("cherche")) figer(false); }; // la page défile de nouveau quand plus rien ne la couvre
function fermerGrande(instant) {
  if (!GRANDE) return; const g = GRANDE; GRANDE = null; $("#haut").inert = $("#vue").inert = $("#pied").inert = $(".bas").inert = false;
  if (instant === true) { g.el.remove(); g.rendre(); defiler(); }
  else { if (!barreGardee()) defiler(); g.fermer(barreGardee() && defiler); g.bouton?.focus({ preventScroll: true }); } // sans barre (téléphone), la page défile de nouveau tout de suite
  depiler(fermerGrande);
}
function ouvrirGrande({ sp, D, vue, options = {}, valeur = Infinity, depuis, titre, num, bouton }) {
  if (GRANDE) return; arreterLecture(); figer(true); // avant de mesurer : la planche s'ouvre à sa largeur définitive
  const du = D && { reperes: [], aide: `Touchez une pièce pour lire son nom${Object.values(D.pieces).some(p => p.v) ? " et sa taille" : ""}.`,
    cadrer: (W, H) => { const s = echelle(W), z = R.placer(D, vue, W / s, { claims: G.claims, hmax: H / s }); return { view: [z.x, z.y, z.l, z.h].map(n => n * z.k), tracer: k => R.planche(D, vue, { claims: G.claims, ...options, pose: z, zoom: z.k / k / s }) }; },
    toucher: (e, svg) => { const id = pieceSous(svg, D, e), p = id && D.pieces[id]; allumer(svg, p && [id]); return p ? { id, html: `<strong>${esc(p.n)}</strong>${p.v ? ` <span>${taillePiece(p)}</span>` : ""}` } : null; } };
  GRANDE = window.Planche.grande({ couche: $("#couche"), sp, valeur, depuis, titre, num: num && R.chiffres(num), esc, ico, ...(du || { reperes: sp.callouts || [], tracer: k => R.dessin(sp, { claims: G.claims, ...options, k }) }) });
  GRANDE.bouton = bouton; GRANDE.surDemande(() => fermerGrande()); pieger(GRANDE.el); $("#haut").inert = $("#vue").inert = $("#pied").inert = $(".bas").inert = true; empiler(fermerGrande);
}

/* La maison se construit une fois par visite : vite sur les papiers, plus lentement sur la structure. [part du temps, étape] */
const MONTEE = N => [[0, 1], [.1, 4.6], [.62, 11], [1, N]], MONTEE_MS = 3400;

/* ---------- Présentation : la première planche du jeu ----------
   Son texte vit dans index.html, lisible sans script ; ici, on lui donne sa maison, ses trois gestes et ses raccourcis. */
const PRESENTATION = $("#presentation").outerHTML, FICHE_ESSAI = "e06-semelles", ARRET_ESSAI = "pa-e06-prop";
let presentationNeuve = true;
function vueAccueil(main) {
  $(".squelette", main)?.remove(); if (!presentationNeuve || !$("#presentation", main)) main.innerHTML = PRESENTATION; presentationNeuve = false; // celle du fichier sert une fois, ensuite toujours une copie neuve
  const vu = etapeDe((etat.vu || "").toLowerCase()), second = $("#second"), ouvrir = $("#ouvrir"), entrer = $("#entrer");
  if (vu) { const a = document.createElement("a"); a.className = "lien"; a.id = "second"; a.href = "#" + vu.id.toLowerCase(); a.textContent = `Reprendre l’étape ${vu.n}`; second.replaceWith(a); }
  else second.addEventListener("click", () => { $("#essai").scrollIntoView({ behavior: bouge() ? "smooth" : "auto", block: "start" }); const h = $("#titre-gestes"); h.tabIndex = -1; h.focus({ preventScroll: true }); });
  // L'entrée reste à portée de main : dans l'en-tête dès que le bouton de la page n'est plus à l'écran
  const vus = new Set(), porte = new IntersectionObserver(l => { for (const x of l) x.isIntersecting ? vus.add(x.target) : vus.delete(x.target); entrer.inert = vus.size > 0; }, { rootMargin: "-56px 0px 0px" });
  porte.observe(ouvrir); auNettoyage(() => { porte.disconnect(); entrer.inert = true; });
  monterMaison($("#maison"));
  const io = new IntersectionObserver(l => { if (l.some(x => x.isIntersecting)) { io.disconnect(); chargerFiche(ficheMeta(FICHE_ESSAI)).then(d => { if ($("#essai-planche")) monterEssai(d); }, () => {}); } }, { rootMargin: "700px 0px" });
  io.observe($("#essai")); auNettoyage(() => io.disconnect());
}
/* La maison du modèle, entière et sans un mot. Elle se construit à la première visite ; ce qui reste à bâtir est déjà tracé, à peine. */
function monterMaison(zone) {
  const site = zone.parentElement, N = G.etapes.length, joue = !etat.coupeVue && bouge(); let v = joue ? 1 : N, avancer = null, raf = 0, large = 0;
  const peindre = () => {
    const l = PAPIER ? PAPIER * .7 : zone.clientWidth, h = PAPIER ? 1e4 : zone.clientHeight; large = l > 0 && h > 0 ? site.clientWidth : 0; if (!large) return; // pas encore de place : le guetteur de taille rappelle dès qu'il y en a
    zone.innerHTML = R.planche(G.maison, "3d", { claims: {}, largeur: l, hmax: h, nu: true, fantome: true, titre: false }); avancer = window.Planche.monter($("svg", zone)); avancer(v);
  };
  peindre();
  const ro = new ResizeObserver(() => { if (!PAPIER && (site.clientWidth !== large || pointeurFin.matches)) peindre(); }); ro.observe(site); PEINTRES.add(peindre); // sur téléphone, la barre d'adresse change la hauteur : on ne redessine pas
  if (joue) {
    const M = MONTEE(N); let t0 = 0;
    const pas = h => { t0 ||= h; const u = Math.min(1, (h - t0) / MONTEE_MS), i = Math.max(1, M.findIndex(x => x[0] >= u)), [a, x] = M[i - 1], [b, y] = M[i]; v = x + (y - x) * (u - a) / (b - a); avancer?.(v); raf = u < 1 ? requestAnimationFrame(pas) : 0; };
    raf = requestAnimationFrame(pas);
  }
  etat.coupeVue = true; auNettoyage(() => { ro.disconnect(); PEINTRES.delete(peindre); cancelAnimationFrame(raf); });
}
/* Les trois gestes, sur une vraie fiche. Chaque geste réussi coche son numéro ; le point d'arrêt porte un numéro d'essai et n'est jamais enregistré. */
function monterEssai(d) {
  const f = d.fiches.find(x => x.id === FICHE_ESSAI), D = PLANCHES[f.id], titres = f.planche.pas, N = D.pas, fig = $("#essai-planche"), zone = $(".zone-dessin", fig), faits = new Set();
  const fait = n => {
    if (faits.has(n)) return; faits.add(n); $(`.geste[data-geste="${n}"]`).classList.add("fait"); vibrer(8);
    if (faits.size === 3) { const x = $("#essai-fini"); x.hidden = false; window.Mouvement.entrer(x, { dy: 8, ms: duree("long") }); annoncer("Les trois gestes sont faits."); } else annoncer(`Geste ${n} fait.`);
  };
  fig.insertAdjacentHTML("beforeend", legende(piedPlanche(D)));
  $(".lecteur", fig).outerHTML = htmlLecteur(N, "Construire la semelle", false);
  let v = 2, avancer = null, pret = false; // à l'étape 2, la cote à toucher est déjà là et il reste à construire
  const peindre = () => { dessinerVue(zone, D, "coupe"); avancer = window.Planche.monter($("svg", zone)); avancer(v); };
  peindre(); observerLargeur(zone, peindre);
  reglette($(".lecteur", fig), { N, depart: v, quoi: "Construire la semelle", titre: p => titres[p - 1], poser: x => { v = x; avancer(x); }, surPas: () => { if (pret) fait(1); } }); pret = true;
  const liste = $("#essai-arret"), a = tousArrets().find(x => x.id === ARRET_ESSAI); liste.innerHTML = htmlArret({ ...a, id: "essai", reperes: [] }, false);
  const li = liste.firstElementChild, b = $(".maintenir", li); b._essai = oui => { peindreArret(li, oui ? { le: Date.now() } : null); if (oui) { vibrer(14); fait(3); } }; brancherMaintien(li);
  $("#essai").addEventListener("click", e => { if (e.target.closest("[data-claims]")) fait(2); });
  zone.addEventListener("click", e => { if (!e.target.closest(".cote") && toucherPiece(zone, D, e, [], ids => allumer($("svg", zone), ids))) fait(2); });
}

/* ---------- Vues ---------- */
const PHASES = () => [...new Set(G.etapes.map(e => e.phase))];
function metaEtape(e) {
  const ids = e.fiches.flatMap(f => f.arrets.map(a => a.id));
  if (!e.fiches.length) return { txt: "", dit: "", vises: 0, ids, faite: false };
  const n = ids.filter(id => etat.visas[id]).length;
  return { vises: n, dit: `${n} point${n > 1 ? "s" : ""} visé${n > 1 ? "s" : ""} sur ${ids.length}`, txt: `${e.fiches.length} fiche${e.fiches.length > 1 ? "s" : ""} · ${n ? `${n}\u00a0point${n > 1 ? "s" : ""} visé${n > 1 ? "s" : ""} sur ${ids.length}` : `${ids.length}\u00a0point${ids.length > 1 ? "s" : ""} d’arrêt`}`, ids, faite: ids.length > 0 && n === ids.length };
}
function htmlCoupe(id, bas = "") { return `<figure class="planche feuillet coupe" id="${id}"><div class="zone-dessin feuille"></div>${bas || legende(esc(G.maison.note), true)}</figure>`; }
/* La maison du modèle, bâtie jusqu'à la valeur v. eclairer(choix) allume les pièces choisies, par leur étape ou leur ouvrage ; sous(e) rend la pièce touchée */
const piecesOu = f => Object.entries(G.maison.pieces).filter(([, p]) => f(p)).map(([id]) => id);
function peindreMaison(fig, valeur, { apres, noms = true } = {}) {
  const zone = $(".zone-dessin", fig); let v = valeur, avancer = null;
  const peindre = () => { dessinerVue(zone, G.maison, "3d", { fantome: true, noms }); avancer = window.Planche.monter($("svg", zone)); avancer(v); apres?.(); };
  peindre(); observerLargeur(zone, peindre);
  $("[data-agrandir]", fig)?.addEventListener("click", e => ouvrirGrande({ D: G.maison, vue: "3d", options: { fantome: true }, valeur: v, depuis: zone, titre: "La maison", bouton: e.currentTarget }));
  return { zone, poser: x => { v = x; avancer(x); }, eclairer: ids => allumer($("svg", zone), ids), sous: e => G.maison.pieces[pieceSous($("svg", zone), G.maison, e)] };
}

/* Le numéro d'une étape. Son anneau n'apparaît qu'au premier point visé, puis se ferme avec les suivants */
const noeud = (e, ids) => { const n = ids.filter(id => etat.visas[id]).length; return `<span class="noeud">${n ? `<svg aria-hidden="true"><circle class="piste" cx="50%" cy="50%" r="47%"/><circle class="remplit" pathLength="1" cx="50%" cy="50%" r="47%" style="stroke-dashoffset:${1 - n / ids.length}"/></svg>` : ""}<span>${e.n}</span></span>`; };
function vueParcours(main) {
  majHaut();
  const N = G.etapes.length, vu = etapeDe((etat.vu || "").toLowerCase());
  main.innerHTML = `${tete({ titre: "Du contrat à\u00a0la\u00a0décennale", note: "Dix-huit étapes, dans l’ordre du chantier." })}<div class="accueil-grille">
    <div class="col-coupe">
      ${htmlCoupe("coupe", htmlLecteur(N, "Construire la maison"))}
      <div class="reprise"><a class="btn primaire aimant" id="vers-etape"></a><p class="petit" id="reste"></p></div>
    </div>
    <div class="col-frise">${PHASES().map((p, i) => `<section aria-labelledby="phase-${i}"><h2 class="phase" id="phase-${i}">${esc(p)}</h2><ol class="frise">${G.etapes.filter(e => e.phase === p).map(e => {
      const m = metaEtape(e);
      return `<li><a class="ligne-etape${m.faite ? " faite" : ""}" href="#${e.id.toLowerCase()}" data-etape="${e.id}">${noeud(e, m.ids)}<span><span class="titre">${esc(e.titre)}</span>${m.vises ? `<span class="meta">${esc(m.dit)}</span>` : ""}</span>${ico("suiv", "fin")}</a></li>`;
    }).join("")}</ol></section>`).join("")}</div></div>
    <p class="petit avis">Aide-mémoire\u00a0: la loi, votre CCTP et les plans du BET priment. Ce qui porte «\u202f?\u202f» n’est pas vérifié. Le guide n’a pas encore été relu par un ingénieur structure.</p>`;
  const fig = $("#coupe"), cta = $("#vers-etape"), reste = $("#reste"), depart = memo?.pas || (vu ? vu.n : N);
  const bouton = (e, lib) => { cta.href = "#" + e.id.toLowerCase(); cta.innerHTML = `${lib} l’étape ${e.n}${ico("suiv")}`; const ids = metaEtape(e).ids, n = ids.filter(id => !etat.visas[id]).length; reste.textContent = n ? `Étape ${e.n}\u00a0: ${n}\u00a0point${n > 1 ? "s" : ""} d’arrêt à viser` : ids.length ? "Tous ses points sont visés" : ""; };
  const maison = peindreMaison(fig, depart), zone = maison.zone;
  let premiere = true;
  const lect = reglette($(".lecteur", fig), { N, depart, quoi: "Construire la maison", titre: p => G.etapes[p - 1].titre, poser: maison.poser, surPas: p => { if (premiere) return; bouton(G.etapes[p - 1], "Ouvrir"); } });
  premiere = false; if (vu && depart === vu.n) bouton(vu, "Reprendre"); else if (memo?.pas && memo.pas < N) bouton(G.etapes[memo.pas - 1], "Ouvrir"); else { bouton(G.etapes[0], "Commencer à"); }
  if (!vu && !memo && !etat.coupeVue) { premiere = true; lect.defiler(MONTEE(N), MONTEE_MS, () => { premiere = false; }); } // la première visite voit la maison se construire
  etat.coupeVue = true; photoVue = () => ({ pas: lect.pas() });
  zone.addEventListener("click", e => { const p = maison.sous(e); if (p) { arreterLecture(); lect.aller(Math.min(p.e, lect.pas())); } });
  const viser = id => maison.eclairer(id && piecesOu(p => p.e === +id.slice(1)));
  if (pointeurFin.matches) for (const a of $$(".ligne-etape", main)) { a.addEventListener("pointerenter", () => viser(a.dataset.etape)); a.addEventListener("pointerleave", () => viser(null)); }
}

/* Une fiche dans une liste : son dessin, son nom, une ligne. Dessous : ce qu'elle contient pour un matériau, son étape hors de l'étape, ses points sinon */
function carteFiche(f, { avecEtape = false, attr = "", niveau = "h3", titre = esc(f.titre), dessin } = {}) {
  const x = fichesEnOrdre()[rangDe(f.id)];
  return `<a class="carte" href="#${brut(f.id)}"${attr}><span class="vignette" aria-hidden="true" data-vignette="${brut(f.id)}"></span>
    <span class="texte"><${niveau} class="h3">${titre}</${niveau}>${x.etape.lot || avecEtape ? `<span class="meta">${x.etape.lot ? esc(f.element).replace(/-(?=[A-Z]\d)/g, "-\u2060") : `Étape ${x.etape.n}`}${dessin ? ` · ${dessin}` : ""}</span>` : ""}</span></a>`;
}

function dessinerVignette(el) { if (el.childElementCount || !G.vignettes) return false; const f = ficheMeta(el.dataset.vignette).fiche, sp = { titre: f.titre, ...G.vignettes[f.id] }; el.innerHTML = sp.r ? R.vignette(sp) : R.dessin(sp, { mini: true, titre: false, k: sp.view[2] / 104 }); return true; }
/* Les vignettes se dessinent à l'approche de l'écran, une par image : la place est déjà réservée, la pastille d'onglet garde son élan */
let finVignettes = null;
function poserVignettes(racine) {
  finVignettes?.(); const file = []; let tour = 0;
  const poser = () => { const el = file.shift(); tour = file.length ? requestAnimationFrame(poser) : 0; if (dessinerVignette(el) && bouge()) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duree("court"), easing: "ease-out" }); };
  const io = new IntersectionObserver(l => { for (const x of l) if (x.isIntersecting) { io.unobserve(x.target); file.push(x.target); } if (file.length && !tour) tour = requestAnimationFrame(poser); }, { rootMargin: "300px 0px" });
  const guetter = () => { for (const v of $$("[data-vignette]", racine)) io.observe(v); };
  if (G.vignettes) guetter(); else chargerVignettes().then(guetter, () => {}); // sans réseau la carte garde son nom et son lien
  finVignettes = () => { io.disconnect(); cancelAnimationFrame(tour); finVignettes = null; }; auNettoyage(() => finVignettes?.());
  vignettesVisibles = () => { for (const v of $$("[data-vignette]", racine)) { const b = v.getBoundingClientRect(); if (b.top > innerHeight) break; if (b.bottom > 0) dessinerVignette(v); } }; // au retour, l'écran est complet dès la première image
}

/* Liens entre un geste et ce qu'il pose, dans les deux sens */
const htmlLiens = (nom, ids) => ids?.length ? `<section class="section"><h2>${nom}</h2><ul class="liens-fiches">${ids.map(id => `<li><a class="vers-fiche" href="#${brut(id)}">${esc(ficheMeta(id).fiche.titre)}${ico("suiv")}</a></li>`).join("")}</ul></section>` : "", htmlMateriaux = ids => htmlLiens("Matériaux à choisir", ids), htmlCalculs = l => l.length ? `<section class="section"><h2>À calculer</h2><ul class="liens-fiches">${l.map(o => `<li><a class="vers-fiche" href="#outil-${brut(o.id)}">${esc(o.titre)}${ico("suiv")}</a></li>`).join("")}</ul></section>` : "";
function vueEtape(main, e) {
  majHaut([`Étape ${e.n}`, ` sur ${G.etapes.length}`], { lien: "#parcours", vers: "Parcours" });
  etat.vu = e.id; lsEcrire("guide-v4-vu", e.id);
  const prec = G.etapes[e.n - 2], suiv = G.etapes[e.n], m = metaEtape(e);
  main.innerHTML = `${tete({ titre: esc(e.titre), dit: `Étape ${e.n}`, note: esc(m.txt || e.phase) })}
  <div class="etape-grille">
    <div>${htmlCoupe("coupe-etape")}</div>
    <div class="col-texte">
      ${e.fiches.length ? `<section class="section"><h2>Fiches</h2><div class="cartes">${e.fiches.map(f => carteFiche(f)).join("")}</div></section>` : ""}
      ${htmlMateriaux([...new Set(e.fiches.flatMap(f => f.materiaux || []))])}
      ${e.prevues.length ? `<section class="section"><h2>${e.fiches.length ? "Aussi prévu" : "Fiches prévues"}</h2><ul class="vocab prevues">${e.prevues.map(t => `<li><span>${esc(t)}</span></li>`).join("")}</ul><p class="petit">En préparation.</p></section>` : ""}
      <details class="resume"${e.fiches.length ? "" : " open"}><summary>Résumé de l’étape${ico("bas", "fin")}</summary><div class="dans"><p>${esc(e.synthese)}</p><div class="puces"${avecSources() ? "" : " hidden"} aria-label="Valeurs citées">${e.cles.map(id => `<button class="puce st-${statut(id)}" type="button" data-claims="${brut(id)}">${NIVEAU[statut(id)]} <span class="n">${esc(id)}</span></button>`).join("")}</div></div></details>
    </div>
  </div>
  <nav class="nav-etapes" aria-label="Étapes voisines">${prec ? `<a href="#${prec.id.toLowerCase()}"><span class="petit">${ico("prec", "debut")}Étape ${prec.n}</span>${esc(prec.titre)}</a>` : "<span></span>"}${suiv ? `<a class="suivante" href="#${suiv.id.toLowerCase()}"><span class="petit">Étape ${suiv.n}${ico("suiv", "fin")}</span>${esc(suiv.titre)}</a>` : "<span></span>"}</nav>`;
  poserVignettes(main);
  const figE = $("#coupe-etape"), maison = peindreMaison(figE, e.n, { apres: () => allumer($("svg", figE), piecesOu(p => p.e === e.n)) });
  repos(() => chargerEtape(e.id).catch(() => {})); // ses fiches s'ouvriront sans attendre
  maison.zone.addEventListener("click", ev => { const p = maison.sous(ev); if (p && p.e !== e.n) location.hash = G.etapes[p.e - 1].id.toLowerCase(); });
  majCompteurs();
}

const nbLots = () => G.lots.reduce((n, l) => n + l.fiches.length, 0);
/* « Pourquoi » : la première phrase de la page, qui ouvre sa preuve comme une règle */
const htmlPourquoi = r => `<button class="pourquoi" type="button" data-claims="${brut(r.c.join(" "))}" data-titre="Pourquoi">${esc(r.t)}</button>${r.doute ? doute(r.c) : ""}`;
/* « Lequel ? » : où, quoi prendre, pourquoi. Trois colonnes quand la place le permet, l'une sous l'autre sur un téléphone */
const htmlChoix = l => l?.length ? `<section class="section choix"><h2>Lequel\u202f?</h2><ul class="lignes-choix">${l.map(x => `<li class="ligne-regle"><button class="txt" type="button" data-claims="${brut(x.c.join(" "))}" data-titre="${brut(x.prendre)}"><span class="ou">${esc(x.ou)}</span><strong>${esc(x.prendre)}</strong>${x.pourquoi ? `<span class="parce">${esc(x.pourquoi)}</span>` : ""}</button><span class="puces">${avecSources() ? puces(x.c) : x.doute ? doute(x.c) : ""}</span></li>`).join("")}</ul></section>` : "";
const squeletteFiche = () => `<div class="squelette" aria-busy="true" aria-label="Chargement de la fiche"><div class="os ligne" style="width:75%;height:1.9rem"></div><div class="os" style="aspect-ratio:6/5"></div><div class="os ligne" style="width:30%"></div><div class="os ligne"></div><div class="os ligne" style="width:90%"></div></div>`;
function vueFiche(main, id) {
  const meta = ficheMeta(id), e = meta.etape, i = e.fiches.indexOf(meta.fiche);
  if (e.lot) majHaut(["Matériaux", ` · fiche ${fichesEnOrdre()[rangDe(id)].rang} sur ${nbLots()}`], retourVers(e));
  else { majHaut([`Étape ${e.n}`, ` · fiche ${i + 1} sur ${e.fiches.length}`], retourVers(e)); etat.vu = e.id; lsEcrire("guide-v4-vu", e.id); }
  noterVue(id); dessinerFiche(main, meta, CACHE[e.id]); repos(() => chargerPreuvesDe(e.id).catch(() => {}));
}

const htmlDarija = l => `<h3 class="sous-titre">En darija</h3><ul class="vocab">${l.map(m => `<li><button type="button" class="parle" data-claims="${m.id}"><span>${esc(m.fr)}</span> ${m.ar ? motAr(m) : motLa(m)}${m.un ? `<span class="seul" aria-hidden="true">?</span><span class="vh">, à confirmer</span>` : ""}</button></li>`).join("")}</ul>`;
function dessinerFiche(main, meta, d) {
  const f = d.fiches.find(x => x.id === meta.fiche.id), D = PLANCHES[f.id], sp = D ? {} : d.dessins[f.dessin], titres = D ? f.planche.pas : (sp.steps || []).map(s => s.titre), N = titres.length, noms = D ? vuesDe(D) : [], rang = rangDe(f.id), ici = fichesEnOrdre()[rang], { num } = ici, voisin = d => { const x = fichesEnOrdre()[rang + d]; return x && !x.etape.lot === !meta.etape.lot ? x : null; }, avant = voisin(-1), apres = voisin(1);
  const arrets = f.arrets.map(a => ({ ...a, fiche: f, etape: meta.etape, ...(D ? { pieces: Object.entries(D.pieces).filter(([id, p]) => p.check === a.id && noms.some(v => D.vues[v].n.some(n => n[0] === id))) } : { reperes: (sp.callouts || []).filter(c => c.check === a.id).map(c => c.n) }) })), ids = f.arrets.map(a => a.id).join(" ");
  const st = meta.fiche.statuts, resume = ORDRE_ST.filter(s => st[s]).map(s => `<span class="puce st-${s}">${NIVEAU[s]} <span class="n">${st[s]}</span></span>`).join("");
  const fj = f.fauxJuste, voisine = (x, cote) => x ? `<a class="${cote}" href="#${x.fiche.id}"><span class="petit">${cote === "suivante" ? `Fiche ${x.rang}${ico("suiv", "fin")}` : `${ico("prec", "debut")}Fiche ${x.rang}`}</span>${esc(x.fiche.titre)}${x.etape !== meta.etape ? `<span class="petit etape-voisine">${esc(ouFiche(x))}</span>` : ""}</a>` : "<span></span>";
  const mots = f.vocab?.length || f.darija?.length;
  main.innerHTML = `<article class="fiche">
    ${tete({ titre: esc(f.titre), dit: ditFiche(ici), note: htmlPourquoi(f.pourquoi), reste: avecSources() ? `<div class="puces" aria-label="Statut des valeurs de la fiche">${resume}</div>` : "" })}
    <div class="col-dessin">
      <figure class="planche feuillet" id="planche">
        ${noms.length > 1 ? `<div class="segment vues" role="group" aria-label="Vue"><span class="pilule" aria-hidden="true"></span>${noms.map(v => `<button type="button" aria-pressed="false" data-dessin="${v}">${esc(D.vues[v].t)}</button>`).join("")}</div>` : ""}
        <div class="zone-dessin feuille${D ? " du-modele" : ""}" id="zone-dessin"></div>
        ${N > 1 ? htmlLecteur(N, "Lire la séquence") : ""}
        ${sp.callouts?.length ? `<ul class="reperes">${sp.callouts.map(a => `<li><button type="button" data-n="${a.n}" data-check="${brut(a.check)}"><span class="pastille">${a.n}</span><span class="nom-repere">${esc(a.texte)}</span></button></li>`).join("")}</ul>` : ""}
        ${legende(D ? piedPlanche(D) : piedDessin(sp), N < 2)}
      </figure>
    </div>
    <div class="col-texte">
      ${htmlChoix(f.choix)}
      <section class="section" id="points"><h2>Points d’arrêt <span class="petit" data-compte="${brut(ids)}"></span></h2><p class="discret consigne">${consigne()}</p><ol class="arrets">${arrets.map(a => htmlArret(a, false, num)).join("")}</ol>
        <div class="fini" data-tout-vise="${brut(ids)}" hidden>${ico("coche")}<p>Tous les points de cette fiche sont visés.</p></div></section>
      ${fj ? `<section class="section fj"><h2>Faux ou juste</h2><p>${esc(fj.t)}${avecSources() ? "" : ` ${puces(fj.c)}`}</p>${avecSources() ? `<div class="puces">${puces(fj.c)}</div>` : ""}
        <div class="segment" role="group" aria-label="Afficher"><span class="pilule" aria-hidden="true"></span><button type="button" aria-pressed="true" data-vue="faux">Faux</button><button type="button" aria-pressed="false" data-vue="juste">Juste</button></div>
        <div class="scene"><figure class="planche feuillet" data-cote="faux"><div class="zone-dessin feuille"></div><figcaption class="verdict faux">${ico("faux")}${esc(D ? f.planche.faux : d.dessins[fj.faux].titre)}</figcaption></figure>
          <figure class="planche feuillet cache" data-cote="juste"><div class="zone-dessin feuille"></div><figcaption class="verdict juste">${ico("juste")}${esc(D ? f.planche.juste : d.dessins[fj.juste].titre)}</figcaption></figure></div></section>` : ""}
      <section class="section"><h2>Règles</h2><p class="petit consigne">Touchez une règle pour voir d’où elle vient.</p><ol class="regles">${f.regles.map(r => `<li class="ligne-regle"><button class="txt" type="button" data-claims="${brut(r.c.join(" "))}"${r.conflit ? ` data-conflit="${brut(r.conflit)}"` : ""}>${esc(r.t)}</button><span class="puces">${puceRegle(r)}</span></li>`).join("")}</ol>${!avecSources() && f.regles.some(r => r.conflit || r.doute) ? `<p class="petit cle-doute"><span class="doute fixe" aria-hidden="true">?</span><span>À vérifier avant de s’en servir. <span class="ecran">Touchez pour comprendre.</span></span></p>` : ""}</section>
      ${mots ? `<details class="resume"><summary><h2>Vocabulaire</h2>${ico("bas", "fin")}</summary><div class="dans">${f.vocab?.length ? `<ul class="vocab">${f.vocab.map(v => `<li><button type="button" data-terme="${brut(v.t)}" data-def="${brut(v.def)}" data-c="${brut(v.c)}">${esc(v.t)}</button></li>`).join("")}</ul>` : ""}${f.darija?.length ? htmlDarija(f.darija) : ""}</div></details>` : ""}
      ${avecSources() ? `<section class="section"><div class="resume-sources"><span>${f.claims.length} valeurs et règles sourcées</span><button class="btn" type="button" data-claims="${brut(f.claims.join(" "))}" data-titre="Sources de la fiche">Voir les sources</button></div></section>` : ""}
      ${htmlLiens("Où il sert", f.gestes)}${htmlMateriaux(f.materiaux)}${htmlCalculs(G.outils.filter(o => o.fiches?.includes(f.id)))}
      <div class="section" id="zone-a4">${etat.dl ? htmlA4() : ""}</div>
      <nav class="nav-etapes nav-fiches" aria-label="Fiches voisines">${voisine(avant, "precedente")}${voisine(apres, "suivante")}</nav>
    </div></article>`;

  // Le dessin est monté une fois ; la réglette le fait avancer
  const zone = $("#zone-dessin"), plancheEl = $("#planche"); let valeur = memo?.pas || N || Infinity, avancer = null, actif = null, vue = noms.includes(memo?.vue) ? memo.vue : noms[0], allumees = null;
  const dessiner = () => { if (D) { dessinerVue(zone, D, vue, { titre: f.titre }); allumer($("svg", zone), allumees); } else dessinerDans(zone, sp, { actif, marges: true }); avancer = window.Planche.monter($("svg", zone)); avancer(valeur); };
  dessiner(); observerLargeur(zone, dessiner);
  // Le dessin suit l'étape : si elle ne se joue pas dans cette vue, celle où elle se joue s'ouvre. Une vue choisie par le lecteur reste la sienne
  let choisie = !!memo?.choisie, montee = false; const ouvrirVue = v => { allumees = null; voirVue(v); dessiner(); if (bouge()) zone.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duree("court"), easing: "ease-out" }); };
  const suivre = p => { if (!montee || choisie || R.change(D, vue, p)) return false; const v = noms.find(n => R.change(D, n, p)); if (v) ouvrirVue(v); return !!v; };
  const lect = N > 1 ? reglette($(".lecteur", plancheEl), { N, depart: Math.min(N, valeur), quoi: "Lire la séquence", titre: p => titres[p - 1], poser: v => { valeur = v; if (!suivre(Math.ceil(v - 1e-6))) avancer(v); } }) : null;
  photoVue = () => ({ pas: lect?.pas(), vue, choisie });
  // Les vues du même modèle : l'étape où l'on est ne change pas
  const vues = $(".segment.vues", plancheEl), voirVue = (v, anime = true) => { vue = v; for (const b of $$("button", vues)) b.setAttribute("aria-pressed", String(b.dataset.dessin === v)); glisser($(".pilule", vues), $('[aria-pressed="true"]', vues), anime); };
  if (vues) { voirVue(vue, false); requestAnimationFrame(() => vues.isConnected && glisser($(".pilule", vues), $('[aria-pressed="true"]', vues), false)); for (const b of $$("button", vues)) b.addEventListener("click", () => { choisie = true; if (b.dataset.dessin !== vue) ouvrirVue(b.dataset.dessin); }); }
  montee = !!vues;
  // En grand : le bouton, un appui sur le papier, ou deux doigts
  const agrandir = () => ouvrirGrande({ sp, D, vue, valeur, depuis: zone, titre: f.titre, num, bouton: $("[data-agrandir]", plancheEl) }), poses = new Set();
  $("[data-agrandir]", plancheEl).addEventListener("click", agrandir);
  zone.addEventListener("pointerdown", e => { if (e.pointerType !== "touch") return; poses.add(e.pointerId); if (poses.size === 2) { poses.clear(); agrandir(); } });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) zone.addEventListener(ev, e => poses.delete(e.pointerId));
  // Repères : la pastille mène à son point d'arrêt
  const allerArret = (n, check) => {
    actif = n; $$(".appel", zone).forEach(g => g.classList.toggle("on", +g.dataset.n === n)); $$(".reperes button").forEach(b => b.classList.toggle("on", +b.dataset.n === n));
    const el = $("#arret-" + CSS.escape(check)); if (!el) return;
    el.scrollIntoView({ behavior: bouge() ? "smooth" : "auto", block: "center" });
    eclairer(el);
  };
  const allume = ids => { allumees = ids; allumer($("svg", zone), ids); };
  if (D) zone.addEventListener("click", e => {
    if (e.target.closest(".cote")) return; const r = toucherPiece(zone, D, e, arrets, allume); if (!r) return allumees ? allume(null) : agrandir(); const { c, a } = r;
    $("[data-vers-arret]", c)?.addEventListener("click", () => { fermerFlottant(true); const el = $("#arret-" + CSS.escape(a.id)); el.scrollIntoView({ behavior: bouge() ? "smooth" : "auto", block: "center" }); eclairer(el); $(".maintenir", el)?.focus({ preventScroll: true }); });
  });
  // Du point d'arrêt à ses pièces : la vue qui les nomme toutes, à l'étape où elles sont en place
  if (D) montrerPieces = (ids, saut) => {
    if (!plancheEl.isConnected) return; arreterLecture(); const la = v => D.vues[v].n.filter(n => ids.includes(n[0])), v = la(vue).length === ids.length ? vue : [...noms].sort((x, y) => la(y).length - la(x).length)[0], pas = Math.max(...la(v).map(n => n[1]));
    if (v !== vue) { voirVue(v); dessiner(); } if (lect && lect.pas() < pas) { const avant = choisie; choisie = true; lect.aller(pas, true, () => { choisie = avant; }); } allume(ids); // en route, une étape qui ne change rien ici n'ouvre pas une autre vue
    plancheEl.scrollIntoView({ behavior: saut && bouge() ? "smooth" : "auto", block: "start" });
  };
  if (D) main.addEventListener("click", e => { const b = e.target.closest("[data-vers-pieces]"); if (b) montrerPieces?.(b.dataset.versPieces.split(" "), true); }, { signal: vie.signal });
  if (!D) zone.addEventListener("click", e => { const g = e.target.closest(".appel"); if (g) { const c = sp.callouts.find(x => x.n === +g.dataset.n); allerArret(c.n, c.check); } else if (!e.target.closest(".cote")) agrandir(); });
  for (const b of $$(".reperes button", plancheEl)) b.addEventListener("click", () => allerArret(+b.dataset.n, b.dataset.check));
  // Et retour : le repère de la carte ramène au dessin
  main.addEventListener("click", e => {
    const b = e.target.closest("[data-vers-repere]"); if (D || !b || !plancheEl.isConnected) return;
    const n = +b.dataset.versRepere, c = sp.callouts.find(x => x.n === n); arreterLecture();
    if (lect && lect.pas() < (c.step || 1)) lect.aller(c.step);
    actif = n; $$(".appel", zone).forEach(g => g.classList.toggle("on", +g.dataset.n === n)); $$(".reperes button").forEach(x => x.classList.toggle("on", +x.dataset.n === n));
    plancheEl.scrollIntoView({ behavior: bouge() ? "smooth" : "auto", block: "start" });
  }, { signal: vie.signal });
  brancherMaintien(main); majCompteurs();

  // Faux / juste : l'image qui arrive passe au-dessus de l'ancienne, restée opaque
  if (fj) {
    const sec = $(".fj", main), figs = { faux: $('[data-cote="faux"]', sec), juste: $('[data-cote="juste"]', sec) };
    const peindreUn = k => D ? dessinerVue($(".zone-dessin", figs[k]), D, k, { titre: f.planche[k] }) : dessinerDans($(".zone-dessin", figs[k]), d.dessins[fj[k]], {}), peindre = () => { for (const k of ["faux", "juste"]) peindreUn(k); };
    peindre(); observerLargeur($(".zone-dessin", figs.juste), peindre);
    const seg = $(".segment", sec), pil = $(".pilule", seg);
    requestAnimationFrame(() => glisser(pil, $('[aria-pressed="true"]', seg), false));
    for (const b of $$("button", seg)) b.addEventListener("click", () => {
      const v = b.dataset.vue, autre = v === "faux" ? "juste" : "faux";
      if (b.getAttribute("aria-pressed") === "true") return;
      $$("button", seg).forEach(x => x.setAttribute("aria-pressed", String(x === b))); glisser(pil, b);
      const entre = figs[v], sort = figs[autre];
      entre.classList.remove("cache"); entre.style.zIndex = "2"; sort.style.zIndex = "1";
      const mot = $(".verdict", sort), fin = () => { sort.classList.add("cache"); mot.style.visibility = ""; entre.style.zIndex = ""; sort.style.zIndex = ""; };
      mot.style.visibility = "hidden"; // deux phrases l'une sur l'autre ne se lisent pas : celle-ci laisse sa place d'un coup, seul le dessin se fond
      if (bouge()) $(".zone-dessin", entre).animate([{ opacity: 0 }, { opacity: 1 }], { duration: duree("court"), easing: "ease-out" }).finished.then(fin, fin); else fin();
      if (v === "faux") peindreUn("faux");
    });
  }
  for (const b of $$(".vocab button[data-terme]", main)) b.addEventListener("click", e => {
    const s = statut(b.dataset.c);
    ouvrirFlottant({ titre: b.dataset.terme, html: `<p>${esc(b.dataset.def)}</p>${avecSources() ? `<div class="puces"><button class="puce st-${s}" type="button" data-claims="${brut(b.dataset.c)}">${NIVEAU[s]}</button></div>` : ""}`, depuis: pointDe(e, b), etiquette: "Définition" });
  });
  brancherA4(main, f.id);
}

/* ---------- Fiche A4 : le bouton devient la progression ---------- */
const htmlA4 = () => `<button class="btn progresse" type="button" id="btn-a4"><span class="remplissage" aria-hidden="true"></span><span class="lib">${ico("telecharger")}Télécharger la fiche A4</span></button><p class="petit" id="a4-etat" role="status"></p>`;
function brancherA4(racine, ficheId) {
  const b = $("#btn-a4", racine); if (!b || b._branche) return; b._branche = true;
  const lib = $(".lib", b), info = $("#a4-etat", racine), repos = lib.innerHTML;
  b.addEventListener("click", async () => {
    if (b.getAttribute("aria-busy") === "true") return;
    b.setAttribute("aria-busy", "true"); info.textContent = "";
    const prog = (p, t) => { b.style.setProperty("--p", p); lib.textContent = t; };
    try {
      const blob = await genererA4(ficheId, prog);
      prog(0.96, "Enregistrement");
      await etat.dl.save({ filename: `fiche-${ficheId}.pdf`, data: blob });
      prog(1, "Fiche prête"); info.textContent = etat.dl.web ? "Fiche envoyée dans vos téléchargements." : "Fiche A4 enregistrée.";
    } catch (e) {
      const code = e && e.code;
      info.textContent = code === "declined" ? "Téléchargement annulé." : code === "rate_limited" ? "Une demande est déjà ouverte\u00a0: réessayez dans un instant."
        : code === "host_unavailable" ? "Cette application ne peut pas enregistrer de fichier\u00a0: ouvrez le guide dans un navigateur." : e && e.message === "outils" ? "Échec\u00a0: outils PDF non chargés. Vérifiez la connexion." : "Échec du téléchargement. Réessayez.";
      prog(0, "Télécharger la fiche A4");
    }
    setTimeout(() => { b.removeAttribute("aria-busy"); b.style.setProperty("--p", 0); lib.innerHTML = repos; }, 2400);
  });
}
const LIBS = ["pdf/jspdf.umd.min.js", "pdf/svg2pdf.umd.min.js"]; // jsPDF 4.2.1 et svg2pdf.js 2.9.0, copies du paquet npm vérifiées
const chargerScript = src => new Promise((ok, ko) => {
  const deja = $(`script[src="${src}"]`); if (deja && deja.dataset.pret) return ok();
  const s = deja || document.createElement("script"); s.src = src;
  s.addEventListener("load", () => { s.dataset.pret = "1"; ok(); }, { once: true }); s.addEventListener("error", () => ko(new Error("outils")), { once: true });
  if (!deja) document.head.append(s);
});
const POLICES = {};
const b64 = buf => { let s = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
async function polices(doc) {
  for (const [fic, nom, style] of [["IBMPlexSans-Regular.ttf", "Plex", "normal"], ["IBMPlexSans-SemiBold.ttf", "Plex", "bold"], ["IBMPlexMono-Regular.ttf", "PlexMono", "normal"]]) {
    if (!POLICES[fic]) { const r = await fetch("polices/" + fic); if (!r.ok) throw new Error("outils"); POLICES[fic] = b64(await r.arrayBuffer()); }
    doc.addFileToVFS(fic, POLICES[fic]); doc.addFont(fic, nom, style);
  }
}
const toile = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
const RGB = {};
function versRgb(c) {
  if (RGB[c]) return RGB[c];
  toile.clearRect(0, 0, 1, 1); toile.fillStyle = "#000"; toile.fillStyle = c; toile.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = toile.getImageData(0, 0, 1, 1).data; return (RGB[c] = { rgb: `rgb(${r},${g},${b})`, a: a / 255, t: [r, g, b] });
}
function svgPourPdf(sp, k) {
  const boite = document.createElement("div"); boite.className = "papier-clair"; boite.setAttribute("aria-hidden", "true");
  boite.style.cssText = "position:fixed;left:-10000px;top:0;width:720px";
  boite.innerHTML = typeof sp === "string" ? sp : R.dessin(sp, { claims: G.claims, k, titre: false, trame: 72 / 25.4 }); // svg2pdf oublie de passer les hachures de mm en points
  document.body.append(boite);
  const svg = $("svg", boite);
  $$(".zone, title, .halo-pastille, .t3", svg).forEach(x => x.remove()); // l'ombre portée reste à l'écran
  const props = ["fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "opacity", "font-size", "font-weight", "text-anchor"];
  const blanc = versRgb(getComputedStyle(boite).getPropertyValue("--surface").trim()).rgb;
  const els = $$("*", svg).map(el => [el, getComputedStyle(el)]).map(([el, cs]) => [el, Object.fromEntries(props.map(p => [p, cs.getPropertyValue(p)])), /^stroke/.test(cs.getPropertyValue("paint-order"))]);
  for (const [el, v, halo] of els) {
    for (const [p, val] of Object.entries(v)) {
      if (!val || val === "normal") continue;
      if (p === "fill" || p === "stroke") {
        if (/^url/.test(val)) el.setAttribute(p, val.replace(/url\("?([^")]+)"?\)/, "url($1)"));
        else if (val === "none") el.setAttribute(p, "none");
        else { const c = versRgb(val); if (c.a === 0) el.setAttribute(p, "none"); else { el.setAttribute(p, c.rgb); if (c.a < 1) el.setAttribute(p + "-opacity", c.a.toFixed(3)); } }
      } else el.setAttribute(p, val.replace(/px/g, "").replace(/,\s*/g, " "));
    }
    if (el.tagName === "text") { el.setAttribute("font-family", "Plex"); el.setAttribute("font-weight", +v["font-weight"] >= 600 ? "bold" : "normal"); // seules graisses embarquées
      if (halo) { // un PDF n'a pas de halo : un blanc à la taille du mot, mesuré avec les lettres du PDF, l'isole des traits qui passent dessous
        toile.font = `${+v["font-weight"] >= 600 ? 600 : 400} 100px "IBM Plex Sans"`; const c = parseFloat(v["font-size"]), l = toile.measureText(el.textContent).width * c / 100, x = el.getAttribute("x") - ({ middle: l / 2, end: l }[v["text-anchor"]] || 0);
        el.setAttribute("stroke", "none"); el.insertAdjacentHTML("beforebegin", `<rect x="${x - .1 * c}" y="${el.getAttribute("y") - .78 * c}" width="${l + .2 * c}" height="${c}" fill="${blanc}"/>`); } }
    // svg2pdf cale un mot à droite ou au centre avec une police qu'il n'a pas : on calcule nous-mêmes où chaque ligne commence
    if (el.tagName === "text") { const gras = +v["font-weight"] >= 600 ? 600 : 400, c = parseFloat(v["font-size"]), caler = (n, x, ancre, txt) => { toile.font = `${gras} 100px "IBM Plex Sans"`; const l = toile.measureText(txt).width * c / 100; n.setAttribute("x", (x - ({ middle: l / 2, end: l }[ancre] || 0)).toFixed(2)); n.setAttribute("text-anchor", "start"); }, lignes = $$("tspan", el);
      if (!lignes.length) { if (el.hasAttribute("x")) caler(el, +el.getAttribute("x"), v["text-anchor"], el.textContent); }
      else { for (const s of lignes) { const n = el.cloneNode(false), txt = s.textContent.trim(); n.textContent = txt; n.setAttribute("y", s.getAttribute("y")); caler(n, +s.getAttribute("x"), s.getAttribute("text-anchor"), txt); for (const p of ["class", "style"]) n.removeAttribute(p); el.before(n); } el.remove(); } }
    el.removeAttribute("class"); el.removeAttribute("style"); el.removeAttribute("pathLength");
  }
  svg.removeAttribute("style");
  return { svg, fin: () => boite.remove() };
}
async function genererA4(ficheId, prog = () => {}) {
  prog(0.08, "Préparation");
  for (const s of LIBS) await chargerScript(s);
  if (!window.jspdf) throw new Error("outils");
  prog(0.3, "Polices");
  const meta = ficheMeta(ficheId); if (avecSources()) await chargerPreuvesDe(meta.etape.id); const d = await chargerEtape(meta.etape.id), f = d.fiches.find(x => x.id === ficheId), sp = d.dessins[f.dessin]; if (meta.fiche.planche) await chargerPlanche(ficheId);
  const papier = document.createElement("div"); papier.className = "papier-clair"; document.body.append(papier);
  const cs = getComputedStyle(papier), C = n => versRgb(cs.getPropertyValue("--" + n).trim()).t;
  const COUL = { encre: C("encre"), encre2: C("encre2"), gris: C("gris"), rouge: C("rouge"), vert: C("vert"), ligne: C("ligne"), bleu: C("bleu") }; papier.remove();
  let doc, y;
  let facteur, serre;
  for ([facteur, serre] of [[1, 0], [1, 96], [1, 76], [0.92, 76], [0.85, 76], [0.78, 76]]) { // avant de réduire les lettres, on réduit les dessins : serre est leur hauteur permise, en mm
    if (serre && facteur === 1 && !meta.fiche.planche) continue;
    doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4", compress: true });
    await polices(doc);
    prog(0.5, "Dessin");
    y = await mettreEnPage(doc, meta, f, sp, COUL, facteur, d.dessins, serre);
    if (y <= BAS_A4) break;
  }
  prog(0.85, "Mise en page");
  const blob = doc.output("blob");
  window.GuideTest.derniere = { pages: doc.getNumberOfPages(), octets: blob.size, y, facteur, fauxJuste: !!f.fauxJuste && FJ_A4 };
  return blob;
}
/* La feuille A4 : un cadre fin, le contenu, puis le cartouche en bas avec ses cases vides à remplir sur le chantier */
const CADRE = { x: 8, y: 8, l: 194, bas: 289, bloc: 16 }, BAS_A4 = CADRE.bas - CADRE.bloc - 6;
async function cartoucheA4(doc, meta, f, COUL, avis, suite) {
  const { x, y, l, bas, bloc } = CADRE, h = bas - bloc, ici = fichesEnOrdre()[rangDe(f.id)], ecrit = (t, a, b, taille, coul = COUL.encre, gras = false) => { doc.setFont("Plex", gras ? "bold" : "normal"); doc.setFontSize(taille); doc.setTextColor(...coul); doc.text(fr(t), a, b, { baseline: "top" }); };
  doc.setDrawColor(...COUL.encre); doc.setLineWidth(.25); doc.rect(x, y, l, bas - y); doc.setLineWidth(.7); doc.line(x, h, x + l, h);
  ecrit(avis, 14, h - 4.6, 7.5, COUL.encre2);
  // Colonnes : numéro, titre, auteur, puis les cases à remplir
  const cols = [24, 66, 42, 26, 16, 20]; let cx = x; doc.setLineWidth(.2); doc.setDrawColor(...COUL.encre2); const xs = cols.map(c => { const a = cx; cx += c; if (a > x) doc.line(a, h, a, bas); return a; });
  const boite = document.createElement("div"); boite.style.cssText = "position:fixed;left:-10000px;top:0"; boite.innerHTML = R.chiffres(ici.num); document.body.append(boite);
  try { const svg = $("svg", boite), [, , vw, vh] = svg.getAttribute("viewBox").split(" ").map(Number), hn = 7.2, ln = hn * vw / vh; for (const p of $$("path", svg)) { p.setAttribute("fill", "none"); p.setAttribute("stroke", `rgb(${COUL.encre.join(",")})`); p.setAttribute("stroke-width", ".9"); p.setAttribute("stroke-linecap", "round"); p.setAttribute("stroke-linejoin", "round"); } svg.removeAttribute("class");
    const ou = { x: xs[0] + (cols[0] - ln) / 2, y: h + (bloc - hn) / 2, width: ln, height: hn }; if (doc.svg) await doc.svg(svg, ou); else await window.svg2pdf.svg2pdf(svg, doc, ou); } finally { boite.remove(); }
  ecrit(f.titre, xs[1] + 3, h + 3.4, 9.5, COUL.encre, true); ecrit(suite || `${ici.etape.lot ? "Matériaux" : `Étape ${ici.etape.n}`} · ${ici.etape.titre}`, xs[1] + 3, h + 8.8, 7.5, COUL.encre2);
  ecrit("Créé par Hazem Radhouani", xs[2] + 3, h + 3.8, 7.5, COUL.encre2); ecrit(`Édition du ${edition()}`, xs[2] + 3, h + 8.8, 7.5, COUL.encre2);
  ["Chantier", "Date", "Visa"].forEach((t, i) => ecrit(t, xs[3 + i] + 2, h + 1.6, 7, COUL.encre2));
}
let FJ_A4 = false;
async function mettreEnPage(doc, meta, f, sp, COUL, fx, dessins, serre) {
  const M = 14, L = 210 - 2 * M, NIV = NIVEAU;
  const ecrire = (txt, x, yy, { taille = 9.5, gras = false, mono = false, coul = COUL.encre, larg = L } = {}) => {
    doc.setFont(mono ? "PlexMono" : "Plex", gras ? "bold" : "normal"); doc.setFontSize(taille * fx); doc.setTextColor(...coul);
    const l = doc.splitTextToSize(fr(txt), larg); doc.text(l, x, yy, { baseline: "top", lineHeightFactor: 1.3 }); return yy + l.length * taille * fx * 0.3528 * 1.3;
  };
  let y = M;
  y = ecrire(f.titre, M, y, { taille: 17, gras: true }) + .6; doc.setDrawColor(...COUL.encre); doc.setLineWidth(.8); doc.line(M, y, M + L, y); y += 3.4; // le titre posé sur le trait de sol
  y = ecrire(f.pourquoi.t + (!avecSources() && f.pourquoi.doute ? "  (?)" : ""), M, y, { taille: 9.5, coul: COUL.encre2 }) + 2;
  const poser = async (spec, x, yy, larg, k, vue) => { const { svg, fin } = svgPourPdf(spec, k); window.GuideTest.surDessin?.(svg, vue); const vb = svg.getAttribute("viewBox").split(" ").map(Number), h = larg * vb[3] / vb[2];
    try { if (doc.svg) await doc.svg(svg, { x, y: yy, width: larg, height: h }); else await window.svg2pdf.svg2pdf(svg, doc, { x, y: yy, width: larg, height: h }); } finally { fin(); } return h; };
  // Une vue du modèle : larg mm de papier, à une échelle normalisée (1:5, 1:10, 1:20…). Rend sa hauteur et son échelle
  const D = PLANCHES[f.id], PX = 4.25 / fx, poserVue = async (vue, x, yy, larg, haut) => { const o = { claims: G.claims, largeur: larg * PX, hmax: haut * PX, trame: 72 / 25.4, lettres: lettresPdf, fige: true }, paire = vue === "faux" || vue === "juste", z = R.placer(D, vue, o.largeur, { ...o, normes: paire ? 0 : PX });
    return { h: await poser(R.planche(D, vue, { ...o, pose: z, titre: false }), x, yy, larg, undefined, vue), n: z.norme }; };
  if (D) { // les vues côte à côte, leur échelle dessous. La feuille se partage là où les deux vues sont les plus grandes
    const vues = vuesDe(D), e = 6, libre = L - e * (vues.length - 1), haut = (serre || (vues.length === 1 ? 156 : 96)) * fx, o = { claims: G.claims, lettres: lettresPdf, normes: PX, hmax: haut * PX }; // une vue seule prend plus de hauteur
    const parts = vues.length === 2 ? (serre ? [.5] : [.5, .58, .42, .63, .37]).map(a => [a, 1 - a]) : vues.length === 3 ? [[1 / 3, 1 / 3, 1 / 3], ...[.36, .4].flatMap(a => [0, 1, 2].map(i => vues.map((_, j) => i === j ? a : (1 - a) / 2)))] : [vues.map(() => 1 / vues.length)], prix = p => vues.reduce((n, v, i) => { const z = R.placer(D, v, libre * p[i] * PX, o); return n + Math.log(z.k * PX / D.vues[v].u) + (z.manque + z.serre) * 9 + (z.gene >= 600 ? z.gene / 300 : 0) + (z.norme ? 0 : .3) + (z.dl > z.L ? 9 : 0); }, 0);
    const part = parts.map(p => [prix(p), p]).reduce((a, b) => b[0] < a[0] - .01 ? b : a)[1], xs = vues.map((_, i) => M + part.slice(0, i).reduce((n, a) => n + a * libre + e, 0)), r = [];
    for (const [i, v] of vues.entries()) r.push(await poserVue(v, xs[i], y, libre * part[i], haut)); y += Math.max(...r.map(x => x.h)) + 1.5;
    y = Math.max(...vues.map((v, i) => ecrire(D.schema || !r[i].n ? D.vues[v].t : `${D.vues[v].t}, échelle 1:${r[i].n}${D.vues[v].iso ? " sur les trois axes" : ""}`, xs[i], y, { taille: 8.5, larg: libre * part[i] }))) + .6;
    y = ecrire(piedPlanche(D).replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&"), M, y, { taille: 7.5, coul: COUL.encre2 }) + 4;
  } else { // Dessin à gauche, repères à droite
  const lD = 108 * fx, hD = await poser(sp, M, y, lD, 0.62);
  let yR = y + 1;
  const xR = M + lD + 6, lR = L - lD - 6;
  yR = ecrire("Repères", xR, yR, { taille: 10, gras: true, larg: lR }) + 1;
  for (const a of sp.callouts || []) yR = ecrire(`${a.n}  ${a.texte}`, xR, yR, { taille: 9, larg: lR }) + 0.6;
  yR = ecrire(piedDessin(sp).replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&"), xR, yR + 2, { taille: 7.5, coul: COUL.encre2, larg: lR });
  y = Math.max(y + hD, yR) + 5; }
  // Lequel ? : deux colonnes, ce qu'on prend en gras à côté de l'endroit
  if (f.choix?.length) { y = ecrire("Lequel\u00a0?", M, y, { taille: 11, gras: true }) + 1; const lO = 52;
    for (const x of f.choix) { const a = ecrire(x.ou, M, y, { taille: 9, coul: COUL.encre2, larg: lO }), b = ecrire(x.prendre + (!avecSources() && x.doute ? "  (?)" : ""), M + lO + 4, y, { taille: 9, gras: true, larg: L - lO - 4 }), c = x.pourquoi ? ecrire(x.pourquoi, M + lO + 4, b, { taille: 8.5, coul: COUL.encre2, larg: L - lO - 4 }) : b; y = Math.max(a, c) + .9; }
    y += 2; }
  // Règles
  y = ecrire("Règles", M, y, { taille: 11, gras: true }) + 1;
  for (const r of f.regles) {
    const s = r.conflit ? `Conflit ${r.conflit}` : [...new Set(r.c.map(statut))].sort((a, b) => ORDRE_ST.indexOf(a) - ORDRE_ST.indexOf(b)).map(x => NIV[x]).join(", ");
    const y2 = ecrire(`·  ${r.t}${!avecSources() && (r.conflit || r.doute) ? "  (?)" : ""}`, M, y, { taille: 9.5, larg: avecSources() ? L - 46 : L });
    if (avecSources()) ecrire(`${s} · ${r.c.join(", ")}`, M + L - 44, y + 0.4, { taille: 7.5, coul: COUL.encre2, larg: 44 });
    y = y2 + 1.2;
  }
  // Points d'arrêt à cocher
  if (avecSources()) ecrire("Qui vise\u00a0: à préciser au CCTP", M + L - 62, y + 3.8, { taille: 7.5, coul: COUL.encre2, larg: 62 });
  y = ecrire("Points d’arrêt", M, y + 3, { taille: 11, gras: true }) + 1.5;
  for (const a of f.arrets) {
    doc.setDrawColor(...COUL.encre); doc.setLineWidth(0.35); doc.rect(M, y - 0.5 * fx, 3.6 * fx, 3.6 * fx);
    ecrire(`${a.code}   Visé le\u00a0: ...............   Par\u00a0: ......................`, M + L - 62, y + 0.4, { taille: 7.5, coul: COUL.encre2, larg: 62 });
    let y2 = ecrire(a.ordre + (!avecSources() && a.doute ? "  (?)" : ""), M + 6, y, { taille: 9.5, gras: true, larg: L - 72 });
    y2 = ecrire(a.verif + (a.tol ? `  ${a.tol.v} (${avecSources() ? `${NIV[statut(a.tol.c)]}, ${a.tol.c}` : EXEMPLE[statut(a.tol.c)]})` : ""), M + 6, y2 + 0.3, { taille: 8.5, coul: COUL.encre2, larg: L - 6 });
    y = y2 + 2.2;
  }
  // Faux et juste côte à côte, seulement si la place reste : la fiche tient toujours sur une page
  const fj = f.fauxJuste, hFj = l => l * 124 / 180; FJ_A4 = false;
  const lF = (L - 6) / 2, hF = Math.min(62, BAS_A4 - 2 - y - 9 - 8), lisible = v => !R.placer(D, v, lF * PX, { claims: G.claims, hmax: hF * PX, lettres: lettresPdf }).serre; // une paire trop petite pour ses mots ne s'imprime pas
  if (fj && D && !avecSources() && fx === 1 && hF >= 34 && lisible("faux") && lisible("juste")) {
    FJ_A4 = true; const x2 = M + lF + 6; y = ecrire("Faux ou juste", M, y + 3, { taille: 11, gras: true }) + 2;
    const a = await poserVue("faux", M, y, lF, hF), b = await poserVue("juste", x2, y, lF, hF); y += Math.max(a.h, b.h) + 1.5;
    y = Math.max(ecrire(f.planche.faux, M, y, { taille: 9, gras: true, coul: COUL.rouge, larg: lF }), ecrire(f.planche.juste, x2, y, { taille: 9, gras: true, coul: COUL.vert, larg: lF }));
  } else if (fj && !D && !avecSources() && fx === 1 && y + 17 + hFj(58) <= BAS_A4 - 2) {
    FJ_A4 = true; const lF = Math.min(88, (BAS_A4 - 2 - y - 17) * 180 / 124), x2 = M + lF + 6;
    y = ecrire("Faux ou juste", M, y + 3, { taille: 11, gras: true }) + 2;
    for (const [nom, x] of [[fj.faux, M], [fj.juste, x2]]) { await poser(dessins[nom], x, y, lF, 0.5); doc.setDrawColor(...COUL.ligne); doc.setLineWidth(0.2); doc.rect(x, y, lF, hFj(lF)); }
    y += hFj(lF) + 1.5; const yF = ecrire(dessins[fj.faux].titre, M, y, { taille: 9, gras: true, coul: COUL.rouge, larg: lF }), yJ = ecrire(dessins[fj.juste].titre, x2, y, { taille: 9, gras: true, coul: COUL.vert, larg: lF });
    y = Math.max(yF, yJ);
  }
  const avis = "Aide-mémoire\u00a0: la loi, le CCTP et les plans du BET priment";
  if (!avecSources()) { await cartoucheA4(doc, meta, f, COUL, `${avis}${f.regles.some(r => r.conflit || r.doute) || f.arrets.some(a => a.doute) || f.pourquoi.doute || f.choix?.some(x => x.doute) ? " · (?)\u00a0: à vérifier" : ""}`); return y; }
  const lignes = f.claims.map(id => G.claims[id]).filter(Boolean).sort((a, b) => ORDRE_ST.indexOf(a.statut) - ORDRE_ST.indexOf(b.statut))
    .map(c => `${c.id} · ${NIV[c.statut]} · ${c.origine || c.fichier}`);
  // Deux colonnes sous la fiche si elles y tiennent, sinon une deuxième feuille : la fiche ne rétrécit pas pour ses sources
  const lC = (L - 6) / 2, moitie = Math.ceil(lignes.length / 2), pied = `${avis} · «\u202fSelon CCTP\u202f»\u00a0: exemple d’un projet`;
  doc.setFont("Plex", "normal"); doc.setFontSize(7 * fx); const haut = l => l.reduce((h, t) => h + doc.splitTextToSize(fr(String(t)), lC).length * 7 * fx * 0.3528 * 1.3 + 0.3, 0), besoin = 3 + 11 * fx * 0.3528 * 1.3 + Math.max(haut(lignes.slice(0, moitie)), haut(lignes.slice(moitie)));
  const suite = y + besoin > BAS_A4; let bas = y;
  if (suite) { await cartoucheA4(doc, meta, f, COUL, pied); doc.addPage(); y = M; y = ecrire(f.titre, M, y, { taille: 17, gras: true }) + .6; doc.setDrawColor(...COUL.encre); doc.setLineWidth(.8); doc.line(M, y, M + L, y); y += 1.4; }
  let yG = ecrire("Sources", M, y + 2, { taille: 11, gras: true }) + 1, yD = yG;
  lignes.forEach((l, i) => { if (i < moitie) yG = ecrire(l, M, yG, { taille: 7, coul: COUL.encre2, larg: lC }) + 0.3; else yD = ecrire(l, M + lC + 6, yD, { taille: 7, coul: COUL.encre2, larg: lC }) + 0.3; });
  await cartoucheA4(doc, meta, f, COUL, pied, suite ? "Sources de la fiche" : "");
  return Math.max(bas, yG, yD);
}
window.GuideTest = { a4: id => genererA4(id), dessinA4: svgPourPdf, vueA4: async (id, vue, larg) => { const D = await chargerPlanche(id), h = larg * 4.25; return svgPourPdf(R.planche(D, vue, { claims: G.claims, largeur: h, hmax: 96 * 4.25, trame: 72 / 25.4, lettres: lettresPdf, fige: true, titre: false }), 1); }, tout: () => chargerValeurs().then(() => indexPret() && true) };
// Hors de Claude, le guide est un site ordinaire : le navigateur enregistre lui-même le fichier
const enregistrerSurLeWeb = { web: true, save({ filename, data }) {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(data), download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } };
async function brancherDownloads() {
  try { etat.dl = self.claude?.use ? await self.claude.use("downloads") : enregistrerSurLeWeb; } catch (e) { etat.dl = null; }
  const z = $("#zone-a4");
  if (etat.dl && z && !z.firstElementChild) { z.innerHTML = htmlA4(); brancherA4(z, location.hash.slice(1).toLowerCase()); }
}

/* ---------- Atlas : la maison, puis ses dix ouvrages ----------
   Toucher une partie ouvre son ouvrage dans la liste ; ouvrir un ouvrage allume sa partie. Un seul chemin, pas deux listes des mêmes noms. */
const nbFiches = n => `${n} fiche${n > 1 ? "s" : ""}`;
const htmlPli = ({ id, nom, dit, corps, classe = "cartes" }) => `<section class="pli" id="${id}"><h2><button type="button" aria-expanded="false" aria-controls="dans-${id}"><span class="nom">${nom}</span><span class="petit">${dit}</span>${ico("bas", "fin")}</button></h2><div class="${classe}" id="dans-${id}" hidden>${corps}</div></section>`;
function vueAtlas(main) {
  majHaut(); const tout = fichesEnOrdre(), prevues = PHASES().map(p => [p, G.etapes.filter(e => e.phase === p).flatMap(e => e.prevues).length]).filter(x => x[1]);
  main.innerHTML = `${tete({ titre: "Atlas", note: `<span class="ecran">Touchez une partie de la maison, ou son nom.</span>` })}
    <div class="atlas-grille"><div class="atlas-choix"><figure class="planche feuillet coupe" id="coupe-atlas"><div class="zone-dessin feuille"></div></figure></div>
    <div class="atlas-fiches"><div id="grille-atlas">${G.familles.map(x => htmlPli({ id: "famille-" + x.id, nom: esc(x.nom), dit: nbFiches(x.fiches.length), corps: x.fiches.map(id => carteFiche(tout[rangDe(id)].fiche, { avecEtape: true })).join("") })).join("")}</div>
      ${prevues.length ? `<section class="section"><h2>En préparation</h2><ul class="compte-prevu">${prevues.map(([p, n]) => `<li><span>${esc(p)}</span><span class="nb">${nbFiches(n)}</span></li>`).join("")}</ul></section>` : ""}</div></div>`;
  const fig = $("#coupe-atlas"), grille = $("#grille-atlas"), ouvert = () => $('.pli:has([aria-expanded="true"])', grille)?.id.slice(8) || "";
  const viser = id => allumer($("svg", fig), id && piecesOu(p => p.o === id));
  const maison = peindreMaison(fig, G.etapes.length, { apres: () => viser(ouvert()), noms: false }), zone = maison.zone, plis = brancherPlis(grille, () => viser(ouvert()));
  const choisir = id => { const s = document.getElementById("famille-" + id); if (!s) return; plis.ouvrir(s, true); viser(id); const x = G.familles.find(y => y.id === id); annoncer(`${x.nom} : ${nbFiches(x.fiches.length)}.`); window.Mouvement.entrer($(".cartes", s));
    if (getComputedStyle($(".atlas-grille", main)).gridTemplateColumns.split(" ").length < 2 || s.getBoundingClientRect().top > innerHeight * .7 || s.getBoundingClientRect().top < 0) s.scrollIntoView({ block: "start", behavior: bouge() ? "smooth" : "auto" }); }; // sur un téléphone, la liste est sous la maison : on y va
  zone.addEventListener("click", e => { const p = maison.sous(e); if (p) choisir(p.o); });
  if (pointeurFin.matches) { zone.addEventListener("pointermove", e => viser(maison.sous(e)?.o || ouvert())); zone.addEventListener("pointerleave", () => viser(ouvert()));
    for (const s of $$(".pli", grille)) { const b = $("h2 button", s); b.addEventListener("pointerenter", () => viser(s.id.slice(8))); b.addEventListener("pointerleave", () => viser(ouvert())); } }
  brancherInclinaison(grille); poserVignettes(grille); const garde = memo?.pli && document.getElementById(memo.pli); if (garde) { plis.ouvrir(garde, true); viser(ouvert()); }
  if (OUVRAGE_VOULU) { const id = OUVRAGE_VOULU; OUVRAGE_VOULU = null; requestAnimationFrame(() => fig.isConnected && choisir(id)); }
  choisirOuvrage = choisir; auNettoyage(() => { choisirOuvrage = null; });
  photoVue = () => ({ pli: ouvert() && "famille-" + ouvert() });
}
/* Ouvert au bas de l'écran, un groupe monte sous l'en-tête : ce qu'il contient se voit. Ailleurs, il ne bouge pas */
const montrerOuvert = s => { const h = innerHeight / grossi(), y = s.getBoundingClientRect().top / grossi(); if (y > h * .55) s.scrollIntoView({ block: "start", behavior: bouge() ? "smooth" : "auto" }); };
/* Une longue liste se lit par ses titres : chaque groupe est replié, un seul ouvert à la fois */
function brancherPlis(racine, surChange) {
  const boutons = () => $$(".pli > h2 button", racine), contenu = b => document.getElementById(b.getAttribute("aria-controls"));
  const poser = (b, oui) => { b.setAttribute("aria-expanded", String(oui)); contenu(b).hidden = !oui; };
  const ouvrir = (pli, oui, garder) => { const b = $("h2 button", pli); if (oui && !garder) for (const x of boutons()) if (x !== b) poser(x, false); poser(b, oui); };
  for (const b of boutons()) b.addEventListener("click", () => { const oui = b.getAttribute("aria-expanded") !== "true", avant = b.getBoundingClientRect().top; ouvrir(b.closest(".pli"), oui); surChange?.();
    const ecart = b.getBoundingClientRect().top - avant; if (Math.abs(ecart) > 1) scrollBy(0, ecart); // le groupe d'au-dessus s'est refermé : le titre touché ne bouge pas sous le doigt
    if (oui) { window.Mouvement.entrer(contenu(b)); montrerOuvert(b.closest(".pli")); } });
  return { ouvrir };
}

/* ---------- Matériaux : quoi prendre, quoi refuser. Un groupe par corps d'ouvrage, un seul ouvert à la fois ---------- */
function vueMateriaux(main) {
  majHaut();
  main.innerHTML = `${tete({ titre: "Matériaux", note: "Lequel prendre, à quel endroit, et lequel refuser." })}
    <div id="grille-lots">${G.lots.map(l => htmlPli({ id: "lot-" + l.id, nom: esc(l.titre), dit: esc(l.synthese), corps: l.fiches.map(f => carteFiche(f)).join("") })).join("")}</div>`;
  const grille = $("#grille-lots"), plis = brancherPlis(grille), garde = memo?.pli && document.getElementById(memo.pli); if (garde) plis.ouvrir(garde, true);
  poserVignettes(main); brancherInclinaison(grille); photoVue = () => ({ pli: $('.pli:has([aria-expanded="true"])', grille)?.id });
}

/* ---------- Contrôles : ce qui reste à viser, par étape ou par ouvrage ---------- */
function vueControles(main) {
  majHaut();
  const C = (etat.controles ||= { etat: "", ordre: "etapes", q: "" }), tous = tousArrets(), ids = tous.map(a => a.id).join(" "), vise = a => !!etat.visas[a.id];
  const cles = new Map(tous.map(a => [a.id, plier(`${a.code || ""} ${a.ordre} ${a.verif} ${a.fiche.titre}`)]));
  const etapes = dossiers().filter(e => e.fiches.some(f => f.arrets.length)), nomDe = e => e.lot ? `Livraison\u00a0: ${e.titre.toLowerCase()}` : e.titre, motsDe = () => plier(C.q).trim().split(/\s+/).filter(Boolean), dansTexte = a => motsDe().every(w => cles.get(a.id).includes(w)), comptes = () => { const l = tous.filter(dansTexte), n = l.filter(vise).length; return [{ v: "", t: "Tout", n: l.length }, { v: "reste", t: "À viser", n: l.length - n }, { v: "vises", t: "Visés", n }]; };
  main.innerHTML = `${tete({ titre: "Contrôles", note: `<span class="ecran">${consigne()}</span>` })}
    <div class="progression"><p><strong data-compte="${brut(ids)}"></strong></p><div class="barre" aria-hidden="true"><span data-barre="${brut(ids)}"></span></div></div>
    <div class="outils-controles">${window.Tri.html({ nom: "Ranger les points", valeur: C.ordre, classe: "tri-ordre vues", cases: [{ v: "etapes", t: "Par étape" }, { v: "ouvrages", t: "Par ouvrage" }, { v: "metiers", t: "Par métier" }] })}
      <details class="resume filtrer"${C.etat || C.q ? " open" : ""}><summary><span>Filtrer <span class="petit" data-filtre></span></span>${ico("bas", "fin")}</summary><div class="dans">${window.Tri.html({ nom: "Points à montrer", valeur: C.etat, classe: "tri-etat", cases: comptes(), champ: { id: "filtre-controles", nom: "Filtrer les points", valeur: C.q } })}</div></details></div>
    <div id="liste-arrets"></div>
    <section class="section ecran"><h2>Remettre à zéro</h2><p class="discret">Efface toutes les coches de ce chantier.</p><p class="petit" data-stockage></p><div>${htmlEffacer()}</div></section>`;
  const liste = $("#liste-arrets"), deCote = () => getComputedStyle(liste).gridTemplateColumns.split(" ").length > 1; let groupes = [], boutons = [];
  // Un volet par étape ou par ouvrage, rempli à la première ouverture
  const ouvrir = (b, oui, anime) => {
    const c = $("#" + b.getAttribute("aria-controls")), g = groupes.find(x => x.id === b.dataset.etape);
    if (oui && !c.childElementCount) {
      const parFiche = new Map(); for (const a of g.l) parFiche.set(a.fiche, [...(parFiche.get(a.fiche) || []), a]);
      c.innerHTML = [...parFiche].map(([f, l]) => `<div class="groupe-fiche"><a class="vers-fiche" href="#${brut(f.id)}">${esc(f.titre)}${ico("suiv")}</a><ol class="arrets">${l.map(a => htmlArret(a, true)).join("")}</ol></div>`).join("");
      brancherMaintien(c);
    }
    b.setAttribute("aria-expanded", String(oui)); c.hidden = !oui;
    if (oui && anime) window.Mouvement.entrer(c);
  };
  const ouverts = () => boutons.filter(b => b.getAttribute("aria-expanded") === "true"), seule = b => { if (deCote()) for (const x of ouverts()) if (x !== b) ouvrir(x, false); };
  /* Replié, le filtre dit encore ce qu'il cache */
  const direFiltre = () => { $("[data-filtre]", main).textContent = [{ reste: "à viser", vises: "visés" }[C.etat], C.q.trim() && `«\u202f${C.q.trim()}\u202f»`].filter(Boolean).join(", ") || "tous les points"; };
  const livraisons = () => G.lots.map(e => ({ id: e.id, nom: nomDe(e), tout: tous.filter(a => a.etape === e) })), avecFiches = l => l.map(x => ({ id: x.id, nom: x.nom, tout: tous.filter(a => x.fiches.includes(a.fiche.id)) }));
  const garde = a => (!C.etat || vise(a) === (C.etat === "vises")) && dansTexte(a), dire = l => { const n = l.filter(garde).length; return C.etat === "reste" ? `${n} à viser` : `${n} ${C.etat ? "visé" : "point"}${n > 1 ? "s" : ""}`; };
  const peindre = (voulus = []) => {
    const mots = motsDe(), filtre = !!C.etat || mots.length > 0;
    direFiltre(); groupes = (C.ordre === "etapes" ? etapes.map(e => ({ id: e.id, n: e.n, nom: nomDe(e), tout: tous.filter(a => a.etape === e) })) : C.ordre === "metiers" ? avecFiches(G.metiers) : [...avecFiches(G.familles), ...livraisons()]).map(g => ({ ...g, l: g.tout.filter(garde) })).filter(g => g.l.length);
    liste.style.setProperty("--n", groupes.length);
    liste.innerHTML = groupes.map(g => `<section class="volet"><h2><button type="button" aria-expanded="false" aria-controls="volet-${g.id}" data-etape="${g.id}"><span class="nom${g.n ? " numero" : ""}">${g.n ? `<span class="n">${g.n}</span> ` : ""}<span>${esc(g.nom)}</span></span>${filtre ? `<span class="petit" data-trie="${g.id}">${dire(g.tout)}</span>` : `<span class="petit" data-court data-compte="${brut(g.tout.map(a => a.id).join(" "))}"></span>`}${ico("bas", "fin")}</button></h2><div class="contenu" id="volet-${g.id}" hidden></div></section>`).join("") ||
      `<p class="vide-etat"><strong>${mots.length ? `Aucun point pour «\u202f${esc(C.q.trim())}\u202f».` : C.etat === "vises" ? "Aucun point visé pour l’instant." : "Tous les points sont visés."}</strong>${mots.length ? "Essayez un mot plus court." : C.etat === "vises" ? "Ouvrez une étape et maintenez l’octogone d’un point." : "«\u202fVisés\u202f» les garde, avec leur date."}</p>`;
    boutons = $$(".volet button[aria-controls]", liste);
    for (const b of boutons) b.addEventListener("click", () => { const oui = b.getAttribute("aria-expanded") !== "true"; if (oui) seule(b); ouvrir(b, oui, true); if (oui && !deCote()) montrerOuvert(b.closest(".volet")); });
    const total = groupes.reduce((n, g) => n + g.l.length, 0), premiers = mots.length && total <= 12 ? boutons : boutons.filter(b => voulus.includes(b.dataset.etape)); if (!premiers.length && boutons.length && (filtre || deCote())) premiers.push(boutons[0]); // sur un téléphone, la liste s'ouvre repliée : on voit d'abord tous les choix
    (deCote() ? premiers.slice(0, 1) : premiers).forEach(b => ouvrir(b, true, false)); majCompteurs(); return total;
  };
  const etapeVue = () => C.ordre === "etapes" ? [etat.vu] : [];
  const triEtat = window.Tri.brancher($(".tri-etat", main), { surChoix: v => { C.etat = v; annoncer(`${peindre(ouverts().map(b => b.dataset.etape))} points.`); }, surTexte: q => { C.q = q; peindre(); triEtat.compter(comptes()); } });
  window.Tri.brancher($(".tri-ordre", main), { surChoix: v => { C.ordre = v; peindre(etapeVue()); } });
  surCompte = () => { triEtat.compter(comptes()); for (const x of $$("[data-trie]", liste)) x.textContent = dire(groupes.find(g => g.id === x.dataset.trie).tout); }; auNettoyage(() => { surCompte = null; });
  peindre(memo?.volets || etapeVue());
  const recale = () => { const b = ouverts().at(-1); if (b) seule(b); }; addEventListener("resize", recale); auNettoyage(() => removeEventListener("resize", recale));
  photoVue = () => ({ volets: ouverts().map(b => b.dataset.etape) });
  brancherMaintien($("#liste-arrets + .section", main)); majCompteurs(); majStockage();
}
addEventListener("claude:export", e => {
  if (!G) return;
  e.detail.setRows("#liste-arrets", tousArrets().map(a => ({ "Étape": a.etape.lot ? `Matériaux, ${a.etape.titre.toLowerCase()}` : `${a.etape.n}. ${a.etape.titre}`, "Fiche": a.fiche.titre, "Point d’arrêt": a.ordre, "Vérification": a.verif, "Tolérance": a.tol ? a.tol.v : "", "Visa": etat.visas[a.id] ? "Visé le " + dateFr(etat.visas[a.id].le) : "Non visé" })));
});

/* ---------- Outils : une liste, puis un calcul par écran, avec son croquis ---------- */
const outilDe = h => G.outils.find(o => "outil-" + o.id === h);
const saisieDe = o => Object.fromEntries(o.champs.map(c => [c.id, etat.outils[o.id + "-" + c.id] ?? c.defaut ?? ""]));
function vueOutils(main) {
  majHaut();
  main.innerHTML = `${tete({ titre: "Outils", note: "Des calculs simples, dessinés en direct." })}
    ${[...new Set(G.outils.map(o => o.groupe))].map(g => `<section class="section"><h2>${esc(g)}</h2><div class="cartes">${G.outils.filter(o => o.groupe === g).map(o => `<a class="carte" href="#outil-${brut(o.id)}"><span class="vignette" aria-hidden="true" data-croquis="${brut(o.id)}"></span><span class="texte"><h3 class="h3">${esc(o.titre)}</h3><span class="meta">${esc(o.sous)}</span></span></a>`).join("")}</div></section>`).join("")}
    <section class="section"><h2>Parler chantier</h2><div class="cartes"><a class="carte" href="#lexique"><span class="vignette lettres" aria-hidden="true"><bdi class="ar" lang="ar">ياجور</bdi></span><span class="texte"><h3 class="h3">Lexique</h3><span class="meta">${G.darija.length} mots en darija, ${G.vocabulaire.length} en français.</span></span></a></div></section>`;
  for (const v of $$("[data-croquis]", main)) { const sp = Calculs.calculer(G.outils.find(o => o.id === v.dataset.croquis), {}).croquis; if (sp) v.innerHTML = R.dessin(sp, { mini: true, titre: false, k: 360 / 104 }); }
}
function vueOutil(main, o) {
  majHaut("Outils", { lien: "#outils", vers: "Outils" });
  main.innerHTML = `<article class="fiche outil">${tete({ titre: esc(o.titre), note: esc(o.sous) })}
    <div class="col-dessin"><figure class="planche feuillet"><div class="zone-dessin feuille" id="croquis"></div></figure></div>
    <div class="col-texte"><div class="champs">${o.champs.map(c => `<label class="champ" for="${brut(o.id)}-${brut(c.id)}">${esc(c.lib)}<input id="${brut(o.id)}-${brut(c.id)}" data-champ="${brut(c.id)}" inputmode="decimal" autocomplete="off" enterkeyhint="done" value="${brut(saisieDe(o)[c.id])}"></label>`).join("")}</div>
      <div class="mot-outil"><p class="discret" data-vide></p><p class="alerte-outil" data-alerte role="status"></p></div>
      <ul class="resultats-outil">${o.resultats.map(r => `<li><button class="resultat" type="button" data-claims="${brut(r.c.join(" "))}"${o.conflit ? ` data-conflit="${brut(o.conflit)}"` : ""}><span class="val" data-res="${brut(r.id)}">0</span><span class="lib">${esc(r.lib)}</span></button>${avecSources() ? `<span class="puces">${puces(r.c)}</span>` : ""}</li>`).join("")}</ul>
      <p class="petit">${esc(o.note)}</p>
      ${o.fiches?.length ? `<section class="section"><h2>Sur le chantier</h2><ul class="liens-fiches">${o.fiches.map(ficheMeta).filter(Boolean).map(m => `<li><a class="vers-fiche" href="#${brut(m.fiche.id)}">${esc(m.fiche.titre)}${ico("suiv")}</a></li>`).join("")}</ul></section>` : ""}
    </div></article>`;
  const zone = $("#croquis"); let sp = null;
  const calc = () => {
    const r = Calculs.calculer(o, Object.fromEntries($$("input[data-champ]", main).map(i => [i.dataset.champ, i.value])));
    for (const el of $$("[data-res]", main)) el.textContent = r.res?.[el.dataset.res] ?? "…";
    const dit = $("[data-vide]", main); $(".resultats-outil", main).toggleAttribute("data-attente", !!r.vide); if (r.vide) dit.textContent = fr(r.vide); dit.classList.toggle("range", !r.vide); // rangée, la phrase garde sa place : rien ne bouge pendant la saisie
    $("[data-alerte]", main).textContent = fr(r.alerte);
    if (r.croquis) sp = r.croquis; zone.closest("figure").hidden = !sp; if (sp) dessinerDans(zone, sp);
  };
  calc(); observerLargeur(zone, () => sp && dessinerDans(zone, sp));
  $(".champs", main).addEventListener("input", e => { etat.outils[e.target.id] = e.target.value; photo(); calc(); });
}

/* ---------- Remarques : un mot au sujet d'une page, envoyé à l'auteur ----------
   Rien n'est demandé sur la personne. Le texte reste sur l'appareil tant que la boîte n'a pas répondu « reçue », et la même clé repart à chaque essai : une réponse perdue ne fait pas deux remarques.
   Sans adresse de boîte (remarque.json), aucune page n'en parle. */
const GENRES = [["suggestion", "Suggestion", "Dites ce qui manque, ou ce qui serait plus simple."], ["erreur", "Erreur", "Dites ce qui est faux et, si vous l’avez, le texte ou la source qui le montre."], ["commentaire", "Commentaire", "Dites ce qui vous aide, ou ce qui vous gêne."]], SIGNES = 1500;
const cleNeuve = () => [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, "0")).join("");
const pageConnue = h => typeof h === "string" && h !== "remarque" && (h === "accueil" || Object.hasOwn(TITRES, h) || !!etapeDe(h) || !!outilDe(h) || !!ficheMeta(h));
function brouillon() { const b = objet(lsLire("guide-v6-remarque", {})); return { genre: GENRES.some(g => g[0] === b.genre) ? b.genre : "suggestion", texte: typeof b.texte === "string" ? b.texte.slice(0, SIGNES) : "", page: pageConnue(b.page) ? b.page : "", tout: b.tout === true, cle: /^[0-9a-f]{24}$/.test(b.cle) ? b.cle : cleNeuve(), parti: b.parti === true }; }
async function poster(b) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 20000);
  try { // text/plain et sans cookies : le navigateur ne dit pas à Google quel compte est ouvert
    const r = await fetch(G.remarque, { method: "POST", credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", headers: { "content-type": "text/plain;charset=utf-8" }, signal: stop.signal, body: JSON.stringify({ genre: b.genre, page: b.tout || !b.page ? "guide" : b.page, texte: b.texte.trim(), cle: b.cle, edition: G.genere }) });
    return (await r.json()).etat;
  } catch (e) { return "reseau"; } finally { clearTimeout(t); }
}
const REFUS = { pleine: "La boîte est pleine pour le moment\u00a0: réessayez plus tard.", refusee: "La boîte n’a pas accepté ce texte. Raccourcissez-le, puis réessayez.", autre: "L’envoi n’a pas abouti\u00a0: réessayez quand le réseau revient." };
function vueRemarque(main) {
  const b = brouillon(), avant = history.state?.avant; if (!b.texte.trim() || !b.page) { b.page = pageConnue(avant) ? avant : b.page || "accueil"; b.tout = false; } // un texte commencé reste attaché à sa page
  const x = planche(b.page), nom = `${x.num ? x.num + " " : ""}${x.titre}`, garder = () => lsEcrire("guide-v6-remarque", b), retour = { lien: "#" + b.page, vers: x.titre }, gen = () => GENRES.find(g => g[0] === b.genre);
  majHaut(LIVRE, retour);
  main.innerHTML = `${tete({ titre: "Laisser une remarque", note: "Elle arrive à l’auteur du guide, sans votre nom." })}<div class="remarque" role="group" aria-label="Votre remarque">
    <div class="col">${b.page === "accueil" ? "" : `<div class="lot"><h2 class="lib">Sur quoi</h2>${window.Tri.html({ nom: "Sur quoi", valeur: b.tout ? "guide" : "page", classe: "tri-sujet vues", cases: [{ v: "page", t: nom }, { v: "guide", t: "Tout le guide" }] })}</div>`}
      <div class="lot"><h2 class="lib">De quel genre</h2>${window.Tri.html({ nom: "De quel genre", valeur: b.genre, classe: "tri-genre vues", cases: GENRES.map(([v, t]) => ({ v, t })) })}</div></div>
    <div class="col"><div class="lot"><label class="lib" for="texte-remarque">Votre remarque</label><p class="petit" id="aide-remarque">${esc(gen()[2])}</p>
        <textarea id="texte-remarque" dir="auto" rows="6" maxlength="${SIGNES}" aria-describedby="aide-remarque vie-remarque">${esc(b.texte).replace(/[\u00a0\u202f]/g, " ")}</textarea><p class="petit" data-reste hidden></p></div>
      <p class="petit" id="vie-remarque">N’écrivez ni nom, ni téléphone, ni adresse. Le texte passe par Google. Aucune réponse n’est envoyée.</p>
      <div class="lot"><button class="btn primaire" type="button" data-envoyer>Envoyer</button><p class="alerte-outil" data-refus role="status"></p></div></div></div>`; // pas de <form> : la mesure des visites n'a rien à relever ici
  const f = $(".remarque", main), z = $("textarea", f), envoi = $("[data-envoyer]", f), refus = $("[data-refus]", f), reste = $("[data-reste]", f); z.value = b.texte;
  // Modifié après un envoi au sort inconnu : c'est une autre remarque, elle prend une autre clé
  const change = () => { if (b.parti) { b.cle = cleNeuve(); b.parti = false; } garder(); }, compter = () => { const n = SIGNES - z.value.length; reste.hidden = n > 200; reste.textContent = n > 200 ? "" : n ? `Encore ${n} signe${n > 1 ? "s" : ""}.` : "La place est finie."; };
  z.addEventListener("input", () => { b.texte = z.value; refus.textContent = ""; compter(); change(); }); compter();
  if ($(".tri-sujet", f)) window.Tri.brancher($(".tri-sujet", f), { surChoix: v => { b.tout = v === "guide"; change(); } });
  window.Tri.brancher($(".tri-genre", f), { surChoix: v => { b.genre = v; $("#aide-remarque").textContent = gen()[2]; change(); } });
  const occuper = oui => { z.readOnly = oui; $$(".tri", f).forEach(t => { t.inert = oui; }); oui ? envoi.setAttribute("aria-disabled", "true") : envoi.removeAttribute("aria-disabled"); }; // pendant l'envoi, rien ne change
  envoi.addEventListener("click", async () => {
    if (envoi.getAttribute("aria-disabled") === "true") return;
    if (!b.texte.trim()) { refus.textContent = "Écrivez d’abord votre remarque."; z.focus(); return; }
    b.parti = true; const garde = garder(); occuper(true); envoi.textContent = "Envoi…"; refus.textContent = "";
    const etatBoite = await poster(b);
    if (etatBoite === "recue") { try { if (brouillon().cle === b.cle) localStorage.removeItem("guide-v6-remarque"); } catch (x) { /* rien à effacer */ } }
    if (!f.isConnected) return; // on a quitté la page pendant l'envoi : le brouillon dit déjà la vérité
    if (etatBoite !== "recue") { occuper(false); envoi.textContent = "Réessayer"; refus.textContent = `${Object.hasOwn(REFUS, etatBoite) ? REFUS[etatBoite] : REFUS.autre} ${garde ? "Votre texte est gardé ici." : "Copiez votre texte avant de quitter la page."}`; return; }
    main.innerHTML = `<div class="recue">${ico("remarque")}${tete({ titre: "Remarque reçue", note: `Le ${dateFr(Date.now())}. Merci.` })}<p>Une correction n’entre dans le guide qu’une fois vérifiée dans une source.</p>
      <div class="suites"><a class="btn primaire" href="${retour.lien}">Revenir au guide</a><button class="btn" type="button">Écrire une autre remarque</button></div></div>`;
    $(".suites button", main).addEventListener("click", () => { vueRemarque(main); main.focus({ preventScroll: true }); scrollTo(0, 0); }); scrollTo(0, 0); main.focus({ preventScroll: true }); annoncer("Remarque reçue. Merci.");
  });
}

/* ---------- Réglages, sources, lexique ---------- */
const ACCUEIL = { lien: "#parcours", vers: "Parcours" };
function vueReglages(main) {
  majHaut(LIVRE, ACCUEIL);
  const r = etat.reglages, choix = (id, lib, aide, attr, l, v) => `<div class="reglage empile"><span><span id="lib-${id}">${lib}</span>${aide ? `<span class="aide">${aide}</span>` : ""}</span><div class="segment" role="group" aria-labelledby="lib-${id}"><span class="pilule" aria-hidden="true"></span>${l.map(([x, t]) => `<button type="button" ${attr}="${x}" aria-pressed="${x === v}">${t}</button>`).join("")}</div></div>`, inter = (id, lib, aide, on) => `<div class="reglage"><label for="${id}"><span id="lib-${id}">${lib}</span><span class="aide" id="aide-${id}">${aide}</span></label><button class="interrupteur" type="button" role="switch" id="${id}" aria-checked="${on}" aria-labelledby="lib-${id}" aria-describedby="aide-${id}"></button></div>`;
  main.innerHTML = `${tete({ titre: "Réglages", note: "Gardés sur cet appareil." })}<div class="reglages"><div>
    ${inter("r-calme", "Mode calme", "Images fixes, aucun mouvement.", r.calme)}
    ${inter("r-soleil", "Plein soleil", "Contraste maximal, pour lire dehors.", r.soleil)}
    ${inter("r-sources", "Afficher les sources", "Le statut sous chaque règle. Sinon, touchez une règle.", r.sources)}</div><div>
    ${choix("papier", "Papier", "Calque est clair, bleu est sombre. Le plein soleil passe avant.", "data-choix-papier", [["appareil", "Appareil"], ["calque", "Calque"], ["bleu", "Bleu"]], r.papier)}
    ${choix("taille", "Taille du texte", "", "data-taille", [["100", "100 %"], ["115", "115 %"], ["130", "130 %"]], r.taille)}</div>
    <p class="petit" id="hors-ligne" hidden>Guide enregistré sur cet appareil\u00a0: il s’ouvre aussi sans réseau.</p></div>`;
  navigator.serviceWorker?.getRegistration().then(r => { const p = $("#hors-ligne"); if (p && r?.active) p.hidden = false; }).catch(() => {});
  for (const [id, cle] of [["r-calme", "calme"], ["r-soleil", "soleil"], ["r-sources", "sources"]]) $("#" + id).addEventListener("click", e => {
    const b = e.currentTarget, on = b.getAttribute("aria-checked") !== "true"; b.setAttribute("aria-checked", String(on)); etat.reglages[cle] = on; appliquerReglages(); if (cle === "sources") indexer();
  });
  for (const seg of $$(".segment", main)) {
    const pil = $(".pilule", seg); requestAnimationFrame(() => glisser(pil, $('[aria-pressed="true"]', seg), false));
    for (const b of $$("button", seg)) b.addEventListener("click", () => {
      $$("button", seg).forEach(x => x.setAttribute("aria-pressed", String(x === b))); if (b.dataset.taille) etat.reglages.taille = b.dataset.taille; else etat.reglages.papier = b.dataset.choixPapier; appliquerReglages();
      requestAnimationFrame(() => { for (const x of $$(".segment", main)) glisser($(".pilule", x), $('[aria-pressed="true"]', x), x === seg); glisser($("#pilule"), $("#onglets a[aria-current]"), false); });
    });
  }
}
function vueSources(main) {
  majHaut(LIVRE, ACCUEIL); const enTete = note => tete({ titre: "Sources et preuves", note });
  if (!G.conflits) { const ici = courante, m = memo; main.innerHTML = `${enTete("Chaque valeur du guide a sa source.")}<div class="squelette" aria-busy="true"><div class="os ligne"></div><div class="os ligne" style="width:80%"></div><div class="os ligne" style="width:60%"></div></div>`;
    chargerPreuves().then(() => { if (courante !== ici) return; vueSources(main); scrollTo(0, m?.y || 0); }, () => { if (courante === ici) panne(main, "Les sources n’ont pas pu se charger."); }); return; }
  const s = G.statutsRegistre;
  const sens = { T: "Loi, décret ou document officiel tunisien lu. Le mot « obligatoire » n’apparaît que si ce texte l’impose.", C: "CCTP d’un projet lu\u00a0: un exemple, votre CCTP fait foi.", R: "Norme ou guide étranger lu.", M: "Fiche du fabricant lue.", P: "Usage de chantier relevé, sans texte qui l’impose.", U: "Non vérifié\u00a0: montré en gris avec « ? », jamais comme règle." };
  main.innerHTML = `${enTete(`${nombre(G.nbItems, 0)} éléments au registre, avec leur statut, leur source et leur date de lecture.`)}
    <section class="section"><h2>Lire un statut</h2><ul class="liste liste-statuts">${ORDRE_ST.map(k => `<li><span class="puce st-${k}">${NIVEAU[k]}</span><span class="sens">${sens[k]}</span><span class="petit nb-items" data-compte>${nombre(s[k] || 0, 0)} éléments</span></li>`).join("")}</ul>
      <p class="petit">Ordre d’autorité\u00a0: loi tunisienne, puis CCTP ou norme tunisienne, puis BET, fabricant, norme étrangère, usage. Deux sources de même rang\u00a0: les deux sont montrées.</p>
      <p class="petit">F1 à F13\u00a0: notes de chantier de départ, non publiées. Leurs étiquettes\u00a0: [V] vu dans une source, [P] usage, [T] terrain, [C], [U] et [N] à confirmer.</p></section>
    <section class="section"><h2>Mots en darija</h2><p>${nombre(G.darija.length, 0)} mots lus dans des dictionnaires et lexiques du parler tunisien, dont ${nombre(G.darija.filter(m => !m.un).length, 0)} dans deux sources au moins.</p>
      <p class="petit">TUNICO, dictionnaire du parler de Tunis (université de Vienne, licence CC BY-NC-SA 3.0)\u202f; dictionnaire du Peace Corps, 1977\u202f; Derja Ninja\u202f; Wiktionary\u202f; V. Battesti, IRD, 2005\u202f; Tuniscope. Transcription simplifiée pour la lecture.</p></section>
    <section class="section"><h2>Conflits entre sources</h2><ul class="liste">${G.conflits.map(c => `<li id="conflit-${brut(c.id)}"><strong>${esc(c.id)} : ${esc(c.sujet)}</strong><span>${esc(c.regle)}</span><span class="petit">Valeurs en présence\u00a0: ${esc(c.valeurs)}</span><span class="petit">${esc(c.etat)} · mis à jour le ${esc(c.maj.split("-").reverse().join("/"))}</span></li>`).join("")}</ul></section>`;
}
function vueLexique(main) {
  majHaut(LIVRE, ACCUEIL);
  const L = (etat.lexique ||= { vue: "darija", q: "" }), maj = t => t[0].toUpperCase() + t.slice(1), lettre = v => plier(v.t)[0].toUpperCase();
  main.innerHTML = `${tete({ titre: "Lexique", note: "Les mots du chantier, en deux langues." })}
    <div class="outils-lexique">${window.Tri.html({ nom: "Langue du lexique", valeur: L.vue, classe: "tri-langue vues", cases: [{ v: "darija", t: "Darija", n: G.darija.length, attr: ' data-lexique="darija"' }, { v: "francais", t: "Français", n: G.vocabulaire.length, attr: ' data-lexique="francais"' }], champ: { id: "filtre-lexique", nom: "Filtrer les mots", valeur: L.q } })}</div>
    <div id="mots"></div>`;
  chargerLexique();
  const zone = $("#mots", main);
  const cles = { darija: G.darija.map(m => plier(`${m.fr} ${m.la} ${m.ar}`)), francais: G.vocabulaire.map(v => plier(`${v.t} ${v.d.join(" ")}`)) };
  const trouves = k => { const q = plier(L.q).trim().split(/\s+/).filter(Boolean); return (k === "darija" ? G.darija : G.vocabulaire).filter((x, i) => q.every(w => cles[k][i].includes(w))); };
  const garde = memo?.pli; // lu tout de suite : quand les groupes se branchent, la mémoire de la page est déjà rendue
  const peindre = () => {
    const l = trouves(L.vue); queueMicrotask(() => { const plis = brancherPlis(zone); for (const x of $$(".pli", zone)) if (L.q.trim() || $(".mots", x).id === garde) plis.ouvrir(x, true, true); });
    if (!l.length) zone.innerHTML = rien();
    else if (L.vue === "darija") {
      zone.innerHTML = `${[...new Set(l.map(m => m.fam))].map(fam => { const g = new Map(), f = l.filter(x => x.fam === fam); for (const m of f) g.set(m.fr, [...(g.get(m.fr) || []), m]);
        return `${pli(fam, maj(fam), f.length)}<ul class="mots" id="mots-${brut(cleDe(fam))}" hidden>${[...g].map(([fr, ms]) => `<li><span class="fr">${esc(fr)}</span><span class="formes">${ms.map(m => `<button type="button" data-claims="${m.id}">${formes(m)}</button>`).join("")}</span></li>`).join("")}</ul></section>`; }).join("")}
        <div class="petit pied-lexique"><p>Le parler change d’une région à l’autre. <span class="ecran">Touchez un mot pour voir d’où il vient.</span></p><p class="cle-doute"><span class="doute fixe" aria-hidden="true">?</span><span>Une seule source\u00a0: à confirmer sur le chantier.</span></p><p class="paires">${[["3", "ع"], ["7", "ح"], ["9", "ق"]].map(([n, l]) => `<span dir="ltr">${n}\u00a0=\u00a0<bdi class="ar" lang="ar">${l}</bdi></span>`).join("")}</p></div>`;
    } else zone.innerHTML = [...new Set(l.map(lettre))].map(c => `${pli(c, c, l.filter(v => lettre(v) === c).length)}<ul class="mots definitions" id="mots-${brut(cleDe(c))}" hidden>${l.filter(v => lettre(v) === c).map(v => `<li><button type="button" data-mot="${brut(v.t)}"><strong>${esc(v.t)}</strong><span>${v.d.map(esc).join("\u00a0; ")}</span></button></li>`).join("")}</ul></section>`).join("");
  };
  /* Chaque groupe est replié ; un mot cherché ouvre ceux qui le contiennent */
  const cleDe = t => plier(t).replace(/[^a-z0-9]+/g, "-"), pli = (id, nom, n) => `<section class="pli"><h2><button type="button" aria-expanded="false" aria-controls="mots-${brut(cleDe(id))}"><span class="nom">${esc(nom)}</span><span class="petit">${n} mot${n > 1 ? "s" : ""}</span>${ico("bas", "fin")}</button></h2>`;
  const rien = () => `<p class="vide-etat"><strong>Aucun mot pour «\u202f${esc(L.q.trim())}\u202f».</strong>Essayez un mot plus court.</p>`;
  const compterLangues = () => triLangue.compter(["darija", "francais"].map(v => ({ v, n: trouves(v).length })));
  const triLangue = window.Tri.brancher($(".tri-langue", main), { surChoix: v => { L.vue = v; peindre(); }, surTexte: q => { L.q = q; peindre(); compterLangues(); const n = trouves(L.vue).length; annoncer(`${n} mot${n > 1 ? "s" : ""}.`); } });
  peindre(); compterLangues(); photoVue = () => ({ pli: $('[aria-expanded="true"]', zone)?.getAttribute("aria-controls") });
  zone.addEventListener("click", e => {
    const b = e.target.closest("[data-mot]"); if (!b) return;
    const v = G.vocabulaire.find(x => x.t === b.dataset.mot), dj = G.darija.filter(m => m.fr.split(",")[0].trim() === v.t);
    ouvrirFlottant({ titre: v.t, html: `${v.d.map(d => `<p>${esc(d)}</p>`).join("")}${dj.length ? `<p class="petit">En darija\u00a0:</p><div class="mot-grand">${motAr(dj[0])}${motLa(dj[0])}</div>` : ""}<p class="petit">Dans les fiches</p><ul class="menu">${v.f.map(id => `<li><a href="#${id}"><span>${esc(ficheMeta(id).fiche.titre)}</span>${ico("suiv", "fin")}</a></li>`).join("")}</ul>`, depuis: pointDe(e, b), etiquette: "Définition" });
  });
}

/* ---------- Routeur ----------
   Chaque page de l'historique a sa clé ; on se souvient de sa hauteur, de ses volets et de l'étape de son dessin (mémoire de la session). */
const LISTES = { atlas: "Atlas", materiaux: "Matériaux", controles: "Contrôles", outils: "Outils", lexique: "Lexique" }, MEMOIRE = objet(ssLire("guide-v5-memoire", {}));
let courante = { h: null, n: 0 }, memo = null, photoVue = null, vignettesVisibles = null, sensVoulu = null, tour = 0;
const routeDe = () => (location.hash.slice(1) || "accueil").toLowerCase();
const espaceDe = h => ["atlas", "materiaux", "controles", "outils"].includes(h) ? h : h.startsWith("m-") ? "materiaux" : h.startsWith("outil-") ? "outils" : ["accueil", "reglages", "sources", "lexique", "remarque"].includes(h) ? null : "parcours";
const repos = f => (self.requestIdleCallback || (g => setTimeout(g, 200)))(f);
/* La flèche d'une fiche ramène à la liste d'où l'on vient, à sa place ; sinon à son étape */
function retourVers(e) { const o = history.state?.origine, et = o && etapeDe(o); return o && LISTES[o] ? { lien: "#" + o, vers: LISTES[o] } : e.lot && !et ? { lien: "#materiaux", vers: "Matériaux" } : { lien: "#" + (et || e).id.toLowerCase(), vers: (et || e).titre }; }
function memoriser() {
  if (!courante.cle) return; const m = { y: Math.round(scrollY), ...(photoVue?.() || {}) }; MEMOIRE[courante.cle] = m; if (LISTES[courante.h] || /^(parcours|e\d\d)$/.test(courante.h)) MEMOIRE["@" + courante.h] = m;
  const cles = Object.keys(MEMOIRE).filter(k => k[0] !== "@"); for (const k of cles.slice(0, Math.max(0, cles.length - 60))) delete MEMOIRE[k]; ssEcrire("guide-v5-memoire", MEMOIRE);
}
function afficher(main, h) {
  poserPied(h);
  if (h === "accueil") vueAccueil(main);
  else if (h === "atlas") vueAtlas(main);
  else if (h === "materiaux") vueMateriaux(main);
  else if (h === "controles") vueControles(main);
  else if (h === "outils") vueOutils(main);
  else if (outilDe(h)) vueOutil(main, outilDe(h));
  else if (h === "reglages") vueReglages(main);
  else if (h === "sources") vueSources(main);
  else if (h === "lexique") vueLexique(main);
  else if (h === "remarque" && G.remarque) vueRemarque(main);
  else if (/^e\d\d$/.test(h) && etapeDe(h)) vueEtape(main, etapeDe(h));
  else if (ficheMeta(h)) vueFiche(main, h);
  else { vueParcours(main); return "parcours"; } // adresse inconnue : c'est le parcours qui s'affiche
  return h;
}
/* Un chargement qui échoue laisse toujours une sortie */
function panne(main, titre, refaire = () => { sensVoulu = "onglet"; route(); }) {
  main.innerHTML = `<div class="vide-etat"><strong>${esc(titre)}</strong>Vérifiez la connexion, puis réessayez.</div><button class="btn" type="button" data-refaire>Réessayer</button>`; $("[data-refaire]", main).addEventListener("click", refaire); annoncer(titre);
}
function route(initial) {
  if (policesLa && !initial) delete document.documentElement.dataset.polices;
  const main = $("#vue"), h = routeDe(), avant = courante, st = history.state, connue = !!st?.cle, meta = ficheMeta(h), mien = ++tour;
  memoriser(); sensVoulu = initial ? "depart" : connue && !st.couche ? (st.n < avant.n ? "retour" : "avance") : sensVoulu;
  if (!connue) { // page nouvelle : d'où l'on vient décide de la flèche et de l'onglet allumé
    const liste = LISTES[avant.h] || /^(e\d\d|outil-.+)$/.test(avant.h || "") ? avant.h : ficheMeta(avant.h || "") ? history.state?.origine || avant.origine : null;
    history.replaceState({ cle: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), n: avant.n + 1, avant: avant.h, origine: meta ? liste : null }, "");
  }
  const s = history.state, sens = sensVoulu || (meta && ficheMeta(avant.h || "") ? (rangDe(h) > rangDe(avant.h) ? "suivante" : "precedente") : "page"), lu = MEMOIRE[connue ? s.cle : sens === "onglet" || sens === "remonter" ? "@" + h : ""], souvenir = lu ? souvenirSur(lu) : null; sensVoulu = null;
  courante = { h, cle: s.cle, n: s.n, origine: s.origine };
  arreterLecture(); fermerGrande(true); fermerFlottant(true); fermerRecherche(false);
  majOnglets(espaceDe(meta && s.origine && !/^e\d\d$/.test(s.origine) ? s.origine : h));
  const changer = () => {
    nettoyages.forEach(f => f()); nettoyages = []; vie.abort(); vie = new AbortController(); photoVue = vignettesVisibles = montrerPieces = null; memo = souvenir;
    H.dataset.vue = h === "accueil" ? h : meta || h === "parcours" || !(LISTES[h] || espaceDe(h) === null || outilDe(h) || etapeDe(h)) ? "feuille" : "page";
    poserPapier(); const montree = afficher(main, h); memo = null; dispatchEvent(new CustomEvent("guide:page", { detail: montree })); // écouté par mesure.js, sur le site public seulement
    if (initial && !souvenir) return; scrollTo(0, souvenir?.y || 0); if (ARRET_VOULU) montrerArret(ARRET_VOULU); if (PIECE_VOULUE) montrerPieces?.([PIECE_VOULUE]); ARRET_VOULU = PIECE_VOULUE = null; vignettesVisibles?.(); if (!initial) main.focus({ preventScroll: true });
  };
  const partage = id => { const c = $(`.carte[href="#${CSS.escape(id)}"] .vignette`), b = c?.getBoundingClientRect(); return b && b.bottom > 60 && b.top < innerHeight - 70 ? c : null; };
  const grandDessin = () => { const z = $("#zone-dessin"), b = z?.getBoundingClientRect(); return b && b.bottom > 80 && b.top < innerHeight - 100 ? z : null; };
  // Entre la présentation et le Parcours, la maison est la même : elle passe d'une page à l'autre
  const maison = [h, avant.h].sort().join() === "accueil,parcours" ? () => { const z = $("#maison") || $("#coupe .zone-dessin"), b = z?.getBoundingClientRect(); return b && b.bottom > 80 && b.top < innerHeight - 100 ? z : null; } : null;
  const passer = () => { if (mien !== tour) return; const ouvre = meta && !ficheMeta(avant.h || ""), rentre = !meta && ficheMeta(avant.h || "") && (connue || sens === "remonter");
    window.Mouvement.passer({ sens: vueSysteme ? "depart" : maison ? "maison" : sens, main, changer, avant: vueSysteme ? null : maison ? maison : ouvre ? () => partage(h) : rentre ? grandDessin : null, apres: maison ? maison : ouvre ? grandDessin : () => partage(avant.h) }); };
  if (!meta || fichePrete(meta)) passer();
  else { // la fiche vit dans le fichier de son étape : la page précédente reste en place, un squelette prend le relais si le réseau traîne
    const enAttente = () => { majHaut(meta.etape.lot ? "Matériaux" : `Étape ${meta.etape.n}`, retourVers(meta.etape)); H.dataset.vue = "feuille"; poserPapier(); poserPied(h); };
    const t = setTimeout(() => { if (mien !== tour) return; enAttente(); main.innerHTML = squeletteFiche(); scrollTo(0, 0); }, 120);
    chargerFiche(meta).then(() => { clearTimeout(t); passer(); }, () => { clearTimeout(t); if (mien !== tour) return; enAttente(); panne(main, "Cette fiche n’a pas pu se charger."); });
  }
  accorder();
}
let vueSysteme = false; // iOS anime lui-même le retour au bord de l'écran : on n'ajoute rien
addEventListener("popstate", e => { vueSysteme = !!e.hasUAVisualTransition; setTimeout(() => { vueSysteme = false; }, 0); }, true);

/* ---------- Démarrage ---------- */
function brancherCoque() {
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  addEventListener("hashchange", () => route(false)); addEventListener("pagehide", memoriser);
  $('a[href="#vue"]').addEventListener("click", e => { e.preventDefault(); $("#vue").focus(); });
  $("#onglets").addEventListener("click", e => { if (e.target.closest("a")) sensVoulu = "onglet"; });
  // La flèche : un vrai retour quand la page d'avant est celle qu'elle nomme
  $("#retour").addEventListener("click", e => { const h = e.currentTarget.hash.slice(1); if (history.state?.avant === h) { e.preventDefault(); history.back(); } else sensVoulu = "remonter"; });
  // Un lien touché dans une couche prend la place de cette couche dans l'historique : le retour mène à la page, pas à un menu fermé
  document.addEventListener("click", e => {
    const a = e.target.closest('a[href^="#"]:not([data-claims])'); if (!a || !pile.length || e.defaultPrevented || e.ctrlKey || e.metaKey || a.hash === (location.hash || "#accueil")) return;
    e.preventDefault(); const n = history.state?.couche || 0; if (n < 2) return location.replace(a.hash);
    enRetour = true; addEventListener("popstate", () => { enRetour = false; location.replace(a.hash); }, { once: true }); history.go(1 - n);
  });
  // Doigt posé sur une carte : sa fiche commence à se charger
  document.addEventListener("pointerdown", e => { const a = e.target.closest?.('a[href^="#e"],a[href^="#m-"]'), m = a && ficheMeta(a.hash.slice(1)); if (m) chargerFiche(m).catch(() => {}); }, { passive: true });
  // « Filtrer », « Résumé », « Au registre » : le contenu arrive en fondu, comme celui des groupes
  document.addEventListener("click", e => { const d = e.target.closest?.("summary")?.parentElement; if (d && !d.open) requestAnimationFrame(() => { if (d.open) for (const x of d.children) if (x.tagName !== "SUMMARY") window.Mouvement.entrer(x); }); });
  $("#contexte").addEventListener("click", menuEtapes);
  $("#ouvrir-menu").addEventListener("click", menuGeneral);
  $("#ouvrir-recherche").addEventListener("click", e => ouvrirRecherche(!e.detail));
  $("#fermer-recherche").addEventListener("click", () => fermerRecherche(true));
  // Pas de <form> : la mesure des visites y verrait un formulaire et enverrait l'adresse entière de la page. Entrée ouvre la meilleure réponse
  $("#champ-recherche").addEventListener("keydown", e => { if (e.key !== "Enter" || e.isComposing) return; e.preventDefault(); if (e.target.value.trim()) $("#resultats li a")?.click(); });
  $("#champ-recherche").addEventListener("input", e => chercher(e.target.value));
  $("#haut").addEventListener("keydown", e => { if (e.key === "Escape") fermerRecherche(true); else if (e.target.id === "champ-recherche") clavierIndex(e); }); addEventListener("keydown", e => { if (e.key === "Escape" && !e.defaultPrevented && FL) fermerFlottant(); });
  const res = $("#resultats"); res.addEventListener("keydown", e => { if (e.key === "Escape") fermerRecherche(true); else clavierIndex(e); });
  for (const t of ["focusin", "pointerover"]) res.addEventListener(t, e => { if (t === "focusin" || pointeurFin.matches) { const a = e.target.closest?.("[data-apercu]")?.dataset; apercevoir(a?.apercu, a?.piece); } });
  res.addEventListener("click", e => { // avant les liens de la page : on note où l'on veut arriver
    const b = e.target.closest("[data-voir],[data-proche],[data-vers-ouvrage],[data-arret],[data-piece]"); if (!b || e.ctrlKey || e.metaKey) return; const d = b.dataset, la = b.hash && b.hash === location.hash;
    if (d.voir !== undefined) { const de = GROUPE; GROUPE = d.voir; peindreReponses(); res.scrollTop = 0; const la = $(GROUPE ? "[data-voir]" : `[data-voir="${de}"]`, res); la?.focus({ preventScroll: true }); if (!GROUPE) la?.scrollIntoView({ block: "center" }); }
    else if (d.proche) { const c = $("#champ-recherche"); c.value = d.proche; c.focus(); chercher(c.value); }
    else if (d.versOuvrage) { if (la) choisirOuvrage?.(d.versOuvrage); else OUVRAGE_VOULU = d.versOuvrage; }
    else if (la) setTimeout(() => d.piece ? montrerPieces?.([d.piece]) : montrerArret(d.arret), 0); else if (d.piece) PIECE_VOULUE = d.piece; else ARRET_VOULU = d.arret;
  });
  // « / » ou Ctrl+K ouvrent l'index de partout, sans animation
  addEventListener("keydown", e => { const k = e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey) && !e.altKey, barre = e.key === "/" && !e.ctrlKey && !e.metaKey && !e.target.closest?.("input,select,textarea"); if (!k && !barre) return; e.preventDefault(); if (GRANDE) return; fermerFlottant(true); if ($("#haut").classList.contains("cherche")) $("#champ-recherche").select(); else if (H.dataset.vue !== "accueil" && H.dataset.vue !== "charge") ouvrirRecherche(true); });
  // Un lien vers la page déjà ouverte ne change pas l'adresse : on ferme ce qui la couvre et on remonte en haut
  document.addEventListener("click", e => {
    const a = e.target.closest('a[href^="#"]:not([data-claims])'); if (!a || a.hash !== (location.hash || "#accueil")) return;
    e.preventDefault(); fermerFlottant(); fermerRecherche(true); scrollTo({ top: 0, behavior: bouge() ? "smooth" : "auto" });
  });
  // Preuves : toute puce ou cote porteuse de data-claims
  document.addEventListener("click", e => {
    const el = e.target.closest("[data-claims]"); if (!el) return;
    e.preventDefault();
    const depuis = pointDe(e, el);
    if (el.closest("#resultats")) fermerRecherche(false); // la carte prend sa place dans l'historique
    ouvrirPreuves(el.dataset.claims.split(" ").filter(Boolean), depuis, el.dataset.conflit, el.dataset.titre);
  });
  document.addEventListener("keydown", e => {
    const el = e.target; if (!(el instanceof Element) || !el.matches('svg [role="button"]')) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 })); }
  });
  const ro = new ResizeObserver(() => glisser($("#pilule"), $("#onglets a[aria-current]"), false)); ro.observe($("#onglets"));
}
// Polices demandées tout de suite ; le squelette tient la place jusqu'à leur arrivée, 1,5 s au plus.
// Au-delà (réseau faible), la page s'affiche avec les polices de repli et les garde : un titre qui change de police peut changer de nombre de lignes et faire sauter la page.
// Les vraies s'installent à la page suivante, quand tout est redessiné (voir route).
let policesLa = false;
const pause = ms => new Promise(ok => setTimeout(ok, ms)), charger = l => Promise.all(l.map(x => document.fonts.load(x, "Aé0")));
const policesPretes = Promise.race([charger(["600 1rem Archivo", "400 1rem 'IBM Plex Sans'", "600 1rem 'IBM Plex Sans'", "500 1rem 'IBM Plex Sans Condensed'", "600 1rem 'IBM Plex Sans Condensed'", "500 1rem 'Plex Mono IBM'"]).then(() => { policesLa = true; }, () => {}), pause(1500)]).then(() => {
  if (policesLa) return;
  document.documentElement.dataset.polices = "repli";
  return Promise.race([charger(["600 1rem 'Repli titre'", "400 1rem 'Repli texte'", "600 1rem 'Repli texte'", "500 1rem 'Repli étroit'", "600 1rem 'Repli étroit'"]).catch(() => {}), pause(300)]);
});
async function demarrer(d) {
  if (d && d.outils) etat.outils = d.outils;
  appliquerReglages();
  try { const lu = async f => { const r = await fetch("data/" + f); if (!r.ok) throw new Error(String(r.status)); return r.json(); }, [g, m] = await Promise.all([lu("guide.json"), lu("planches/maison.json")]); G = g; G.maison = m; }
  catch (e) { H.dataset.vue = "page"; poserPapier(); panne($("#vue"), "Le guide n’a pas pu se charger.", () => location.reload()); return; }
  await policesPretes;
  G.claims = {}; if (!G.remarque) delete TITRES.remarque; brancherCoque(); if (history.state?.couche) history.replaceState({ ...history.state, couche: 0 }, "");
  route(true); performance.mark("ecran"); // le premier écran est là : le reste peut venir
  Stock.brancher(); brancherDownloads();
  if (!navigator.connection?.saveData) setTimeout(() => repos(() => chargerRecherche().catch(() => {})), 400); // les pages seulement : les valeurs attendent qu'on cherche
  (self.requestIdleCallback || setTimeout)(() => nombre(1.5)); // le premier format de nombre est lent : prêt avant d'ouvrir Outils
}
if (hot && hot.ready) hot.ready(demarrer); else demarrer(hot && hot.data || {});
}
