# Hablemos

Practise speaking Spanish with Lucía, an AI conversation partner who talks like a patient native speaker at your level.

Pick a topic, answer by voice or by typing, and she keeps the conversation going. When you make a mistake, she repeats it back correctly and carries on.

## What it does

- **Talk about anything:** choose food, travel, work, weekend plans or hobbies, or type your own topic.
- **Discuss the news:** pick one of today's BBC News Mundo headlines and talk it over with Carmen, who tells you the story at your level.
- **Speak or type:** tap to record, check the transcript, then send it.
- **Set the pace:** make Lucía easier or harder (A1 to C1), or her replies shorter or longer, in the middle of a conversation.
- **Hear the reply:** tap play on any reply, with a choice of voices and speeds.
- **Get help as you go:** show the English for a reply, or tap a single word for its meaning and an example.
- **Learn from mistakes:** each one is shown corrected, with a short explanation.
- **Finish with a recap:** new words, patterns in your mistakes, and what to talk about next.

Conversations live in your browser tab and disappear when you close it. The app stores no conversations or recordings; your text and audio go to OpenRouter and its model providers to be processed.

It's a personal project for one learner, so the hosted version is private. You can run your own copy with the steps below.

## Run it locally

You need a recent Node.js and an [OpenRouter](https://openrouter.ai) API key. Usage is billed to your key.

```sh
npm install
cp .env.example .env        # then put your OpenRouter key in .env
npm run dev                 # http://localhost:5173
```

The microphone works on `localhost` in desktop browsers.

### Google login (optional)

Login is off until you set the Google values listed in `.env.example`. After that, `http://localhost:5173` only lets in the accounts in `ALLOWED_EMAILS`.

### On your phone

Phones only allow the microphone over HTTPS:

```sh
npm run dev:phone           # prints a https://192.168.x.x:5173 address
```

Open that address on the same Wi-Fi and accept the self-signed certificate warning. **There is no login in this mode, so anyone on your network can use the app and spend your key.** Use a trusted network and stop it when you're done.

## Configure

Models and limits are under `vars` in `wrangler.json`:

| Setting | Purpose |
|---|---|
| `CHAT_MODEL` | Default model for Lucía, word hints and the recap. You can pick another in the app's settings |
| `TRANSCRIBE_MODEL` | Audio-capable model that turns speech into text |
| `SESSION_TOKEN_CAP` | The most tokens one session may use, counted in the browser. Set a hard spending limit on your OpenRouter key |

## Test

```sh
npm test                    # unit tests
npm run typecheck
npm run smoke               # real calls through the whole flow, with `npm run dev` running
```

The smoke test costs a fraction of a cent per run. With login on, pass your session cookie from the browser's dev tools, and treat it like a password: `SMOKE_COOKIE='spanish_session=...' npm run smoke`.

## Deploy

It runs on Cloudflare Workers. Change the domain in `wrangler.json` to your own, then follow [docs/deploy.md](docs/deploy.md).

## How it's built

React Router v7 and TypeScript on Cloudflare Workers. OpenRouter provides the chat and transcription models and the Deepgram Aura 2 voices, with the browser's own voices as a fallback.

- [Spec](docs/spec.md): what it does, and what might come later
- [Glossary](GLOSSARY.md): the terms used in the code
- [Decisions](docs/adr): why it's built this way
