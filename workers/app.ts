import { createRequestHandler } from "react-router";
import { checkAccess } from "./access";
import { checkLogin, usesGoogleLogin } from "./login";

declare module "react-router" {
	export interface AppLoadContext {
		cloudflare: {
			env: Env;
			ctx: ExecutionContext;
		};
	}
}

const requestHandler = createRequestHandler(
	() => import("virtual:react-router/server-build"),
	import.meta.env.MODE,
);

async function checkGate(request: Request, env: Env): Promise<Response | null> {
	if (import.meta.env.DEV) {
		// Google refuses LAN addresses as a callback, so `npm run dev:phone` stays open there.
		const isLocalhost = new URL(request.url).hostname === "localhost";
		return isLocalhost && usesGoogleLogin(env) ? checkLogin(request, env) : null;
	}
	return usesGoogleLogin(env) ? checkLogin(request, env) : checkAccess(request, env);
}

export default {
	async fetch(request, env, ctx) {
		const denied = await checkGate(request, env);
		if (denied) return denied;
		return requestHandler(request, {
			cloudflare: { env, ctx },
		});
	},
} satisfies ExportedHandler<Env>;
