(() => {
  "use strict";
  const API = "https://api.nettlegroup.space";
  const $ = id => document.getElementById(id);
  let authenticated = false;
  let products = [];

  async function api(path, options = {}) {
    const headers = { Accept: "application/json", ...(options.headers || {}) };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(API + path, {
      method: options.method || "GET", credentials: "include", mode: "cors", cache: "no-store",
      headers, body: options.body
    });
    let data = {};
    try { data = await response.json(); } catch (_) {}
    if (!response.ok) {
      const error = new Error(data.error || ("HTTP " + response.status));
      error.data = data;
      throw error;
    }
    return data;
  }
  function rubles(kopecks) {
    return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(Number(kopecks || 0) / 100);
  }
  function message(text, error = false) {
    const node = $("storeMessage");
    node.textContent = text || "";
    node.classList.toggle("error", !!error);
  }
  function render(productsData) {
    const root = $("storeProducts");
    root.replaceChildren();
    if (!products.length) {
      const empty = document.createElement("p");
      empty.className = "section-copy";
      empty.textContent = "Сейчас нет доступных товаров.";
      root.append(empty);
      return;
    }
    const locationInfo = (productsData.locations || []).find(item => item.slug === "nl-amsterdam");
    products.forEach(product => {
      const card = document.createElement("article");
      card.className = "store-product";
      const info = document.createElement("div");
      const eyebrow = document.createElement("div");
      eyebrow.className = "eyebrow";
      eyebrow.textContent = "ПОДПИСКА";
      const title = document.createElement("h2");
      title.textContent = product.title;
      const description = document.createElement("p");
      description.textContent = product.description || "Подписка NettleVPN.";
      const featureList = document.createElement("div");
      featureList.className = "store-product-features";
      [
        (Number(product.duration_days) || 30) + " дней",
        "до 4 устройств",
        locationInfo ? locationInfo.country_name + " · " + locationInfo.city : "Нидерланды · Амстердам",
        "VLESS для Happ"
      ].forEach(value => {
        const feature = document.createElement("span");
        feature.className = "store-feature";
        feature.textContent = value;
        featureList.append(feature);
      });
      info.append(eyebrow, title, description, featureList);

      const buy = document.createElement("div");
      buy.className = "store-buy";
      const price = document.createElement("div");
      price.className = "store-price";
      price.textContent = rubles(product.price_kopecks) + " ₽";
      const per = document.createElement("small");
      per.textContent = " / " + (Number(product.duration_days) || 30) + " дней";
      price.append(per);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button button-primary";
      const available = !!productsData.purchaseEnabled;
      button.disabled = authenticated && !available;
      button.textContent = !authenticated ? "Войти для покупки" : available ? "Купить за баланс" : "Сервер не подключён";
      button.addEventListener("click", () => authenticated ? purchase(product, button) : window.location.assign("./app.html"));
      buy.append(price, button);
      card.append(info, buy);
      root.append(card);
    });
  }
  async function loadBalance() {
    try {
      const data = await api("/api/wallet");
      $("storeBalance").textContent = "Баланс: " + rubles(data.balanceKopecks) + " ₽";
    } catch (error) {
      if (error.message !== "authentication_required") message("Не удалось загрузить баланс: " + error.message, true);
    }
  }
  async function purchase(product, button) {
    button.disabled = true;
    message("Проводим покупку…");
    try {
      const result = await api("/api/store/purchase", {
        method: "POST",
        body: JSON.stringify({ serviceId: Number(product.id) })
      });
      $("storeBalance").textContent = "Баланс: " + rubles(result.balanceKopecks) + " ₽";
      message("Подписка " + product.title + " активна до " + new Date(result.purchase.grant.expires_at).toLocaleDateString("ru-RU") + ". VLESS-ключ уже доступен в личном кабинете для импорта в Happ.");
      const link = document.createElement("a");
      link.href = "./app.html#vpnConfigPanel";
      link.textContent = "Открыть ключ в кабинете";
      const wrapper = $("storeMessage");
      wrapper.append(document.createTextNode(" "), link);
    } catch (error) {
      const errors = {
        insufficient_balance: "Недостаточно средств на балансе. Пополни его в личном кабинете.",
        permanent_subscription_already_active: "У тебя уже есть бессрочная активная подписка.",
        product_not_found: "Товар больше недоступен.",
        vpn_provider_not_configured: "VPN-сервер ещё не подключён. Покупка временно недоступна.",
        vpn_location_not_ready: "Локация пока не готова к подключениям."
      };
      message(errors[error.message] || error.message, true);
      if (error.message === "insufficient_balance") {
        const link = document.createElement("a");
        link.href = "./app.html#walletPanel";
        link.textContent = "Пополнить баланс";
        $("storeMessage").append(document.createTextNode(" "), link);
      }
    } finally { button.disabled = false; }
  }

  async function initialize() {
    try {
      const [session, catalog] = await Promise.all([
        api("/api/session"),
        api("/api/store/products")
      ]);
      authenticated = !!(session.authenticated && session.user);
      products = catalog.products || [];
      $("storeLogin").hidden = authenticated;
      if (authenticated) await loadBalance();
      else $("storeBalance").textContent = "Войди для просмотра баланса";
      render(catalog);
      if (!catalog.purchaseEnabled) {
        message("Сервер Marzban ещё не подключён администратором. Покупка станет доступна после проверки VPN-сервера.", true);
      }
    } catch (error) {
      message("Не удалось загрузить магазин: " + error.message, true);
    }
  }
  initialize();
})();
