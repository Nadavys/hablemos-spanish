import { afterEach, describe, expect, it, vi } from "vitest";
import { checkLogin, renewLogin, usesGoogleLogin } from "../workers/login";

const ORIGIN = "http://localhost:5173";

afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

function env(overrides: Record<string, string> = {}): Env {
	return {
		GOOGLE_CLIENT_ID: "client-1",
		GOOGLE_CLIENT_SECRET: "shh",
		SESSION_SECRET: "x".repeat(44),
		ALLOWED_EMAILS: "me@example.com",
		...overrides,
	} as unknown as Env;
}

function get(path: string, cookie = "", accept = "text/html"): Request {
	return new Request(ORIGIN + path, { headers: { Accept: accept, Cookie: cookie } });
}

const cookieFrom = (res: Response, name: string) =>
	res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`))?.split(";")[0] ?? "";

async function start() {
	const res = (await checkLogin(get("/auth/login"), env()))!;
	const google = new URL(res.headers.get("Location")!);
	return { res, google, cookie: cookieFrom(res, "spanish_oauth"), state: google.searchParams.get("state")! };
}

async function finish(claims: Record<string, unknown> = {}, state?: string) {
	const login = await start();
	const payload = {
		iss: "https://accounts.google.com",
		aud: "client-1",
		exp: Math.floor(Date.now() / 1000) + 600,
		nonce: login.google.searchParams.get("nonce"),
		email: "Me@Example.com",
		email_verified: true,
		...claims,
	};
	const jwt = `h.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.s`;
	const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ id_token: jwt }));
	vi.stubGlobal("fetch", fetchMock);
	const res = (await checkLogin(get(`/auth/callback?code=c&state=${state ?? login.state}`, login.cookie), env()))!;
	return { res, fetchMock, session: cookieFrom(res, "spanish_session") };
}

describe("Google login", () => {
	it("is on when any setting is present, and fails closed when incomplete", async () => {
		expect(usesGoogleLogin({} as Env)).toBe(false);
		expect(usesGoogleLogin({ GOOGLE_CLIENT_ID: "a" } as Env)).toBe(true);
		for (const bad of [{ GOOGLE_CLIENT_SECRET: "" }, { SESSION_SECRET: "short" }, { ALLOWED_EMAILS: "" }]) {
			expect((await checkLogin(get("/"), env(bad)))?.status).toBe(503);
		}
	});

	it("redirects pages to login and answers API calls with 401", async () => {
		expect((await checkLogin(get("/"), env()))?.headers.get("Location")).toBe("/auth/login");
		expect((await checkLogin(get("/api/turn", "", "*/*"), env()))?.status).toBe(401);
	});

	it("sends the Learner to Google with the local callback", async () => {
		const { google } = await start();
		expect(google.host).toBe("accounts.google.com");
		expect(google.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/auth/callback`);
	});

	it("logs an allowlisted account in", async () => {
		const { res, session, fetchMock } = await finish();
		expect(res.headers.get("Location")).toBe("/");
		expect(String(fetchMock.mock.calls[0][1].body)).toContain("code=c");
		expect(await checkLogin(get("/", session), env())).toBeNull();
		// Removing the email from the allowlist ends the session.
		expect(await checkLogin(get("/", session), env({ ALLOWED_EMAILS: "other@example.com" }))).not.toBeNull();
	});

	it("refuses other or unverified accounts", async () => {
		for (const claims of [{ email: "someone@else.com" }, { email_verified: false }]) {
			const { res, session } = await finish(claims);
			expect(res.status).toBe(403);
			expect(session).toBe("");
		}
	});

	it("refuses a token with the wrong audience, issuer, nonce or expiry", async () => {
		for (const claims of [{ aud: "other" }, { iss: "https://evil.com" }, { nonce: "old" }, { exp: 1 }]) {
			expect((await finish(claims)).res.status).toBe(502);
		}
	});

	it("refuses a mismatched state without calling Google", async () => {
		const { res, fetchMock } = await finish({}, "forged");
		expect(res.status).toBe(400);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("clears any old token on logout and when a new login starts", async () => {
		const out = (await checkLogin(get("/auth/logout", "spanish_session=broken"), env()))!;
		expect(out.status).toBe(200);
		for (const name of ["spanish_session", "spanish_oauth"]) {
			expect(out.headers.getSetCookie().find((c) => c.startsWith(`${name}=;`))).toContain("Max-Age=0");
		}
		const { res } = await start();
		expect(res.headers.getSetCookie().find((c) => c.startsWith("spanish_session=;"))).toContain("Max-Age=0");
	});

	it("renews a login that is over a day old, and only a valid one", async () => {
		const { session } = await finish();
		const renew = (cookie: string) => renewLogin(get("/", cookie), env(), new Response("ok"));
		const day = 24 * 60 * 60 * 1000;
		const t0 = Date.now();
		expect((await renew(session)).headers.getSetCookie()).toEqual([]);
		vi.useFakeTimers({ now: t0 + 2 * day });
		const res = await renew(session);
		expect(await res.text()).toBe("ok");
		const renewed = cookieFrom(res, "spanish_session");
		vi.setSystemTime(t0 + 31 * day);
		expect(await checkLogin(get("/", renewed), env())).toBeNull();
		expect((await renew(session)).headers.getSetCookie()).toEqual([]);
		expect((await renew("spanish_session=broken")).headers.getSetCookie()).toEqual([]);
	});

	it("sends a stale callback home when already logged in", async () => {
		const { session } = await finish();
		const stale = "/auth/callback?code=used&state=old";
		expect((await checkLogin(get(stale, session), env()))?.headers.get("Location")).toBe("/");
		expect((await checkLogin(get(stale), env()))?.status).toBe(400);
	});

	it("rejects tampered, expired, re-keyed and wrong-kind session cookies", async () => {
		const { session } = await finish();
		const [body, mac] = session.split("=")[1].split(".");
		const forged = Buffer.from(Buffer.from(body, "base64url").toString().replace("me@", "you@")).toString("base64url");
		expect(await checkLogin(get("/", `spanish_session=${forged}.${mac}`), env())).not.toBeNull();
		expect(await checkLogin(get("/", session), env({ SESSION_SECRET: "y".repeat(44) }))).not.toBeNull();
		const { cookie } = await start();
		expect(await checkLogin(get("/", cookie.replace("spanish_oauth", "spanish_session")), env())).not.toBeNull();
		vi.useFakeTimers({ now: Date.now() + 31 * 24 * 60 * 60 * 1000 });
		expect(await checkLogin(get("/", session), env())).not.toBeNull();
	});

	it("marks cookies Secure over HTTPS", async () => {
		const res = await checkLogin(new Request("https://app.example.com/auth/login"), env());
		expect(res?.headers.getSetCookie()[0]).toContain("; Secure");
	});
});
