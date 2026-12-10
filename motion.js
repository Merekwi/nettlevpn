(() => {
  "use strict";
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const selectors = [
    ".hero > *", ".hero-visual", ".feature-card", ".step-item", ".price-card", ".closing-section",
    ".app-intro", ".login-panel", ".account-overview", ".wallet-panel", ".app-shortcuts > a",
    ".app-dashboard > .app-panel", ".store-product-customizable", ".checkout-panel:not([hidden])",
    ".promo-entry", ".support-toolbar", ".support-list-panel", ".support-chat-panel",
    ".support-ticket", ".support-message", ".connection-item", ".admin-stat", ".admin-vpn-panel",
    ".management-support-message"
  ];
  const selector = selectors.join(",");
  if (reduced || !("IntersectionObserver" in window)) {
    document.querySelectorAll(selector).forEach(el => el.classList.add("motion-visible"));
    return;
  }
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("motion-visible");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.08, rootMargin: "0px 0px -24px 0px" });

  function observe(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.matches && root.matches(selector)) add(root);
    if (root.querySelectorAll) root.querySelectorAll(selector).forEach(add);
  }
  function add(element) {
    if (element.dataset.motionObserved === "true") return;
    element.dataset.motionObserved = "true";
    const siblings = element.parentElement ? Array.from(element.parentElement.children).filter(item => item.matches && item.matches(selector)) : [];
    const index = Math.max(0, siblings.indexOf(element));
    element.style.setProperty("--motion-delay", Math.min(index, 5) * 55 + "ms");
    element.classList.add("motion-reveal");
    observer.observe(element);
  }

  observe(document.body);
  const mutations = new MutationObserver(records => {
    records.forEach(record => {
      if (record.type === "attributes" && record.attributeName === "hidden" && !record.target.hidden) observe(record.target);
      record.addedNodes.forEach(node => observe(node));
    });
  });
  mutations.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
})();