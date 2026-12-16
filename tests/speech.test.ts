import { afterEach, describe, expect, it, vi } from "vitest";
import { handle } from "~/lib/http.server";
import { speechStream, UpstreamError } from "~/lib/openrouter.server";
import { voiceScore } from "~/lib/speech";

const env = { OPENROUTER_API_KEY: "test" } as Env;
const opts = { model: "m", voice: "v", input: "Hola" };

afterEach(() => vi.unstubAllGlobals());

describe("speech", () => {
	it("prefers natural built-in voices and puts robotic ones last", () => {
		const names = ["Eddy (Spanish (Spain))", "Mónica", "Google español"];
		expect(names.sort((a, b) => voiceScore(b) - voiceScore(a))).toEqual([
			"Google español",
			"Mónica",
			"Eddy (Spanish (Spain))",
		]);
	});

	it("passes audio through handle() untouched", async () => {
		vi.stubGlobal("fetch", async () => new Response("mp3", { headers: { "Content-Type": "audio/mpeg" } }));
		const res = await handle(async () => new Response(await speechStream(env, opts)));
		expect(await res.text()).toBe("mp3");
	});

	it("rejects upstream errors and non-audio replies", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.stubGlobal("fetch", async () => new Response("no", { status: 402 }));
		await expect(speechStream(env, opts)).rejects.toThrow(UpstreamError);
		vi.stubGlobal("fetch", async () => Response.json({ error: "no" }));
		await expect(speechStream(env, opts)).rejects.toThrow(UpstreamError);
	});
});
