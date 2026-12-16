import type { Route } from "./+types/api.transcribe";
import { LIMITS, type WithUsage } from "~/lib/domain";
import { BadRequest, handle } from "~/lib/http.server";
import { chatJson, toBase64 } from "~/lib/openrouter.server";
import { TRANSCRIBE_PROMPT, TRANSCRIBE_SCHEMA } from "~/lib/prompts.server";

/**
 * Learner speech to text. The browser sends 16 kHz mono WAV (converted client-side,
 * so iOS mp4 and Chrome webm recordings both work). Audio is never stored.
 */
export async function action({ request, context }: Route.ActionArgs) {
	const env = context.cloudflare.env;
	return handle(async (): Promise<WithUsage<{ transcript: string }>> => {
		if (request.method !== "POST") throw new BadRequest("POST only");
		const type = request.headers.get("Content-Type") ?? "";
		if (!type.startsWith("audio/wav")) throw new BadRequest("Expected audio/wav");
		const bytes = new Uint8Array(await request.arrayBuffer());
		if (bytes.length === 0) throw new BadRequest("Empty recording");
		if (bytes.length > LIMITS.maxAudioBytes) throw new BadRequest("Recording is too long");

		const { data, tokens } = await chatJson<{ transcript: string }>(env, {
			model: env.TRANSCRIBE_MODEL,
			messages: [
				{
					role: "user",
					content: [
						{ type: "text", text: TRANSCRIBE_PROMPT },
						{ type: "input_audio", input_audio: { data: toBase64(bytes), format: "wav" } },
					],
				},
			],
			schemaName: "transcript",
			schema: TRANSCRIBE_SCHEMA,
			maxTokens: 600,
			temperature: 0,
		});
		return { data: { transcript: (data.transcript ?? "").trim() }, tokens };
	});
}
