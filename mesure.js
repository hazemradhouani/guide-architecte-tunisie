// Mesure des visites (site public seulement), sans question posée : décision de l'auteur, 23 déc. 2026. Le lecteur peut l'arrêter dans Réglages.
// site.mjs pose les codes et l'adresse, et n'ajoute ce fichier que si app/src/mesure.json porte les codes.
(() => {
  const CONTENEUR = "GTM-TGB7HWDD", ID = "G-Z4ZBT35ZWQ", ADRESSE = "https://hazemradhouani.github.io/guide-architecte-tunisie/", CLE = "guide-mesure", RACINE = new URL(".", location.href).pathname, $ = s => document.querySelector(s);
  let arretee = false, lance = false, derniere = "", precedente = document.referrer;
  try { arretee = localStorage.getItem(CLE) === "non"; } catch (e) { /* stockage interdit : l'arrêt vaut pour la visite */ }

  function gtag() { window.dataLayer.push(arguments); } // Google attend l'objet arguments, pas un tableau
  function lancer(vue) {
    lance = true; window.dataLayer = window.dataLayer || [];
    gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" }); // des visites comptées, jamais de publicité
    // Tout est posé AVANT « js » : le conteneur compte lui-même la première page, à cette adresse. Posé après, il la compterait à l'adresse nue
    gtag("set", { allow_google_signals: false, allow_ad_personalization_signals: false, cookie_domain: "none", cookie_path: RACINE, cookie_expires: 34128000, cookie_flags: "SameSite=Lax;Secure", ...vue });
    gtag("js", new Date());
    const s = document.createElement("script"); s.async = true; s.src = "https://www.googletagmanager.com/gtm.js?id=" + CONTENEUR;
    (self.requestIdleCallback || setTimeout)(() => document.head.append(s), { timeout: 1200 }); // le premier dessin d'abord
  }
  // Google ignore ce qui suit « # » : chaque page du guide part donc sous une adresse à elle, avec son titre
  addEventListener("guide:page", e => {
    const nom = e.detail; if (nom === "reglages") reglage(); if (arretee) return;
    const lieu = ADRESSE + (nom === "accueil" ? "" : nom); if (lieu === derniere) return;
    const campagne = lance ? "" : new URLSearchParams([...new URLSearchParams(location.search)].filter(([k]) => /^utm_(source|medium|campaign)$/.test(k))).toString();
    const vue = { page_location: lieu + (campagne && "?" + campagne), page_title: nom === "accueil" ? "Présentation" : ($("#vue h1")?.textContent || nom).replace(/\s+/g, " ").trim(), page_referrer: precedente };
    if (lance) { gtag("set", vue); gtag("event", "page_view", vue); } else lancer(vue); derniere = precedente = lieu;
  });

  function effacer() { for (const c of document.cookie.split("; ")) if (/^_ga/.test(c)) document.cookie = `${c.split("=")[0]}=; Max-Age=0; path=${RACINE}; SameSite=Lax; Secure`; }
  function reglage() {
    const d = document.createElement("div"); d.className = "reglage";
    d.innerHTML = `<label for="r-mesure"><span id="lib-r-mesure">Mesure des visites</span><span class="aide" id="aide-r-mesure">Google Analytics, pour Hazem Radhouani\u00a0: cookies, pages ouvertes, appareil, ville approximative. Données traitées hors de Tunisie.</span></label><button class="interrupteur" type="button" role="switch" id="r-mesure" aria-checked="${!arretee}" aria-labelledby="lib-r-mesure" aria-describedby="aide-r-mesure"></button>`;
    $("#vue .reglages > div").append(d); $("#r-mesure").addEventListener("click", e => {
      arretee = !arretee; try { arretee ? localStorage.setItem(CLE, "non") : localStorage.removeItem(CLE); } catch (x) { /* l'arrêt vaut pour la visite */ }
      e.currentTarget.setAttribute("aria-checked", String(!arretee)); window["ga-disable-" + ID] = arretee;
      if (arretee) effacer(); else setTimeout(() => location.reload(), 300); // Google ne refait son cookie qu'à neuf, sinon le lecteur compterait deux fois ; 300 ms : l'interrupteur finit sa course
    });
  }
  if (arretee) { window["ga-disable-" + ID] = true; effacer(); }
})();
