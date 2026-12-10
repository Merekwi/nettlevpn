package space.nettlegroup.vpnadmin

class NettleAdminApplication : android.app.Application() {
    override fun onCreate() {
        super.onCreate()
        AppContextHolder.context = applicationContext
        NettleAdminMessagingService.ensureSupportChannel(applicationContext)
    }
}
