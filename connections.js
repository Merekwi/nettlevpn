(() => {
  "use strict";
  const API = "https://api.nettlegroup.space";
  const $ = id => document.getElementById(id);

  async function api(path, options = {}) {
    const headers = { Accept: "application/json", ...(options.headers || {}) };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(API + path, {
      method: options.method || "GET",
      credentials: "include",
      mode: "cors",
      cache: "no-store",
      headers,
      body: options.body
    });
    let data = {};
    try { data = await response.json(); } catch (_) {}
    if (!response.ok) throw new Error(data.error || ("HTTP " + response.status));
    return data;
  }

  function message(text, error = false) {
    $("connectionsMessage").textContent = text || "";
    $("connectionsMessage").classList.toggle("error", !!error);
  }

  function add(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function render(data) {
    const sub = $("connectionsSubscription");
    sub.replaceChildren();
    const list = $("connectionsList");
    list.replaceChildren();

    if (data.subscription) {
      const activeKeys = (data.devices || []).filter(device =>
        device.access_status === "active" &&
        typeof device.device_key === "string" &&
        device.device_key.toLowerCase().startsWith("vless://")
      );
      sub.append(
        add("strong", "", "Personal · подписка активна"),
        add("p", "section-copy", "Действует до " +
          new Date(data.subscription.expires_at).toLocaleDateString("ru-RU") +
          " · мест в подписке: " + Number(data.deviceLimit || 4)),
        add("p", "vpn-muted", "Выдано активных ключей: " + activeKeys.length +
          ". Для каждого устройства используй отдельный ключ.")
      );
    } else {
      sub.append(
        add("strong", "", "Активной подписки нет"),
        add("p", "section-copy", "Настрой количество устройств и срок подписки в магазине.")
      );
      const link = add("a", "button button-primary", "Настроить подписку");
      link.href = "./store.html";
      sub.append(link);
    }

    const devices = data.devices || [];
    if (!devices.length) {
      list.append(add("p", "vpn-muted", "Ключи появятся здесь после оформления подписки и подключения VPN-сервера."));
      return;
    }

    devices.forEach(device => {
      const row = add("article", "connection-item");
      const main = add("div", "connection-main");
      const state = device.access_status || device.status;
      const stateText = ({
        active: "Ключ активен",
        revoked: "Отключён",
        subscription_expired: "Подписка закончилась",
        not_provisioned: "Ключ не создан"
      })[state] || "Недоступен";

      main.append(
        add("strong", "", device.device_name || "Устройство"),
        add("small", "", (device.country_name || "Нидерланды") + " · " +
          (device.city || "Амстердам") + " · " + stateText)
      );

      if (device.device_key && state === "active") {
        main.append(
          add("small", "", "Персональный VLESS-ключ:"),
          add("code", "connection-key", device.device_key)
        );
      }

      row.append(main);
      const actions = add("div", "connection-actions");
      if (device.device_key && state === "active") {
        const copy = add("button", "vpn-mini-button", "Копировать");
        copy.type = "button";
        copy.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(device.device_key);
            copy.textContent = "Скопировано";
            window.setTimeout(() => { copy.textContent = "Копировать"; }, 1800);
          } catch (_) {
            message("Браузер не разрешил копирование. Выдели ключ и скопируй вручную.", true);
          }
        });
        actions.append(copy);
        const revoke = add("button", "vpn-mini-button danger", "Отключить");
        revoke.type = "button";
        revoke.addEventListener("click", () => revokeDevice(device.id));
        actions.append(revoke);
      }
      if (actions.childNodes.length) row.append(actions);
      list.append(row);
    });
  }

  async function load() {
    try {
      const session = await api("/api/session");
      if (!session.authenticated) {
        message("Сначала войди в аккаунт Nettle Verify.");
        const link = add("a", "button button-primary", "Войти");
        link.href = "./app.html";
        $("connectionsMessage").append(document.createTextNode(" "), link);
        return;
      }
      render(await api("/api/vpn/dashboard"));
    } catch (error) {
      message(error.message || "Не удалось загрузить VPN-ключи.", true);
    }
  }

  async function revokeDevice(id) {
    try {
      await api("/api/vpn/devices/revoke", {
        method: "POST",
        body: JSON.stringify({ deviceId: Number(id) })
      });
      message("Ключ отключён на VPN-сервере.");
      await load();
    } catch (error) {
      message(error.message || "Не удалось отключить ключ.", true);
    }
  }

  load();
})();