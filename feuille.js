/* La feuille (v8, « Mise au net ») : ce que toute page porte. En tête, un grand titre et une phrase ; au pied, une ligne avec le numéro de la fiche, le nom de l'auteur et l'édition.
   L'espace sépare, la taille classe, les traits restent aux dessins. Aucune donnée ici : app.js les passe. */
"use strict";
(() => {
/* Espaces insécables à la française. Une cote ne se lit pas en deux fois : un nombre garde son unité, son signe et ce qu'il numérote, une date reste entière,
   la ponctuation double ne commence jamais une ligne. Sert aux pages, aux feuilles A4 et, au build, au texte de index.html. */
const MOIS = "janv\\.|janvier|févr\\.|février|mars|avr\\.|avril|mai|juin|juil\\.|juillet|août|sept\\.|septembre|oct\\.|octobre|nov\\.|novembre|déc\\.|décembre";
const LIENS = [
  [/(?<![\p{L}\d.,])(\d{1,3}) (?=\d{3}(?!\d))/gu, "$1\u00a0"], // 10 000
  [/(\d) (?=(?:[cmµk]?m[²³]?|ml|mL|k?g|t|[Mk]?Pa|N|kN|daN|°C|K|%|‰|h|min|m?s|jours?|semaines?|mois|ans?|heures?|minutes?|fois|dinars?|m?bar|k?V|m?A|kVA|k?Wh?|BTU|dB|lx|[Ll]|[MkmΔ]?Ω|IΔn|In|Ø)(?![\p{L}\d'’]))/gu, "$1\u00a0"],
  [/(\d\u00a0h) (?=\d\d(?!\d))/g, "$1\u00a0"], // 1 h 30
  [new RegExp(`(\\d|1er) (?=(?:${MOIS})(?![\\p{L}]))`, "gu"), "$1\u00a0"], [new RegExp(`(\\d\\u00a0|1er\\u00a0)(${MOIS}) (?=\\d{4})`, "gu"), "$1$2\u00a0"], // 29 mai 2024
  [/(\d|[²³%)]|(?<![\p{L}\d])\p{L}{1,3}) (?=× ?\S)/gu, "$1\u00a0"], [/(\d) (?=± ?\d)/g, "$1\u00a0"], [/× (?=\S)/g, "×\u00a0"], // 20 × 20 mm
  [/(?<=^|[ (])([\p{L}Δλ/]{1,3}) (?=[≤≥<>=≈] ?\d)/gu, "$1\u00a0"], [/([≤≥<>=≈±+−]) (?=\d)/g, "$1\u00a0"], [/(?<=[\s,(])-(?=\d+(?:,\d+)?\s?%)/g, "−"], // E/C < 0,55 ; ± 3 % ; +25 %, −0 %
  [/(\d) à (?=\d)/g, "$1\u00a0à\u00a0"], // 8 à 12 %
  [/(?<![\p{L}\d])(n°|§|(?:art|al|p|doc|cl|réf|fig|chap|vol)\.|articles?|étapes?|fiches?|chapitre|annexe|tableau|classe|type|DTU|NT|NF|EN|ISO|CEI|IEC|CPA|CEM|FeE|HA|HRS|Ø) (?=\d)/giu, "$1\u00a0"], // art. 41
  [/ (?=:(?:\s|$))/g, "\u00a0"], [/ (?=[;!?»])/g, "\u202f"], [/« /g, "«\u202f"]
];
const fr = s => { let t = String(s ?? ""); if (t.includes(" ")) for (const [re, par] of LIENS) t = t.replace(re, par); return t; };
const brut = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); // un attribut que le code relit : aucun signe changé
const esc = s => brut(fr(s));

/* Icônes tracées pour le guide : bouts francs, angles vifs, un seul trait à toutes les tailles (.ico, styles.css). Les obliques sont à 45 degrés, les graduations égales, l'octogone régulier */
const ICO = {
  parcours: '<path d="M12 1.5v3M12 11v2M12 19.5v3"/><circle cx="12" cy="7.75" r="3.25"/><circle cx="12" cy="16.25" r="3.25"/>',
  atlas: '<path d="M1.5 20.5h21M6 20.5V8M18 20.5V8M3.5 8h17M6 14.25h12M12 8V4.5"/>',
  controles: '<path d="M3 4.5h18v15H3zM3 15.5h18"/><path d="m8.5 9.5 2.5 2.5 4.5-4.5"/>',
  materiaux: '<path d="M1.5 6.5h21v11h-21z"/><path d="M5 10h3.5v4H5zM10.25 10h3.5v4h-3.5zM15.5 10H19v4h-3.5z"/>', // une brique creuse vue en bout
  outils: '<path d="M1.5 7.5h21v9h-21zM5 7.5v3.5M8.5 7.5v5.5M12 7.5v3.5M15.5 7.5v5.5M19 7.5v3.5"/>',
  lexique: '<path d="M4 3.5h16v17H4zM8 3.5v17M11.5 8.5h5M11.5 12h5"/>',
  reglages: '<path d="M3 7h18M3 17h18M9 4v6M15.5 14v6"/>', sources: '<path d="M4 2.5h16v19H4zM4 16h16M12.5 16v5.5M7.5 7h9M7.5 11h6"/>',
  remarque: '<path class="nuage" pathLength="1" d="M4.5 6.5A2.9 2.9 0 0 1 9.5 5A2.9 2.9 0 0 1 14.5 5A2.9 2.9 0 0 1 19.5 6.5A3.1 3.1 0 0 1 20.5 12A3.1 3.1 0 0 1 19.5 17.5A2.9 2.9 0 0 1 14.5 19A2.9 2.9 0 0 1 9.5 19A2.9 2.9 0 0 1 4.5 17.5A3.1 3.1 0 0 1 3.5 12A3.1 3.1 0 0 1 4.5 6.5Z"/><path d="M8.5 10.25h7M8.5 13.75h4.5"/>', // nuage de révision : ce qu'un architecte trace autour de ce qui est à revoir
  loupe: '<circle cx="10.5" cy="10.5" r="6.75"/><path d="m15.5 15.5 6 6"/>',
  menu: '<path d="M3 6.5h18M3 12.5h18M3 18.5h18"/>',
  bas: '<path d="m5.5 9 6.5 6.5L18.5 9"/>', suiv: '<path d="m9 5.5 6.5 6.5L9 18.5"/>', prec: '<path d="M15 5.5 8.5 12l6.5 6.5"/>',
  lire: '<path d="M7.5 5v14l11.5-7z" fill="currentColor"/>', pause: '<path d="M7 5.5h2.5v13H7zM14.5 5.5H17v13h-2.5z" fill="currentColor"/>', fermer: '<path d="m5.5 5.5 13 13M18.5 5.5l-13 13"/>',
  situer: '<circle cx="12" cy="12" r="5"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>',
  coche: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  telecharger: '<path d="M5 2.5h9.5L19 7v14.5H5z"/><path d="M14.5 2.5V7H19M12 10v7.5M8.75 14.25 12 17.5l3.25-3.25"/>',
  agrandir: '<path d="M14.5 3.5h6v6M20 4l-6.5 6.5M9.5 20.5h-6v-6M4 20l6.5-6.5"/>', plus: '<path d="M12.5 5v15M5 12.5h15"/>', moins: '<path d="M5 12.5h15"/>', tout: '<path d="M3.5 9V3.5H9M20.5 9V3.5H15M3.5 15v5.5H9M20.5 15v5.5H15"/>',
  faux: '<circle cx="12" cy="12" r="9.25"/><path d="m8.5 8.5 7 7M15.5 8.5l-7 7"/>', juste: '<circle cx="12" cy="12" r="9.25"/><path d="m7.5 12.5 3 3 6-6"/>'
};
const ico = (n, c = "") => `<svg class="ico${c ? " " + c : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="square" stroke-miterlimit="10" aria-hidden="true">${ICO[n]}</svg>`;

/* La tête d'une page : son titre, puis la phrase qui dit pourquoi elle existe */
const tete = ({ titre, dit = "", note = "", reste = "" }) => `<header class="tete"><h1>${titre}</h1>${dit ? `<p class="vh">${dit}</p>` : ""}${note ? `<p class="note">${note}</p>` : ""}${reste}</header>`;

/* Le pied d'une page : la remarque, puis une seule ligne. Le nom de l'auteur y est une fois, sans lien ni graisse. Le titre de la page ne sert que sur le papier, où l'en-tête n'est pas */
const pied = ({ quoi = "", titre, sous, edition, remarque = false }) => `${remarque ? `<a class="pied-remarque" href="#remarque">${ico("remarque")}<span>Laisser une remarque</span></a>` : ""}<p class="pied-ligne">${quoi ? `<span class="pied-num">${quoi}</span> ` : ""}<span class="pied-titre">${titre}, ${sous}</span> <span class="pied-auteur">Créé par Hazem Radhouani</span> <span class="pied-date">Édition du <span>${edition}</span></span></p>`;

window.Feuille = { fr, brut, esc, ICO, ico, tete, pied };
})();
