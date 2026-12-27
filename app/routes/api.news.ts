import { handle } from "~/lib/http.server";
import { fetchStories } from "~/lib/news.server";

/** Today's headlines, for the Learner to pick one to talk about. */
export async function loader() {
	return handle(async () => ({ data: await fetchStories(), tokens: 0 }));
}
