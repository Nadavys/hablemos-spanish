import { useState } from "react";
import type { Turn } from "~/lib/session";
import { SpeechStatus, useSpeechLabel } from "./SpeechStatus";

type TutorTurn = Extract<Turn, { role: "tutor" }>;
type LearnerTurn = Extract<Turn, { role: "learner" }>;

const WORD = /(\p{L}+(?:['’]\p{L}+)*)/u;

export function TutorBubble({
	turn,
	onPlay,
	onWord,
}: {
	turn: TutorTurn;
	onPlay: () => void;
	onWord: (word: string, sentence: string) => void;
}) {
	const [showGloss, setShowGloss] = useState(false);
	const playLabel = useSpeechLabel(turn.text, "Play");
	const parts = turn.text.split(WORD);

	return (
		<div className="max-w-[88%] self-start">
			<div className="rounded-2xl rounded-tl-md bg-stone-100 px-4 py-3 text-[1.05rem] leading-relaxed dark:bg-stone-800">
				{parts.map((part, i) =>
					// split() with a capture group puts the matched words at odd indexes.
					i % 2 === 1 ? (
						<button
							key={i}
							type="button"
							onClick={() => onWord(part, turn.text)}
							className="rounded underline-offset-4 hover:bg-amber-100 hover:underline active:bg-amber-200 dark:hover:bg-amber-900/40"
						>
							{part}
						</button>
					) : (
						<span key={i}>{part}</span>
					),
				)}
			</div>
			{showGloss && (
				<p className="mt-1 px-2 text-sm italic text-stone-500 dark:text-stone-400">{turn.gloss}</p>
			)}
			<div className="mt-1 flex gap-1 px-1">
				<SmallButton onClick={onPlay} label={playLabel}>
					<SpeechStatus text={turn.text} idle="Play" />
				</SmallButton>
				<SmallButton onClick={() => setShowGloss((v) => !v)} label="Toggle English gloss">
					{showGloss ? "Hide English" : "English"}
				</SmallButton>
			</div>
		</div>
	);
}

export function LearnerBubble({ turn, onPlay }: { turn: LearnerTurn; onPlay: (text: string) => void }) {
	const recast = turn.recast !== turn.text ? turn.recast : "";
	const corrected = recast || turn.errors.length > 0;
	const playLabel = useSpeechLabel(recast, "Play corrected sentence");

	return (
		<div className="max-w-[88%] self-end">
			<div className="rounded-2xl rounded-tr-md bg-emerald-600 px-4 py-3 text-[1.05rem] leading-relaxed text-white">
				{turn.input === "voice" && (
					<span aria-label="spoken" className="mr-1 opacity-70">
						🎙
					</span>
				)}
				{turn.text}
			</div>
			{corrected && (
				<div className="mt-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-900 dark:bg-amber-950/40">
					{recast && <p className="font-medium">{recast}</p>}
					{recast && turn.recastGloss && (
						<p className="italic text-stone-500 dark:text-stone-400">{turn.recastGloss}</p>
					)}
					{recast && (
						<div className="-ml-2.5 mt-1">
							<SmallButton onClick={() => onPlay(recast)} label={playLabel}>
								<SpeechStatus text={recast} idle="Play" />
							</SmallButton>
						</div>
					)}
					{turn.errors.length > 0 && (
						<ul className={`flex flex-col gap-1 text-stone-600 dark:text-stone-300 ${recast ? "mt-2" : ""}`}>
							{turn.errors.map((e, i) => (
								<li key={i}>
									<s className="opacity-70">{e.original}</s> → <b>{e.corrected}</b>: {e.explanation}
								</li>
							))}
						</ul>
					)}
				</div>
			)}
		</div>
	);
}

function SmallButton({
	onClick,
	label,
	children,
}: {
	onClick: () => void;
	label: string;
	children: React.ReactNode;
}) {
	return (
		<button
			type="button"
			aria-label={label}
			onClick={onClick}
			className="rounded-full px-2.5 py-1 text-xs font-medium text-stone-500 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"
		>
			{children}
		</button>
	);
}
