package space.nettlegroup.vpnadmin

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking

class NettleAdminMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        super.onNewToken(token)
        SecureSessionStore.saveFcmToken(token)
        val accessToken = SecureSessionStore.sessionToken() ?: return
        Thread {
            try {
                runBlocking(Dispatchers.IO) {
                    ApiClient.registerPush(accessToken, token)
                }
            } catch (_: Exception) {
                // A failed token refresh is retried at the next app launch.
            }
        }.start()
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        showSupportNotification(
            applicationContext,
            message.data["ticketId"],
            message.data["ticketCode"],
            message.notification?.title,
            message.notification?.body
        )
    }

    companion object {
        const val CHANNEL_ID = "support_messages"

        fun ensureSupportChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "Сообщения поддержки",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Новые сообщения пользователей в NettleVPN"
                    enableVibration(true)
                    enableLights(true)
                }
                manager.createNotificationChannel(channel)
            }
        }

        fun showSupportNotification(
            context: Context,
            ticketId: String?,
            ticketCode: String?,
            title: String?,
            body: String?
        ) {
            ensureSupportChannel(context)
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

            val openIntent = Intent(context, MainActivity::class.java).apply {
                action = "space.nettlegroup.vpnadmin.OPEN_SUPPORT"
                flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
                putExtra("ticketId", ticketId)
                putExtra("ticketCode", ticketCode)
            }
            val requestCode = ticketId?.toLongOrNull()?.toInt() ?: 7301
            val pendingIntent = PendingIntent.getActivity(
                context,
                requestCode,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val notification = NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(title?.takeIf { it.isNotBlank() } ?: "Новое сообщение в поддержке")
                .setContentText(body?.takeIf { it.isNotBlank() } ?: "Открой обращение, чтобы прочитать сообщение")
                .setStyle(
                    NotificationCompat.BigTextStyle().bigText(
                        body?.takeIf { it.isNotBlank() } ?: "Открой обращение, чтобы прочитать сообщение"
                    )
                )
                .setContentIntent(pendingIntent)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .build()

            manager.notify(requestCode, notification)
        }
    }
}
