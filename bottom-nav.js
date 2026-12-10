(() => {
  "use strict";
  const items = [
    { key: "home", href: "./", label: "Главная", icon: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>' },
    { key: "store", href: "./store.html", label: "Магазин", icon: '<path d="M5 8h14l1 13H4L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>' },
    { key: "account", href: "./app.html", label: "Аккаунт", icon: '<circle cx="12" cy="8" r="3.5"/><path d="M5 21a7 7 0 0 1 14 0"/>' },
    { key: "vpn", href: "./connections.html", label: "VPN-ключ", icon: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9m-3 3 3 3m-6 0 3 3"/>' },
    { key: "legal", href: "./legal.html", label: "Документы", icon: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v5h5M9 12h7M9 16h7"/>' }
  ];
  const path = location.pathname.replace(/\\/+$/, "") || "/";
  const current = path.endsWith("/store.html") ? "store"
    : path.endsWith("/app.html") ? "account"
    : path.endsWith("/connections.html") ? "vpn"
    : path.endsWith("/legal.html") ? "legal"
    : "home";
  const nav = document.createElement("nav");
  nav.className = "bottom-nav";
  nav.setAttribute("aria-label", "Основные разделы NettleVPN");
  items.forEach(item => {
    const link = document.createElement("a");
    link.className = "bottom-nav-item" + (item.key === current ? " is-active" : "");
    link.href = item.href;
    if (item.key === current) link.setAttribute("aria-current", "page");
    const icon = document.createElement("span");
    icon.className = "bottom-nav-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + item.icon + '</svg>';
    const label = document.createElement("span");
    label.className = "bottom-nav-label";
    label.textContent = item.label;
    link.append(icon, label);
    nav.append(link);
  });
  document.body.append(nav);
  document.body.classList.add("has-bottom-nav");
})();