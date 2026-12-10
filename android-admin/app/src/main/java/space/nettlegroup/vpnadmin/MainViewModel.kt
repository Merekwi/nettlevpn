package space.nettlegroup.vpnadmin

import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import org.json.JSONObject

data class AdminUiState(
    val authenticated: Boolean = false,
    val busy: Boolean = false,
    val refreshing: Boolean = false,
    val tickets: List<SupportTicket> = emptyList(),
    val selectedTicketId: Long? = null,
    val messages: List<SupportMessage> = emptyList(),
    val loadingMessages: Boolean = false,
    val sendingReply: Boolean = false,
    val error: String? = null,
    val notice: String? = null,
    val pushStatus: String = ""
)

class MainViewModel(application: android.app.Application) : AndroidViewModel(application) {
    private val _state = MutableStateFlow(AdminUiState())
    val state = _state.asStateFlow()
    private var accessToken: String? = SecureSessionStore.sessionToken()

    init {
        if (!accessToken.isNullOrBlank()) {
            _state.update { it.copy(authenticated = true, notice = "Сессия восстановлена") }
            refreshTickets()
            registerPushToken()
        }
    }

    fun startLogin(activity: android.app.Activity) {
        try {
            AuthFlow.openLogin(activity)
            _state.update { it.copy(error = null, notice = "Открой Nettle Verify и подтверди вход") }
        } catch (error: Exception) {
            _state.update { it.copy(error = "Не удалось открыть окно входа: " + error.message) }
        }
    }

    fun handleAuthIntent(uri: Uri?) {
        if (uri == null || uri.scheme != "nettlevpnadmin" || uri.host != "auth") return
        val errorCode = uri.getQueryParameter("error")
        val code = uri.getQueryParameter("code")
        val returnedState = uri.getQueryParameter("state").orEmpty()
        val expectedState = SecureSessionStore.pendingState()
        val verifier = SecureSessionStore.pendingVerifier()

        if (errorCode != null) {
            SecureSessionStore.clearPendingAuth()
            val message = when (errorCode) {
                "admin_required" -> "У этого профиля нет административных прав. Войди через Telegram-профиль администратора."
                "google_cancelled" -> "Вход отменён."
                else -> "Не удалось войти: " + errorCode
            }
            _state.update { it.copy(error = message, busy = false) }
            return
        }
        if (code.isNullOrBlank() || expectedState.isNullOrBlank() || verifier.isNullOrBlank() || returnedState != expectedState) {
            SecureSessionStore.clearPendingAuth()
            _state.update { it.copy(error = "Ссылка входа недействительна или устарела. Начни вход заново.", busy = false) }
            return
        }

        SecureSessionStore.clearPendingAuth()
        _state.update { it.copy(busy = true, error = null, notice = "Завершаем защищённый вход…") }
        viewModelScope.launch {
            try {
                val result = ApiClient.exchangeMobileCode(code, returnedState, verifier)
                val token = result.optString("accessToken")
                if (token.isBlank()) throw IllegalStateException("Сервер не вернул токен входа")
                accessToken = token
                SecureSessionStore.saveSession(token)
                _state.update {
                    it.copy(
                        authenticated = true,
                        busy = false,
                        error = null,
                        notice = "Вход выполнен",
                        selectedTicketId = null,
                        messages = emptyList()
                    )
                }
                refreshTickets()
                registerPushToken()
            } catch (error: Exception) {
                accessToken = null
                SecureSessionStore.clearSession()
                _state.update { it.copy(authenticated = false, busy = false, error = explain(error)) }
            }
        }
    }

    fun refreshTickets() {
        val token = accessToken ?: return
        viewModelScope.launch {
            _state.update { it.copy(refreshing = true, error = null) }
            try {
                val result = ApiClient.get(token, "/api/admin/support/tickets")
                val tickets = ApiClient.ticketsFrom(result)
                _state.update { current ->
                    val selectedStillExists = current.selectedTicketId != null &&
                        tickets.any { it.id == current.selectedTicketId }
                    current.copy(
                        tickets = tickets,
                        refreshing = false,
                        selectedTicketId = if (selectedStillExists) current.selectedTicketId else null,
                        notice = if (tickets.isEmpty()) "Новых обращений пока нет" else null
                    )
                }
                val selected = _state.value.selectedTicketId
                if (selected != null) loadMessages(selected)
            } catch (error: Exception) {
                handleApiError(error)
                _state.update { it.copy(refreshing = false, error = explain(error)) }
            }
        }
    }

    fun openTicket(ticketId: Long) {
        _state.update { it.copy(selectedTicketId = ticketId, messages = emptyList(), error = null) }
        loadMessages(ticketId)
    }

    fun backToTickets() {
        _state.update { it.copy(selectedTicketId = null, messages = emptyList(), error = null) }
        refreshTickets()
    }

