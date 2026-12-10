# NettleVPN Admin for Android

Native Android client for the NettleVPN support inbox.

## Included

- Native inbox and ticket conversation screens.
- Reply to support messages and close tickets.
- Nettle Verify sign-in through Telegram or Google.
- A single-use 90-second authorization code with PKCE.
- Seven-day, admin-only bearer session stored with Android Keystore encryption.
- Automatic background checks for new support messages using Android WorkManager.
- System notification opens the corresponding support ticket.
- No Firebase project, Google Cloud service account, private key, or additional cloud setup is required.

## Notification behavior

- Immediately checks existing support messages after sign-in to establish a baseline and avoid old duplicate notifications.
- While the app is open, refreshes the inbox about once per minute.
- When the app is closed, Android WorkManager checks about every 15 minutes while network is available.
- Android can defer background work further in Doze mode or under manufacturer battery restrictions. This is a local notification poller, not an instant server push channel.

## Build the APK

GitHub Actions workflow: **Build NettleVPN Admin Android**.

A debug APK is built on every push touching `android-admin/`. Open the workflow run and download the artifact named `nettlevpn-admin-debug-apk`.

## First launch

- Install the debug APK on Android.
- Allow notifications when Android asks.
- Tap **Войти через Nettle Verify**.
- Use the existing administrator Telegram account `@Merekwi`. A regular Google-only profile without admin privileges is correctly rejected.
- Keep background activity enabled for NettleVPN Admin in Android battery settings if your device aggressively restricts background applications.

The debug APK is signed with the standard Android debug key. A separately signed release build can be added when a release keystore is configured.
