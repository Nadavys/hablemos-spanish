import { LEVELS, REPLY_LENGTHS, type Level, type ReplyLength } from "~/lib/domain";
import type { Settings } from "~/lib/settings";

const LENGTH_LABELS: Record<ReplyLength, string> = { short: "Short", medium: "Medium", long: "Long" };

/** Quick steppers for the Tutor's Level and Reply length. Changes apply from the next reply. */
export function ReplyControls({
	level,
	replyLength,
	update,
}: {
	level: Level;
	replyLength: ReplyLength;
	update: (patch: Partial<Settings>) => void;
}) {
	return (
		<div className="grid grid-cols-2 gap-2">
			<Stepper
				label="Level"
				options={LEVELS}
				value={level}
				display={level}
				less="Easier"
				more="Harder"
				onChange={(v) => update({ level: v })}
			/>
			<Stepper
				label="Replies"
				options={REPLY_LENGTHS}
				value={replyLength}
				display={LENGTH_LABELS[replyLength]}
				less="Shorter"
				more="Longer"
				onChange={(v) => update({ replyLength: v })}
			/>
		</div>
	);
}

function Stepper<T extends string>({
	label,
	options,
	value,
	display,
	less,
	more,
	onChange,
}: {
	label: string;
	options: readonly T[];
	value: T;
	display: string;
	less: string;
	more: string;
	onChange: (value: T) => void;
}) {
	const index = options.indexOf(value);
	const button =
		"h-11 w-11 shrink-0 text-xl text-stone-700 disabled:opacity-30 dark:text-stone-200";
	return (
		<div
			role="group"
			aria-label={label}
			className="flex items-center justify-between rounded-2xl border border-stone-300 dark:border-stone-700"
		>
			<button
				type="button"
				aria-label={less}
				title={less}
				disabled={index <= 0}
				onClick={() => onChange(options[index - 1])}
				className={button}
			>
				−
			</button>
			<span aria-live="polite" className="text-center text-sm leading-tight">
				<span className="block text-xs text-stone-500">{label}</span>
				<span className="font-semibold">{display}</span>
			</span>
			<button
				type="button"
				aria-label={more}
				title={more}
				disabled={index >= options.length - 1}
				onClick={() => onChange(options[index + 1])}
				className={button}
			>
				+
			</button>
		</div>
	);
}
