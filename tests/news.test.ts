import { afterEach, describe, expect, it, vi } from "vitest";
import { findTopic } from "~/lib/domain";
import { BadRequest, newsStory } from "~/lib/http.server";
import { fetchStories, glossHeadlines, parseFeed } from "~/lib/news.server";
import { tutorSystemPrompt } from "~/lib/prompts.server";

const item = (title: string, description: string, link = "https://www.bbc.com/mundo/a?x=1&amp;y=2") =>
	`<item><title>${title}</title><description>${description}</description><link>${link}</link></item>`;
const story = { title: "Un titular", summary: "Un resumen.", link: "https://example.com/a" };

afterEach(() => vi.unstubAllGlobals());

describe("news feed", () => {
	it("reads CDATA and escaped text, ignoring the channel's own title", () => {
		const xml = `<rss><channel><title>BBC Mundo</title>${item('<![CDATA["Hola" & adiós]]>', "Uno &amp; <b>dos</b> &#241;")}</channel></rss>`;
		expect(parseFeed(xml)).toEqual([
			{ title: '"Hola" & adiós', summary: "Uno & dos ñ", link: "https://www.bbc.com/mundo/a?x=1&y=2" },
		]);
	});

	it("skips incomplete stories and unsafe links, and caps the list", () => {
		expect(parseFeed(item("a", "") + item("", "b") + item("a", "b", "javascript:alert(1)"))).toEqual([]);
		expect(parseFeed(item("a", "b").repeat(50))).toHaveLength(20);
		expect(parseFeed("not xml")).toEqual([]);
	});

	it("reports a failed or empty feed", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.stubGlobal("fetch", async () => new Response("no", { status: 503 }));
		await expect(fetchStories()).rejects.toMatchObject({ status: 502 });
		vi.stubGlobal("fetch", async () => new Response("<rss/>"));
		await expect(fetchStories()).rejects.toMatchObject({ status: 502 });
	});
});

describe("headline translations", () => {
	const env = { OPENROUTER_API_KEY: "k", CHAT_MODEL: "m" } as unknown as Env;

	function stubModel(headlines: { n: number; en: string }[]) {
		const store = new Map<string, Response>();
		const put = vi.fn(async (key: string, res: Response) => void store.set(key, res));
		const cache = { match: async (key: string) => store.get(key)?.clone(), put };
		vi.stubGlobal("caches", { open: async () => cache });
		const model = vi.fn(async () =>
			Response.json({
				choices: [{ message: { content: JSON.stringify({ headlines }) } }],
				usage: { total_tokens: 9 },
			}),
		);
		vi.stubGlobal("fetch", model);
		return { model, put };
	}

	it("matches by number and translates the same list only once", async () => {
		const { model } = stubModel([{ n: 1, en: "Two" }, { n: 0, en: "One" }]);
		const work: Promise<unknown>[] = [];
		const gloss = () => glossHeadlines(env, ["Uno", "Dos"], (w) => work.push(w));
		expect(await gloss()).toEqual({ data: { Uno: "One", Dos: "Two" }, tokens: 9 });
		await Promise.all(work);
		expect(await gloss()).toEqual({ data: { Uno: "One", Dos: "Two" }, tokens: 0 });
		expect(model).toHaveBeenCalledTimes(1);
	});

	it("reports an incomplete translation and does not keep it", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const { put } = stubModel([{ n: 0, en: "One" }]);
		await expect(glossHeadlines(env, ["Uno", "Dos"], () => {})).rejects.toMatchObject({ status: 502 });
		expect(put).not.toHaveBeenCalled();
	});
});

describe("news sessions", () => {
	it("needs a story for the news topic only", () => {
		expect(newsStory("food", undefined)).toBeUndefined();
		expect(newsStory("news", story)).toEqual(story);
		for (const bad of [undefined, null, {}, { title: "x" }]) expect(() => newsStory("news", bad)).toThrow(BadRequest);
	});

	it("puts the story in the prompt and leaves other topics alone", () => {
		const news = tutorSystemPrompt(findTopic("news")!, "B1", "medium", story);
		expect(news).toContain("You are Carmen");
		expect(news).toContain("Un resumen.");
		const food = tutorSystemPrompt(findTopic("food")!, "B1", "medium");
		expect(food).toContain("You are Lucía");
		expect(food).toContain("brief warm-up");
	});
});
