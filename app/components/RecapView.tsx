import { useState } from "react";
import { ERROR_CATEGORY_LABELS, findTopic, type TopicId } from "~/lib/domain";
import { recapAsText, type Session } from "~/lib/session";

export function RecapView({
	session,
	onNext,
}: {
	session: Session;
	onNext: (topicId: TopicId) => void;
}) {
	const [copied, setCopied] = useState(false);
	const recap = session.recap;
	if (!recap) return null;
	const topic = findTopic(session.topicId);
	const next = findTopic(recap.nextTopicId);

	async function copy() {
		const text = recapAsText(session, topic?.es ?? "", next?.es ?? recap?.nextTopicId ?? "");
		try {
			await navigator.clipboard.writeText(text);
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
		} catch {
			window.prompt("Copy your recap:", text);
		}
	}

	return (
		<div className="mx-auto flex w-full max-w-md flex-col gap-6 px-5 py-8">
			<header>
				<p className="text-sm text-stone-500 dark:text-stone-400">Recap · {topic?.es}</p>
				<h1 className="mt-1 text-2xl font-semibold tracking-tight">¡Buen trabajo!</h1>
				<p className="mt-2 text-stone-700 dark:text-stone-300">{recap.summary}</p>
			</header>

			{recap.newWords.length > 0 && (
				<section>
					<h2 className="mb-2 font-semibold">New words</h2>
					<ul className="divide-y divide-stone-200 rounded-2xl border border-stone-200 dark:divide-stone-800 dark:border-stone-800">
						{recap.newWords.map((w, i) => (
							<li key={i} className="flex justify-between gap-4 px-4 py-2.5">
								<span className="font-medium">{w.es}</span>
								<span className="text-right text-stone-500 dark:text-stone-400">{w.en}</span>
							</li>
						))}
					</ul>
				</section>
			)}

			<section>
				<h2 className="mb-2 font-semibold">Mistakes to work on</h2>
				{recap.mistakes.length === 0 ? (
					<p className="text-stone-500">None noted this time.</p>
				) : (
					<ul className="flex flex-col gap-3">
						{recap.mistakes.map((m, i) => (
							<li key={i} className="rounded-2xl border border-stone-200 p-4 dark:border-stone-800">
								<p className="text-xs font-medium uppercase tracking-wide text-amber-700 dark:text-amber-400">
									{ERROR_CATEGORY_LABELS[m.category] ?? m.category}
								</p>
								<p className="mt-1 font-medium">{m.pattern}</p>
								<p className="mt-1 text-sm">{m.example}</p>
								<p className="mt-1 text-sm text-stone-500 dark:text-stone-400">{m.tip}</p>
							</li>
						))}
					</ul>
				)}
			</section>

			<p className="text-xs text-stone-500">
				This recap isn't saved anywhere. Copy it if you want to keep it.
			</p>

			<div className="flex flex-col gap-3">
				<button
					type="button"
					onClick={copy}
					className="h-12 rounded-2xl border border-stone-300 font-medium dark:border-stone-700"
				>
					{copied ? "Copied ✓" : "Copy recap"}
				</button>
				{next && (
					<button
						type="button"
						onClick={() => onNext(next.id)}
						className="rounded-2xl bg-emerald-600 px-4 py-3 text-left text-white"
					>
						<span className="block font-semibold">Next: {next.es}</span>
						<span className="block text-sm opacity-90">{recap.nextTopicReason}</span>
					</button>
				)}
			</div>
		</div>
	);
}
