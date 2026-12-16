// Thin OpenRouter client. Runs only in the Worker: the API key never reaches the browser.

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
const SPEECH_ENDPOINT = "https://openrouter.ai/api/v1/audio/speech";

type ContentPart =
	| { type: "text"; text: string }
	| { type: "input_audio"; input_audio: { data: string; format: "wav" } };

export interface ChatMessage {
	role: "system" | "user" | "assistant";
	content: string | ContentPart[];
}

export class UpstreamError extends Error {
	constructor(
		message: string,
		readonly status: number,
	) {
		super(message);
	}
}

interface ChatJsonOptions {
	model: string;
	messages: ChatMessage[];
	schemaName: string;
	schema: Record<string, unknown>;
	maxTokens: number;
	temperature?: number;
}

export async function chatJson<T>(
	env: Env,
	opts: ChatJsonOptions,
): Promise<{ data: T; tokens: number }> {
	if (!env.OPENROUTER_API_KEY) {
		throw new UpstreamError("OPENROUTER_API_KEY is not set", 500);
	}

	const res = await fetch(ENDPOINT, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
			"Content-Type": "application/json",
			"X-Title": "Spanish Speaker",
		},
		body: JSON.stringify({
			model: opts.model,
			messages: opts.messages,
			max_tokens: opts.maxTokens,
			temperature: opts.temperature ?? 0.7,
			reasoning: { effort: "low", exclude: true },
			response_format: {
				type: "json_schema",
				json_schema: { name: opts.schemaName, strict: true, schema: opts.schema },
			},
		}),
	});

	if (!res.ok) {
		const detail = await res.text().catch(() => "");
		console.error("OpenRouter error", res.status, detail.slice(0, 500));
		throw new UpstreamError(`The language model returned ${res.status}`, 502);
	}

	const body = (await res.json()) as {
		choices?: { message?: { content?: string | null } }[];
		usage?: { total_tokens?: number };
		error?: { message?: string };
	};
	if (body.error) {
		console.error("OpenRouter error body", body.error);
		throw new UpstreamError(body.error.message ?? "Language model error", 502);
	}

	const content = body.choices?.[0]?.message?.content ?? "";
	return { data: parseJson<T>(content), tokens: body.usage?.total_tokens ?? 0 };
}

/** Spoken audio as an MP3 stream, passed on as it arrives so playback can start early. */
export async function speechStream(
	env: Env,
	opts: { model: string; voice: string; input: string },
): Promise<ReadableStream<Uint8Array>> {
	if (!env.OPENROUTER_API_KEY) {
		throw new UpstreamError("OPENROUTER_API_KEY is not set", 500);
	}
	const res = await fetch(SPEECH_ENDPOINT, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
			"Content-Type": "application/json",
			"X-Title": "Spanish Speaker",
		},
		body: JSON.stringify({ ...opts, response_format: "mp3" }),
	});
	if (!res.ok || !res.body || !res.headers.get("Content-Type")?.startsWith("audio/")) {
		const detail = await res.text().catch(() => "");
		console.error("OpenRouter speech error", res.status, detail.slice(0, 500));
		throw new UpstreamError(`The speech model returned ${res.status}`, 502);
	}
	return res.body;
}

function parseJson<T>(content: string): T {
	const trimmed = content
		.trim()
		.replace(/^```(?:json)?\s*/i, "")
		.replace(/```$/, "")
		.trim();
	try {
		return JSON.parse(trimmed) as T;
	} catch {
		console.error("Unparseable model output", content.slice(0, 500));
		throw new UpstreamError("The language model returned malformed output", 502);
	}
}

/** Base64 for binary data, chunked so large buffers don't overflow the call stack. */
export function toBase64(bytes: Uint8Array): string {
	let binary = "";
	const chunk = 0x8000;
	for (let i = 0; i < bytes.length; i += chunk) {
		binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
	}
	return btoa(binary);
}
