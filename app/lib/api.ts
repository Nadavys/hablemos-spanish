import type { Hint, HistoryItem, Recap, TopicId, TutorReply, WithUsage, ErrorNote } from "./domain";

async function call<T>(path: string, init: RequestInit): Promise<WithUsage<T>> {
	let res: Response;
	try {
		res = await fetch(path, init);
	} catch {
		throw new Error("Network error. Check your connection and try again.");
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

export const api = {
	turn: (model: string | null, topicId: TopicId, history: HistoryItem[]) =>
		postJson<TutorReply>("/api/turn", { model, topicId, history }),
	transcribe: (wav: Blob) =>
		call<{ transcript: string }>("/api/transcribe", {
			method: "POST",
			headers: { "Content-Type": "audio/wav" },
			body: wav,
		}),
	hint: (model: string | null, word: string, sentence: string) =>
		postJson<Hint>("/api/hint", { model, word, sentence }),
	recap: (
		model: string | null,
		topicId: TopicId,
		history: HistoryItem[],
		errors: ErrorNote[],
		hintWords: string[],
	) =>
		postJson<Recap>("/api/recap", { model, topicId, history, errors, hintWords }),
};
