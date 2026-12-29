// Shared domain types and constants. Used by both the browser and the Worker.

/** CEFR levels the Tutor can speak at, easiest first. */
export const LEVELS = ["A1", "A2", "B1", "B2", "C1"] as const;
export type Level = (typeof LEVELS)[number];
export const DEFAULT_LEVEL: Level = "B1";

/** How long the Tutor's replies are, shortest first. */
export const REPLY_LENGTHS = ["short", "medium", "long"] as const;
export type ReplyLength = (typeof REPLY_LENGTHS)[number];
export const DEFAULT_REPLY_LENGTH: ReplyLength = "medium";

export function findLevel(value: unknown): Level | undefined {
	return LEVELS.find((l) => l === value);
}

export function findReplyLength(value: unknown): ReplyLength | undefined {
	return REPLY_LENGTHS.find((l) => l === value);
}

export const TOPICS = [
	{ id: "food", es: "Comida y restaurantes", en: "Food and restaurants" },
	{ id: "travel", es: "Viajes", en: "Travel" },
	{ id: "work", es: "El trabajo", en: "Work" },
	{ id: "weekend", es: "Planes para el fin de semana", en: "Weekend plans" },
	{ id: "hobbies", es: "Aficiones y tiempo libre", en: "Hobbies and free time" },
] as const;

export type PresetTopicId = (typeof TOPICS)[number]["id"];
/** A preset Topic, today's news, or one the Learner typed, carried in the id itself. */
export type TopicId = PresetTopicId | "news" | `custom:${string}`;

export interface Topic {
	id: TopicId;
	es: string;
	en: string;
}

/** Separate from TOPICS because it also needs a NewsStory, so the Recap can't suggest it. */
export const NEWS_TOPIC = { id: "news", es: "Las noticias de hoy", en: "Today's news" } as const satisfies Topic;

/** One news story, as the feed gives it. All the Tutor knows about it. */
export interface NewsStory {
	title: string;
	summary: string;
	link: string;
}

/** English renderings of headlines, keyed by the Spanish headline. */
export type HeadlineGlosses = Record<string, string>;

export const NEWS_TUTOR_NAME = "Carmen";

export function tutorName(topicId: TopicId): string {
	return topicId === NEWS_TOPIC.id ? NEWS_TUTOR_NAME : "Lucía";
}

export const MAX_TOPIC_CHARS = 120;

/** The id for a Topic the Learner typed, or null if there's nothing usable in it. */
export function customTopicId(input: string): TopicId | null {
	const name = input.replace(/["\s]+/g, " ").trim().slice(0, MAX_TOPIC_CHARS).trim();
	return name ? `custom:${name}` : null;
}

export function findTopic(id: unknown): Topic | undefined {
	if (id === NEWS_TOPIC.id) return NEWS_TOPIC;
	const preset = TOPICS.find((t) => t.id === id);
	if (preset || typeof id !== "string" || !id.startsWith("custom:")) return preset;
	const customId = customTopicId(id.slice("custom:".length));
	if (!customId) return undefined;
	const name = customId.slice("custom:".length);
	return { id: customId, es: name, en: name };
}

export const ERROR_CATEGORIES = [
	"gender_agreement",
	"ser_estar",
	"verb_tense",
	"vocabulary",
	"other",
] as const;
export type ErrorCategory = (typeof ERROR_CATEGORIES)[number];

export const ERROR_CATEGORY_LABELS: Record<ErrorCategory, string> = {
	gender_agreement: "Gender and agreement",
	ser_estar: "Ser vs. estar",
	verb_tense: "Verb tenses",
	vocabulary: "Vocabulary",
	other: "Other",
};

/** One mistake found in a learner turn. */
export interface ErrorNote {
	category: ErrorCategory;
	original: string;
	corrected: string;
	explanation: string;
}

/** What the tutor returns for each turn. */
export interface TutorReply {
	spanish: string;
	gloss: string;
	/** The learner's last turn, corrected. Empty when there was nothing to correct. */
	recast: string;
	/** The recast in English, so the learner can check the correction kept their meaning. Empty when recast is. */
	recastGloss: string;
	errors: ErrorNote[];
}

export interface HistoryItem {
	role: "tutor" | "learner";
	text: string;
}

export interface Hint {
	word: string;
	lemma: string;
	meaning: string;
	example: string;
	exampleGloss: string;
}

export interface Recap {
	summary: string;
	newWords: { es: string; en: string }[];
	mistakes: { category: ErrorCategory; pattern: string; example: string; tip: string }[];
	nextTopicId: PresetTopicId;
	nextTopicReason: string;
}

/**
 * Models the Learner can pick for the Tutor, Hints and Recap. The Worker accepts only these
 * and CHAT_MODEL, so a request can't run up a bill on an expensive model.
 */
export const CHAT_MODELS = [
	{ id: "google/gemini-3.8-flash", name: "Gemini 3.8 Flash" },
	{ id: "anthropic/claude-haiku-5.5", name: "Claude Haiku 5.5" },
	{ id: "anthropic/claude-sonnet-5.5", name: "Claude Sonnet 5.5" },
	{ id: "openai/gpt-6-luna", name: "GPT-6 Luna" },
	{ id: "openai/gpt-6.1-terra", name: "GPT-6.1 Terra" },
	{ id: "z-ai/glm-5.3-flash", name: "GLM 5.3 Flash" },
	{ id: "thedrummer/skyfall-36b-v2", name: "Skyfall 36B (roleplay)" },
] as const;

export function findChatModel(id: unknown) {
	return CHAT_MODELS.find((m) => m.id === id);
}

/** OpenRouter text-to-speech model. Voice ids are model-specific, so the two live together. */
export const SPEECH_MODEL = "deepgram/aura-2";

export const TUTOR_VOICES = [
	{ id: "aura-2-silvia-es", name: "Silvia", accent: "Spain" },
	{ id: "aura-2-agustina-es", name: "Agustina", accent: "Spain" },
	{ id: "aura-2-carina-es", name: "Carina", accent: "Spain" },
	{ id: "aura-2-diana-es", name: "Diana", accent: "Spain" },
	{ id: "aura-2-olivia-es", name: "Olivia", accent: "Mexico" },
	{ id: "aura-2-estrella-es", name: "Estrella", accent: "Mexico" },
	{ id: "aura-2-celeste-es", name: "Celeste", accent: "Colombia" },
	{ id: "aura-2-gloria-es", name: "Gloria", accent: "Colombia" },
	{ id: "aura-2-antonia-es", name: "Antonia", accent: "Argentina" },
	{ id: "aura-2-selena-es", name: "Selena", accent: "Latin America" },
] as const;
export type TutorVoiceId = (typeof TUTOR_VOICES)[number]["id"];

export function findTutorVoice(id: unknown) {
	return TUTOR_VOICES.find((v) => v.id === id);
}

export interface WithUsage<T> {
	data: T;
	tokens: number;
}

export const LIMITS = {
	maxHistoryItems: 160,
	maxTextChars: 1200,
	maxAudioBytes: 4 * 1024 * 1024,
} as const;
