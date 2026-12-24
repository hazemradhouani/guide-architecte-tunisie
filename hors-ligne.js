// Garde le guide sur l'appareil pour les chantiers sans réseau. Rien en mode « économie de données ».
if ("serviceWorker" in navigator && !(navigator.connection && navigator.connection.saveData))
  addEventListener("load", () => setTimeout(() => navigator.serviceWorker.register("sw.js").catch(() => {}), 1500));
