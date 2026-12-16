// Secrets are not in wrangler.json, so `wrangler types` only sees them when a
// local .env exists. Declare them here so the types never depend on that file.
interface Secrets {
	OPENROUTER_API_KEY: string;
	GOOGLE_CLIENT_ID: string;
	GOOGLE_CLIENT_SECRET: string;
	SESSION_SECRET: string;
	ALLOWED_EMAILS: string;
}

interface Env extends Secrets {}

declare namespace Cloudflare {
	interface Env extends Secrets {}
}
