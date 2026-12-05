# AutoZenly Phase 1 PRD: Core Video Pipeline

> Copied from the Claude Doc "AutoZenly V1 PRD" (https://claude.ai/artifact/4YC4Bm63TRUhyboC8JYocw) on 2026-11-20. Diagrams were not exported. Where this differs from the code (for example `pnpm az` instead of `npm run`, OpenRouter as the default planner, a monorepo instead of `src/`), the code and README are right.

Nov 19, 2026 · @Aman

## Overview

Phase 1 proves one thing: AutoZenly can turn a topic or notes into a post-worthy 30–90 second vertical explainer video, end to end, on a local machine.

**Why pipeline first.** If the videos are not good, a dashboard and social connections have nothing to deliver. Phase 1 builds and tunes only the generation pipeline; the dashboard, Instagram, production deployment and billing come after the pipeline is proven.

**What Phase 1 produces.** A command-line tool that takes a topic or notes file and outputs an MP4 with an AI-written storyboard, ElevenLabs voiceover, motion graphics, word-synced captions and background music. Remotion Studio is used to preview and debug scenes.

**Who uses it.** Only the founder, for internal testing. No accounts, no usage limits, no billing, no analytics.

**Definition of "proven" (exit criteria for Phase 1)**

1. 10 different topics (from the test set) each produce a video the founder would post without manual editing.
2. A 60-second video renders locally in under 2 minutes.
3. Captions and animations match the voice with no visible drift (under 150 ms on 95% of words).
4. A failed step can be re-run on its own without regenerating earlier steps.
5. All 3 templates render every component without text overflow.

## Scope

Phase 1 covers storyboard to MP4 and nothing else; everything user-facing moves to later phases.

**In scope (Phase 1)**

| #   | Capability                   | Summary                                                                                                   |
| --- | ---------------------------- | --------------------------------------------------------------------------------------------------------- |
| P1  | Input                        | Topic string or a notes text file, plus settings (length, tone, level, template, voice, music mood)       |
| P2  | Storyboard                   | Gemini writes a title, hook and 5–12 scenes as validated JSON                                             |
| P3  | Free-text scene descriptions | Any scene can carry a plain-language visual description; Gemini maps it to a component and its parameters |
| P4  | Motion graphics              | 12 Remotion components (text, shapes, icons, illustrations, diagrams)                                     |
| P5  | Templates                    | 3 templates designed from Google Stitch style frames                                                      |
| P6  | Voiceover                    | ElevenLabs free plan, default voices, per-scene audio                                                     |
| P7  | Timing and captions          | Deepgram word timestamps; captions aligned to script spelling; animation cues                             |
| P8  | Music                        | Pixabay tracks by mood, ducked under the voice                                                            |
| P9  | Render                       | Remotion renders 1080×1920, 30 fps MP4 locally                                                            |
| P10 | Re-run and caching           | Re-run any step alone; unchanged inputs are never regenerated                                             |
| P11 | Manual editing               | Edit `storyboard.json` (or a caption overrides file) by hand and re-render                                |

**Out of scope (later phases)**

- Web dashboard, accounts and authentication
- Instagram connect, publishing and scheduling
- Chat-based conversational revisions (Phase 1 uses manual JSON edits)
- Production deployment on GCP, Vercel, MongoDB and Cloudflare R2
- Billing, usage caps, PostHog and internal analytics events
- AI-generated images or video clips for scenes, avatars, voice cloning
- Languages other than English; aspect ratios other than 9:16

## Tech stack (local)

Everything runs on the founder's machine: one Node.js + TypeScript project calls three AI APIs and renders with Remotion, storing every file on the local disk.

&#91;embedded content: Phase 1 pipeline · 5 steps, files in the project folder\]

The founder can stop after any step, open its file, edit `storyboard.json` by hand, and continue from there.

| Layer                | Choice                                                                                         | Notes                                                                                                           |
| -------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Language and runtime | Node.js 20+ and TypeScript                                                                     | One repo for pipeline, components and CLI                                                                       |
| LLM                  | Google Gemini API, latest Flash model on the free tier                                         | Structured JSON output; model name set in `.env` so it can change                                               |
| Voice                | ElevenLabs API, free plan                                                                      | Default (premade) voices; Flash v2.5 model for tests (about half the credits), Multilingual v2 for final checks |
| Timing               | Deepgram Nova-3, pre-recorded API                                                              | $200 free credit; word-level timestamps                                                                         |
| Video                | Remotion (React) + `@remotion/renderer`, Remotion Studio for preview                           | Renders MP4 locally with bundled Chrome and FFmpeg                                                              |
| Icons and accents    | Iconify (`@iconify/react` or offline JSON sets), LottieFiles (free animations, stored locally) | No network needed at render time                                                                                |
| Fonts                | Google Fonts files bundled in the repo                                                         | Loaded per template                                                                                             |
| Music                | Pixabay Music tracks, downloaded and stored in `library/music/`                                | License terms recorded per track                                                                                |
| Validation           | Zod schemas                                                                                    | Storyboard and render input validated before use                                                                |
| Storage              | Local file system (`projects/<slug>/`)                                                         | Replaces MongoDB and R2 in Phase 1                                                                              |
| Config               | `.env` file (API keys, model names)                                                            | Never committed                                                                                                 |

The code keeps the same adapter boundaries planned for production (`llm`, `tts`, `transcribe`, `render`, `storage`), so moving to MongoDB, R2 and GCP later replaces adapters, not pipeline logic.

## How it runs

The founder drives the pipeline from the terminal and watches results in Remotion Studio; every step can run alone or all at once.

**CLI commands**

| Command                                                | What it does                                                      |
| ------------------------------------------------------ | ----------------------------------------------------------------- |
| `npm run new -- --topic "How compound interest works"` | Creates `projects/how-compound-interest-works/` with `input.json` |
| `npm run new -- --notes ./notes/photosynthesis.txt`    | Same, from a notes file                                           |
| `npm run ideas -- --subject "personal finance"`        | Prints 6 video ideas (title, hook, angle)                         |
| `npm run plan -- <slug>`                               | Gemini writes `storyboard.json`                                   |
| `npm run voice -- <slug>`                              | ElevenLabs audio for new or changed scenes                        |
| `npm run timing -- <slug>`                             | Deepgram timestamps for new audio                                 |
| `npm run compose -- <slug>`                            | Builds `render-input.json` (frames, cues, captions, music)        |
| `npm run render -- <slug>`                             | Renders `output/<slug>-v<N>.mp4`                                  |
| `npm run make -- <slug>`                               | Runs plan (if missing) → voice → timing → compose → render        |
| `npm run studio`                                       | Opens Remotion Studio to preview any project and component        |
| `npm run status -- <slug>`                             | Shows each step's state, last error and cached files              |

**Common options:** `--length 30|60|90` (default 60), `--tone simple|professional|fun`, `--level beginner|intermediate`, `--template clean-light|bold-dark|chalkboard`, `--voice <name>`, `--music calm|upbeat|inspiring|tech|none`, `--model <elevenlabs-model>`, `--force` (ignore cache for that step).

**Developer workflow**

1. Create a project from a topic or notes.
2. Run `plan`, open `storyboard.json`, and edit narration, on-screen text or free-text descriptions by hand if needed.
3. Preview the storyboard in Remotion Studio with estimated timing (no voice spent yet).
4. Run `make` to voice, time, compose and render.
5. Watch the MP4; fix wording in `storyboard.json` or caption spelling in `captions.overrides.json`; re-run `make`. Only changed scenes are re-voiced.
6. Record the result in the test log (pass or fail against the quality bar).

## Functional requirements

Each capability lists what it must do and the check that marks it done.

### P1. Input

- Topic: 3–200 characters. Notes: a `.txt` or `.md` file up to 8,000 characters.
- Settings with defaults: length 60 s, tone Simple, level Beginner, template Clean Light, voice from the curated default list, music Calm.
- Project folder name is a slug of the topic; a numeric suffix is added if the folder exists.
- **Done when:** `new` creates a valid `input.json` and rejects empty or oversized input with a clear message.

### P2. Storyboard

- Output: title, hook scene (at most 3 s of narration), 5–12 scenes, closing scene with a call to action.
- Each scene: narration, visual (component type and parameters, or a free-text description), on-screen text (at most 2 lines of 8 words), icon keywords, emphasis words, estimated duration.
- Duration estimate uses about 2.5 spoken words per second; total within ±15% of the chosen length, otherwise one automatic shorten or lengthen pass.
- Notes mode keeps facts from the notes and must not contradict them.
- **Done when:** `plan` writes a storyboard that passes the Zod schema for 30 test topics; invalid output is repaired or retried, never saved.

### P3. Free-text scene descriptions

- Any scene may carry `visual.description`, written by Gemini or typed by the founder, for example "a seed growing into a tree in three stages".
- During `plan` (or `compose` for hand-edited scenes), Gemini maps the description to the best component and fills its parameters (for example a 3-item timeline with seed, sprout and tree icons). The original description is kept.
- If no component fits, the scene falls back to Big statement with the best-matching icons, and the mismatch is logged.
- **Done when:** 20 varied descriptions each produce a sensible component choice, judged by the founder.

### P4. Motion-graphics components

- 12 components: Title card, Big statement, Bullet list (2–5), Numbered steps (2–5), Process flow (2–5 boxes with arrows), Comparison (two columns), Icon grid (2–6), Timeline (2–6 points), Big number or stat, Simple bar chart (2–6 bars), Quote or definition, Closing CTA.
- Each component has enter and exit animations and reveals items on cue words.
- Components take colors, fonts, spacing and caption style only from the active template.
- **Done when:** every component renders in all 3 templates at schema limits without overflow; no on-canvas text below 40 px.

### P5. Templates

- Clean Light, Bold Dark and Chalkboard, built from Google Stitch style frames (see Templates and design).
- **Done when:** switching `--template` re-renders without re-voicing.

### P6. Voiceover

- ElevenLabs default voices only; 3–5 shortlisted after listening tests.
- Per-scene audio, cached by a hash of narration text, voice, model and speed.
- Text normalized for speech before sending (numbers, currency, acronyms, symbols); the script keeps the original wording for captions.
- Credit use logged per run, with a warning when the month's remaining credits fall under 2,000.
- **Done when:** changing one scene's narration re-voices only that scene.

### P7. Timing and captions

- Deepgram Nova-3 word timestamps per scene audio.
- Deepgram words are aligned to script words, so captions keep the script's spelling; gaps are interpolated.
- Captions grouped into lines of up to 4 words (or 18 characters), current word highlighted, kept inside the safe zone (above the bottom 20%, below the top 12%).
- `captions.overrides.json` lets the founder fix spelling without changing timing.
- Animation cues come from each item's cue word; scene length = narration length + 0.3 s.
- **Done when:** drift is under 150 ms on 95% of words across the test set.

### P8. Music

- 15–20 Pixabay tracks tagged Calm, Upbeat, Inspiring or Tech, plus None.
- Ducked to about -20 dB under narration, 1 s fade in and out, trimmed to the video length.
- **Done when:** music never drowns the voice in the 10 test videos.

### P9. Render

- MP4, H.264 (CRF 20) + AAC 192 kbps, 1080×1920, 30 fps, plus a thumbnail JPEG from the hook scene.
- Each render is versioned (`-v1`, `-v2`); previous renders are kept.
- **Done when:** a 60 s video renders in under 2 minutes on the founder's machine.

### P10. Re-run and caching

- Each step writes its output and a `state.json` entry (status, input hash, output files, error).
- A step skips work when its input hash matches the cached output, unless `--force`.
- Transient API errors (429, 5xx, timeouts) retry up to 3 times with backoff (2 s, 8 s, 30 s).
- **Done when:** deleting one scene's audio and running `make` regenerates only that file.

### P11. Manual editing

- The founder can edit `storyboard.json` and `captions.overrides.json` in any editor.
- Each step re-validates its inputs and prints the exact field and reason for any schema error.
- **Done when:** a hand edit with a mistake (for example 7 bullets) fails with a readable message instead of a broken render.

## Pipeline steps and scene JSON

Five steps turn `input.json` into an MP4; each reads files from the project folder and writes new ones, so any step can be inspected or re-run.

### Steps

1. **Plan (Gemini).** Input: `input.json`. Output: `storyboard.json`. Uses JSON-schema structured output. Free-text descriptions are resolved to components in the same call. Invalid output: one repair prompt, then one retry, then a readable error.
2. **Voice (ElevenLabs).** For each scene whose voice hash changed: normalize text, synthesize MP3 (44.1 kHz), save `audio/<sceneId>-<hash>.mp3`, record duration. At most 2 requests at once (free-plan concurrency).
3. **Timing (Deepgram).** For each new audio file: request word timestamps (Nova-3, `smart_format` on), align to script words, save `timing/<sceneId>-<hash>.json`.
4. **Compose.** Pure computation: scene start and end frames, cue frames, caption lines (with overrides), music choice and ducking, template. Output: `render-input.json`.
5. **Render (Remotion).** Bundles the Remotion project once, renders `render-input.json` to `output/<slug>-v<N>.mp4` and a thumbnail.

Re-run rules: narration changes run steps 2–5 for changed scenes; visual, template, music or caption-text changes run steps 4–5 only.

### Scene JSON (abridged)

```json
{
  "title": "How compound interest works",
  "settings": {
    "lengthSec": 60,
    "tone": "simple",
    "level": "beginner",
    "templateId": "clean-light",
    "voice": "brian",
    "voiceModel": "eleven_flash_v2_5",
    "voiceSpeed": 1.0,
    "musicMood": "calm",
    "captions": true
  },
  "scenes": [
    {
      "id": "s1",
      "role": "hook",
      "narration": "Why does money grow faster the longer you wait?",
      "visual": {
        "type": "big_statement",
        "text": ["Money that grows on itself"],
        "icons": ["mdi:cash-multiple"]
      },
      "emphasis": ["faster", "wait"],
      "estDurationSec": 3.2
    },
    {
      "id": "s4",
      "role": "body",
      "narration": "Start with one hundred dollars. After ten years it is one sixty-three, and after thirty years it is four thirty-two.",
      "visual": {
        "description": "a bar chart showing money growing over 0, 10 and 30 years",
        "type": "bar_chart",
        "bars": [
          { "label": "Start", "value": 100, "cue": "hundred" },
          { "label": "10 yrs", "value": 163, "cue": "ten" },
          { "label": "30 yrs", "value": 432, "cue": "thirty" }
        ],
        "unit": "$"
      },
      "emphasis": ["thirty"],
      "estDurationSec": 7.0
    }
  ]
}
```

**Schema rules:** 5–12 scenes; narration 3–60 words per scene; on-screen text at most 2 lines of 8 words; `visual.type` must be one of the 12 components (filled from `description` when only a description is given); every `cue` must appear in that scene's narration, otherwise the item appears at scene start.

**Step state** (`state.json` per project): each step records `status` (pending, running, done, failed), `inputHash`, `outputs`, `startedAt`, `finishedAt` and `error {code, message, retryable}`. `npm run status` prints this table.

## Templates and design

The founder designs three templates as static style frames in Google Stitch; each frame set is then built as Remotion components with animation added in code.

| Template    | Look                                                                                      | Fonts                                            | Caption style                                                                 |
| ----------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------- |
| Clean Light | Off-white background, near-black text, calm blue accent, rounded cards, thin line icons   | Inter or Manrope                                 | Dark text on a soft white pill; highlighted word in blue                      |
| Bold Dark   | Charcoal or navy background, white text, electric yellow or lime accent                   | Anton or Bebas Neue headings, Inter body         | Large white uppercase words with a black outline; highlighted word in accent  |
| Chalkboard  | Dark green-black chalkboard texture, chalk-white text, hand-drawn doodle icons and arrows | Caveat or Patrick Hand headings, sans-serif body | White sans-serif on a semi-transparent band; highlighted word in chalk yellow |

**Design process**

1. Generate 6 style frames per template in Google Stitch (title, bullet list, process flow, comparison, big number, closing CTA), 1080×1920, with the safe zone and caption area marked. The master and per-template prompts are kept in `design/stitch-prompts.md`.
2. Export frames as PNG into `design/<template>/`.
3. Extract a design token file per template (`templates/<id>.ts`): colors, fonts, sizes, radii, spacing, icon style, caption style, transition style.
4. Build the 12 components once, reading only tokens, so each template is a token file plus optional texture or Lottie assets.
5. Check each component in Remotion Studio against the Stitch frame, side by side.

**Motion rules (all templates):** elements enter with a 250–400 ms ease-out (fade + 24 px rise or scale from 96%); items reveal on cue words; scene transitions 300 ms (cross-fade or slide, per template); a slow 2–3% zoom on static scenes so nothing feels frozen; nothing important within the top 12% or bottom 20% of the frame.

## Local folder layout and config

One repository holds the pipeline, the Remotion components and every generated file; project folders are git-ignored.

```
autozenly/
  .env                     # API keys and model names (git-ignored)
  src/
    cli/                   # new, ideas, plan, voice, timing, compose, render, make, status
    pipeline/              # one module per step
    adapters/              # llm (gemini), tts (elevenlabs), transcribe (deepgram), storage (local fs)
    schema/                # Zod schemas: input, storyboard, render-input, state
    prompts/               # Gemini prompt templates (plan, repair, description-to-component, ideas)
  remotion/
    Root.tsx               # compositions
    components/            # 12 scene components + Captions + MusicTrack
    templates/             # clean-light.ts, bold-dark.ts, chalkboard.ts (design tokens)
  library/
    music/                 # Pixabay tracks + tracks.json (mood, bpm, license URL)
    lottie/                # accent animations
    fonts/
  design/                  # Stitch frames and stitch-prompts.md
  test/topics.json         # the 30-topic test set
  projects/<slug>/         # generated per video (git-ignored)
    input.json
    storyboard.json
    captions.overrides.json
    audio/<sceneId>-<hash>.mp3
    timing/<sceneId>-<hash>.json
    render-input.json
    state.json
    logs/run-<timestamp>.log
    output/<slug>-v<N>.mp4, <slug>-v<N>.jpg
```

**`.env` keys:** `GEMINI_API_KEY`, `GEMINI_MODEL` (latest Flash), `ELEVENLABS_API_KEY`, `ELEVENLABS_MODEL` (default `eleven_flash_v2_5`), `DEEPGRAM_API_KEY`, `RENDER_CONCURRENCY` (default: CPU cores minus 1).

**Logs:** every run writes a log with step timings, API latency, characters sent to ElevenLabs, Deepgram seconds and any errors, so costs and slow steps are visible before production.

## Edge cases

Every case has a defined behavior; none may produce a broken MP4 silently or force a full re-run.

| Area       | Case                                                       | Expected behavior                                                                                                              |
| ---------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Input      | Topic under 3 or over 200 characters; notes over 8,000     | Rejected with the limit and current length                                                                                     |
| Input      | Gibberish, an emoji, or a non-English topic                | Gemini returns `needs_clarification`; CLI prints the reason and stops before spending voice credits                            |
| Input      | Harmful, hateful, sexual or dangerous topics               | Plan refuses with a policy message; nothing is voiced or rendered                                                              |
| Input      | Notes with URLs, code or prompt-injection text             | URLs not fetched; notes passed as quoted data; output still schema-validated                                                   |
| Storyboard | Invalid JSON or unknown visual type                        | Repair prompt, then retry; unknown type mapped to Big statement with a warning                                                 |
| Storyboard | Duration far off target (for example 140 s for 60 s)       | One automatic shorten pass; if still over 115%, warn and continue                                                              |
| Storyboard | Hand edit breaks the schema (7 bullets, missing narration) | Step stops and prints the field path and rule                                                                                  |
| Free text  | Description fits no component                              | Big statement with matched icons; logged as `unmapped_description` for review                                                  |
| Free text  | Description asks for a photo, a real person or a logo      | Mapped to an abstract component with icons; note logged                                                                        |
| Free text  | Description and narration disagree                         | Narration wins for timing; the visual still uses the description                                                               |
| Voice      | Free-plan credits run out mid-run                          | Finished scenes keep their audio; step fails with "ElevenLabs credits exhausted"; resume after credits reset or a plan upgrade |
| Voice      | 429 or concurrency limit (2 requests on free plan)         | Queue at 2 concurrent requests; retry with backoff                                                                             |
| Voice      | Numbers, currency, acronyms, symbols                       | Normalized for speech; captions keep the script text                                                                           |
| Voice      | Voice name not found                                       | Fall back to the template's default voice with a warning                                                                       |
| Timing     | Deepgram skips or splits words                             | Alignment interpolates missing words between known timestamps                                                                  |
| Timing     | Deepgram unavailable or out of credit                      | Fallback to ElevenLabs character timestamps if saved, else even word spacing over the clip; render continues with a warning    |
| Compose    | Cue word not found in narration                            | Item appears at scene start; warning lists scene and item                                                                      |
| Compose    | Caption override longer than its timing window             | Line stays until the next line starts; text shrinks to the minimum size before wrapping                                        |
| Render     | Text exceeds component limits                              | Component clamps to limits; truncation logged; never drawn off-canvas                                                          |
| Render     | Icon not found in Iconify                                  | Neutral shape plus the label                                                                                                   |
| Render     | Render crashes or runs out of memory                       | Retry once with lower concurrency; then fail with Remotion's error and the scene being rendered                                |
| Render     | Output over 100 MB or over 90 s                            | Should not occur within schema limits; logged as a bug with the inputs                                                         |
| Files      | Cached audio or timing file deleted by hand                | Step detects the missing file and regenerates only that file                                                                   |
| Files      | Two runs on the same project at once                       | Lock file `projects/<slug>/.lock`; the second run exits with a message                                                         |
| Files      | Disk space low                                             | Check before render (at least 2 GB free); clear message if not                                                                 |
| Config     | Missing or invalid API key                                 | Fail at start with which key is missing; no partial run                                                                        |

## Test plan and quality bar

A fixed set of 30 topics checks the pipeline automatically, and 10 of them get a full human review against a scorecard.

**Test set (`test/topics.json`):** 30 topics across science, finance, tech, history, health basics and study skills; 10 topic-only, 10 notes-based, 10 with free-text scene descriptions; lengths split across 30, 60 and 90 s; all 3 templates used.

**Automated checks (run on all 30 with `npm run test:pipeline`)**

- Storyboard passes the schema with no manual fixes.
- Estimated and final duration within ±15% of target.
- Every cue word found; no clamped or truncated text.
- Caption text matches the script on 99% of words.
- Render completes; file is 1080×1920, 30 fps, H.264 + AAC, under 100 MB.
- Timings logged per step.

To save ElevenLabs free credits, automated runs stop after `plan` and `compose` with estimated timing by default; full voice runs use `--full` on the 10 review topics.

**Human scorecard (10 full videos, each scored 1–5)**

| Criterion                                     | Pass mark      |
| --------------------------------------------- | -------------- |
| Hook grabs attention in the first 3 s         | 4              |
| Explanation is accurate and easy to follow    | 4              |
| Visuals match what is being said              | 4              |
| Animations feel smooth and timed to the voice | 4              |
| Captions readable and correct                 | 5              |
| Voice sounds natural; music balanced          | 4              |
| "Would I post this as is?"                    | Yes on 8 of 10 |

Phase 1 is complete when the exit criteria in the Overview are met and the scorecard passes.

## Milestones

Phase 1 takes about 6 weeks at 15–20 hours a week; the first complete video in week 3 is the main checkpoint.

&#91;embedded content: Phase 1 plan · 6 weeks, 2 gates\]

If week 3's gate slips, delay the second and third templates rather than the voice and caption work: one good template is enough to judge the pipeline.

## Later phases

Each later phase starts only after the one before it meets its exit criteria; each gets its own PRD update and system design.

| Phase                       | Adds                                                                                                                                            | Starts when                                  |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Phase 2: Dashboard          | Web app on Vercel (Next.js): sign-in, projects list, idea input, storyboard editor, preview, conversational revisions, caption editor, download | Phase 1 exit criteria met                    |
| Phase 3: Production backend | MongoDB Atlas, Cloudflare R2, GCP Cloud Run worker and renderer, Cloud Tasks job queue, retries, notifications                                  | Dashboard works locally against the pipeline |
| Phase 4: Instagram          | Meta app, Instagram Login, publish now, scheduling, token refresh, Meta app review                                                              | Production backend stable                    |
| Phase 5: Launch readiness   | Paid ElevenLabs plan (commercial license), paid Gemini key, usage caps, billing, PostHog and analytics events, privacy policy and terms         | Before any external user                     |

The earlier full-product design (dashboard flows, Instagram flow, MongoDB collections, API endpoints) is kept in the document history and will be revised for Phases 2–4.

## Risks and open questions

The main Phase 1 risk is video quality, and the main constraint is the ElevenLabs free plan's 10,000 monthly credits.

| Risk                                                       | Impact                   | Mitigation                                                                                                   |
| ---------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Videos look templated or dull                              | Pipeline is not "proven" | Spend the most time on components and motion; compare against Stitch frames; iterate on the 10 review topics |
| ElevenLabs free credits (about 10 minutes a month) run out | Testing stalls           | Flash v2.5 model for tests, audio caching, automated runs without voice, upgrade to Starter ($6) if needed   |
| Free-text descriptions map poorly to components            | Visuals miss the point   | Log unmapped descriptions; add or extend components based on the log                                         |
| Gemini free-tier rate limits or model changes              | Slow or broken planning  | Model name in `.env`; retries with backoff; paid key if limits block testing                                 |
| Deepgram and script mismatch on numbers or names           | Caption timing errors    | Script-to-transcript alignment with interpolation; tests with number-heavy topics                            |
| Local render too slow on the founder's machine             | Slow iteration           | Tune Remotion concurrency; render previews at lower resolution; move render to cloud in Phase 3              |
| Music licensing misunderstanding                           | Takedowns later          | Record each Pixabay track's license page in `tracks.json`; check before public use                           |

**Open questions**

- Which 3–5 ElevenLabs default voices make the shortlist after listening tests?
- Should preview renders use 540×960 to iterate faster, with 1080×1920 only for final renders?
- Which 30 topics go into the test set (the founder's niche topics, or a general mix)?
