# PRD: Urban Air Quality Assistant

Nov 28, 2026 · @Kabulsha

## 1. Overview

The Urban Air Quality Assistant is a GenAI web app that reads **live AQI for any Indian location** and gives each household **personalised, justified actions** for the day: when to go out, how to commute, and how to clean the air at home.

**Problem.** Every winter, smog in cities such as Delhi, Noida, Mumbai and Kolkata hurts children and senior citizens most. People see an AQI number but don't know what to do about it. Air purifiers show a reading but recommend nothing.

**Solution in one line.** Real AQI data in, plain-language advice out: personalised to the household, tied to the current reading, with the reason and impact for every suggestion.

**Context.** Built for PromptWars Virtual Challenge 6 (Hack2skill). Individual entry, two-week build window, judged on code quality and then on a working prototype. Source: the Challenge 6 explainer session.

## 2. Goals, non-goals and success metrics

**Goals**

1. Show live AQI and pollutants (PM2.5, PM10 and others) for any location in India, with the source and timestamp.
2. Give personalised recommendations that differ by household, lifestyle and location.
3. Cover all three areas: low-emission routines, indoor air quality, and sustainable alternatives.
4. Explain the **why** and the **impact** of every recommendation.
5. Keep it simple enough that any normal user knows what to do in under a minute.

**Non-goals**

- Generating or predicting AQI values with an LLM.
- Using static, sample or random pollution data in the live app.
- Reading indoor sensors (not expected; indoor advice works from outdoor data plus the household).
- Medical diagnosis or treatment advice.
- Native mobile apps (one responsive web app is enough).

**Success metrics (for the hackathon)**

| Metric | Target |
| --- | --- |
| Live data | 100% of AQI shown comes from an API call, with source and timestamp visible |
| Personalisation | Two different profiles in the same city get visibly different advice |
| Location accuracy | A user in city A never sees advice based on city B |
| Justification | Every recommendation has a reason and an impact line |
| Code score | Clean, tested, secure, accessible code (the automated criteria) |
| Prototype check | Every feature in the video works on the deployed link |

## 3. Target users and personas

The primary user is a **household decision-maker in a polluted Indian city**. The app serves individuals, families and communities through one household profile.

| Persona | Example | Main question | What the app must do |
| --- | --- | --- | --- |
| Parent | Mother in Delhi, two children aged 6 and 9 | Can my children play outside this evening? | Give a go / limit / stay-indoors call for the time slot, with indoor activity ideas |
| Senior citizen | Retired man in Kolkata, morning walker | Is my morning walk safe today? | Give more cautious thresholds and suggest the best time window or an indoor alternative |
| Working professional | IT employee in Noida, 18 km daily commute | How should I commute today? | Suggest metro, carpool or a later start, with mask and office purifier tips |
| Student | College student in Mumbai, plays cricket | Should we practise outdoors? | Suggest the safest slot or moving practice indoors |
| Community lead | RWA secretary in a housing society | What should our society do this week? | Give shareable, group-level advice (carpool groups, no waste burning, plants in common areas) |

**Personalisation rule.** Same city, different profile, different advice. A commuter and a family with two small children must never get identical recommendations.

## 4. User stories

| ID | As a… | I want to… | So that… |
| --- | --- | --- | --- |
| US-01 | any user | detect my location or pick my city | I see AQI for where I actually live |
| US-02 | any user | see the current AQI, PM2.5 and PM10 with source and time | I trust the reading and know how fresh it is |
| US-03 | parent | ask if my child can play outside this evening | I can decide quickly and safely |
| US-04 | senior citizen | get cautious advice for my morning walk | I avoid the worst exposure |
| US-05 | commuter | get commute options for today's AQI | I reduce my exposure and my emissions |
| US-06 | any user | get indoor air tips for my home | I can lower pollution inside the house |
| US-07 | any user | see why each tip is given and its impact | I understand the benefit and act on it |
| US-08 | any user | get a morning / afternoon / evening plan | I can plan the whole day around air quality |
| US-09 | any user | ask follow-up questions in chat | I can get answers for my own situation |
| US-10 | returning user | have my household profile saved | I don't re-enter details every day |
| US-11 | Hindi or Telugu speaker | read advice in my language (optional) | I understand it fully |
| US-12 | evaluator | load sample profiles and inputs | I can test every feature fast |

