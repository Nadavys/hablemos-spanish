import {
	DEFAULT_LEVEL,
	DEFAULT_REPLY_LENGTH,
	findChatModel,
	findLevel,
	findReplyLength,
	LIMITS,
	NEWS_TOPIC,
	type HistoryItem,
	type Level,
	type NewsStory,
	type ReplyLength,
	type TopicId,
} from "./domain";
import { UpstreamError } from "./openrouter.server";

export class BadRequest extends Error {}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
	if (request.method !== "POST") throw new BadRequest("POST only");
	try {
		const body: unknown = await request.json();
		if (body && typeof body === "object" && !Array.isArray(body)) {
			return body as Record<string, unknown>;
		}
	} catch {
		// fall through
	}
	throw new BadRequest("Expected a JSON object");
}

export function text(value: unknown, field: string): string {
	if (typeof value !== "string" || value.trim() === "") {
		throw new BadRequest(`${field} must be a non-empty string`);
	}
	if (value.length > LIMITS.maxTextChars) throw new BadRequest(`${field} is too long`);
	return value.trim();
}

/** The model the Learner picked, or the default when they haven't picked one. */
export function chatModel(value: unknown, fallback: string): string {
	if (value === undefined || value === null || value === fallback) return fallback;
	const model = findChatModel(value);
	if (!model) throw new BadRequest("Unknown model");
	return model.id;
}

export function level(value: unknown): Level {
	if (value === undefined) return DEFAULT_LEVEL;
	const found = findLevel(value);
	if (!found) throw new BadRequest("Unknown level");
	return found;
}

export function replyLength(value: unknown): ReplyLength {
	if (value === undefined) return DEFAULT_REPLY_LENGTH;
	const found = findReplyLength(value);
	if (!found) throw new BadRequest("Unknown reply length");
	return found;
}

/** The story a news Session is about. Other Topics have none. */
export function newsStory(topicId: TopicId, value: unknown): NewsStory | undefined {
	if (topicId !== NEWS_TOPIC.id) return undefined;
	const story = value as Partial<NewsStory> | null | undefined;
	return {
		title: text(story?.title, "story.title"),
		summary: text(story?.summary, "story.summary"),
		link: text(story?.link, "story.link"),
	};
}

export function history(value: unknown): HistoryItem[] {
	if (!Array.isArray(value)) throw new BadRequest("history must be an array");
	if (value.length > LIMITS.maxHistoryItems) {
		throw new BadRequest("This session is too long. Finish it and start a new one.");
	}
	return value.map((item, i) => {
		const role = (item as HistoryItem | null)?.role;
		if (role !== "tutor" && role !== "learner") throw new BadRequest(`history[${i}].role is invalid`);
		return { role, text: text((item as HistoryItem).text, `history[${i}].text`) };
	});
}

/** Sends the result as JSON (or as is, if it's a Response) and turns thrown errors into JSON the client can show. */
export async function handle(fn: () => Promise<unknown>): Promise<Response> {
	try {
		const result = await fn();
		return result instanceof Response ? result : Response.json(result);
	} catch (err) {
		if (err instanceof BadRequest) return Response.json({ error: err.message }, { status: 400 });
		if (err instanceof UpstreamError) {
			return Response.json({ error: err.message }, { status: err.status });
		}
		console.error(err);
		return Response.json({ error: "Something went wrong" }, { status: 500 });
	}
}
