(() => {
  "use strict";

  const API = "https://api.nettlegroup.space";
  const $ = id => document.getElementById(id);
  let tg = window.Telegram?.WebApp || null;
  const isGithubPagesProject = location.hostname === "merekwi.github.io" && location.pathname.startsWith("/nettlevpn");
  if (isGithubPagesProject) {
    const target = new URL("/app.html", "https://vpn.nettlegroup.space");
    target.search = location.search;
    target.hash = location.hash;
    location.replace(target.toString());
    return;
  }
  const requestedNext = new URLSearchParams(location.search).get("next");
  if (requestedNext === "connections.html") {
    try { sessionStorage.setItem("nettlevpn_login_return_to", requestedNext); } catch (_) {}
  }
  let currentUser = null;
  let sessionCheckFinished = false;
  let sessionPromise = null;
  let authBusy = false;
  let oauthReturned = false;

  function setStatus(message, type = "") {
    const node = $("loginStatus");
    if (!node) return;
    node.textContent = message || "";
    node.className = "login-status" + (type ? " is-" + type : "");
  }

  function toast(message) {
    const node = $("dashboardToast");
    if (node) node.textContent = message || "";
  }

  function setAppStatus(message, authenticated = false) {
    const node = $("appStatus");
    if (!node) return;
    node.textContent = message;
    node.classList.toggle("is-authenticated", authenticated);
  }

  async function api(path, options = {}) {
    const headers = { Accept: "application/json", ...(options.headers || {}) };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";

    let response;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 7000);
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
      if (error && error.name === "AbortError") {
        throw new Error("Nettle Verify не ответил за 7 секунд. Проверь соединение и нажми «Проверить ещё раз».");
      }
      const networkError = new Error("Не удалось соединиться с Nettle Verify. Проверь интернет и попробуй ещё раз.");
      networkError.cause = error;
      throw networkError;
    } finally {
      window.clearTimeout(timeoutId);
    }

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
    return String(name || "N").trim().split(/\s+/).slice(0, 2)
      .map(part => part[0] || "").join("").toUpperCase() || "N";
  }

  function setProviderState(provider, linked, detail) {
    const isGoogle = provider === "google";
    const badge = $(provider + "ProviderBadge");
    const meta = $(provider + "IdentityMeta");
    const button = $("link" + (isGoogle ? "Google" : "Telegram"));

    if (badge) {
      badge.textContent = linked ? "Подключён" : "Не подключён";
      badge.classList.toggle("is-linked", !!linked);
    }
    if (meta) meta.textContent = detail || (linked ? "Способ входа привязан" : "Можно добавить к профилю");
    if (button) {
      button.disabled = !!linked;
      button.textContent = linked ? "Подключён" : "Привязать";
    }
  }

  function renderUser(user) {
    currentUser = user;
    $("loginView").hidden = true;
    $("dashboard").hidden = false;

    const name = user.displayName || "Пользователь Nettle";
    $("userName").textContent = name;

    const identity = [
      user.email || null,
      user.telegramId ? (user.username ? "@" + user.username : "Telegram подключён") : null
    ].filter(Boolean);
    $("userIdentity").textContent = identity.join(" · ") || "Аккаунт Nettle Verify";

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

    setProviderState("google", !!user.googleLinked, user.email || (user.googleLinked ? "Google привязан" : "Аккаунт Google не привязан"));
    setProviderState("telegram", !!user.telegramLinked, user.telegramId ? (user.username ? "@" + user.username : "Telegram привязан") : "Аккаунт Telegram не привязан");

    const notice = $("identityNotice");
    if (notice) {
      notice.textContent = user.googleLinked && user.telegramLinked
        ? "Google и Telegram связаны с одним аккаунтом. Для входа можно использовать любой способ."
        : "Второй способ входа можно добавить в любое время. Привязка проверяется на сервере.";
    }

    const adminLink = $("adminAccess");
    if (adminLink) adminLink.hidden = !user.isAdmin;

    setAppStatus("Вы вошли", true);
    toast("Аккаунт Nettle Verify подключён.");
    if (tg?.MainButton) tg.MainButton.hide();
    let returnTo = "";
    try {
      returnTo = sessionStorage.getItem("nettlevpn_login_return_to") || "";
      if (returnTo === "connections.html") sessionStorage.removeItem("nettlevpn_login_return_to");
    } catch (_) {}
    if (returnTo === "connections.html") {
      window.location.replace("./connections.html");
      return;
    }
  }

  function renderSignedOut() {
    currentUser = null;
    $("loginView").hidden = false;
    $("dashboard").hidden = true;
    if ($("adminAccess")) $("adminAccess").hidden = true;
    setAppStatus("Не выполнен вход", false);
  }

  async function refreshSession(showMessage = false) {
    if (sessionPromise) {
      const result = await sessionPromise;
      if (showMessage && result) toast("Данные аккаунта обновлены.");
      return result;
    }

    sessionPromise = (async () => {
      try {
        const data = await api("/api/session");
        if (data.authenticated && data.user) {
          renderUser(data.user);
          if (showMessage) toast("Данные аккаунта обновлены.");
          return true;
        }

        renderSignedOut();
        if (oauthReturned) {
          setStatus("Авторизация завершилась, но сессия не найдена. Повтори вход.", "error");
        } else if (showMessage) {
          setStatus("Активная сессия не найдена. Войди через Google или Telegram.");
        } else {
          setStatus("Войди через Google или Telegram, чтобы открыть личный кабинет.");
        }
        return false;
      } catch (error) {
        renderSignedOut();
        setAppStatus("Сервис временно недоступен", false);
        setStatus(error.message || "Не удалось проверить сессию. Нажми «Проверить ещё раз».", "error");
        return false;
      }
    })();

    try {
      return await sessionPromise;
    } finally {
      sessionPromise = null;
    }
  }

  function randomState() {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  }

  function startGoogleAuth() {
    if (authBusy) return;
    authBusy = true;

    const state = randomState();
    try { sessionStorage.setItem("nettlevpn_oauth_state", state); } catch (_) {}

    setStatus(currentUser ? "Переходим к привязке Google…" : "Открываем безопасный вход Google…");
    const url = new URL(API + "/api/auth/google/start");
    url.searchParams.set("app", "nettlevpn");
    url.searchParams.set("state", state);

    if (tg?.HapticFeedback) tg.HapticFeedback.impactOccurred("light");
    window.location.assign(url.toString());
  }

  async function telegramMiniAppLogin() {
    if (!tg?.initData || authBusy) return false;
    authBusy = true;
    setStatus("Подтверждаем аккаунт Telegram…");

    try {
      const result = await api("/api/auth/telegram-miniapp", {
        method: "POST",
        body: JSON.stringify({ initData: tg.initData })
      });
      if (!result.user) throw new Error("Сервер не вернул профиль Telegram.");
      renderUser(result.user);
      setStatus("Вход через Telegram выполнен.", "success");
      if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred("success");
      return true;
    } catch (error) {
      const messages = {
        telegram_miniapp_signature_invalid_or_expired: "Подпись Telegram устарела. Закрой и заново открой мини-приложение.",
        origin_check_failed: "Домен мини-приложения не разрешён в Nettle Verify.",
        admin_identity_link_requires_admin_session: "Для этого Telegram сначала войди в администраторский аккаунт."
      };
      setStatus(messages[error.message] || error.message, "error");
      if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred("error");
      return false;
    } finally {
      authBusy = false;
    }
  }

  function openVerify() {
    const url = "https://www.nettlegroup.space/account.html";
    setStatus("Открой Nettle Verify и войди через Telegram. После возвращения кабинет обновится автоматически.");
    if (tg?.openLink) {
      tg.openLink(url);
      return;
    }
    const tab = window.open(url, "_blank");
    if (!tab) window.location.assign(url);
  }

  async function linkTelegram() {
    if (!currentUser || currentUser.telegramLinked) return;
    if (tg?.initData) {
      const button = $("linkTelegram");
      button.disabled = true;
      toast("Подтверждаем Telegram…");
      try {
        const result = await api("/api/auth/telegram-miniapp", {
          method: "POST",
          body: JSON.stringify({ initData: tg.initData })
        });
        if (!result.user) throw new Error("Сервер не вернул профиль Telegram.");
        renderUser(result.user);
        toast("Telegram привязан к текущему аккаунту.");
        if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred("success");
      } catch (error) {
        const messages = {
          telegram_already_linked: "Этот Telegram уже привязан к другому аккаунту.",
          admin_identity_link_requires_admin_session: "Сначала войди через администраторский Telegram.",
          telegram_miniapp_signature_invalid_or_expired: "Подпись Telegram устарела. Открой мини-приложение заново."
        };
        toast(messages[error.message] || error.message);
      } finally {
        if (button) button.disabled = !!currentUser?.telegramLinked;
      }
      return;
    }
    openVerify();
  }

  function handleOAuthReturn() {
    const query = new URLSearchParams(location.search);
    const success = query.get("google");
    const error = query.get("google_error");
    oauthReturned = !!(success || error);

    if (oauthReturned) {
      let expected = "";
      try { expected = sessionStorage.getItem("nettlevpn_oauth_state") || ""; } catch (_) {}
      const returned = query.get("state") || "";

      if (expected && returned !== expected) {
        setStatus("Не удалось проверить возврат после Google. Начни вход ещё раз.", "error");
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
          google_token_invalid: "Google не подтвердил токен.",
          google_profile_invalid: "Google не подтвердил профиль.",
          google_already_linked: "Этот Google-аккаунт уже привязан к другому профилю.",
          google_login_failed: "Не удалось выполнить вход через Google."
        };
        setStatus(messages[error] || "Ошибка входа Google: " + error, "error");
      }
      try { sessionStorage.removeItem("nettlevpn_oauth_state"); } catch (_) {}
      history.replaceState({}, "", location.pathname + location.hash);
    }
  }

  async function logout() {
    const button = $("logout");
    button.disabled = true;
    try {
      await api("/api/auth/logout", { method: "POST", body: "{}" });
      renderSignedOut();
      setStatus("Ты вышел из аккаунта.");
    } catch (error) {
      toast("Не удалось завершить сеанс: " + error.message);
    } finally {
      button.disabled = false;
    }
  }

  $("googleLogin").addEventListener("click", startGoogleAuth);
  $("linkGoogle").addEventListener("click", startGoogleAuth);
  $("verifyTelegram").addEventListener("click", openVerify);
  $("linkTelegram").addEventListener("click", linkTelegram);
  $("retrySession").addEventListener("click", () => refreshSession(true));
  $("refreshSession").addEventListener("click", () => refreshSession(true));
  $("logout").addEventListener("click", logout);
  $("manageVerify").addEventListener("click", openVerify);

  function initializeTelegram() {
    tg = window.Telegram?.WebApp || null;
    if (!tg) return;
    try {
      tg.ready();
      tg.expand();
      if (tg.setHeaderColor) tg.setHeaderColor("#f6f8f6");
      if (tg.setBackgroundColor) tg.setBackgroundColor("#f6f8f6");
      if (tg.BackButton) {
        tg.BackButton.show();
        tg.BackButton.onClick(() => {
          if (tg.close) tg.close();
          else history.back();
        });
      }
    } catch (error) {
      console.warn("Telegram Mini App initialization failed:", error);
    }
    if (sessionCheckFinished && !currentUser && tg.initData) telegramMiniAppLogin();
  }

  function loadTelegramSDK() {
    if (window.Telegram?.WebApp) {
      initializeTelegram();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-web-app.js";
    script.async = true;
    script.onload = initializeTelegram;
    script.onerror = () => {
      // The ordinary web cabinet remains usable without the Telegram SDK.
    };
    document.head.appendChild(script);
  }

  let tabWasHidden = false;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      tabWasHidden = true;
      return;
    }
    if (tabWasHidden && !currentUser) {
      tabWasHidden = false;
      refreshSession();
    }
  });
  window.addEventListener("focus", () => {
    if (!currentUser && !sessionPromise && document.visibilityState === "visible") refreshSession();
  });

  // Remove a stale NettleVPN offline worker so it cannot keep serving an old cabinet bundle.
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistrations().then(registrations => {
      const base = new URL("./", location.href).href;
      return Promise.all(registrations.filter(registration => registration.scope.startsWith(base)).map(registration => registration.unregister()));
    }).catch(() => {});
    if ("caches" in window) {
      caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("nettlevpn-shell-")).map(key => caches.delete(key)))).catch(() => {});
    }
  }

  handleOAuthReturn();
  refreshSession().then(authenticated => {
    sessionCheckFinished = true;
    if (!authenticated && tg?.initData) telegramMiniAppLogin();
  });
  loadTelegramSDK();
})();
