import { useEffect, useState } from "react";
import { CHAT_MODELS, findChatModel, findTutorVoice, SPEECH_MODEL, TUTOR_VOICES } from "~/lib/domain";
import type { Settings } from "~/lib/settings";
import { onVoicesChanged, spanishVoices, toggleSpeech } from "~/lib/speech";
import { SpeechStatus } from "./SpeechStatus";

const TEST_PHRASE = "Hola, ¿qué tal? Vamos a practicar un poco de español.";

export function SettingsSheet({
	open,
	settings,
	update,
	defaultModel,
	transcribeModel,
	canLogOut,
	onClose,
}: {
	open: boolean;
	settings: Settings;
	update: (patch: Partial<Settings>) => void;
	defaultModel: string;
	transcribeModel: string;
	canLogOut: boolean;
	onClose: () => void;
}) {
	const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

	useEffect(() => {
		setVoices(spanishVoices());
		return onVoicesChanged(() => setVoices(spanishVoices()));
	}, []);

	if (!open) return null;

	return (
		<div className="fixed inset-0 z-20 flex items-end bg-black/30" onClick={onClose}>
			<div
				role="dialog"
				aria-label="Settings"
				className="w-full rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl dark:bg-stone-900"
				onClick={(e) => e.stopPropagation()}
			>
				<div className="mx-auto flex max-w-md flex-col gap-5">
					<div className="flex items-center justify-between">
						<h2 className="text-lg font-semibold">Settings</h2>
						<button type="button" onClick={onClose} className="text-sm text-stone-500">
							Done
						</button>
					</div>

					<label className="flex flex-col gap-1.5 text-sm">
						<span className="text-stone-500">Conversation AI model</span>
						<select
							value={findChatModel(settings.chatModel)?.id ?? defaultModel}
							onChange={(e) =>
								update({ chatModel: e.target.value === defaultModel ? null : e.target.value })
							}
							className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-base dark:border-stone-700 dark:bg-stone-900"
						>
							{!findChatModel(defaultModel) && (
								<option value={defaultModel}>{defaultModel} (default)</option>
							)}
							{CHAT_MODELS.map((m) => (
								<option key={m.id} value={m.id}>
									{m.name}
									{m.id === defaultModel && " (default)"}
								</option>
							))}
						</select>
						<span className="text-xs text-stone-500">
							Used for replies, corrections, hints and the recap, from your next message.
						</span>
					</label>

					<label className="flex flex-col gap-1.5 text-sm">
						<span className="text-stone-500">Spanish voice</span>
						<select
							value={settings.voice === "browser" ? (settings.voiceURI ?? voices[0]?.voiceURI) : settings.voice}
							onChange={(e) => {
								const tutorVoice = findTutorVoice(e.target.value);
								update(
									tutorVoice
										? { voice: tutorVoice.id }
										: { voice: "browser", voiceURI: e.target.value },
								);
							}}
							className="h-11 rounded-xl border border-stone-300 bg-white px-3 text-base dark:border-stone-700 dark:bg-stone-900"
						>
							<optgroup label="Natural voices">
								{TUTOR_VOICES.map((v) => (
									<option key={v.id} value={v.id}>
										{v.name} ({v.accent})
									</option>
								))}
							</optgroup>
							{voices.length > 0 && (
								<optgroup label="On this device (free)">
									{voices.map((v) => (
										<option key={v.voiceURI} value={v.voiceURI}>
											{v.name} ({v.lang})
										</option>
									))}
								</optgroup>
							)}
						</select>
					</label>

					<label className="flex flex-col gap-1.5 text-sm">
						<span className="text-stone-500">Speed: {settings.rate.toFixed(2)}×</span>
						<input
							type="range"
							min={0.6}
							max={1.2}
							step={0.05}
							value={settings.rate}
							onChange={(e) => update({ rate: Number(e.target.value) })}
						/>
					</label>

					<button
						type="button"
						onClick={() => toggleSpeech(TEST_PHRASE, settings)}
						className="h-11 rounded-xl border border-stone-300 font-medium dark:border-stone-700"
					>
						<SpeechStatus text={TEST_PHRASE} idle="Test voice" />
					</button>

					<p className="text-xs text-stone-500">
						Speech to text: {transcribeModel}
						<br />
						Voice: {settings.voice === "browser" ? "this device" : SPEECH_MODEL}
					</p>

					{canLogOut && (
						<a href="/auth/logout" className="self-start text-sm text-stone-500 underline">
							Log out
						</a>
					)}
				</div>
			</div>
		</div>
	);
}
