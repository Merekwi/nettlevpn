(() => {
  "use strict";
  const API = "https://api.nettlegroup.space";
  const $ = id => document.getElementById(id);
  const number = value => new Intl.NumberFormat("ru-RU").format(Number(value || 0));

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

  function cell(row, value) {
    const td = document.createElement("td");
    td.textContent = value == null || value === "" ? "—" : String(value);
    row.append(td);
    return td;
  }
  function message(id, text, error = false) {
    const node = $(id);
    node.textContent = text || "";
    node.classList.toggle("error", !!error);
  }
  function date(value) {
    if (!value) return "—";
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" });
  }
  function status(value) {
    return ({
      awaiting_payment: "Ожидает действия",
      paid_submitted: "Ожидает подтверждения",
      pending: "Ожидает подтверждения",
      approved: "Подтверждена",
      rejected: "Отклонена",
      cancelled: "Отменена",
      active: "Активен",
      revoked: "Отключён",
      expired: "Истекла",
      scheduled: "Запланирована",
      subscription_expired: "Подписка закончилась"
    })[value] || value || "—";
  }
  function userLabel(item) {
    return item.display_name || item.email || (item.telegram_username ? "@" + item.telegram_username : "Nettle ID " + item.user_id);
  }

  function renderTickets(tickets) {
    const body = $("vpnTicketsTable");
    body.replaceChildren();
    if (!tickets.length) {
      const row = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 6; td.className = "admin-empty"; td.textContent = "Заказов пока нет.";
      row.append(td); body.append(row); return;
    }
    tickets.forEach(ticket => {
      const row = document.createElement("tr");
      cell(row, ticket.order_code);
      cell(row, ticket.display_name || ticket.telegram_username && ("@" + ticket.telegram_username) || ("Telegram ID " + (ticket.telegram_id || "—")));
      cell(row, ticket.service_title || "Personal");
      cell(row, ticket.amount_label || "149 ₽");
      cell(row, status(ticket.status));
      const action = document.createElement("td");
      if (ticket.status === "paid_submitted") {
        const approve = document.createElement("button");
        approve.type = "button"; approve.className = "vpn-mini-button";
        approve.textContent = "Подтвердить";
        approve.addEventListener("click", () => decideTicket(ticket.id, "approved"));
        const reject = document.createElement("button");
        reject.type = "button"; reject.className = "vpn-mini-button danger";
        reject.textContent = "Отклонить";
        reject.addEventListener("click", () => decideTicket(ticket.id, "rejected"));
        action.append(approve, reject);
      } else {
        action.textContent = "—";
      }
      row.append(action);
      body.append(row);
    });
  }

  function rubles(kopecks) {
    return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(Number(kopecks || 0) / 100);
  }
  function renderTopups(topups) {
    const body = $("walletTopupsTable");
    body.replaceChildren();
    if (!topups.length) {
      const row = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 6; td.className = "admin-empty"; td.textContent = "Заявок на пополнение пока нет.";
      row.append(td); body.append(row); return;
    }
    topups.forEach(topup => {
      const row = document.createElement("tr");
      cell(row, topup.order_code);
      cell(row, topup.display_name || topup.email || topup.telegram_username && ("@" + topup.telegram_username) || ("Nettle ID " + topup.user_id));
      cell(row, rubles(topup.amount_kopecks) + " ₽");
      cell(row, status(topup.status));
      cell(row, date(topup.created_at));
      const action = document.createElement("td");
      if (topup.status === "pending") {
        const approve = document.createElement("button");
        approve.type = "button"; approve.className = "vpn-mini-button";
        approve.textContent = "Зачислить";
        approve.addEventListener("click", () => decideTopup(topup.id, "approved"));
        const reject = document.createElement("button");
        reject.type = "button"; reject.className = "vpn-mini-button danger";
        reject.textContent = "Отклонить";
        reject.addEventListener("click", () => decideTopup(topup.id, "rejected"));
        action.append(approve, reject);
      } else action.textContent = "—";
      row.append(action);
      body.append(row);
    });
  }

  async function decideTopup(topupId, decision) {
    const prompt = decision === "approved" ? "Зачислить демо-сумму на баланс пользователя?" : "Отклонить заявку на пополнение?";
    if (!window.confirm(prompt)) return;
    try {
      await api("/api/admin/wallet/topup-decision", {
        method: "POST",
        body: JSON.stringify({
          topupId: Number(topupId),
          decision,
          comment: decision === "approved" ? "Демо-пополнение подтверждено администратором. Реальный платёж не проводился." : "Демо-заявка отклонена администратором."
        })
      });
      message("walletTopupsMessage", decision === "approved" ? "Сумма зачислена на баланс." : "Заявка отклонена.");
      await load();
    } catch (error) { message("walletTopupsMessage", error.message, true); }
  }

  function renderDevices(devices) {
    const body = $("vpnAdminDevicesTable");
    body.replaceChildren();
    $("vpnDeviceAdminCount").textContent = number(devices.length) + " устройств";
    if (!devices.length) {
      const row = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 6; td.className = "admin-empty"; td.textContent = "Демо-устройств пока нет.";
      row.append(td); body.append(row); return;
    }
    devices.forEach(device => {
      const row = document.createElement("tr");
      cell(row, device.device_name);
      cell(row, userLabel(device));
      cell(row, (device.country_name || "Нидерланды") + " · " + (device.city || "Амстердам"));
      cell(row, status(device.effective_status || device.status));
      cell(row, date(device.created_at));
      const action = document.createElement("td");
      if ((device.effective_status || device.status) === "active") {
        const revoke = document.createElement("button");
        revoke.type = "button"; revoke.className = "vpn-mini-button danger";
        revoke.textContent = "Отключить";
        revoke.addEventListener("click", () => revokeDevice(device.id));
        action.append(revoke);
      } else action.textContent = "—";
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
      td.colSpan = 6; td.className = "admin-empty"; td.textContent = "Подписок пока нет.";
      row.append(td); body.append(row); return;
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
        revoke.type = "button"; revoke.className = "vpn-mini-button danger";
        revoke.textContent = "Отозвать";
        revoke.addEventListener("click", () => revokeGrant(grant.id));
        action.append(revoke);
      } else action.textContent = "—";
      row.append(action);
      body.append(row);
    });
  }

  async function revokeGrant(grantId) {
    if (!window.confirm("Отозвать подписку? Все её демо-ключи также будут отключены.")) return;
    try {
      await api("/api/admin/grants/revoke", {
        method: "POST", body: JSON.stringify({ grantId: Number(grantId) })
      });
      message("vpnAdminGrantsMessage", "Подписка и связанные демо-ключи отозваны.");
      await load();
    } catch (error) { message("vpnAdminGrantsMessage", error.message, true); }
  }

  async function decideTicket(ticketId, decision) {
    if (decision === "rejected" && !window.confirm("Отклонить демо-заявку?")) return;
    try {
      await api("/api/admin/ticket-decision", {
        method: "POST",
        body: JSON.stringify({ ticketId: Number(ticketId), decision, comment: decision === "rejected" ? "Демо-заявка отклонена администратором." : "Демо-заявка подтверждена. Реальная оплата не проводилась." })
      });
      message("vpnTicketsMessage", decision === "approved" ? "Подписка активирована." : "Заявка отклонена.");
      await load();
    } catch (error) { message("vpnTicketsMessage", error.message, true); }
  }

  async function revokeDevice(deviceId) {
    if (!window.confirm("Отключить этот демо-ключ?")) return;
    try {
      await api("/api/admin/vpn/devices/revoke", {
        method: "POST", body: JSON.stringify({ deviceId: Number(deviceId) })
      });
      message("vpnAdminDevicesMessage", "Демо-ключ отключён.");
      await load();
    } catch (error) { message("vpnAdminDevicesMessage", error.message, true); }
  }

  async function load() {
    message("walletTopupsMessage", "Обновляем заявки…");
    message("vpnAdminDevicesMessage", "Обновляем устройства…");
    try {
      const [topups, grants, devices] = await Promise.all([
        api("/api/admin/wallet/topups"),
        api("/api/admin/grants"),
        api("/api/admin/vpn/devices")
      ]);
      renderTopups(topups.topups || []);
      renderGrants(grants.grants || []);
      renderDevices(devices.devices || []);
      message("walletTopupsMessage", "");
      message("vpnAdminGrantsMessage", "");
      message("vpnAdminDevicesMessage", "");
    } catch (error) {
      message("walletTopupsMessage", error.message, true);
      message("vpnAdminGrantsMessage", error.message, true);
      message("vpnAdminDevicesMessage", error.message, true);
    }
  }

  async function initialize() {
    try {
      const session = await api("/api/session");
      if (!session.authenticated || !session.user?.isAdmin) return;
      $("refreshVpnAdmin").addEventListener("click", load);
      await load();
    } catch (error) {
      message("walletTopupsMessage", error.message, true);
    }
  }

  initialize();
})();
