// In-app Google login (see docs/adr/0003-in-app-google-login.md).
//
// Used when GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and SESSION_SECRET are set. It works on
// localhost as well as in production. The session is a signed cookie holding the email and an
// expiry; the allowlist is checked again on every request.

export const CALLBACK_PATH = "/auth/callback";
const LOGIN_PATH = "/auth/login";
const LOGOUT_PATH = "/auth/logout";
const SESSION_COOKIE = "spanish_session";
const OAUTH_COOKIE = "spanish_oauth";
const SESSION_SECONDS = 30 * 24 * 60 * 60;
/** At most one new cookie a day per Learner. */
const RENEW_AFTER_SECONDS = 24 * 60 * 60;
const OAUTH_SECONDS = 10 * 60;
const MIN_SECRET_LENGTH = 32;

// `kind` stops a login-in-progress cookie from being replayed as a session.
type Signed =
	| { kind: "session"; email: string; exp: number }
	| { kind: "oauth"; state: string; nonce: string; exp: number };

interface IdToken {
	iss?: string;
	aud?: string;
	exp?: number;
	nonce?: string;
	email?: string;
	email_verified?: boolean;
}

/** True if any login setting is present, so a half-finished setup fails closed instead of being skipped. */
export function usesGoogleLogin(env: Env): boolean {
	return Boolean(env.GOOGLE_CLIENT_ID || env.GOOGLE_CLIENT_SECRET || env.SESSION_SECRET);
}

/** Returns a response to send instead of the app, or null when the Learner is logged in. */
export async function checkLogin(request: Request, env: Env): Promise<Response | null> {
	const allowed = allowedEmails(env);
	if (
		!env.GOOGLE_CLIENT_ID ||
		!env.GOOGLE_CLIENT_SECRET ||
		(env.SESSION_SECRET ?? "").length < MIN_SECRET_LENGTH ||
		allowed.length === 0
	) {
		return new Response(
			`Login is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SESSION_SECRET (at least ${MIN_SECRET_LENGTH} characters) and ALLOWED_EMAILS.`,
			{ status: 503 },
		);
	}

	const url = new URL(request.url);
	if (url.pathname === LOGIN_PATH) return startLogin(url, env);
	if (url.pathname === LOGOUT_PATH) return logout(url);
	if (url.pathname === CALLBACK_PATH) return finishLogin(request, url, env, allowed);

	if (await isLoggedIn(request, env, allowed)) return null;

	if (request.method === "GET" && request.headers.get("Accept")?.includes("text/html")) {
		return redirect(LOGIN_PATH);
	}
	return Response.json({ error: "You're logged out. Reload the page to log in." }, { status: 401 });
}

/** Extends the login while the app is in use, so it only runs out after 30 days away. */
export async function renewLogin(request: Request, env: Env, response: Response): Promise<Response> {
	const session = await unsign(readCookie(request, SESSION_COOKIE), env.SESSION_SECRET);
	if (session?.kind !== "session") return response;
	if (session.exp - now() > SESSION_SECONDS - RENEW_AFTER_SECONDS) return response;
	const cookie = await sign({ ...session, exp: now() + SESSION_SECONDS }, env.SESSION_SECRET);
	const renewed = new Response(response.body, response);
	renewed.headers.append("Set-Cookie", setCookie(new URL(request.url), SESSION_COOKIE, cookie, SESSION_SECONDS));
	return renewed;
}

async function isLoggedIn(request: Request, env: Env, allowed: string[]): Promise<boolean> {
	const session = await unsign(readCookie(request, SESSION_COOKIE), env.SESSION_SECRET);
	return session?.kind === "session" && allowed.includes(session.email);
}

async function startLogin(url: URL, env: Env): Promise<Response> {
	const state = crypto.randomUUID();
	const nonce = crypto.randomUUID();
	const cookie = await sign({ kind: "oauth", state, nonce, exp: now() + OAUTH_SECONDS }, env.SESSION_SECRET);
	const google = new URL("https://accounts.google.com/o/oauth2/v2/auth");
	google.search = new URLSearchParams({
		client_id: env.GOOGLE_CLIENT_ID,
		redirect_uri: url.origin + CALLBACK_PATH,
		response_type: "code",
		scope: "openid email",
		prompt: "select_account",
		state,
		nonce,
	}).toString();
	return redirect(google.toString(), [
		// Start clean, so an old session can't get in the way of the new one.
		setCookie(url, SESSION_COOKIE, "", 0),
		setCookie(url, OAUTH_COOKIE, cookie, OAUTH_SECONDS),
	]);
}

/** Removes both login cookies, whatever state they are in. */
function logout(url: URL): Response {
	return page(200, "You're logged out.", "Log in", [
		setCookie(url, SESSION_COOKIE, "", 0),
		setCookie(url, OAUTH_COOKIE, "", 0),
	]);
}

