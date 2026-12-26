/* Moteur de dessin du guide (v8). Un seul moteur pour tous les dessins et pour les chiffres tracés des planches.
   Règles : tout est placé par attributs (x, y, points, r), jamais par transform CSS.
   Le style d'une cote vient du statut de sa valeur : T, C, R, M trait plein ; P tirets ; U gris avec « ? ».
   k = unités du dessin par pixel affiché : textes, pastilles, traits et hachures gardent leur taille à l'écran.
   Épaisseurs : sol > ouvrage coupé > second œuvre > partie vue > hachure (jetons --t-* de styles.css).
   Un dessin est monté une seule fois, entier : chaque morceau porte son étape (data-p), planche.js le fait avancer. */
"use strict";
(() => {
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const pts = a => a.map(p => p.map(n => +(+n).toFixed(2)).join(",")).join(" ");
/* Le mot de chaque statut, pour les dessins, les pages et les fiches A4 : écrit ici, une seule fois */
const MOT = { T:"Texte officiel", C:"Selon CCTP", R:"Source étrangère", M:"Selon fabricant", P:"Usage", U:"À vérifier" };
const MATS = ["terre","gravier","beton-proprete","beton-arme","beton","cale","brique","platre","enduit","carrelage","bois","isolant","vide"];
const LIGNES = ["sol","contour","vu","axe","eau","evac","elec","etanch","cordeau","garde","papier","sceau","fissure"];
const TIRETS = new Set(["axe", "cordeau"]); // lignes en tirets : jamais tracées par stroke-dashoffset
const HACHURE = .7; // le plus fin de la gamme, voir --t-hachure
/* Largeur d'un mot dans la police des dessins (Plex Sans Condensed 500), en centièmes du corps, lettres mesurées : un trait de niveau finit avec son mot, pas à peu près */
const CHASSES = Object.fromEntries(" 21a50b54c46d54e50f31g49h53i24j25k50l26m80n53o51p54q54r35s45t33u53v46w72x48y47z44A60B60C57D62E54F52G64H64I38J48K60L47M74N65O64P57Q64R59S54T52U62V57W84X58Y55Z53".match(/\D\d+/g).map(x => [x[0], +x.slice(1)]));
let LETTRES = null; // la feuille A4 n'a pas les lettres étroites de l'écran : elle donne sa propre mesure, en corps
const avecLettres = (l, f) => { const avant = LETTRES; LETTRES = l || avant; try { return f(); } finally { LETTRES = avant; } };
const largeurMot = t => LETTRES ? LETTRES(t) : [...String(t)].reduce((n, c) => n + (CHASSES[c.normalize("NFD")[0]] || 54), 0) / 100;
/* Épaisseur d'une pièce, en unités du dessin : sous 8 px à l'écran, un contour fort la mangerait */
const epaisseur = L => { if (L.rect) return Math.min(L.rect[2], L.rect[3]); let a = 0, p = 0; L.poly.forEach(([x, y], i) => { const [u, v] = L.poly[(i + 1) % L.poly.length]; a += x * v - u * y; p += Math.hypot(u - x, v - y); }); return Math.abs(a) / (p || 1); };
let uid = 0;

const TRAMES = new Set(["terre", "gravier", "beton-proprete", "beton-arme", "beton", "brique", "platre", "enduit", "carrelage", "bois", "isolant"]); // les autres matières restent unies
/* Hachures en pixels d'écran : même densité dans une vignette, une fiche ou la planche en grand. h = épaisseur du trait. */
function motifs(P, k, h, mats){
  const n = v => +(v * k).toFixed(3), w = n(h);
  const d = s => s.replace(/-?\d*\.?\d+/g, v => n(+v));
  const trait = (chemin, coul) => `<path d="${d(chemin)}" fill="none" stroke="var(--${coul})" stroke-width="${w}"/>`;
  const point = (x, y, r, coul) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="var(--${coul})"/>`;
  const rond = (x, y, r, coul) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="none" stroke="var(--${coul})" stroke-width="${w}"/>`;
  const M = { // un trait qui touche le bord d'un carreau est redessiné de l'autre côté : sinon le carreau suivant n'en montre que la moitié
    // Terrain naturel : trois traits d'un côté, trois de l'autre, comme sur une coupe d'architecte
    terre: [32, 32, trait("M3 13 13 3M7 15 15 7M11 17 17 11M19 21 29 31M23 19 31 27M27 17 33 23M-5 17 1 23M27 -15 33 -9", "m-terre-trait")],
    gravier: [13, 13, rond(3.4, 3.4, 2, "m-gravier-trait") + rond(9.6, 9, 2.5, "m-gravier-trait")],
    "beton-proprete": [10, 10, point(2.5, 2.5, .8, "m-prop-trait") + point(7.5, 7.5, .8, "m-prop-trait")],
    "beton-arme": [22, 22, point(4, 5, .9, "m-ba-trait") + point(15, 16, .9, "m-ba-trait") + trait("M13 4 16.4 5.2 14 7.4ZM4 15 6.8 14.4 6 17.2Z", "m-ba-trait")],
    beton: [22, 22, point(5, 6, .9, "m-ba-trait") + trait("M14 13 17.2 14.2 15 16.4Z", "m-ba-trait")],
    brique: [16, 10, trait("M0 0H16M0 10H16M8 0V5M0 5H16M16 5V10M0 5V10", "m-brique-trait")],
    "brique-coupe": [7, 7, trait("M-1 8 8 -1M-1 1 1 -1M6 8 8 6", "m-brique-trait")],
    platre: [7, 7, point(3.5, 3.5, .6, "m-platre-trait")],
    enduit: [6, 6, trait("M-1 7 7 -1M-1 1 1 -1M5 7 7 5", "m-enduit-trait")],
    carrelage: [10, 10, trait("M0 0V10M10 0V10", "m-carrelage-trait")],
    bois: [20, 8, trait("M-1 4.6 0 4C5 1 15 7 20 4L21 3.4", "m-bois-trait")],
    isolant: [12, 10, trait("M-6 5C-4 10 -2 10 0 5C2 0 4 0 6 5S10 10 12 5C14 0 16 0 18 5", "m-isolant-trait")]
  };
  return `<defs>${mats.filter(m => M[m]).map(m => `<pattern id="${P}-${m}" width="${n(M[m][0])}" height="${n(M[m][1])}" patternUnits="userSpaceOnUse">${M[m][2]}</pattern>`).join("")}</defs>`;
}

/* Sur le papier, un navigateur change en image chaque hachure : floue une fois imprimée, et lourde. On les lui donne donc en traits, découpés par la forme.
   Rend de quoi tout remettre après l'impression. */
const NB_ABS = { M: 2, C: 6, S: 4, A: 7, H: 1, V: 1 };
const relatif = d => { // un carreau écrit une fois, que l'on répète partout en ne changeant que son point de départ
  let x = 0, y = 0, X = 0, Y = 0, s = ""; const f = v => +v.toFixed(3);
  for (const [, c, reste] of d.matchAll(/([A-Z])([^A-Z]*)/g)){
    const n = (reste.match(/-?\d*\.?\d+/g) || []).map(Number), g = NB_ABS[c] || 2; if (c === "Z"){ s += "z"; x = X; y = Y; continue; }
    for (let i = 0; i < n.length; i += g){ const a = n.slice(i, i + g), debut = c === "M" && !i;
      if (c === "H"){ s += `h${f(a[0] - x)}`; x = a[0]; continue; } if (c === "V"){ s += `v${f(a[0] - y)}`; y = a[0]; continue; }
      s += (debut ? "m" : c === "M" ? "l" : c.toLowerCase()) + (c === "A" ? [...a.slice(0, 5), f(a[5] - x), f(a[6] - y)] : a.map((v, j) => f(v - (j % 2 ? y : x)))).join(" "); [x, y] = a.slice(-2); if (debut){ X = x; Y = y; } }
  }
  return s;
};
function enTraits(racine){
  const rendre = [];
  for (const svg of racine.querySelectorAll("svg.dessin")){
    const v = svg.viewBox.baseVal, T = {}, lu = (e, a) => e.getAttribute(a);
    for (const p of svg.querySelectorAll("pattern")){ const lots = new Map(); // un seul tracé par encre
      for (const e of p.children){ const r = +lu(e, "r"), cx = +lu(e, "cx"), cy = +lu(e, "cy"), cle = ["fill", "stroke", "stroke-width"].map(a => e.hasAttribute(a) ? ` ${a}="${lu(e, a)}"` : "").join("");
        lots.set(cle, (lots.get(cle) || "") + (r ? `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z` : lu(e, "d"))); }
      T[`url(#${p.id})`] = { l: +lu(p, "width"), h: +lu(p, "height"), lots: [...lots].map(([a, d]) => [a, relatif(d)]) }; }
    for (const e of svg.querySelectorAll(".motif")){ const plein = lu(e, "fill"), t = T[plein], b = t && e.getBBox(); if (!b?.width) continue;
      const [i0, i1] = [Math.max(b.x, v.x) / t.l, Math.min(b.x + b.width, v.x + v.width) / t.l], [j0, j1] = [Math.max(b.y, v.y) / t.h, Math.min(b.y + b.height, v.y + v.height) / t.h], ou = [];
      for (let j = Math.floor(j0); j < j1; j++) for (let i = Math.floor(i0); i < i1; i++) ou.push(`M${+(i * t.l).toFixed(2)} ${+(j * t.h).toFixed(2)}`);
      const id = "t" + (++uid), forme = e.cloneNode(); forme.removeAttribute("class"); forme.removeAttribute("fill"); e.setAttribute("fill", "none");
      e.insertAdjacentHTML("afterend", `<g><clipPath id="${id}">${forme.outerHTML}</clipPath><g clip-path="url(#${id})">${t.lots.map(([a, d]) => `<path${a} d="${ou.map(m => m + d).join("")}"/>`).join("")}</g></g>`);
      const g = e.nextElementSibling; rendre.push(() => { g.remove(); e.setAttribute("fill", plein); }); }
  }
  return () => rendre.forEach(f => f());
}

/* Un nom long en marge passe sur deux lignes de longueur voisine : il n'est jamais coupé par le cadre */
function plier(t){
  if (t.length <= 26) return [t]; const m = t.split(" "); let bon = null;
  for (let i = 1; i < m.length; i++){ if (/^[:;!?»]/.test(m[i])) continue; const a = m.slice(0, i).join(" "), b = m.slice(i).join(" "), c = Math.max(a.length, b.length); if (!bon || c < bon[0]) bon = [c, a, b]; }
  return bon ? bon.slice(1) : [t];
}

/* Statut le plus faible d'un ensemble de valeurs (U < P < M < R < C < T). */
const RANG = { U:0, P:1, M:2, R:3, C:4, T:5 };
function statutMin(ids, claims){
  const l = (Array.isArray(ids) ? ids : [ids]).filter(Boolean);
  if (!l.length) return "U";
  return l.map(i => claims[i]?.statut || "U").sort((a, b) => RANG[a] - RANG[b])[0];
}

/* Hauteurs où une matière touche le bord droit du dessin, réunies quand elles se suivent et qu'elles arrivent ensemble */
function ruptures(couches, [vx, vy, vw, vh]){
  const R = vx + vw - .5, l = [];
  for (const c of couches){ if (c.mat === "vide") continue; const ys = c.rect ? (c.rect[0] + c.rect[2] >= R && c.rect[0] < R ? [c.rect[1], c.rect[1] + c.rect[3]] : []) : (c.poly || []).filter(p => p[0] >= R).map(p => p[1]);
    if (ys.length < 2) continue; const a = Math.max(vy, Math.min(...ys)), b = Math.min(vy + vh, Math.max(...ys)); if (b - a >= 4) l.push([a, b, c.step ?? 1]); }
  const r = []; for (const [a, b, s] of l.sort((p, q) => p[2] - q[2] || p[0] - q[0])){ const d = r.find(x => a <= x[1] + 1 && b >= x[0] - 1); if (d){ if (s === d[2]) { d[0] = Math.min(d[0], a); d[1] = Math.max(d[1], b); } else if (a < d[0] - 1 || b > d[1] + 1) r.push(a < d[0] - 1 ? [a, d[0], s] : [d[1], b, s]); } else r.push([a, b, s]); }
  return r;
}
/* dessin(spec, options) -> chaîne SVG.
   options : claims, large (étiquettes en marge), mini (vignette sans texte), titre, k (unités par pixel), actif (pastille active),
   trame (facteur des hachures, pour le PDF), parEtape (un groupe par étape du chantier), fantome (contours légers de ce qui n'est pas encore construit). */
function dessin(sp, o = {}){
  if (!sp) return "";
  const claims = o.claims || {}, k = o.k > 0 && Number.isFinite(o.k) ? o.k : 1, mini = !!o.mini; // zone pas encore mesurée : échelle neutre plutôt qu'un dessin cassé
  const P = "d" + (++uid);
  const [vx, vy, vw, vh] = sp.view;
  const callouts = sp.callouts || [];
  const G = o.large && !mini && callouts.length ? Math.round(220 * k) : 0;
  const dp = s => !o.parEtape && (s ?? 1) > 1 ? ` data-p="${s}"` : ""; // ce qui est là dès la première étape ne bouge jamais
  const mats = new Set(), fantomes = [], coules = new Map();
  const seaux = new Map(); // étape -> fragments (coupe maîtresse)
  const met = (L, frag) => { const e = typeof L === "string" ? L : L?.e, cle = !o.parEtape || !e ? "" : o.ouvrage && typeof L === "object" ? `${e}|${o.ouvrage(L)}` : e; // une étape, et l'ouvrage dedans quand la maison sert de filtre
    if (!seaux.has(cle)) seaux.set(cle, []); seaux.get(cle).push(frag); };
  const fs = 14 * k, fsc = 13.5 * k;

  // 0. Lignes posées avant les couches (réseau noyé sous un ouvrage)
  const ligne = l => {
    const cls = LIGNES.includes(l.cls) ? l.cls : "vu";
    met(l, `<polyline class="${cls}${TIRETS.has(cls) ? "" : " trait"}"${TIRETS.has(cls) ? "" : ' pathLength="1"'}${dp(l.step)} points="${pts(l.pts)}"/>`);
    if (o.fantome && l.e) fantomes.push(`<polyline points="${pts(l.pts)}"/>`);
  };
  (sp.lines || []).filter(l => l.under).forEach(ligne);
  // 1. Couches de matériaux (rect ou polygone)
  const couches = [...(sp.layers || []).filter(l => l.under), ...(sp.layers || []).filter(l => !l.under)];
  for (const L of couches){
    const mat = MATS.includes(L.mat) ? L.mat : "vide"; mats.add(mat);
    const forme = L.poly ? (c, extra = "") => `<polygon class="${c}" points="${pts(L.poly)}"${extra}/>`
      : (c, extra = "") => { const [x, y, w, h] = L.rect; return `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}"${extra}/>`; };
    const motif = mini || !TRAMES.has(mat) || L.uni ? "" : forme("motif", ` fill="url(#${P}-${mat})"`);
    const contour = L.sansContour ? "" : forme("contour trait", ` pathLength="1"`);
    if (o.parEtape && mat === "beton-arme" && L.e){ // coulé dans la même étape : un seul contour autour de l'ensemble, le remplissage couvre les joints intérieurs
      const s = coules.get(L.e) || coules.set(L.e, { c: [], f: [] }).get(L.e); if (!s.c.length) met(L, { joint: s });
      s.c.push(contour); s.f.push(forme("fond") + motif);
    } else met(L, `<g class="couche m-${mat}${epaisseur(L) < 8 * k ? " mince" : ""}"${dp(L.step)}>${forme("fond")}${motif}${contour}</g>`);
    if (o.fantome && L.e && !L.sansContour) fantomes.push(L.poly ? `<polygon points="${pts(L.poly)}"/>` : `<rect x="${L.rect[0]}" y="${L.rect[1]}" width="${L.rect[2]}" height="${L.rect[3]}"/>`);
  }
  // 2. Lignes (sol, réseaux, axes...)
  (sp.lines || []).filter(l => !l.under).forEach(ligne);
  // 3. Formes libres (chemins déjà validés par la construction)
  for (const f of sp.formes || []){
    const cls = LIGNES.includes(f.cls) ? f.cls : "vu";
    const libre = f.plein || TIRETS.has(cls);
    met(f, `<path class="${cls}${f.plein ? " plein" : libre ? "" : " trait"}"${libre ? "" : ' pathLength="1"'}${dp(f.step)} d="${esc(f.d)}"/>`);
  }
  // 4. Aciers
  for (const b of sp.bars || []){
    if (b.kind === "line") met(b.e, `<polyline class="acier trait${b.fin ? " fin" : ""}" pathLength="1"${dp(b.step)} points="${pts(b.pts)}"/>`);
    else { const c = []; for (let x = b.x0; x <= b.x1 + .01; x += b.pas) c.push(`<circle class="acier-sec" cx="${+x.toFixed(2)}" cy="${b.y}" r="${b.r}"/>`); met(b.e, `<g class="sections"${dp(b.step)}>${c.join("")}</g>`); }
  }
  // 4 bis. Ligne de rupture : la matière continue au delà du dessin, là où commence la légende
  if (G) for (const [y1, y2, step] of ruptures(couches, sp.view)){
    const h = y2 - y1, a = Math.min(4 * k, h / 6), x = vx + vw - a, m = (y1 + y2) / 2, d = y1 > vy + .5 ? 5 * k : 0, f = y2 < vy + vh - .5 ? 5 * k : 0, n = v => +v.toFixed(2);
    const zig = `V${n(m - 1.5 * a)}l${n(a)} ${n(.75 * a)}l${n(-2 * a)} ${n(1.5 * a)}l${n(a)} ${n(.75 * a)}V`;
    met(null, `<g class="rupture"${dp(step)} aria-hidden="true"><path class="cache" d="M${n(x)} ${n(y1 - (d && 3 * k))}${zig}${n(y2 + (f && 3 * k))}H${n(vx + vw + 1 * k)}V${n(y1 - (d && 3 * k))}z"/><path class="zig" d="M${n(x)} ${n(y1 - d)}${zig}${n(y2 + f)}"/></g>`);
  }
  if (!mini){
    // 5 a. Niveaux nommés, sans altitude puisque la coupe est sans échelle
    // Les niveaux nomment la maison ; quand elle sert de filtre, ce sont les ouvrages qu'on nomme, à côté
    for (const n of o.ouvrage ? [] : sp.noms || []) met(n, `<g class="niveau" aria-hidden="true"><text class="halo" x="${n.x}" y="${+(n.y + 13.5 * k).toFixed(2)}" text-anchor="middle">${esc(n.t)}</text></g>`);
    for (const n of o.ouvrage ? [] : sp.niveaux || []) { const l = (largeurMot(n.t) * 13.5 + 11) * k, y = v => +(n.y - v * k).toFixed(2);
      met(n, `<g class="niveau"${dp(n.step)} aria-hidden="true">${n.enTerre ? "" : `<rect class="cache" x="${n.x - 4 * k}" y="${y(24)}" width="${+(l + 6 * k).toFixed(2)}" height="${+(16.5 * k).toFixed(2)}"/>`}<path d="M${n.x - 6 * k} ${n.y}H${n.x + 6 * k}M${n.x} ${n.y}L${n.x - 5 * k} ${y(7)}H${n.x + l}M${n.x} ${n.y}L${n.x + 5 * k} ${y(7)}"/><path class="plein" d="M${n.x} ${n.y}V${y(7)}H${n.x + 5 * k}z"/><text class="halo" x="${n.x + 9 * k}" y="${y(11)}">${esc(n.t)}</text></g>`); }
    // 5. Cotes : style dérivé du statut de la valeur
    for (const d of sp.dims || []){
      const c = claims[d.claim]; if (!c) continue;
      const st = c.statut, brut = d.v ?? c.valeur, txt = brut + (st === "U" && !/\?\s*$/.test(brut) ? " ?" : "");
      // Nom lu à voix haute : le début de l'item, ou son sujet quand ce début porte la valeur d'autre chose
      const tete = c.texte.split(/[.;:]/)[0], nb = s => String(s).match(/\d+(?:,\d+)?/g) || [], ailleurs = c.theme && nb(tete).some(v => !nb(txt).includes(v));
      const lib = `${ailleurs ? c.theme.replace(/\s*\([^)]*\)/g, "") : tete} : ${txt}, ${MOT[st]}`;
      let corps, tx, ty, anc;
      if (d.y !== undefined){ // cote horizontale
        const y = d.y, x1 = d.a[0], x2 = d.b[0];
        const ext = (d.a[1] !== y) ? `<line x1="${x1}" y1="${d.a[1]}" x2="${x1}" y2="${y + (y > d.a[1] ? 4 : -4) * k}"/><line x1="${x2}" y1="${d.b[1]}" x2="${x2}" y2="${y + (y > d.b[1] ? 4 : -4) * k}"/>` : "";
        tx = d.t ? d.t[0] : (x1 + x2) / 2; ty = d.t ? d.t[1] : y - 7 * k; anc = d.anchor || "middle";
        corps = `${ext}<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}"/><path d="M${x1 - 4 * k} ${y + 4 * k} L${x1 + 4 * k} ${y - 4 * k} M${x2 - 4 * k} ${y + 4 * k} L${x2 + 4 * k} ${y - 4 * k}"/>`;
      } else {
        const x = d.x, y1 = d.a[1], y2 = d.b[1], ym = (y1 + y2) / 2;
        const ext = (d.a[0] !== x) ? `<line x1="${d.a[0]}" y1="${y1}" x2="${x + (x > d.a[0] ? 4 : -4) * k}" y2="${y1}"/><line x1="${d.b[0]}" y1="${y2}" x2="${x + (x > d.b[0] ? 4 : -4) * k}" y2="${y2}"/>` : "";
        let fil = "";
        if (d.t){ [tx, ty] = d.t; anc = d.anchor || "middle"; fil = `<path d="M${x} ${ty + 5 * k} L${x} ${Math.min(y1, y2) - 2 * k}"/>`; }
        else if (d.side === "left"){ tx = x - 9 * k; ty = ym + 5 * k; anc = "end"; }
        else { tx = x + 9 * k; ty = ym + 5 * k; anc = "start"; }
        corps = `${ext}<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}"/><path d="M${x - 4 * k} ${y1 + 4 * k} L${x + 4 * k} ${y1 - 4 * k} M${x - 4 * k} ${y2 + 4 * k} L${x + 4 * k} ${y2 - 4 * k}"/>${fil}`;
      }
      // Plaque : largeur exacte (chasse fixe 0,6 em, mots resserrés de 0,3 em)
      const esp = (txt.match(/ /g) || []).length, lt = (txt.length * 8.4 - esp * 4.2) * k, lw = lt + 10 * k, zh = 44 * k;
      const zx = (anc === "end" ? tx - lt : anc === "middle" ? tx - lt / 2 : tx) - 5 * k;
      const tous = [d.claim, ...(d.aussi || [])].join(" ");
      met(d.e, `<g class="cote st-${st}"${dp(d.step)} role="button" tabindex="0" data-claims="${esc(tous)}" data-titre="${esc(txt)}" aria-label="${esc(lib)}">
        ${corps}<rect class="plaque" x="${zx}" y="${ty - 15 * k}" width="${lw}" height="${20 * k}" rx="${2 * k}"/>
        <rect class="zone" x="${zx - Math.max(0, 44 * k - lw) / 2}" y="${ty - zh / 2 - 4 * k}" width="${Math.max(lw, 44 * k)}" height="${zh}" rx="${2 * k}"/><text x="${tx}" y="${ty}" text-anchor="${anc}">${esc(txt)}</text></g>`);
    }
    // 6. Pastilles : numérotées sur téléphone, étiquettes en marge en large
    if (G){
      const tri = callouts.map(a => a.atL ? { ...a, at: a.atL } : a).sort((a, b) => a.at[1] - b.at[1]), ECART = 40 * k, haut = vy + 24 * k, bas = vy + vh - 20 * k;
      const ys = []; tri.forEach((a, i) => ys.push(Math.max(a.at[1], i ? ys[i - 1] + ECART : haut)));
      for (let i = ys.length - 1; i >= 0; i--) ys[i] = Math.min(ys[i], i < ys.length - 1 ? ys[i + 1] - ECART : bas);
      for (let i = 0; i < ys.length; i++) ys[i] = Math.max(ys[i], i ? ys[i - 1] + ECART : haut);
      tri.forEach((a, i) => { const ly = ys[i], lx = vx + vw + 26 * k;
        met(a.e, `<g class="appel${o.actif === a.n ? " on" : ""}" data-n="${a.n}"${dp(a.step)} role="button" tabindex="0" aria-label="Repère ${a.n} : ${esc(a.texte)}">
          <rect class="zone" x="${vx + vw + 6 * k}" y="${ly - 22 * k}" width="${G - 8 * k}" height="${44 * k}"/>
          <polyline class="fil" points="${a.at[0]},${a.at[1]} ${vx + vw + 4 * k},${ly} ${lx - 13 * k},${ly}"/><circle class="pied" cx="${a.at[0]}" cy="${a.at[1]}" r="${2.6 * k}"/>
          <circle class="rond" cx="${lx}" cy="${ly}" r="${12 * k}"/><text class="chiffre" x="${lx}" y="${ly + 5 * k}">${a.n}</text>
          <text class="etiq" x="${lx + 20 * k}" y="${ly + 5 * k}">${plier(a.texte).map((t, i, l) => l.length < 2 ? esc(t) : `<tspan x="${lx + 20 * k}" y="${ly + (i ? 12.5 : -3) * k}">${esc(t)}${i ? "" : " "}</tspan>`).join("")}</text></g>`); });
    } else {
      for (const a of callouts){ const [px, py] = a.p || a.at;
        met(a.e, `<g class="appel${o.actif === a.n ? " on" : ""}" data-n="${a.n}"${dp(a.step)} role="button" tabindex="0" aria-label="Repère ${a.n} : ${esc(a.texte)}">
          <circle class="zone" cx="${px}" cy="${py}" r="${22 * k}"/>
          <line class="fil" x1="${px}" y1="${py}" x2="${a.at[0]}" y2="${a.at[1]}"/><circle class="pied" cx="${a.at[0]}" cy="${a.at[1]}" r="${2.6 * k}"/>
          <circle class="halo-pastille" cx="${px}" cy="${py}" r="${17 * k}"/>
          <circle class="rond" cx="${px}" cy="${py}" r="${12 * k}"/><text class="chiffre" x="${px}" y="${py + 5 * k}">${a.n}</text></g>`); }
    }
    // 7. Étiquettes courtes dans le dessin (rares : faux / juste)
    for (const t of sp.etiquettes || []){
      met(t.e, `<text class="etiq-dessin halo${t.ton ? " " + t.ton : ""}${t.doute ? " doute" : ""}"${dp(t.step)} x="${t.at[0]}" y="${t.at[1]}" text-anchor="${t.anchor || "middle"}">${esc(t.t)}${t.doute ? "\u202f?" : ""}</text>`);
    }
    // 8. Faute : cercle rouge qui pulse une fois (opacité seule)
    if (sp.faute){ const f = sp.faute, tt = f.t || [f.at[0], f.at[1] - f.r - 8 * k];
      // Fil : du bord du cercle au bord du mot, sans traverser ni l'un ni l'autre
      const demi = f.texte.length * 3.7 * k + 4 * k, cy = tt[1] - 4.5 * k, hb = 11 * k, dx = tt[0] - f.at[0], dy = cy - f.at[1];
      const vert = Math.abs(dy) > f.r + hb, bx = vert ? tt[0] : tt[0] - Math.sign(dx || 1) * demi, by = vert ? cy - Math.sign(dy) * hb : cy;
      const ux = bx - f.at[0], uy = by - f.at[1], n = Math.hypot(ux, uy) || 1;
      const fil = f.t && n > f.r + 2 * k ? `<line class="faute-fil" x1="${(f.at[0] + ux / n * f.r).toFixed(1)}" y1="${(f.at[1] + uy / n * f.r).toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}"/>` : "";
      met("", `<g class="faute-g"${dp(f.step)}><circle class="faute pulse" cx="${f.at[0]}" cy="${f.at[1]}" r="${f.r}"/>${fil}<text class="faute-txt halo" x="${tt[0]}" y="${tt[1]}" text-anchor="middle">${esc(f.texte)}</text></g>`);
    }
  }
  // Assemblage : en coupe maîtresse, un groupe par étape, dans l'ordre du chantier
  let corps = "";
  const cles = [...seaux.keys()].sort();
  for (const cle of cles){
    const frag = seaux.get(cle).map(x => x.joint ? `<g class="couche m-beton-arme joint">${x.joint.c.join("")}${x.joint.f.join("")}</g>` : x).join("");
    const [et, ouv] = cle.split("|");
    corps += cle ? `<g class="et" data-etape="${esc(et)}"${ouv ? ` data-ouvrage="${esc(ouv)}"` : ""} data-p="${parseInt(cle.slice(1), 10) || 1}">${frag}</g>` : frag + (fantomes.length ? `<g class="fantome">${fantomes.join("")}</g>` : "");
  }
  const t = o.titre !== false ? `<title id="${P}-t">${esc(sp.titre)}</title>` : "";
  const role = mini ? "" : (corps.includes('role="button"') ? 'role="group"' : 'role="img"');
  const aria = o.titre !== false ? `aria-labelledby="${P}-t"` : 'aria-hidden="true" focusable="false"';
  return `<svg class="dessin${sp.type === "detail" ? " detail" : sp.type === "coupe" ? " coupe-maitresse" : ""}${mini ? " mini" : ""}" viewBox="${vx} ${vy} ${vw + G} ${vh}" ${role} ${aria} data-dessin="${esc(sp.id || "")}" style="--k:${+k.toFixed(4)}">${t}${motifs(P, k * (o.trame || 1), HACHURE * (sp.type === "coupe" ? .8 : 1), mini ? [] : [...mats])}${corps}</svg>`;
}

/* Chiffres tracés d'un seul trait, comme au normographe : numéro de planche en tête, au cartouche et sur la fiche A4. Grille de 6 sur 10. */
const TRACES = { 0: ["M0 3a3 3 0 0 1 6 0v4a3 3 0 0 1-6 0z", 8], 1: ["M1 2.4 3.6 0V10", 6.4], 2: ["M0 2.8A3 2.8 0 0 1 6 3C6 5.4 0 7 0 10H6", 8], 3: ["M.2 1.9A2.9 2.4 0 1 1 3 4.7A3 2.65 0 1 1 0 7.9", 8], 4: ["M4.4 10V0L0 7H6", 8],
  5: ["M5.4 0H.9L.4 4.5A3.1 3 0 1 1 0 8.4", 8], 6: ["M4.8 0C1.8 1.6 0 4 0 7A3 3 0 1 0 6 7A3 3 0 0 0 0 7", 8], 7: ["M0 0H6L2 10", 8], 8: ["M3 4.6A2.5 2.3 0 1 1 3 0A2.5 2.3 0 1 1 3 4.6A3 2.7 0 1 1 3 10A3 2.7 0 1 1 3 4.6", 8], 9: ["M1.2 10C4.2 8.4 6 6 6 3A3 3 0 1 0 0 3A3 3 0 0 0 6 3", 8], ".": ["M.3 9.9h.01", 2.4], M: ["M0 10V0L4 6.4L8 0V10", 10] };
const NB_ARGS = { M: 2, L: 2, C: 6, A: 7, H: 1, V: 1 };
const decaler = (d, dx, dy) => d.replace(/([A-Za-z])([^A-Za-z]*)/g, (_, c, reste) => { const n = (reste.match(/-?\d*\.?\d+/g) || []).map(Number), g = NB_ARGS[c]; // les commandes relatives ne bougent pas
  return c + n.map((v, i) => { const j = i % (g || 1), enX = c === "H" || (c === "A" ? j === 5 : c !== "V" && j % 2 === 0), enY = c === "V" || (c === "A" ? j === 6 : c !== "H" && j % 2 === 1); return +(v + (g ? enX ? dx : enY ? dy : 0 : 0)).toFixed(2); }).join(" "); });
function chiffres(t){
  let x = .8, d = ""; for (const c of String(t)){ const [chemin, chasse] = TRACES[c] || ["", 4]; if (chemin) d += `<path d="${decaler(chemin, x, .8)}"/>`; x += chasse; }
  return `<svg class="signe chiffres" viewBox="0 0 ${+(x - 1.2).toFixed(2)} 11.6" style="aspect-ratio:${+(x - 1.2).toFixed(2)}/11.6" aria-hidden="true" focusable="false">${d}</svg>`;
}

/* ---------- Dessins tirés du modèle (modele/, app/tools/blender/) ----------
   Une vue est en unités entières ; k = unités par pixel affiché. Ordre : matières, hachures des parties coupées, tons, ombre, traits, cotes, noms.
   Les noms sont posés ici, dans le vide autour de l'ouvrage, à la largeur réelle de l'écran : jamais l'un sur l'autre, sans fils croisés. */
const HACHES = { terre:"terre", gravier:"gravier", tout:"gravier", "beton-proprete":"beton-proprete", "beton-arme":"beton-arme", beton:"beton", brique:"brique-coupe", platre:"platre", enduit:"enduit", mortier:"enduit", carrelage:"carrelage", bois:"bois", isolant:"isolant" };
const COUPURE = 16; // au delà, un nom passe sur deux lignes si cela l'aide à se loger
const CORPS = 13.5, INTER = 16, TRAVERSE = 1.2, GRAS = 1.06; // un titre (graisse 600) prend un peu plus de place
function lignesDe(t){
  if (t.length <= COUPURE) return [[t]];
  const m = t.split(" "); let bon = null;
  for (let i = 1; i < m.length; i++){ if (/^[:;!?»]/.test(m[i]) || /^(de|du|des|le|la|les|l|d|en|à|au|aux|un|une|et|sur|sous|par|«)$/i.test(m[i - 1])) continue; const a = m.slice(0, i).join(" "), b = m.slice(i).join(" "), c = Math.max(largeurMot(a), largeurMot(b)); if (!bon || c < bon[0]) bon = [c, [a, b]]; }
  return bon ? [[t], bon[1]] : [[t]];
}
/* Ces quatre mesures servent des millions de fois par dessin : aucune n'y crée de tableau */
const cote2 = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
const croise = (a, b, c, d) => cote2(a, b, c) !== cote2(a, b, d) && cote2(c, d, a) !== cote2(c, d, b);
const coupeBoite = (ax, ay, bx, by, x, y, X, Y) => { // un segment touche-t-il un rectangle
  if ((ax < x && bx < x) || (ax > X && bx > X) || (ay < y && by < y) || (ay > Y && by > Y)) return false;
  let t0 = 0, t1 = 1, d = bx - ax; if (Math.abs(d) < 1e-9){ if (ax < x || ax > X) return false; } else { const u = (x - ax) / d, v = (X - ax) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); if (t0 > t1) return false; }
  d = by - ay; if (Math.abs(d) < 1e-9) return ay >= y && ay <= Y; const u = (y - ay) / d, v = (Y - ay) / d; return Math.max(t0, Math.min(u, v)) <= Math.min(t1, Math.max(u, v)); };
const coupeRect = (a, b, r) => coupeBoite(a[0], a[1], b[0], b[1], r[0], r[1], r[0] + r[2], r[1] + r[3]);
const heurte = (a, b, m = 0) => a[0] < b[0] + b[2] + m && b[0] < a[0] + a[2] + m && a[1] < b[1] + b[3] + m && b[1] < a[1] + a[3] + m;
const REGLES_ECHELLE = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000]; // mm

