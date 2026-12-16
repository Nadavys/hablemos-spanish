import { reactRouter } from "@react-router/dev/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import basicSsl from "@vitejs/plugin-basic-ssl";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

// `npm run dev:phone` serves over HTTPS on your local network, because phones only
// allow microphone access on secure origins. The certificate is self-signed.
const lanHttps = process.env.LAN_HTTPS === "1";

export default defineConfig({
	plugins: [
		cloudflare({ viteEnvironment: { name: "ssr" } }),
		tailwindcss(),
		reactRouter(),
		tsconfigPaths(),
		...(lanHttps ? [basicSsl()] : []),
	],
	server: lanHttps ? { host: true } : undefined,
});
