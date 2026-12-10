package space.nettlegroup.vpnadmin

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.io.IOException
import java.util.concurrent.TimeUnit

class SupportPollingWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        val token = SecureSessionStore.sessionToken() ?: return Result.success()
        return try {
            val result = ApiClient.get(token, "/api/admin/support/tickets")
            val tickets = ApiClient.ticketsFrom(result)
            val preferences = applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val baselineReady = preferences.getBoolean(KEY_BASELINE_READY, false)
            val editor = preferences.edit()

            if (!baselineReady) {
                // Initial snapshot: do not notify about old conversations.
                tickets.forEach { ticket ->
                    if (ticket.lastMessageId > 0L) {
                        editor.putLong(messageKey(ticket.id), ticket.lastMessageId)
                    }
                }
                editor.putBoolean(KEY_BASELINE_READY, true)
                editor.apply()
                return Result.success()
            }

            tickets.forEach { ticket ->
                val key = messageKey(ticket.id)
                val previousMessageId = preferences.getLong(key, 0L)
                val currentMessageId = ticket.lastMessageId

                if (currentMessageId > previousMessageId) {
                    if (ticket.lastMessageRole == "user" || ticket.status == "waiting_admin") {
                        SupportNotifications.showNewMessage(applicationContext, ticket)
                    }
                    editor.putLong(key, currentMessageId)
                }
            }

            editor.apply()
            Result.success()
        } catch (error: ApiException) {
            when (error.statusCode) {
                401, 403 -> Result.success()
                else -> Result.retry()
            }
        } catch (_: IOException) {
            Result.retry()
        } catch (_: Exception) {
            Result.retry()
        }
    }

    companion object {
        const val UNIQUE_PERIODIC_NAME = "nettlevpn_admin_support_poll"
        const val UNIQUE_INITIAL_NAME = "nettlevpn_admin_support_initial_check"
        private const val PREFS = "nettlevpn_admin_notification_state"
        private const val KEY_BASELINE_READY = "baseline_ready"

        private fun messageKey(ticketId: Long) = "last_message_$ticketId"

        fun schedule(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

            val initial = OneTimeWorkRequestBuilder<SupportPollingWorker>()
                .setConstraints(constraints)
                .setBackoffCriteria(
                    androidx.work.BackoffPolicy.EXPONENTIAL,
                    30,
                    TimeUnit.SECONDS
                )
                .build()

            val periodic = PeriodicWorkRequestBuilder<SupportPollingWorker>(
                15,
                TimeUnit.MINUTES
            )
                .setInitialDelay(5, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .setBackoffCriteria(
                    androidx.work.BackoffPolicy.EXPONENTIAL,
                    30,
                    TimeUnit.SECONDS
                )
                .build()

            WorkManager.getInstance(context).enqueueUniqueWork(
                UNIQUE_INITIAL_NAME,
                ExistingWorkPolicy.KEEP,
                initial
            )
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                UNIQUE_PERIODIC_NAME,
                ExistingPeriodicWorkPolicy.UPDATE,
                periodic
            )
        }

        fun cancel(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(UNIQUE_INITIAL_NAME)
            WorkManager.getInstance(context).cancelUniqueWork(UNIQUE_PERIODIC_NAME)
        }
    }
}
