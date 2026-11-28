@AGENTS.md

# Urban Air Quality Assistant

Product spec: `PRD.md`. Read the relevant section before building a feature.
The owner is not a coder: make sensible technical decisions and explain them
in plain words.

## Non-negotiable rules

1. **AQI only from live APIs, never from the AI.**
   - Primary source: CPCB real-time AQI on data.gov.in.
   - Backup: OpenAQ v3 (`X-API-Key` header). Use it automatically if CPCB
     fails, and say on screen that the backup is in use.
   - If every source fails, show "Live data unavailable". Never show a
     hard-coded, sample, random or LLM-generated number.
   - Never ask the LLM for an AQI or pollutant value. The NAQI category is
     computed in code, not by the LLM.
   - AQI numbers in the UI come from the API response, never from LLM text.
   - Use the station nearest the user. A user in one city must never get
     another city's data.
2. **Always show source, station and timestamp** next to every reading.
   Label data older than about 3 hours as stale.
3. **API keys stay on the server, in `.env.local`.**
   - `.env.local` is git-ignored. `.env.example` lists the names with empty
     values.
   - Never use the `NEXT_PUBLIC_` prefix for a secret. The browser never calls
     the AQI APIs or the LLM directly; it goes through `/api/*` routes.
4. **One AI adapter.** Every LLM call goes through one adapter
   (`createLlm().generate({ system, prompt, schema })` in `src/lib/llm.ts`). Gemini Flash is the
   default. The provider and model come from `LLM_PROVIDER` and `LLM_MODEL`,
   so switching to Claude, DeepSeek or OpenAI needs no other code change.
   Validate every LLM reply with Zod: retry once, then show a rules-based
   fallback.
5. **Every recommendation has a reason (`why`) and an impact (`impact`).**
   Advice is personalised to the household profile. It covers routines,
   indoor air and sustainable alternatives. No medical diagnosis.
6. **Mobile-first and accessible UI.**
   - Design for phone width first, then scale up.
   - WCAG AA contrast, label every input, keep the whole flow keyboard
     usable, and give icons alt text or `aria-label`.
   - Colour is never the only signal: always show the category text with
     the AQI colour.

## Stack (PRD section 9)

Next.js (App Router, `src/`) + TypeScript strict, Tailwind CSS v4,
shadcn/ui (`src/components/ui`), Zod, Vitest + Testing Library, ESLint
(Next + jsx-a11y) and Prettier. Profiles live in browser local storage.
Server cache is 15 minutes, using Next.js revalidation. Hosting is Vercel.

## Commands

- `npm run dev`: start at http://localhost:3000
- `npm test`: unit tests (Vitest)
- `npm run lint`: ESLint
- `npm run format`: Prettier
- `npm run typecheck`: TypeScript
- `npm run check`: lint, typecheck, format check and tests together

Run `npm run check` before every commit.

## Conventions

- Keep modules small. Put pure logic (AQI parsing, NAQI bands, nearest
  station, schemas) in `src/lib/` with a unit test next to it
  (`*.test.ts`).
- Validate all route inputs with Zod. Rate-limit the `/api/*` routes.
- User chat text goes in its own field. It must never be able to override
  the system prompt or the data context.
