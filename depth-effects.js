(() => {
  "use strict";

  const root = document.documentElement;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const tiltSelector = [
    ".feature-card",
    ".price-card",
    ".store-product-customizable",
    ".wallet-panel",
    ".checkout-panel",
    ".support-public-contact",
    ".support-list-panel",
    ".support-chat-panel",
    ".support-toolbar",
    ".login-panel",
    ".account-overview",
    ".legal-document",
    ".admin-vpn-panel",
    ".admin-support-panel"
  ].join(",");

  let scrollFrame = 0;
  function updateProgress() {
    scrollFrame = 0;
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const progress = scrollable > 0 ? Math.min(100, Math.max(0, window.scrollY / scrollable * 100)) : 0;
    root.style.setProperty("--page-progress", progress.toFixed(2) + "%");
  }
  function onScroll() {
    if (scrollFrame) return;
    scrollFrame = window.requestAnimationFrame(updateProgress);
  }

  function addTilt(element) {
    if (!element || element.dataset.depthEnhanced === "true") return;
    element.dataset.depthEnhanced = "true";
    element.classList.add("depth-card");

    if (reducedMotion.matches || !finePointer.matches) return;

    element.addEventListener("pointermove", event => {
      if (event.pointerType === "touch") return;
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      const y = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
      const rotateY = (x - .5) * 5.2;
      const rotateX = (.5 - y) * 4.2;
      element.style.setProperty("--depth-rotate-x", rotateX.toFixed(2) + "deg");
      element.style.setProperty("--depth-rotate-y", rotateY.toFixed(2) + "deg");
      element.style.setProperty("--depth-pointer-x", (x * 100).toFixed(1) + "%");
      element.style.setProperty("--depth-pointer-y", (y * 100).toFixed(1) + "%");
      element.classList.remove("depth-reset");
    }, { passive: true });

    element.addEventListener("pointerleave", () => {
      element.classList.add("depth-reset");
      element.style.setProperty("--depth-rotate-x", "0deg");
      element.style.setProperty("--depth-rotate-y", "0deg");
      element.style.setProperty("--depth-pointer-x", "50%");
      element.style.setProperty("--depth-pointer-y", "50%");
    }, { passive: true });
  }

  function enhance(rootNode) {
    if (!rootNode || rootNode.nodeType !== 1) return;
    if (rootNode.matches && rootNode.matches(tiltSelector)) addTilt(rootNode);
    if (rootNode.querySelectorAll) rootNode.querySelectorAll(tiltSelector).forEach(addTilt);
  }

  if (!reducedMotion.matches) {
    window.addEventListener("scroll", onScroll, { passive: true });
    updateProgress();
  }

  enhance(document.documentElement);
  const observer = new MutationObserver(records => {
    records.forEach(record => record.addedNodes.forEach(enhance));
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  reducedMotion.addEventListener?.("change", event => {
    if (event.matches) {
      document.querySelectorAll(".depth-card").forEach(element => {
        element.style.removeProperty("--depth-rotate-x");
        element.style.removeProperty("--depth-rotate-y");
        element.style.removeProperty("--depth-pointer-x");
        element.style.removeProperty("--depth-pointer-y");
      });
      window.removeEventListener("scroll", onScroll);
      root.style.removeProperty("--page-progress");
    } else {
      window.addEventListener("scroll", onScroll, { passive: true });
      updateProgress();
    }
  });
})();