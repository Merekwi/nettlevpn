# NettleVPN

NettleVPN is a standalone website and responsive web mini-app for the Nettle Group VPN product.

## Frontend

- `index.html`: animated landing page.
- `app.html`: responsive user cabinet / Telegram Mini App shell.
- `admin.html`: separate administrator console.
- `styles.css`: shared design system, responsive layout and motion.
- `app.js`: Nettle Verify session, Google sign-in and provider linking.
- `admin.js`: admin-only overview and searchable account directory.
- `site.js`: landing-page interactions and reveal animations.
- `sw.js`: offline shell cache, including the admin entry page.
- `manifest.webmanifest`: installable web app metadata.

Design: Manrope display typography, DM Sans UI, deep forest background, mint highlights, restrained glass panels and animated orbital graphics. Reduced-motion preferences are respected.

## Nettle Verify integration

The frontend uses the existing API at `https://api.nettlegroup.space`.

- Existing session: `GET /api/session`, with credentials.
- Google sign-in and linking: `GET /api/auth/google/start?app=nettlevpn&state=...`. When a valid Nettle Verify session exists, the server links Google to that profile rather than creating a second account.
- Telegram Mini App: sends the original `Telegram.WebApp.initData` to `POST /api/auth/telegram-miniapp`. The backend verifies Telegram's HMAC signature before signing in or linking the Telegram identity to the current session.
- Outside Telegram, the cabinet opens the existing Nettle Verify identity page for Telegram linking.
- Logout: `POST /api/auth/logout`.

Provider linking is optional. The API rejects identities already attached to another profile. No credentials, bot token, database connection string or OAuth secret are stored in frontend files.

## Administrator console

Open `/admin.html` from the account cabinet. The API checks the active Nettle Verify session and the server-side `is_admin` flag before returning any administrator data. The console currently provides account totals, provider-link statistics and a searchable list of user profiles.

VPN node control, active tunnels, subscription billing and device provisioning are intentionally not shown as operational: that infrastructure has not yet been deployed.

## Hosting

The repository includes a GitHub Actions Pages deployment workflow. In **Settings → Pages**, choose **GitHub Actions** as the publishing source and set `vpn.nettlegroup.space` as the custom domain. Configure the DNS record for the `vpn` subdomain to point to `Merekwi.github.io`, then enable HTTPS. With a custom Actions workflow, configure the domain in Pages settings rather than relying on a `CNAME` file in the build artifact.

The Nettle Verify API allows `https://vpn.nettlegroup.space` as an app origin. The backend deployment workflow smoke-tests Google OAuth start, Telegram Mini App signature rejection and unauthenticated access denial for the admin endpoints.

## Important implementation boundary

The current release is the polished frontend, shared authentication foundation and initial administrator console. It does **not** establish a VPN tunnel yet. Before offering a working connection, the service still needs VPN nodes, a control plane, subscription/entitlement checks, per-device provisioning and revocation, and a client/configuration delivery flow. The cabinet reports that honestly instead of pretending that a server is online.
