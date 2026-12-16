import { describe, expect, it } from "vitest";
import { allErrors, newSession, recapAsText, toHistory, type Session } from "~/lib/session";
import { toBase64 } from "~/lib/openrouter.server";

const session: Session = {
	...newSession("food"),
	turns: [
		{ id: "1", role: "tutor", text: "¡Hola! ¿Qué comiste ayer?", gloss: "Hi! What did you eat yesterday?" },
		{
			id: "2",
			role: "learner",
			text: "Yo como pizza",
			input: "voice",
			recast: "Yo comí pizza",
			errors: [{ category: "verb_tense", original: "como", corrected: "comí", explanation: "Past action: preterite." }],
		},
	],
	recap: {
		summary: "Nice chat.",
		newWords: [{ es: "la receta", en: "recipe" }],
		mistakes: [{ category: "verb_tense", pattern: "Present for past", example: "como → comí", tip: "Ayer = preterite." }],
		nextTopicId: "travel",
		nextTopicReason: "Practise the past tense with trips.",
	},
};

describe("session helpers", () => {
	it("builds history and collects errors", () => {
		expect(toHistory(session)).toEqual([
			{ role: "tutor", text: "¡Hola! ¿Qué comiste ayer?" },
			{ role: "learner", text: "Yo como pizza" },
		]);
		expect(allErrors(session)).toHaveLength(1);
	});

	it("formats the recap as plain text", () => {
		const out = recapAsText(session, "Comida", "Viajes");
		expect(out).toContain("- la receta: recipe");
		expect(out).toContain("como → comí");
		expect(out).toContain("Next topic: Viajes.");
	});

	it("base64-encodes large buffers without overflowing", () => {
		const bytes = new Uint8Array(300_000).map((_, i) => i % 256);
		expect(Buffer.from(toBase64(bytes), "base64").equals(Buffer.from(bytes))).toBe(true);
	});
});
