// Hors ligne. Une version = un jeu complet de fichiers vérifiés, jamais un mélange ; la suivante sert à l'ouverture d'après.
const PREFIXE = "guide-architecte-tn-", CACHE = PREFIXE + "l-9a96b59e1a16", FICHIERS = {
 "app.js": "DcezceVI4pBYJ+t//WyXCkCgOPJZkNxrE0cJpPBSrUo=",
 "calculs.js": "qe179PffC/dwA9Y+5+8VOE49yxn2ykq+Y/6pdkBrnDY=",
 "data/etapes/E01.json": "r6DdAdfG69PiM7eLZouyA7Y0eueuiyFuyY+TIaVUJxk=",
 "data/etapes/E02.json": "533Ycgr+vCmBqTJOyQqrKIzjLcBrcRl54A442ARvwkM=",
 "data/etapes/E03.json": "Frdnvqwa/4EQ3HzlO8keQj3IaClJ2H1k3S4h3wUyPj0=",
 "data/etapes/E04.json": "V8w12uNI1x73ABeag1ZatOtvdkR1J3VfUzCBF8VItt4=",
 "data/etapes/E05.json": "gYtWzIlJoR10fnMxXY3iFwCFg3Jzkw7Ok5temPaTATo=",
 "data/etapes/E06.json": "Vw+B1Ks3F7kJKPYOyl8tprzEyLHflEvP94yLfxU5EEg=",
 "data/etapes/E07.json": "k8xANtsBRp0Vlie675ofAiAFIP7GSKg/WUey6P11h1U=",
 "data/etapes/E08.json": "0JsgJbab00r1F0jQ6p0Ta9luK3BiEirEEmnBiwt2h3Y=",
 "data/etapes/E09.json": "Up2dNNpuHfw6VH6QVlH239VKJTjLRnqyiqwlF9EE8eg=",
 "data/etapes/E10.json": "ZMwO+05eOqcboJmF3VoNf1aXL7F2gnW70OQWjBMN3LQ=",
 "data/etapes/E11.json": "xxVuJ10n8xBrjDwRr2BLoxOoQBlHy0caTEE4lB7JMWo=",
 "data/etapes/E12.json": "L3J6rnrSNmhXG1UN7+gB/wGFFwmkZnvi3SQzyJVNR84=",
 "data/etapes/E13.json": "q40h1MJbvxhl0PBBGdZPMKEJmUeTJqSYvXrSi9cC8E0=",
 "data/etapes/E14.json": "D7JyxUjUcpsM9EzXNdbhjvQukwgMtwr1tfTcwxdcezQ=",
 "data/etapes/E15.json": "hUo0fFSaGmJWqNzUoTelHFW8s/XE9ulzvK0WdSEnQbo=",
 "data/etapes/E16.json": "N0uAPpDTtiXTACj7wV0WNqzG2aAW4Z2TA3+qsjLQ2rM=",
 "data/etapes/E17.json": "kIb2jdGfI23d8JGBOm0jf6eGDqFJDprtajayNnEAG+M=",
 "data/etapes/E18.json": "aqmWsCA+zGXLVTzDR+oPuED5ZC3VZ5n+lYcO8ICr2P8=",
 "data/etapes/M1.json": "yr+zfIq7bCG6S/p/ETKp9ol9+gPp3Nn4HCbADZ8svk8=",
 "data/etapes/M2.json": "tK/wRPxmTcZgdvfnUcV94LGo2RAo6fSknMO06WluIdE=",
 "data/etapes/M3.json": "84M59Pou4K3yZwN6qmYigSYDiQxhVVDlbJ3N+dPNb84=",
 "data/etapes/M4.json": "/nk6UJfuHHdKSsD+Gjftm65Rpr7lN7MOkfZK64ZwROU=",
 "data/guide.json": "8gka/rcfzChY9L47aJ+tJoKY6ReduGCjplMl3x9Hm68=",
 "data/lexique.json": "QDuo6P8CasPVlvOcQT4JpOAokP/Uil0FEiMDwAejXFM=",
 "data/preuves.json": "HOHdtOlFzkkW0MzLU2SV78+YmtUgkDP8gzmf2x1exxY=",
 "data/preuves/E01.json": "06PBpK+Y91NSDVPWP8KvDCwh6QBf2FtOil+w1RWxPYg=",
 "data/preuves/E02.json": "408CIzPq1SSzchPkxk3ZYFLIsAZIvSm6YJv3cKk8ZLs=",
 "data/preuves/E03.json": "QNmEX9oS9K9OUwhuoXJRBLN+pCGji5gkreEcbdd7eHU=",
 "data/preuves/E04.json": "9w3drJaWBuDbFtkrk3BnmImy3Qttyq07vbi+A8Rruus=",
 "data/preuves/E05.json": "vgbfRcjkZnpQAMiryJ1TDdqywKTxkw4A83EH62AwLbI=",
 "data/preuves/E06.json": "N1L4o+VYLsKQWm7WZNkYxfd3hCjnj4piUWS8PY3YWXU=",
 "data/preuves/E07.json": "t3cblIv5KBZxw6+scDag3LLldJ/2Tn4iQ5NDqCu9Weo=",
 "data/preuves/E08.json": "bILsJeySDuO2LRBddJ2qjcH33//6nMPkEFo3IKDdwBw=",
 "data/preuves/E09.json": "89Y5spNw+xKMbuC8SSpTiAP1aNU1vuMhoqYjUrJ0+t8=",
 "data/preuves/E10.json": "Jx2Vb+1D+jn2xvoe3zhd9dqZ/1bst2DAVft79l00Twc=",
 "data/preuves/E11.json": "8NdKuGvfgracAMpv4x4DTMSUAUoOlKrQvPQk/Z6UjCE=",
 "data/preuves/E12.json": "2h1suuZ0oqrS4waugoV5Li/9t7NA8J3aFLttKnPTTJs=",
 "data/preuves/E13.json": "0jzBuxo2CPWd5bLaDvohV9POR31o5+Cn1chPeLB7HTU=",
 "data/preuves/E14.json": "WXPlJMfM7F8/D/znXMR5kegQoUIcue03M4rq7c5X7yY=",
 "data/preuves/E15.json": "VcC0dPpYF3Z8R3uuYdMGg5s3ltr4OPusL/XzjjoXzB0=",
 "data/preuves/E16.json": "Vovt/sbQK9rGMxPycZqTW1jKBkAbMInajAq38Pu7v1I=",
 "data/preuves/E17.json": "hi4WxnW2WnOsdNL+sV9p0cogcrntC1lUdUxri2Fzfwc=",
 "data/preuves/E18.json": "xySi3NUPoiKtJK3JaT3dbdRQM5tscrPet8JQjbyh7QE=",
 "data/preuves/M1.json": "C9xwfpgBStkNYQE+zfKZFwWlJKQGgBWoWRAmdHOVuUI=",
 "data/preuves/M2.json": "8VmS5E6L1iWswII9LgJtDST9YYiCKOW6846hpbZRtwk=",
 "data/preuves/M3.json": "VBC9IbVUvOb0PSVO61ooNccv6s/S1GBLTSWLOAKgWHc=",
 "data/preuves/M4.json": "+zPLiFTkHN2DpOKYUxNmZPfdQfgse7VZStop3ijvTO4=",
 "data/recherche.json": "rhuPumpkFMEj19UwyarkNJOS+mLo2y4ZBffSRVE50s0=",
 "data/vignettes.json": "O305vGMQU1M1tWhIt5IbuyL9U9TjyHbabMBpkkxdvag=",
 "feuille.js": "X/Kp+b+9MlpRFovDgyxWEf1YY3BBxqHwIetW73sF7Ws=",
 "guide.webmanifest": "er6UrgfZ19oNSbxD18RLTPGiNtBCQSIOVsUcicJRPOU=",
 "hors-ligne.js": "VKxHTMCPrfZPcYdixgLZ+i3VhT1TzVcfPEKj5H8fSKQ=",
 "icones/icone-180.png": "MUUAKf22CcOJBMEtuwVSs9mBxZrG9Qg/2bePAJd2I2Q=",
 "icones/icone-192.png": "W4BC3JyjEz/vw9+HWZs+FDpu59H4koc5kqXYxk1DfzQ=",
 "icones/icone-512.png": "7TXlElg4c9vjvE16MAV4oJIFEzrJatbQTtJ1gjwaJQA=",
 "icones/icone.svg": "WDQhmDqvug0ycWM14jdO1a55T9Cf8L02tEEQS8chXbE=",
 "index.html": "vsugQjFHK0YdEQOyEyDO6QZOl4mRZjY1Ff/8PR4RM5M=",
 "mesure.js": "8FUvcYKJN38THXyzRHC+C7V1xK1Gl8gW4h7bYmhru9M=",
 "mouvement.js": "mAseFMSm8AfhE2dQK4Yoku/zIj+MvRU2s51jEWWxOyY=",
 "pdf/jspdf.umd.min.js": "5lUfzcMvCdaFOyxRJtGNAdlEfg2mGKQaEevu4PbCDVQ=",
 "pdf/svg2pdf.umd.min.js": "hNgbHhVkGr1SScMR7MrtTFGrT0CDkViJvl0nn1K6s78=",
 "planche.js": "iRMZxFmNp9xAkUi4JyNE2hurq3eDTdCcn0c8iNVJdZc=",
 "polices/Archivo-latin.woff2": "46KOreIakAxxVaJHdX9LKDTAe7fvB61++lXOuqwej14=",
 "polices/Archivo-signes.woff2": "IwVKFavK6UtMB5n6WntJZL6vcJadFEotTDisTSnnPdw=",
 "polices/IBMPlexMono-Medium.woff2": "M/rzB/pgMftAYidtcyCm1jLeiQy7NHV2/YDPoBB3vCU=",
 "polices/IBMPlexMono-Regular.ttf": "fG+93KS3AL6Rj19hg9m9RGT6Qn/kNfC0gNd/4ruMWkM=",
 "polices/IBMPlexSans-Regular.ttf": "tH69crXOU7YPkJAz/4TW/BI1jMFH4pgfjDIa0/NiRrY=",
 "polices/IBMPlexSans-SemiBold.ttf": "xREZsl9KKW2itm7fMgG5qhc1CR7X78H8oDEzRvOFGk0=",
 "polices/PlexSans-greek.woff2": "9ZjdBwDxVeL6z6qOz6ys45fUwsFT6c43q3rTEOhQW8I=",
 "polices/PlexSans-latin.woff2": "4ikehCz1rxZxIqIogadAx/Ldp3FvHozXZoAmT0qFlHA=",
 "polices/PlexSans-latinext.woff2": "0WDiCSCuTWVWUY01LTryenTpsN49j+F7HBBE/HWqL4E=",
 "polices/PlexSans-signes.woff2": "41mtFlyX1q5surbQUMcpAbMRLAa7GtHtQc/5WakMQJc=",
 "polices/PlexSansCondensed-latin-500.woff2": "47T9l/0gvHD9pm2NXwdF2NaVgGigJMtHJLvB/7bLwYM=",
 "polices/PlexSansCondensed-latin-600.woff2": "PXKgkjxYMDWLCo4lsliuytvsv1QrbumiXzh4A+N9Vrk=",
 "polices/PlexSansCondensed-signes-500.woff2": "2AVkB6JZ4Eb1E3d6i7dhK7kaLulV0YwT07XA+5XYG4k=",
 "polices/PlexSansCondensed-signes-600.woff2": "jROOkhSHcuovWx3ks7vI29SQL1M7lgU6WiKn82JQbOk=",
 "recherche.js": "wZUt4vrD8CNKTZXnHsWJZ2AjDNTDFVDh6rY+3r0LVpM=",
 "rendu.js": "6MmYL5nGJLaABf56c29WKgy3IkqRJjz6NCvTHtGKn1A=",
 "styles.css": "aDdRPM1N1H950Gksya6ZowcaZH3HJNyn66AD40U8biY=",
 "tri.js": "I2B35/sQvOv6snxLXn1eMTTiFKcs0/ttJ8UvHWbfG9Q="
};
// Les versions sans « l- » s'affichent en tout petit sur un téléphone en vue ordinateur : elles sont remplacées tout de suite, et la page rechargée une fois
const PERIMEE = /^guide-architecte-tn-[0-9a-f]{12}$/;
const base64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
async function garder(cache, f) {
  const r = await fetch(new Request(f, { cache: "no-cache" })); if (!r.ok) throw new Error(f + " " + r.status);
  if (base64(await crypto.subtle.digest("SHA-256", await r.clone().arrayBuffer())) !== FICHIERS[f]) throw new Error("empreinte " + f);
  await cache.put(f, r);
}
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => Promise.all(Object.keys(FICHIERS).map(f => garder(c, f)))).catch(async x => { await caches.delete(CACHE); throw x; }).then(async () => { if ((await caches.keys()).some(n => PERIMEE.test(n))) await self.skipWaiting(); })));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(async l => { await Promise.all(l.filter(n => n.startsWith(PREFIXE) && n !== CACHE).map(n => caches.delete(n))); if (l.some(n => PERIMEE.test(n))) for (const c of await self.clients.matchAll({ type: "window" })) c.navigate(c.url).catch(() => {}); })));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url), racine = new URL(self.registration.scope);
  if (e.request.method !== "GET" || u.origin !== racine.origin || !u.pathname.startsWith(racine.pathname)) return;
  const f = decodeURIComponent(u.pathname.slice(racine.pathname.length)) || "index.html";
  if (f in FICHIERS) e.respondWith(caches.open(CACHE).then(c => c.match(f)).then(r => r || fetch(e.request)));
});
