(() => {
  "use strict";
  // NettleVPN does not need an offline worker: always load the current account and scripts.
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistrations().then(registrations => {
      const base = new URL("./", location.href).href;
      return Promise.all(registrations.filter(registration => registration.scope.startsWith(base)).map(registration => registration.unregister()));
    }).catch(() => {});
    if ("caches" in window) {
      caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("nettlevpn-shell-")).map(key => caches.delete(key)))).catch(() => {});
    }
  }
})();
