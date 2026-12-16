import type { Route } from "./+types/api.speak";
import { findTutorVoice, SPEECH_MODEL } from "~/lib/domain";
import { BadRequest, handle, readJson, text } from "~/lib/http.server";
import { speechStream } from "~/lib/openrouter.server";

/** Spanish text to speech in one of the Tutor voices. Streams MP3; nothing is stored. */
export async function action({ request, context }: Route.ActionArgs) {
	return handle(async () => {
		const body = await readJson(request);
		const voice = findTutorVoice(body.voice);
		if (!voice) throw new BadRequest("Unknown voice");
		const audio = await speechStream(context.cloudflare.env, {
			model: SPEECH_MODEL,
			voice: voice.id,
			input: text(body.text, "text"),
		});
		return new Response(audio, {
			headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" },
		});
	});
}
