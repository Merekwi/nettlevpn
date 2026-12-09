# NettleVPN

NettleVPN is a standalone website and responsive web mini-app for the Nettle Group VPN product.

## Frontend

- `index.html`: animated landing page.
- `app.html`: responsive user cabinet / Telegram Mini App shell.
- `styles.css`: shared design system, responsive layout and motion.
- `app.js`: Nettle Verify session, Google OAuth and Telegram Mini App sign-in.
- `site.js`: landing-page interactions and reveal animations.
- `sw.js`: small offline shell cache.
- `manifest.webmanifest`: installable web app metadata.

Design: Manrope display typography, DM Sans UI, deep forest background, mint highlights, restrained glass panels and animated orbital graphics. Reduced-motion preferences are respected.

## Nettle Verify integration

The frontend uses the existing API at `https://api.nettlegroup.space`.

- Existing session: `GET /api/session`, with credentials.
- Google sign-in: `GET /api/auth/google/start?app=nettlevpn&state=...`.
- Telegram Mini App: sends the original `Telegram.WebApp.initData` to `POST /api/auth/telegram-miniapp`. The backend verifies Telegram's HMAC signature before creating or linking a profile.
- Logout: `POST /api/auth/logout`.

No credentials, bot token, database connection string or OAuth secret are stored in frontend files.

## Hosting

The repository includes a GitHub Pages deployment workflow and a `CNAME` file for `vpn.nettlegroup.space`. To publish it, open **Settings → Pages**, set **Source** to **GitHub Actions**, and configure `vpn.nettlegroup.space` as the custom domain there. Then point the domain's DNS to GitHub Pages and keep HTTPS enabled. A CNAME file alone does not activate Pages or configure the domain.

The Nettle Verify API must allow `https://vpn.nettlegroup.space` as an app origin. This project includes the corresponding backend change in the `Merekwi/nettlegroup` repository and a deployment smoke test for the NettleVPN Google OAuth redirect.

## Important implementation boundary

The current release is the polished frontend and shared authentication foundation. It does **not** establish a VPN tunnel yet. Before offering a working connection, the service still needs VPN nodes, a control plane, subscription/entitlement checks, per-device provisioning and revocation, and a client/configuration delivery flow. The cabinet intentionally shows that provisioning is not yet available instead of pretending that a server is online.
