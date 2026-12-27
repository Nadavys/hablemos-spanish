import type { Route } from "./+types/api.turn";
import { findTopic, type TutorReply, type WithUsage } from "~/lib/domain";
import { BadRequest, chatModel, handle, history, level, newsStory, readJson, replyLength } from "~/lib/http.server";
import { chatJson, type ChatMessage } from "~/lib/openrouter.server";
import { NEWS_OPENING_MESSAGE, OPENING_MESSAGE, TUTOR_SCHEMA, tutorSystemPrompt } from "~/lib/prompts.server";

/** One tutor turn. The browser sends the whole Conversation so far; the server keeps nothing. */
export async function action({ request, context }: Route.ActionArgs) {
	const env = context.cloudflare.env;
	return handle(async (): Promise<WithUsage<TutorReply>> => {
		const body = await readJson(request);
		const topic = findTopic(body.topicId);
		if (!topic) throw new BadRequest("Unknown topic");
		const story = newsStory(topic.id, body.story);
		const turns = history(body.history);
		if (turns.length > 0 && turns[turns.length - 1].role !== "learner") {
			throw new BadRequest("The last history item must be the learner's turn");
		}

		const messages: ChatMessage[] = [
			{
				role: "system",
				content: tutorSystemPrompt(topic, level(body.level), replyLength(body.replyLength), story),
			},
			// Always first, so the conversation starts with a user message. Without it Gemini
			// treats the Tutor's greeting as part of the Learner's first message.
			{ role: "user", content: story ? NEWS_OPENING_MESSAGE : OPENING_MESSAGE },
			...turns.map((t): ChatMessage => ({
				role: t.role === "tutor" ? "assistant" : "user",
				content: t.text,
			})),
		];

		const { data, tokens } = await chatJson<TutorReply>(env, {
			model: chatModel(body.model, env.CHAT_MODEL),
			messages,
			schemaName: "tutor_reply",
			schema: TUTOR_SCHEMA,
			maxTokens: 3000, // room for a full-length learner turn, its recast and the translation
		});
		if (!data.spanish?.trim()) throw new BadRequest("The tutor returned an empty reply. Try again.");
		return {
			data: {
				spanish: data.spanish.trim(),
				gloss: data.gloss ?? "",
				recast: turns.length === 0 ? "" : (data.recast ?? "").trim(),
				recastGloss: turns.length === 0 || !data.recast?.trim() ? "" : (data.recastGloss ?? "").trim(),
				errors: turns.length === 0 ? [] : (data.errors ?? []),
			},
			tokens,
		};
	});
}
