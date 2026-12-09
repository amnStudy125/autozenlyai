# AutoZenly

Turn any idea into a short vertical explainer video: plan → voice → timing → compose → render.

This `dev` branch is a from-scratch rebuild. `main` still holds the old app that serves the live site.

## Layout

```
apps/
  cli/        Phase 1 command-line tool (new, plan, voice, timing, compose, render, make, status, studio)
  web/        Next.js app (homepage now, dashboard in Phase 2). Deployed on Vercel.
packages/
  core/       Domain types and Zod schemas (Storyboard, Timing, RenderInput),
              adapter interfaces, content hashing, project status machine. No I/O.
  pipeline/   The five steps, prompts, alignment, compose, and the make orchestrator.
  adapters/   OpenRouter and Gemini planners, ElevenLabs, Deepgram, local storage, and offline stand-ins.
  remotion/   Explainer composition, scene components, captions, templates, local renderer.
```

Phase 3 adds `apps/worker` and `apps/renderer` (Cloud Run) and cloud adapters.

## Make a video (Phase 1)

```sh
cp .env.example .env      # add OPENROUTER_API_KEY (or GEMINI_API_KEY), ELEVENLABS_API_KEY, DEEPGRAM_API_KEY
pnpm az new --topic "Why is the sky blue?" --length 30 --make
```

Without keys, add `--offline` to run every step with stand-ins (a fixed sample storyboard,
a quiet tone instead of a voice). Output lands in `projects/<slug>/output/<slug>-v<N>.mp4`.

| Command                                              | What it does                                                         |
| ---------------------------------------------------- | -------------------------------------------------------------------- |
| `pnpm az new --topic "<text>"` or `--notes notes.md` | Create `projects/<slug>/input.json` (`--make` to run everything)     |
| `pnpm az plan <slug>`                                | The planner (OpenRouter or Gemini) writes `storyboard.json`          |
| `pnpm az voice <slug>`                               | ElevenLabs audio for new or changed scenes                           |
| `pnpm az timing <slug>`                              | Deepgram word timings, aligned to the script                         |
| `pnpm az images <slug>`                              | A background picture per scene (see Pictures below)                  |
| `pnpm az compose <slug>`                             | Build `render-input.json` (frames, cues, captions)                   |
| `pnpm az render <slug>`                              | Render a new MP4 version and thumbnail                               |
| `pnpm az make <slug>`                                | All of the above; unchanged steps are skipped                        |
| `pnpm az status <slug>`                              | Each step's state, last error, renders, usage                        |
| `pnpm az studio`                                     | Remotion Studio preview (the Gallery compositions show every layout) |

Options: `--length 30|60|90`, `--tone`, `--level`, `--template`, `--voice`, `--music`, `--model`,
`--force` (ignore the cache for that step; on `make`, `--force voice render`), `--offline`.

Edit `storyboard.json` or `captions.overrides.json` (`[{ "sceneId": "s2", "wordIndex": 0, "text": "Fixed" }]`)
by hand and run `make` again: only changed scenes are re-voiced. Every run writes `logs/run-<time>.log`.

### Ideas

`pnpm az ideas personal finance` suggests 6 video topics for a broad subject, with one planner
call. Pick one and run `pnpm az new --topic "<idea>" --make`. `--offline` uses the stand-in.

### Pictures

Each scene can have a background picture that slowly zooms and pans behind the text, under a
light overlay that keeps the text readable. Scenes without one keep the plain template background.

- **Your own files:** put `pictures/s1.png`, `pictures/s2.jpg`, ... (scene ids from
  `storyboard.json`; png, jpg or webp) in the project folder and run `make`. These always win.
  Replacing a file re-renders the video.
- **Higgsfield API (optional):** set `HF_API_KEY_ID` and `HF_API_KEY_SECRET` in `.env` (or
  `IMAGE_PROVIDER=higgsfield`). The planner writes an `imagePrompt` per scene; pictures are
  cached, and a failed one only warns and is retried next run. `IMAGE_PROVIDER=none` turns it off.

### Templates and layouts

Three templates: `clean-light` (default), `bold-dark` and `chalkboard`. Pick one with
`--template` on `new`, or change `settings.templateId` in `storyboard.json` and run `make`.
Each scene uses one of 12 layouts (title card, big statement, bullet list, numbered steps,
process flow, comparison, icon grid, timeline, big number, bar chart, quote, closing CTA).
Fonts and icons ship with the renderer, so rendering needs no network.

Each scene's `visual.description` is the planner's plain sentence about what the viewer sees,
kept for later edits. When the planner names a layout that isn't one of the 12 ("split screen",
"chart") or leaves it out, the plan step picks the closest layout from that name, the description,
the scene's role and its data, and logs `mapped visual`. Scenes with nothing else to show become
a big statement. Hand edits to `storyboard.json` must still use one of the 12 names.

### Credits and usage

Before voicing, `make` asks ElevenLabs how many characters are left on the plan and prints it
next to what the run needs. It warns when the run needs more than is left, or would leave less
than 10% of the plan. It never stops the run: scenes voiced before credits run out stay cached.
Keys without the "user read" permission skip the check. Each run that used anything prints
`used this run: ...` and adds one line to `logs/usage.jsonl` in the project folder (failed runs
too). Offline, `AUTOZENLY_OFFLINE_CREDITS=9800/10000` pretends a nearly used-up plan.