## 5. Functional requirements

P0 = must have for submission, P1 = should have, P2 = nice to have.

| ID | Module | Requirement | Priority |
| --- | --- | --- | --- |
| FR-01 | Location | Detect location via browser geolocation, with manual city/area search as fallback; cover all of India | P0 |
| FR-02 | Live AQI | Fetch real-time AQI, PM2.5, PM10 (and NO2, O3, SO2, CO where available) from the nearest station | P0 |
| FR-03 | Live AQI | Show data source name, station name and last-updated timestamp next to every reading | P0 |
| FR-04 | Live AQI | Show AQI category with Indian NAQI bands and colours (Good to Severe) | P0 |
| FR-05 | Profile | Household profile: city, members (children, seniors, adults), commute mode and distance, outdoor habits, home features (purifier, plants, ventilation) | P0 |
| FR-06 | Recommendations | GenAI turns live AQI + profile into personalised actions for routines, indoor air and sustainable alternatives | P0 |
| FR-07 | Recommendations | Every action shows a reason ("why") and an impact line (exposure or emission reduced) | P0 |
| FR-08 | Recommendations | Activity verdict for each group (e.g. children outdoors: go / limit / avoid) | P0 |
| FR-09 | Indoor guidance | Indoor air checklist tied to current AQI: windows, purifier use, plants, cooking and incense habits, wet mopping | P0 |
| FR-10 | Sustainable planner | Suggest public transport, carpooling, combining trips, skipping unneeded trips, with impact | P0 |
| FR-11 | Daily planner | Morning / afternoon / evening plan based on AQI and forecast (if the API gives one) | P1 |
| FR-12 | Chat | Conversational assistant for follow-up questions, grounded on the same live data and profile | P1 |
| FR-13 | Persistence | Save profile and recent recommendations (Firebase or local storage) | P1 |
| FR-14 | Sample data | "Try a sample profile" buttons (parent in Delhi, senior in Kolkata, commuter in Noida) for evaluators | P1 |
| FR-15 | Language | Multilingual output (Hindi, Telugu, etc.) | P2 |
| FR-16 | Alerts | Optional alert when AQI crosses a user-set threshold | P2 |
| FR-17 | Community | Shareable summary card for a housing society or WhatsApp group | P2 |

Any extra feature must use GenAI and stay tied to the problem statement.

## 6. Data sources and data rules

All AQI numbers come from live APIs. The LLM only interprets them, never creates them.

