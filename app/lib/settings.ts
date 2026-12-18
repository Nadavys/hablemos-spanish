import { useEffect, useState } from "react";
import { DEFAULT_LEVEL, DEFAULT_REPLY_LENGTH, type Level, type ReplyLength, type TutorVoiceId } from "./domain";

/** Device preferences (not learner data), kept in localStorage. */
export interface Settings {
	/** Which of CHAT_MODELS to use. Null uses the server's default (CHAT_MODEL). */
	chatModel: string | null;
	level: Level;
	replyLength: ReplyLength;
	/** A Tutor voice, or "browser" for the device's built-in voices. */
	voice: TutorVoiceId | "browser";
	/** Which built-in voice to use, also when the Tutor voice fails. Null picks the best one. */
	voiceURI: string | null;
	rate: number;
}

const KEY = "spanish-speaker:settings";
const DEFAULTS: Settings = {
	chatModel: null,
	level: DEFAULT_LEVEL,
	replyLength: DEFAULT_REPLY_LENGTH,
	voice: "aura-2-silvia-es",
	voiceURI: null,
	rate: 0.9,
};

export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
	const [settings, setSettings] = useState<Settings>(DEFAULTS);

	useEffect(() => {
		try {
			const raw = localStorage.getItem(KEY);
			if (raw) setSettings({ ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) });
		} catch {
			// ignore
		}
	}, []);

	const update = (patch: Partial<Settings>) => {
		setSettings((prev) => {
			const next = { ...prev, ...patch };
			try {
				localStorage.setItem(KEY, JSON.stringify(next));
			} catch {
				// ignore
			}
			return next;
		});
	};

	return [settings, update];
}
