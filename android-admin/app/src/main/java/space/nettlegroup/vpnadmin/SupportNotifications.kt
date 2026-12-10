package space.nettlegroup.vpnadmin

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

object SupportNotifications {
    const val CHANNEL_ID = "support_messages"

    fun ensureChannel(context: Context) {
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

    fun showNewMessage(context: Context, ticket: SupportTicket) {
        ensureChannel(context)

        val openIntent = Intent(context, MainActivity::class.java).apply {
            action = "space.nettlegroup.vpnadmin.OPEN_SUPPORT"
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra("ticketId", ticket.id)
            putExtra("ticketCode", ticket.ticketCode)
        }

        val requestCode = (ticket.id % Int.MAX_VALUE).toInt()
        val pendingIntent = PendingIntent.getActivity(
            context,
            requestCode,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val preview = ticket.ticketCode + " · " + ticket.subject.take(90)
        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("Новое сообщение в поддержке")
            .setContentText(preview)
            .setStyle(NotificationCompat.BigTextStyle().bigText(preview))
            .setContentIntent(pendingIntent)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .build()

        try {
            NotificationManagerCompat.from(context).notify(requestCode, notification)
        } catch (_: SecurityException) {
            // Android 13+ can block notifications until the user grants permission.
        }
    }
}
