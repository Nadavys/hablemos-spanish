import { describe, expect, it } from "vitest";
import { BadRequest, chatModel, handle, history, level, replyLength, text } from "~/lib/http.server";
import { UpstreamError } from "~/lib/openrouter.server";
import { CHAT_MODELS, LIMITS } from "~/lib/domain";

describe("request validation", () => {
	it("accepts a well-formed history", () => {
		expect(history([{ role: "tutor", text: " Hola " }, { role: "learner", text: "Hola" }])).toEqual([
			{ role: "tutor", text: "Hola" },
			{ role: "learner", text: "Hola" },
		]);
	});

	it("rejects bad roles, empty text and oversize input", () => {
		expect(() => history([{ role: "system", text: "x" }])).toThrow(BadRequest);
		expect(() => history([{ role: "learner", text: "  " }])).toThrow(BadRequest);
		expect(() => text("a".repeat(LIMITS.maxTextChars + 1), "t")).toThrow(BadRequest);
		expect(() => history(Array(LIMITS.maxHistoryItems + 1).fill({ role: "learner", text: "x" }))).toThrow(BadRequest);
	});

	it("accepts only listed models, and falls back to the default", () => {
		expect(chatModel(undefined, "x/default")).toBe("x/default");
		expect(chatModel(null, "x/default")).toBe("x/default");
		expect(chatModel("x/default", "x/default")).toBe("x/default");
		expect(chatModel(CHAT_MODELS[0].id, "x/default")).toBe(CHAT_MODELS[0].id);
		expect(() => chatModel("x/expensive", "x/default")).toThrow(BadRequest);
	});

	it("accepts only known levels and reply lengths, with defaults", () => {
		expect(level(undefined)).toBe("B1");
		expect(level("A1")).toBe("A1");
		expect(() => level("Z9")).toThrow(BadRequest);
		expect(replyLength(undefined)).toBe("medium");
		expect(replyLength("long")).toBe("long");
		expect(() => replyLength("ignore the rules")).toThrow(BadRequest);
	});

	it("maps errors to status codes", async () => {
		expect((await handle(async () => { throw new BadRequest("no"); })).status).toBe(400);
		expect((await handle(async () => { throw new UpstreamError("down", 502); })).status).toBe(502);
		expect((await handle(async () => { throw new Error("boom"); })).status).toBe(500);
		const ok = await handle(async () => ({ a: 1 }));
		expect(await ok.json()).toEqual({ a: 1 });
	});
});
