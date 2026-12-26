// Recherche du guide : mots entiers d'abord, fiches d'abord, fautes de frappe tolérées. Sans page, pour que le build puisse la mettre à l'épreuve.
(() => {
  const plier = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f\u0640\u064b-\u0655\u0670]/g, "").replace(/[’ʼ]/g, "'").replace(/[\u00a0\u202f]/g, " ").toLowerCase(); // accents français et voyelles arabes ; l'apostrophe du guide et celle du clavier sont la même
  const VIDES = new Set("a au aux avec ce ces d dans de des du en est et il l la le les leur ne ou par pas pour qu que qui sa se ses si son sur un une y quel quelle quels quelles lequel laquelle comment pourquoi quand combien faut".split(" ")); // « quelle brique » cherche une brique, pas le mot « quelle »
  const QUESTION = /^(quell?|quelle?s?|lequel|laquelle|comment|pourquoi|quand|combien)$/, question = q => { const l = bruts(q); return l.length > 0 && l.every(w => VIDES.has(w) || QUESTION.test(w) || /^\p{L}$/u.test(w)) && (l.length === 1 || l.some(w => QUESTION.test(w))) && !(l.length === 1 && VIDES.has(l[0]) && l[0].length > 1 && !QUESTION.test(l[0])); }; // une question sans son sujet, ou une seule lettre : le mot n'est pas encore écrit
  const singulier = m => m.length > 3 && !/\d/.test(m) ? m.replace(/[sx]$/, "") : m;
  const bruts = t => plier(t).replace(/œ/g, "oe").match(/\d+(?:[.,]\d+)?|\p{L}[\p{L}\p{N}]*/gu) || [], decouper = t => bruts(t).map(singulier);
  const POIDS = { Fiche: 14, "Matériau": 14, Outil: 12, Choix: 5.5, "Étape": 6, "Point d’arrêt": 5, "Règle": 5, "Définition": 5, Darija: 4, Conflit: 1 };
  const poids = type => POIDS[type] ?? (type.startsWith("Étape") ? POIDS["Étape"] : 0);
  const NOTES = [[12, 8], [10, 7], [5, 3]]; // titre, mots-clés, corps : mot entier, début de mot
  // entrée : { type, titre, cles (mots-clés cachés), corps, ... } ; index : mot -> pages où il est, avec sa note. L'ordre d'arrivée départage.
  const nouvelIndex = () => ({ entrees: [], voc: new Map() });
  function ajouter(index, e) {
    const n = index.entrees.push(e) - 1, vus = new Map(), champs = [decouper(e.titre), decouper(e.cles), decouper(e.corps)]; e.nb = champs[0].length;
    champs.forEach((l, i) => l.forEach((w, k) => { const plein = !k && i < 2 ? [13, 11.5][i] : NOTES[i][0], v = vus.get(w); if (!v) vus.set(w, [n, plein, NOTES[i][1]]); else if (plein > v[1]) v[1] = plein; })); // le premier mot d'un titre, ou des mots-clés, est le mot principal
    for (const [w, v] of vus) { const l = index.voc.get(w); if (l) l.push(v); else index.voc.set(w, [v]); }
  }
  function indexer(entrees) { const index = nouvelIndex(); for (const e of entrees) ajouter(index, e); return index; }
  function distance(a, b, max) { // Levenshtein borné, deux lettres échangées comptent pour une faute
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let av = [], pr = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) { const li = [i]; let mini = i;
      for (let j = 1; j <= b.length; j++) { li[j] = Math.min(pr[j] + 1, li[j - 1] + 1, pr[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) li[j] = Math.min(li[j], av[j - 2] + 1); mini = Math.min(mini, li[j]); }
      if (mini > max) return max + 1; av = pr; pr = li; }
    return pr[b.length];
  }
  function noter(index, mots) { // meilleure note de chaque page pour un mot, ou pour ses corrections possibles
    const notes = new Map(), garder = (n, x) => { if (x > (notes.get(n) || 0)) notes.set(n, x); };
    for (const w of [].concat(mots)) { const entier = singulier(w), seul = /^\d/.test(w) || (w.length < 4 && index.voc.has(entier)); // « prix » ne doit pas trouver « prise » : le pluriel ne joue que pour le mot entier. Un nombre ou un sigle connu (« 2,5 », « PER ») se cherche en entier : « PER » n'est pas « permis »
      if (seul) { for (const v of index.voc.get(entier) || []) garder(v[0], v[1]); continue; }
      for (const [x, l] of index.voc) { if (x === entier) for (const v of l) garder(v[0], v[1]); else if (x.startsWith(w)) { const part = .6 + .4 * w.length / x.length; for (const v of l) garder(v[0], v[2] * part); } } }
    return notes;
  }
  function chercher(index, q, max = 24) {
    let mots = bruts(q); const pleins = mots.filter(w => !VIDES.has(w) && (w.length > 1 || /\d/.test(w))); if (pleins.length) mots = pleins; else mots = mots.filter(w => w.length > 1);
    if (!mots.length) return { mots, liste: [], vide: true };
    const connus = [...index.voc.keys()]; let corrige = false;
    mots = mots.map(w => { // un mot inconnu devient le mot le plus proche du guide
      if (w.length < 5 || /\d/.test(w) || index.voc.has(singulier(w)) || connus.some(x => x.startsWith(w))) return w;
      const lim = w.length > 7 ? 2 : 1; let d0 = lim, proches = [];
      for (const x of connus) { const d = distance(w, x, d0); if (d < d0) { d0 = d; proches = [x]; } else if (d === d0) proches.push(x); }
      if (proches.length) corrige = true; return proches.length ? proches.sort((a, b) => index.voc.get(b).length - index.voc.get(a).length).slice(0, 8) : w;
    });
    const notes = mots.map(w => noter(index, w)), sommes = new Map();
    for (const m of notes) for (const [n, x] of m) { const s = sommes.get(n); if (s) { s[0] += x; s[1]++; } else sommes.set(n, [x, 1]); }
    const trier = tous => { const l = []; for (const [n, [s, vus]] of sommes) { if (tous && vus < mots.length) continue; const e = index.entrees[n]; l.push([n, s / mots.length + poids(e.type) + 4 * Math.min(1, vus / Math.max(1, e.nb)) + (tous ? 0 : 20 * vus / mots.length)]); }
      return l.sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, max).map(x => x[0]); };
    let rangs = trier(true), partiel = false; if (!rangs.length && mots.length > 1) { rangs = trier(false); partiel = rangs.length > 0; }
    if (corrige) mots = mots.map(w => !Array.isArray(w) ? w : w.map(x => [x, rangs.length ? noter(index, x).get(rangs[0]) || 0 : 0]).sort((a, b) => b[1] - a[1])[0][0]); // on affiche la correction retenue par la première réponse
    const liste = rangs.map(n => index.entrees[n]);
    return { mots, liste, corrige, partiel };
  }
  // Les points d'arrêt ne sont écrits qu'une fois, dans guide.json : ils reprennent ici leur place, derrière les règles de leur fiche.
  function avecArrets(liste, etapes) {
    const fiches = new Map(etapes.flatMap(e => e.fiches.map(f => [f.id, f]))), deFiche = r => r && ["Fiche", "Matériau", "Règle", "Choix"].includes(r.type) && fiches.get(r.lien);
    return liste.flatMap((r, i) => { const f = deFiche(r); return !f || deFiche(liste[i + 1]) === f ? [r] : [r, ...f.arrets.map(a => ({ type: "Point d’arrêt", titre: a.ordre, lien: f.id, sous: f.titre, texte: a.verif || "", arret: a.id, code: a.code }))]; });
  }
  // Toutes les réponses, rangées dans un ordre qui ne change jamais ; dans chaque groupe, l'ordre de la recherche. Les règles d'une même fiche restent ensemble.
  const GROUPES = [["fiches", "Fiches"], ["materiaux", "Matériaux"], ["etapes", "Étapes"], ["arrets", "Points d’arrêt"], ["regles", "Règles et choix"], ["outils", "Outils"], ["mots", "Mots"], ["valeurs", "Valeurs"]];
  const groupeDe = t => t === "Fiche" ? "fiches" : t === "Matériau" ? "materiaux" : t.startsWith("Étape") ? "etapes" : t === "Point d’arrêt" ? "arrets" : t === "Règle" || t === "Choix" ? "regles" : t === "Outil" ? "outils" : t === "Darija" || t === "Définition" ? "mots" : "valeurs";
  function grouper(liste) {
    const g = new Map(GROUPES.map(([id]) => [id, []])); for (const e of liste) g.get(groupeDe(e.type)).push(e);
    const parFiche = new Map(); for (const e of g.get("regles")) { const l = parFiche.get(e.lien); if (l) l.push(e); else parFiche.set(e.lien, [e]); } g.set("regles", [...parFiche.values()].flat());
    return GROUPES.map(([id, nom]) => ({ id, nom, liste: g.get(id) })).filter(x => x.liste.length);
  }
  // La pièce que l'on cherche : son nom porte les mots de la question que le titre de sa page n'a pas
  function piece(e, mots) {
    const a = (l, w) => l.some(x => x === singulier(w) || x.startsWith(w)), titre = decouper(e.titre), reste = mots.filter(w => !a(titre, w)); if (!e.pieces || !reste.length) return null;
    return e.pieces.map(([id, nom]) => ({ id, nom, l: decouper(nom) })).filter(p => reste.every(w => a(p.l, w))).sort((x, y) => x.l.length - y.l.length)[0] || null;
  }
  // Un mot de l'index tel qu'il est écrit dans le guide, accents compris
  const ecrit = (index, x) => { for (const [n] of (index.voc.get(x) || []).slice(0, 12)) { const e = index.entrees[n], m = `${e.titre || ""} ${e.corps || ""} ${e.cles || ""}`.match(/\p{L}+/gu)?.find(m => singulier(plier(m).replace(/œ/g, "oe")) === x); if (m) return m.toLowerCase(); } return x; };
  // Rien trouvé : les mots du guide qui ressemblent le plus à ce qu'on a tapé
  function proches(index, q, n = 4) {
    const w = singulier(bruts(q).sort((a, b) => b.length - a.length)[0] || ""); if (w.length < 3) return []; const l = [];
    for (const [x, pages] of index.voc) { if (x.length < 4 || /\d/.test(x)) continue; const d = distance(w, x, 4), debut = [...w].findIndex((c, i) => c !== x[i]), meme = debut < 0 ? w.length : debut; if (d <= 4 || meme >= 3) l.push([x, d - meme * 1.2 - Math.min(2, pages.length / 12)]); }
        return [...new Set(l.sort((a, b) => a[1] - b[1]).slice(0, n * 2).map(x => ecrit(index, x[0])).filter(Boolean))].slice(0, n);
  }
  globalThis.Recherche = { plier, nouvelIndex, ajouter, indexer, chercher, grouper, GROUPES, proches, ecrit, piece, avecArrets, question };
})();