/* Une cote et un mot du dessin, en pixels, à k unités par pixel */
const coteEn = (c, claims) => { const st = claims[c.claim]?.statut || "U"; return { ...c, st, txt: c.v + (st === "U" && !/\?\s*$/.test(c.v) ? "\u202f?" : "") }; };
function coteA(k, c){
  const P = p => [p[0] / k, p[1] / k], a = P(c.a), b = P(c.b), pa = P(c.pa), pb = P(c.pb);
  const dx = pb[0] - pa[0], dy = pb[1] - pa[1], n = Math.hypot(dx, dy) || 1, m = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2]; let nx = -dy / n, ny = dx / n;
  const sx = pa[0] - a[0], sy = pa[1] - a[1], s = sx * nx + sy * ny; if (s < 0 || (!s && (nx > 0 || (!nx && ny > 0)))){ nx = -nx; ny = -ny; }
  const w = (LETTRES || !/\d/.test(c.txt) ? largeurMot(c.txt) * 14 : c.txt.length * 8.4 - (c.txt.match(/[ \u00a0]/g) || []).length * 4.2) + 10, h = 20, loin = Math.abs(nx) * (w / 2 + 6) + Math.abs(ny) * (h / 2 + 4), r = (x, y) => [x - w / 2, y - h / 2, w, h];
  if (!c.t) return { ...c, a, b, pa, pb, r: r(m[0] + nx * loin, m[1] + ny * loin) };
  // Un texte posé à la main garde sa place le long de la cote, et s'écarte de ses traits : le modèle est en millimètres, la lettre en pixels
  const x = c.t[0] / k, y = c.t[1] / k, d = (x - m[0]) * nx + (y - m[1]) * ny, barre = q => { const [u, v, l, g] = q, e = [u + 3, v + 3, l - 6, g - 6]; return coupeRect(pa, pb, e) || coupeRect(a, pa, e) || coupeRect(b, pb, e); };
  const q = [d, d < 0 ? -loin : loin, loin, -loin].map(e => r(x + nx * (e - d), y + ny * (e - d))); return { ...c, a, b, pa, pb, r: q.find(e => !barre(e)) || q[0] };
}
const motA = (k, m) => { const w = largeurMot(m.t + (m.doute ? " ?" : "")) * (m.g ? 24 : CORPS) * (m.h ? GRAS : 1) + 6, x = m.at[0] / k, y = m.at[1] / k; return { ...m, x, y, r: [m.anc === "start" ? x - 3 : m.anc === "end" ? x - w + 3 : x - w / 2, y - (m.g ? 21 : 14), w, m.g ? 27 : 19] }; };
/* Les arêtes de l'image finie, en unités du dessin, lues une seule fois : [x1, y1, x2, y2, poids]. Une arête forte (bord, coupe) compte pour un, un trait fin pour un cinquième */
const aretesDe = v => { if (v._a) return v._a; const S = [];
  for (const [w, , q, t] of v.l || []){ if (q) continue; const g = w === "bord" || w === "coupe" ? 1 : .2; let x = 0, y = 0, u = 0, z = 0;
    for (const [, c, a] of t.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)){ const C = c.toUpperCase(), rel = C !== c, n = (a.match(/-?\d*\.?\d+/g) || []).map(Number), va = (X, Y, trait) => { if (trait) S.push([x, y, X, Y, g]); x = X; y = Y; };
      if (C === "Z") va(u, z, true); else if (C === "H") for (const e of n) va(rel ? x + e : e, y, true); else if (C === "V") for (const e of n) va(x, rel ? y + e : e, true);
      else for (let i = 0; i < n.length; i += 2){ va(rel ? x + n[i] : n[i], rel ? y + n[i + 1] : n[i + 1], C === "L" || i > 0); if (C === "M" && !i){ u = x; z = y; } } } }
  Object.defineProperty(v, "_a", { value: S }); return S; };
