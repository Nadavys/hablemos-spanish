// Text-to-speech. The Tutor voice comes from /api/speak and plays as it arrives; the
// browser's built-in voices are used when the learner picks one or the request fails.

import { useSyncExternalStore } from "react";
import { goToLogin } from "./api";
import type { Settings } from "./settings";

// --- What is being spoken ---

/** "loading" until sound comes out, and again if a slow network makes playback run dry. */
export type SpeechPhase = "loading" | "playing";

let current: { text: string; phase: SpeechPhase } | null = null;
const listeners = new Set<() => void>();

function setCurrent(next: typeof current): void {
	current = next;
	for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

/** The phase of this text, or null when it isn't being spoken. */
export function speechPhase(text: string): SpeechPhase | null {
	return current?.text === text ? current.phase : null;
}

export function useSpeechPhase(text: string): SpeechPhase | null {
	return useSyncExternalStore(
		subscribe,
		() => speechPhase(text),
		() => null,
	);
}

// --- Built-in voices ---

// Apple's novelty-grade voices: listed first alphabetically, and robotic.
const ROBOTIC = /^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;
const NATURAL = /premium|enhanced|mejorada|natural|neural|google|siri/i;

export function voiceScore(name: string): number {
	if (ROBOTIC.test(name)) return 0;
	return NATURAL.test(name) ? 2 : 1;
}

/** Spanish voices on this device, best first. */
export function spanishVoices(): SpeechSynthesisVoice[] {
	if (typeof speechSynthesis === "undefined") return [];
	return speechSynthesis
		.getVoices()
		.filter((v) => v.lang.toLowerCase().startsWith("es"))
		.sort(
			(a, b) =>
				voiceScore(b.name) - voiceScore(a.name) ||
				Number(b.localService) - Number(a.localService) ||
				a.name.localeCompare(b.name),
		);
}

export function onVoicesChanged(cb: () => void): () => void {
	if (typeof speechSynthesis === "undefined") return () => {};
	speechSynthesis.addEventListener("voiceschanged", cb);
	return () => speechSynthesis.removeEventListener("voiceschanged", cb);
}

/** Kept so late events from a cancelled utterance can be told apart from the latest one's. */
let utterance: SpeechSynthesisUtterance | null = null;

function speakWithBrowser(text: string, opts: Settings): void {
	if (typeof speechSynthesis === "undefined") {
		setCurrent(null);
		return;
	}
	const u = new SpeechSynthesisUtterance(text);
	utterance = u;
	setCurrent({ text, phase: "loading" });
	u.onstart = () => {
		if (utterance === u) setCurrent({ text, phase: "playing" });
	};
	u.onend = u.onerror = () => {
		if (utterance === u) setCurrent(null);
	};
	const voices = spanishVoices();
	const voice = voices.find((v) => v.voiceURI === opts.voiceURI) ?? voices[0];
	if (voice) u.voice = voice;
	u.lang = voice?.lang ?? "es-ES";
	u.rate = opts.rate;
	speechSynthesis.speak(u);
}

// --- Tutor voice ---

/** One element for the whole page: iOS unlocks elements, not pages. */
let player: HTMLAudioElement | null = null;
let playerUnlocked = false;
/** The text of the clip in the player, or null while it holds the unlocking silence. */
let playerText: string | null = null;
/** The request in progress. Aborted by the next speak() or stopSpeaking(). */
let active: AbortController | null = null;

/** Recent clips, so replaying a reply is instant and free. */
const clips = new Map<string, Blob>();
const MAX_CLIPS = 40;

/** A very short silent WAV. */
function silence(): string {
	const samples = 80;
	const v = new DataView(new ArrayBuffer(44 + samples * 2));
	const ascii = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
	ascii(0, "RIFF");
	v.setUint32(4, 36 + samples * 2, true);
	ascii(8, "WAVEfmt ");
	v.setUint32(16, 16, true);
	v.setUint16(20, 1, true);
	v.setUint16(22, 1, true);
	v.setUint32(24, 8000, true);
	v.setUint32(28, 16000, true);
	v.setUint16(32, 2, true);
	v.setUint16(34, 16, true);
	ascii(36, "data");
	v.setUint32(40, samples * 2, true);
	return URL.createObjectURL(new Blob([v.buffer], { type: "audio/wav" }));
}

function getPlayer(): HTMLAudioElement {
	if (player) return player;
	const el = new Audio();
	// Events arrive late, so check they still describe the player before trusting them.
	const report = (phase: SpeechPhase) => () => {
		if (playerText !== null && !el.paused) setCurrent({ text: playerText, phase });
	};
	el.addEventListener("playing", report("playing"));
	el.addEventListener("waiting", report("loading"));
	// Also covers pauses from outside the page, such as headphones or a phone call.
	const stopped = () => {
		if (el.paused && current?.text === playerText && current?.phase === "playing") setCurrent(null);
	};
	el.addEventListener("pause", stopped);
	el.addEventListener("ended", stopped);
	player = el;
	return el;
}

function setSource(el: HTMLAudioElement, source: Blob | MediaSource, text: string, rate: number): void {
	playerText = text;
	if (el.src.startsWith("blob:")) URL.revokeObjectURL(el.src);
	el.src = URL.createObjectURL(source);
	el.defaultPlaybackRate = rate; // loading a new source resets playbackRate to this
	el.playbackRate = rate;
}

function once(target: EventTarget, event: string, signal: AbortSignal): Promise<void> {
	return new Promise((resolve, reject) => {
		target.addEventListener(event, () => resolve(), { once: true, signal });
		signal.addEventListener("abort", () => reject(signal.reason), { once: true });
	});
}

async function speakWithTutorVoice(text: string, opts: Settings, signal: AbortSignal): Promise<void> {
	const el = getPlayer();
	const key = `${opts.voice}|${text}`;
	const cached = clips.get(key);
	if (cached) {
		setSource(el, cached, text, opts.rate);
		await el.play();
		return;
	}

	const res = await fetch("/api/speak", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ text, voice: opts.voice }),
		signal,
	});
	if (res.status === 401) {
		stopSpeaking();
		goToLogin();
		return;
	}
	if (!res.ok || !res.body) throw new Error(`Speech request failed (${res.status})`);

	let clip: Blob;
	if (typeof MediaSource !== "undefined" && MediaSource.isTypeSupported("audio/mpeg")) {
		const media = new MediaSource();
		const opened = once(media, "sourceopen", signal);
		setSource(el, media, text, opts.rate);
		const playing = el.play();
		playing.catch(() => {}); // awaited below; avoids an unhandled rejection if we throw first
		await opened;
		const buffer = media.addSourceBuffer("audio/mpeg");
		const chunks: Uint8Array<ArrayBuffer>[] = [];
		const reader = res.body.getReader();
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			chunks.push(value);
			const appended = once(buffer, "updateend", signal);
			buffer.appendBuffer(value);
			await appended;
		}
		media.endOfStream();
		await playing;
		clip = new Blob(chunks, { type: "audio/mpeg" });
	} else {
		// iPhone and Firefox can't play MP3 piece by piece, so wait for the whole clip.
		clip = await res.blob();
		signal.throwIfAborted();
		setSource(el, clip, text, opts.rate);
		await el.play();
	}

	clips.set(key, clip);
	if (clips.size > MAX_CLIPS) clips.delete(clips.keys().next().value!);
}

