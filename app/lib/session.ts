import type { ErrorNote, Hint, HistoryItem, NewsStory, Recap, TopicId } from "./domain";

export type Turn =
	| { id: string; role: "tutor"; text: string; gloss: string }
	| {
			id: string;
			role: "learner";
			text: string;
			input: "voice" | "text";
			/** Filled in when the tutor's reply to this turn arrives. */
			recast: string;
			/** The recast in English. Missing in sessions saved before this existed. */
			recastGloss?: string;
			errors: ErrorNote[];
	  };

/** One practice Session. Lives only in the browser tab (React state, mirrored to sessionStorage). */
export interface Session {
	version: 1;
	topicId: TopicId;
	/** Only in a Session about the news. */
	story?: NewsStory;
	turns: Turn[];
	hints: Hint[];
	tokensUsed: number;
	recap: Recap | null;
}

const STORAGE_KEY = "spanish-speaker:session";
const DRAFT_KEY = "spanish-speaker:draft";

export function newSession(topicId: TopicId, story?: NewsStory): Session {
	return { version: 1, topicId, story, turns: [], hints: [], tokensUsed: 0, recap: null };
}

export function toHistory(session: Session): HistoryItem[] {
	return session.turns.map((t) => ({ role: t.role, text: t.text }));
}

export function allErrors(session: Session): ErrorNote[] {
	return session.turns.flatMap((t) => (t.role === "learner" ? t.errors : []));
}

export function loadSession(): Session | null {
	try {
		const raw = sessionStorage.getItem(STORAGE_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as Session;
		return parsed?.version === 1 && Array.isArray(parsed.turns) ? parsed : null;
	} catch {
		return null;
	}
}

export function saveSession(session: Session | null): void {
	try {
		if (session) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
		else sessionStorage.removeItem(STORAGE_KEY);
	} catch {
		// Storage full or disabled: the session still works, it just won't survive a reload.
	}
}

/** The unsent message, kept so a reload or a new login doesn't lose it. */
export function loadDraft(): string {
	try {
		return sessionStorage.getItem(DRAFT_KEY) ?? "";
	} catch {
		return "";
	}
}

export function saveDraft(text: string): void {
	try {
		if (text) sessionStorage.setItem(DRAFT_KEY, text);
		else sessionStorage.removeItem(DRAFT_KEY);
	} catch {
		// Same as saveSession: the draft just won't survive a reload.
	}
}

export function newId(): string {
	return crypto.randomUUID();
}

export function recapAsText(session: Session, topicName: string, nextTopicName: string): string {
	const r = session.recap;
	if (!r) return "";
	const lines = [`Spanish practice: ${topicName}`, "", r.summary, ""];
	if (r.newWords.length) {
		lines.push("New words:", ...r.newWords.map((w) => `- ${w.es}: ${w.en}`), "");
	}
	if (r.mistakes.length) {
		lines.push(
			"Mistakes to work on:",
			...r.mistakes.map((m) => `- ${m.pattern} (${m.example}). Tip: ${m.tip}`),
			"",
		);
	}
	lines.push(`Next topic: ${nextTopicName}. ${r.nextTopicReason}`);
	return lines.join("\n");
}
