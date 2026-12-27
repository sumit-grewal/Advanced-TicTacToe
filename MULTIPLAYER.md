# Online multiplayer

The `cloudflare-multiplayer` branch adds online rooms backed by a Cloudflare Worker and Durable Objects. One player creates a room and shares its six-character code; the other joins from a second device. The Worker assigns X and O, validates each turn against the latest revision, and broadcasts the authoritative board over WebSockets. Rooms expire after 24 hours without activity.

The browser UI remains static and can continue to be hosted on GitHub Pages. The Worker is a separate service. The Cloudflare dashboard and account are not accessed by this repository, and deployment must be run by someone signed in to the target Cloudflare account.

## Deploy the room Worker

Prerequisites: Node.js and a Cloudflare account with Workers and Durable Objects enabled.

From the repository root:

```powershell
npm exec --yes --package wrangler -- wrangler login
npm exec --yes --package wrangler -- wrangler deploy --config worker/wrangler.jsonc
```

Wrangler opens Cloudflare's authorization flow for `wrangler login`. After deploy, note the Worker URL shown in the output, usually `https://advanced-tictactoe-room-api.<your-subdomain>.workers.dev`.

Edit `cloudflare-config.js` and set `API_BASE_URL` to that HTTPS URL, without a trailing slash. Commit and publish the web files from this branch to GitHub Pages. If Pages currently publishes `web-version`, change **Settings → Pages → Build and deployment → Deploy from a branch** to `cloudflare-multiplayer` and `/(root)`. The room Worker deploy and the Pages publish are separate steps.

## Play

1. Open the published page on device one, enter the X player's name and round settings, then choose **Create online room**.
2. Share the six-character code with the other player.
3. On device two, enter their name under **Your name**, type the code under **Join with room code**, and choose **Join**. The code can be entered with or without spaces or hyphens.
4. Keep the page open on both devices. The board accepts a move only from the device assigned to the current turn. Reloading a tab attempts to reconnect to that tab's saved room session.
5. Either player can use **Apply · New round** to start another round in the same room. Player names stay fixed for that room.
6. **Leave room** releases the O seat or closes the room when X leaves.

## Service details

- `worker/wrangler.jsonc` declares the Worker entry point and Durable Object migration.
- `worker/src/index.js` owns room codes, player tokens, expiry, WebSocket connections, and authoritative move validation.
- `game-state.js` is the shared rules engine used by the Worker and browser.
- `cloudflare-config.js` contains only the public Worker URL. There are no account secrets in the browser project.
- Each room is one Durable Object, so moves for that board are processed in order. The free plan and current account limits apply; check Cloudflare's dashboard for live usage and limits.

Cloudflare's current documentation lists SQLite-backed Durable Objects on Workers Free, with daily request and storage-operation quotas. If a free quota is exceeded, some room operations can fail until the quota resets. See [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) for current limits.
