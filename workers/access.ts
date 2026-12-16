// Cloudflare Access gate (see docs/adr/0001-cloudflare-access-for-login.md).
//
// Access does the Google login in front of the Worker. This check is defence in depth:
// it verifies the signed Access JWT on every request, so the app stays closed even if
// it is reached by a URL Access does not cover (such as *.workers.dev), and it fails
// closed when the Access settings are missing.

interface AccessJwk extends JsonWebKey {
	kid: string;
}

interface JwtPayload {
	aud?: string | string[];
	iss?: string;
	exp?: number;
	nbf?: number;
	email?: string;
}

const CERTS_TTL_MS = 60 * 60 * 1000;
let certs: { keys: AccessJwk[]; fetchedAt: number; team: string } | null = null;

export async function checkAccess(request: Request, env: Env): Promise<Response | null> {
	const team = env.ACCESS_TEAM_DOMAIN.replace(/^https?:\/\//, "").replace(/\/+$/, "");
	const aud = env.ACCESS_AUD.trim();
	const allowed = (env.ALLOWED_EMAILS ?? "").split(",")
		.map((e) => e.trim().toLowerCase())
		.filter(Boolean);
	if (!team || !aud || allowed.length === 0) {
		return new Response(
			"Access is not configured. Set ACCESS_TEAM_DOMAIN, ACCESS_AUD and ALLOWED_EMAILS.",
			{ status: 503 },
		);
	}

	const token = request.headers.get("Cf-Access-Jwt-Assertion");
	if (!token) return forbidden();

	const payload = await verify(token, team, aud).catch((err) => {
		console.error("Access JWT verification failed", err);
		return null;
	});
	const email = payload?.email?.toLowerCase();
	if (!email || !allowed.includes(email)) return forbidden();
	return null;
}

function forbidden(): Response {
	return new Response("Forbidden", { status: 403 });
}

async function verify(token: string, team: string, aud: string): Promise<JwtPayload | null> {
	const parts = token.split(".");
	if (parts.length !== 3) return null;
	const [rawHeader, rawPayload, rawSignature] = parts;
	const header = JSON.parse(decodeText(rawHeader)) as { kid?: string; alg?: string };
	if (header.alg !== "RS256" || !header.kid) return null;

	const jwk = await findKey(team, header.kid);
	if (!jwk) return null;
	const key = await crypto.subtle.importKey(
		"jwk",
		jwk,
		{ name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
		false,
		["verify"],
	);
	const valid = await crypto.subtle.verify(
		"RSASSA-PKCS1-v1_5",
		key,
		base64UrlBytes(rawSignature),
		new TextEncoder().encode(`${rawHeader}.${rawPayload}`),
	);
	if (!valid) return null;

	const payload = JSON.parse(decodeText(rawPayload)) as JwtPayload;
	const now = Math.floor(Date.now() / 1000);
	const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
	if (!audiences.includes(aud)) return null;
	if (payload.iss !== `https://${team}`) return null;
	if (typeof payload.exp !== "number" || payload.exp < now) return null;
	if (typeof payload.nbf === "number" && payload.nbf > now + 60) return null;
	return payload;
}

async function findKey(team: string, kid: string): Promise<AccessJwk | undefined> {
	const fresh = certs && certs.team === team && Date.now() - certs.fetchedAt < CERTS_TTL_MS;
	let key = fresh ? certs?.keys.find((k) => k.kid === kid) : undefined;
	if (key) return key;

	// Unknown kid or stale cache: Access may have rotated its keys.
	const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
	if (!res.ok) throw new Error(`Fetching Access certs failed: ${res.status}`);
	const body = (await res.json()) as { keys: AccessJwk[] };
	certs = { keys: body.keys, fetchedAt: Date.now(), team };
	key = certs.keys.find((k) => k.kid === kid);
	return key;
}

function base64UrlBytes(input: string): Uint8Array<ArrayBuffer> {
	const b64 = input.replace(/-/g, "+").replace(/_/g, "/");
	const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
	const binary = atob(padded);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return bytes;
}

function decodeText(input: string): string {
	return new TextDecoder().decode(base64UrlBytes(input));
}
