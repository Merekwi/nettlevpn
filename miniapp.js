(() => {
  "use strict";

  const API = "https://api.nettlegroup.space";
  const $ = id => document.getElementById(id);
  const tg = window.Telegram?.WebApp || null;
  const state = {
    user: null,
    balance: 0,
    dashboard: null,
    catalog: null,
    product: null,
    tab: new URLSearchParams(location.search).get("tab") || "home",
    promo: null,
    quoteKey: "",
    purchaseBusy: false,
    promoBusy: false,
    tickets: [],
    selectedTicketId: null,
    supportBusy: false
  };

  function rubles(kopecks) {
    const value = Number(kopecks || 0);
    return new Intl.NumberFormat("ru-RU", {
      minimumFractionDigits: value % 100 ? 2 : 0,
      maximumFractionDigits: 2
    }).format(value / 100) + " ₽";
  }

  function dateLabel(value) {
    if (!value) return "без срока окончания";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("ru-RU");
  }

  function monthLabel(value) {
    if (value === 1) return "1 месяц";
    if (value === 3) return "3 месяца";
    return value + " месяцев";
  }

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

  function toast(message) {
    const node = $("miniToast");
    node.textContent = message;
    node.classList.add("is-visible");
    window.clearTimeout(toast.timer);
    toast.timer = window.setTimeout(() => node.classList.remove("is-visible"), 2800);
  }

  function status(id, message, type) {
    const node = $(id);
    node.textContent = message || "";
    node.classList.toggle("error", type === "error");
    node.classList.toggle("success", type === "success");
  }

  function haptic(kind = "light") {
    try {
      if (tg?.HapticFeedback) tg.HapticFeedback.impactOccurred(kind);
    } catch (_) {}
  }

  function setTab(tab) {
    const allowed = ["home", "store", "devices", "support"];
    state.tab = allowed.includes(tab) ? tab : "home";
    document.querySelectorAll(".mini-tabs [data-tab]").forEach(button => {
      button.classList.toggle("is-active", button.dataset.tab === state.tab);
    });
    document.querySelectorAll(".mini-view").forEach(view => {
      view.classList.toggle("is-active", view.dataset.view === state.tab);
    });
    try {
      const url = new URL(location.href);
      url.searchParams.set("tab", state.tab);
      history.replaceState({}, "", url.pathname + url.search);
    } catch (_) {}
    if (tg?.BackButton) {
      if (state.tab === "home") tg.BackButton.hide();
      else tg.BackButton.show();
    }
    if (state.tab === "support") loadSupport();
    if (state.tab === "devices") renderDevices();
    haptic("light");
  }

  function calculateQuote() {
    const options = state.catalog?.subscriptionOptions || {};
    const base = Number(state.product?.price_kopecks || 0);
    const minDevices = Number(options.minDevices || 4);
    const maxDevices = Number(options.maxDevices || 100);
    const extraPrice = Number(options.extraDevicePriceKopecks || 2500);
    const count = Math.min(maxDevices, Math.max(minDevices, Number($("miniDevices").value) || minDevices));
    const months = Number($("miniMonths").value || 1);
    const tiers = options.deviceTierDiscounts || [
      {from:4,to:5,coefficient:1},
      {from:6,to:9,coefficient:.95},
      {from:10,to:19,coefficient:.9},
      {from:20,to:49,coefficient:.85},
      {from:50,to:100,coefficient:.8}
    ];
    const terms = options.termCoefficients || {1:1,3:.92,6:.85,12:.75};
    const undiscountedMonthly = base + (count-minDevices)*extraPrice;
    const tier = tiers.find(item => count >= Number(item.from) && count <= Number(item.to));
    const deviceCoefficient = Number(tier?.coefficient ?? 1);
    const monthly = Math.round(undiscountedMonthly*deviceCoefficient/100)*100;
    const termCoefficient = Number(terms[months] || 1);
    const total = Math.round(monthly*months*termCoefficient/100)*100;
    const undiscountedTotal = undiscountedMonthly*months;
    const savings = Math.max(0, undiscountedTotal-total);
    return {
      total,
      monthly,
      averageMonthly: Math.round(total/months/100)*100,
      undiscountedMonthly,
      savings,
      discountPercent: undiscountedTotal ? Math.round((1-total/undiscountedTotal)*100) : 0,
      deviceDiscountPercent: Math.round((1-deviceCoefficient)*100),
      termDiscountPercent: Math.round((1-termCoefficient)*100),
      count,
      months
    };
  }

  function currentQuoteKey() {
    return [state.product?.id || 0, $("miniDevices").value, $("miniMonths").value].join(":");
  }

  function renderQuote() {
    if (!state.product || !state.catalog) return;
    if (state.promo && state.promo.key !== currentQuoteKey()) {
      state.promo = null;
      $("miniPromoCode").value = "";
      status("miniPromoStatus", "Параметры изменились. Примени промокод заново.");
    }
    const quote = calculateQuote();
    $("miniDevices").value = String(quote.count);
    document.querySelectorAll("[data-count]").forEach(button => {
      button.setAttribute("aria-pressed", String(Number(button.dataset.count) === quote.count));
    });
    const hasPromo = state.promo?.key === currentQuoteKey();
    const finalPrice = hasPromo ? Number(state.promo.priceKopecks) : quote.total;
    $("miniQuote").textContent = rubles(finalPrice);
    $("miniQuoteMonthly").textContent = rubles(Math.round(finalPrice / quote.months / 100) * 100) + " в месяц в среднем";
    $("miniQuoteSave").textContent = hasPromo
      ? "Промокод −" + rubles(state.promo.discountKopecks)
      : quote.discountPercent ? "−" + quote.discountPercent + "%" : "Без скидки";
    $("miniQuoteBreakdown").textContent =
      "До скидок: " + rubles(quote.undiscountedMonthly) + " в месяц. Скидка за устройства: " +
      quote.deviceDiscountPercent + "%, за срок: " + quote.termDiscountPercent + "%." +
      (hasPromo ? " Дополнительная скидка по промокоду: " + rubles(state.promo.discountKopecks) + "." : "");
    $("miniTermDiscount").textContent = quote.termDiscountPercent ? "Скидка за срок: " + quote.termDiscountPercent + "%." : "Без скидки за срок.";
    const canPurchase = !!state.catalog?.purchaseEnabled && !!state.user && !state.purchaseBusy && !state.promoBusy;
    $("miniPurchase").disabled = !canPurchase;
    if (!state.catalog?.purchaseEnabled) {
      status("miniPurchaseStatus", "Покупка пока отключена: VPN-сервер ещё не подключён. Деньги не списываются.");
    } else {
      status("miniPurchaseStatus", "Выбранный тариф оплачивается с баланса.");
    }
  }

  function renderHome() {
    $("miniBalance").textContent = rubles(state.balance);
    const userName = state.user?.displayName || "друг";
    $("miniGreeting").textContent = "Привет, " + userName.split(" ")[0] + ".";
    const dashboard = state.dashboard || {};
    const sub = dashboard.subscription;
    const active = !!sub;
    $("miniSubscriptionStatus").textContent = active ? "Подписка активна" : "Нет активной подписки";
    $("miniSubscriptionStatus").previousElementSibling.classList.toggle("active", active);
    $("miniPlanTitle").textContent = active ? (sub.service_title || "Personal") : "Personal";
    $("miniPlanDetails").textContent = active
      ? "Действует до " + dateLabel(sub.expires_at) + ". Лимит: " + (sub.device_limit || 0) + " устройств."
      : "Выбери тариф, чтобы подключить свои устройства.";
    const used = Number(dashboard.devicesUsed || 0);
    const limit = Number(dashboard.deviceLimit || 0);
    $("miniDeviceCount").textContent = used + " занято";
    $("miniDeviceLimit").textContent = "Лимит " + (limit || "—");
    $("miniDeviceProgress").style.width = (limit ? Math.min(100, used / limit * 100) : 0) + "%";
    $("miniSubscriptionAction").textContent = active ? "Управлять устройствами" : "Выбрать подписку";
    $("miniSubscriptionAction").dataset.tab = active ? "devices" : "store";
    if (!dashboard.connectable) {
      $("miniInfraNote").textContent = "Нидерланды · Амстердам. Подключение VPN-инфраструктуры ещё не завершено.";
    } else {
      $("miniInfraNote").textContent = "Локация Нидерланды · Амстердам готова к подключению.";
    }
  }

  function renderStore() {
    const product = state.product;
    if (!product) {
      $("miniProductTitle").textContent = "Тариф временно недоступен";
      $("miniProductDescription").textContent = "Каталог пока не содержит активных тарифов.";
      $("miniPurchase").disabled = true;
      return;
    }
    $("miniProductTitle").textContent = product.title || "Personal";
    $("miniProductDescription").textContent = product.description || "Одна ссылка подписки для всех устройств. Happ автоматически учитывает занятые слоты.";
    $("miniDevices").min = String(state.catalog.subscriptionOptions?.minDevices || 4);
    $("miniDevices").max = String(state.catalog.subscriptionOptions?.maxDevices || 100);
    renderQuote();
  }

  function renderDevices() {
    const dashboard = state.dashboard || {};
    const used = Number(dashboard.devicesUsed || 0);
    const limit = Number(dashboard.deviceLimit || 0);
    $("miniDevicesUsed").textContent = String(used);
    $("miniDevicesMax").textContent = String(limit || "—");
    $("miniDevicesProgress").style.width = (limit ? Math.min(100, used / limit * 100) : 0) + "%";

    const root = $("miniDeviceList");
    root.replaceChildren();
    const devices = Array.isArray(dashboard.registeredDevices) ? dashboard.registeredDevices : [];
    if (!devices.length) {
      const empty = document.createElement("article");
      empty.className = "mini-card";
      empty.style.padding = "15px";
      const text = document.createElement("p");
      text.className = "mini-muted";
      text.textContent = dashboard.subscription
        ? "Пока нет зарегистрированных устройств. Добавь ссылку подписки в Happ."
        : "Сначала выбери и активируй подписку.";
      empty.append(text);
      root.append(empty);
    } else {
      devices.forEach(device => {
        const card = document.createElement("article");
        card.className = "mini-device-item";
        const main = document.createElement("div");
        main.className = "mini-device-main";
        const name = document.createElement("strong");
        name.textContent = [device.device_model, device.device_os].filter(Boolean).join(" · ") || "Устройство";
        const details = document.createElement("small");
        details.textContent = "Последняя активность: " + dateLabel(device.last_seen_at);
        const stateLabel = document.createElement("span");
        stateLabel.className = "mini-device-state";
        stateLabel.textContent = device.status === "active" ? "Активно" : "Отключено";
        main.append(name, details, stateLabel);
        card.append(main);
        if (device.status === "active") {
          const revoke = document.createElement("button");
          revoke.type = "button";
          revoke.className = "mini-revoke";
          revoke.textContent = "Отключить";
          revoke.addEventListener("click", () => revokeDevice(device.id, revoke));
          card.append(revoke);
        }
        root.append(card);
      });
    }
    const linkCard = $("miniSubscriptionLinkCard");
    linkCard.hidden = !dashboard.subscriptionUrl;
    $("miniSubscriptionUrl").textContent = dashboard.subscriptionUrl || "";
  }

  async function loadDashboard() {
    state.dashboard = await api("/api/vpn/dashboard");
    renderHome();
    if (state.tab === "devices") renderDevices();
  }

  async function refreshAll() {
    $("miniRefresh").disabled = true;
    try {
      const [wallet, dashboard, catalog] = await Promise.all([
        api("/api/wallet"),
        api("/api/vpn/dashboard"),
        api("/api/store/products")
      ]);
      state.balance = Number(wallet.balanceKopecks || 0);
      state.dashboard = dashboard;
      state.catalog = catalog;
      state.product = (catalog.products || [])[0] || null;
      renderHome();
      renderStore();
      renderDevices();
      toast("Данные обновлены.");
    } catch (error) {
      toast("Не удалось обновить данные: " + error.message);
    } finally {
      $("miniRefresh").disabled = false;
    }
  }

  async function applyPromo() {
    if (state.promoBusy || !state.product) return;
    const code = $("miniPromoCode").value.trim().toUpperCase();
    if (!code) {
      status("miniPromoStatus", "Введи промокод.", "error");
      return;
    }
    const button = $("miniApplyPromo");
    state.promoBusy = true;
    button.disabled = true;
    button.textContent = "Проверяем…";
    renderQuote();
    try {
      const quote = calculateQuote();
      const result = await api("/api/store/promo/validate", {
        method: "POST",
        body: JSON.stringify({
          serviceId: Number(state.product.id),
          deviceCount: quote.count,
          months: quote.months,
          code
        })
      });
      state.promo = {
        code: result.promoCode,
        discountKopecks: Number(result.discountKopecks),
        priceKopecks: Number(result.priceKopecks),
        key: currentQuoteKey()
      };
      $("miniQuote").textContent = rubles(state.promo.priceKopecks);
      $("miniQuoteSave").textContent = "−" + rubles(state.promo.discountKopecks);
      status("miniPromoStatus", "Промокод " + state.promo.code + " применён.", "success");
      haptic("light");
    } catch (error) {
      state.promo = null;
      const messages = {
        promo_code_invalid: "Такого промокода нет.",
        promo_code_unavailable: "Промокод ещё не действует или срок закончился.",
        promo_code_not_applicable: "Промокод не подходит к этому заказу.",
        promo_minimum_order: "Сумма заказа меньше минимальной.",
        promo_code_exhausted: "Лимит активаций исчерпан.",
        promo_already_used: "Ты уже использовал этот промокод."
      };
      status("miniPromoStatus", messages[error.message] || "Не удалось применить промокод.", "error");
      renderQuote();
    } finally {
      state.promoBusy = false;
      button.disabled = false;
      button.textContent = "Применить";
      renderQuote();
    }
  }

  async function purchase() {
    if (state.purchaseBusy || !state.product) return;
    if (!$("miniTerms").checked) return status("miniPurchaseStatus", "Подтверди пользовательское соглашение и условия оплаты.", "error");
    if (!$("miniPrivacy").checked) return status("miniPurchaseStatus", "Необходимо отдельное согласие на обработку персональных данных.", "error");
    if (!state.catalog?.purchaseEnabled) return status("miniPurchaseStatus", "Покупка отключена до подключения VPN-сервера. Деньги не списываются.", "error");
    state.purchaseBusy = true;
    $("miniPurchase").textContent = "Проверяем заказ…";
    renderQuote();
    try {
      const quote = calculateQuote();
      const result = await api("/api/store/purchase", {
        method: "POST",
        body: JSON.stringify({
          serviceId: Number(state.product.id),
          deviceCount: quote.count,
          months: quote.months,
          termsAccepted: true,
          personalDataConsent: true,
          promoCode: state.promo?.key === currentQuoteKey() ? state.promo.code : null
        })
      });
      state.balance = Number(result.balanceKopecks ?? state.balance);
      $("miniTerms").checked = false;
      $("miniPrivacy").checked = false;
      status("miniPurchaseStatus", "Подписка активирована. Открой раздел «Устройства», чтобы скопировать ссылку.", "success");
      toast("Подписка активирована.");
      haptic("success");
      await refreshAll();
      setTab("devices");
    } catch (error) {
      const messages = {
        insufficient_balance: "Недостаточно средств. Пополни баланс в личном кабинете.",
        vpn_provider_not_configured: "VPN-сервер ещё не подключён. Деньги не списаны.",
        vpn_location_not_ready: "Локация пока не готова. Деньги не списаны.",
        promo_code_invalid: "Промокод недействителен. Деньги не списаны.",
        promo_code_unavailable: "Срок действия промокода закончился.",
        promo_code_not_applicable: "Промокод не подходит к заказу."
      };
      status("miniPurchaseStatus", messages[error.message] || ("Не удалось оформить подписку: " + error.message), "error");
      haptic("error");
    } finally {
      state.purchaseBusy = false;
      $("miniPurchase").textContent = "Оформить подписку";
      renderQuote();
    }
  }

  async function revokeDevice(id, button) {
    if (!id || button.disabled) return;
    button.disabled = true;
    button.textContent = "Отключаем…";
    try {
      await api("/api/vpn/subscription-devices/revoke", {
        method: "POST",
        body: JSON.stringify({ deviceId: Number(id) })
      });
      toast("Устройство отключено.");
      await loadDashboard();
    } catch (error) {
      toast("Не удалось отключить устройство: " + error.message);
      button.disabled = false;
      button.textContent = "Отключить";
    }
  }

  async function createSbpPayment() {
    const amountRub = Number($("miniTopupAmount").value);
    const button = $("miniTopupCreate");
    button.disabled = true;
    button.textContent = "Создаём платёж…";
    status("miniTopupStatus", "Подготавливаем СБП…");
    try {
      const result = await api("/api/wallet/sbp-payments", {
        method: "POST",
        body: JSON.stringify({ amountRub })
      });
      const url = result.paymentUrl || result.confirmationUrl;
      if (!url || !/^https:\/\//i.test(url)) throw new Error("payment_url_missing");
      if (tg?.openLink) tg.openLink(url);
      else location.assign(url);
    } catch (error) {
      const messages = {
        sbp_provider_not_configured: "СБП-эквайер ещё не подключён. Оплата пока недоступна.",
        topup_amount_must_be_100_to_50000: "Укажи сумму от 100 до 50 000 ₽."
      };
      status("miniTopupStatus", messages[error.message] || "Не удалось создать платёж: " + error.message, "error");
    } finally {
      button.disabled = false;
      button.textContent = "Оплатить через СБП";
    }
  }

  async function loadSupportStatus() {
    try {
      const data = await api("/api/support/status");
      if (data.telegramLinked) {
        $("miniTelegramDescription").textContent = "Этот Telegram уже подключён. Ответы администрации придут сюда.";
        $("miniTelegramConnect").hidden = true;
      } else if (data.telegramBotUsername) {
        $("miniTelegramDescription").textContent = "Подключи чат, чтобы отправлять сообщения в поддержку прямо из Telegram.";
        $("miniTelegramConnect").hidden = false;
      } else {
        $("miniTelegramDescription").textContent = "Чат на сайте доступен. Telegram-бот ещё не настроен.";
        $("miniTelegramConnect").hidden = true;
      }
    } catch (_) {
      $("miniTelegramDescription").textContent = "Не удалось проверить подключение Telegram.";
    }
  }

  async function connectSupportTelegram() {
    const button = $("miniTelegramConnect");
    button.disabled = true;
    button.textContent = "Создаём ссылку…";
    try {
      const result = await api("/api/support/telegram-link", { method: "POST", body: "{}" });
      if (tg?.openTelegramLink) tg.openTelegramLink(result.url);
      else if (tg?.openLink) tg.openLink(result.url);
      else location.assign(result.url);
    } catch (error) {
      status("miniSupportStatus", "Не удалось подключить Telegram: " + error.message, "error");
    } finally {
      button.disabled = false;
      button.textContent = "Подключить";
    }
  }

  function make(tag, className, value) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (value !== undefined) el.textContent = value;
    return el;
  }

  function renderTickets() {
    const root = $("miniTicketList");
    root.replaceChildren();
    if (!state.tickets.length) {
      root.append(make("p", "mini-muted", "Обращений пока нет."));
      return;
    }
    const labels = { open:"Открыто", waiting_admin:"Ждёт ответа", waiting_user:"Ответ администрации", closed:"Закрыто" };
    state.tickets.forEach(ticket => {
      const button = make("button", "mini-ticket");
      button.type = "button";
      button.setAttribute("aria-pressed", String(Number(ticket.id) === Number(state.selectedTicketId)));
      button.append(make("strong", "", ticket.ticket_code + " · " + ticket.subject));
      button.append(make("small", "", (labels[ticket.status] || "Обращение") + " · " + dateLabel(ticket.updated_at)));
      button.addEventListener("click", () => selectTicket(Number(ticket.id)));
      root.append(button);
    });
  }

  function showNewTicket() {
    $("miniNewTicketForm").hidden = false;
    $("miniConversation").hidden = true;
    $("miniChatHeading").replaceChildren(
      make("strong", "", "Новое обращение"),
      make("p", "", "Опиши вопрос, и поддержка ответит в этом чате.")
    );
  }

  async function loadTicketMessages(ticketId) {
    const ticket = state.tickets.find(item => Number(item.id) === Number(ticketId));
    if (!ticket) return showNewTicket();
    $("miniNewTicketForm").hidden = true;
    $("miniConversation").hidden = false;
    $("miniChatHeading").replaceChildren(
      make("strong", "", ticket.subject),
      make("p", "", ticket.ticket_code + " · " + ticket.status)
    );
    $("miniClosedNote").hidden = ticket.status !== "closed";
    $("miniReplyForm").hidden = ticket.status === "closed";
    const data = await api("/api/support/messages?ticketId=" + encodeURIComponent(ticketId));
    if (Number(state.selectedTicketId) !== Number(ticketId)) return;
    const root = $("miniMessages");
    root.replaceChildren();
    if (!data.messages?.length) {
      root.append(make("p", "mini-muted", "Сообщений пока нет."));
    } else {
      data.messages.forEach(item => {
        const admin = item.sender_role === "admin";
        const assistant = item.sender_role === "assistant";
        const bubble = make("article", "mini-message" + (admin ? " admin" : assistant ? " assistant" : ""));
        bubble.append(make("small", "", (admin ? "Поддержка NettleVPN" : assistant ? "AI-помощник NettleVPN" : "Вы") + " · " +
          (item.created_at ? new Date(item.created_at).toLocaleString("ru-RU") : "")));
        bubble.append(make("p", "", item.body));
        root.append(bubble);
      });
      root.scrollTop = root.scrollHeight;
    }
    renderTickets();
  }

  async function loadSupportTickets(keep = true) {
    const data = await api("/api/support/tickets");
    state.tickets = Array.isArray(data.tickets) ? data.tickets : [];
    if (keep && state.selectedTicketId && !state.tickets.some(item => Number(item.id) === Number(state.selectedTicketId))) {
      state.selectedTicketId = null;
    }
    if (!state.selectedTicketId && state.tickets.length) state.selectedTicketId = Number(state.tickets[0].id);
    renderTickets();
    if (state.selectedTicketId) await loadTicketMessages(state.selectedTicketId);
    else showNewTicket();
  }

  async function loadSupport() {
    await Promise.all([loadSupportStatus(), loadSupportTickets()]);
  }

  async function selectTicket(ticketId) {
    state.selectedTicketId = ticketId;
    renderTickets();
    try {
      await loadTicketMessages(ticketId);
      status("miniSupportStatus", "");
    } catch (error) {
      status("miniSupportStatus", "Не удалось загрузить переписку: " + error.message, "error");
    }
  }

  async function createTicket(event) {
    event.preventDefault();
    if (state.supportBusy) return;
    const subject = $("miniTicketSubject").value.trim();
    const body = $("miniTicketBody").value.trim();
    if (!subject || !body) return status("miniSupportStatus", "Укажи тему и текст обращения.", "error");
    state.supportBusy = true;
    $("miniCreateTicket").disabled = true;
    $("miniCreateTicket").textContent = "Отправляем…";
    try {
      const result = await api("/api/support/messages", {
        method: "POST",
        body: JSON.stringify({ subject, body })
      });
      $("miniNewTicketForm").reset();
      state.selectedTicketId = Number(result.ticket.id);
      await loadSupportTickets(false);
      status("miniSupportStatus", "Обращение " + result.ticket.ticket_code + " создано.", "success");
      haptic("success");
    } catch (error) {
      status("miniSupportStatus", "Не удалось отправить обращение: " + error.message, "error");
    } finally {
      state.supportBusy = false;
      $("miniCreateTicket").disabled = false;
      $("miniCreateTicket").textContent = "Отправить обращение";
    }
  }

  async function sendReply(event) {
    event.preventDefault();
    if (state.supportBusy || !state.selectedTicketId) return;
    const body = $("miniReplyBody").value.trim();
    if (!body) return;
    state.supportBusy = true;
    $("miniReplyForm").querySelector("button").disabled = true;
    try {
      await api("/api/support/messages", {
        method: "POST",
        body: JSON.stringify({ ticketId: state.selectedTicketId, body })
      });
      $("miniReplyBody").value = "";
      await loadSupportTickets();
      status("miniSupportStatus", "Сообщение отправлено.", "success");
    } catch (error) {
      status("miniSupportStatus", "Не удалось отправить сообщение: " + error.message, "error");
    } finally {
      state.supportBusy = false;
      $("miniReplyForm").querySelector("button").disabled = false;
    }
  }

  async function authenticate() {
    try {
      if (!tg?.initData) {
        throw new Error("Открой это приложение через Telegram-бота NettleVPN.");
      }
      const result = await api("/api/auth/vpn-miniapp", {
        method: "POST",
        body: JSON.stringify({ initData: tg.initData })
      });
      if (!result.user) throw new Error("Сервер не вернул профиль Telegram.");
      state.user = result.user;
      $("miniAuthState").hidden = true;
      $("miniWorkspace").hidden = false;
      await refreshAll();
      const initialTab = new URLSearchParams(location.search).get("tab");
      setTab(initialTab || "home");
      const sectionName = {home:"главная",store:"магазин",devices:"устройства",support:"поддержка"}[state.tab];
      if (sectionName) toast("Добро пожаловать. Открыта вкладка: " + sectionName + ".");
    } catch (error) {
      $("miniAuthState").replaceChildren(
        make("strong", "", "Не удалось войти в NettleVPN"),
        make("p", "", error.message === "vpn_telegram_bot_not_configured"
          ? "Администратор ещё не подключил Telegram-бота."
          : error.message),
        make("a", "mini-button mini-button-outline", "Открыть личный кабинет на сайте")
      );
      const link = $("miniAuthState").querySelector("a");
      link.href = "./app.html";
      link.style.marginTop = "5px";
      status("miniPurchaseStatus", "Вход не выполнен.", "error");
    }
  }

  function bindEvents() {
    document.querySelectorAll("[data-tab]").forEach(button => {
      button.addEventListener("click", () => setTab(button.dataset.tab));
    });
    $("miniRefresh").addEventListener("click", refreshAll);
    $("miniDevicesRefresh").addEventListener("click", loadDashboard);
    $("miniSupportRefresh").addEventListener("click", () => loadSupport().catch(error => status("miniSupportStatus", error.message, "error")));
    $("miniDevicesMinus").addEventListener("click", () => {
      $("miniDevices").value = String(Math.max(4, Number($("miniDevices").value || 4) - 1));
      renderQuote();
    });
    $("miniDevicesPlus").addEventListener("click", () => {
      $("miniDevices").value = String(Math.min(100, Number($("miniDevices").value || 4) + 1));
      renderQuote();
    });
    $("miniDevices").addEventListener("change", renderQuote);
    $("miniMonths").addEventListener("change", renderQuote);
    document.querySelectorAll("[data-count]").forEach(button => button.addEventListener("click", () => {
      $("miniDevices").value = button.dataset.count;
      renderQuote();
    }));
    $("miniPromoCode").addEventListener("input", () => {
      if (state.promo) {
        state.promo = null;
        renderQuote();
        status("miniPromoStatus", "Промокод изменён. Примени его заново.");
      }
    });
    $("miniPromoCode").addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        applyPromo();
      }
    });
    $("miniApplyPromo").addEventListener("click", applyPromo);
    $("miniPurchase").addEventListener("click", purchase);
    $("miniTelegramConnect").addEventListener("click", connectSupportTelegram);
    $("miniNewTicket").addEventListener("click", () => {
      state.selectedTicketId = null;
      renderTickets();
      showNewTicket();
      status("miniSupportStatus", "");
    });
    $("miniNewTicketForm").addEventListener("submit", createTicket);
    $("miniReplyForm").addEventListener("submit", sendReply);
    $("miniCopySubscription").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText($("miniSubscriptionUrl").textContent);
        toast("Ссылка подписки скопирована.");
      } catch (_) {
        toast("Не удалось скопировать ссылку.");
      }
    });
    $("miniTopupToggle")?.addEventListener("click", () => {
      $("miniTopupForm").hidden = !$("miniTopupForm").hidden;
      haptic("light");
    });
    $("miniTopupCancel")?.addEventListener("click", () => $("miniTopupForm").hidden = true);
    document.querySelectorAll("[data-topup-amount]").forEach(button => button.addEventListener("click", () => {
      $("miniTopupAmount").value = button.dataset.topupAmount;
      document.querySelectorAll("[data-topup-amount]").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
    }));
    $("miniTopupAmount")?.addEventListener("input", () => {
      document.querySelectorAll("[data-topup-amount]").forEach(item => item.setAttribute("aria-pressed", String(Number(item.dataset.topupAmount) === Number($("miniTopupAmount").value))));
    });
    $("miniTopupCreate")?.addEventListener("click", createSbpPayment);
    if (tg?.BackButton) {
      tg.BackButton.onClick(() => {
        if (state.tab !== "home") setTab("home");
        else tg.close();
      });
    }
  }

  function initializeTelegram() {
    if (!tg) return;
    try {
      tg.ready();
      tg.expand();
      if (tg.setHeaderColor) tg.setHeaderColor("#f4f7f4");
      if (tg.setBackgroundColor) tg.setBackgroundColor("#f4f7f4");
      if (tg.enableClosingConfirmation) tg.enableClosingConfirmation();
    } catch (_) {}
  }

  async function start() {
    initializeTelegram();
    bindEvents();
    await authenticate();
  }

  start();
})();