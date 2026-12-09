# NettleVPN

NettleVPN is a standalone website and responsive account area for Nettle Group.

## Pages

- `index.html` — public landing page.
- `app.html` — user cabinet and Telegram Mini App.
- `admin.html` — administrator console.
- `styles.css` — minimal responsive design.
- `app.js` — Nettle Verify session and sign-in controls.
- `admin.js` — protected account overview.
- `site.js` and `sw.js` — small site navigation and optional offline shell.

The interface uses a restrained light palette, Manrope typography, simple borders and only small hover transitions. Local assets use relative paths so the site also renders correctly at the GitHub Pages project URL `/nettlevpn/`.

## Nettle Verify

The frontend calls `https://api.nettlegroup.space` with credentialed CORS requests.

- `GET /api/session` — read the shared session.
- `GET /api/auth/google/start?app=nettlevpn&state=...` — Google login or linking.
- `POST /api/auth/telegram-miniapp` — verify Telegram Mini App data and sign in or link Telegram.
- `POST /api/auth/logout` — close the shared session.
- In a normal browser, the Telegram action opens the existing Nettle Verify account page. Returning to the NettleVPN tab triggers a session refresh.

Google and Telegram identities remain attached to the same `user_profiles` account. The backend rejects an identity already linked to a different profile.

## Administrator console

The account page shows the admin link only when Nettle Verify returns `isAdmin`. The console then calls server-protected `/api/admin/nettlevpn/overview` and `/api/admin/nettlevpn/users`. Both endpoints independently verify the session and the database's `is_admin` flag.

## Hosting and paths

The repository is published with GitHub Actions. The intended public domain is `https://vpn.nettlegroup.space`. GitHub Pages can also serve the repository below `/nettlevpn/`; relative asset paths and the service worker scope are written to support both locations.

The API allows the canonical VPN origin and GitHub Pages project origin for the frontend requests. Google sign-in started from GitHub Pages returns to the canonical VPN domain so the shared Verify session is first-party on the Nettle Group domain.

## Current service boundary

The website and shared-account features are implemented. The VPN tunnel itself is not active yet: server nodes, access entitlements, payment processing, per-device provisioning and revocation still need to be deployed. The cabinet reports that clearly rather than displaying a fake connected state.
