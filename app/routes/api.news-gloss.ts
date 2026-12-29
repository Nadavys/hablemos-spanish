import type { Route } from "./+types/api.news-gloss";
import { handle } from "~/lib/http.server";
import { fetchStories, glossHeadlines } from "~/lib/news.server";

/** Today's headlines in English. Separate from api.news so the Spanish never waits for the model. */
export async function loader({ context }: Route.LoaderArgs) {
	const { env, ctx } = context.cloudflare;
	return handle(async () => {
		const titles = (await fetchStories()).map((s) => s.title);
		return glossHeadlines(env, titles, (work) => ctx.waitUntil(work));
	});
}