| Source | Role | What it gives | Access |
| --- | --- | --- | --- |
| [CPCB real-time AQI via data.gov.in](https://data.gov.in/resource/real-time-air-quality-index-various-locations) | Primary (official India data) | Hourly station readings: PM2.5, PM10, NO2, SO2, CO, O3 | Free API key from a data.gov.in account |
| [OpenAQ API v3](https://docs.openaq.org/using-the-api/api-key) | Secondary / fallback | Latest readings by location or nearby coordinates (`/v3/locations`, `/locations/{id}/latest`) | Free key, sent in the `X-API-Key` header |
| WAQI (aqicn.org) | Optional fallback | City or geo-coordinate AQI feed, sometimes a forecast | Free token |
| Browser geolocation + a geocoding API | Location | Lat/long to city and nearest station | Free |
| Weather API (optional) | Context | Wind, temperature, humidity for better timing advice | Free tier |

**Data rules (from the explainer session)**

1. Real-time data only. No hard-coded, predefined or random AQI in the live app.
2. Never ask Gemini or any LLM for the AQI value.
3. Show the source name, station and last-updated timestamp on every reading.
4. Cover every Indian location: pick the nearest station to the user. A Mumbai user must never get Delhi data.
5. If the primary API fails, use the fallback and say so. If all fail, show a clear "data unavailable" message, never a made-up number.
6. Stale data (older than about 3 hours) is labelled as stale.
7. Sample profiles for evaluators are allowed, but the AQI behind them is still fetched live.

**AQI bands used (Indian NAQI)**

| AQI | Category | Default advice tone |
| --- | --- | --- |
| 0–50 | Good | Normal activity |
| 51–100 | Satisfactory | Sensitive groups take minor care |
| 101–200 | Moderate | Limit long outdoor exertion for children and seniors |
| 201–300 | Poor | Cut outdoor time, mask outdoors, purifier on |
| 301–400 | Very Poor | Avoid outdoor activity for sensitive groups |
| 401–500 | Severe | Stay indoors, seal windows, avoid all outdoor exertion |

## 7. GenAI design

An LLM of your choice is the reasoning layer: Gemini, Claude, DeepSeek, OpenAI GPT, Llama or any other. It receives **facts from the backend** and returns **structured advice**. It never fetches or invents data.

**Model and tool choice (flexible)**

- **Coding agent (build time):** Claude Code, using the existing subscription. Other AI coding tools stay allowed if a task suits them better.
- **Default runtime model:** Gemini Flash via the Gemini API free tier. It costs nothing to start, keeps the deployed app working during evaluation, and matches the Google stack named in the session (Cloud Run, Firebase, Vertex AI).
- **Switch when the situation needs it:** Claude, DeepSeek, OpenAI GPT or an open model, e.g. for better reasoning, a free-tier limit being hit, or a paid key being available. The Claude Code subscription does not cover API calls from the deployed app; Claude at runtime needs a separate API key.
- **Provider-agnostic design:** the backend calls the model through one small adapter (`llm.generate(prompt, schema)`). The provider and model come from environment variables (`LLM_PROVIDER`, `LLM_MODEL`), so switching needs no code change.
- **Free-tier protection:** cache each recommendation for about 15 minutes per station and profile, make one LLM call per screen load, and show a clear "busy, try again shortly" message on a rate-limit error. An optional second provider can take over automatically.
- **Documentation:** the LinkedIn post and README name the coding tool and runtime model actually used and why they were chosen, as the challenge requires.

**Prompt flow**

1. Backend fetches live AQI + pollutants + timestamp for the user's nearest station.
2. Backend computes the NAQI category in code (not by the LLM).
3. Backend builds the prompt context: AQI facts, category, time of day, household profile, optional weather.
4. The LLM returns JSON: `verdicts[]` (per group), `actions[]` (each with `area`, `action`, `why`, `impact`, `priority`), `day_plan` (morning / afternoon / evening), `summary`.
5. Backend validates the JSON against a schema, then the UI renders it.
6. Chat follow-ups reuse the same context, so answers stay grounded in the same live reading.

**System prompt essentials**

- Use only the AQI values given; never state a number that isn't in the context.
- Tailor every action to the household members and their routines.
- Each action must include a reason and a concrete impact (exposure cut or emissions saved).
- Be more cautious for children, seniors and anyone the user marks as sensitive.
- Use practical Indian options: metro, auto, carpool, N95 masks, tulsi, money plant and snake plant, wet mopping, avoiding agarbatti and dhoop on bad days.
- No medical diagnosis; for symptoms, advise seeing a doctor.
- Reply in the user's chosen language.

**Guardrails**

| Risk | Control |
| --- | --- |
| LLM invents AQI | AQI shown in the UI comes from the API response, never from LLM text; numbers in LLM text are checked against the context |
| Same advice for everyone | Profile fields are required in the prompt; test with two profiles in one city |
| Unsafe health claims | System prompt bans diagnosis; a fixed disclaimer line in the UI |
| Prompt injection via chat | User text goes in a separate field; the system prompt and data context can't be overridden |
| Bad or empty JSON | Schema validation, one retry, then a rules-based fallback message |

## 8. UX and user flow

A new user should get personalised advice in under 60 seconds and three taps.

**Main flow**

1. **Landing:** "Use my location" button plus a city search box, and "Try a sample profile" links.
2. **Quick profile (about 30 seconds):** who lives at home (children, seniors, adults), commute mode and distance, outdoor habits, home features (purifier, plants). Saved for next time.
3. **Today screen:**
   - AQI card: number, NAQI category colour, main pollutant, PM2.5/PM10, source, station and "updated at" time.
   - Verdict chips per member, e.g. "Kids outdoors: Avoid", "Morning walk: After 11 am".
   - Action cards in three tabs (Routine, Indoor, Sustainable). Each card shows the action, why, and impact.
   - Day plan: morning / afternoon / evening strip.
4. **Ask the assistant:** chat box with suggested questions ("Can my son play cricket at 5 pm?").
5. **Settings:** edit profile, language, optional AQI alert threshold.

**UX principles**

- Plain language; no jargon without a one-line explanation.
- Colour is never the only signal; category text always shows (accessibility).
- Mobile-first responsive layout; one device type is enough, but it should work on both.
- Keyboard navigable, labelled inputs, good contrast, alt text on icons.

## 9. Architecture and tech stack

All external calls go through the backend, so API keys stay server-side and the LLM only sees facts the backend fetched.

&#91;embedded content: system architecture · 6 components\]

The frontend never calls the LLM or the AQI APIs directly; the backend fetches, caches, computes the AQI band, then asks the LLM to explain.

**Final tech stack (decided, non-coder friendly).** One app, one language (TypeScript), one deploy. Claude Code writes all the code; you only follow the build guide in section 13.

| Layer | Decision | In plain words |
| --- | --- | --- |
| Coding agent | Claude Code | Writes, tests and deploys the code from your prompts |
| App framework | Next.js + TypeScript | Screens and server in one project, so fewer moving parts |
| Look and feel | Tailwind CSS + shadcn/ui | Ready-made clean, accessible buttons, cards and forms |
| Server routes | Next.js API routes: `/api/aqi`, `/api/recommend`, `/api/chat` | The hidden part that fetches data and talks to the AI; keys stay here |
| AI model | Gemini Flash (Google AI Studio key, free tier) | Turns live AQI + household profile into advice |
| AI switch | One adapter file; change `LLM_PROVIDER` to use Claude, DeepSeek or OpenAI | Swap the AI later without touching code |
| AI output check | Zod | Rejects broken AI answers before they reach the screen |
| Live AQI (primary) | CPCB real-time API on data.gov.in | Official government readings |
| Live AQI (backup) | OpenAQ v3 | Used automatically if CPCB is down |
| Location | Browser location + OpenStreetMap Nominatim | Finds the user's city for free, no key |
| Saving the profile | Browser local storage | Remembered on the user's device; no login or database to manage |
| Speed / limits | 15-minute cache on the server | Fewer API and AI calls, so free tiers last |
| Tests | Vitest (unit) + Playwright (one full user journey) | Automatic checks that count towards the score |
| Code quality | TypeScript strict, ESLint, Prettier | Tidy, consistent code for the code-quality score |
| Accessibility | eslint-plugin-jsx-a11y + Lighthouse check | Keyboard use, contrast, labels |
| Security | `.env.local` for keys, Zod input checks, rate limiting, secret scan before push | No keys leak to the browser or GitHub |
| Code storage | GitHub (public repo) | Required for submission |
| Hosting | Vercel (free Hobby plan, connected to GitHub) | Gives the live link in a few clicks; no billing or command-line setup; every GitHub push redeploys |

**Left out on purpose (to keep it simple):** user login, a database, Firebase, weather data, multiple languages. Add them only if every P0 test in section 11 already passes.

Vercel is chosen over Google Cloud Run because it needs no billing setup or command line, which suits a non-technical builder. The organisers named Cloud Run only as an example; moving there later changes nothing else in the stack.

## 10. Non-functional requirements

Each requirement maps to one of the automated code-assessment criteria.

| Criterion | Requirement |
| --- | --- |
| Code quality | Clear folder structure, small modules, typed code (TypeScript or Python type hints), linting, README with setup steps |
| Security | API keys only on the backend (Secret Manager or env vars), never in frontend code or GitHub; input validation; rate limiting; CORS restricted; no secrets in the repo |
| Efficiency | Cache AQI per station for about 15 minutes; one LLM call per screen load; lazy-load chat; fast first load |
| Testing | Unit tests for AQI parsing, category mapping, nearest-station logic, JSON validation; at least one end-to-end test of the main flow |
| Accessibility | WCAG AA contrast, labels on all inputs, keyboard navigation, text plus colour for AQI category, screen-reader friendly cards |
| Problem alignment | Every screen ties back to live AQI + personalised, justified advice for routines, indoor air or sustainable choices |
| Reliability | Fallback data source, clear error states, no crash when an API is down |
| Privacy | Location used only to find the nearest station; profile stored per user, deletable |

## 11. Acceptance criteria and test plan

The build is accepted when every P0 test below passes on the deployed link.

| Test | Steps | Expected result |
| --- | --- | --- |
| T1 Live data | Open app in Delhi, compare AQI with the CPCB / source site | Same value within the same hour; source + timestamp shown |
| T2 No fake data | Block the AQI API | "Data unavailable" or fallback source shown; no invented number |
| T3 Location | Search Mumbai, then Kolkata | Each shows its own station and advice; never another city's |
| T4 Personalisation | Same city: profile A (commuter, single) vs profile B (family, 2 kids) | Verdicts and actions clearly differ |
| T5 Justification | Check any 5 action cards | Each has a why and an impact line |
| T6 Three areas | Check the Today screen | Routine, Indoor and Sustainable advice all present |
| T7 Severity response | Compare a Good city with a Poor/Severe city | Advice tone and verdicts change with the AQI band |
| T8 Chat grounding | Ask "What is the AQI now?" in chat | Answer matches the AQI card exactly |
| T9 Sample profiles | Click each sample profile | Full advice loads with live AQI |
| T10 Accessibility | Keyboard-only run; contrast check | Whole flow usable; AA contrast |
| T11 Security | Inspect frontend bundle and GitHub repo | No API keys visible |

**Sample inputs to include in the README (for evaluators)**

- "I live in Delhi, my 8-year-old plays outside at 5 pm. What precautions today?"
- "Senior citizen in Kolkata, I walk at 6 am. Is it safe?"
- "I commute 18 km by car from Noida to Gurugram. Better options today?"
- "How do I improve air inside my 2BHK flat today?"

## 12. Submission, plan, risks and open questions

**Submission checklist** (3 attempts; only the last one counts)

- [ ] Deployed link (Vercel) working on mobile and laptop
- [ ] Public GitHub repo with README, setup steps, sample inputs, test instructions, no secrets
- [ ] LinkedIn post: tools used and why, architecture, prompt flow, how prompts evolved, what GenAI did vs what I did (prompt excerpt optional)
- [ ] Screen-recording video showing every P0 feature working with live data
- [ ] Optional Instagram reel

**Build plan (14-day window)**

1. Days 1–2: confirm API keys (data.gov.in, OpenAQ, Gemini), set up the repo with Claude Code, nearest-station logic, AQI card with source + timestamp.
2. Days 3–5: household profile, LLM recommendation engine with JSON output, action cards with why + impact.
3. Days 6–8: indoor guidance, sustainable planner, day plan, chat grounded on live data.
4. Days 9–10: tests, accessibility pass, security review, caching and fallback.
5. Days 11–12: deploy, sample profiles, README, first submission to see the code score.
6. Days 13–14: fix from score feedback, record video, publish LinkedIn post, final submission.

**Risks**

| Risk | Impact | Mitigation |
| --- | --- | --- |
| CPCB / data.gov.in API slow or down | No live data in demo | OpenAQ / WAQI fallback; cache; clear error state |
| Some towns have no nearby station | Weak coverage | Use nearest station with distance shown |
| LLM gives generic advice | Fails personalisation check | Required profile fields, structured output, two-profile test |
| API keys leak in repo | Disqualification risk, security score drop | Backend-only keys, `.gitignore`, secret scan before push |
| Last attempt scores lower than earlier | Lower final rank | Only submit the final attempt after all tests pass |

**Open questions**

- Which persona leads the demo video: parent, senior or commuter?
- Is multilingual output (Hindi/Telugu) worth adding in this window?
- Is there a reliable free AQI forecast source for India for the day plan?
- Decided: the profile is saved in browser local storage; Firebase is not used in the MVP.

**Sources:** PromptWars Virtual Challenge 6 explainer session (Hack2skill, YouTube); [CPCB real-time AQI on data.gov.in](https://data.gov.in/resource/real-time-air-quality-index-various-locations); [OpenAQ API key docs](https://docs.openaq.org/using-the-api/api-key).

## 13. Build guide for a non-coder (Claude Code)

You never write code. You paste these prompts into Claude Code one at a time, then check the result in your browser.

**How to work with Claude Code**

- One prompt at a time; wait until it finishes and says what it did.
- If you see an error, copy it and say: "Fix this error: \<paste>".
- After each step, say: "Explain in simple words what changed, then commit this step to git."
- When it asks permission to run a command, read the one-line reason, then allow it.
- Never paste API keys into LinkedIn, GitHub or the video. Keys go only where Claude Code tells you (`.env.local` on your laptop, Environment Variables on Vercel).

**Step 0: One-time setup (accounts and keys)**

- [ ] Install [Node.js](https://nodejs.org) (choose the LTS version) and [Git](https://git-scm.com/downloads)
- [ ] Install Claude Code and sign in with your subscription ([setup guide](https://docs.claude.com/en/docs/claude-code/overview))
- [ ] Create a [GitHub](https://github.com) account
- [ ] Get a Gemini API key from [Google AI Studio](https://aistudio.google.com)
- [ ] Get an API key from [data.gov.in](https://data.gov.in) (sign up, then My Account)
- [ ] Get an OpenAQ API key ([register here](https://explore.openaq.org/register))
- [ ] Create a [Vercel](https://vercel.com) account using "Continue with GitHub" (free Hobby plan)
- [ ] Make a new empty folder, e.g. `air-quality-assistant`, and save this PRD inside it as `PRD.md` (download this doc as Markdown)
- [ ] Open a terminal in that folder and type `claude`

**Step 1: Start the project**

```text
Read PRD.md in this folder. It is my product spec; I am not a coder, so take sensible technical decisions yourself and explain them simply.
Create a Next.js app with TypeScript, Tailwind CSS and shadcn/ui here, exactly as in PRD section 9.
Create a CLAUDE.md that records the key rules: AQI only from live APIs (CPCB on data.gov.in first, OpenAQ v3 as backup), never from the AI; always show source, station and timestamp; all API keys only on the server in .env.local; the AI is called through one adapter with Gemini Flash as default; mobile-first and accessible UI; every recommendation has a reason and an impact.
Add .env.local to .gitignore and create .env.example with empty key names. Set up ESLint, Prettier and Vitest. Initialise git and commit.
Then tell me how to run the app and open it in my browser.
```

Check: the app opens at `http://localhost:3000`.

**Step 2: Live air quality**

```text
Build PRD requirements FR-01 to FR-04 and the data rules in section 6.
Create the server route /api/aqi: take latitude/longitude or a city name, find the nearest CPCB station via data.gov.in, fall back to OpenAQ v3 if CPCB fails, and return AQI, PM2.5, PM10, other pollutants, station, source and timestamp. Work out the Indian NAQI category in code. Cache results for 15 minutes.
On the home screen: a "Use my location" button plus a city search (OpenStreetMap Nominatim), and an AQI card with colour plus category text, source, station and "updated at" time.
If every source fails, show "Live data unavailable", never a made-up number. Write unit tests.
Ask me for the data.gov.in and OpenAQ keys and tell me exactly where to paste them.
```

Check: Delhi and Mumbai show different readings, close to the [official CPCB AQI site](https://airquality.cpcb.gov.in/AQI_India/) for the same hour.

**Step 3: Household profile and sample profiles**

```text
Build FR-05 and FR-14. Add a quick profile form (about 30 seconds): who lives at home (children, seniors, adults), commute mode and distance, outdoor habits, and home features (air purifier, plants). Save it in browser local storage.
Add three "Try a sample profile" buttons: parent with two children in Delhi, senior morning walker in Kolkata, car commuter in Noida. Sample profiles still use live AQI.
Make the form accessible: labels, keyboard use, clear errors.
```

Check: the profile is remembered after you refresh the page.

**Step 4: AI recommendation engine**

```text
Build FR-06, FR-07 and FR-08 using PRD section 7.
Create one AI adapter file. Use Gemini Flash by default, chosen with LLM_PROVIDER and LLM_MODEL in .env.local, so Claude, DeepSeek or OpenAI can be added later without other code changes.
Create the server route /api/recommend: send the live AQI facts plus the profile, ask for the JSON format in section 7, check the reply with Zod, retry once, and show a friendly message if it still fails. One AI call per screen load, cached for 15 minutes.
Show verdict chips per family member and action cards, each with the action, why, and impact.
The AI must never state an AQI number that is not in the data you sent it. Ask me for the Gemini key.
```

Check: the parent and commuter sample profiles get clearly different advice.

**Step 5: Indoor, sustainable and day plan**

```text
Build FR-09, FR-10 and FR-11. Put the advice in three tabs: Routine, Indoor, Sustainable. Add a morning / afternoon / evening day plan strip. Every card keeps its why and impact lines. Use practical Indian examples from PRD section 7.
```

Check: all three tabs and the day plan show for every sample profile.

**Step 6: Chat assistant**

```text
Build FR-12: a chat box with three suggested questions. Answers must use the same live AQI and profile as the main screen. Keep user text separate from the system instructions so nobody can trick the AI. Add a short "not medical advice" line.
```

Check: ask "What is the AQI now?" and the answer matches the AQI card exactly.

**Step 7: Quality, security and accessibility pass**

```text
Prepare for the automated code score (code quality, security, efficiency, testing, accessibility, problem alignment).
Run lint and fix everything. Add unit tests for AQI parsing, NAQI bands, nearest station and AI JSON checks, plus one Playwright test of the full journey.
Check no API key reaches the browser, validate all inputs, add basic rate limiting, and scan for secrets.
Run an accessibility check and fix contrast, labels and keyboard issues.
Give me a simple pass/fail list.
```

**Step 8: GitHub and README**

```text
Create a public GitHub repository and push the code; guide me through any login.
Write a README with: what the app does, the architecture, how to run it, the sample inputs from PRD section 11, the data sources, the AI model and coding tools used, and how to run the tests. Make sure .env.local is not in the repo.
```

**Step 9: Deploy to Vercel**

```text
Help me deploy this app to Vercel step by step; I am not technical.
First make sure caching uses Next.js built-in revalidation (15 minutes) so it works on Vercel.
Then guide me to: sign in to Vercel with my GitHub account, import this repository, and add every key from .env.example as an Environment Variable in the Vercel dashboard (tell me each name; I will paste the values myself).
After it deploys, give me the live URL and test it. Every git push should redeploy automatically.
```

Check: the live link works on your phone and laptop.

**Step 10: Final check against the PRD**

```text
Go through every test in PRD section 11 on the live URL and give me a pass/fail table. Fix any failure, redeploy, and check again.
```

**Step 11: Submission material**

- [ ] Record a screen video showing tests T1 to T9 working on the live link
- [ ] Ask Claude to draft the LinkedIn post from this PRD (tools used and why, architecture, prompt flow, how prompts evolved, what AI did vs what you did), then edit it in your own words
- [ ] Submit the deployed link, GitHub repo, LinkedIn post and video; only the last of your 3 attempts counts, so submit when step 10 is all green

For troubleshooting (what to say to Claude Code when something breaks), see the separate [Build Guide](https://claude.ai/artifact/VauEd4TJAe3uAjMufiBRye), section 6.
