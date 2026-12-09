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

The interface uses a restrained light palette, Manrope typography, simple borders and small hover transitions. Local assets use relative paths. If the GitHub Pages fallback address `merekwi.github.io/nettlevpn/` is opened, the frontend redirects to the canonical first-party domain `vpn.nettlegroup.space` so Verify cookies remain available to the account UI.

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

## Hosting

The repository is published with GitHub Actions. The intended public domain is `https://vpn.nettlegroup.space`. The repository contains a `CNAME` file for that domain. The GitHub Pages project URL is treated as a fallback and redirects to the canonical domain before account requests are made.

## Current service boundary

The standalone store, wallet balance, demo top-up requests, balance-funded subscriptions and per-device demo keys are implemented. The only configured location is Netherlands / Amsterdam. Demo top-ups require administrator approval; purchases debit the internal wallet and activate or extend a 30-day plan. The wallet/store flow is not connected to a real payment provider, and the demo keys do not form a working VPN configuration. The actual tunnel, server nodes and production payment integration remain to be deployed.
