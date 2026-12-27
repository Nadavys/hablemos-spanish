// End-to-end smoke test against a running local server (`npm run dev` in another terminal).
// Uses the real OpenRouter key from .env, so each run costs a fraction of a cent.
//
//   npm run smoke                       # against http://localhost:5173
//   BASE_URL=https://... npm run smoke  # against another local URL
//   SMOKE_COOKIE='spanish_session=...'  # needed when Google login is on

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:5173";
const AUTH = process.env.SMOKE_COOKIE ? { Cookie: process.env.SMOKE_COOKIE } : {};
let tokens = 0;
let failures = 0;

async function post(path, body, headers = { "Content-Type": "application/json" }) {
	const started = Date.now();
	const res = await fetch(BASE + path, {
		method: "POST",
		headers: { ...headers, ...AUTH },
		body: headers["Content-Type"] === "application/json" ? JSON.stringify(body) : body,
	});
	const json = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(`${path} → ${res.status}: ${json.error ?? "no body"}`);
	tokens += json.tokens ?? 0;
	return { ...json, ms: Date.now() - started };
}

async function step(name, fn) {
	process.stdout.write(`• ${name} … `);
	try {
		const note = await fn();
		console.log(`ok${note ? `  ${note}` : ""}`);
	} catch (err) {
		failures++;
		console.log(`FAILED\n    ${err.message}`);
	}
}

function assert(cond, message) {
	if (!cond) throw new Error(message);
}

const history = [];

await step("tutor opens the conversation", async () => {
	const { data, ms } = await post("/api/turn", { topicId: "food", history: [] });
	assert(data.spanish && data.gloss, "missing spanish or gloss");
	history.push({ role: "tutor", text: data.spanish });
	return `${ms}ms\n    ES: ${data.spanish}\n    EN: ${data.gloss}`;
});

await step("tutor opens on a typed topic", async () => {
	const { data, ms } = await post("/api/turn", { topicId: "custom:my dog Toby", history: [] });
	assert(data.spanish, "missing spanish");
	return `${ms}ms\n    ES: ${data.spanish}`;
});

await step("news tutor talks about a current headline", async () => {
	const res = await fetch(`${BASE}/api/news`, { headers: AUTH });
	assert(res.ok, `/api/news → ${res.status}`);
	const story = (await res.json()).data[0];
	const ask = (h) => post("/api/turn", { topicId: "news", story, history: h });
	const opening = (await ask([])).data.spanish;
	const more = (
		await ask([
			{ role: "tutor", text: opening },
			{ role: "learner", text: "¿Quién escribió el artículo y qué pasó después?" },
		])
	).data.spanish;
	assert(opening && more, "missing spanish");
	return `\n    headline: ${story.title}\n    ES: ${opening}\n    asked for more: ${more}`;
});

await step("tutor recasts a learner mistake", async () => {
	history.push({ role: "learner", text: "Ayer yo como una pizza muy bueno con mi amigos." });
	const { data, ms } = await post("/api/turn", { topicId: "food", history });
	assert(data.spanish, "missing reply");
	assert(data.errors.length > 0, "expected the tutor to flag at least one mistake");
	assert(!data.recast.includes("Hola") && !data.recast.includes("?"), `recast includes the tutor's words: ${data.recast}`);
	history.push({ role: "tutor", text: data.spanish });
	return `${ms}ms\n    ES: ${data.spanish}\n    recast: ${data.recast}\n    errors: ${data.errors
		.map((e) => `${e.category}: ${e.original} → ${e.corrected}`)
		.join("; ")}`;
});

await step("corrected form comes with its English", async () => {
	const h = [...history, { role: "learner", text: "Ayer compré jabón para poner en el bocadillo." }];
	const { data, ms } = await post("/api/turn", { topicId: "food", history: h });
	assert(data.recast && data.recastGloss, "expected a recast with its English");
	assert(!/soap/i.test(data.recastGloss), `recast English still has the wrong word: ${data.recastGloss}`);
	return `${ms}ms\n    recast: ${data.recast} (${data.recastGloss})`;
});