const longueurDans = (a, b, c, d, x, y, X, Y) => { // la part d'un segment dans un rectangle
  if ((a < x && c < x) || (a > X && c > X) || (b < y && d < y) || (b > Y && d > Y)) return 0;
  let t0 = 0, t1 = 1; const p = c - a, q = d - b; if (Math.abs(p) > 1e-9){ const u = (x - a) / p, w = (X - a) / p; t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w)); }
  if (Math.abs(q) > 1e-9){ const u = (y - b) / q, w = (Y - b) / q; t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w)); } return t1 > t0 ? (t1 - t0) * Math.hypot(p, q) : 0; };
/* Un mot se lit sur une face ou à côté, jamais à cheval sur une arête. Le modèle le pose en millimètres, la lettre se mesure en pixels : ce qui va à une largeur ne va pas à l'autre.
   Il glisse donc de 24 px au plus, du côté où est déjà son milieu, sans toucher un autre mot, une cote ni le cercle rouge. cotes et mots changent sur place ; [g, d] : jusqu'où écrire en largeur */
const PAS_GLISSE = []; for (let x = -24; x <= 24; x += 2) for (let y = -24; y <= 24; y += 2){ const l = Math.hypot(x, y); if (l && l <= 24) PAS_GLISSE.push([x, y, l]); } PAS_GLISSE.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
function degager(v, k, cotes, mots, obstacles, g, d){
  const T = [...cotes, ...mots]; for (const m of T){ if (m.o) continue; const [x, y, w, h] = m.r, pres = [];
    for (const s of aretesDe(v)){ const a = s[0] / k, b = s[1] / k, c = s[2] / k, e = s[3] / k; if (Math.max(a, c) > x - 24 && Math.min(a, c) < x + w + 24 && Math.max(b, e) > y - 24 && Math.min(b, e) < y + h + 24) pres.push([a, b, c, e, s[4]]); }
    const barre = (u, z) => { let n = 0; for (const s of pres) n += s[4] * longueurDans(s[0], s[1], s[2], s[3], u + 2, z + 3, u + w - 2, z + h - 3); return n; };
    let bon = barre(x, y); if (bon < 3) continue; let ou = null; const mx = x + w / 2, my = y + h / 2;
    for (const [dx, dy, l] of PAS_GLISSE){ if (l * .5 >= bon) break; const u = x + dx, z = y + dy, r = [u, z, w, h]; if (u < g || u + w > d) continue; const c = barre(u, z) + l * .5; if (c >= bon) continue;
      if (T.some(n => n !== m && heurte(r, n.r, 3)) || obstacles.some(o => heurte(r, o, 2)) || cotes.some(q => coupeRect(q.pa, q.pb, r) || coupeRect(q.a, q.pa, r) || coupeRect(q.b, q.pb, r))) continue;
      if (pres.some(s => s[4] === 1 && croise([mx, my], [mx + dx, my + dy], [s[0], s[1]], [s[2], s[3]]))) continue; bon = c; ou = [dx, dy]; }
    if (ou) glisser(m, ou[0], ou[1]); }
}
const glisser = (m, dx, dy) => { m.r = [m.r[0] + dx, m.r[1] + dy, m.r[2], m.r[3]]; if (m.at){ m.x += dx; m.y += dy; } m.dx = dx; m.dy = dy; return m; };
const regleA = (k, u) => { const px = u / k, mm = REGLES_ECHELLE.filter(m => m * px <= 110).pop() || 10, t = mm >= 1000 ? `${mm / 1000} m` : `${mm / 10} cm`; return { l: mm * px, t, w: mm * px + largeurMot(t) * CORPS + 12 }; };
/* La place d'un doigt : 44 px au moins autour d'un mot. Sur le papier, rien ne se touche */
/* Les cases pleines d'une vue, en sommes : un rectangle est vide ou non en quatre lectures */
const sommeDe = v => { if (v._s) return v._s; const n = v.g.length, S = new Int32Array((n + 1) * 61); for (let j = 0; j < n; j++){ const b = BigInt("0x" + v.g[j]).toString(2); let s = 0; for (let i = 0; i < 60; i++){ s += b[b.length - 1 - i] === "1" ? 1 : 0; S[(j + 1) * 61 + i + 1] = S[j * 61 + i + 1] + s; } } Object.defineProperty(v, "_s", { value: S }); return S; };
const auDoigt = ([x, y, w, h]) => { const W = Math.max(44, w), H = Math.max(44, h); return [x + (w - W) / 2, y + (h - H) / 2, W, H]; };
/* Où toucher chaque cote et chaque nom : 44 px, moins ce qui couvrirait le mot d'à côté. Deux voisins se partagent la place à mi-chemin */
function zonesDe(l){
  return l.map(([x, y, w, h, dw], i) => { const W = Math.max(44, w + dw), H = Math.max(44, h); let a = x + w / 2 - W / 2, b = y + h / 2 - H / 2, c = a + W, d = b + H;
    l.forEach(([u, v, s, t], j) => { if (j === i || u >= c || u + s <= a || v >= d || v + t <= b) return; const coupes = [];
      if (u >= x + w) coupes.push([c - (x + w + u) / 2, () => { c = (x + w + u) / 2; }]); if (u + s <= x) coupes.push([(x + u + s) / 2 - a, () => { a = (x + u + s) / 2; }]);
      if (v >= y + h) coupes.push([d - (y + h + v) / 2, () => { d = (y + h + v) / 2; }]); if (v + t <= y) coupes.push([(y + v + t) / 2 - b, () => { b = (y + v + t) / 2; }]);
      coupes.sort((p, q) => p[0] - q[0])[0]?.[1](); });
    return [a, b, c - a, d - b]; });
}
/* Une vue déjà placée, vue e fois plus grande : tout s'écarte, les textes gardent leur taille */
function grossir(D, nom, z, e, claims){
  const v = D.vues[nom], k = z.k / e, R = ([x, y, w, h]) => [(x + w / 2) * e - w / 2, (y + h / 2) * e - h / 2, w, h];
  const g = z.echelle && regleA(k, v.u), noms = z.noms.map(n => { const r = R(n.r); return { ...n, r, a: [n.a[0] * e, n.a[1] * e], b: [n.b[0] - n.r[0] + r[0], n.b[1] - n.r[1] + r[1]] }; });
  return { ...z, k, x: z.x * e, y: z.y * e, l: z.l * e, h: z.h * e, noms, cotes: (v.c || []).map((c, i) => glisser(coteA(k, coteEn(c, claims)), z.cotes[i].dx || 0, z.cotes[i].dy || 0)), mots: (v.m || []).map((m, i) => glisser(motA(k, m), z.mots[i].dx || 0, z.mots[i].dy || 0)), echelle: g && { r: [z.echelle.r[0] * e, (z.echelle.r[1] + z.echelle.r[3]) * e - z.echelle.r[3], g.w, z.echelle.r[3]], l: g.l, t: g.t } };
}
const NORMES = [1, 2, 5, 10, 20, 25, 50, 75, 100, 125, 200, 250, 500, 750, 1000, 1250, 2000, 2500, 5000]; // échelles d'une feuille imprimée