    private fun loadMessages(ticketId: Long) {
        val token = accessToken ?: return
        viewModelScope.launch {
            _state.update { it.copy(loadingMessages = true, error = null) }
            try {
                val result = ApiClient.get(
                    token,
                    "/api/admin/support/messages?ticketId=" + ticketId
                )
                _state.update {
                    it.copy(
                        messages = ApiClient.messagesFrom(result),
                        loadingMessages = false
                    )
                }
            } catch (error: Exception) {
                handleApiError(error)
                _state.update { it.copy(loadingMessages = false, error = explain(error)) }
            }
        }
    }

    fun sendReply(body: String) {
        val token = accessToken ?: return
        val ticketId = _state.value.selectedTicketId ?: return
        val message = body.trim()
        if (message.isEmpty()) return
        viewModelScope.launch {
            _state.update { it.copy(sendingReply = true, error = null) }
            try {
                ApiClient.post(
                    token,
                    "/api/admin/support/reply",
                    JSONObject().put("ticketId", ticketId).put("body", message)
                )
                _state.update { it.copy(sendingReply = false, notice = "Ответ отправлен") }
                loadMessages(ticketId)
                refreshTickets()
            } catch (error: Exception) {
                handleApiError(error)
                _state.update { it.copy(sendingReply = false, error = explain(error)) }
            }
        }
    }

    fun closeTicket() {
        val token = accessToken ?: return
        val ticketId = _state.value.selectedTicketId ?: return
        viewModelScope.launch {
            _state.update { it.copy(busy = true, error = null) }
            try {
                ApiClient.post(token, "/api/admin/support/close", JSONObject().put("ticketId", ticketId))
                _state.update { it.copy(busy = false, selectedTicketId = null, messages = emptyList(), notice = "Обращение закрыто") }
                refreshTickets()
            } catch (error: Exception) {
                handleApiError(error)
                _state.update { it.copy(busy = false, error = explain(error)) }
            }
        }
    }

    fun openTicketFromNotification(ticketId: Long?) {
        if (ticketId == null || ticketId <= 0L) {
            refreshTickets()
        } else {
            openTicket(ticketId)
        }
    }

    fun logout() {
        val token = accessToken
        viewModelScope.launch {
            if (!token.isNullOrBlank()) {
                try { ApiClient.unregisterPush(token) } catch (_: Exception) { }
            }
            accessToken = null
            SecureSessionStore.clearSession()
            _state.value = AdminUiState(notice = "Сеанс завершён")
        }
    }

    fun clearMessages() {
        _state.update { it.copy(error = null, notice = null) }
    }

    fun onFcmTokenRefreshed(token: String) {
        SecureSessionStore.saveFcmToken(token)
        val session = accessToken ?: return
        viewModelScope.launch {
            try {
                ApiClient.registerPush(session, token)
                _state.update { it.copy(pushStatus = "Push-уведомления включены") }
            } catch (error: Exception) {
                _state.update { it.copy(pushStatus = "Не удалось зарегистрировать push: " + error.message) }
            }
        }
    }

    private fun registerPushToken() {
        val session = accessToken ?: return
        if (!BuildConfig.FCM_CONFIGURED) {
            _state.update { it.copy(pushStatus = "Нужна конфигурация Firebase для push-уведомлений") }
            return
        }
        try {
            FirebaseMessaging.getInstance().token
                .addOnSuccessListener { token ->
                    if (token.isNotBlank()) onFcmTokenRefreshed(token)
                }
                .addOnFailureListener { error ->
                    _state.update { it.copy(pushStatus = "Firebase пока не выдал push-токен: " + (error.message ?: "ошибка")) }
                }
        } catch (error: Exception) {
            _state.update { it.copy(pushStatus = "Firebase не настроен: " + (error.message ?: "ошибка")) }
        }
    }

    private fun handleApiError(error: Exception) {
        if (error is ApiException && (error.statusCode == 401 || error.statusCode == 403)) {
            accessToken = null
            SecureSessionStore.clearSession()
            _state.update {
                it.copy(
                    authenticated = false,
                    tickets = emptyList(),
                    messages = emptyList(),
                    selectedTicketId = null,
                    notice = "Сессия истекла. Войди снова."
                )
            }
        }
    }

    private fun explain(error: Exception): String {
        if (error is ApiException) {
            return when (error.apiCode) {
                "authentication_required" -> "Сессия истекла. Войди снова."
                "admin_required" -> "У этого профиля больше нет административных прав."
                "origin_check_failed" -> "Сервер отклонил запрос приложения. Обнови приложение."
                else -> error.message ?: error.apiCode
            }
        }
        return error.message ?: "Неизвестная ошибка"
    }
}
