package space.nettlegroup.vpnadmin

import android.app.Activity
import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent
import java.security.MessageDigest
import java.security.SecureRandom
import android.util.Base64

object AuthFlow {
    private const val LOGIN_URL = "https://www.nettlegroup.space/admin-mobile-login.html"

    fun openLogin(activity: Activity) {
        val state = randomVerifier()
        val verifier = randomVerifier()
        val challengeBytes = MessageDigest.getInstance("SHA-256")
            .digest(verifier.toByteArray(Charsets.US_ASCII))
        val challenge = Base64.encodeToString(
            challengeBytes,
            Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING
        )
        SecureSessionStore.savePendingAuth(state, verifier)

        val uri = Uri.parse(LOGIN_URL).buildUpon()
            .appendQueryParameter("state", state)
            .appendQueryParameter("challenge", challenge)
            .build()

        val customTabs = CustomTabsIntent.Builder()
            .setShowTitle(true)
            .build()
        customTabs.launchUrl(activity, uri)
    }

    private fun randomVerifier(): String {
        val bytes = ByteArray(32)
        SecureRandom().nextBytes(bytes)
        return Base64.encodeToString(
            bytes,
            Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING
        )
    }
}
