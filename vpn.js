(() => {
  "use strict";
  const API = "https://api.nettlegroup.space";
  const $ = id => document.getElementById(id);
  const number = value => new Intl.NumberFormat("ru-RU").format(Number(value || 0));
  let loading = false;
  let initialized = false;
  let services = [];
  let paymentMethods = [];

  async function api(path, options = {}) {
    const headers = { Accept: "application/json", ...(options.headers || {}) };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    let response;
    try {
      response = await fetch(API + path, {
        method: options.method || "GET",
        credentials: "include",
        mode: "cors",
        cache: "no-store",
        headers,
        body: options.body,
        signal: controller.signal
      });
    } catch (error) {
      if (error.name === "AbortError") throw new Error("Сервер не ответил за 9 секунд.");
      throw new Error("Не удалось соединиться с Nettle API.");
    } finally { clearTimeout(timer); }
    let data = {};
    try { data = await response.json(); } catch (_) {}
    if (!response.ok) {
      const error = new Error(data.error || ("HTTP " + response.status));
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function feedback(message, error = false) {
    const node = $("vpnFeedback");
    if (!node) return;
    node.textContent = message || "";
    node.classList.toggle("error", !!error);
  }

  function date(value) {
    if (!value) return "без срока";
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
  }

  function statusLabel(status) {
    return ({
      awaiting_payment: "Ожидает действия",
      paid_submitted: "Ожидает подтверждения",
      approved: "Подтверждён",
      rejected: "Отклонён",
      cancelled: "Отменён"
    })[status] || status || "Неизвестно";
  }

  function create(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function renderSubscription(data) {
    const box = $("vpnSubscriptionState");
    const sub = data.subscription;
    box.replaceChildren();
    if (!sub) {
      box.append(create("strong", "", "Активной подписки пока нет"));
      box.append(create("p", "", "Создай демо-заявку. После подтверждения администратором откроется управление тестовыми устройствами."));
      $("vpnDevicesPanel").hidden = true;
      return;
    }
    box.append(create("strong", "", sub.service_title || "Personal · активна"));
    box.append(create("p", "", "Действует до " + date(sub.expires_at) + ". Лимит: " + data.deviceLimit + " устройства."));
    $("vpnDevicesPanel").hidden = false;
  }

  function renderOrders(tickets) {
    const root = $("vpnOrders");
    root.replaceChildren();
    $("vpnOrderCount").textContent = tickets.length + " шт.";
    if (!tickets.length) {
      root.append(create("p", "vpn-muted", "Заказов пока нет."));
      return;
    }
    tickets.slice(0, 5).forEach(ticket => {
      const item = create("article", "vpn-item");
      const main = create("div", "vpn-item-main");
      main.append(create("strong", "", "Заказ " + ticket.order_code));
      main.append(create("small", "", (ticket.service_title || "Personal") + " · " + (ticket.amount_label || "149 ₽") + " · " + statusLabel(ticket.status)));
      main.append(create("small", "", date(ticket.created_at)));
      item.append(main);
      root.append(item);
    });
  }

  function renderDevices(devices, limit) {
    const root = $("vpnDevices");
    root.replaceChildren();
    const activeCount = devices.filter(device => device.access_status === "active" || device.status === "active").length;
    $("vpnDeviceCount").textContent = activeCount + " / " + limit;
    if (!devices.length) {
      root.append(create("p", "vpn-muted", "Устройств пока нет. Добавь первое после активации подписки."));
      return;
    }
    devices.forEach(device => {
      const item = create("article", "vpn-item");
      const main = create("div", "vpn-item-main");
      main.append(create("strong", "", device.device_name));
      const accessStatus = device.access_status || device.status;
      main.append(create("small", "", (device.country_name || "Нидерланды") + " · " + (device.city || "Амстердам") + " · " + ({
        active: "Демо-ключ активен",
        revoked: "Отключено",
        subscription_expired: "Подписка закончилась"
      })[accessStatus] || "Статус неизвестен"));
      if (device.device_key && accessStatus === "active") {
        main.append(create("small", "", "Демо-ключ, не подключается:"));
        main.append(create("code", "vpn-item-key", device.device_key));
      }
      item.append(main);
      const actions = create("div", "vpn-item-actions");
      if (device.device_key && accessStatus === "active") {
        const copy = create("button", "vpn-mini-button", "Копировать ключ");
        copy.type = "button";
        copy.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(device.device_key);
            feedback("Демо-ключ скопирован. Он не подключается к VPN.");
          } catch (_) { feedback("Браузер не разрешил копирование ключа.", true); }
        });
        actions.append(copy);
      }
      if (accessStatus === "active") {
        const revoke = create("button", "vpn-mini-button danger", "Отключить");
        revoke.type = "button";
        revoke.addEventListener("click", () => revokeDevice(device.id));
        actions.append(revoke);
      }
      if (actions.childNodes.length) item.append(actions);
      root.append(item);
    });
  }

  async function loadAll() {
    if (loading) return;
    loading = true;
    try {
      const [dashboard, ticketData, serviceData, methodData] = await Promise.all([
        api("/api/vpn/dashboard"),
        api("/api/tickets"),
        services.length ? Promise.resolve({ services }) : api("/api/services"),
        paymentMethods.length ? Promise.resolve({ paymentMethods }) : api("/api/payment-methods")
      ]);
      services = serviceData.services || [];
      paymentMethods = methodData.paymentMethods || [];
      renderSubscription(dashboard);
      renderOrders(ticketData.tickets || []);
      if (dashboard.subscription) renderDevices(dashboard.devices || [], dashboard.deviceLimit || 4);
      const location = (dashboard.locations || []).find(item => item.slug === "nl-amsterdam");
      if (!location || location.is_connectable !== false || dashboard.connectable !== false) {
        feedback("Состояние демо-локации не прошло проверку. Подключение заблокировано.", true);
      }
      $("buyDemoSubscription").disabled = !services.length || !paymentMethods.some(item => item.title.includes("Демо-оплата"));
      if (!services.length || !paymentMethods.some(item => item.title.includes("Демо-оплата"))) {
        $("vpnPurchaseNotice").textContent = "Демо-покупка пока не настроена. Обратись к администратору.";
      }
    } catch (error) {
      feedback(error.message || "Не удалось загрузить данные VPN.", true);
    } finally { loading = false; }
  }

  async function buyDemoSubscription() {
    const button = $("buyDemoSubscription");
    if (button.disabled) return;
    button.disabled = true;
    feedback("Создаём тестовую заявку…");
    try {
      if (!services.length) {
        const data = await api("/api/services");
        services = data.services || [];
      }
      if (!paymentMethods.length) {
        const data = await api("/api/payment-methods");
        paymentMethods = data.paymentMethods || [];
      }
      const service = services[0];
      const method = paymentMethods.find(item => item.title.includes("Демо-оплата"));
      if (!service || !method) throw new Error("Демо-тариф или тестовый способ оплаты не найден.");
      const created = await api("/api/tickets", {
        method: "POST",
        body: JSON.stringify({ serviceId: Number(service.id), paymentMethodId: Number(method.id), comment: "Демонстрационная покупка. Реальная оплата не производилась." })
      });
      const ticket = created.ticket;
      await api("/api/ticket-paid", {
        method: "POST",
        body: JSON.stringify({ ticketId: Number(ticket.id), paymentReference: "DEMO-" + ticket.order_code })
      });
      feedback("Демо-заявка " + ticket.order_code + " отправлена. Денежные средства не списывались. После подтверждения администратором появится возможность создать тестовые ключи.");
      await loadAll();
    } catch (error) {
      feedback(error.message || "Не удалось создать демо-заявку.", true);
    } finally {
      button.disabled = false;
    }
  }

  async function addDevice() {
    const button = $("addVpnDevice");
    const nameInput = $("vpnDeviceName");
    const deviceName = (nameInput.value || "").trim() || "Моё устройство";
    button.disabled = true;
    feedback("Создаём демонстрационный ключ…");
    try {
      const data = await api("/api/vpn/devices", {
        method: "POST",
        body: JSON.stringify({ deviceName, locationSlug: "nl-amsterdam" })
      });
      feedback(data.notice || "Демо-ключ создан. Подключение недоступно.");
      nameInput.value = "";
      await loadAll();
    } catch (error) {
      const messages = {
        active_subscription_required: "Для создания ключа сначала нужна активная подписка.",
        device_limit_reached: "Достигнут лимит в 4 устройства. Отключи одно из существующих.",
        location_not_found: "Локация больше недоступна."
      };
      feedback(messages[error.message] || error.message, true);
    } finally { button.disabled = false; }
  }

  async function revokeDevice(deviceId) {
    try {
      await api("/api/vpn/devices/revoke", {
        method: "POST",
        body: JSON.stringify({ deviceId: Number(deviceId) })
      });
      feedback("Демо-ключ отключён.");
      await loadAll();
    } catch (error) { feedback(error.message || "Не удалось отключить устройство.", true); }
  }

  async function initialize() {
    if (initialized) return;
    initialized = true;
    $("buyDemoSubscription").addEventListener("click", buyDemoSubscription);
    $("addVpnDevice").addEventListener("click", addDevice);
    await loadAll();
  }

  const dashboard = $("dashboard");
  if (dashboard && !dashboard.hidden) initialize();
  if (dashboard && "MutationObserver" in window) {
    new MutationObserver(() => {
      if (!dashboard.hidden) initialize();
    }).observe(dashboard, { attributes: true, attributeFilter: ["hidden"] });
  }
  window.addEventListener("focus", () => {
    if (dashboard && !dashboard.hidden) loadAll();
  });
})();
