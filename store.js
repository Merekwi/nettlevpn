(() => {
  "use strict";

  const API = "https://api.nettlegroup.space";
  const $ = id => document.getElementById(id);
  const state = {
    authenticated: false,
    catalog: null,
    product: null,
    deviceCount: 4,
    months: 1,
    purchaseEnabled: false,
    documentsLoaded: false,
    busy: false,
    promoBusy: false,
    promo: null,
    purchased: false
  };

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
    const value = Number(kopecks || 0);
    return new Intl.NumberFormat("ru-RU", {
      minimumFractionDigits: value % 100 ? 2 : 0,
      maximumFractionDigits: 2
    }).format(value / 100) + " ₽";
  }

  function monthLabel(value) {
    if (value === 1) return "1 месяц";
    if (value === 3) return "3 месяца";
    return value + " месяцев";
  }

  function showMessage(text, error = false) {
    const node = $("storeMessage");
    node.textContent = text || "";
    node.classList.toggle("error", !!error);
  }

  function showCheckoutMessage(text, error = false) {
    const node = $("checkoutStatus");
    node.textContent = text || "";
    node.classList.toggle("error", !!error);
  }

  function make(tag, className, value) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (value !== undefined) item.textContent = value;
    return item;
  }

  function quoteDetails() {
    const options = state.catalog?.subscriptionOptions || {};
    const base = Number(state.product?.price_kopecks || 0);
    const minDevices = Number(options.minDevices || 4);
    const maxDevices = Number(options.maxDevices || 100);
    const extraPrice = Number(options.extraDevicePriceKopecks || 2500);
    const tiers = options.deviceTierDiscounts || [
      { from: 4, to: 5, coefficient: 1.00 },
      { from: 6, to: 9, coefficient: 0.95 },
      { from: 10, to: 19, coefficient: 0.90 },
      { from: 20, to: 49, coefficient: 0.85 },
      { from: 50, to: 100, coefficient: 0.80 }
    ];
    const terms = options.termCoefficients || { 1: 1, 3: 0.92, 6: 0.85, 12: 0.75 };
    const count = Math.min(maxDevices, Math.max(minDevices, Number(state.deviceCount) || minDevices));
    const undiscountedMonthly = base + (count - minDevices) * extraPrice;
    const tier = tiers.find(item => count >= Number(item.from) && count <= Number(item.to));
    const deviceCoefficient = Number(tier?.coefficient ?? 1);
    const monthly = Math.round(undiscountedMonthly * deviceCoefficient / 100) * 100;
    const termCoefficient = Number(terms[state.months] || 1);
    const total = Math.round(monthly * state.months * termCoefficient / 100) * 100;
    const undiscountedTotal = undiscountedMonthly * state.months;
    return {
      total,
      monthly,
      averageMonthly: Math.round(total / state.months / 100) * 100,
      undiscountedMonthly,
      savings: Math.max(0, undiscountedTotal - total),
      termCoefficient,
      deviceCoefficient,
      discountPercent: Math.round((1 - total / undiscountedTotal) * 1000) / 10
    };
  }
  function quoteKopecks() {
    return quoteDetails().total;
  }

  function quoteKey() {
    return [Number(state.product?.id||0),state.deviceCount,state.months].join(":");
  }
  function finalQuoteKopecks() {
    const promo=state.promo;
    return promo&&promo.quoteKey===quoteKey()
      ? Math.max(100,quoteKopecks()-Number(promo.discountKopecks||0))
      : quoteKopecks();
  }
  function setPromoStatus(text,error=false,success=false) {
    const node=$("promoCodeStatus");
    if(!node)return;
    node.textContent=text||"";
    node.classList.toggle("error",!!error);
    node.classList.toggle("success",!!success);
  }
  function clearPromo(statusText="Промокод можно добавить перед оплатой.") {
    state.promo=null;
    if($("promoCodeInput"))$("promoCodeInput").value="";
    setPromoStatus(statusText);
    updateCheckoutSummary();
  }
  async function applyPromo() {
    if(state.promoBusy||state.busy||state.purchased)return;
    const code=$("promoCodeInput").value.trim().toUpperCase();
    if(!code){clearPromo("Введи промокод.");return;}
    state.promoBusy=true;
    const button=$("applyPromo");
    button.disabled=true;
    button.textContent="Проверяем…";
    state.promo=null;
    setPromoStatus("Проверяем срок действия и условия промокода…");
    updatePayAvailability();
    try{
      const data=await api("/api/store/promo/validate",{
        method:"POST",
        body:JSON.stringify({
          serviceId:Number(state.product.id),
          deviceCount:state.deviceCount,
          months:state.months,
          code
        })
      });
      state.promo={
        code:data.promoCode,
        discountKopecks:Number(data.discountKopecks),
        originalPriceKopecks:Number(data.originalPriceKopecks),
        priceKopecks:Number(data.priceKopecks),
        quoteKey:quoteKey()
      };
      $("promoCodeInput").value=data.promoCode;
      setPromoStatus("Промокод применён. Экономия "+rubles(data.discountKopecks)+".",false,true);
      updateCheckoutSummary();
    }catch(error){
      const messages={
        promo_code_invalid:"Такого промокода нет. Проверь написание.",
        promo_code_unavailable:"Срок действия промокода ещё не начался или уже закончился.",
        promo_code_not_applicable:"Этот промокод не подходит для выбранного тарифа.",
        promo_minimum_order:"Сумма заказа меньше минимальной для этого промокода.",
        promo_code_exhausted:"Лимит активаций промокода исчерпан.",
        promo_already_used:"Ты уже использовал этот промокод.",
        promo_discount_unavailable:"Скидка для этого заказа недоступна."
      };
      setPromoStatus(messages[error.message]||("Не удалось применить промокод: "+error.message),true);
      state.promo=null;
      updateCheckoutSummary();
    }finally{
      state.promoBusy=false;
      button.disabled=false;
      button.textContent="Применить";
      updatePayAvailability();
    }
  }

  function renderProduct() {
    const root = $("storeProducts");
    root.replaceChildren();
    const product = state.product;
    if (!product) {
      root.append(make("p", "section-copy", "Сейчас нет доступных товаров."));
      return;
    }

    const card = make("article", "store-product-customizable");
    const info = make("div", "store-product-main");
    info.append(
      make("div", "eyebrow", "ПОДПИСКА PERSONAL"),
      make("h2", "", product.title || "Personal"),
      make("p", "", product.description || "Одна ссылка подписки для всех устройств. Happ автоматически учитывает занятые слоты.")
    );

    const features = make("div", "store-product-features");
    [
      "Нидерланды · Амстердам",
      "VLESS для Happ",
      "Одна ссылка подписки для всех устройств"
    ].forEach(value => features.append(make("span", "store-feature", value)));
    info.append(features);

    const config = make("div", "store-config");
    const grid = make("div", "store-config-grid");

    const deviceField = make("div", "store-config-field");
    deviceField.append(make("span", "", "Устройств в подписке"));
    const quantity = make("div", "store-quantity");
    const deviceInput = make("input", "store-device-input");
    deviceInput.id = "storeDeviceCount";
    deviceInput.type = "number";
    deviceInput.inputMode = "numeric";
    deviceInput.min = "4";
    deviceInput.max = "100";
    deviceInput.step = "1";
    deviceInput.value = String(state.deviceCount);
    deviceInput.setAttribute("aria-label", "Количество устройств в подписке");
    const presetButtons = [];
    const updatePresetState = () => {
      presetButtons.forEach(button => {
        button.setAttribute("aria-pressed", String(Number(button.dataset.count) === state.deviceCount));
      });
    };
    const setDeviceCount = value => {
      const parsed = Number(value);
      if (!Number.isFinite(parsed)) return;
      state.deviceCount = Math.min(100, Math.max(4, Math.round(parsed)));
      deviceInput.value = String(state.deviceCount);
      updatePresetState();
      updateQuote();
    };
    const minus = make("button", "store-quantity-button", "−");
    minus.type = "button";
    minus.setAttribute("aria-label", "Уменьшить количество устройств");
    minus.addEventListener("click", () => setDeviceCount(state.deviceCount - 1));
    const plus = make("button", "store-quantity-button", "+");
    plus.type = "button";
    plus.setAttribute("aria-label", "Увеличить количество устройств");
    plus.addEventListener("click", () => setDeviceCount(state.deviceCount + 1));
    deviceInput.addEventListener("change", () => setDeviceCount(deviceInput.value));
    deviceInput.addEventListener("keydown", event => {
      if (event.key === "Enter") setDeviceCount(deviceInput.value);
    });
    quantity.append(minus, deviceInput, plus);
    const presets = make("div", "store-presets");
    [4, 6, 10, 20].forEach(count => {
      const preset = make("button", "store-preset", String(count));
      preset.type = "button";
      preset.dataset.count = String(count);
      preset.setAttribute("aria-label", count + " устройств");
      preset.addEventListener("click", () => setDeviceCount(count));
      presetButtons.push(preset);
      presets.append(preset);
    });
    deviceField.append(
      quantity,
      presets,
      make("small", "store-field-hint", "От 4 до 100 устройств. Один общий ключ для всех.")
    );
    updatePresetState();
    const monthField = make("label", "store-config-field");
    monthField.append(make("span", "", "Срок подписки"));
    const monthSelect = make("select", "");
    monthSelect.id = "storeMonths";
    const monthOptions = state.catalog?.subscriptionOptions?.monthOptions || [1, 3, 6, 12];
    monthOptions.forEach(months => {
      const option = make("option", "", monthLabel(Number(months)));
      option.value = String(months);
      option.selected = Number(months) === state.months;
      monthSelect.append(option);
    });
    monthSelect.addEventListener("change", () => {
      state.months = Number(monthSelect.value);
      updateQuote();
    });
    monthField.append(monthSelect);

    grid.append(deviceField, monthField);
    const total = make("div", "store-config-total");
    const totalLabel = make("div");
    totalLabel.append(make("small", "", "Стоимость подписки"));
    const amount = make("strong", "", rubles(quoteKopecks()));
    amount.id = "storeQuote";
    totalLabel.append(amount, make("small", "store-config-monthly", rubles(quoteDetails().averageMonthly) + " в месяц в среднем"));
    totalLabel.lastChild.id = "storeQuoteMonthly";
    total.append(totalLabel, make("small", "", "итог за выбранный срок"));

    
    const breakdown = make("p", "store-config-breakdown", "");
    breakdown.id = "storeQuoteBreakdown";
    const baseNote = make(
      "p",
      "store-config-base",
      "149 ₽ включают 4 устройства. Каждое дополнительное устройство — 25 ₽ в месяц до скидок. Скидка за объём: от 6 устройств — 5%, от 10 — 10%, от 20 — 15%, от 50 — 20%. Скидка за срок: 3 месяца — 8%, 6 месяцев — 15%, 12 месяцев — 25%."
    );
    const continueButton = make("button", "button button-primary", "Продолжить к оплате");
    continueButton.type = "button";
    continueButton.addEventListener("click", openCheckout);

    config.append(grid, total, breakdown, baseNote, continueButton);
    card.append(info, config);
    root.append(card);
    updateQuote();
  }

  function updateQuote() {
    if(state.promo&&state.promo.quoteKey!==quoteKey()){
      state.promo=null;
      if($("promoCodeInput"))$("promoCodeInput").value="";
      setPromoStatus("Параметры тарифа изменились. Промокод нужно применить заново.");
    }
    const amount = $("storeQuote");
    if (amount) amount.textContent = rubles(quoteKopecks());
    const details = quoteDetails();
    const monthly = $("storeQuoteMonthly");
    if (monthly) monthly.textContent = rubles(details.averageMonthly) + " в месяц в среднем";
    const breakdown = $("storeQuoteBreakdown");
    if (breakdown) breakdown.textContent = "За месяц до скидок: " + rubles(details.undiscountedMonthly) + ". Скидка за объём: " + Math.round((1 - details.deviceCoefficient) * 100) + "%; за срок: " + Math.round((1 - details.termCoefficient) * 100) + "%. Экономия: " + rubles(details.savings) + " (" + details.discountPercent + "%).";
    updateCheckoutSummary();
  }

  function addSummaryItem(root, label, value) {
    const item = make("div", "checkout-summary-item");
    item.append(make("span", "", label), make("strong", "", value));
    root.append(item);
  }

  function updateCheckoutSummary() {
    if (!$("checkoutSummary") || !state.product) return;
    const root = $("checkoutSummary");
    root.replaceChildren();
    addSummaryItem(root, "Тариф", state.product.title || "Personal");
    addSummaryItem(root, "Устройства", String(state.deviceCount) + " · один общий ключ");
    addSummaryItem(root, "Срок", monthLabel(state.months));
    addSummaryItem(root, "Скидка по тарифу", quoteDetails().discountPercent + "%");
    if(state.promo&&state.promo.quoteKey===quoteKey()){
      addSummaryItem(root,"Промокод",state.promo.code);
      addSummaryItem(root,"Дополнительная скидка","−"+rubles(state.promo.discountKopecks));
    }
    $("checkoutTotal").textContent = rubles(finalQuoteKopecks());
    updatePayAvailability();
  }

  async function loadLegalDocuments() {
    if (state.documentsLoaded) return;
    const root = $("checkoutDocuments");
    root.replaceChildren(make("p", "vpn-muted", "Загружаем документы…"));
    const sections = [
      ["agreement", "Пользовательское соглашение"],
      ["offer", "Общие условия доступа и оплаты"],
      ["privacy", "Политика конфиденциальности"],
      ["consent", "Согласие на обработку персональных данных"],
      ["refunds", "Оплата и возвраты"],
      ["rules", "Правила использования"]
    ];
    try {
      const response = await fetch("./legal.html", { cache: "no-store" });
      if (!response.ok) throw new Error("Не удалось загрузить документы.");
      const source = new DOMParser().parseFromString(await response.text(), "text/html");
      root.replaceChildren();
      sections.forEach(([id, title]) => {
        const original = source.getElementById(id);
        if (!original) return;
        const details = make("details", "checkout-document");
        const summary = make("summary", "", title);
        const content = make("div", "checkout-document-content");
        content.append(document.importNode(original, true));
        details.append(summary, content);
        root.append(details);
      });
      if (!root.childElementCount) throw new Error("В документах не найдены разделы.");
      state.documentsLoaded = true;
    } catch (error) {
      root.replaceChildren(make("p", "checkout-status error", error.message));
      throw error;
    }
  }

  function updatePayAvailability() {
    const button = $("checkoutPay");
    if (!button) return;
    const terms = $("checkoutTerms")?.checked === true;
    const consent = $("checkoutPrivacy")?.checked === true;
    const available = state.purchaseEnabled;
    const canPay = state.authenticated && available && terms && consent && state.documentsLoaded && !state.busy && !state.promoBusy && !state.purchased;
    button.disabled = !canPay;

    const note = $("checkoutAvailability");
    if (!available) {
      note.hidden = false;
      note.textContent = "Покупка пока недоступна: подключение VPN-инфраструктуры ещё не завершено.";
    } else if (!state.authenticated) {
      note.hidden = false;
      note.textContent = "Войди в аккаунт Nettle Verify, чтобы оплатить заказ.";
    } else {
      note.hidden = true;
      note.textContent = "";
    }
  }

  async function openCheckout() {
    $("checkoutPanel").hidden = false;
    $("checkoutTerms").checked = false;
    $("checkoutPrivacy").checked = false;
    state.promo=null;
    $("promoCodeInput").value="";
    setPromoStatus("Промокод можно добавить перед оплатой.");
    $("storeLogin").hidden = state.authenticated;
    updateCheckoutSummary();
    showCheckoutMessage("");
    updatePayAvailability();
    $("checkoutPanel").scrollIntoView({ behavior: "smooth", block: "start" });
    try {
      await loadLegalDocuments();
      updatePayAvailability();
    } catch (error) {
      showCheckoutMessage(error.message, true);
    }
  }

  async function loadBalance() {
    try {
      const data = await api("/api/wallet");
      $("storeBalance").textContent = "Баланс: " + rubles(data.balanceKopecks);
      return Number(data.balanceKopecks);
    } catch (error) {
      if (error.message !== "authentication_required") showMessage("Не удалось загрузить баланс: " + error.message, true);
      return null;
    }
  }

  function showSuccess(result) {
    state.purchased = true;
    $("checkoutPay").disabled = true;
    const currentBalance = result.balanceKopecks;
    if (currentBalance != null) $("storeBalance").textContent = "Баланс: " + rubles(currentBalance);
    const notice = make("div", "checkout-success");
    notice.append(
      make("strong", "", "Подписка активирована."),
      make("p", "", "Создана одна общая ссылка для " + state.deviceCount +
        " устройств. Когда устройство добавит или обновит ссылку в Happ, оно займёт один слот автоматически. Действует до " +
        new Date(result.purchase.grant.expires_at).toLocaleDateString("ru-RU") + ".")
    );
    const link = make("a", "", "Открыть подписку и устройства");
    link.href = "./connections.html";
    const copy = make("button", "vpn-mini-button", "Копировать ссылку подписки");
    copy.type = "button";
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(result.config.subscriptionUrl);
        copy.textContent = "Ссылка скопирована";
      } catch (_) {
        copy.textContent = "Не удалось скопировать";
      }
    });
    notice.append(link, document.createTextNode(" "), copy);
    $("checkoutStatus").replaceChildren(notice);
    $("checkoutStatus").classList.remove("error");
  }

  async function pay() {
    if (state.busy || state.promoBusy || state.purchased) return;
    if (!state.authenticated) {
      $("storeLogin").hidden = false;
      showCheckoutMessage("Сначала войди в аккаунт Nettle Verify.", true);
      return;
    }
    if (!$("checkoutTerms").checked) {
      showCheckoutMessage("Подтверди принятие пользовательского соглашения и общих условий.", true);
      return;
    }
    if (!$("checkoutPrivacy").checked) {
      showCheckoutMessage("Для продолжения требуется отдельное согласие на обработку персональных данных.", true);
      return;
    }
    if (!state.purchaseEnabled) {
      showCheckoutMessage("Сервер пока не подключён. Оплата отключена.", true);
      return;
    }

    state.busy = true;
    const button = $("checkoutPay");
    button.textContent = "Проверяем заказ…";
    updatePayAvailability();
    showCheckoutMessage("Проверяем баланс и подготавливаем выбранные ключи…");
    try {
      const result = await api("/api/store/purchase", {
        method: "POST",
        body: JSON.stringify({
          serviceId: Number(state.product.id),
          deviceCount: state.deviceCount,
          months: state.months,
          termsAccepted: true,
          personalDataConsent: true,
          promoCode: state.promo&&state.promo.quoteKey===quoteKey()?state.promo.code:null
        })
      });
      showSuccess(result);
      await loadBalance();
    } catch (error) {
      const errors = {
        insufficient_balance: "Недостаточно средств на балансе. Пополни его в личном кабинете.",
        permanent_subscription_already_active: "У аккаунта уже есть бессрочная активная подписка.",
        product_not_found: "Этот тариф больше недоступен.",
        vpn_provider_not_configured: "VPN-сервер ещё не подключён. Деньги не списаны.",
        vpn_location_not_ready: "Локация пока не готова. Деньги не списаны.",
        invalid_device_count: "Выбрано недопустимое количество устройств.",
        promo_code_invalid: "Промокод недействителен. Деньги не списаны.",
        promo_code_unavailable: "Срок действия промокода завершён или ещё не начался.",
        promo_code_not_applicable: "Промокод не подходит к выбранному тарифу.",
        promo_minimum_order: "Сумма заказа меньше минимальной для промокода.",
        promo_code_exhausted: "Лимит активаций промокода исчерпан.",
        promo_already_used: "Этот промокод уже использован твоим аккаунтом.",
        promo_discount_unavailable: "Скидка по этому промокоду не может быть применена.",
        invalid_subscription_term: "Выбран недопустимый срок подписки.",
        terms_acceptance_required: "Не подтверждено пользовательское соглашение.",
        personal_data_consent_required: "Не получено отдельное согласие на обработку персональных данных.",
        device_limit_below_current: "Сейчас занято " + (error.data?.devicesUsed || "несколько") + " слотов. Сначала освободи лишние слоты в разделе «Подписка», затем уменьши лимит."
      };
      showCheckoutMessage(errors[error.message] || error.message, true);
      if (error.message === "insufficient_balance") {
        const link = make("a", "", "Пополнить баланс");
        link.href = "./app.html#walletPanel";
        $("checkoutStatus").append(document.createTextNode(" "), link);
      }
    } finally {
      state.busy = false;
      button.textContent = "Оплатить";
      updatePayAvailability();
    }
  }

  async function initialize() {
    try {
      const [session, catalog] = await Promise.all([
        api("/api/session"),
        api("/api/store/products")
      ]);
      state.authenticated = !!(session.authenticated && session.user);
      state.catalog = catalog;
      state.product = (catalog.products || [])[0] || null;
      state.purchaseEnabled = !!catalog.purchaseEnabled;
      $("storeLogin").hidden = state.authenticated;
      if (state.authenticated) await loadBalance();
      else $("storeBalance").textContent = "Войди для просмотра баланса";
      renderProduct();
      if (!state.purchaseEnabled) {
        showMessage("Покупка пока отключена до завершения подключения и проверки VPN-сервера. Средства не списываются.", true);
      }
    } catch (error) {
      showMessage("Не удалось загрузить магазин: " + error.message, true);
      $("storeProducts").replaceChildren(make("p", "store-message error", "Каталог временно недоступен."));
    }
  }

  $("checkoutBack").addEventListener("click", () => {
    $("checkoutPanel").hidden = true;
    $("storeProducts").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("checkoutTerms").addEventListener("change", updatePayAvailability);
  $("checkoutPrivacy").addEventListener("change", updatePayAvailability);
  $("checkoutPay").addEventListener("click", pay);
  $("applyPromo").addEventListener("click",applyPromo);
  $("promoCodeInput").addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();applyPromo();}});
  $("promoCodeInput").addEventListener("input",()=>{if(state.promo){state.promo=null;updateCheckoutSummary();setPromoStatus("Промокод изменён. Примени его заново.");}});

  initialize();
})();