### Music

Every video gets background music that fades in and out and dips under the voice. Pick the mood
with `--music calm|upbeat|inspiring|tech|none` on `new`, or change `settings.musicMood` in
`storyboard.json` and run `make`. The track comes from, in order:

- **Your own file:** `music.mp3` (or `.m4a`, `.wav`, `.ogg`) in the project folder.
- **Your music library:** audio files in `music-library/<mood>/` at the repo root (for example
  tracks downloaded from Pixabay Music into `music-library/calm/`). Each project picks one track
  of its mood and keeps it on every run. Set `AUTOZENLY_MUSIC_DIR` to use another folder. The
  folder is git-ignored.
- **Built-in:** a simple track per mood, made in code, so music works with no downloads.

A track shorter than the video repeats with a short crossfade.

### Test set

`test/topics.json` holds 31 topics across all lengths, templates and moods. `pnpm test:pipeline`
plans each one and runs automated checks (length against the target, a quick hook, a closing
card, varied layouts, highlights that are actually spoken, picture prompts). Add `--compose` to
voice and time them too (video length, captions, cue timing), `--only sky-blue gps` or
`--limit 5` to run fewer. Projects are kept in `projects/_test/<id>` (apart from your own), so re-runs reuse earlier
work; `--fresh` starts over. Reports go to `projects/_reports/`.

`pnpm test:pipeline --scorecard` renders the 10 topics marked `"scorecard": true` and writes a
sheet to fill in while watching them. Gate 1 passes at 8 of 10 "would post" with no edits.
Real runs need the API keys in `.env`; `--offline` only checks that the tooling works.

## Develop

Requires Node 22+ and pnpm 10.

```sh
pnpm install
pnpm dev         # run the web app
pnpm test        # unit tests
pnpm typecheck
pnpm lint        # Biome (pnpm format to fix)
pnpm build
```

## Deploy

Two Vercel projects share this repository until launch:

| Vercel project                      | Builds                         | Root directory | Domain               |
| ----------------------------------- | ------------------------------ | -------------- | -------------------- |
| `autozenly` (rebuild)               | `dev` only (production branch) | `apps/web`     | autozenly.vercel.app |
| `social-media-automation` (old app) | `main` only                    | `frontend`     | www.autozenlyai.com  |

Both use Ignored Build Step = "Only build production", so each builds only its own branch.
At launch, move www.autozenlyai.com to the `autozenly` project (DNS does not change).

## Local database (Docker)

Needs Docker Desktop running.

```bash
pnpm db:up      # start MongoDB on 127.0.0.1:27017 (data kept in the "autozenly-mongo" volume)
pnpm db:setup   # create collections and indexes (safe to run again)
pnpm db:down    # stop it
```

Set `MONGODB_URI=mongodb://127.0.0.1:27017` in `.env` (see `.env.example`).

### Making videos with the worker

Set `AUTOZENLY_RUNNER=worker` in `.env` (needs `MONGODB_URI`). Generate then queues the video in MongoDB instead of making it inside the web server. Run the worker in a second terminal:

```sh
pnpm worker
```

It makes one video at a time with `pnpm az make`, keeps its lease alive while it works, and stops the run if it loses the lease.

## Worker container (Docker)

`apps/worker/Dockerfile` packages the video worker with Chrome Headless Shell (downloaded at
build time) and Remotion's bundled ffmpeg, ready for Google Cloud Run later.

```bash
docker build -f apps/worker/Dockerfile -t autozenly-worker .
# Run it against the local database (pnpm db:up), with project folders mounted:
docker run --rm --network container:autozenly-mongo \
  -e MONGODB_URI=mongodb://127.0.0.1:27017 \
  -v "$PWD/projects:/app/projects" autozenly-worker
```

Settings come from `-e` flags (the image has no `.env`): `MONGODB_URI`, `MONGODB_DB`,
`AUTOZENLY_GCS_BUCKET`, `AUTOZENLY_LIVE` and the API keys. Each job carries the
project's input and storyboard, so the worker rebuilds `/app/projects/<slug>` itself; it needs
no folder shared with the web app.
Build for Cloud Run (linux/amd64) with `pnpm worker:image`.

On Cloud Run, the cheapest way is a **job** with `AUTOZENLY_EXIT_WHEN_IDLE=1`: the web app
starts one run after queueing each video (`AUTOZENLY_WORKER_JOB`, see `.env.example`), the run
makes every waiting video and exits, and nothing runs or costs between videos. A
**worker pool** (always polling, no port) also works but costs for every hour it is on. If it ever
runs as a service instead, Cloud Run sets `PORT` and the worker answers health checks there;
it then also needs min-instances 1 and CPU always allocated. Give it at least 2 vCPU and
4 GiB: Chrome renders there, and `/app/projects` lives in memory.

Stopping: tini is PID 1 and passes SIGTERM to the worker. On SIGTERM the worker stops the
current video, marks its job failed with `WORKER_STOPPED` (nothing is retried automatically,
so nothing is paid for twice) and exits within `AUTOZENLY_SHUTDOWN_GRACE_MS` (default 8 s).
Ctrl-C when running locally still finishes the current video first; a second Ctrl-C stops it
the same way as SIGTERM.
