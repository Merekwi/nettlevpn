# NettleVPN Admin for Android

Native Android client for the NettleVPN support inbox.

## Included

- Native inbox and ticket conversation screens.
- Reply to support messages and close tickets.
- Nettle Verify sign-in through Telegram or Google.
- A single-use 90-second authorization code with PKCE.
- Seven-day, admin-only bearer session stored with Android Keystore encryption.
- Firebase Cloud Messaging service for notifications, including tap-to-open a ticket.
- Automatic push-token registration and cleanup on sign-out.

## Build the APK

GitHub Actions workflow: **Build NettleVPN Admin Android**.

A debug APK is built on every push touching `android-admin/`. Open the workflow run and download the artifact named `nettlevpn-admin-debug-apk`.

To enable Firebase in the APK:

1. Create a Firebase project.
2. Add an Android app with package name `space.nettlegroup.vpnadmin`.
3. Download that app's `google-services.json`.
4. In the GitHub repository, open **Settings → Secrets and variables → Actions → New repository secret**. Name it `FIREBASE_GOOGLE_SERVICES_JSON` and paste the full contents of the JSON file as its value.
5. Re-run **Build NettleVPN Admin Android**. The resulting APK will include Firebase configuration and register an FCM token.

Without this file the APK still builds and can be used to view/reply to tickets, but push registration is disabled.

## Configure server-side FCM sending

1. In Google Cloud Console for the same Firebase project, enable the **Firebase Cloud Messaging API (HTTP v1)**.
2. Create or select a service account and grant it the **Firebase Cloud Messaging Admin** role.
3. Create a JSON key for that service account. Keep the key private.
4. Sign in to the NettleVPN web admin panel and use **Push-уведомления Android**:
   - enter the Firebase Project ID;
   - paste the full service-account JSON;
   - save and verify.

The backend encrypts the service-account JSON with the NettleVPN server secret before storing it in Neon. The plaintext key is never returned by the configuration API and must not be committed to GitHub.

New user messages on the website or through the linked Telegram support bot trigger an FCM notification for registered administrator devices. Notification previews contain the ticket code and subject, not the user's full message.

## First launch

- Install the debug APK on Android.
- Allow notifications when Android asks.
- Tap **Войти через Nettle Verify**.
- Use the existing administrator Telegram account `@Merekwi`. A regular Google-only profile without admin privileges is correctly rejected.
- After Firebase is configured, the app registers its device automatically.

The debug APK is signed with the standard Android debug key. A separately signed release build can be added when a release keystore is configured.
