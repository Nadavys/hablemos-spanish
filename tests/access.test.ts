import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { checkAccess } from "../workers/access";

const TEAM = "myteam.cloudflareaccess.com";
const AUD = "aud-123";
let keys: CryptoKeyPair;
let jwk: JsonWebKey & { kid: string };

beforeAll(async () => {
	keys = (await crypto.subtle.generateKey(
		{ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
		true,
		["sign", "verify"],
	)) as CryptoKeyPair;
	jwk = { ...(await crypto.subtle.exportKey("jwk", keys.publicKey)), kid: "k1" };
});

afterEach(() => vi.unstubAllGlobals());

function b64url(data: string | Uint8Array): string {
	const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
	return Buffer.from(bytes).toString("base64url");
}

async function token(payload: Record<string, unknown>, kid = "k1"): Promise<string> {
	const head = b64url(JSON.stringify({ alg: "RS256", kid }));
	const body = b64url(JSON.stringify(payload));
	const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keys.privateKey, new TextEncoder().encode(`${head}.${body}`));
	return `${head}.${body}.${b64url(new Uint8Array(sig))}`;
}

function env(overrides: Partial<Record<string, string>> = {}): Env {
	return { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ALLOWED_EMAILS: "me@example.com", ...overrides } as unknown as Env;
}

function request(jwt?: string): Request {
	return new Request("https://app.example.com/", { headers: jwt ? { "Cf-Access-Jwt-Assertion": jwt } : {} });
}

const now = () => Math.floor(Date.now() / 1000);
const valid = () => ({ aud: [AUD], iss: `https://${TEAM}`, exp: now() + 600, email: "Me@Example.com" });

function stubCerts() {
	vi.stubGlobal("fetch", vi.fn(async () => Response.json({ keys: [jwk] })));
}

describe("checkAccess", () => {
	it("fails closed when Access is not configured", async () => {
		const res = await checkAccess(request(), env({ ACCESS_AUD: "" }));
		expect(res?.status).toBe(503);
	});

	it("rejects requests without a token", async () => {
		expect((await checkAccess(request(), env()))?.status).toBe(403);
	});

	it("lets an allowlisted, correctly signed token through", async () => {
		stubCerts();
		expect(await checkAccess(request(await token(valid())), env())).toBeNull();
	});

	it("rejects an email that is not on the allowlist", async () => {
		stubCerts();
		const jwt = await token({ ...valid(), email: "someone@else.com" });
		expect((await checkAccess(request(jwt), env()))?.status).toBe(403);
	});

	it("rejects the wrong audience, issuer or an expired token", async () => {
		stubCerts();
		for (const bad of [{ aud: ["other"] }, { iss: "https://evil.cloudflareaccess.com" }, { exp: now() - 10 }]) {
			const jwt = await token({ ...valid(), ...bad });
			expect((await checkAccess(request(jwt), env()))?.status).toBe(403);
		}
	});

	it("rejects a tampered payload", async () => {
		stubCerts();
		const [h, , s] = (await token(valid())).split(".");
		const forged = `${h}.${b64url(JSON.stringify({ ...valid(), email: "me@example.com", extra: 1 }))}.${s}`;
		expect((await checkAccess(request(forged), env()))?.status).toBe(403);
	});

	it("rejects an unknown signing key", async () => {
		stubCerts();
		expect((await checkAccess(request(await token(valid(), "nope")), env()))?.status).toBe(403);
	});
});
