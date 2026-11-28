# Urban Air Quality Assistant

A GenAI web app that reads **live AQI for any place in India** and gives each
household **personalised actions for today**, each with a **reason (why)** and
an **impact**. Built for PromptWars Virtual Challenge 6. Full spec: [PRD.md](PRD.md).

**Problem.** Every winter, smog in Delhi, Noida, Mumbai and Kolkata hurts
children and seniors most. People see an AQI number but don't know what to do.

**Solution.** Real AQI data in, plain-language advice out: tailored to who
lives at home, tied to the current reading, with why and impact for every
suggestion.

## Features (PRD section 5)

| Requirement             | What the app does                                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| FR-01 Location          | "Use my location" or search any city/area in India (OpenStreetMap Nominatim, server-side)                                                                    |
| FR-02 to FR-04 Live AQI | Nearest CPCB station via data.gov.in, OpenAQ v3 as backup; AQI, PM2.5, PM10 and other pollutants; Indian NAQI category computed in code; colour **and** text |
| FR-03 Provenance        | Source, station, distance and "updated at" next to every reading; older than 3 hours is labelled stale                                                       |
| FR-05, FR-14 Profile    | 30-second household form saved in the browser; three sample profiles (Delhi parent, Kolkata seniors, Noida commuter) using live AQI                          |
| FR-06 to FR-08 Advice   | One AI call per screen load (cached 15 min): verdict chips per family group (Go / Limit / Avoid) and action cards with why and impact                        |
| FR-09 to FR-11          | Routine / Indoor / Sustainable tabs; indoor checklist; morning / afternoon / evening day plan                                                                |
| FR-12 Chat              | Follow-up questions grounded on the same live reading and profile; three suggested questions                                                                 |

## Safety rules built into the code

- **AQI only from live APIs, never from AI.** The AI gets the server's live
  reading and may only repeat numbers from it. Every reply is checked with
  Zod and a number guardrail (one retry, then rule-based advice). If every
  source fails, the app says "Live data unavailable" and shows no number.
- **Keys stay on the server** (`.env.local`, git-ignored). The browser only
  calls our own `/api/*` routes; a Content-Security-Policy (`connect-src 'self'`)
  enforces this. `npm run scan:secrets` checks the code, the git history and
  the browser bundle for keys.
- **No prompt injection.** Rules and data go in the system instructions; the
  user's chat text goes only in separate conversation turns. Place names are
  looked up on the server, so browser text never reaches the advice prompt.
- **Safe verdicts.** AI verdicts can be stricter than the NAQI baseline per
  group (children, seniors, health conditions), never looser.
- **All inputs validated** with Zod; every `/api` route is rate-limited.
- **No medical advice;** symptoms are pointed to a doctor (112 in an emergency).

## How it works

```
Browser ──► /api/aqi, /api/places, /api/recommend, /api/chat   (Next.js server)
                │                                │
                ▼                                ▼
      CPCB (data.gov.in) → OpenAQ v3       One AI adapter (src/lib/llm.ts)
      NAQI computed in code                Gemini Flash by default; Claude,
      cached 15 min                        OpenAI or DeepSeek via LLM_PROVIDER
```

| Folder            | Contents                                                      |
| ----------------- | ------------------------------------------------------------- |
| `src/lib/aqi/`    | CPCB and OpenAQ parsing, NAQI bands, nearest station, caching |
| `src/lib/advice/` | Facts, prompt, number guardrail, rule-based fallback, engine  |
| `src/lib/chat/`   | Chat prompt, schema, engine, suggested questions              |
| `src/lib/llm.ts`  | The single AI adapter (Zod-checked JSON from any provider)    |
| `src/app/api/`    | Server routes (validation, rate limits)                       |
| `src/components/` | Accessible, mobile-first UI (shadcn/ui, Tailwind)             |

## Run it

1. Install [Node.js](https://nodejs.org) 20 or newer, then `npm install`.
2. Copy `.env.example` to `.env.local` and fill in `DATA_GOV_IN_API_KEY`
   ([data.gov.in](https://data.gov.in)) and `GEMINI_API_KEY`
   ([Google AI Studio](https://aistudio.google.com)). `OPENAQ_API_KEY` is optional (backup source).
3. `npm run dev`, then open http://localhost:3000.

## Quality checks

| Command                | What it checks                                                                          |
| ---------------------- | --------------------------------------------------------------------------------------- |
| `npm run check`        | Lint (Next + jsx-a11y), TypeScript, Prettier, unit tests                                |
| `npm test`             | Vitest unit tests: AQI parsing, NAQI bands, nearest station, AI JSON checks, routes, UI |
| `npm run test:e2e`     | Playwright: full journey on phone and desktop, with axe accessibility scans             |
| `npm run scan:secrets` | No API key in code, git history or browser bundle (run after `npm run build`)           |

Stack: Next.js 16 (App Router), TypeScript strict, Tailwind CSS v4, shadcn/ui,
Zod, Vitest, Testing Library, Playwright, axe-core. Hosting: Vercel.
