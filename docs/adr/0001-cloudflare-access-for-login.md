# Cloudflare Access for login, not in-app auth

The app is for one allowlisted person with Google login, so login is done by Cloudflare Access (Zero Trust) in front of the Worker instead of an auth library in the app. That means no login code, sessions or OAuth secrets to maintain. The Worker still verifies the signed `Cf-Access-Jwt-Assertion` token and an email allowlist on every request (`workers/access.ts`) and refuses everything when those settings are missing, so the app stays closed even on URLs Access doesn't cover, such as `*.workers.dev`. Local `npm run dev` skips the check.

## Considered Options

- **Auth.js with the Google provider and an allowlist in code**: ready to go public, but it's more code and more secrets for a single learner. Switch to this if the app ever opens to other people.
