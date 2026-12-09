(() => {
  "use strict";
  const API = "https://api.nettlegroup.space";
  const $ = id => document.getElementById(id);
  let dashboard = null;
  let busy = false;

  async function api(path, options = {}) {
    const headers = { Accept: "application/json", ...(options.headers || {}) };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(API + path, {
      method: options.method || "GET", credentials: "include", mode: "cors", cache: "no-store",
      headers, body: options.body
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
    dashboard = data;
    const sub = $("connectionsSubscription");
    sub.replaceChildren();
    if (data.subscription) {
      sub.append(add("strong", "", "Personal · подписка активна"));
      sub.append(add("p", "section-copy", "Действует до " + new Date(data.subscription.expires_at).toLocaleDateString("ru-RU") + ". До четырёх устройств."));
    } else {
      sub.append(add("strong", "", "Активной подписки нет"));
      sub.append(add("p", "section-copy", "Оформи тариф в магазине, чтобы получить VLESS-конфигурацию."));
      const link = add("a", "button button-primary", "Открыть магазин");
      link.href = "./store.html";
      sub.append(link);
    }
    const list = $("connectionsList");
    list.replaceChildren();
    const devices = data.devices || [];
    if (!devices.length) {
      list.append(add("p", "vpn-muted", "Конфигурация появится автоматически после покупки подписки."));
      return;
    }
    devices.forEach(device => {
      const row = add("article", "connection-item");
      const main = add("div", "connection-main");
      main.append(add("strong", "", "Персональная конфигурация"));
      const state = device.access_status || device.status;
      const stateText = ({ active: "Ключ активен", revoked: "Отключено", subscription_expired: "Подписка закончилась", not_provisioned: "Ключ не создан" })[state] || "Недоступно";
      main.append(add("small", "", (device.country_name || "Нидерланды") + " · " + (device.city || "Амстердам") + " · " + stateText));
      if (device.device_key && state === "active") {
        main.append(add("small", "", "Ключ для Happ (VLESS):"));
        main.append(add("code", "connection-key", device.device_key));
      }
      row.append(main);
      const actions = add("div", "connection-actions");
      if (device.device_key && state === "active") {
        const copy = add("button", "vpn-mini-button", "Копировать");
        copy.type = "button";
        copy.addEventListener("click", async () => {
          try { await navigator.clipboard.writeText(device.device_key); message("VLESS-ключ скопирован. В Happ выбери «+» → «Вставить из буфера обмена»."); }
          catch (_) { message("Браузер не разрешил копирование ключа.", true); }
        });
        actions.append(copy);
      }
      if (state === "active") {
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
    } catch (error) { message(error.message || "Не удалось загрузить VPN-ключ.", true); }
  }
  async function revokeDevice(id) {
    try {
      await api("/api/vpn/devices/revoke", { method: "POST", body: JSON.stringify({ deviceId: Number(id) }) });
      message("Персональная конфигурация отключена на VPN-сервере.");
      await load();
    } catch (error) { message(error.message || "Не удалось отключить ключ.", true); }
  }
  $("connectionAdd").addEventListener("click", addDevice);
  load();
})();
