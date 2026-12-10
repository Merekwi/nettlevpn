(() => {
  "use strict";
  const API = "https://api.nettlegroup.space";
  const $ = id => document.getElementById(id);
  const number = value => new Intl.NumberFormat("ru-RU").format(Number(value || 0));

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
    if (!response.ok) {
      const error = new Error(data.error || ("HTTP " + response.status));
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  function cell(row, value) {
    const td = document.createElement("td");
    td.textContent = value == null || value === "" ? "—" : String(value);
    row.append(td);
    return td;
  }
  function message(id, text, error = false) {
    const element = $(id);
    if (!element) return;
    element.textContent = text || "";
    element.classList.toggle("error", !!error);
  }
  function date(value) {
    if (!value) return "—";
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" });
  }
  function status(value) {
    return ({
      awaiting_payment: "Ожидает действия",
      paid_submitted: "Ожидает подтверждения",
      pending: "Ожидает проверки",
      approved: "Зачислено",
      rejected: "Отклонено",
      cancelled: "Отменено",
      active: "Активен",
      disabled: "Отключён",
      revoked: "Отозван",
      expired: "Истекла",
      scheduled: "Запланирована",
      subscription_expired: "Подписка закончилась"
    })[value] || value || "—";
  }
  function userLabel(item) {
    return item.display_name || item.email || (item.telegram_username ? "@" + item.telegram_username : "Nettle ID " + item.user_id);
  }
  function rubles(kopecks) {
    return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(Number(kopecks || 0) / 100);
  }

  function renderPanel(data) {
    const configured = !!data.configured;
    $("vpnPanelStatus").textContent = configured ? "Подключён" : "Не подключён";
    $("infraTitle").textContent = configured ? "Marzban подключён" : "VPN-сервер не подключён";
    $("infraMessage").textContent = configured
      ? "Панель Marzban сохранена и VLESS inbound проверен. Новые покупки могут выдавать реальные ключи."
      : "Укажи адрес панели Marzban, логин, пароль и VLESS inbound. До успешной проверки ключи и покупки недоступны.";
    if (!$("vpnPanelUrl").value) $("vpnPanelUrl").value = data.panelUrl || "";
    if (!$("vpnPanelUsername").value) $("vpnPanelUsername").value = data.username || "";
    if (!$("vpnPanelInbound").value) $("vpnPanelInbound").value = data.inboundTag || "";
    if (data.updatedAt) {
      $("vpnPanelStatus").title = "Проверено: " + date(data.updatedAt);
    } else {
      $("vpnPanelStatus").removeAttribute("title");
    }
  }

  function renderTopups(topups) {
    const body = $("walletTopupsTable");
    body.replaceChildren();
    if (!topups.length) {
      const row = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 6;
      td.className = "admin-empty";
      td.textContent = "Заявок на пополнение пока нет.";
      row.append(td);
      body.append(row);
      return;
    }
    topups.forEach(topup => {
      const row = document.createElement("tr");
      cell(row, topup.order_code);
      cell(row, userLabel(topup));
      cell(row, rubles(topup.amount_kopecks) + " ₽");
      cell(row, status(topup.status));
      cell(row, date(topup.created_at));
      const action = document.createElement("td");
      if (topup.status === "pending") {
        const approve = document.createElement("button");
        approve.type = "button";
        approve.className = "vpn-mini-button";
        approve.textContent = "Зачислить";
        approve.addEventListener("click", () => decideTopup(topup.id, "approved"));
        const reject = document.createElement("button");
        reject.type = "button";
        reject.className = "vpn-mini-button danger";
        reject.textContent = "Отклонить";
        reject.addEventListener("click", () => decideTopup(topup.id, "rejected"));
        action.append(approve, reject);
      } else {
        action.textContent = "—";
      }
      row.append(action);
      body.append(row);
    });
  }

  async function decideTopup(topupId, decision) {
    const prompt = decision === "approved"
      ? "Подтвердить поступление денег и зачислить сумму на баланс?"
      : "Отклонить заявку на пополнение?";
    if (!window.confirm(prompt)) return;
    try {
      await api("/api/admin/wallet/topup-decision", {
        method: "POST",
        body: JSON.stringify({
          topupId: Number(topupId),
          decision,
          comment: decision === "approved"
            ? "Поступление денег проверено администратором."
            : "Заявка на пополнение отклонена."
        })
      });
      message("walletTopupsMessage", decision === "approved" ? "Сумма зачислена на баланс." : "Заявка отклонена.");
      await load();
    } catch (error) {
      message("walletTopupsMessage", error.message, true);
    }
  }

  function renderDevices(devices) {
    const body = $("vpnAdminDevicesTable");
    body.replaceChildren();
    $("vpnDeviceAdminCount").textContent = number(devices.length) + " устройств";
    if (!devices.length) {
      const row = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 6;
      td.className = "admin-empty";
      td.textContent = "Happ ещё не зарегистрировал ни одного устройства.";
      row.append(td);
      body.append(row);
      return;
    }
    devices.forEach(device => {
      const row = document.createElement("tr");
      cell(row, device.device_model || device.device_os || "Устройство Happ");
      cell(row, userLabel(device));
      cell(row, [device.device_os, device.os_version].filter(Boolean).join(" · ") || "Happ");
      cell(row, status(device.status));
      cell(row, date(device.last_seen_at));
      const action = document.createElement("td");
      if (device.status === "active") {
        const revoke = document.createElement("button");
        revoke.type = "button";
        revoke.className = "vpn-mini-button danger";
        revoke.textContent = "Освободить слот";
        revoke.addEventListener("click", () => revokeDevice(device.id));
        action.append(revoke);
      } else {
        action.textContent = "—";
      }
      row.append(action);
      body.append(row);
    });
  }

  function renderGrants(grants) {
    const body = $("vpnAdminGrantsTable");
    body.replaceChildren();
    if (!grants.length) {
      const row = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 6;
      td.className = "admin-empty";
      td.textContent = "Подписок пока нет.";
      row.append(td);
      body.append(row);
      return;
    }
    grants.forEach(grant => {
      const row = document.createElement("tr");
      cell(row, grant.display_name || grant.email || grant.telegram_username && ("@" + grant.telegram_username) || ("Nettle ID " + grant.user_id));
      cell(row, grant.service_title || "Personal");
      cell(row, date(grant.starts_at));
      cell(row, date(grant.expires_at));
      cell(row, status(grant.effective_status || grant.status));
      const action = document.createElement("td");
      if ((grant.effective_status || grant.status) === "active") {
        const revoke = document.createElement("button");
        revoke.type = "button";
        revoke.className = "vpn-mini-button danger";
        revoke.textContent = "Отозвать";
        revoke.addEventListener("click", () => revokeGrant(grant.id));
        action.append(revoke);
      } else {
        action.textContent = "—";
      }
      row.append(action);
      body.append(row);
    });
  }

  async function revokeGrant(grantId) {
    if (!window.confirm("Отозвать подписку и отключить связанные VLESS-конфигурации на VPN-сервере?")) return;
    try {
      await api("/api/admin/grants/revoke", {
        method: "POST",
        body: JSON.stringify({ grantId: Number(grantId) })
      });
      message("vpnAdminGrantsMessage", "Подписка и связанные конфигурации отозваны.");
      await load();
    } catch (error) {
      message("vpnAdminGrantsMessage", error.message, true);
    }
  }

  async function revokeDevice(deviceId) {
    if (!window.confirm("Освободить слот для этого устройства? Его HWID будет отклоняться при следующих обновлениях подписки.")) return;
    try {
      await api("/api/admin/vpn/devices/revoke", {
        method: "POST",
        body: JSON.stringify({ deviceId: Number(deviceId) })
      });
      message("vpnAdminDevicesMessage", "Слот освобождён. Ранее загруженная конфигурация может работать до обновления или смены общего ключа.");
      await load();
    } catch (error) {
      message("vpnAdminDevicesMessage", error.message, true);
    }
  }

  async function savePanel(event) {
    event.preventDefault();
    const button = $("vpnPanelSave");
    button.disabled = true;
    message("vpnPanelMessage", "Проверяем соединение с Marzban и VLESS inbound…");
    try {
      const data = await api("/api/admin/vpn/panel", {
        method: "POST",
        body: JSON.stringify({
          panelUrl: $("vpnPanelUrl").value.trim(),
          username: $("vpnPanelUsername").value.trim(),
          password: $("vpnPanelPassword").value,
          inboundTag: $("vpnPanelInbound").value.trim()
        })
      });
      $("vpnPanelPassword").value = "";
      message("vpnPanelMessage", data.message || "VPN-сервер подключён.");
      await load();
    } catch (error) {
      const tags = Array.isArray(error.data?.availableInboundTags) ? error.data.availableInboundTags : [];
      let details = error.message;
      if (tags.length) details += ". Доступные VLESS inbound: " + tags.join(", ");
      const labels = {
        vpn_panel_credentials_invalid: "Неверный логин или пароль Marzban",
        vpn_panel_unreachable: "Не удалось подключиться к панели Marzban",
        vpn_panel_auth_failed: "Marzban отклонил авторизацию",
        vless_inbound_not_found: "Указанный inbound не найден в списке VLESS",
        panel_password_required: "Введи пароль панели Marzban"
      };
      const label = labels[error.message];
      message("vpnPanelMessage", label ? label + (tags.length ? ". Доступные теги: " + tags.join(", ") : "") : details, true);
    } finally {
      button.disabled = false;
    }
  }

  async function load() {
    message("walletTopupsMessage", "Обновляем заявки…");
    message("vpnAdminDevicesMessage", "Обновляем устройства…");
    try {
      const [topups, grants, devices, panel] = await Promise.all([
        api("/api/admin/wallet/topups"),
        api("/api/admin/grants"),
        api("/api/admin/vpn/devices"),
        api("/api/admin/vpn/panel")
      ]);
      renderTopups(topups.topups || []);
      renderGrants(grants.grants || []);
      renderDevices(devices.devices || []);
      renderPanel(panel);
      message("walletTopupsMessage", "");
      message("vpnAdminGrantsMessage", "");
      message("vpnAdminDevicesMessage", "");
    } catch (error) {
      message("walletTopupsMessage", error.message, true);
      message("vpnAdminGrantsMessage", error.message, true);
      message("vpnAdminDevicesMessage", error.message, true);
      message("vpnPanelMessage", error.message, true);
    }
  }

  async function initialize() {
    try {
      const session = await api("/api/session");
      if (!session.authenticated || !session.user?.isAdmin) return;
      $("refreshVpnAdmin").addEventListener("click", load);
      $("vpnPanelForm").addEventListener("submit", savePanel);
      await load();
    } catch (error) {
      message("walletTopupsMessage", error.message, true);
    }
  }

  initialize();
})();