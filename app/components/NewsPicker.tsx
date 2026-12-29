import { useCallback, useState } from "react";
import { api } from "~/lib/api";
import { NEWS_TOPIC, NEWS_TUTOR_NAME, type HeadlineGlosses, type NewsStory } from "~/lib/domain";

const PAGE = 5;

/** A card that opens into today's headlines; picking one starts a Session about it. */
export function NewsPicker({ onPick }: { onPick: (story: NewsStory) => void }) {
	const [open, setOpen] = useState(false);
	const [stories, setStories] = useState<NewsStory[] | null>(null);
	const [shown, setShown] = useState(PAGE);
	const [error, setError] = useState<string | null>(null);

	const [glosses, setGlosses] = useState<HeadlineGlosses | null>(null);
	const [glossFailed, setGlossFailed] = useState(false);

	/** The headlines are usable without their English, so a failure here never hides them. */
	const loadGlosses = useCallback(async () => {
		setGlossFailed(false);
		try {
			setGlosses((await api.newsGloss()).data);
		} catch {
			setGlossFailed(true);
		}
	}, []);

	const load = useCallback(async () => {
		setError(null);
		try {
			setStories((await api.news()).data);
			void loadGlosses();
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		}
	}, [loadGlosses]);

	const toggle = () => {
		setOpen(!open);
		if (!open && !stories) void load();
	};

	return (
		<section className="rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
			<button type="button" onClick={toggle} aria-expanded={open} className="w-full px-5 py-4 text-left">
				<span className="block text-lg font-medium">{NEWS_TOPIC.es}</span>
				<span className="block text-sm text-stone-500 dark:text-stone-400">
					Talk about today's headlines with {NEWS_TUTOR_NAME}
				</span>
			</button>
			{open && (
				<div className="border-t border-stone-200 dark:border-stone-800">
					{error ? (
						<div role="alert" className="px-5 py-4 text-sm text-red-700 dark:text-red-300">
							<p>{error}</p>
							<button type="button" onClick={() => void load()} className="mt-2 font-semibold underline">
								Try again
							</button>
						</div>
					) : !stories ? (
						<p className="animate-pulse px-5 py-4 text-sm text-stone-500">Loading headlines…</p>
					) : (
						<>
							{glossFailed && (
								<p role="alert" className="px-5 pt-3 text-sm text-stone-500 dark:text-stone-400">
									Couldn't load the English.{" "}
									<button type="button" onClick={() => void loadGlosses()} className="font-medium underline">
										Try again
									</button>
								</p>
							)}
							<ul className="divide-y divide-stone-200 dark:divide-stone-800">
								{stories.slice(0, shown).map((s) => (
									<li key={s.link}>
										<button
											type="button"
											onClick={() => onPick(s)}
											className="w-full px-5 py-3 text-left hover:bg-stone-50 dark:hover:bg-stone-800"
										>
											<span className="block">{s.title}</span>
											{glosses?.[s.title] ? (
												<span className="mt-0.5 block text-sm text-stone-500 dark:text-stone-400">
													{glosses[s.title]}
												</span>
											) : (
												!glosses &&
												!glossFailed && (
													<span className="mt-0.5 block animate-pulse text-sm text-stone-400 dark:text-stone-500">
														Translating…
													</span>
												)
											)}
										</button>
									</li>
								))}
							</ul>
							<div className="flex items-center justify-between gap-3 border-t border-stone-200 px-5 py-3 text-sm text-stone-500 dark:border-stone-800 dark:text-stone-400">
								<span>Source: BBC News Mundo</span>
								{shown < stories.length && (
									<button type="button" onClick={() => setShown(shown + PAGE)} className="font-medium underline">
										Más titulares
									</button>
								)}
							</div>
						</>
					)}
				</div>
			)}
		</section>
	);
}