/* Place tout ce qui est écrit autour d'une vue. L : largeur disponible, en pixels. Rend des positions en pixels, origine au coin du dessin. */
function placer(D, nom, L, o = {}){ return avecLettres(o.lettres, () => placerTout(D, nom, L, o)); }
function placerTout(D, nom, L, o){
  if (o.nu){ const v = D.vues[nom], k = Math.max(v.b[0] / (L - 4), v.b[1] / ((o.hmax || 1e9) - 4)), l = v.b[0] / k, h = v.b[1] / k; return { k, L, norme: 0, x: -2, y: -2, l: l + 4, h: h + 4, dl: l, dh: h, cotes: [], mots: [], noms: [], manque: 0, echelle: null }; } // sans un mot : la couverture
  const tient = z => !o.hmax || o.normes || z.h <= o.hmax + 1;
  const soigner = (z, plus) => { if (z.gene < 600) return z; const y = placerUne(D, nom, L, { ...o, ...plus, soin: true }); return tient(y) && y.gene < z.gene ? y : z; }; // un nom encore gêné : la recherche longue, une seule fois, à la taille retenue
  if (!o.normes && (nom === "faux" || nom === "juste") && D.vues.faux && D.vues.juste) { // la paire se compare : même échelle, la plus grande qui tienne des deux côtés
    const cotes = ["faux", "juste"], place = (v, mm) => placerUne(D, v, L, { ...o, kmin: mm * D.vues[v].u }); let mm = Math.max(...cotes.map(v => ajuster(D, v, L, o).k / D.vues[v].u)); for (let i = 0; i < 8 && !cotes.every(v => tient(place(v, mm))); i++) mm *= 1.03;
    return soigner(place(nom, mm), { kmin: mm * D.vues[nom].u }); }
  const z = ajuster(D, nom, L, o), s = soigner(z, { hmax: z.essai }); if (!o.normes || (!s.serre && s.gene < 600)) return s;
  const y = placerTout(D, nom, L, { ...o, normes: 0 }); return y.serre < s.serre || (y.serre === s.serre && y.gene < s.gene) ? y : s; // à l'échelle normalisée, des mots se touchent : la vue prend toute sa place, et sa règle graduée dit seule l'échelle
}
/* o.hmax : la hauteur de la feuille, noms compris. Les noms se replacent à chaque taille, la hauteur totale n'obéit donc à aucune règle simple : on garde le plus grand dessin essayé qui tienne */
function ajuster(D, nom, L, o){
  const haut = o.hmax || 0, essai = h => ({ ...placerUne(D, nom, L, { ...o, hmax: h }), essai: h }), z = essai(haut); if (!haut || o.normes || z.h <= haut + 1) return z;
  let bon = null, bas = z, trop = z.dh, h = z.dh - (z.h - haut) - 1;
  for (let i = 0; i < 7; i++){ const y = essai(h = Math.max(60, h));
    if (y.h <= haut + 1){ if (!bon || y.dh > bon.dh) bon = y; if (haut - y.h < 12 || trop - y.dh < 8) break; h = Math.min(y.dh + (haut - y.h), (y.dh + trop) / 2); }
    else { trop = Math.min(trop, y.dh); if (y.h < bas.h) bas = y; if (bon && trop - bon.dh < 8) break; h = bon ? (bon.dh + trop) / 2 : y.dh - (y.h - haut) - 2; } }
  return bon || bas;
}
function placerUne(D, nom, L, o){
  const v = D.vues[nom], [W, H] = v.b, claims = o.claims || {}, large = L >= 640;
  const cotes = (v.c || []).map(c => coteEn(c, claims)), noms = o.noms === false ? [] : (v.n || []).map(([id, s, x, y]) => ({ id, s, at: [x, y], t: D.pieces[id].n }));
  // échelle : le dessin remplit la largeur, moins ce que les cotes demandent, moins les marges des noms sur grand écran
  const marge = !noms.length || !large ? 0 : Math.min(190, Math.max(...noms.map(n => Math.min(...lignesDe(n.t).map(l => Math.max(...l.map(largeurMot)))))) * CORPS + 34), hmax = o.hmax || 1e9;
  const air = o.normes ? 4 : 20; let k = Math.max(W / (L - 2 * marge - air), H / hmax, o.kmin || 0), cp, ep, g, d; // à l'écran, 10 px d'air de chaque côté ; la feuille A4 a déjà ses marges
  const rond = () => { if (!v.f) return []; const r = Math.max(v.f.r / k, 13) + 3; return [[v.f.at[0] / k - r, v.f.at[1] / k - r, 2 * r, 2 * r]]; }; // le cercle rouge tient entier dans la feuille
  for (let i = 0; i < 6; i++){ cp = cotes.map(c => coteA(k, c)); ep = (v.m || []).map(m => motA(k, m)); const rs = [...[...cp, ...ep].map(c => c.r), ...rond()];
    g = Math.min(0, ...rs.map(r => r[0])); d = Math.max(W / k, ...rs.map(r => r[0] + r[2])); const dispo = L - air; if (d - g <= dispo + .5) break; k *= (d - g) / dispo * 1.002; }
  let norme = 0; if (o.normes){ norme = D.schema ? k * o.normes / v.u : NORMES.find(s => v.u * s / o.normes >= k) || NORMES.at(-1); k = v.u * norme / o.normes; cp = cotes.map(c => coteA(k, c)); ep = (v.m || []).map(m => motA(k, m)); const rs = [...[...cp, ...ep].map(c => c.r), ...rond()]; g = Math.min(0, ...rs.map(r => r[0])); d = Math.max(W / k, ...rs.map(r => r[0] + r[2])); } // o.normes : pixels par millimètre de papier
  const l = W / k, h = H / k, pas = W / 60 / k, rangs = v.g.length, S = sommeDe(v);
  { const au = (Math.min(0, g) + Math.max(l, d)) / 2, dispo = Math.max(d - g, L - air) / 2, gene = rond(); if (v.f){ const w = largeurMot(v.f.t) * 14 + 6, r = Math.max(v.f.r / k, 13), y = v.f.at[1] / k; gene.push([v.f.at[0] / k - w / 2, v.f.b || (y - r - 26 < 0 && y + r + 26 <= h) ? y + r + 2 : y - r - 24, w, 22]); } degager(v, k, cp, ep, gene, au - dispo, au + dispo); }
  const plein = (x, y, w, hh) => { const i0 = Math.max(0, Math.floor(x / pas)), i1 = Math.min(59, Math.floor((x + w) / pas)) + 1, j0 = Math.max(0, Math.floor(y / pas)), j1 = Math.min(rangs - 1, Math.floor((y + hh) / pas)) + 1;
    return i1 > i0 && j1 > j0 && S[j1 * 61 + i1] - S[j0 * 61 + i1] - S[j1 * 61 + i0] + S[j0 * 61 + i0] > 0; };
  // zone où écrire : l'image, plus des rangées en haut et en bas, plus deux colonnes sur grand écran
  const milieu = (Math.min(0, g) + Math.max(l, d)) / 2, x0 = milieu - L / 2 + 6, x1 = milieu + L / 2 - 6, fixes = [...cp, ...ep].map(c => c.r), bords = cp.flatMap(c => [[c.pa, c.pb], [c.a, c.pa], [c.b, c.pb]]);
  const RANG_H = 20, haut = large ? 24 : 92, bas = large ? 24 : 92, doigt = o.normes || o.lettres ? r => r : auDoigt, doigts = o.normes || o.lettres ? [] : cp.map(c => auDoigt(c.r));
  for (const n of noms){ const ax = n.at[0] / k, ay = n.at[1] / k; n.a = [ax, ay]; n.cand = [];
    for (const t of lignesDe(n.t)){ const w = Math.max(...t.map(largeurMot)) * CORPS + 6, hh = t.length * INTER + 4;
      for (let y = -haut, j = 0; y + hh <= h + bas; y += 5, j++) for (let x = x0, i = 0; x + w <= x1 + .1; x = Math.min(x + 8, x1 - w > x ? x1 - w : 1e9), i++){
        const ex = Math.max(x - ax, 0, ax - x - w), ey = Math.max(y - ay, 0, ay - y - hh); if (ex * ex + ey * ey > 14400 && (j % 2 || (i % 2 && x < x1 - w - .1))) continue; // loin de la pièce, une place sur quatre suffit
        if (plein(x - 3, y - 2, w + 6, hh + 4)) continue; const r = [x, y, w, hh]; if (fixes.some(f => heurte(r, f, 4)) || bords.some(([p, q]) => coupeBoite(p[0], p[1], q[0], q[1], x - 3, y - 2, x + w + 3, y + hh + 2))) continue;
        // le fil part du côté le plus proche : à droite, à gauche, dessous, dessus
        const cx = Math.min(Math.max(ax, x + 6), x + w - 6), cy = y + hh / 2, lat = Math.abs(ay - cy), dro = Math.abs(ax - cx); let c0 = 1e9, bx = 0, by = 0, q;
        if (ax - x - w >= 4 && (q = Math.hypot(ax - x - w - 2, lat)) < c0){ c0 = q; bx = x + w + 2; by = cy; } if (x - ax >= 4 && (q = Math.hypot(x - 2 - ax, lat)) < c0){ c0 = q; bx = x - 2; by = cy; }
        if (ay - y - hh >= 2 && (q = Math.hypot(dro, ay - y - hh) + 3) < c0){ c0 = q; bx = cx; by = y + hh; } if (y - ay >= 2 && (q = Math.hypot(dro, y - ay) + 3) < c0){ c0 = q; bx = cx; by = y; }
        if (c0 > 1e8) continue; const b = [bx, by];
        const long = Math.max(0, c0 - 110), hors = Math.max(0, -y) + Math.max(0, y + hh - h); let m = 0; // m : ce que cette place gêne déjà, une cote ou un mot du dessin ; le reste n'est que de la distance
        bords.forEach(([p, q], i) => { if (croise(n.a, b, p, q)) m += i % 3 ? 60 : 400; }); // la ligne de cote elle-même, puis ses deux attaches
        for (const f of fixes) if (coupeRect(n.a, b, f)) m += 2500; if (doigts.length){ const d = doigt(r); for (const f of doigts) if (heurte(d, f)) m += 2500; }
        n.cand.push({ c: c0 + long * 1.2 + hors * (large ? 1.5 : 2.2) + (t.length > 1 ? 14 : 0) + m, m, r, b, t }); } }
    n.cand.sort((a, b) => a.c - b.c || a.r[1] - b.r[1] || a.r[0] - b.r[0]); n.cand = n.cand.filter((_, i) => i < 160 || i % 3 === 0).slice(0, 420); // les plus proches toutes, les lointaines une sur trois
    for (const c of n.cand){ c.d = doigt(c.r); const dx = c.b[0] - ax, dy = c.b[1] - ay, m = Math.floor(Math.hypot(dx, dy) / 8); let s = 0; for (let i = 1; i < m; i++) if (plein(ax + dx * i / m, ay + dy * i / m, 0, 0)) s++; c.c += Math.max(0, s * 8 - 40) * TRAVERSE; } // un fil qui traverse l'ouvrage se lit mal
    n.cand.sort((a, b) => a.c - b.c || a.r[1] - b.r[1] || a.r[0] - b.r[0]); }
  const gene = (n, c, m, e) => (heurte(c.r, e.r, 5) ? 5000 : heurte(c.d, e.d) ? 2500 : 0) + (croise(n.a, c.b, m.a, e.b) ? 700 : 0) + (coupeRect(n.a, c.b, [e.r[0] - 2, e.r[1], e.r[2] + 4, e.r[3]]) ? 1500 : 0) + (coupeRect(m.a, e.b, [c.r[0] - 2, c.r[1], c.r[2] + 4, c.r[3]]) ? 1500 : 0) + (Math.hypot(n.a[0] - m.a[0], n.a[1] - m.a[1]) > 12 && distSeg(m.a, n.a, c.b) < 6 ? 1200 : 0) + (Math.hypot(n.a[0] - m.a[0], n.a[1] - m.a[1]) > 12 && distSeg(n.a, m.a, e.b) < 6 ? 1200 : 0);
  // la gêne entre deux places ne dépend pas du départ : comptée une fois par place retenue, elle sert à tous les essais suivants
  noms.forEach((n, i) => { n.i = i; n.cand.forEach((c, j) => { c.j = j; }); });
  const entre = (n, c, m, e) => { const t = (e.vu ||= [])[n.i] ||= new Float64Array(n.cand.length).fill(-1); if (t[c.j] < 0) t[c.j] = gene(n, c, m, e); return t[c.j]; };
  let mieux = null;
  // chaque nom prend sa meilleure place, les autres étant posés, jusqu'à ce que rien ne bouge ; fixe : un nom qui garde la sienne
  const ranger = (pris, ordre, fixe) => {
    const cout = (n, c, assez) => { let s = c.c; for (const [m, e] of pris) if (m !== n && (s += entre(n, c, m, e)) >= assez) break; return s; };
    for (let tour = 0; tour < 7; tour++){ let bouge = false; for (const n of ordre){ if (n === fixe) continue; let bon = null; for (const c of n.cand){ if (bon && c.c >= bon[0]) break; const s = cout(n, c, bon ? bon[0] : Infinity); if (!bon || s < bon[0]) bon = [s, c]; } if (bon && pris.get(n) !== bon[1]){ pris.set(n, bon[1]); bouge = true; } } if (!bouge) break; }
    let total = 0, gene = 0; for (const [n, c] of pris){ total += c.c; gene += c.m; for (const [m, e] of pris) if (m !== n){ const x = entre(n, c, m, e) / 2; total += x; gene += x; } } total += (noms.length - pris.size) * 1e5;
    if (!mieux || total < mieux[0] - 1e-6) mieux = [total, new Map(pris), gene];
  };
  // quatre départs ; douze de plus s’il reste une gêne
  for (let depart = 0; depart < (mieux && mieux[2] >= 600 ? 16 : 4); depart++) ranger(new Map(), [...noms].sort((a, b) => depart > 3 ? (noms.indexOf(a) + 1) * (2 * depart + 1) % 17 - (noms.indexOf(b) + 1) * (2 * depart + 1) % 17 : depart === 0 ? a.a[1] - b.a[1] : depart === 1 ? b.a[1] - a.a[1] : depart === 2 ? a.a[0] - b.a[0] : a.cand.length - b.cand.length));
  // encore gêné : aucun nom ne trouve mieux seul. Celui qui gêne essaie d'autres coins de la feuille, et les autres se rangent autour de lui
  if (o.soin && noms.length > 1 && mieux[2] >= 600){ const sien = n => { const c = mieux[1].get(n); if (!c) return 1e5; let s = c.m; for (const [m, e] of mieux[1]) if (m !== n) s += entre(n, c, m, e); return s; };
    for (const n of [...noms].sort((a, b) => sien(b) - sien(a)).slice(0, 4)){ if (mieux[2] < 600 || sien(n) < 350) break; const vus = [mieux[1].get(n)?.r].filter(Boolean); for (const c of n.cand){ if (c.c >= mieux[0] || vus.length > 12) break; if (vus.some(r => Math.abs(r[0] - c.r[0]) < 40 && Math.abs(r[1] - c.r[1]) < 18)) continue; vus.push(c.r); ranger(new Map(mieux[1]).set(n, c), noms, n); } } }
  const places = noms.map(n => { const c = mieux[1].get(n); return c && { id: n.id, s: n.s, t: c.t, r: c.r, b: c.b, a: n.a }; }).filter(Boolean);
  // règle graduée : la plus longue qui tient entre 44 et 110 px, dans un coin libre, sinon sous le dessin
  const { l: le, t: te, w: we } = regleA(k, v.u), he = 20; let re = null;
  const occupe = [...fixes, ...places.map(p => p.r)], fils = [...places.map(p => [p.a, p.b]), ...cp.flatMap(c => [[c.pa, c.pb], [c.a, c.pa], [c.b, c.pb]])]; // ni sur un trait de rappel, ni sur une cote
  if (nom !== "faux" && nom !== "juste" && !D.schema){ for (const y of [h - he, h - he - 8, h - he - 20, h + 4, h + 24, h + 44, h + 66]){ for (const x of [x0 + 12, x1 - we - 12]){ const r = [x, y, we, he]; if (!plein(x - 6, y - 4, we + 12, he + 6) && !occupe.some(f => heurte(r, f, 6)) && !fils.some(([p, q]) => coupeRect(p, q, r))){ re = r; break; } } if (re) break; }
    re ||= [x0 + 12, Math.max(h, ...occupe.map(r => r[1] + r[3])) + 6, we, he]; }
  // le mot de la faute : au-dessus du cercle, ou dessous si le dessin n'a de place que là ; la feuille s'ouvre pour lui
  let sous = false; const mot = []; if (v.f){ const r = Math.max(v.f.r / k, 13), fy = v.f.at[1] / k; sous = !!v.f.b || (fy - r - 26 < 0 && fy + r + 26 <= h); mot.push([v.f.at[0] / k - 1, sous ? fy + r + 2 : fy - r - 24, 2, 22]); }
  const tous = [...occupe, ...rond(), ...mot, ...(re ? [re] : [])], y0 = Math.min(0, ...tous.map(r => r[1])) - 6, y1 = Math.max(h, ...tous.map(r => r[1] + r[3])) + 6, xm = (x0 + x1) / 2;
  const fixe = [...cp, ...ep].map(c => c.r); let serre = d - g > L ? 1 : 0; fixe.forEach((a, i) => fixe.slice(0, i).forEach(b => { if (heurte([a[0] + 3, a[1] + 4, a[2] - 6, a[3] - 8], [b[0] + 3, b[1] + 4, b[2] - 6, b[3] - 8], 1)) serre++; })); // cotes et mots ont leur place dans l'ouvrage : trop petit, ils se touchent ou sortent de la feuille
  return { k, L, norme, serre, gene: mieux[2], x: xm - L / 2, y: y0, l: L, h: y1 - y0, dl: l, dh: h, cotes: cp, mots: ep, noms: places, manque: noms.length - places.length, sous, echelle: re && { r: re, l: le, t: te } };
}
const distSeg = (p, a, b) => { const ux = b[0] - a[0], uy = b[1] - a[1], n = ux * ux + uy * uy || 1, r = Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / n)); return Math.hypot(p[0] - a[0] - r * ux, p[1] - a[1] - r * uy); };

