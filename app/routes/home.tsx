import { useCallback, useEffect, useRef, useState } from "react";
import type { Route } from "./+types/home";
import { LearnerBubble, TutorBubble } from "~/components/Bubbles";
import { Composer } from "~/components/Composer";
import { HintSheet } from "~/components/HintSheet";
import { RecapView } from "~/components/RecapView";
import { ReplyControls } from "~/components/ReplyControls";
import { SettingsSheet } from "~/components/SettingsSheet";
import { TopicPicker } from "~/components/TopicPicker";
import { findChatModel, findTopic, NEWS_TOPIC, tutorName, type NewsStory, type TopicId } from "~/lib/domain";
import { useSettings } from "~/lib/settings";
import { stopSpeaking, toggleSpeech } from "~/lib/speech";
import { usePractice } from "~/lib/usePractice";

export function meta(_: Route.MetaArgs) {
	return [{ title: "Hablemos · Spanish practice" }];
}

export function loader({ context, request }: Route.LoaderArgs) {
	const env = context.cloudflare.env;
	const cap = Number(env.SESSION_TOKEN_CAP);
	return {
		tokenCap: Number.isFinite(cap) && cap > 0 ? cap : 60000,
		defaultModel: env.CHAT_MODEL,
		transcribeModel: env.TRANSCRIBE_MODEL,
		// Login is skipped on LAN addresses in dev, so there is nothing to log out of there.
		canLogOut:
			Boolean(env.GOOGLE_CLIENT_ID) &&
			(!import.meta.env.DEV || new URL(request.url).hostname === "localhost"),
	};
}

