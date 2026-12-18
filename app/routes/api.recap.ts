import type { Route } from "./+types/api.recap";
import { findTopic, type ErrorNote, type Recap, type WithUsage } from "~/lib/domain";
import { BadRequest, chatModel, handle, history, level, readJson } from "~/lib/http.server";
import { chatJson } from "~/lib/openrouter.server";
import { recapPrompt, recapSchema } from "~/lib/prompts.server";

export async function action({ request, context }: Route.ActionArgs) {
	const env = context.cloudflare.env;
	return handle(async (): Promise<WithUsage<Recap>> => {
		const body = await readJson(request);
		const topic = findTopic(body.topicId);
		if (!topic) throw new BadRequest("Unknown topic");
		const turns = history(body.history);
		if (turns.length < 2) throw new BadRequest("Talk a little first, then finish the session.");

		const errors = Array.isArray(body.errors) ? (body.errors as ErrorNote[]).slice(0, 100) : [];
		const hintWords = Array.isArray(body.hintWords)
			? body.hintWords.filter((w): w is string => typeof w === "string").slice(0, 30)
			: [];
		const transcript = turns
			.map((t) => `${t.role === "tutor" ? "Tutor" : "Learner"}: ${t.text}`)
			.join("\n");

		return chatJson<Recap>(env, {
			model: chatModel(body.model, env.CHAT_MODEL),
			messages: [
				{
					role: "user",
					content: recapPrompt(topic, transcript, JSON.stringify(errors), hintWords, level(body.level)),
				},
			],
			schemaName: "recap",
			schema: recapSchema(topic.id),
			maxTokens: 2000,
			temperature: 0.4,
		});
	});
}
