# Deploying to spanish.joyfulweb.net

Not done yet: the app has never been deployed. Everything below is still to do.

The app does the Google login itself ([ADR 0003](adr/0003-in-app-google-login.md)) and only lets in the addresses in the `ALLOWED_EMAILS` secret. The domain is set under `routes` in `wrangler.json`; `workers.dev` and preview addresses are off.

## Steps

- [ ] **1. Register the callback.** In Google Cloud, add this authorised redirect URI to the OAuth client, and keep the localhost one:
      `https://spanish.joyfulweb.net/auth/callback`
- [ ] **2. Sign in to Cloudflare** with `npx wrangler login`, using the account that holds `joyfulweb.net`.
- [ ] **3. Deploy** with `npm run deploy`. This also creates the DNS record and certificate. Every request gets **503** until step 4: that's intended.
- [ ] **4. Add the secrets.** Run each command and paste the value when asked:

  ```sh
  npx wrangler secret put OPENROUTER_API_KEY
  npx wrangler secret put GOOGLE_CLIENT_ID
  npx wrangler secret put GOOGLE_CLIENT_SECRET
  npx wrangler secret put SESSION_SECRET      # a new one: openssl rand -base64 32
  npx wrangler secret put ALLOWED_EMAILS      # comma-separated Google accounts
  ```

  Use a different `SESSION_SECRET` from the local one. Also set a monthly credit limit on the key in OpenRouter.

## Check it

- [ ] Your Google account gets in, and a conversation works, including the microphone and Lucía's voice.
- [ ] Another Google account is refused.
- [ ] On an iPhone, Lucía's voice plays. This hasn't been tested. It should start a few seconds later than on a computer, because the whole clip loads first.

| You see | Meaning |
|---|---|
| **503** "Login is not configured" | One of the login secrets is missing, or `SESSION_SECRET` is too short (step 4) |
| **503** "Access is not configured" | None of the login secrets are set yet (step 4) |
| **403** "This Google account isn't allowed here" | The email isn't in `ALLOWED_EMAILS` |
| Google's `redirect_uri_mismatch` error | The callback isn't registered (step 1) |
