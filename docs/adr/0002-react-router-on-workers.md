# React Router v7 on Cloudflare Workers, not Next.js

The first spec said Next.js. On Cloudflare, Next.js runs through the OpenNext adapter, which lags behind Next.js releases and only partly supports some features. This app is one interactive screen plus a few API endpoints, with no SEO and no storage, so it uses none of the things Next.js is good at. React Router v7 in framework mode gives server rendering, React, and loaders and actions in the same Worker, and Cloudflare supports it natively through its Vite plugin, so `npm run dev` runs the real Workers runtime.

## Considered Options

- **Next.js via OpenNext**: familiar, but has the adapter risk above.
- **Vite single-page app + Hono**: simplest, but no server rendering, which was wanted.
- **HonoX / SvelteKit**: viable, but HonoX's client components aren't React and SvelteKit means leaving React.