await step("learner asks in English, tutor stays in Spanish", async () => {
	const h = [...history, { role: "learner", text: "how do you say deadline?" }];
	const { data, ms } = await post("/api/turn", { topicId: "food", history: h });
	return `${ms}ms\n    ES: ${data.spanish}`;
});

await step("level and reply length change mid-conversation", async () => {
	const h = [...history, { role: "learner", text: "Me gusta mucho cocinar. ¿Y a ti?" }];
	const ask = (level, replyLength) => post("/api/turn", { topicId: "food", history: h, level, replyLength });
	const easy = (await ask("A1", "short")).data.spanish;
	const hard = (await ask("C1", "long")).data.spanish;
	const words = (s) => s.split(/\s+/).length;
	assert(words(easy) <= 25, `short reply has ${words(easy)} words: ${easy}`);
	assert(words(hard) >= 45, `long reply has ${words(hard)} words: ${hard}`);
	return `\n    A1 short (${words(easy)} words): ${easy}\n    C1 long (${words(hard)} words): ${hard}`;
});

await step("tutor voice", async () => {
	const started = Date.now();
	const res = await fetch(`${BASE}/api/speak`, {
		method: "POST",
		headers: { "Content-Type": "application/json", ...AUTH },
		body: JSON.stringify({ text: "Hola, ¿qué tal?", voice: "aura-2-silvia-es" }),
	});
	assert(res.ok, `/api/speak → ${res.status}`);
	const firstMs = Date.now() - started;
	const bytes = (await res.arrayBuffer()).byteLength;
	assert(bytes > 1000, `only ${bytes} bytes of audio`);
	return `first audio ${firstMs}ms, all ${Date.now() - started}ms, ${bytes} bytes`;
});

await step("hint for a tapped word", async () => {
	const { data, ms } = await post("/api/hint", { word: "comiste", sentence: "¿Qué comiste ayer?" });
	assert(data.meaning && data.example, "missing meaning or example");
	return `${ms}ms  ${data.lemma}: ${data.meaning} | ${data.example}`;
});

await step("recap", async () => {
	const { data, ms } = await post("/api/recap", {
		topicId: "food",
		history,
		errors: [{ category: "verb_tense", original: "como", corrected: "comí", explanation: "Past: preterite." }],
		hintWords: ["comer"],
	});
	assert(data.summary && data.nextTopicId !== "food", "bad recap");
	return `${ms}ms  next: ${data.nextTopicId}, ${data.newWords.length} words, ${data.mistakes.length} mistakes`;
});

await step("rejects bad input", async () => {
	const res = await fetch(`${BASE}/api/turn`, {
		method: "POST",
		headers: { "Content-Type": "application/json", ...AUTH },
		body: JSON.stringify({ topicId: "nope", history: [] }),
	});
	assert(res.status === 400, `expected 400, got ${res.status}`);
});

if (process.platform === "darwin") {
	await step("transcribes spoken Spanish (macOS `say`, keeps the learner's mistake)", async () => {
		const dir = mkdtempSync(join(tmpdir(), "smoke-"));
		try {
			const aiff = join(dir, "a.aiff");
			const wav = join(dir, "a.wav");
			const sentence = "Ayer yo como una pizza con mis amigos.";
			const voices = execFileSync("say", ["-v", "?"]).toString();
			const voice = voices.match(/^(\S+)\s+es_(ES|MX)/m)?.[1];
			execFileSync("say", [...(voice ? ["-v", voice] : []), "-o", aiff, sentence]);
			execFileSync("afconvert", ["-f", "WAVE", "-d", "LEI16@16000", "-c", "1", aiff, wav]);
			const { data, ms } = await post("/api/transcribe", readFileSync(wav), { "Content-Type": "audio/wav" });
			assert(data.transcript.length > 0, "empty transcript");
			return `${ms}ms  voice=${voice ?? "default"}\n    said:  ${sentence}\n    heard: ${data.transcript}`;
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
} else {
	console.log("• transcription: skipped (needs macOS `say`)");
}

console.log(`\n${failures === 0 ? "All passed" : `${failures} failed`} · ${tokens} tokens used`);
process.exit(failures ? 1 : 0);