/* Ce qui ne se bâtit pas : un papier par acte, un sceau à la réception. Un svg dans le svg porte l'échelle, jamais un transform */
const SIGNES = { contrat: [18, 26, "M3 11h11M3 15h11M4 23c2-5 3 3 5 0s3 1 5-1"], permis: [18, 26, "M3 11h9M3 15h6", "M14 21a3.5 3.5 0 1 0-7 0a3.5 3.5 0 1 0 7 0z"], dossier: [18, 26, "M3 11h12v11H3zM3 16h6v6"], sceau: [26, 26, "", "M25 13a12 12 0 1 0-24 0a12 12 0 1 0 24 0zM8 13.5l4 4 7-9"] };
function signe(piece, genre, x, y, w, h, k){
  const [l, t, d, s] = SIGNES[genre], f = l / w; // unités du signe par unité du dessin
  return `<svg class="signe-acte" x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${l} ${t}" style="--k:${(k * f).toFixed(4)}">${genre === "sceau" ? "" : `<path class="r m-papier" data-o="${esc(piece)}" d="M.5 .5h12l5 5v20H.5z"/><path class="tr" d="M.5 .5h12l5 5v20H.5zM12.5 .5v5h5"/>`}${d ? `<path class="tr fin" d="${d}"/>` : ""}${s ? `<path class="sceau" d="${s}"/>` : ""}<rect class="r zone" data-o="${esc(piece)}" width="${l}" height="${t}"/></svg>`;
}