// --- Public controls ---

/**
 * iOS only allows sound that starts inside a user gesture. Playing silence during the tap
 * lets the real audio start later, once it arrives. Covers the built-in voices too, in
 * case they're needed as the fallback.
 */
function unlockSpeech(): void {
	if (playerUnlocked) return;
	if (typeof speechSynthesis !== "undefined") {
		const u = new SpeechSynthesisUtterance(" ");
		u.volume = 0;
		speechSynthesis.speak(u);
	}
	const el = getPlayer();
	playerText = null;
	el.src = silence();
	el.play().then(
		() => {
			playerUnlocked = true;
		},
		(e: unknown) => {
			// AbortError means real speech replaced the silence, so playing was allowed.
			if (e instanceof Error && e.name === "AbortError") playerUnlocked = true;
		},
	);
}

/** Call this from a tap: each new text is a paid request, and iOS needs the gesture. */
export function speak(text: string, opts: Settings): void {
	stopSpeaking();
	if (opts.voice === "browser") {
		speakWithBrowser(text, opts);
		return;
	}
	setCurrent({ text, phase: "loading" });
	unlockSpeech();
	const request = new AbortController();
	active = request;
	speakWithTutorVoice(text, opts, request.signal).catch((e: unknown) => {
		if (request.signal.aborted) return;
		console.warn("Tutor voice failed, using a built-in voice", e);
		player?.pause();
		speakWithBrowser(text, opts);
	});
}

/** What a play button does: start this text, or stop it if it's already loading or playing. */
export function toggleSpeech(text: string, opts: Settings): void {
	if (speechPhase(text)) stopSpeaking();
	else speak(text, opts);
}

export function stopSpeaking(): void {
	utterance = null;
	active?.abort();
	active = null;
	player?.pause();
	if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
	setCurrent(null);
}
