(() => {
  "use strict";
  const isGithubPagesProject = location.hostname === "merekwi.github.io" && location.pathname.startsWith("/nettlevpn");
  if (isGithubPagesProject) {
    location.replace("https://vpn.nettlegroup.space/admin.html" + location.search + location.hash);
    return;
  }
  const API = "https://api.nettlegroup.space";
  const $ = id => document.getElementById(id);
  const number = value => new Intl.NumberFormat("ru-RU").format(Number(value || 0));

  async function api(path) {
    const response = await fetch(API + path, {
      method: "GET", credentials: "include", cache: "no-store",
      headers: { "Accept": "application/json" }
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
  function showGuard(title, message, actionText = "Перейти в кабинет", actionHref = "./app.html") {
    $("adminGuard").hidden = false;
    $("adminWorkspace").hidden = true;
    $("guardTitle").textContent = title;
    $("guardText").textContent = message;
    $("guardAction").textContent = actionText;
    $("guardAction").href = actionHref;
  }
  function setMessage(id, message, error = false) {
    const node = $(id);
    node.textContent = message || "";
    node.classList.toggle("error", !!error);
  }
  function addCell(row, content, className) {
    const cell = document.createElement("td");
    if (className) cell.className = className;
    if (content instanceof Node) cell.appendChild(content);
    else cell.textContent = content == null ? "—" : String(content);
    row.appendChild(cell);
    return cell;
  }
  function providerBadge(label, active) {
    const badge = document.createElement("span");
    badge.className = "admin-provider" + (active ? " active" : "");
    badge.textContent = label;
    return badge;
  }
  function renderUsers(users) {
    const body = $("usersTable");
    body.replaceChildren();
    $("userCount").textContent = number(users.length) + " записей";
    if (!users.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 5;
      cell.className = "admin-empty";
      cell.textContent = "Ничего не найдено.";
      row.appendChild(cell);
      body.appendChild(row);
      return;
    }
    users.forEach(user => {
      const row = document.createElement("tr");
      const name = document.createElement("div");
      name.className = "admin-account-name";
      name.textContent = user.display_name || "Без имени";
      const secondary = document.createElement("small");
      secondary.className = "admin-account-sub";
      secondary.textContent = user.email || ("Профиль #" + user.id);
      name.appendChild(secondary);
      addCell(row, name);
      const ids = document.createElement("div");
      const telegram = user.telegram_username ? "@" + user.telegram_username : user.telegram_id ? "ID " + user.telegram_id : "Telegram не привязан";
      ids.textContent = telegram;
      const profileId = document.createElement("small");
      profileId.className = "admin-account-sub";
      profileId.textContent = "Nettle ID " + user.id;
      ids.appendChild(profileId);
      addCell(row, ids);
      const providers = document.createElement("div");
      providers.className = "admin-provider-set";
      providers.appendChild(providerBadge("Google", !!user.google_linked));
      providers.appendChild(providerBadge("Telegram", !!user.telegram_linked));
      addCell(row, providers);
      const role = document.createElement("span");
      role.className = "admin-role" + (user.is_admin ? " admin" : "");
      role.textContent = user.is_admin ? "Администратор" : "Пользователь";
      addCell(row, role);
      const updated = user.updated_at ? new Date(user.updated_at) : null;
      addCell(row, updated && !Number.isNaN(updated.getTime()) ? updated.toLocaleString("ru-RU", { dateStyle: "medium", timeStyle: "short" }) : "—");
      body.appendChild(row);
    });
  }
  async function loadUsers(query = "") {
    $("searchUsers").disabled = true;
    setMessage("usersMessage", query ? "Ищем аккаунты…" : "Обновляем список…");
    try {
      const suffix = query ? "?q=" + encodeURIComponent(query) : "";
      const data = await api("/api/admin/nettlevpn/users" + suffix);
      renderUsers(Array.isArray(data.users) ? data.users : []);
      setMessage("usersMessage", "Список обновлён.");
    } catch (error) {
      setMessage("usersMessage", "Не удалось загрузить пользователей: " + error.message, true);
    } finally {
      $("searchUsers").disabled = false;
    }
  }
  async function loadOverview() {
    $("refreshAdmin").disabled = true;
    $("adminConnection").textContent = "Обновляем данные…";
    setMessage("overviewMessage", "");
    try {
      const data = await api("/api/admin/nettlevpn/overview");
      const overview = data.overview || {};
      $("statAccounts").textContent = number(overview.accounts);
      $("statTelegram").textContent = number(overview.telegram_accounts);
      $("statGoogle").textContent = number(overview.google_accounts);
      $("statLinked").textContent = number(overview.linked_accounts);
      $("statAdmins").textContent = number(overview.administrators);
      $("infraTitle").textContent = "Инфраструктура ещё не подключена";
      $("infraMessage").textContent = data.infrastructure?.message || "Серверные узлы и выдача подключений ещё не настроены.";
      $("adminConnection").textContent = "API отвечает";
      setMessage("overviewMessage", "Данные Nettle Verify получены.");
      renderUsers(Array.isArray(data.users) ? data.users : []);
    } catch (error) {
      $("adminConnection").textContent = "Ошибка API";
      if (error.status === 401) {
        showGuard("Нужен вход", "Сначала войди в NettleVPN через свой аккаунт Nettle Verify.", "Войти", "./app.html");
      } else if (error.status === 403) {
        showGuard("Нет доступа", "Этот аккаунт не имеет прав администратора. Доступ определяется сервером Nettle Verify.", "Вернуться в кабинет", "./app.html");
      } else {
        setMessage("overviewMessage", "Не удалось загрузить сводку: " + error.message, true);
      }
    } finally {
      $("refreshAdmin").disabled = false;
    }
  }
  async function boot() {
    try {
      const data = await api("/api/session");
      if (!data.authenticated || !data.user) {
        showGuard("Сначала войди", "Для продолжения необходима активная сессия Nettle Verify.", "Открыть вход", "./app.html");
        return;
      }
      if (!data.user.isAdmin) {
        showGuard("Доступ закрыт", "У этого профиля нет административных прав. Проверка выполняется сервером, поэтому прямое открытие адреса не даст доступ к данным.", "В личный кабинет", "./app.html");
        return;
      }
      $("adminGuard").hidden = true;
      $("adminWorkspace").hidden = false;
      $("adminName").textContent = data.user.displayName || "Администратор";
      $("adminIdentity").textContent = [
        data.user.email || null,
        data.user.telegramId ? "Telegram ID " + data.user.telegramId : null
      ].filter(Boolean).join(" · ") || "Nettle Verify";
      await loadOverview();
    } catch (error) {
      showGuard("Не удалось проверить доступ", "API Nettle Verify временно недоступен. Попробуй обновить страницу позже.", "Перейти в кабинет", "./app.html");
      $("adminConnection").textContent = "Нет соединения";
    }
  }

  $("refreshAdmin").addEventListener("click", async () => {
    await loadOverview();
    const q = $("userSearch").value.trim();
    if (q) await loadUsers(q);
  });
  $("searchUsers").addEventListener("click", () => loadUsers($("userSearch").value.trim()));
  $("clearSearch").addEventListener("click", () => {
    $("userSearch").value = "";
    loadUsers("");
  });
  $("userSearch").addEventListener("keydown", event => {
    if (event.key === "Enter") loadUsers($("userSearch").value.trim());
  });

  boot();
})();