/* planche(D, vue, options) -> chaîne SVG. options : claims, largeur (px), hmax (px), etape (image arrêtée), mini, titre, trame. */
function planche(D, nom, o = {}){ return avecLettres(o.lettres, () => tracerPlanche(D, nom, o)); }
function tracerPlanche(D, nom, o){
  const v = D.vues[nom]; if (!v) return ""; const P = "p" + (++uid), claims = o.claims || {};
  const z = o.pose ? grossir(D, nom, o.pose, o.zoom || 1, claims) : placer(D, nom, o.largeur || 358, o), k = z.k, n = x => +(x * k).toFixed(1);
  const vu = (p, q) => o.etape ? p <= o.etape && (!q || q >= o.etape) : !q || !o.fige, at = (p, q) => o.etape || o.fige ? "" : (p > 1 ? ` data-p="${p}"` : "") + (q ? ` data-q="${q}"` : "");
  const etapes = new Map(), met = (p, s, q = 0) => { const c = p * 100 + 99 - (q || 99); if (!etapes.has(c)) etapes.set(c, { p, q, l: [] }); etapes.get(c).l.push(s); }, mats = new Set(); // à la même étape, ce qui reste d'abord, ce qui s'en ira dessus
  for (const [p, piece, mat, c, d, q] of v.r){ if (!vu(p, q)) continue; const coupe = c & 1, h = coupe && !(c & 2) && HACHES[mat]; if (h) mats.add(h);
    met(p, `<path class="r m-${mat}${coupe ? " coupe" : ""}${c & 2 ? " creux" : ""}" data-o="${esc(piece)}" d="${d}"/>${h ? `<path class="motif" fill="url(#${P}-${h})" d="${d}"/>` : ""}`, q); }
  for (const [p, t, d, q] of v.o || []) if (vu(p, q)) met(p, `<path class="ton t${t}" d="${d}"/>`, q);
  for (const [p, piece, genre, x, y, w, h] of v.s || []) if (vu(p)) met(p, signe(piece, genre, x, y, w, h, k));
  let corps = o.fantome ? `<g class="fantome">${v.l.filter(l => !l[2] && (l[0] === "coupe" || l[0] === "bord")).map(l => `<path d="${l[3]}"/>`).join("")}</g>` : ""; for (const [, e] of [...etapes].sort((a, b) => a[0] - b[0])) corps += `<g class="et"${at(e.p, e.q)}>${e.l.join("")}</g>`;
  for (const [w, p, q, d] of v.l) if (vu(p, q)) corps += `<path class="l l-${w}"${at(p, q)} d="${d}"/>`;
  const zones = zonesDe([...z.cotes.map(c => [...c.r, 0]), ...z.noms.map(e => [...e.r, 8])]), zone = i => { const [x, y, w, h] = zones[i]; return `<rect class="zone" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"/>`; };
  for (const [i, c] of z.cotes.entries()){ if (!vu(c.s)) continue; const u = Math.hypot(c.pb[0] - c.pa[0], c.pb[1] - c.pa[1]) || 1, ex = (c.pb[0] - c.pa[0]) / u, ey = (c.pb[1] - c.pa[1]) / u, tx = (ex - ey) * 3.6, ty = (ey + ex) * 3.6, S = (a, b) => `M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}`;
    const ext = (a, b) => { const q = Math.hypot(b[0] - a[0], b[1] - a[1]); if (q < 3) return ""; const e = [(b[0] - a[0]) / q, (b[1] - a[1]) / q]; return S([a[0] + e[0] * 2, a[1] + e[1] * 2], [b[0] + e[0] * 3, b[1] + e[1] * 3]); }, tique = p => S([p[0] - tx, p[1] - ty], [p[0] + tx, p[1] + ty]), [x, y, w, h] = c.r;
    corps += `<g class="cote st-${c.st}"${at(c.s)} role="button" tabindex="0" data-claims="${esc([].concat(c.claim).join(" "))}" data-titre="${esc(c.txt)}" aria-label="${esc(`${c.txt}, ${MOT[c.st]}`)}"><path class="att" d="${ext(c.a, c.pa)}${ext(c.b, c.pb)}"/><path class="lig" d="${S(c.pa, c.pb)}"/><path class="tic" d="${tique(c.pa)}${tique(c.pb)}"/>${zone(i)}<text class="halo${/\d/.test(c.txt) ? "" : " mots"}" x="${n(x + w / 2)}" y="${n(y + h / 2 + 4.8)}" text-anchor="middle">${esc(c.txt)}</text></g>`; }
  for (const m of z.mots) if (vu(m.s)) corps += `<text class="etiq-dessin halo${m.g ? " grand" : ""}${m.h ? " titre-mot" : ""}${m.doute ? " doute" : ""}"${at(m.s)} x="${n(m.x)}" y="${n(m.y)}" text-anchor="${m.anc}">${esc(m.t)}${m.doute ? "\u202f?" : ""}</text>`;
  for (const [i, e] of z.noms.entries()){ if (!vu(e.s)) continue; const [x, y, w] = e.r;
    corps += `<g class="nom"${at(e.s)} data-piece="${esc(e.id)}" role="button" tabindex="0" aria-label="${esc(D.pieces[e.id].n)}"><path class="fil-halo" d="M${n(e.b[0])} ${n(e.b[1])}L${n(e.a[0])} ${n(e.a[1])}"/><path class="fil" d="M${n(e.b[0])} ${n(e.b[1])}L${n(e.a[0])} ${n(e.a[1])}"/><circle class="pied" cx="${n(e.a[0])}" cy="${n(e.a[1])}" r="${n(2.4)}"/>${zone(z.cotes.length + i)}<text>${e.t.map((t, i) => { const g = e.b[0] > x + w, dr = e.b[0] < x; return `<tspan x="${n(g ? x + w - 3 : dr ? x + 3 : x + w / 2)}" y="${n(y + 14.4 + i * INTER)}" text-anchor="${g ? "end" : dr ? "start" : "middle"}">${esc(t)}${i < e.t.length - 1 ? " " : ""}</tspan>`; }).join("")}</text></g>`; }
  if (z.echelle){ const { r: [x, y, w, h], l, t } = z.echelle, b = y + 13; corps += `<g class="echelle" role="img" aria-label="Échelle : ${esc(t)}"><path d="M${n(x)} ${n(b - 5)}V${n(b)}H${n(x + l)}V${n(b - 5)}M${n(x + l / 2)} ${n(b)}V${n(b - 3)}"/><text x="${n(x + l + 6)}" y="${n(b + 1)}">${esc(t)}</text></g>`; }
  if (v.f && vu(v.f.s || 1)){ const f = v.f, [fx, fy] = f.at, r = Math.max(f.r, 13 * k), w = largeurMot(f.t) * 14, bx = Math.min(Math.max(fx / k, z.x + w / 2 + 4), z.x + z.l - w / 2 - 4), sous = z.sous; corps += `<g class="faute-g"><circle class="faute pulse" cx="${fx}" cy="${fy}" r="${r.toFixed(1)}"/><text class="faute-txt halo" x="${n(bx)}" y="${sous ? +(fy + r + 17 * k).toFixed(1) : +(fy - r - 7 * k).toFixed(1)}" text-anchor="middle">${esc(f.t)}</text></g>`; }
  const titre = o.titre === false ? "" : `<title id="${P}-t">${esc(o.titre || D.titre || "")}</title>`;
  return `<svg class="dessin modele" viewBox="${n(z.x)} ${n(z.y)} ${n(z.l)} ${n(z.h)}" role="group" ${titre ? `aria-labelledby="${P}-t"` : 'aria-hidden="true" focusable="false"'} data-dessin="${esc(D.id)}" data-plan="${nom}" style="--k:${+k.toFixed(3)}">${titre}${motifs(P, k * (o.trame || 1), HACHURE, [...mats])}${corps}</svg>`;
}

/* La vignette d'une liste : la vue finie, sans un mot */
const vignette = m => `<svg class="dessin modele mini" viewBox="0 0 ${m.b[0]} ${m.b[1]}" aria-hidden="true" focusable="false" style="--k:${(m.b[0] / 160).toFixed(3)}">${m.r.map(([c, d]) => `<path class="${typeof c === "number" ? `ton t${c}` : c === "creux" ? "r creux" : `r m-${c}`}" d="${d}"/>`).join("")}<path class="l l-bord" d="${m.l}"/></svg>`;

/* Cette étape change-t-elle quelque chose dans cette vue ? Une pièce arrive, ou s'en va à la fin de l'étape d'avant. */
const change = (D, nom, p) => { const v = D.vues[nom], la = (a, q) => a === p || (q && q === p - 1); return v.r.some(r => la(r[0], r[5])) || v.l.some(l => la(l[1], l[2])) || [...(v.m || []), ...(v.c || [])].some(e => e.s === p) || (v.n || []).some(e => e[1] === p) || (v.s || []).some(e => e[0] === p); };

window.Rendu = { dessin, planche, vignette, placer, change, enTraits, chiffres, statutMin, MOT, RANG, MATS, LIGNES };
})();
