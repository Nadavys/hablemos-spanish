import type { Route } from "./+types/api.hint";
import type { Hint, WithUsage } from "~/lib/domain";
import { chatModel, handle, level, readJson, text } from "~/lib/http.server";
import { chatJson } from "~/lib/openrouter.server";
import { HINT_SCHEMA, hintPrompt } from "~/lib/prompts.server";

export async function action({ request, context }: Route.ActionArgs) {
	const env = context.cloudflare.env;
	return handle(async (): Promise<WithUsage<Hint>> => {
		const body = await readJson(request);
		const word = text(body.word, "word");
		const sentence = text(body.sentence, "sentence");
		return chatJson<Hint>(env, {
			model: chatModel(body.model, env.CHAT_MODEL),
			messages: [{ role: "user", content: hintPrompt(word, sentence, level(body.level)) }],
			schemaName: "hint",
			schema: HINT_SCHEMA,
			maxTokens: 400,
			temperature: 0.3,
		});
	});
}
