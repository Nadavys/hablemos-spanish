# Spanish Practice App: Spec

Status: v1 built. Terms are defined in [GLOSSARY.md](../GLOSSARY.md); the reasons behind two key choices are in [docs/adr](./adr).

## Goal

The **Learner** picks a **Topic**, and the **Tutor** talks with them in Spanish at their **Level**, as a patient native speaker would. The Learner answers by voice or by typing. A **Gloss**, **Hints** and **Recasts** help along the way, and a **Recap** closes each **Session**.

## Decisions

| Area | Decision |
|---|---|
| Audience | Personal tool. In-app Google login, with an email allowlist (ADR 0003). |
| Platform | Phone browser first; desktop gets the same layout, wider. |
| Stack | React Router v7 (framework mode, server rendering) on Cloudflare Workers, strict TypeScript (ADR 0002). |
| Storage | None. A **Session** lives in React state, mirrored to `sessionStorage` so it survives an iOS tab reload, and disappears when the tab closes. Voice settings are kept in `localStorage`. |
| Level and reply length | A1 to C1 (default B1), and short, medium or long replies. Steppers above the text box change both mid-Conversation, from the next Tutor turn. Kept in `localStorage`. |
| Input | Voice first: tap to talk, tap to stop. The transcript lands in the text box for editing, then the Learner sends it. Typing always works. |
| LLM | OpenRouter, key held in the Worker only. Models are config values (`CHAT_MODEL`, `TRANSCRIBE_MODEL` in `wrangler.json`). The Learner can pick another chat model in the settings, from a fixed list in `domain.ts`. |
| Speech to text | An audio-capable model through OpenRouter (default Gemini 3.5 Flash Lite). The browser converts recordings to 16 kHz WAV, so iOS mp4 and Chrome webm both work. Audio is never stored. |
| Text to speech | Deepgram Aura 2 through OpenRouter, played as it arrives, only when the Learner taps play, with a voice picker and speed setting. The browser's built-in Spanish voices are the fallback, and can be picked instead. Billed per character and not counted in the **Session budget**. |
| Corrections | **Recast** only, inside the Tutor's reply. Each Learner turn with a Mistake always shows its corrected form, with its English in case the correction drifted from what the Learner meant, and **Mistakes** below it; the Recap groups them. |
| Tutor behaviour | Spanish only, even if the Learner switches to English (it supplies the word and carries on). Short replies, usually ending in a question. Starts with a **Warm-up**. |
| Gloss | Generated in the same call as each Tutor turn; hidden until tapped. Natural English. |
| Hints | Tap any word in a Tutor turn; one small LLM call, cached for the Session. |
| Latency | No streaming in v1: wait for the full reply, then speak it. Measure first. |
| Cost | **Session budget** of 60,000 tokens (`SESSION_TOKEN_CAP`), counted and shown in the browser. Monthly caps are set on the OpenRouter key itself. |
| Topics | Food and restaurants, travel, work, weekend plans, hobbies, or anything the Learner types (up to 120 characters, any language). |
| News | "Las noticias de hoy" lists current stories from the BBC News Mundo RSS feed, cached for 15 minutes. Each headline has its English underneath, at every Level: the chat model translates the whole list in one request after the Spanish is shown, also cached for 15 minutes. The Learner picks a **Story** and talks about it with Carmen. She gets only its headline and summary, must not add facts, and the Conversation links to the article. The browser sends the Story with every turn, since the server keeps nothing. |

## Session flow

1. Pick a Topic (the page is rendered on the server).
2. The Tutor opens with a Warm-up and moves into the Topic.
3. The Conversation: Learner turns (voice or text), Tutor replies with a Gloss, Recast and Mistakes.
4. "Terminar" produces the Recap: summary, new words, Mistake patterns, suggested next Topic. It can be copied as text; it is not saved. "Salir" quits straight away at any point, with no Recap.

## Later

- **Needs storage**: a vocabulary review list with spaced repetition, progress over time (minutes spoken, sessions, Mistake categories), a forgiving streak, and metrics (sessions per week, share of turns in Spanish, Recast uptake).
- A dedicated speech-to-text service for transcription accuracy.
- Streaming replies, with speech starting at the first sentence.
- Correction modes (a note after each turn, or Recap only).
- Pronunciation feedback.
- **Scenarios** (goal-based roleplay).
- Automatic end-of-speech detection.
- A model bake-off: fixed test conversations plus a rubric (natural Spanish, correct corrections, correct Gloss, right Level), rerun whenever the model or prompt changes. `npm run smoke` is the starting point.
