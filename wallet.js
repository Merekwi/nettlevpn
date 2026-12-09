(() => {
  "use strict";
  const API = "https://api.nettlegroup.space";
  const $ = id => document.getElementById(id);
  let initialized = false;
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

  function rubles(kopecks) {
    return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(Number(kopecks || 0) / 100);
  }
  function statusLabel(status) {
    return ({ pending: "Ожидает подтверждения", approved: "Зачислено", rejected: "Отклонено", cancelled: "Отменено" })[status] || status;
  }
  function setMessage(message, error = false) {
    const node = $("walletTopupStatus");
    node.textContent = message || "";
    node.classList.toggle("error", !!error);
  }
  function render(data) {
    $("walletBalance").textContent = rubles(data.balanceKopecks) + " ₽";
    const pending = $("walletPendingTopups");
    pending.replaceChildren();
    (data.topups || []).filter(item => item.status === "pending").slice(0, 3).forEach(item => {
      const row = document.createElement("div");
      row.className = "wallet-pending-item";
      row.textContent = "Заявка " + item.order_code + " · " + rubles(item.amount_kopecks) + " ₽ · " + statusLabel(item.status);
      pending.append(row);
    });
  }
  async function refresh() {
    try {
      const data = await api("/api/wallet");
      render(data);
      return data;
    } catch (error) {
      setMessage(error.message || "Не удалось загрузить баланс.", true);
      return null;
    }
  }
  async function createTopup() {
    if (busy) return;
    const amount = Number($("walletTopupAmount").value);
    if (!Number.isSafeInteger(amount) || amount < 100 || amount > 50000) {
      setMessage("Укажи сумму от 100 до 50 000 ₽.", true);
      return;
    }
    busy = true;
    const button = $("walletTopupCreate");
    button.disabled = true;
    setMessage("Создаём заявку на пополнение…");
    try {
      const result = await api("/api/wallet/topups", {
        method: "POST",
        body: JSON.stringify({ amountRub: amount, comment: "Демо-заявка на пополнение без реального платежа." })
      });
      setMessage("Заявка " + result.topup.order_code + " создана. Баланс изменится после проверки поступления денег администратором.");
      $("walletTopupForm").hidden = true;
      await refresh();
    } catch (error) {
      const messages = { topup_amount_must_be_100_to_50000: "Сумма должна быть от 100 до 50 000 ₽." };
      setMessage(messages[error.message] || error.message, true);
    } finally {
      busy = false;
      button.disabled = false;
    }
  }

  async function initialize() {
    if (initialized) return;
    initialized = true;
    $("walletTopupOpen").addEventListener("click", () => {
      $("walletTopupForm").hidden = !$("walletTopupForm").hidden;
      if (!$("walletTopupForm").hidden) $("walletTopupAmount").focus();
    });
    $("walletTopupCancel").addEventListener("click", () => { $("walletTopupForm").hidden = true; });
    $("walletTopupCreate").addEventListener("click", createTopup);
    await refresh();
  }
  const dashboard = $("dashboard");
  if (dashboard && !dashboard.hidden) initialize();
  if (dashboard && "MutationObserver" in window) {
    new MutationObserver(() => { if (!dashboard.hidden) initialize(); })
      .observe(dashboard, { attributes: true, attributeFilter: ["hidden"] });
  }
  window.addEventListener("focus", () => { if (dashboard && !dashboard.hidden) refresh(); });
})();
