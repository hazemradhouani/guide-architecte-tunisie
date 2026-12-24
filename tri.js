/* Le tri (v8) : un seul composant pour choisir, partout dans le guide. Une rangée de cases, chacune avec son nom et, au besoin, son compte exact. Filtrer : la case choisie s'inverse.
   Changer de vue (classe « vues ») : les cases partagent un fond, comme « Faux ou juste ». Un champ de texte si la liste est longue. La page garde la main : elle dit quoi montrer, le tri dit ce qui est choisi. */
"use strict";
(() => {
const { brut, esc } = window.Feuille;
/* cases : [{ v, t, n }] ; une case sans rien à montrer reste là, éteinte, pour que rien ne bouge */
const cases = (l, valeur) => l.map(c => `<button type="button" data-tri="${brut(c.v)}" aria-pressed="${c.v === valeur}"${c.n === 0 && c.v !== valeur ? " disabled" : ""}${c.attr || ""}><span>${esc(c.t)}</span>${c.n === undefined ? "" : `<span class="n" style="min-width:${String(c.n).length}ch">${c.n}</span>`}</button>`).join("");
const html = ({ nom, cases: l, valeur, classe = "", champ }) => `<div class="tri${classe ? " " + classe : ""}"><div class="tri-cases" role="group" aria-label="${esc(nom)}">${cases(l, valeur)}</div>${champ ? `<label class="champ-tri"><span class="vh">${esc(champ.nom)}</span>${window.Feuille.ico("loupe")}<input type="search" id="${champ.id}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="${esc(champ.nom)}" value="${brut(champ.valeur || "")}"></label>` : ""}</div>`;
function brancher(el, { surChoix, surTexte }) {
  const boite = el.querySelector(".tri-cases"); let actif = boite.querySelector('[aria-pressed="true"]')?.dataset.tri ?? "";
  const marquer = v => { actif = v; for (const b of boite.children) b.setAttribute("aria-pressed", String(b.dataset.tri === v)); };
  boite.addEventListener("click", e => { const b = e.target.closest("[data-tri]"); if (!b || b.dataset.tri === actif) return; marquer(b.dataset.tri); surChoix(actif); });
  el.querySelector("input")?.addEventListener("input", e => surTexte(e.target.value));
  return { get valeur() { return actif; }, marquer,
    compter(l) { for (const c of l) { const b = boite.querySelector(`[data-tri="${CSS.escape(c.v)}"]`); if (!b) continue; b.querySelector(".n").textContent = c.n; b.disabled = c.n === 0 && c.v !== actif; } } };
}
window.Tri = { html, brancher };
})();