async function finishLogin(request: Request, url: URL, env: Env, allowed: string[]): Promise<Response> {
	const pending = await unsign(readCookie(request, OAUTH_COOKIE), env.SESSION_SECRET);
	if (pending?.kind !== "oauth" || url.searchParams.get("state") !== pending.state) {
		// An old callback tab that was reloaded, or a login already finished in another tab.
		if (await isLoggedIn(request, env, allowed)) return redirect("/");
		return failed(400, "This login expired or didn't start here.");
	}
	const code = url.searchParams.get("code");
	if (!code) return failed(400, "Google login was cancelled.");

	const res = await fetch("https://oauth2.googleapis.com/token", {
		method: "POST",
		body: new URLSearchParams({
			client_id: env.GOOGLE_CLIENT_ID,
			client_secret: env.GOOGLE_CLIENT_SECRET,
			code,
			grant_type: "authorization_code",
			redirect_uri: url.origin + CALLBACK_PATH,
		}),
	});
	const body = (await res.json().catch(() => null)) as { id_token?: string; error?: string } | null;
	if (!res.ok || !body?.id_token) {
		console.error("Google token exchange failed", res.status, body?.error);
		return failed(502, "Google didn't complete the login.");
	}

	// The token comes straight from Google over TLS, so its signature needs no separate check.
	const token = decodeIdToken(body.id_token);
	const valid =
		token &&
		(token.iss === "https://accounts.google.com" || token.iss === "accounts.google.com") &&
		token.aud === env.GOOGLE_CLIENT_ID &&
		token.nonce === pending.nonce &&
		typeof token.exp === "number" &&
		token.exp > now();
	if (!valid) return failed(502, "Google's login response wasn't valid.");

	const email = token.email?.toLowerCase();
	if (!email || token.email_verified !== true || !allowed.includes(email)) {
		return failed(403, "This Google account isn't allowed here.");
	}
	const session = await sign({ kind: "session", email, exp: now() + SESSION_SECONDS }, env.SESSION_SECRET);
	return redirect("/", [
		setCookie(url, SESSION_COOKIE, session, SESSION_SECONDS),
		setCookie(url, OAUTH_COOKIE, "", 0),
	]);
}

function allowedEmails(env: Env): string[] {
	return (env.ALLOWED_EMAILS ?? "").split(",")
		.map((e) => e.trim().toLowerCase())
		.filter(Boolean);
}

function failed(status: number, message: string): Response {
	return page(status, message, "Try again");
}

function page(status: number, message: string, linkText: string, cookies: string[] = []): Response {
	const headers = new Headers({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
	for (const cookie of cookies) headers.append("Set-Cookie", cookie);
	return new Response(
		`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Login</title><body style="font-family:system-ui;padding:2rem"><p>${message}</p><p><a href="${LOGIN_PATH}">${linkText}</a></p></body></html>`,
		{ status, headers },
	);
}

function redirect(location: string, cookies: string[] = []): Response {
	const headers = new Headers({ Location: location, "Cache-Control": "no-store" });
	for (const cookie of cookies) headers.append("Set-Cookie", cookie);
	return new Response(null, { status: 302, headers });
}

function setCookie(url: URL, name: string, value: string, maxAge: number): string {
	const secure = url.protocol === "https:" ? "; Secure" : "";
	return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function readCookie(request: Request, name: string): string | undefined {
	for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
		const [key, ...value] = part.trim().split("=");
		if (key === name) return value.join("=");
	}
}

async function sign(value: Signed, secret: string): Promise<string> {
	const body = encode(new TextEncoder().encode(JSON.stringify(value)));
	const mac = await crypto.subtle.sign("HMAC", await hmacKey(secret), new TextEncoder().encode(body));
	return `${body}.${encode(new Uint8Array(mac))}`;
}

async function unsign(token: string | undefined, secret: string): Promise<Signed | null> {
	const [body, mac, extra] = (token ?? "").split(".");
	if (!body || !mac || extra !== undefined) return null;
	try {
		const key = await hmacKey(secret);
		if (!(await crypto.subtle.verify("HMAC", key, decode(mac), new TextEncoder().encode(body)))) return null;
		const value = JSON.parse(new TextDecoder().decode(decode(body))) as Signed;
		return value.exp > now() ? value : null;
	} catch {
		return null;
	}
}

function hmacKey(secret: string): Promise<CryptoKey> {
	return crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["sign", "verify"],
	);
}

function decodeIdToken(jwt: string): IdToken | null {
	try {
		return JSON.parse(new TextDecoder().decode(decode(jwt.split(".")[1]))) as IdToken;
	} catch {
		return null;
	}
}

function encode(bytes: Uint8Array): string {
	return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decode(input: string): Uint8Array<ArrayBuffer> {
	const binary = atob(input.replace(/-/g, "+").replace(/_/g, "/"));
	return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

function now(): number {
	return Math.floor(Date.now() / 1000);
}
