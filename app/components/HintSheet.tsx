import { useEffect, useState } from "react";
import type { Hint } from "~/lib/domain";
import { SpeechStatus } from "./SpeechStatus";

export function HintSheet({
	request,
	getHint,
	onSpeak,
	onClose,
}: {
	request: { word: string; sentence: string } | null;
	getHint: (word: string, sentence: string) => Promise<Hint>;
	onSpeak: (text: string) => void;
	onClose: () => void;
}) {
	const [hint, setHint] = useState<Hint | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!request) return;
		let cancelled = false;
		setHint(null);
		setError(null);
		getHint(request.word, request.sentence)
			.then((h) => !cancelled && setHint(h))
			.catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
		return () => {
			cancelled = true;
		};
	}, [request, getHint]);

	if (!request) return null;

	return (
		<div className="fixed inset-0 z-20 flex items-end bg-black/30" onClick={onClose}>
			<div
				role="dialog"
				aria-label={`Hint for ${request.word}`}
				className="w-full rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl dark:bg-stone-900"
				onClick={(e) => e.stopPropagation()}
			>
				<div className="mx-auto max-w-md">
					<div className="flex items-baseline justify-between gap-3">
						<button
							type="button"
							onClick={() => onSpeak(request.word)}
							className="text-2xl font-semibold"
						>
							{request.word}{" "}
							<span className="text-base opacity-50">
								<SpeechStatus text={request.word} />
							</span>
						</button>
						<button type="button" onClick={onClose} className="text-sm text-stone-500">
							Close
						</button>
					</div>
					{!hint && !error && <p className="mt-3 text-stone-500">Looking it up…</p>}
					{error && <p className="mt-3 text-red-600">{error}</p>}
					{hint && (
						<div className="mt-2 flex flex-col gap-3">
							{hint.lemma && hint.lemma.toLowerCase() !== request.word.toLowerCase() && (
								<p className="text-sm text-stone-500">{hint.lemma}</p>
							)}
							<p className="text-lg">{hint.meaning}</p>
							<div className="rounded-xl bg-stone-100 p-3 dark:bg-stone-800">
								<button type="button" onClick={() => onSpeak(hint.example)} className="text-left">
									{hint.example}{" "}
									<span className="opacity-50">
										<SpeechStatus text={hint.example} />
									</span>
								</button>
								<p className="mt-1 text-sm italic text-stone-500 dark:text-stone-400">
									{hint.exampleGloss}
								</p>
							</div>
						</div>
					)}
				</div>
			</div>
		</div>
	);
}
