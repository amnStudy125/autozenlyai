# Project status

> **This file is the source of truth.** Every person or AI agent must update it after each step: the "Now" section, the item rows, and open PRs. Read `HANDOFF.md` for how we work.

## Now

- **Last updated:** 2026-12-09
- **Current phase:** Phase 3, Production on GCP (`autozenly-dev`, `us-central1`) + MongoDB Atlas (free tier)
- **Direction (Aman, 2026-11-30):** run everything on localhost with live AI APIs; no cloud deploy yet. Plan: `/mnt/project-files/plans/local-live-plan.md` (6 steps)
- **In progress:** Phase 2 step VQ7 (Documentary style pack) built on `feat/documentary-style` (stacked on `feat/mascot`), awaiting review. New "Documentary" style: warm paper with film grain, the scene photo as a taped cut-out card with a slow Ken Burns move, a drawn map that zooms to a pin when a scene names a place (about 90 countries, cities and regions), a marker highlight and a hand-drawn underline that draw on under statements, a hand-drawn circle on the closing line, and typewriter lower-third titles with a red kicker. Captions use a dark pill so they read on paper. Stock photos come from Pexels (free, commercial use OK) with `PEXELS_API_KEY` in `.env`: each scene searches by a few keywords from its picture description, the photo is cached in the project, and the photographer credit goes on the photo and into `photo-credits.json`. Documentary never uses AI pictures. Without the key (and on offline runs) it draws placeholder cards, so videos still render. Added to the style picker, the CLI (`--template documentary`), the templates page, and "Let AI choose" (history, news, famous people, places, real-world money stories; maths and science stay on Chalkboard). 32nd test topic "silk-road". Also from the VQ6 review: corner-mode Zeni now stands bottom-left with a gap above two-line captions. After the VQ7 review: with the mascot on, Documentary narrows the photo card and stands Zeni beside it, so Zeni never covers the title bar, headline, circle, captions or the Reels buttons (tested by layout boxes); Pexels files are only downloaded over https from images.pexels.com and up to 15 MB; one clear images log line when there's no key. Test videos (placeholder cards, no Pexels key yet), frames and `frames-mascot-on.png` in `projects/_vq7-documentary/`.
- **In progress:** "Anti-slideshow" step 1 (free code fixes, no paid APIs) on `feat/motion-pass` (stacked on `feat/documentary-style`), awaiting review. Every scene is now cut into short shots (a reframe at least every ~3.5 s, landing on a spoken word), the camera slowly pushes in and pans in each shot and gives a small punch on beats (about every 1.2 to 1.8 s, on spoken words, also in silence), the background moves the other way (parallax), small accent bursts pop in the side margins on each beat, and every scene gets a different background (5 cartoon skies, 3 hill shapes and 3 cloud layouts; 4 paper tones for Documentary; 4 shape-and-glow layouts for Clean Light, Bold Dark and Chalkboard). Flat Cartoon illustrations are bigger (600 px, 520 beside Zeni). After review: wide card layouts (lists, steps, comparisons, charts, timelines, icon grids) never zoom above 1x and their sideways move is clamped, so they stay inside the 80 px side margins and out of the Reels button column. Before/after of the real Hinglish run, an English lesson and `frames.png` in `projects/_motion-pass/`.
- **Manual testing fixes (VQ1 to VQ7, on `feat/documentary-style`):** Bold Dark captions now sit on a dark band behind the whole chunk (not only the spoken word) with outlined letters, so every word reads over bright photos; the Clean Light white pill has a thin dark ring so its edge shows on near-white photos; the offline stand-in planner now writes Hindi (Devanagari) and Hinglish (Roman captions, Devanagari voiceText) sample scripts, chosen by language. Check frames and videos in `projects/_vq-fixes/`. Awaiting re-test.
- **In code review:** Phase 2 step VQ6 (mascot v1) on `feat/mascot`. Zeni, an original AutoZenly mascot drawn in code (a round mint buddy with a leaf sprout, thick navy outline so it reads small; our own design, nothing downloaded), with 5 expressions: happy, thinking (hand on chin, thought bubbles), surprised, explaining (points at the illustration) and celebrating (arms up, confetti). It pops in, bobs, blinks, and opens and closes its mouth once per spoken word from the caption word timings. It appears on title, statement, quote and closing scenes, beside the illustration in Flat Cartoon (bottom-left corner, clear of the captions and the Reels buttons, in other styles; moved in VQ7 after review), and reacts to the content: celebrating on the last scene, thinking on questions, surprised on big facts ("!", "doubles", "myth"...), happy on the opening title, explaining otherwise. New setting `mascot` (unset = on for Flat Cartoon only): editor "Mascot" menu (Auto / On / Off) and CLI `--mascot on|off`; the server carries the request's choice onto the storyboard. Test videos, frames and `expressions.png` in `projects/_vq6-mascot/`; `MascotSheet` composition in Remotion Studio.
- **VQ5 (style picker):** built on `feat/style-picker`, sent to code review. Phase 2 step VQ5 (style picker) built on `feat/style-picker` (stacked on `feat/cartoon-style`), awaiting review. The editor's Style menu offers "Let AI choose" (the new default) plus Clean Light, Bold Dark, Chalkboard and Flat Cartoon (also in Settings and Templates); the CLI takes `--template auto`. With "Let AI choose" the script writer returns a style from the topic and audience; if it names none (or an unknown one, or the offline stand-in), a free keyword pick decides (maths/history → Chalkboard, markets/tech → Bold Dark, lessons/nature/saving money → Flat Cartoon, else Clean Light). The storyboard shows the chosen style with a "Picked by AI" tag and a menu to change it. Flat Cartoon never makes or pays for background pictures: the images step skips them for any run (editor, API or CLI), and the server makes the storyboard's style follow the request settings so they can't disagree. Also: back-to-back illustrations no longer repeat when another fits; hook words slam in from 1.25x (was 1.45x) so they stay inside the caption pill; `test/topics.json` keeps Bold Dark for the budgeting topic and adds a 31st (cartoon) topic. Test videos, frames and editor screenshots in `projects/_vq5-style/` (screenshots taken from a temporary local copy of the editor, since the real one needs Google sign-in).
- **VQ4 (Flat Cartoon):** built on `feat/cartoon-style`, sent to code review. Phase 2 step VQ4 (Flat Cartoon style pack) built on `feat/cartoon-style` (stacked on `feat/kinetic-captions`), awaiting review. New template `flat-cartoon` (cream background, navy text, orange accent, yellow caption highlight; CLI `--template flat-cartoon`; not yet in the web editor's template list, that comes with the VQ5 style picker). Everything is drawn in code (our own work, nothing downloaded): 13 animated flat illustrations (lightbulb, book, sun, plant, coins, chart, piggy bank, calendar, percent, rupee, globe, water drop, sparkle) that pop in with a bounce and float; a flat landscape background (sky, sun, clouds, two rows of hills) with parallax drift and 3 palettes taking turns; statement scenes (title, big statement, quote, closing) show a big illustration above the headline. The illustration is picked from the planner's icon names, then English/Roman Hinglish keywords, else the sparkle. Known: the Flat Cartoon style ignores scene pictures (a live run would still make them); two scenes in a row can get the same illustration. Test videos and `illustrations.png` in `projects/_vq4-cartoon/`; `ArtSheet` composition in Remotion Studio.
- **VQ3 (kinetic captions):** built on `feat/kinetic-captions`, sent to code review. Phase 2 step VQ3 (kinetic captions) built on `feat/kinetic-captions` (stacked on `feat/free-voice`), awaiting review. Caption words appear as they are spoken (real or estimated timings): "pop" (words pop up in the pill; clean-light, chalkboard) or "box" (no pill, the spoken word sits in a highlight box; bold-dark); hook-scene lines "slam" in bigger. A soft synthesised tick (`sfx/tick.wav`, our own work) plays on the first word of each line and on emphasis words, at least 10 frames apart and never on a scene change, at 0.16 volume (under the 0.28 scene-change sounds and the voice). Works for English and Roman Hinglish. Test videos in `projects/_vq3-captions/`.
- **VQ2 (free voice):** built on `feat/free-voice`, sent to code review. Phase 2 step VQ2 (free Hindi/Hinglish voice) built on `feat/free-voice` (stacked on `feat/transitions-sfx`), awaiting review (testing batched at the end). The free Kokoro-82M voice (Apache 2.0, runs locally in Python) is now the default: `AUTOZENLY_VOICE_PROVIDER=kokoro|elevenlabs` (default kokoro; ElevenLabs unchanged as the option), `KOKORO_PYTHON` (defaults to `~/autozenly-tts/.venv/bin/python`; a clear `KOKORO_NOT_SET_UP` error otherwise). Voices: hf_alpha for Hindi/Hinglish, af_heart for English. Video language `en | hi | hinglish` (CLI `--language`, a Language picker in the editor, `settings.language` in the API): Hindi writes everything in Devanagari; Hinglish writes Roman captions plus a Devanagari `voiceText` per scene that the voice reads. Caption timing uses Deepgram for English when its key is set, otherwise (and always for Hindi/Hinglish) a free length-based estimate. Offline runs use Kokoro only when `AUTOZENLY_VOICE_PROVIDER=kokoro` is set explicitly. **The live site keeps ElevenLabs**: the worker image sets `AUTOZENLY_VOICE_PROVIDER=elevenlabs` until Kokoro is added to the worker image (next step). Indic Parler-TTS deferred. Review fixes: the worker image installs `fonts-noto-core` and every template's font stack includes Noto Sans Devanagari, so Hindi text renders in the cloud (image not rebuilt yet); the offline stand-in planner writes a voiceText for Hinglish; the editor's Voice menu says it picks ElevenLabs voices only; the live cost text names the free Kokoro voice instead of ElevenLabs credits when Kokoro speaks.
- **Done, awaiting review (testing batched at the end):** VQ1 on `feat/transitions-sfx`. Phase 2 step VQ1 (video quality) on `feat/transitions-sfx`: 7 scene transitions in the renderer (push, slide, wipe, zoom, iris, blur, diagonal; 0.4 s, chosen per storyboard so they are the same every render and never repeat back to back) and a sound effect on every scene change (whoosh, swish or pop, at 0.28 volume under the voice). Voice and captions keep their timing: the next scene comes in over the end of the previous one. The sounds are synthesised in the repo (`packages/remotion/src/sfx-synth.ts`, `pnpm --filter @autozenly/remotion sfx`), no library files, see `packages/remotion/sfx/CREDITS.md`. Offline before/after videos for 3 topics made. Needs code review. Earlier: Google sign-in and daily limits merged (6 Dec); first live cloud video made (8 Dec)
- **Next step:** step 6, Aman runs 3 live test videos on his Mac (needs Docker Desktop and his keys in .env)

## Phase 2: video quality (trial route)

Confirmed by Aman on 2026-12-09. This is trial and error: Aman checks the quality and approves each step before the next one starts. Each step is built on its own branch, then (with Aman's yes at each point) goes to code review, manual testing and merge.

| Step | What                                                                                                                                             | Status                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| VQ1  | Transitions with sound: 7 transitions, whoosh/swish/pop on every scene change                                                                    | Done on `feat/transitions-sfx`, awaiting review                              |
| VQ2  | Free Hindi/Hinglish voice: Kokoro and Indic Parler-TTS side by side, Aman picks by ear, then it becomes the default with ElevenLabs as an option | Built on `feat/free-voice`, in code review (Kokoro default; Parler deferred) |
| VQ3  | Kinetic captions that pop word by word with a sound                                                                                              | Built on `feat/kinetic-captions`, in code review                             |
| VQ4  | Flat cartoon explainer style pack with free Lottie and SVG assets                                                                                | Built on `feat/cartoon-style`, in code review                                |
| VQ5  | Style picker ("Let AI choose" or pick one)                                                                                                       | Built on `feat/style-picker`, in code review                                 |
| VQ6  | Mascot v1                                                                                                                                        | In code review                                                               |
| VQ7  | Documentary style pack with free stock photos, then optional AI pictures                                                                         | Built on `feat/documentary-style`, awaiting review                           |

## Open PRs (base `dev`)

- feat/live-mode: `AUTOZENLY_LIVE=1` switch, Live badge, cost estimate, per-video character cap (`AUTOZENLY_MAX_VOICE_CHARS`)

## Deferred and later

- Rendering needs Chromium: set `REMOTION_BROWSER_EXECUTABLE` where Remotion can't download its own (e.g. no network)
- `GET /api/projects/[slug]/video`: no HTTP Range support yet, so video may not play inside Safari/iPhone (Aman: skip for now)
- Job API (`/api/projects`): check storyboard settings against each other (minor); add sign-in and a rate limit before hosting
- `/api/plan`: add sign-in and a rate limit before it calls a real LLM; confirm the Remotion licence and pass `acknowledgeRemotionLicense` to the Player (PR #38 review notes)

- Human scorecard on 10 videos: after the site is live and posting to Instagram
- Music: keep it, no Pixabay tracks for now (Aman: "later we can integrate")
- Hero demo video on the homepage: later
- **Fix before launch:** the homepage downloads about 8 MB of animated WebP on first load (brain-sleep alone is 1.5 MB). Lazy-load the off-screen cards and shrink the files (fewer frames, lower quality) or switch to video
- Small engine fixes noted in reviews: cap raw type length in the mapped-visual log; rescue valid-but-unusable layouts before a repair call; keep the credit reading when the reset date is bad; shorter credit timeout; say when a key can't read credits; six duplicate ideas should use the retry
- Vercel checks fail with "Account is blocked": unrelated, hosting is moving to AWS

Legend: ✅ done · 🟡 in progress / in review · ⬜ pending · ⏸ deferred. An item is done only after code review and manual testing pass.

## Phase 0: Foundation

| Item                                                                                                           | Status  |
| -------------------------------------------------------------------------------------------------------------- | ------- |
| Empty `dev` branch                                                                                             | ✅ done |
| pnpm + Turborepo monorepo, Biome, shared tsconfig                                                              | ✅ done |
| `packages/core`: Storyboard schema, Timing/RenderInput types, adapter interfaces, content hash, status machine | ✅ done |
| `apps/web` placeholder                                                                                         | ✅ done |
| GitHub Actions CI (lint, typecheck, test, build)                                                               | ✅ done |
| Vercel: `autozenly` project builds `dev`; old project builds only `main`                                       | ✅ done |

## Phase 1: Local pipeline (engine prototype) · Gate 1: proves value

Exit criteria (PRD): 10 test topics postable without edits · 60 s video renders in under 2 min · caption drift under 150 ms on 95% of words · any failed step re-runs alone · all 3 templates render every component without overflow.

| Item                                                                                                 | Status                                                                                 |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| P1 Input: `new` from topic (3–200 chars) or notes file (≤8,000 chars), settings, slug folder         | ✅ done                                                                                |
| `ideas` command: 6 ideas for a subject                                                               | ✅ done                                                                                |
| P2 Storyboard: OpenRouter or Gemini planner, repair/retry, duration fit, clarification and refusals  | ✅ done (real run on OpenRouter; Gemini path not yet proven, free tier was overloaded) |
| P3 Free-text scene descriptions mapped to components                                                 | ✅ done                                                                                |
| P4 Motion graphics: thin slice of 4 components (title card, big statement, bullet list, closing CTA) | ✅ done                                                                                |
| P4 Motion graphics: remaining 8 components                                                           | ✅ done                                                                                |
| P5 Templates: Clean Light (system fonts until bundled fonts land)                                    | ✅ done                                                                                |
| P5 Templates: Bold Dark, Chalkboard (Stitch style frames + token files)                              | ✅ done                                                                                |
| P6 Voiceover: normalizer + ElevenLabs, per-scene cache, 2 concurrent requests                        | ✅ done (real ElevenLabs run; timeout fix verified in tests; not yet seen live)        |
| P6 Credit logging and low-credit warning                                                             | ✅ done                                                                                |
| P7 Timing: Deepgram + alignment + fallbacks; captions with safe zone; `captions.overrides.json`      | ✅ done (real Deepgram run; caption drift not yet measured)                            |
| P8 Music: 15–20 Pixabay tracks by mood, ducking, fades                                               | 🟡 partly done (ducking, fades, library folder, built-in tracks; Pixabay to add)       |
| P9 Render: Remotion MP4 (H.264 CRF 20, AAC 192k) + thumbnail, versioned `output/<slug>-v<N>.mp4`     | ✅ done                                                                                |
| P10 Re-run and caching: per-step commands, `state.json`, hash skip, `--force`, lock file, logs       | ✅ done                                                                                |
| P11 Manual editing: readable schema errors on hand-edited files                                      | ✅ done                                                                                |
| Icons (Iconify, offline) and bundled Google Fonts                                                    | ✅ done (Lucide icons; Inter, Space Grotesk, Caveat, Kalam)                            |
| `studio` command (Remotion Studio preview) and `status` command                                      | ✅ done                                                                                |
| Test set: `test/topics.json` (32 topics) + `test:pipeline` automated checks                          | ✅ done                                                                                |
| Human scorecard on 10 full videos (8 of 10 "would post")                                             | ⏸ deferred until the site is live and posting to Instagram                             |
| First complete video with offline stand-ins                                                          | ✅ done                                                                                |
| First complete video with real APIs (PRD week-3 checkpoint)                                          | ✅ done (28 s, 1080x1920, made in 100 s on Aman's Mac)                                 |

## Phase 2: Dashboard on the local pipeline

| Item                                                   | Status                           |
| ------------------------------------------------------ | -------------------------------- |
| Home (approved dashboard design)                       | ✅ done (PR #35)                 |
| Project editor: idea → storyboard → generate → review  | ✅ done (PR #37)                 |
| `@remotion/player` preview before voice credits        | ✅ done (PR #38)                 |
| Revision chat (patch mode) + version history (last 20) | ✅ done                          |
| `queue-inproc` background runner + status polling      | ✅ done (PR #39)                 |
| Templates, Voices and music, Settings screens          | ✅ done                          |
| Public homepage (approved design)                      | ✅ done (animated cards, PR #34) |
| Beta waitlist form (saves emails)                      | ✅ done                          |

## Phase 3: Production · Gate 2: proves reliability

| Item                                                             | Status                                        |
| ---------------------------------------------------------------- | --------------------------------------------- |
| Auth.js (Google + email magic link)                              | 🟡 Google built (`feat/google-signin`)        |
| MongoDB Atlas + `repo-mongo` (collections, validators, indexes)  | ✅ done (code; Atlas M0 to link)              |
| Cloudflare R2 + `storage-r2`, signed URLs                        | ⬜ pending                                    |
| Cloud Tasks queues + `queue-cloudtasks`                          | ⬜ pending                                    |
| `apps/worker` (Cloud Run) with leases and heartbeats             | 🟡 in progress (local skeleton)               |
| `apps/renderer` (Cloud Run, Chrome + FFmpeg)                     | ⬜ pending                                    |
| Cloud Scheduler sweepers (stuck jobs, cleanup)                   | ⬜ pending                                    |
| Web API routes (projects, plan, generate, status, download, ...) | ⬜ pending                                    |
| Usage caps, rate limits                                          | 🟡 live videos/day cap (`feat/google-signin`) |
| Sentry, logging, alerts, Resend emails                           | ⬜ pending                                    |
| Terraform (`infra/`), staging + production environments          | ⬜ pending                                    |

## Phase 4: Instagram publishing

| Item                                                       | Status     |
| ---------------------------------------------------------- | ---------- |
| Instagram connect (OAuth, encrypted tokens, daily refresh) | ⬜ pending |
| Publish Reels + scheduling (posts, publish queue, sweeper) | ⬜ pending |
| Data deletion endpoint + Meta app review                   | ⬜ pending |

## Phase 5: Launch

| Item                                                            | Status     |
| --------------------------------------------------------------- | ---------- |
| Billing (Paddle or Lemon Squeezy) + webhooks                    | ⬜ pending |
| Credits ledger + refunds on failed runs                         | ⬜ pending |
| Plan-based caps                                                 | ⬜ pending |
| PostHog analytics                                               | ⬜ pending |
| Paid vendor plans (ElevenLabs, OpenRouter, Deepgram, Atlas M10) | ⬜ pending |
| Move www.autozenlyai.com to the `autozenly` Vercel project      | ⬜ pending |

## Open decisions

| Decision                                     | Status                             |
| -------------------------------------------- | ---------------------------------- |
| Product name: AutoZenly or AutoGenly         | ⬜ pending                         |
| GCP region: asia-south1 or us-central1       | ✅ `us-central1` (`autozenly-dev`) |
| Billing provider: Paddle or Lemon Squeezy    | ⬜ pending                         |
| Rate-limit store: in-memory or Upstash Redis | ⬜ pending                         |
