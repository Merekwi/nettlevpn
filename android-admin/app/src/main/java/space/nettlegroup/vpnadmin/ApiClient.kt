package space.nettlegroup.vpnadmin

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

data class SupportTicket(
    val id: Long,
    val ticketCode: String,
    val subject: String,
    val status: String,
    val displayName: String,
    val telegramUsername: String?,
    val lastMessage: String,
    val lastMessageId: Long,
    val lastMessageRole: String,
    val lastMessageAt: String,
    val updatedAt: String
)

data class SupportMessage(
    val id: Long,
    val senderRole: String,
    val source: String,
    val body: String,
    val createdAt: String
)

class ApiException(
    val statusCode: Int,
    val apiCode: String,
    message: String
) : IOException(message)

object ApiClient {
    private const val API_BASE = "https://api.nettlegroup.space"
    private const val APP_ORIGIN = "https://vpn.nettlegroup.space"
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private val client = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .callTimeout(25, TimeUnit.SECONDS)
        .build()

    suspend fun get(token: String, path: String): JSONObject = withContext(Dispatchers.IO) {
        request("GET", path, null, token)
    }

    suspend fun post(token: String, path: String, body: JSONObject): JSONObject = withContext(Dispatchers.IO) {
        request("POST", path, body, token)
    }

    suspend fun exchangeMobileCode(code: String, state: String, codeVerifier: String): JSONObject =
        withContext(Dispatchers.IO) {
            request(
                "POST",
                "/api/auth/admin/mobile-exchange",
                JSONObject()
                    .put("code", code)
                    .put("state", state)
                    .put("codeVerifier", codeVerifier),
                null
            )
        }

    suspend fun registerPush(token: String, fcmToken: String) {
        post(
            token,
            "/api/admin/mobile/push/register",
            JSONObject()
                .put("installationId", SecureSessionStore.installationId())
                .put("fcmToken", fcmToken)
                .put("deviceName", android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL)
        )
    }

    suspend fun unregisterPush(token: String) {
        post(
            token,
            "/api/admin/mobile/push/unregister",
            JSONObject().put("installationId", SecureSessionStore.installationId())
        )
    }

    private fun request(method: String, path: String, payload: JSONObject?, token: String?): JSONObject {
        val url = API_BASE + path
        val builder = Request.Builder()
            .url(url)
            .header("Accept", "application/json")
            .header("Origin", APP_ORIGIN)
        if (!token.isNullOrBlank()) {
            builder.header("Authorization", "Bearer " + token)
        }

        when (method) {
            "POST" -> {
                val json = (payload ?: JSONObject()).toString()
                builder.post(json.toRequestBody(jsonMediaType))
                builder.header("Content-Type", "application/json")
            }
            else -> builder.get()
        }

        client.newCall(builder.build()).execute().use { response ->
            val raw = response.body?.string().orEmpty()
            val json = try {
                JSONObject(raw)
            } catch (_: Exception) {
                JSONObject()
            }
            if (!response.isSuccessful) {
                val apiCode = json.optString("error", "http_" + response.code)
                val details = json.optString("detail").takeIf { it.isNotBlank() }
                throw ApiException(response.code, apiCode, details ?: apiCode)
            }
            return json
        }
    }

    fun ticketsFrom(json: JSONObject): List<SupportTicket> {
        val array = json.optJSONArray("tickets") ?: JSONArray()
        return buildList {
            for (index in 0 until array.length()) {
                val item = array.optJSONObject(index) ?: continue
                add(
                    SupportTicket(
                        id = item.optLong("id"),
                        ticketCode = item.optString("ticket_code", "—"),
                        subject = item.optString("subject", "Обращение"),
                        status = item.optString("status", "open"),
                        displayName = item.optString("display_name", "Пользователь"),
                        telegramUsername = item.optString("telegram_username").takeIf { it.isNotBlank() && it != "null" },
                        lastMessage = item.optString("last_message", ""),
                        lastMessageId = item.optLong("last_message_id"),
                        lastMessageRole = item.optString("last_message_role", ""),
                        lastMessageAt = item.optString("last_message_at", ""),
                        updatedAt = item.optString("updated_at", "")
                    )
                )
            }
        }
    }

    fun messagesFrom(json: JSONObject): List<SupportMessage> {
        val array = json.optJSONArray("messages") ?: JSONArray()
        return buildList {
            for (index in 0 until array.length()) {
                val item = array.optJSONObject(index) ?: continue
                add(
                    SupportMessage(
                        id = item.optLong("id"),
                        senderRole = item.optString("sender_role", "user"),
                        source = item.optString("source", "web"),
                        body = item.optString("body", ""),
                        createdAt = item.optString("created_at", "")
                    )
                )
            }
        }
    }
}
