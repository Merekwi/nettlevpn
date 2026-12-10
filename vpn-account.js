(() => {
  "use strict";
  const API = "https://api.nettlegroup.space";
  const root = document.getElementById("vpnAccountKeys");
  if (!root) return;

  async function api(path) {
    const response = await fetch(API + path, {
      method: "GET",
      credentials: "include",
      mode: "cors",
      cache: "no-store",
      headers: { Accept: "application/json" }
    });
    let data = {};
    try { data = await response.json(); } catch (_) {}
    if (!response.ok) throw new Error(data.error || ("HTTP " + response.status));
    return data;
  }

  function node(tag, className, value) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (value !== undefined) item.textContent = value;
    return item;
  }

  function render(dashboard) {
    root.replaceChildren();
    const subscription = dashboard.subscription;
    if (!subscription) {
      root.append(node("p", "vpn-muted", "Активной подписки нет. Настрой её в магазине."));
      const link = node("a", "button button-primary", "Открыть магазин");
      link.href = "./store.html";
      root.append(link);
      return;
    }
    const active = Number(dashboard.devicesUsed || 0);
    const limit = Number(dashboard.deviceLimit || subscription.device_limit || 1);
    root.append(
      node("p", "vpn-muted", "Одна общая ссылка для Happ · занято устройств: " + active + " из " + limit),
      node("p", "vpn-muted", "Действует до " + new Date(subscription.expires_at).toLocaleDateString("ru-RU"))
    );
    if (dashboard.subscriptionUrl) {
      const copy = node("button", "vpn-mini-button", "Копировать ссылку подписки");
      copy.type = "button";
      copy.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(dashboard.subscriptionUrl);
          copy.textContent = "Скопировано";
          window.setTimeout(() => { copy.textContent = "Копировать ссылку подписки"; }, 1800);
        } catch (_) {
          root.append(node("p", "vpn-feedback error", dashboard.subscriptionUrl));
        }
      });
      root.append(copy);
    }
    const link = node("a", "text-link", "Управлять устройствами");
    link.href = "./connections.html";
    root.append(link);
  }

  async function load() {
    try {
      const session = await api("/api/session");
      if (!session.authenticated) {
        root.replaceChildren(node("p", "vpn-muted", "Войди в аккаунт, чтобы увидеть подписку."));
        return;
      }
      render(await api("/api/vpn/dashboard"));
    } catch (error) {
      root.replaceChildren(node("p", "vpn-feedback error", "Не удалось загрузить подписку: " + error.message));
    }
  }

  load();
  window.addEventListener("focus", load);
})();