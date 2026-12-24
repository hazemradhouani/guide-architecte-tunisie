/* Calculs du guide et leurs croquis. Aucune constante ici : elles arrivent de outils.json (o.k), rattachées chacune à un item du registre.
   Chaque calcul rend { vide } tant qu'il manque une mesure, sinon { res, alerte, croquis }. Le croquis passe par le moteur unique (rendu.js). */
"use strict";
(() => {
const FMT = {};
const nb = (n, d = 2) => Number.isFinite(n) ? (FMT[d] ||= new Intl.NumberFormat("fr-FR", { maximumFractionDigits: d })).format(n) : "0";
const val = s => parseFloat(String(s ?? "").replace(/[\s\u00a0\u202f]/g, "").replace(",", "."));
const borne = (x, a, b) => Math.min(b, Math.max(a, x));
const plafond = x => Math.ceil(x - 1e-9); // 84,0000001 carreaux font 84, pas 85
const pl = (n, mot) => `${nb(n, 0)} ${mot}${n > 1 ? "s" : ""}`;

/* Pièces de croquis */
const R = (mat, x, y, w, h, uni) => ({ mat, rect: [x, y, w, h].map(v => +v.toFixed(1)), ...(uni ? { uni: true } : {}) });
const P = (mat, poly, uni) => ({ mat, poly: poly.map(p => p.map(v => +v.toFixed(1))), ...(uni ? { uni: true } : {}) });
const L = (cls, ...pts) => ({ cls, pts });
const T = (t, x, y, anchor, ton) => ({ t, at: [x, y], ...(anchor ? { anchor } : {}), ...(ton ? { ton } : {}) });
const coteH = (y, x1, x2) => ({ cls: "vu", d: `M${x1.toFixed(1)} ${y}H${x2.toFixed(1)}M${(x1 - 4).toFixed(1)} ${y + 4}l8 -8M${(x2 - 4).toFixed(1)} ${y + 4}l8 -8` });
const coteV = (x, y1, y2) => ({ cls: "vu", d: `M${x} ${y1.toFixed(1)}V${y2.toFixed(1)}M${x - 4} ${(y1 + 4).toFixed(1)}l8 -8M${x - 4} ${(y2 + 4).toFixed(1)}l8 -8` });
const feuille = (titre, h, o) => ({ titre, type: "schema", view: [0, 0, 360, h], ...o });

const C = {
  "beton-proprete": {
    calc(v, k) {
      const croquis = (ep, s) => { const e = borne(ep * 5, 10, 70); return feuille(ep ? `Couche de ${nb(ep)} cm sur le fond de fouille` : "Couche sur le fond de fouille", 150, { layers: [R("terre", 0, 100, 360, 50), R("beton-proprete", 40, 100 - e, 230, e)], formes: [coteV(292, 100 - e, 100)],
        etiquettes: [T(ep ? `${nb(ep)} cm` : "épaisseur", 302, 105 - e / 2, "start"), T(s ? `${nb(s)} m²` : "surface", 155, 90 - e)] }); };
      if (!(v.surface > 0 && v.epaisseur > 0)) return { vide: "Entrez la surface et l’épaisseur.", croquis: croquis(v.epaisseur > 0 ? v.epaisseur : k.mini, 0) };
      if (v.epaisseur > 100) return { vide: "Entrez l’épaisseur en centimètres.", croquis: croquis(k.mini, 0) };
      const vol = v.surface * v.epaisseur / 100;
      return { res: { volume: nb(vol, 3), ciment: nb(vol * k.dosage, 0) }, alerte: v.epaisseur < k.mini ? "Épaisseur sous le minimum du CCTP de Tlalet." : "", croquis: croquis(v.epaisseur, v.surface) };
    }
  },
  "beton": {
    calc(v, k) {
      if (!(v.volume > 0 && v.dosage > 0)) return { vide: "Entrez le volume et le dosage du CCTP." };
      const kg = v.volume * v.dosage, sacs = plafond(kg / k.sac), n = Math.min(sacs, 30), layers = [], lines = [];
      for (let i = 0; i < n; i++) { const parRang = Math.min(10, n - Math.floor(i / 10) * 10), x = 182 - parRang * 16 + (i % 10) * 32, y = 84 - Math.floor(i / 10) * 26; layers.push(R("platre", x, y, 28, 20, true)); lines.push(L("vu", [x + 7, y + 10], [x + 21, y + 10])); }
      return { res: { ciment: nb(kg, 0), sacs: nb(sacs, 0), sable: nb(v.volume * k.sable, 0), gravier: nb(v.volume * k.gravier, 0) },
        croquis: feuille(pl(sacs, "sac"), 144, { layers, lines: [L("sol", [12, 106], [348, 106]), ...lines], etiquettes: [T(sacs > n ? `${nb(n, 0)} sacs dessinés sur ${nb(sacs, 0)}` : pl(sacs, "sac"), 180, 130)] }) };
    }
  },
  "acier": {
    calc(v, k) {
      if (!(v.diametre > 0 && v.barres > 0 && v.longueur > 0)) return { vide: "Entrez le diamètre, le nombre de barres et leur longueur." };
      const m = v.diametre * v.diametre / k.diviseur, r = borne(v.diametre * 1.2, 5, 42), n = Math.min(Math.round(v.barres), 8), bars = [];
      for (let i = 0; i < n; i++) bars.push({ kind: "line", pts: [[130, 60 - (n - 1) * 5 + i * 10], [336, 60 - (n - 1) * 5 + i * 10]] });
      return { res: { metre: nb(m, 3), total: nb(m * v.barres * v.longueur, 2) },
        croquis: feuille(`Barres de ${nb(v.diametre)} mm`, 140, { bars: [...bars, { kind: "dots", y: 60, x0: 60, x1: 60, pas: 1, r: +r.toFixed(1) }], etiquettes: [T(`Ø ${nb(v.diametre)} mm`, 60, 126), T(`${nb(v.barres, 0)} × ${nb(v.longueur)} m`, 233, 126)] }) };
    }
  },
  "escalier": {
    calc(v, k) {
      const g = v.giron, auto = v.hauteur > 0;
      if (!(g > 0)) return { vide: "Entrez la hauteur à franchir et le giron." };
      if (v.hauteur > 1000 || g > 200 || (auto && v.hauteur < 25)) return { vide: "Entrez un étage à la fois, en centimètres." }; // au-delà, le croquis dessinerait des milliers de marches
      const H = auto ? v.hauteur : 3 * k.cible, n = auto ? Math.max(2, Math.round(H / k.cible)) : 3, h = H / n, Lg = (n - 1) * g, bl = 2 * h + g;
      const s = Math.min(236 / Lg, 150 / H), x0 = 92 + (236 - Lg * s) / 2, y0 = 184, hs = h * s, gs = g * s, d = Math.max(12, hs * .7), haut = y0 - H * s, xe = x0 + Lg * s, pts = [[x0, y0]];
      for (let i = 0; i < n; i++) { const p = pts[pts.length - 1]; pts.push([p[0], p[1] - hs]); if (i < n - 1) pts.push([p[0] + gs, p[1] - hs]); }
      const fin = 372, ep = Math.max(12, hs * 1.2), xs = xe + (hs + d - ep) * gs / hs; // le palier sort du cadre ; la sous-face de la volée monte jusqu'à la sienne
      pts.push([fin, haut], ...(xs < fin ? [[fin, haut + ep], [xs, haut + ep]] : [[fin, haut + hs + d - (fin - xe) * hs / gs]]), [Math.min(xe, x0 + d * gs / hs), y0]);
      const croquis = feuille(auto ? `Escalier de ${nb(n, 0)} hauteurs, vu en coupe` : "Escalier, hauteur et giron", 236, {
        layers: [P("beton-arme", pts)], lines: [L("sol", [0, y0], [360, y0])],
        formes: [coteV(+(x0 - 12).toFixed(1), y0 - hs, y0), coteV(24, haut, y0), coteH(y0 + 14, x0, x0 + gs), ...(auto ? [coteH(y0 + 30, x0, xe)] : [])],
        etiquettes: [T(auto ? `${nb(h, 1)} cm` : "h", x0 - 20, y0 - Math.max(hs / 2, 13) + 5, "end"), T(auto ? `${nb(H)} cm` : "hauteur", 32, haut + 14, "start"), T(auto ? `${nb(g)} cm` : "giron", x0 + gs + 10, y0 + 19, "start"), ...(auto ? [T(`${nb(Lg)} cm`, xe + (xe > 300 ? 0 : 8), y0 + (xe > 300 ? 48 : 36), xe > 300 ? "end" : "start")] : [])] });
      if (!auto) return { vide: "Entrez la hauteur à franchir, de sol fini à sol fini.", croquis };
      const al = [];
      if (h < k.hMin || h > k.hMax) al.push(`Marche hors de l’usage\u00a0: ${k.txt.hMin} à ${k.txt.hMax} cm.`);
      if (g < k.gMin || g > k.gMax) al.push(`Giron hors de l’usage\u00a0: ${k.txt.gMin} à ${k.txt.gMax} cm.`);
      if (bl < k.bMin || bl > k.bMax) al.push(`Pas inconfortable\u00a0: visez ${k.txt.bMin} à ${k.txt.bMax} cm.`);
      return { res: { hauteurs: nb(n, 0), marche: nb(h, 2), blondel: nb(bl, 1), longueur: nb(Lg, 0) }, alerte: al.join(" "), croquis };
    }
  },
  "pente": {
    calc(v) {
      if (!(v.longueur > 0 && v.pente > 0)) return { vide: "Entrez la longueur et la pente du CCTP." };
      const den = v.longueur * v.pente, m = borne(v.pente * 9, 6, 56);
      return { res: { denivele: nb(den, 1) },
        croquis: feuille(`Dénivelé de ${nb(den, 1)} cm`, 150, { layers: [R("beton-arme", 20, 92, 280, 16), P("beton-proprete", [[20, 92], [300, 92], [300, 88 - m], [20, 88]])],
          formes: [coteH(126, 20, 300), coteV(312, 88 - m, 88), { cls: "eau", d: `M236 ${(76 - m * .77).toFixed(1)}L120 ${(76 - m * .36).toFixed(1)}m10 -7l-10 7l11 4` }],
          etiquettes: [T(`${nb(v.longueur)} m`, 160, 144), T(`${nb(den, 1)} cm`, 356, 82 - m, "end")] }) };
    }
  },
  "equerrage": {
    calc(v) {
      if (!(v.a > 0 && v.b > 0)) return { vide: "Entrez les deux côtés." };
      const d = Math.hypot(v.a, v.b), s = Math.min(230 / v.a, 120 / v.b), w = v.a * s, h = v.b * s, x = (360 - w) / 2, y = 22 + (120 - h) / 2;
      return { res: { diagonale: nb(d, 3) },
        croquis: feuille(`Diagonale de ${nb(d, 3)} m`, 176, { lines: [L("cordeau", [x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]), L("sceau", [x, y + h], [x + w, y])], formes: [{ cls: "contour", d: `M${x.toFixed(1)} ${(y + h - 14).toFixed(1)}h14v14` }],
          etiquettes: [T(`${nb(d, 3)} m`, 172, y + h / 2 - 8, "end", "juste"), T(`${nb(v.a)} m`, 180, y + h + 22), T(`${nb(v.b)} m`, x - 10, y + h / 2 + 5, "end")] }) };
    }
  },
  "carreaux": {
    calc(v) {
      if (!(v.surface > 0 && v.longueur > 0 && v.largeur > 0)) return { vide: "Entrez la surface et le format du carreau." };
      const u = v.longueur * v.largeur / 1e4, p = Math.max(0, v.pertes || 0), n = plafond(v.surface / u), nT = plafond(n * (1 + p / 100)); // réserve comptée sur des carreaux déjà entiers, comme la source
      const s = 74 / Math.max(v.longueur, v.largeur), tw = Math.max(5, v.longueur * s), th = Math.max(5, v.largeur * s), X = 40, Y = 14, W = 280, HH = 126, layers = [];
      for (let y = Y; y < Y + HH - .5; y += th) for (let x = X; x < X + W - .5; x += tw) { const w = Math.min(tw, X + W - x), h = Math.min(th, Y + HH - y); layers.push(R(w < tw - .5 || h < th - .5 ? "enduit" : "carrelage", x, y, w, h, !(w < tw - .5 || h < th - .5))); }
      return { res: { nombre: nb(n, 0), commande: nb(nT, 0), surface: nb(nT * u, 2) }, alerte: "",
        croquis: feuille("Carreaux entiers et coupes", 168, { layers: layers.slice(0, 600), etiquettes: [T(`${nb(v.longueur)} × ${nb(v.largeur)} cm`, X + W / 2, 160)] }) };
    }
  },
  "colle-joint": {
    calc(v, k) {
      if (!(v.surface > 0 && v.longueur > 0 && v.largeur > 0 && v.joint > 0 && v.epaisseur > 0)) return { vide: "Entrez la surface, le format, le joint et l’épaisseur." };
      const j = v.joint * v.epaisseur * (v.longueur + v.largeur) / (v.longueur * v.largeur) * k.joint, colle = v.colle > 0 ? v.surface * v.colle : 0;
      const e = borne(v.epaisseur * 3, 14, 50), g = borne(v.joint * 4, 6, 40), y = 92 - e;
      return { res: { joint: nb(j, 0), jointTotal: nb(j * v.surface / 1000, 1), colle: nb(colle, 0), sacs: nb(plafond(colle / k.sac), 0) }, alerte: colle ? "" : "Colle\u00a0: lisez la consommation sur la fiche du produit.",
        croquis: feuille("Joint et colle, vus en coupe", 150, { layers: [R("beton", 20, 104, 320, 36), R("enduit", 20, 92, 320, 12), R("carrelage", 20, y, 160 - g / 2, e, true), R("carrelage", 180 + g / 2, y, 160 - g / 2, e, true), R("platre", 180 - g / 2, y, g, e)],
          formes: [coteH(y - 12, 180 - g / 2, 180 + g / 2), coteV(350, y, 92)], etiquettes: [T(`joint ${nb(v.joint)} mm`, 180, y - 20), T(`${nb(v.epaisseur)} mm`, 344, y - 8, "end")] }) };
    }
  },
  "faux-plafond": {
    calc(v, k) {
      if (!(v.a > 0 && v.b > 0)) return { vide: "Entrez la longueur et la largeur de la pièce." };
      const S = v.a * v.b, s = Math.min(290 / v.a, 150 / v.b), w = v.a * s, h = v.b * s, x0 = (360 - w) / 2, y0 = 12, lp = k.longueur * s, hp = k.largeur * s, serre = lp < 4 || hp < 2, layers = serre ? [R("platre", x0, y0, w, h, true)] : []; // très grande pièce : les plaques seraient plus fines que le trait
      let rang = 0;
      for (let y = 0; !serre && y < h - .5; y += hp, rang++) for (let x = rang % 2 ? -lp / 2 : 0; x < w - .5; x += lp) { const a = Math.max(0, x), b = Math.min(w, x + lp), c = Math.min(h, y + hp), ent = b - a > lp - .5 && c - y > hp - .5; layers.push(R(ent ? "platre" : "enduit", x0 + a, y0 + y, b - a, c - y, ent)); }
      return { res: { surface: nb(S, 2), rives: nb(2 * (v.a + v.b), 2), plaques: nb(plafond(S / (k.longueur * k.largeur)), 0) },
        croquis: feuille("Plaques à joints décalés, vues de dessous", y0 + h + 34, { layers, etiquettes: [T(`${nb(v.a)} × ${nb(v.b)} m`, 180, y0 + h + 22)] }) };
    }
  },
  "isolation": {
    calc(v) {
      if (!(v.epaisseur > 0 && v.lambda > 0)) return { vide: "Entrez l’épaisseur et la conductivité de la fiche." };
      const r = v.epaisseur / 1000 / v.lambda, e = borne(v.epaisseur * .6, 12, 130), x = 180 - e / 2;
      return { res: { r: nb(r, 2) }, alerte: v.lambda > 1 ? "Conductivité très haute pour un isolant\u00a0: relisez la fiche." : "",
        croquis: feuille(`Isolant de ${nb(v.epaisseur)} mm, vu en coupe`, 156, { layers: [R("brique", x - 40, 14, 40, 100), R("isolant", x, 14, e, 100), R("brique", x + e, 14, 28, 100)], formes: [coteH(128, x, x + e), { cls: "elec", d: `M20 64H${(x - 56).toFixed(1)}m-10 -7l10 7l-10 7` }],
          etiquettes: [T("chaleur", 20, 52, "start"), T(`${nb(v.epaisseur)} mm`, 180, 148)] }) };
    }
  }
};

/* Constantes d'un outil : { cle: { v, c } } -> nombres, et leur texte d'origine pour les phrases. */
function constantes(o) { const k = { txt: {} }; for (const [cle, x] of Object.entries(o.k || {})) { k[cle] = val(x.v); k.txt[cle] = x.v; } return k; }
function calculer(o, saisie) {
  const v = {}; for (const c of o.champs) v[c.id] = val(saisie[c.id] ?? c.defaut);
  if (!C[o.id]) return { vide: "Calcul absent." };
  if (Object.values(v).some(x => x > 99999)) return { vide: "Ce nombre est trop grand. Vérifiez la saisie.", croquis: calculer(o, {}).croquis }; // une touche restée appuyée, pas une mesure de chantier
  return C[o.id].calc(v, constantes(o));
}
const api = { calculer, connus: Object.keys(C) };
if (typeof window !== "undefined") window.Calculs = api; else globalThis.Calculs = api;
})();
