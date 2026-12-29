import type { HeadlineGlosses, Hint, HistoryItem, Level, NewsStory, Recap, ReplyLength, TopicId, TutorReply, WithUsage, ErrorNote } from "./domain";

/** The login ran out. Retrying can't work, so log in again; the Session and draft are kept in this tab. */
export function goToLogin(): void {
	window.location.assign("/auth/login");
}

async function call<T>(path: string, init: RequestInit): Promise<WithUsage<T>> {
	let res: Response;
	try {
		res = await fetch(path, init);
	} catch {
		throw new Error("Network error. Check your connection and try again.");
	}
	if (res.status === 401) {
		goToLogin();
		throw new Error("You're logged out. Taking you to the login page…");
	}
	const body = (await res.json().catch(() => null)) as (WithUsage<T> & { error?: string }) | null;
	if (!res.ok || !body || body.error) {
		throw new Error(body?.error ?? `Request failed (${res.status})`);
	}
	return body;
}

function postJson<T>(path: string, payload: unknown) {
	return call<T>(path, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(payload),
	});
}

/** The Learner's current choices, sent with each request. */
export interface TutorOptions {
	model: string | null;
	level: Level;
	replyLength: ReplyLength;
}

export const api = {
	news: () => call<NewsStory[]>("/api/news", {}),
	newsGloss: () => call<HeadlineGlosses>("/api/news-gloss", {}),
	turn: (
		{ model, level, replyLength }: TutorOptions,
		topicId: TopicId,
		history: HistoryItem[],
		story?: NewsStory,
	) =>
		postJson<TutorReply>("/api/turn", { model, level, replyLength, topicId, history, story }),
	transcribe: (wav: Blob) =>
		call<{ transcript: string }>("/api/transcribe", {
			method: "POST",
			headers: { "Content-Type": "audio/wav" },
			body: wav,
		}),
	hint: ({ model, level }: TutorOptions, word: string, sentence: string) =>
		postJson<Hint>("/api/hint", { model, level, word, sentence }),
	recap: (
		{ model, level }: TutorOptions,
		topicId: TopicId,
		history: HistoryItem[],
		errors: ErrorNote[],
		hintWords: string[],
	) =>
		postJson<Recap>("/api/recap", { model, level, topicId, history, errors, hintWords }),
};
