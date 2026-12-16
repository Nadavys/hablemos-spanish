# In-app Google login, so it can be tested locally

Cloudflare Access ([ADR 0001](0001-cloudflare-access-for-login.md)) only exists in front of the deployed site, so login couldn't be tested on localhost. The Worker can now do the Google login itself (`workers/login.ts`): an authorization code flow, the `ALLOWED_EMAILS` allowlist, and a signed 30-day session cookie, with no auth library or session store.

It is used when `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` or `SESSION_SECRET` is set, and returns 503 if they are incomplete. With none of them set, production still uses the Access check and local dev has no login.

`npm run dev:phone` skips login on LAN addresses, because Google doesn't accept private IP addresses as a callback.
