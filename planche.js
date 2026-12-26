/* La planche (v5) : un dessin monté une fois que l'on fait avancer du doigt, sa réglette, et la planche en grand.
   Dans le dessin, seuls l'opacité et le tracé (stroke-dashoffset) changent. En grand, c'est le cadre HTML qui bouge ;
   le dessin est refait à la bonne échelle quand le geste finit, pour que textes et repères gardent leur taille. */
"use strict";
(() => {
const M = window.Mouvement, borner = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- Avancement : une valeur continue, 2,4 = l'étape 3 construite à 40 % ---------- */
/* Le plus long trait d'un tracé fait de « m x y dx dy… » : le tiret doit le couvrir, sinon il finirait d'un coup */
const plusLong = d => { let long = 0; for (const s of d.split("m")) { const n = s.match(/-?[\d.]+/g) || []; let l = 0; for (let i = 2; i + 1 < n.length; i += 2) l += Math.hypot(n[i], n[i + 1]); long = Math.max(long, l); } return long; };
function monter(svg) {
  // data-p : l'étape où l'élément arrive ; data-q : la dernière où on le voit, il s'en va pendant la suivante
  const pas = new Map(); for (const f of svg.querySelectorAll("[data-p],[data-q]")) { const c = [f.dataset.p || 1, f.dataset.q || 0].join(); pas.has(c) || pas.set(c, { l: [], t: 1, p: +(f.dataset.p || 1), q: +(f.dataset.q || Infinity) }); pas.get(c).l.push(f); }
  return v => {
    for (const p of pas.values()) {
      const t = Math.min(p.p > 1 ? borner(v - (p.p - 1), 0, 1) : 1, 1 - borner(v - p.q, 0, 1)); if (t === p.t) continue; const c = t > 0 && t < 1; p.t = t;
      if (c && !p.lu) { p.lu = true; for (const f of p.l) if (f.matches("path.l")) f.style.setProperty("--long", (plusLong(f.getAttribute("d")) * 1.01).toFixed(1)); } // lu une fois, quand il bouge pour la première fois
      for (const f of p.l) { f.classList.toggle("attend", t === 0); f.classList.toggle("cours", c); if (c) f.style.setProperty("--t", t.toFixed(3)); else f.style.removeProperty("--t"); }
    }
  };
}

/* ---------- Réglette : le doigt construit le dessin, le clavier avance d'une étape ---------- */
let lecture = null;
const arreterLecture = () => { const l = lecture; lecture = null; l?.(); };
function reglette(el, { N, titre, quoi, ico, esc, depart = N, poser, surPas }) {
  const b = n => el.querySelector(`[data-l="${n}"]`), r = el.querySelector("input"), t = el.querySelector(".seq-titre"), lire = b("lire");
  const CONSTRUIRE = 620, REPOS = N > 9 ? 420 : 760;
  let v = depart, cible = depart, dit = 0, raf = 0, ressort = null, tire = false, finDefile = null;
  // Tous les titres partagent la même case : la hauteur est celle du plus long, rien ne bouge en avançant
  t.innerHTML = Array.from({ length: N }, (_, i) => `<span><span class="petit">${i + 1}/${N}</span> ${esc(titre(i + 1))}</span>`).join("");
  const regle = r.parentElement, part = x => { const f = N > 1 ? (x - 1) / (N - 1) : 1; regle.style.setProperty("--part", 100 * f + "%"); regle.style.setProperty("--fait", f); };
  const dire = p => { if (p === dit) return; const avant = dit; dit = p; [...t.children].forEach((x, i) => x.classList.toggle("la", i === p - 1)); r.setAttribute("aria-valuetext", `${p} sur ${N} : ${titre(p)}`); if (avant && tire) M.vibrer(4); surPas?.(p); };
  const montrer = (x, pouce = true) => { v = x; poser(x); dire(borner(Math.round(x), 1, N)); if (pouce) { r.value = x; part(x); } bornes(); };
  const bornes = () => { b("prec").disabled = cible <= 1 && v <= 1; b("suiv").disabled = cible >= N && v >= N; };
  const couper = () => { cancelAnimationFrame(raf); raf = 0; ressort?.arreter(); ressort = null; const f = finDefile; finDefile = null; if (f) { dit = 0; f(); } }; // dit = 0 : la prochaine étape sera annoncée, même si l'ouverture y passait
  const posee = () => { r.step = "1"; r.value = cible; part(cible); montrer(cible, false); bornes(); };
  // Aller à une étape : avancer se regarde, reculer est plus bref
  const aller = (p, anime = true, fin) => {
    couper(); cible = borner(Math.round(p), 1, N); bornes(); r.step = "1"; r.value = cible; part(cible);
    if (!anime || !M.bouge() || cible === v) { montrer(cible, false); return fin?.(); }
    const de = v, d = Math.abs(cible - de), ms = Math.min(1500, CONSTRUIRE * Math.sqrt(d)) * (cible < de ? .5 : 1); let t0 = 0;
    dire(cible);
    const pas = h => { t0 ||= h; const u = Math.min(1, (h - t0) / ms); v = de + (cible - de) * (u < .5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2); if (u < 1) { poser(v); raf = requestAnimationFrame(pas); } else { raf = 0; montrer(cible, false); fin?.(); } };
    raf = requestAnimationFrame(pas);
  };
  /* Défiler d'un trait : l'ouverture de la première visite, la réglette avance avec la maison */
  /* reperes : [part du temps, étape], pour passer vite sur les papiers et laisser monter la structure ; fin : appelée au bout, ou dès que le lecteur prend la main */
  const defiler = (reperes, ms, fin) => {
    couper(); if (!M.bouge()) { posee(); return fin?.(); } t.setAttribute("aria-live", "off"); r.step = "any"; let t0 = 0; montrer(reperes[0][1]);
    finDefile = () => { t.setAttribute("aria-live", "polite"); r.step = "1"; fin?.(); };
    const pas = h => { t0 ||= h; const u = Math.min(1, (h - t0) / ms); if (u >= 1) { raf = 0; posee(); return couper(); } const i = reperes.findIndex(x => x[0] > u), [a, x] = reperes[i - 1], [b, y] = reperes[i]; montrer(x + (y - x) * (u - a) / (b - a)); raf = requestAnimationFrame(pas); };
    raf = requestAnimationFrame(pas);
  };
  const lacher = () => { if (!tire) return; tire = false; cible = borner(Math.round(v), 1, N); t.setAttribute("aria-live", "polite"); if (Math.abs(v - cible) < .001 || !M.bouge()) return posee(); bornes();
    ressort = M.ressort({ de: v, vers: cible, reponse: .26, precision: .004, surPas: x => montrer(borner(x, 1, N)), fin: posee }); };
  r.addEventListener("pointerdown", () => { arreterLecture(); couper(); if (!M.bouge()) return; tire = true; r.step = "any"; r.value = v; t.setAttribute("aria-live", "off"); });
  r.addEventListener("input", () => { arreterLecture(); const x = +r.value; if (tire) { cible = borner(Math.round(x), 1, N); montrer(x); bornes(); } else aller(x); });
  r.addEventListener("change", lacher); for (const e of ["pointerup", "pointercancel"]) r.addEventListener(e, () => setTimeout(lacher, 0));
  const majLire = () => { const joue = !!lecture; lire.innerHTML = ico(joue ? "pause" : "lire"); lire.setAttribute("aria-label", joue ? "Mettre en pause" : quoi); };
  b("prec").addEventListener("click", () => { arreterLecture(); aller(cible - 1); });
  b("suiv").addEventListener("click", () => { arreterLecture(); aller(cible + 1); });
  lire.addEventListener("click", () => {
    if (lecture) return arreterLecture();
    let minuteur = 0; const stop = () => { clearTimeout(minuteur); if (raf) aller(cible); majLire(); };
    lecture = stop;
    const suite = () => { if (lecture !== stop) return; if (cible >= N) return arreterLecture(); minuteur = setTimeout(() => aller(cible + 1, true, suite), M.bouge() ? REPOS : 1700); };
    if (cible >= N) { aller(1, false); suite(); } else aller(cible + 1, true, suite);
    majLire();
  });
  posee();
  return { aller, defiler, pas: () => cible, refaire: () => poser(v), arreter: couper };
}

/* ---------- La planche en grand ---------- */
const ZMAX = 5;
/* sp : dessin ; tracer(k) rend le SVG, ou cadrer(l, h) rend la vue et son tracé pour cette place ; toucher(e, svg) : la pièce sous le doigt ; valeur : avancement ; depuis : l'élément d'où elle grandit ; surFermer : rendu à l'appelant */
function grande({ couche, sp, tracer, valeur, depuis, titre, num, esc, ico, reperes, surFermer, cadrer, toucher, aide }) {
  const el = document.createElement("div"); el.className = "grande-planche"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Planche en grand"); el.tabIndex = -1;
  el.innerHTML = `<div class="gp-fond"></div><div class="gp-scene"><div class="cadre"><div class="gp-papier"></div></div></div>
    <div class="gp-haut"><div class="gp-titre">${num ? `<span class="num val">${num}</span>` : ""}<strong>${esc(titre)}</strong></div><button class="icone" type="button" data-fermer aria-label="Fermer la planche">${ico("fermer")}</button></div>
    <div class="gp-bas"><p class="gp-repere" aria-live="polite">${aide ||= reperes.length ? "Touchez un repère pour lire son nom." : "Écartez deux doigts pour agrandir."}</p>
      <div class="gp-zoom" role="group" aria-label="Taille du dessin"><button class="icone" type="button" data-zoom="moins" aria-label="Réduire">${ico("moins")}</button><button class="icone" type="button" data-zoom="tout" aria-label="Voir tout le dessin">${ico("tout")}</button><button class="icone" type="button" data-zoom="plus" aria-label="Agrandir encore">${ico("plus")}</button></div></div>`;
  couche.append(el);
  const cadre = el.querySelector(".cadre"), papier = el.querySelector(".gp-papier"), scene = el.querySelector(".gp-scene"), fond = el.querySelector(".gp-fond"), nom = el.querySelector(".gp-repere"); let [vx, vy, vw, vh] = sp?.view || [];
  const source = depuis?.querySelector("svg"); if (source) source.style.visibility = "hidden"; // le dessin est ici, il n'est plus sur la page
  let W, H, L0, H0, x = 0, y = 0, z = 1, cuit = 0, cuitA = 0, anim = null, actif = null, ferme = false; // L0 × H0 : dessin entier à l'écran ; cuit : échelle du dessin monté
  const mesurer = () => { W = scene.clientWidth; H = scene.clientHeight; const marge = W < 700 ? 0 : 24; if (cadrer) { let v; ({ view: v, tracer } = cadrer(W - 2 * marge, H - 2 * marge)); [vx, vy, vw, vh] = v; } L0 = Math.min(W - 2 * marge, (H - 2 * marge) * vw / vh); H0 = L0 * vh / vw; };
  const placer = () => { cadre.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${(z / cuit).toFixed(5)})`; };
  /* Refaire le dessin pour l'échelle e. Il se fond sur l'ancien pendant le mouvement : les textes gardent leur taille sans saut visible */
  const cuire = (doux, e = z) => {
    if (cuit === e) return placer(); const vieux = [...cadre.querySelectorAll(".gp-dessin")], neuf = document.createElement("div"), loin = cuit && Math.max(e / cuit, cuit / e) > 1.3; neuf.className = "gp-dessin"; neuf.innerHTML = tracer(vw / (L0 * e)); monter(neuf.firstElementChild)(valeur);
    cadre.style.width = L0 * e + "px"; cadre.style.height = H0 * e + "px"; cuit = e; cuitA = performance.now(); cadre.append(neuf); placer(); marquer();
    const d = M.duree("appui"), jeter = v => v.remove(); if (!doux || !M.bouge()) return vieux.forEach(jeter);
    if (loin) { neuf.classList.add("entre"); for (const v of vieux) v.classList.add("sort"); } // les traits se superposent, les textes non : les anciens s'effacent, puis les neufs arrivent (styles)
    neuf.animate([{ opacity: 0 }, { opacity: 1 }], { duration: d, easing: "ease-out" });
    for (const v of vieux) v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: d, delay: d * .6, easing: "linear", fill: "both" }).finished.then(() => jeter(v), () => jeter(v));
  };
  const marquer = () => { if (toucher) { const s = cadre.querySelector(".gp-dessin:last-child svg"); s?.classList.toggle("choisi", !!actif); for (const x of s?.querySelectorAll(".r[data-o],.nom") || []) x.classList.toggle("on", !!actif && (x.dataset.o || x.dataset.piece) === actif); return; } for (const g of cadre.querySelectorAll(".appel")) g.classList.toggle("on", +g.dataset.n === actif); };
  /* Pendant un pincement, refaire dès que les textes s'écartent trop de leur taille, sans jamais bloquer le doigt */
  const suivreEchelle = () => { const q = z / cuit; if ((q > 1.22 || q < .82) && performance.now() - cuitA > 110) cuire(true); };
  /* Le dessin couvre l'écran quand il le peut, sinon il se centre */
  const limite = (p, taille, place) => taille <= place ? (place - taille) / 2 : borner(p, place - taille, 0);
  const but = (nx, ny, nz) => ({ z: nz, x: limite(nx, L0 * nz, W), y: limite(ny, H0 * nz, H) });
  const couper = () => { anim?.arreter(); anim = null; };
  /* vit : la vitesse du doigt ; sans doigt, celle du mouvement interrompu : deux appuis rapides font une seule course */
  let course = null; const visee = () => anim && course ? course.b : { x, y, z };
  const vers = (b, vit, fin) => {
    const lance = anim && course ? anim.vitesse : 0, avant = course; couper(); const a = { x, y, z }; if (!M.bouge()) { ({ x, y, z } = b); cuire(false); return fin?.(); }
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy); vit ||= lance ? [lance * avant.dx, lance * avant.dy] : [0, 0]; const v0 = d ? (vit[0] * dx + vit[1] * dy) / d / d : lance && dz ? lance * avant.dz / dz : 0;
    if (d < .5 && Math.abs(dz) < .001) { ({ x, y, z } = b); cuire(true); return fin?.(); }
    cuire(true, b.z); // refait tout de suite pour l'arrivée : le fondu se perd dans le mouvement
    course = { b, dx, dy, dz };
    anim = M.ressort({ de: 0, vers: 1, vitesse: borner(v0, -8, 8), reponse: .34, precision: .002, surPas: u => { x = a.x + dx * u; y = a.y + dy * u; z = a.z + dz * u; placer(); }, fin: () => { anim = null; ({ x, y, z } = b); cuire(true); fin?.(); } });
  };
  /* Zoom autour d'un point fixe de l'écran */
  let zVoulu = 1; const autour = (nz, px, py) => { nz = borner(nz, 1, ZMAX); const f = nz / z; return but(px - (px - x) * f, py - (py - y) * f, nz); };
  const bornesZoom = () => { for (const [q, non] of [["moins", zVoulu <= 1.001], ["tout", zVoulu <= 1.001], ["plus", zVoulu >= ZMAX - .001]]) el.querySelector(`[data-zoom="${q}"]`).setAttribute("aria-disabled", String(non)); };
  const zoomer = (nz, px = W / 2, py = H / 2) => { zVoulu = borner(nz, 1, ZMAX); vers(autour(zVoulu, px, py)); bornesZoom(); };

  mesurer(); ({ x, y, z } = but(0, 0, 1)); cuire(false); bornesZoom();
  const rect = () => { const r = depuis?.isConnected && depuis.getBoundingClientRect(); if (!r || r.bottom < 0 || r.top > innerHeight) return null; const s = scene.getBoundingClientRect(), g = M.grossi(), v = depuis.querySelector("svg"), q = (v || depuis).getBoundingClientRect(), b = v?.viewBox.baseVal, u = b?.width ? q.width / b.width : q.width / vw; return `translate(${(q.left + (b?.width ? vx - b.x : 0) * u - s.left) / g}px,${(q.top + (b?.width && cadrer ? vy - b.y : 0) * u - s.top) / g}px) scale(${vw * u / g / (L0 * cuit)})`; }; // la page peut montrer plus large que le dessin : marges, terrain prolongé
  const enVol = oui => el.classList.toggle("en-vol", oui); // entre la page et sa place, la planche est un papier opaque
  const barres = [[el.querySelector(".gp-haut"), "translateY(-100%)"], [el.querySelector(".gp-bas"), "translateY(100%)"]]; // une barre entre et sort entière, par son bord, avec son texte : une feuille passe sur l'autre, jamais deux titres lisibles ensemble, jamais une barre vide
  if (M.bouge()) {
    const de = rect(), o = { duration: M.duree("long"), easing: M.courbe("tiroir") }; if (de) { enVol(true); cadre.animate([{ transform: de }, { transform: cadre.style.transform }], o).finished.then(() => { if (!ferme && !geste?.fermer) enVol(false); }, () => {}); }
    fond.animate([{ opacity: 0 }, { opacity: 1 }], { duration: M.duree("moyen"), easing: "ease-out" }); for (const [b, hors] of barres) b.animate([{ transform: hors }, { transform: "none" }], o);
  }
  const rendre = () => { if (source) source.style.visibility = ""; };
  const fermer = apres => {
    if (ferme) return; ferme = true; enVol(true); couper(); observateur.disconnect(); el.style.pointerEvents = "none"; const fin = () => { el.remove(); rendre(); if (apres) apres(); }; surFermer?.();
    if (!M.bouge()) return fin(); const o = { duration: M.duree("moyen"), easing: M.courbe("tiroir"), fill: "forwards" }, a = rect(), ici = c => getComputedStyle(c).transform; // fermée en pleine ouverture, elle repart d'où on la voit
    (a ? cadre.animate([{ transform: ici(cadre) }, { transform: a }], o) : cadre.animate([{ opacity: 1 }, { opacity: 0 }], o)).finished.then(fin, fin); fond.animate([{ opacity: getComputedStyle(fond).opacity }, { opacity: 0 }], { ...o, easing: "ease-out" }); for (const [b, hors] of barres) b.animate([{ transform: ici(b) }, { transform: hors }], o);
  };

  /* Doigts : un pour déplacer (ou tirer vers le bas pour fermer), deux pour agrandir, deux appuis pour zoomer */
  const doigts = new Map(), vit = M.suivi(); let geste = null, dernierAppui = null, avaler = false, arretee = false;
  const centre = () => { const l = [...doigts.values()]; return l.length < 2 ? { ...l[0], d: 0 } : { x: (l[0].x + l[1].x) / 2, y: (l[0].y + l[1].y) / 2, d: Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) }; };
  const pt = e => { const s = scene.getBoundingClientRect(), g = M.grossi(); return { x: (e.clientX - s.left) / g, y: (e.clientY - s.top) / g }; }, noter = e => { const p = pt(e); vit.noter(p.x, p.y); };
  const armer = () => { const c = centre(); geste = { ...c, x0: x, y0: y, z0: z, bouge: geste?.bouge || false, fermer: false }; };
  const retenir = (v, a, b) => v < a ? a - (a - v) * .35 : v > b ? b + (v - b) * .35 : v; // au bord, le dessin résiste au lieu de buter
  scene.addEventListener("pointerdown", e => { if (e.button) return; if (!doigts.size) arretee = !!anim; couper(); doigts.set(e.pointerId, pt(e)); noter(e); if (doigts.size === 1) { geste = null; avaler = false; } armer(); });
  scene.addEventListener("pointermove", e => {
    if (!doigts.has(e.pointerId) || !geste) return; doigts.set(e.pointerId, pt(e)); noter(e); const c = centre(), dx = c.x - geste.x, dy = c.y - geste.y;
    if (!geste.bouge) { if (doigts.size < 2 && Math.hypot(dx, dy) < 7) return; geste.bouge = avaler = true; geste.fermer = doigts.size < 2 && geste.z0 < 1.02 && dy > Math.abs(dx); if (!geste.fermer) enVol(false); for (const id of doigts.keys()) try { scene.setPointerCapture(id); } catch (x) { /* doigt déjà levé */ } }
    if (geste.fermer) { enVol(true); y = geste.y0 + Math.max(dy, dy * .3); x = geste.x0; fond.style.opacity = borner(1 - dy / 500, .3, 1); return placer(); }
    const nz = doigts.size > 1 && geste.d ? geste.z0 * c.d / geste.d : geste.z0; z = nz < 1 ? 1 - (1 - nz) * .4 : nz > ZMAX ? ZMAX + (nz - ZMAX) * .2 : nz; const f = z / geste.z0, l = L0 * z, h = H0 * z;
    x = c.x - (geste.x - geste.x0) * f; y = c.y - (geste.y - geste.y0) * f; x = l <= W ? retenir(x, (W - l) / 2, (W - l) / 2) : retenir(x, W - l, 0); y = h <= H ? retenir(y, (H - h) / 2, (H - h) / 2) : retenir(y, H - h, 0); placer(); suivreEchelle();
  });
  const lever = e => {
    if (!doigts.delete(e.pointerId) || !geste) return; if (doigts.size) return armer(); const g = geste, [vx, vy] = vit.vitesse(); geste = null;
    if (g.fermer) { if (y - g.y0 > 110 || vy > 700) return demander(); fond.style.opacity = ""; return vers(but(x, y, 1), [vx, vy], () => enVol(false)); }
    if (g.bouge) { zVoulu = borner(z, 1, ZMAX); bornesZoom(); const b = z === zVoulu ? but(x + M.elan(vx), y + M.elan(vy), z) : autour(zVoulu, g.x, g.y); return vers(b, [vx, vy]); }
    const t = performance.now(), p = pt(e); if (arretee) { dernierAppui = null; return vers(Math.abs(z - zVoulu) < .001 ? but(x, y, z) : autour(zVoulu, p.x, p.y), [0, 0], () => enVol(false)); } // un simple appui arrête la planche, puis elle finit sa course
    if (e.target.closest?.(".appel,.cote,.nom")) { dernierAppui = null; return; }
    if (dernierAppui && t - dernierAppui.t < 320 && Math.hypot(p.x - dernierAppui.x, p.y - dernierAppui.y) < 30) { dernierAppui = null; zoomer(z > 1.05 ? 1 : 2.5, p.x, p.y); } else dernierAppui = { t, ...p };
  };
  scene.addEventListener("pointerup", lever); scene.addEventListener("pointercancel", lever);
  scene.addEventListener("click", e => { if (avaler) { avaler = false; e.stopPropagation(); e.preventDefault(); } }, true); // la fin d'un glissement n'est pas un appui
  let fini = 0; scene.addEventListener("wheel", e => { e.preventDefault(); couper(); const p = pt(e); if (e.ctrlKey || Math.abs(e.deltaY) >= 40 && !e.deltaX) ({ x, y, z } = autour(z * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), p.x, p.y)); else ({ x, y, z } = but(x - e.deltaX, y - e.deltaY, z)); zVoulu = z; bornesZoom(); placer(); suivreEchelle(); clearTimeout(fini); fini = setTimeout(() => cuire(true), 140); }, { passive: false });
  if (toucher) scene.addEventListener("click", e => { if (e.target.closest(".cote")) return; const r = toucher(e, cadre.querySelector(".gp-dessin:last-child svg")); actif = r?.id || null; nom.innerHTML = r ? r.html : aide; });
  scene.addEventListener("click", e => { const g = e.target.closest(".appel"); if (!g) return; const c = reperes.find(r => r.n === +g.dataset.n); actif = actif === c.n ? null : c.n; marquer(); nom.innerHTML = actif ? `<span class="pastille">${c.n}</span>${esc(c.texte)}` : "Touchez un repère pour lire son nom."; });
  el.querySelector(".gp-zoom").addEventListener("click", e => { const b = e.target.closest("[data-zoom]"); if (!b) return; const k = b.dataset.zoom; if (k === "tout") zoomer(1); else zoomer(zVoulu * (k === "plus" ? 1.6 : 1 / 1.6)); });
  let demander = () => {}; // la fermeture passe par l'appelant, qui tient l'historique
  el.querySelector("[data-fermer]").addEventListener("click", () => demander());
  el.addEventListener("keydown", e => {
    const p = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    if (e.key === "Escape") { e.preventDefault(); demander(); } else if (e.key === "+" || e.key === "=") zoomer(zVoulu * 1.6); else if (e.key === "-") zoomer(zVoulu / 1.6); else if (e.key === "0") zoomer(1); else if (p) { e.preventDefault(); const o = visee(); vers(but(o.x + p[0], o.y + p[1], o.z)); }
  });
  const observateur = new ResizeObserver(() => { const l = W, h = H; if (scene.clientWidth === l && scene.clientHeight === h) return; couper(); mesurer(); cuit = 0; cadre.replaceChildren(papier); ({ x, y, z } = but(x, y, z)); cuire(false); }); observateur.observe(scene);
  el.focus({ preventScroll: true });
  return { el, fermer, rendre, surDemande: f => { demander = f; } };
}
window.Planche = { monter, reglette, arreterLecture, grande };
})();
