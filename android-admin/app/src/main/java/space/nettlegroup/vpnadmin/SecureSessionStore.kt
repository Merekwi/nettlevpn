package space.nettlegroup.vpnadmin

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

object SecureSessionStore {
    private const val PREFS = "nettlevpn_admin_secure"
    private const val KEY_ALIAS = "nettlevpn_admin_session_key"
    private const val ANDROID_KEYSTORE = "AndroidKeyStore"

    fun saveSession(token: String) = saveEncrypted("access_token", token)
    fun sessionToken(): String? = readEncrypted("access_token")
    fun clearSession() = remove("access_token")

    fun savePendingAuth(state: String, verifier: String) {
        saveEncrypted("pending_state", state)
        saveEncrypted("pending_verifier", verifier)
    }

    fun pendingState(): String? = readEncrypted("pending_state")
    fun pendingVerifier(): String? = readEncrypted("pending_verifier")

    fun clearPendingAuth() {
        remove("pending_state")
        remove("pending_verifier")
    }

    fun saveFcmToken(token: String) {
        prefs().edit().putString("fcm_token", token).apply()
    }

    fun fcmToken(): String? = prefs().getString("fcm_token", null)

    fun installationId(): String {
        val preferences = prefs()
        val existing = preferences.getString("installation_id", null)
        if (!existing.isNullOrBlank()) return existing
        val created = UUID.randomUUID().toString().replace("-", "")
        preferences.edit().putString("installation_id", created).apply()
        return created
    }

    private fun saveEncrypted(name: String, value: String) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, secretKey())
        val encrypted = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
        prefs().edit()
            .putString(name + "_iv", Base64.encodeToString(cipher.iv, Base64.NO_WRAP))
            .putString(name + "_data", Base64.encodeToString(encrypted, Base64.NO_WRAP))
            .apply()
    }

    private fun readEncrypted(name: String): String? {
        val preferences = prefs()
        val ivValue = preferences.getString(name + "_iv", null) ?: return null
        val dataValue = preferences.getString(name + "_data", null) ?: return null
        return try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(
                Cipher.DECRYPT_MODE,
                secretKey(),
                GCMParameterSpec(128, Base64.decode(ivValue, Base64.NO_WRAP))
            )
            String(cipher.doFinal(Base64.decode(dataValue, Base64.NO_WRAP)), Charsets.UTF_8)
        } catch (_: Exception) {
            remove(name)
            null
        }
    }

    private fun remove(name: String) {
        prefs().edit().remove(name + "_iv").remove(name + "_data").apply()
    }

    private fun secretKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        val existing = keyStore.getKey(KEY_ALIAS, null)
        if (existing is SecretKey) return existing

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        generator.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build()
        )
        return generator.generateKey()
    }

    private fun prefs() = AppContextHolder.context
        .getSharedPreferences(PREFS, android.content.Context.MODE_PRIVATE)
}

object AppContextHolder {
    lateinit var context: android.content.Context
}
