(() => {
  "use strict";
  if (location.hostname === "merekwi.github.io" && location.pathname.startsWith("/nettlevpn")) {
    location.replace("https://vpn.nettlegroup.space/" + location.hash);
    return;
  }
  const toggle = document.querySelector(".mobile-menu-toggle");
  const header = document.querySelector(".site-header");
  if (toggle && header) {
    toggle.addEventListener("click", () => {
      const open = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(open));
      header.classList.toggle("menu-open", open);
    });
  }
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(error => {
        console.warn("NettleVPN offline shell was not registered:", error);
      });
    });
  }
})();
