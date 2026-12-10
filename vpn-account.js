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
      root.append(node("p", "vpn-muted", "Активной подписки нет. После покупки ключ появится здесь."));
      const link = node("a", "button button-primary", "Открыть магазин");
      link.href = "./store.html";
      root.append(link);
      return;
    }
    const devices = (dashboard.devices || []).filter(device =>
      device.access_status === "active" &&
      typeof device.device_key === "string" &&
      device.device_key.toLowerCase().startsWith("vless://")
    );
    if (!devices.length) {
      root.append(node("p", "vpn-muted", dashboard.providerConfigured
        ? "У этой подписки пока нет выданной VLESS-конфигурации."
        : "VPN-сервер ещё не подключён администратором. Ключ появится после настройки сервера."));
      return;
    }

    root.append(node("p", "vpn-muted", "Активных ключей: " + devices.length + " из " + Number(dashboard.deviceLimit || devices.length) + ". Для каждого устройства используй отдельный ключ."));

    devices.forEach(device => {
      const row = node("article", "connection-item");
      const main = node("div", "connection-main");
      main.append(
        node("strong", "", device.device_name || "Моё устройство"),
        node("small", "", (device.country_name || "Нидерланды") + " · " + (device.city || "Амстердам") + " · Действует до " +
          new Date(subscription.expires_at).toLocaleDateString("ru-RU")),
        node("code", "connection-key", device.device_key)
      );
      const actions = node("div", "connection-actions");
      const copy = node("button", "vpn-mini-button", "Копировать ключ");
      copy.type = "button";
      copy.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(device.device_key);
          copy.textContent = "Скопировано";
          window.setTimeout(() => { copy.textContent = "Копировать ключ"; }, 1800);
        } catch (_) {
          const message = node("p", "vpn-feedback error", "Браузер не разрешил скопировать ключ. Выдели строку и скопируй вручную.");
          row.append(message);
        }
      });
      actions.append(copy);
      row.append(main, actions);
      root.append(row);
    });
    root.append(node("p", "vpn-muted", "На нужном устройстве в Happ нажми «+», выбери «Вставить из буфера обмена» и добавь соответствующий ему VLESS-ключ."));
    const manage = node("a", "text-link", "Управлять устройствами");
    manage.href = "./connections.html";
    root.append(manage);
  }

  async function load() {
    try {
      const session = await api("/api/session");
      if (!session.authenticated) {
        root.replaceChildren(node("p", "vpn-muted", "Войди в аккаунт, чтобы увидеть свои VPN-конфигурации."));
        return;
      }
      const data = await api("/api/vpn/dashboard");
      render(data);
    } catch (error) {
      root.replaceChildren(node("p", "vpn-feedback error", "Не удалось загрузить конфигурацию: " + error.message));
    }
  }

  load();
  window.addEventListener("focus", load);
})();