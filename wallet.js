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

  function rubles(kopecks) {
    return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 })
      .format(Number(kopecks || 0) / 100);
  }

  function setMessage(message, error = false) {
    const node = $("walletTopupStatus");
    node.textContent = message || "";
    node.classList.toggle("error", !!error);
  }

  async function refresh() {
    try {
      const data = await api("/api/wallet");
      $("walletBalance").textContent = rubles(data.balanceKopecks) + " ₽";
      $("walletMode").textContent = "Мгновенное зачисление после успешной оплаты через СБП";
      return data;
    } catch (error) {
      setMessage("Не удалось загрузить баланс: " + error.message, true);
      return null;
    }
  }

  function validPaymentUrl(value) {
    try {
      const parsed = new URL(String(value || ""));
      return parsed.protocol === "https:" ? parsed.href : null;
    } catch (_) {
      return null;
    }
  }

  async function createSbpPayment() {
    if (busy) return;
    const amountRub = Number($("walletTopupAmount").value);
    if (!Number.isSafeInteger(amountRub) || amountRub < 100 || amountRub > 50000) {
      setMessage("Укажи сумму от 100 до 50 000 ₽.", true);
      return;
    }

    busy = true;
    const button = $("walletTopupCreate");
    button.disabled = true;
    button.textContent = "Создаём оплату…";
    setMessage("Подготавливаем безопасную оплату через СБП…");

    try {
      const result = await api("/api/wallet/sbp-payments", {
        method: "POST",
        body: JSON.stringify({ amountRub })
      });
      const paymentUrl = validPaymentUrl(result.paymentUrl || result.confirmationUrl);
      if (!paymentUrl) throw new Error("sbp_payment_url_invalid");

      setMessage("Переходим к оплате через СБП…");
      window.location.assign(paymentUrl);
    } catch (error) {
      const errors = {
        topup_amount_must_be_100_to_50000: "Сумма должна быть от 100 до 50 000 ₽.",
        sbp_provider_not_configured: "Онлайн-эквайринг СБП ещё не подключён к серверу. Ручных переводов и ручного зачисления больше нет.",
        sbp_payment_provider_unavailable: "Платёжный сервис временно недоступен. Деньги не списаны.",
        sbp_payment_url_invalid: "Платёжный сервис вернул некорректную ссылку. Деньги не списаны."
      };
      setMessage(errors[error.message] || ("Не удалось создать оплату: " + error.message), true);
    } finally {
      busy = false;
      button.disabled = false;
      button.textContent = "Оплатить через СБП";
    }
  }

  async function initialize() {
    if (initialized) return;
    initialized = true;
    $("walletTopupOpen").addEventListener("click", () => {
      $("walletTopupForm").hidden = !$("walletTopupForm").hidden;
      if (!$("walletTopupForm").hidden) $("walletTopupAmount").focus();
    });
    $("walletTopupCancel").addEventListener("click", () => {
      $("walletTopupForm").hidden = true;
      setMessage("");
    });
    $("walletTopupCreate").addEventListener("click", createSbpPayment);
    const amountInput = $("walletTopupAmount");
    const amountPresets = Array.from(document.querySelectorAll("[data-wallet-amount]"));
    const syncAmountPresets = () => amountPresets.forEach(button => {
      button.setAttribute("aria-pressed", String(Number(button.dataset.walletAmount) === Number(amountInput.value)));
    });
    amountPresets.forEach(button => button.addEventListener("click", () => {
      amountInput.value = button.dataset.walletAmount;
      syncAmountPresets();
      amountInput.focus();
    }));
    amountInput.addEventListener("input", syncAmountPresets);
    await refresh();
  }

  const dashboard = $("dashboard");
  if (dashboard && !dashboard.hidden) initialize();
  if (dashboard && "MutationObserver" in window) {
    new MutationObserver(() => {
      if (!dashboard.hidden) initialize();
    }).observe(dashboard, { attributes: true, attributeFilter: ["hidden"] });
  }
  window.addEventListener("focus", () => {
    if (dashboard && !dashboard.hidden) refresh();
  });
})();