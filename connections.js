(() => {
  "use strict";
  const API = "https://api.nettlegroup.space";
  const $ = id => document.getElementById(id);

  async function api(path, options = {}) {
    const headers = { Accept: "application/json", ...(options.headers || {}) };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 9000);
    let response;
    try {
      response = await fetch(API + path, { method: options.method || "GET", credentials: "include",
        mode: "cors", cache: "no-store", headers, body: options.body, signal: controller.signal });
    } catch (error) {
      if (error?.name === "AbortError") throw new Error("Сервер не ответил за 9 секунд. Проверь соединение и повтори загрузку.");
      throw new Error("Не удалось соединиться с Nettle Verify. Проверь интернет и повтори загрузку.");
    } finally { window.clearTimeout(timeoutId); }
    let data = {};
    try { data = await response.json(); } catch (_) {}
    if (!response.ok) { const e = new Error(data.error || ("HTTP " + response.status)); e.status = response.status; throw e; }
    return data;
  }

  function node(tag, className, value) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (value !== undefined) item.textContent = value;
    return item;
  }

  function message(text, error = false) {
    $("connectionsMessage").textContent = text || "";
    $("connectionsMessage").classList.toggle("error", !!error);
  }

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("ru-RU") + " " +
      date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  }

  function render(data) {
    const sub = $("connectionsSubscription");
    const list = $("connectionsList");
    sub.replaceChildren();
    list.replaceChildren();

    if (!data.subscription) {
      sub.append(
        node("strong", "", "Активной подписки нет"),
        node("p", "section-copy", "Настрой количество устройств и срок подписки в магазине.")
      );
      const link = node("a", "button button-primary", "Настроить подписку");
      link.href = "./store.html";
      sub.append(link);
      list.append(node("p", "vpn-muted", "Зарегистрированные устройства появятся здесь после добавления ссылки в Happ."));
      return;
    }

    const active = Number(data.devicesUsed || 0);
    const limit = Number(data.deviceLimit || data.subscription.device_limit || 1);
    sub.append(
      node("strong", "", "Personal · подписка активна"),
      node("p", "section-copy", "Действует до " + formatDate(data.subscription.expires_at)),
      node("p", "vpn-device-count", "Занято слотов: " + active + " из " + limit + " · свободно: " + Math.max(0, limit - active))
    );

    const progress = document.createElement("div");
    progress.className = "vpn-device-progress";
    const bar = document.createElement("span");
    bar.style.width = (limit > 0 ? Math.min(100, active / limit * 100) : 0) + "%";
    progress.append(bar);
    sub.append(progress);

    if (data.subscriptionUrl) {
      const card = node("div", "vpn-subscription-link-card");
      card.append(
        node("strong", "", "Одна ссылка подписки для всех устройств"),
        node("p", "vpn-muted", "В Happ выбери добавление подписки по URL и вставь эту ссылку. Не импортируй её как отдельный VLESS-профиль. Happ передаст HWID, после чего NettleVPN займёт один слот.")
      );
      const url = node("code", "vpn-subscription-url", data.subscriptionUrl);
      const copy = node("button", "button button-primary", "Копировать ссылку");
      copy.type = "button";
      copy.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(data.subscriptionUrl);
          copy.textContent = "Скопировано";
          window.setTimeout(() => { copy.textContent = "Копировать ссылку"; }, 1800);
        } catch (_) {
          message("Не удалось скопировать ссылку. Выдели её и скопируй вручную.", true);
        }
      });
      card.append(url, copy);
      sub.append(card);
    } else {
      sub.append(node("p", "vpn-feedback error", "Ссылка подписки ещё не создана. Проверь подключение VPN-сервера."));
    }

    const devices = data.registeredDevices || [];
    if (!devices.length) {
      list.append(node("p", "vpn-muted", "Пока нет зарегистрированных устройств. Добавь ссылку подписки в Happ на первом устройстве."));
      return;
    }

    devices.forEach(device => {
      const row = node("article", "connection-item");
      const main = node("div", "connection-main");
      const isActive = device.status === "active";
      const title = device.device_model || device.device_os || "Устройство Happ";
      main.append(
        node("strong", "", title),
        node("small", "", [device.device_os, device.os_version].filter(Boolean).join(" · ") || "Happ"),
        node("small", "", (isActive ? "Слот занят" : "Слот освобождён") +
          " · последнее обращение: " + formatDate(device.last_seen_at))
      );
      row.append(main);
      if (isActive) {
        const actions = node("div", "connection-actions");
        const remove = node("button", "vpn-mini-button danger", "Освободить слот");
        remove.type = "button";
        remove.addEventListener("click", () => {
          if (window.confirm("Освободить слот для этого устройства? Его HWID будет отклоняться при следующих обновлениях подписки.")) {
            revokeDevice(device.id, remove);
          }
        });
        actions.append(remove);
        row.append(actions);
      }
      list.append(row);
    });
  }

  async function revokeDevice(id, button) {
    button.disabled = true;
    try {
      await api("/api/vpn/subscription-devices/revoke", {
        method: "POST",
        body: JSON.stringify({ deviceId: Number(id) })
      });
      message("Слот освобождён. Happ больше не получит обновление подписки для этого HWID. Уже загруженный профиль может работать до смены общего ключа или окончания подписки.");
      await load();
    } catch (error) {
      button.disabled = false;
      message(error.message || "Не удалось освободить слот.", true);
    }
  }

  async function load() {
    const gate = $("connectionsAuthGate");
    const privateArea = $("connectionsPrivate");
    const title = $("connectionsGateTitle");
    const copy = $("connectionsGateText");
    const login = $("connectionsLoginLink");
    const retry = $("connectionsRetry");
    gate.hidden = false;
    privateArea.hidden = true;
    title.textContent = "Проверяем доступ";
    copy.textContent = "Сверяем защищённую сессию Nettle Verify.";
    login.hidden = true;
    retry.hidden = true;
    try {
      const session = await api("/api/session");
      if (!session.authenticated || !session.user) {
        title.textContent = "Нужен вход в аккаунт";
        copy.textContent = "Подписка, персональная ссылка и зарегистрированные устройства доступны только после авторизации.";
        login.hidden = false;
        return;
      }
      gate.hidden = true;
      privateArea.hidden = false;
      $("connectionsSubscription").replaceChildren(node("span", "vpn-loading-indicator", "Загружаем подписку…"));
      $("connectionsList").replaceChildren(node("p", "vpn-muted", "Загружаем устройства…"));
      render(await api("/api/vpn/dashboard"));
    } catch (error) {
      if (error.status === 401) {
        title.textContent = "Нужен вход в аккаунт";
        copy.textContent = "Подписка и список устройств доступны только после авторизации.";
        login.hidden = false;
        return;
      }
      if (!privateArea.hidden) {
        const card = node("div", "vpn-load-error");
        card.append(node("strong", "", "Не получилось загрузить подписку"), node("p", "", error.message || "Сервис временно недоступен."));
        const button = node("button", "button button-secondary", "Повторить загрузку");
        button.type = "button";
        button.addEventListener("click", load);
        card.append(button);
        $("connectionsSubscription").replaceChildren(card);
      } else {
        title.textContent = "Не удалось загрузить данные";
        copy.textContent = error.message || "Проверь интернет и попробуй ещё раз.";
        retry.hidden = false;
      }
    }
  }

  load();
  window.addEventListener("focus", load);
})();