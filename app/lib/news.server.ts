import type { HeadlineGlosses, NewsStory, WithUsage } from "./domain";
import { chatJson, UpstreamError } from "./openrouter.server";
import { HEADLINE_GLOSS_SCHEMA, headlineGlossPrompt } from "./prompts.server";

const FEED_URL = "https://feeds.bbci.co.uk/mundo/rss.xml";
const FEED_TTL_SECONDS = 15 * 60; // the feed's own <ttl>
const MAX_STORIES = 20;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(s: string): string {
	return s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (whole, hex, dec, name) => {
		if (name) return ENTITIES[name] ?? whole;
		const code = hex ? parseInt(hex, 16) : Number(dec);
		return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
	});
}

/** The plain text of the first <tag> in an RSS item. */
function field(item: string, tag: string): string {
	const raw = item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`))?.[1] ?? "";
	const cdata = raw.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
	return (cdata ? cdata[1] : decodeEntities(raw))
		.replace(/<[^>]*>/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

/** Reads stories out of an RSS feed. Workers have no XML parser, and the format is simple enough. */
export function parseFeed(xml: string): NewsStory[] {
	return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/g)]
		.map(([, item]) => ({
			title: field(item, "title").slice(0, 300),
			summary: field(item, "description").slice(0, 1000),
			link: field(item, "link"),
		}))
		.filter((s) => s.title && s.summary && s.link.startsWith("https://"))
		.slice(0, MAX_STORIES);
}

export async function fetchStories(): Promise<NewsStory[]> {
	let stories: NewsStory[] = [];
	try {
		const res = await fetch(FEED_URL, {
			signal: AbortSignal.timeout(8000),
			cf: { cacheTtl: FEED_TTL_SECONDS, cacheEverything: true },
		});
		if (res.ok) stories = parseFeed(await res.text());
		else console.error(`News feed returned ${res.status}`);
	} catch (err) {
		console.error("News feed failed", err);
	}
	if (stories.length === 0) throw new UpstreamError("Couldn't load the news. Try again in a moment.", 502);
	return stories;
}

/** Translates all the headlines in one request, and keeps the result as long as the feed itself. */
export async function glossHeadlines(
	env: Env,
	titles: string[],
	waitUntil: (work: Promise<unknown>) => void,
): Promise<WithUsage<HeadlineGlosses>> {
	const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(titles)));
	const id = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
	const key = `https://news-gloss.internal/${id}`;
	const cache = await caches.open("news-gloss");
	const cached = await cache.match(key);
	if (cached) return { data: (await cached.json()) as HeadlineGlosses, tokens: 0 };

	const { data, tokens } = await chatJson<{ headlines?: { n: number; en: string }[] }>(env, {
		model: env.CHAT_MODEL,
		messages: [{ role: "user", content: headlineGlossPrompt(titles) }],
		schemaName: "headline_gloss",
		schema: HEADLINE_GLOSS_SCHEMA,
		maxTokens: 4000,
		temperature: 0.2,
	});
	const glosses: HeadlineGlosses = {};
	for (const { n, en } of data.headlines ?? []) {
		if (titles[n] && en?.trim()) glosses[titles[n]] = en.trim();
	}
	if (titles.some((t) => !glosses[t])) {
		console.error("Some headlines were not translated");
		throw new UpstreamError("Couldn't translate the headlines.", 502);
	}
	const headers = { "Cache-Control": `max-age=${FEED_TTL_SECONDS}` };
	waitUntil(cache.put(key, Response.json(glosses, { headers })));
	return { data: glosses, tokens };
}
