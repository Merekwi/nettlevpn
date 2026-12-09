(() => {
  "use strict";
  const API = "https://api.nettlegroup.space";
  const $ = id => document.getElementById(id);
  const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  let currentUser = null;
  let authBusy = false;

  function setStatus(message, type = "") {
    const el = $("loginStatus");
    if (!el) return;
    el.textContent = message || "";
    el.className = "login-status" + (type ? " is-" + type : "");
  }
  function toast(message) {
    const el = $("dashboardToast");
    if (el) el.textContent = message || "";
  }
  function setAppStatus(label, authenticated) {
    const el = $("appStatus");
    if (!el) return;
    el.textContent = label;
    el.classList.toggle("is-authenticated", !!authenticated);
  }
  async function api(path, options = {}) {
    const response = await fetch(API + path, {
      method: options.method || "GET",
      credentials: "include",
      cache: "no-store",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      body: options.body
    });
    let data = {};
    try { data = await response.json(); } catch (_) {}
    if (!response.ok) {
      const error = new Error(data.error || ("HTTP " + response.status));
      error.status = response.status;
      throw error;
    }
    return data;
  }
  function initials(name) {
    return String(name || "N").trim().split(/\s+/).slice(0, 2).map(x => x[0] || "").join("").toUpperCase() || "N";
  }
  function renderUser(user) {
    currentUser = user;
    $("loginView").classList.add("is-hidden");
    $("dashboard").classList.add("is-visible");
    const name = user.displayName || "Пользователь Nettle";
    $("userName").textContent = name;
    const identities = [user.email, user.telegramId ? "Telegram подключён" : null].filter(Boolean);
    $("userIdentity").textContent = identities.join(" · ") || "Аккаунт Nettle Verify";
    const avatar = $("userAvatar");
    avatar.replaceChildren();
    if (user.avatarUrl && /^https:\/\//i.test(user.avatarUrl)) {
      const image = document.createElement("img");
      image.src = user.avatarUrl;
      image.alt = "";
      image.referrerPolicy = "no-referrer";
      image.onerror = () => { avatar.textContent = initials(name); };
      avatar.appendChild(image);
    } else {
      avatar.textContent = initials(name);
    }
    setAppStatus("Аккаунт подключён", true);
    toast("Профиль Nettle Verify успешно подтверждён.");
    if (tg && tg.MainButton) {
      tg.MainButton.setText("Открыть NettleVPN");
      tg.MainButton.hide();
    }
  }
  function renderSignedOut() {
    currentUser = null;
    $("loginView").classList.remove("is-hidden");
    $("dashboard").classList.remove("is-visible");
    setAppStatus("Требуется вход", false);
  }
  async function refreshSession(showMessage = false) {
    try {
      const data = await api("/api/session");
      if (data.authenticated && data.user) {
        renderUser(data.user);
        if (showMessage) toast("Статус аккаунта обновлён.");
      } else {
        renderSignedOut();
        if (showMessage) setStatus("Активная сессия не найдена. Войди через Nettle Verify.", "");
      }
    } catch (error) {
      renderSignedOut();
      setStatus("Не удалось связаться с Nettle Verify: " + error.message, "error");
    }
  }
  function randomState() {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  }
  function googleLogin() {
    if (authBusy) return;
    authBusy = true;
    const state = randomState();
    try { sessionStorage.setItem("nettlevpn_oauth_state", state); } catch (_) {}
    setStatus("Переходим к защищённому входу Nettle Verify…");
    if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred("light");
    const url = new URL(API + "/api/auth/google/start");
    url.searchParams.set("app", "nettlevpn");
    url.searchParams.set("state", state);
    window.location.assign(url.toString());
  }
  async function telegramMiniAppLogin() {
    if (!tg || !tg.initData) return false;
    if (authBusy) return true;
    authBusy = true;
    setStatus("Проверяем подпись Telegram…");
    try {
      const data = await api("/api/auth/telegram-miniapp", {
        method: "POST",
        body: JSON.stringify({ initData: tg.initData })
      });
      if (!data.user) throw new Error("telegram_profile_missing");
      renderUser(data.user);
      setStatus("Вход через Telegram подтверждён.", "success");
      if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred("success");
      return true;
    } catch (error) {
      const message = error.message === "telegram_miniapp_signature_invalid_or_expired"
        ? "Telegram не подтвердил данные входа. Закрой мини-приложение и открой его заново."
        : error.message === "origin_check_failed"
          ? "Домен мини-приложения пока не добавлен в список разрешённых Verify."
          : "Не удалось выполнить вход через Telegram: " + error.message;
      setStatus(message, "error");
      if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred("error");
      return false;
    } finally {
      authBusy = false;
    }
  }
  function handleOAuthReturn() {
    const query = new URLSearchParams(location.search);
    const success = query.get("google");
    const error = query.get("google_error");
    if (success || error) {
      let expected = "";
      try { expected = sessionStorage.getItem("nettlevpn_oauth_state") || ""; } catch (_) {}
      const returned = query.get("state") || "";
      if (expected && returned && expected !== returned) {
        setStatus("Не удалось подтвердить возврат после авторизации. Начни вход ещё раз.", "error");
      } else if (success === "success") {
        setStatus("Google подтвердил аккаунт. Загружаем профиль…", "success");
      } else if (error) {
        const messages = {
          google_not_configured: "Вход через Google пока не настроен в Nettle Verify.",
          google_cancelled: "Вход через Google отменён.",
          google_state_invalid: "Сеанс входа устарел. Попробуй ещё раз.",
          google_code_missing: "Google не вернул код авторизации.",
          google_exchange_failed: "Не удалось завершить обмен кода авторизации.",
          google_token_missing: "Google не вернул токен подтверждения.",
          google_token_invalid: "Не удалось проверить ответ Google.",
          google_profile_invalid: "Google не подтвердил профиль.",
          google_already_linked: "Этот Google-аккаунт уже привязан к другому профилю.",
          google_login_failed: "Не удалось выполнить вход через Google."
        };
        setStatus(messages[error] || "Ошибка входа: " + error, "error");
      }
      try { sessionStorage.removeItem("nettlevpn_oauth_state"); } catch (_) {}
      history.replaceState({}, "", location.pathname);
    }
  }
  async function logout() {
    const button = $("logout");
    button.disabled = true;
    try {
      await api("/api/auth/logout", { method: "POST", body: "{}" });
      renderSignedOut();
      setStatus("Ты вышел из аккаунта.", "success");
      if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred("light");
    } catch (error) {
      toast("Не удалось завершить сеанс: " + error.message);
    } finally {
      button.disabled = false;
    }
  }

  $("googleLogin").addEventListener("click", googleLogin);
  $("verifyTelegram").addEventListener("click", () => {
    const url = "https://www.nettlegroup.space/account.html";
    if (tg && tg.openLink) tg.openLink(url); else window.open(url, "_blank", "noopener");
  });
  $("refreshSession").addEventListener("click", () => refreshSession(true));
  $("logout").addEventListener("click", logout);
  $("manageVerify").addEventListener("click", () => {
    const url = "https://www.nettlegroup.space/account.html";
    if (tg && tg.openLink) tg.openLink(url); else window.open(url, "_blank", "noopener");
  });

  if (tg) {
    tg.ready();
    tg.expand();
    if (tg.setHeaderColor) tg.setHeaderColor("#07110f");
    if (tg.setBackgroundColor) tg.setBackgroundColor("#07110f");
    if (tg.enableClosingConfirmation) tg.enableClosingConfirmation();
    if (tg.BackButton) {
      tg.BackButton.show();
      tg.BackButton.onClick(() => { if (tg.close) tg.close(); else history.back(); });
    }
  }

  handleOAuthReturn();
  refreshSession().then(async () => {
    if (!currentUser && tg && tg.initData) await telegramMiniAppLogin();
  });
})();