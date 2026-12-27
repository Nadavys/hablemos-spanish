import { useSpeechPhase } from "~/lib/speech";

/** What tapping a play button will do, for screen readers. */
export function useSpeechLabel(text: string, idle: string): string {
	const phase = useSpeechPhase(text);
	if (phase === "loading") return "Loading audio, tap to cancel";
	return phase === "playing" ? "Stop" : idle;
}

/** Goes inside a play button: ▶︎ when idle, a spinner while loading, ■ while playing. */
export function SpeechStatus({ text, idle }: { text: string; idle?: string }) {
	const phase = useSpeechPhase(text);
	const label = phase === "loading" ? "Loading…" : phase === "playing" ? "Stop" : idle;
	return (
		<span className="inline-flex items-center gap-1 whitespace-nowrap">
			{phase === "loading" ? (
				<span
					aria-hidden
					className="inline-block size-[0.8em] animate-spin rounded-full border-2 border-current border-t-transparent"
				/>
			) : (
				<span aria-hidden>{phase === "playing" ? "■" : "▶︎"}</span>
			)}
			{idle && label}
		</span>
	);
}
