import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
	index("routes/home.tsx"),
	route("api/turn", "routes/api.turn.ts"),
	route("api/transcribe", "routes/api.transcribe.ts"),
	route("api/speak", "routes/api.speak.ts"),
	route("api/hint", "routes/api.hint.ts"),
	route("api/recap", "routes/api.recap.ts"),
	route("api/news", "routes/api.news.ts"),
	route("api/news-gloss", "routes/api.news-gloss.ts"),
] satisfies RouteConfig;
