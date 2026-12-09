(() => {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const header = document.querySelector(".site-header");
  const toggle = document.querySelector(".mobile-menu-toggle");
  if (header && toggle) {
    toggle.addEventListener("click", () => {
      const open = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(open));
      header.classList.toggle("menu-open", open);
    });
    header.querySelectorAll(".main-nav a").forEach(link => link.addEventListener("click", () => {
      toggle.setAttribute("aria-expanded", "false");
      header.classList.remove("menu-open");
    }));
  }

  document.querySelectorAll(".reveal").forEach((block, index) => {
    block.querySelectorAll("h1,h2,h3,p,.eyebrow,.hero-actions,.hero-footnote,.feature-art,.device-art,.experience-art,.price-card,.closing-mark")
      .forEach((item, i) => item.style.setProperty("--reveal-delay", Math.min(i * 75, 375) + "ms"));
    block.style.setProperty("--section-delay", Math.min(index * 35, 175) + "ms");
  });

  if (!reduced && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    }), { threshold: .12, rootMargin: "0px 0px -6% 0px" });
    document.querySelectorAll(".reveal").forEach(el => observer.observe(el));
  } else {
    document.querySelectorAll(".reveal").forEach(el => el.classList.add("is-visible"));
  }

  const visual = document.querySelector(".hero-visual");
  if (visual && !reduced && window.matchMedia("(pointer:fine)").matches) {
    visual.addEventListener("pointermove", event => {
      const rect = visual.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - .5;
      const y = (event.clientY - rect.top) / rect.height - .5;
      visual.style.setProperty("--pointer-x", x.toFixed(3));
      visual.style.setProperty("--pointer-y", y.toFixed(3));
      visual.style.transform = "translate3d(" + (x * 7) + "px," + (y * 7) + "px,0)";
    });
    visual.addEventListener("pointerleave", () => { visual.style.transform = ""; });
  }
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
  }
})();