import { useState, type ReactNode } from "react";
import { NewsPicker } from "~/components/NewsPicker";
import { customTopicId, MAX_TOPIC_CHARS, TOPICS, type NewsStory, type TopicId } from "~/lib/domain";

export function TopicPicker({
	onPick,
	onPickStory,
	onSettings,
	suggested,
	controls,
}: {
	onPick: (id: TopicId) => void;
	onPickStory: (story: NewsStory) => void;
	onSettings: () => void;
	suggested?: TopicId;
	controls: ReactNode;
}) {
	const [custom, setCustom] = useState("");
	const customId = customTopicId(custom);

	return (
		<div className="mx-auto flex w-full max-w-md flex-col gap-6 px-5 py-10">
			<header>
				<div className="flex items-center justify-between gap-3">
					<h1 className="text-3xl font-semibold tracking-tight">¿De qué hablamos?</h1>
					<button
						type="button"
						onClick={onSettings}
						className="h-9 shrink-0 rounded-full border border-stone-300 px-3 text-sm dark:border-stone-700"
					>
						⚙︎ Ajustes
					</button>
				</div>
				<p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
					Pick a topic or type your own.
				</p>
			</header>
			{controls}
			<form
				onSubmit={(e) => {
					e.preventDefault();
					if (customId) onPick(customId);
				}}
				className="flex gap-2"
			>
				<input
					type="text"
					value={custom}
					onChange={(e) => setCustom(e.target.value)}
					maxLength={MAX_TOPIC_CHARS}
					aria-label="Your own topic"
					placeholder="Escribe tu propio tema…"
					enterKeyHint="go"
					className="h-12 min-w-0 flex-1 rounded-2xl border border-stone-300 bg-white px-4 text-base outline-none focus:border-emerald-500 dark:border-stone-700 dark:bg-stone-900"
				/>
				<button
					type="submit"
					disabled={!customId}
					className="h-12 rounded-2xl bg-emerald-600 px-4 font-medium text-white disabled:opacity-40"
				>
					Empezar
				</button>
			</form>
			<NewsPicker onPick={onPickStory} />
			<ul className="flex flex-col gap-3">
				{TOPICS.map((t) => (
					<li key={t.id}>
						<button
							type="button"
							onClick={() => onPick(t.id)}
							className={`w-full rounded-2xl border px-5 py-4 text-left transition active:scale-[0.99] ${
								t.id === suggested
									? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40"
									: "border-stone-200 bg-white hover:border-stone-300 dark:border-stone-800 dark:bg-stone-900"
							}`}
						>
							<span className="block text-lg font-medium">{t.es}</span>
							<span className="block text-sm text-stone-500 dark:text-stone-400">
								{t.en}
								{t.id === suggested && " · suggested"}
							</span>
						</button>
					</li>
				))}
			</ul>
		</div>
	);
}
