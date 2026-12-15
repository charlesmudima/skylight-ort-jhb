# Skylight telemetry (Cloudflare Worker)

Receives a once-a-day anonymous ping from Skylight servers that switch it on, and page views
from skylightceiling.com, stores them in D1, and serves a stats page.

What a ping contains: a random install id (generated on the Pi), the Skylight
version, `radio` or `api`, CPU architecture, Pi model, and the country Cloudflare
derives from the connection. No coordinates, no IP is stored, no cookies.
The ping is off unless switched on in the control panel (System → Anonymous usage ping);
`SKYLIGHT_TELEMETRY=0` in the service environment keeps it off.

```
npx wrangler d1 execute skylight-telemetry --remote --file schema.sql   # once
npx wrangler secret put STATS_KEY                                       # once
npx wrangler deploy
```

- `GET /stats?key=…` — HTML dashboard (or `&format=json`).
- `PUT /settings` `{ "key": "apiUrl", "value": "https://…/{lat}/{lon}/{r}" }` — a
  Skylight that still uses the shipped aggregator URL adopts this one on its
  next ping (the remote fix for "the free feed closed"). Keys: `latest`,
  `apiUrl`, `notice`.
