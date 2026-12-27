import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Settings } from "~/lib/settings";

const opts = { voice: "v", rate: 1 } as Settings;

class FakeAudio extends EventTarget {
	src = "";
	paused = true;
	play() {
		this.paused = false;
		return Promise.resolve();
	}
	pause() {
		this.paused = true;
	}
	emit(event: string) {
		this.dispatchEvent(new Event(event));
	}
}

let audio: FakeAudio;
let respond: (res: Response) => void;
let speech: typeof import("~/lib/speech");

const settle = () => new Promise((r) => setTimeout(r, 5));

beforeEach(async () => {
	vi.resetModules();
	audio = new FakeAudio();
	vi.stubGlobal("Audio", function () {
		return audio;
	});
	vi.stubGlobal("fetch", () => new Promise<Response>((r) => (respond = r)));
	speech = await import("~/lib/speech");
});
afterEach(() => vi.unstubAllGlobals());

describe("speech phase", () => {
	it("loads until sound comes out, buffers, then ends", async () => {
		speech.speak("hola", opts);
		audio.emit("playing"); // the unlocking silence, not speech
		expect(speech.speechPhase("hola")).toBe("loading");
		respond(new Response("mp3"));
		await settle();
		expect(speech.speechPhase("hola")).toBe("loading");
		audio.emit("playing");
		expect(speech.speechPhase("hola")).toBe("playing");
		expect(speech.speechPhase("adiós")).toBeNull();
		audio.emit("waiting");
		expect(speech.speechPhase("hola")).toBe("loading");
		audio.emit("playing");
		audio.paused = true;
		audio.emit("ended");
		expect(speech.speechPhase("hola")).toBeNull();
	});

	it("cancels on a second tap and ignores late events", async () => {
		speech.toggleSpeech("hola", opts);
		speech.toggleSpeech("hola", opts);
		expect(speech.speechPhase("hola")).toBeNull();
		respond(new Response("mp3"));
		await settle();
		audio.emit("playing");
		expect(speech.speechPhase("hola")).toBeNull();
	});

	it("keeps loading the new text when the old one's pause arrives late", async () => {
		speech.speak("uno", opts);
		respond(new Response("mp3"));
		await settle();
		audio.emit("playing");
		speech.speak("dos", opts);
		audio.pause();
		audio.emit("pause");
		expect(speech.speechPhase("uno")).toBeNull();
		expect(speech.speechPhase("dos")).toBe("loading");
	});

	it("goes idle when the request fails and there is no built-in voice", async () => {
		vi.spyOn(console, "warn").mockImplementation(() => {});
		speech.speak("hola", opts);
		respond(new Response("no", { status: 502 }));
		await settle();
		expect(speech.speechPhase("hola")).toBeNull();
	});
});