export default function Home({ loaderData }: Route.ComponentProps) {
	const [settings, updateSettings] = useSettings();
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [hintRequest, setHintRequest] = useState<{ word: string; sentence: string } | null>(null);
	const settingsRef = useRef(settings);
	settingsRef.current = settings;

	const say = useCallback((text: string) => toggleSpeech(text, settingsRef.current), []);
	const practice = usePractice({
		tokenCap: loaderData.tokenCap,
		// A saved choice that has since left the list falls back to the default.
		model: findChatModel(settings.chatModel)?.id ?? null,
		level: settings.level,
		replyLength: settings.replyLength,
	});
	const { session } = practice;

	const startTopic = (id: TopicId, story?: NewsStory) => {
		stopSpeaking();
		practice.start(id, story);
	};

	const endSession = () => {
		stopSpeaking();
		practice.reset();
	};

	// Keep the newest turn in view.
	const bottom = useRef<HTMLDivElement>(null);
	const turnCount = session?.turns.length ?? 0;
	useEffect(() => {
		bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
	}, [turnCount, practice.busy]);

	// Shown on the topic picker and above the text box.
	const replyControls = (
		<div className="flex flex-col gap-1">
			<ReplyControls level={settings.level} replyLength={settings.replyLength} update={updateSettings} />
			<a
				href="https://translate.google.com/?sl=en&tl=es&op=translate"
				target="_blank"
				rel="noreferrer"
				className="self-end py-1 text-sm text-stone-500 underline dark:text-stone-400"
			>
				Google Translate ↗
			</a>
		</div>
	);

	const settingsSheet = (
		<SettingsSheet
			open={settingsOpen}
			settings={settings}
			update={updateSettings}
			defaultModel={loaderData.defaultModel}
			transcribeModel={loaderData.transcribeModel}
			canLogOut={loaderData.canLogOut}
			onClose={() => setSettingsOpen(false)}
		/>
	);

	// The server renders the topic picker; a Session saved in this tab replaces it after hydration.
	if (!session) {
		return (
			<main className="min-h-dvh">
				<TopicPicker
					onPick={(id) => startTopic(id)}
					onPickStory={(story) => startTopic(NEWS_TOPIC.id, story)}
					onSettings={() => setSettingsOpen(true)}
					controls={replyControls}
				/>
				{settingsSheet}
			</main>
		);
	}

	if (session.recap) {
		return (
			<main className="min-h-dvh">
				<RecapView session={session} onNext={(id) => startTopic(id)} />
				<div className="mx-auto max-w-md px-5 pb-10">
					<button type="button" onClick={endSession} className="text-sm text-stone-500 underline">
						Choose a different topic
					</button>
				</div>
			</main>
		);
	}

	const topic = findTopic(session.topicId);
	const learnerTurns = session.turns.filter((t) => t.role === "learner").length;
	const usedPct = Math.min(100, Math.round((session.tokensUsed / loaderData.tokenCap) * 100));
	const lastIsLearner = session.turns.at(-1)?.role === "learner";
	const needsRetry = !!practice.error && !practice.busy && (lastIsLearner || turnCount === 0);

	return (
		<main className="flex h-dvh flex-col">
			<header className="border-b border-stone-200 px-4 py-2.5 dark:border-stone-800">
				<div className="mx-auto flex max-w-md items-center justify-between gap-3">
					<div className="min-w-0">
						<p className="truncate font-semibold">{topic?.es}</p>
						<div className="mt-1 flex items-center gap-2" title={`${session.tokensUsed} tokens used`}>
							<div className="h-1 w-12 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800">
								<div
									className={`h-full ${usedPct >= 90 ? "bg-red-500" : "bg-emerald-500"}`}
									style={{ width: `${usedPct}%` }}
								/>
							</div>
							<span className="text-xs text-stone-500">{usedPct}% of budget</span>
						</div>
					</div>
					<div className="flex shrink-0 gap-1">
						<button
							type="button"
							onClick={() => setSettingsOpen(true)}
							aria-label="Settings"
							className="h-9 w-9 rounded-full text-lg text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"
						>
							⚙︎
						</button>
						<button
							type="button"
							onClick={endSession}
							title="Quit now, without a recap"
							className="h-9 rounded-full border border-stone-300 px-3 text-sm font-medium dark:border-stone-700"
						>
							Salir
						</button>
						{learnerTurns > 0 && (
							<button
								type="button"
								onClick={() => void practice.finish()}
								disabled={practice.busy !== null}
								title="Finish and get a recap"
								className="h-9 rounded-full bg-stone-900 px-3 text-sm font-medium text-white disabled:opacity-40 dark:bg-stone-100 dark:text-stone-900"
							>
								Terminar
							</button>
						)}
					</div>
				</div>
			</header>

			<div className="flex-1 overflow-y-auto px-4 py-4">
				<div className="mx-auto flex max-w-md flex-col gap-4">
					{session.story && (
						<a
							href={session.story.link}
							target="_blank"
							rel="noreferrer"
							className="rounded-xl border border-stone-200 p-3 text-sm dark:border-stone-800"
						>
							<span className="block font-medium">{session.story.title}</span>
							<span className="mt-1 block text-stone-500 dark:text-stone-400">Read it on BBC News Mundo ↗</span>
						</a>
					)}
					{session.turns.map((turn) =>
						turn.role === "tutor" ? (
							<TutorBubble
								key={turn.id}
								turn={turn}
								onPlay={() => say(turn.text)}
								onWord={(word, sentence) => setHintRequest({ word, sentence })}
							/>
						) : (
							<LearnerBubble key={turn.id} turn={turn} onPlay={say} />
						),
					)}
					{practice.busy === "tutor" && (
						<p className="self-start px-2 text-sm text-stone-500 animate-pulse">
							{tutorName(session.topicId)} está escribiendo…
						</p>
					)}
					{practice.busy === "recap" && (
						<p className="self-center text-sm text-stone-500 animate-pulse">Preparing your recap…</p>
					)}
					{practice.error && (
						<div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
							<p>{practice.error}</p>
							{needsRetry && (
								<button type="button" onClick={practice.retry} className="mt-2 font-semibold underline">
									Try again
								</button>
							)}
						</div>
					)}
					{practice.capReached && (
						<p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
							This session has used its token budget. Tap “Terminar” for your recap.
						</p>
					)}
					<div ref={bottom} />
				</div>
			</div>

			<Composer
				disabled={practice.busy !== null || practice.capReached || turnCount === 0}
				onSend={practice.send}
				onTokens={practice.addTokens}
				controls={replyControls}
			/>

			<HintSheet
				request={hintRequest}
				getHint={practice.getHint}
				onSpeak={say}
				onClose={() => setHintRequest(null)}
			/>
			{settingsSheet}
		</main>
	);
}
