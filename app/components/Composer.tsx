import { useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "~/lib/api";
import { MAX_RECORDING_MS, Recorder, toWav } from "~/lib/recorder";
import { loadDraft, saveDraft } from "~/lib/session";
import { stopSpeaking } from "~/lib/speech";

type MicState = "idle" | "recording" | "transcribing";

/**
 * Voice first: tap the mic, speak, tap again. The transcript lands in the text box so a
 * bad transcription can be fixed before sending. Typing is always available.
 */
export function Composer({
	disabled,
	onSend,
	onTokens,
	controls,
}: {
	disabled: boolean;
	onSend: (text: string, input: "voice" | "text") => void;
	onTokens: (tokens: number) => void;
	/** Shown above the text box. */
	controls: ReactNode;
}) {
	const [text, setText] = useState(loadDraft);
	const [fromVoice, setFromVoice] = useState(false);
	const [mic, setMic] = useState<MicState>("idle");
	const [elapsed, setElapsed] = useState(0);
	const [error, setError] = useState<string | null>(null);
	const recorder = useRef<Recorder | null>(null);
	const timer = useRef<ReturnType<typeof setInterval> | null>(null);

	useEffect(
		() => () => {
			recorder.current?.cancel();
			if (timer.current) clearInterval(timer.current);
		},
		[],
	);

	useEffect(() => saveDraft(text), [text]);

	async function startRecording() {
		setError(null);
		stopSpeaking();
		const r = new Recorder();
		try {
			await r.start();
		} catch (e) {
			setError(
				e instanceof Error && e.name === "NotAllowedError"
					? "Microphone permission was denied. Allow it in the browser settings, or type instead."
					: e instanceof Error
						? e.message
						: String(e),
			);
			return;
		}
		recorder.current = r;
		setMic("recording");
		const startedAt = Date.now();
		setElapsed(0);
		timer.current = setInterval(() => {
			const ms = Date.now() - startedAt;
			setElapsed(ms);
			if (ms >= MAX_RECORDING_MS) void stopRecording();
		}, 250);
	}

	async function stopRecording() {
		if (timer.current) clearInterval(timer.current);
		timer.current = null;
		const r = recorder.current;
		recorder.current = null;
		if (!r) return;
		setMic("transcribing");
		try {
			const recording = await r.stop();
			const { wav, seconds } = await toWav(recording);
			if (seconds < 0.4) throw new Error("That was too short. Hold on a moment longer.");
			const { data, tokens } = await api.transcribe(wav);
			onTokens(tokens);
			if (!data.transcript) throw new Error("I couldn't hear any speech. Try again.");
			setText((prev) => (prev.trim() ? `${prev.trim()} ${data.transcript}` : data.transcript));
			setFromVoice(true);
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		} finally {
			setMic("idle");
		}
	}

	function send() {
		if (!text.trim() || disabled) return;
		onSend(text, fromVoice ? "voice" : "text");
		setText("");
		setFromVoice(false);
	}

	const micLabel =
		mic === "recording"
			? `Stop · ${Math.floor(elapsed / 1000)}s`
			: mic === "transcribing"
				? "Transcribing…"
				: "Hablar";

	return (
		<div className="border-t border-stone-200 bg-white/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur dark:border-stone-800 dark:bg-stone-950/95">
			<div className="mx-auto flex max-w-md flex-col gap-2">
				{controls}
				{error && (
					<p role="alert" className="text-sm text-red-600">
						{error}
					</p>
				)}
				<div className="flex items-end gap-2">
					<textarea
						value={text}
						onChange={(e) => {
							setText(e.target.value);
							if (!e.target.value) setFromVoice(false);
						}}
						onKeyDown={(e) => {
							if (e.key === "Enter" && !e.shiftKey) {
								e.preventDefault();
								send();
							}
						}}
						rows={text.length > 60 ? 3 : 1}
						placeholder="Escribe o habla…"
						lang="es"
						autoCapitalize="sentences"
						// iOS ignores lang and autocorrects with the active keyboard, turning Spanish into English.
						autoCorrect="off"
						spellCheck={false}
						className="min-h-11 flex-1 resize-none rounded-2xl border border-stone-300 bg-white px-4 py-2.5 text-base outline-none focus:border-emerald-500 dark:border-stone-700 dark:bg-stone-900"
					/>
					<button
						type="button"
						onClick={send}
						disabled={disabled || !text.trim() || mic !== "idle"}
						className="h-11 rounded-2xl bg-stone-900 px-4 font-medium text-white disabled:opacity-30 dark:bg-stone-100 dark:text-stone-900"
					>
						Enviar
					</button>
				</div>
				<button
					type="button"
					onClick={() => (mic === "recording" ? void stopRecording() : void startRecording())}
					disabled={disabled || mic === "transcribing"}
					className={`h-14 w-full rounded-2xl text-lg font-semibold text-white transition active:scale-[0.99] disabled:opacity-40 ${
						mic === "recording" ? "animate-pulse bg-red-600" : "bg-emerald-600"
					}`}
				>
					🎙 {micLabel}
				</button>
			</div>
		</div>
	);
}
