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
const largeurMot = t => [...String(t)].reduce((n, c) => n + (CHASSES[c.normalize("NFD")[0]] || 54), 0) / 100;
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

window.Rendu = { dessin, enTraits, chiffres, statutMin, MOT, RANG, MATS, LIGNES };
})();
