import { useCallback, useEffect, useRef, useState } from "react";
import { api, type TutorOptions } from "./api";
import type { Hint, NewsStory, TopicId } from "./domain";
import {
	allErrors,
	loadSession,
	newId,
	newSession,
	saveDraft,
	saveSession,
	toHistory,
	type Session,
	type Turn,
} from "./session";

type Busy = null | "tutor" | "recap";

/** Session state machine: start, send learner turns, retry, hint, finish, reset. */
export function usePractice(opts: TutorOptions & { tokenCap: number }) {
	// Read at request time, so a new choice applies from the next message.
	const optsRef = useRef<TutorOptions>(opts);
	optsRef.current = opts;
	const [session, setSession] = useState<Session | null>(null);
	const [busy, setBusy] = useState<Busy>(null);
	const [error, setError] = useState<string | null>(null);
	const [restored, setRestored] = useState(false);
	const sessionRef = useRef<Session | null>(null);
	/** Goes up when a Session starts or ends, so late replies to an old one are ignored. */
	const epoch = useRef(0);

	const commit = useCallback((next: Session | null) => {
		sessionRef.current = next;
		setSession(next);
		saveSession(next);
	}, []);

	const requestTutor = useCallback(
		async (base: Session) => {
			const mine = epoch.current;
			setBusy("tutor");
			setError(null);
			try {
				const { data, tokens } = await api.turn(optsRef.current, base.topicId, toHistory(base), base.story);
				const current = sessionRef.current;
				if (!current || epoch.current !== mine) return;
				const turns = current.turns.map((t, i): Turn =>
					i === current.turns.length - 1 && t.role === "learner"
						? { ...t, recast: data.recast, recastGloss: data.recastGloss, errors: data.errors }
						: t,
				);
				turns.push({ id: newId(), role: "tutor", text: data.spanish, gloss: data.gloss });
				commit({ ...current, turns, tokensUsed: current.tokensUsed + tokens });
			} catch (e) {
				if (epoch.current === mine) setError(e instanceof Error ? e.message : String(e));
			} finally {
				if (epoch.current === mine) setBusy(null);
			}
		},
		[commit],
	);

	// Restore after a reload (iOS discards background tabs) or a new login.
	useEffect(() => {
		const saved = loadSession();
		if (saved) {
			commit(saved);
			// The page went away before the Tutor replied, so ask again.
			if (!saved.recap && saved.turns.at(-1)?.role !== "tutor") {
				epoch.current++;
				void requestTutor(saved);
			}
		}
		setRestored(true);
	}, [commit, requestTutor]);

	const start = useCallback(
		(topicId: TopicId, story?: NewsStory) => {
			epoch.current++;
			saveDraft(""); // a draft belongs to the Session it was written in
			const s = newSession(topicId, story);
			commit(s);
			void requestTutor(s);
		},
		[commit, requestTutor],
	);

	const capReached = (session?.tokensUsed ?? 0) >= opts.tokenCap;

	const send = useCallback(
		(text: string, input: "voice" | "text") => {
			const current = sessionRef.current;
			const trimmed = text.trim();
			if (!current || !trimmed || busy || capReached) return;
			const next: Session = {
				...current,
				turns: [
					...current.turns,
					{ id: newId(), role: "learner", text: trimmed, input, recast: "", errors: [] },
				],
			};
			commit(next);
			void requestTutor(next);
		},
		[busy, capReached, commit, requestTutor],
	);

	/** Re-ask the tutor after a failed request, with the same history. */
	const retry = useCallback(() => {
		const current = sessionRef.current;
		if (!current || busy) return;
		const last = current.turns[current.turns.length - 1];
		if (!last || last.role === "learner") void requestTutor(current);
	}, [busy, requestTutor]);

	const addTokens = useCallback(
		(tokens: number) => {
			const current = sessionRef.current;
			if (current) commit({ ...current, tokensUsed: current.tokensUsed + tokens });
		},
		[commit],
	);

	const getHint = useCallback(
		async (word: string, sentence: string): Promise<Hint> => {
			const key = word.toLowerCase();
			const cached = sessionRef.current?.hints.find((h) => h.word.toLowerCase() === key);
			if (cached) return cached;
			const mine = epoch.current;
			const { data, tokens } = await api.hint(optsRef.current, word, sentence);
			const current = sessionRef.current;
			if (current && epoch.current === mine) {
				commit({
					...current,
					hints: [...current.hints, { ...data, word }],
					tokensUsed: current.tokensUsed + tokens,
				});
			}
			return data;
		},
		[commit],
	);

	const finish = useCallback(async () => {
		const current = sessionRef.current;
		if (!current || busy) return;
		const mine = epoch.current;
		setBusy("recap");
		setError(null);
		try {
			const { data, tokens } = await api.recap(
				optsRef.current,
				current.topicId,
				toHistory(current),
				allErrors(current),
				current.hints.map((h) => h.lemma || h.word),
			);
			const latest = sessionRef.current;
			if (!latest || epoch.current !== mine) return;
			commit({ ...latest, recap: data, tokensUsed: latest.tokensUsed + tokens });
		} catch (e) {
			if (epoch.current === mine) setError(e instanceof Error ? e.message : String(e));
		} finally {
			if (epoch.current === mine) setBusy(null);
		}
	}, [busy, commit]);

	const reset = useCallback(() => {
		epoch.current++;
		commit(null);
		setBusy(null);
		setError(null);
	}, [commit]);

	return {
		session,
		restored,
		busy,
		error,
		capReached,
		start,
		send,
		retry,
		getHint,
		addTokens,
		finish,
		reset,
		clearError: () => setError(null),
	};
}
