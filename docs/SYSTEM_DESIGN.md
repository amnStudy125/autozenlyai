# AutoZenly System Design

> Copied from the Claude Doc "AutoZenly System Design" (https://claude.ai/artifact/6wVSu5G2ecmwjvPwYkYjU2) on 2026-11-20. Diagrams were not exported. Hosting is moving from Vercel to AWS; treat GCP/Vercel parts as the earlier plan until Aman decides.

Nov 19, 2026 · @Aman

## Overview

AutoZenly is one video pipeline (plan → voice → timing → compose → render) wrapped in progressively larger shells: a local CLI in Phase 1, a dashboard in Phase 2, a cloud job system in Phase 3, Instagram publishing in Phase 4 and billing in Phase 5. The pipeline code is written once and never rewritten; each phase swaps adapters (storage, queue, database) around it.

**Design principles**

1. **Scene JSON is the single source of truth.** The LLM writes and patches a typed storyboard; every later step derives from it. Renders are reproducible from the storyboard plus cached assets.
2. **Every step is a pure-ish function with a content hash.** Inputs are hashed; if the hash matches a stored output, the step is skipped. Retries and re-renders never re-bill unchanged work.
3. **Adapters at every boundary.** `LLM`, `TTS`, `Transcriber`, `Renderer`, `Storage`, `Queue`, `Repo` (database) and `Publisher` are interfaces. Phase 1 uses local implementations; production swaps in cloud ones.
4. **Slow work is asynchronous.** Nothing user-facing waits on an AI call longer than about 10 s; generation runs as jobs with visible status.
5. **Idempotent, resumable jobs.** A job can run twice or crash midway without corrupting a project or double-publishing.
6. **Boring, managed infrastructure.** Vercel, Cloud Run, Cloud Tasks, MongoDB Atlas and Cloudflare R2: no servers to patch, scale to zero when idle.

**Stack summary:** TypeScript everywhere (Node 20+), Next.js on Vercel, Remotion for rendering, Gemini (LLM), ElevenLabs (voice), Deepgram (timing), Pixabay music, MongoDB Atlas, Cloudflare R2, GCP Cloud Run + Cloud Tasks + Cloud Scheduler + Secret Manager, Instagram Graph API.

## Phase map

Five phases, each adding one shell around the same pipeline; the two gates are where the project proves value (Phase 1) and reliability (Phase 3) before spending more.

&#91;embedded content: Phase map · 5 phases, 2 gates\]

Phases 1 and 2 cost almost nothing to run (free tiers, local machine). Recurring infrastructure cost starts in Phase 3.

## Repository structure and module boundaries

One pnpm + Turborepo monorepo holds every phase; packages depend inward on `core`, never on each other's internals.

```
autozenly/
  packages/
    core/            # domain types, Zod schemas, hashing, step contracts (no I/O)
    pipeline/        # plan, voice, timing, compose, render steps (pure logic + adapter calls)
    adapters/
      llm-gemini/    # LLM interface → Gemini
      tts-elevenlabs/
      stt-deepgram/
      storage-local/ # Phase 1
      storage-r2/    # Phase 3
      repo-file/     # Phase 1-2: JSON files
      repo-mongo/    # Phase 3+
      queue-inproc/  # Phase 2: in-process queue
      queue-cloudtasks/
      publisher-instagram/   # Phase 4
    remotion/        # compositions, 12 scene components, captions, templates (tokens)
    prompts/         # versioned Gemini prompt templates + test fixtures
  apps/
    cli/             # Phase 1: commands new/plan/voice/timing/compose/render/make/status
    web/             # Phase 2+: Next.js dashboard + web API (Vercel)
    worker/          # Phase 3+: Cloud Run job handlers (HTTP, called by Cloud Tasks)
    renderer/        # Phase 3+: Cloud Run service with Chrome + FFmpeg for Remotion
  library/           # music, lottie, fonts (synced to R2 in Phase 3)
  test/              # topic set, golden storyboards, pipeline e2e tests
  infra/             # Terraform for GCP, R2 buckets, Atlas project
```

**Adapter interfaces (in `core`)**

```ts
interface LLM {
  generateJSON<T>(
    prompt: Prompt,
    schema: ZodType<T>,
    opts?: { model?: string; temperature?: number },
  ): Promise<T>;
}
interface TTS {
  synthesize(
    text: string,
    voice: VoiceRef,
    opts: { model: string; speed: number },
  ): Promise<{ audio: Buffer; durationMs: number; charTimings?: CharTiming[] }>;
}
interface Transcriber {
  wordTimestamps(audio: Buffer, opts: { language: 'en' }): Promise<Word[]>;
}
interface Storage {
  put(key: string, body: Buffer, type: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  exists(key: string): Promise<boolean>;
  signedUrl(key: string, ttlSec: number): Promise<string>;
  delete(key: string): Promise<void>;
}
interface Renderer {
  render(
    input: RenderInput,
    out: { videoKey: string; thumbKey: string },
    onProgress: (p: number) => void,
  ): Promise<RenderResult>;
}
interface Queue {
  enqueue(job: JobRef, opts?: { delaySec?: number; dedupeKey?: string }): Promise<void>;
}
interface Repo {
  projects: ProjectRepo;
  jobs: JobRepo;
  assets: AssetRepo /* + users, posts, ... from Phase 3 */;
}
interface Publisher {
  publishReel(
    account: SocialAccount,
    videoUrl: string,
    caption: string,
  ): Promise<{ mediaId: string; permalink: string }>;
}
```

The pipeline receives a `Context { llm, tts, stt, storage, renderer, repo, log, clock }`, so the same step code runs in the CLI, the dashboard's local runner and the Cloud Run worker.

## Core domain model

Three typed documents carry a video through the system: the **Storyboard** (what to say and show), the **Timing** per scene (when each word lands) and the **RenderInput** (frame-exact instructions for Remotion).

### Storyboard (Zod, abridged)

```ts
const VisualType = z.enum([
  'title_card',
  'big_statement',
  'bullet_list',
  'numbered_steps',
  'process_flow',
  'comparison',
  'icon_grid',
  'timeline',
  'big_number',
  'bar_chart',
  'quote',
  'closing_cta',
]);

const Item = z.object({
  label: z.string().max(40),
  icon: z.string().optional(),
  value: z.number().optional(),
  cue: z.string().optional(),
});

const Visual = z.object({
  type: VisualType,
  description: z.string().max(300).optional(), // free-text, kept after mapping
  text: z.array(z.string().max(60)).max(2).optional(), // on-screen lines
  items: z.array(Item).max(6).optional(),
  left: z.array(Item).max(3).optional(),
  right: z.array(Item).max(3).optional(),
  unit: z.string().max(6).optional(),
  icons: z.array(z.string()).max(6).optional(),
});

const Scene = z.object({
  id: z.string(), // stable across edits: 's1', 's2', ...
  role: z.enum(['hook', 'body', 'closing']),
  narration: z.string().min(3).max(400),
  visual: Visual,
  emphasis: z.array(z.string()).max(4).default([]),
  estDurationSec: z.number().positive(),
});

const Settings = z.object({
  lengthSec: z.union([z.literal(30), z.literal(60), z.literal(90)]),
  tone: z.enum(['simple', 'professional', 'fun']),
  level: z.enum(['beginner', 'intermediate']),
  templateId: z.enum(['clean-light', 'bold-dark', 'chalkboard']),
  voiceId: z.string(),
  voiceModel: z.string(),
  voiceSpeed: z.number().min(0.8).max(1.2),
  musicMood: z.enum(['calm', 'upbeat', 'inspiring', 'tech', 'none']),
  captions: z.boolean(),
});

const Storyboard = z.object({
  title: z.string().max(100),
  settings: Settings,
  scenes: z.array(Scene).min(5).max(12),
  captionOverrides: z
    .array(z.object({ sceneId: z.string(), wordIndex: z.number().int(), text: z.string() }))
    .default([]),
});
```

Per-type rules are enforced with `superRefine` (for example `bullet_list` needs 2–5 `items`; `comparison` needs `left` and `right`; every `cue` must appear in that scene's narration).

### Timing and RenderInput

```ts
type Word = { text: string; startMs: number; endMs: number; confidence?: number };
type SceneTiming = { sceneId: string; audioKey: string; durationMs: number; words: Word[] }; // words aligned to script tokens

type RenderInput = {
  fps: 30;
  width: 1080;
  height: 1920;
  templateId: string;
  scenes: {
    id: string;
    fromFrame: number;
    durationFrames: number;
    audioKey: string;
    visual: Visual;
    cues: { itemIndex: number; frame: number }[];
  }[];
  captions: {
    fromFrame: number;
    toFrame: number;
    words: { text: string; frame: number; highlight: boolean }[];
  }[];
  music?: { trackKey: string; gainDb: number; duckDb: number; fadeFrames: number };
  totalFrames: number;
};
```

### Hashes (the caching keys)

| Step    | Hash inputs                                              | Output                         |
| ------- | -------------------------------------------------------- | ------------------------------ |
| Plan    | idea text + settings + prompt version + model            | storyboard                     |
| Voice   | normalized narration + voiceId + voiceModel + speed      | `audio/<sceneId>-<hash>.mp3`   |
| Timing  | voice hash + transcriber model + script tokens           | `timing/<sceneId>-<hash>.json` |
| Compose | all scene timing hashes + visuals + settings + overrides | `render-input.json`            |
| Render  | compose hash + renderer version + template version       | `renders/<renderId>.mp4`       |

Hash = SHA-256 of a canonical JSON (sorted keys), first 16 hex characters.

### Project status machine

| From                 | Event                                   | To                                                 |
| -------------------- | --------------------------------------- | -------------------------------------------------- |
| `draft`              | plan requested                          | `planning`                                         |
| `planning`           | storyboard valid                        | `draft`                                            |
| `draft` / `outdated` | generate requested                      | `voicing` (or `rendering` if only visuals changed) |
| `voicing`            | all changed scenes voiced               | `timing`                                           |
| `timing`             | all new audio timed                     | `composing` → `rendering`                          |
| `rendering`          | MP4 stored                              | `ready`                                            |
| `ready`              | storyboard, settings or captions edited | `outdated`                                         |
| any running state    | step fails after retries                | `failed` (records `failedStep`)                    |
| `failed`             | retry                                   | the failed step's running state                    |
| `ready`              | publish requested (Phase 4)             | stays `ready`; the post has its own status         |

Only one generation run per project at a time: a new run is refused (409) while a run is active, unless the client explicitly cancels it.

## Pipeline design

Each step has one input contract, one output contract and a clear rule for when it can be skipped.

### 1. Plan (Gemini)

- **Prompt structure:** system rules (role, schema summary, component catalog with when-to-use notes, duration rule of about 2.5 words per second, safety rules) + user block (idea or notes as quoted data, settings) + 2 few-shot storyboards.
- **Call:** `responseMimeType: application/json` with a JSON schema derived from the Zod schema; temperature 0.7 for ideas, 0.4 for storyboards.
- **Validate:** Zod parse → on failure, a repair prompt containing the error paths → on second failure, one fresh retry → then `failed` with `PLAN_INVALID`.
- **Free-text descriptions:** if a scene has `visual.description` but no valid parameters, a focused mapping call returns `{type, params}`; unmapped → `big_statement` + icons, logged.
- **Duration fit:** sum of `estDurationSec` outside ±15% of target → one "shorten/lengthen by N seconds" call.
- **Revisions (Phase 2+):** input = current storyboard + instruction; output = `{ summary, patch: { upsert: Scene[], delete: string[], order?: string[], settings?: Partial<Settings> } }`, validated against the merged result.

### 2. Voice (ElevenLabs)

- **Normalize** narration for speech: numbers to words ("$1.5M" → "1.5 million dollars"), years kept, acronyms spelled by a dictionary ("AI" → "A.I."), symbols (% → percent). The original text is kept for captions.
- **Per scene:** `POST /v1/text-to-speech/{voice_id}/with-timestamps` (model from settings), MP3 44.1 kHz. Save audio and the character timings (Deepgram fallback).
- **Concurrency:** 2 on the free plan, configurable; a token bucket per API key.
- **Skip rule:** voice hash exists in storage.

### 3. Timing (Deepgram + alignment)

- `POST /v1/listen?model=nova-3&smart_format=true&punctuate=true` with the scene audio → words with start and end.
- **Alignment:** tokenize script and transcript (lowercase, strip punctuation, expand numbers both sides) → Needleman–Wunsch alignment with a substitution cost based on string similarity → script words inherit matched timestamps → unmatched script words get times by linear interpolation between neighbours.
- **Fallback:** Deepgram error → ElevenLabs character timings grouped into words → else even spacing over the audio duration.
- **Skip rule:** timing hash exists.

### 4. Compose (pure computation)

- Scene durations: `durationFrames = ceil((audioMs + 300) / 1000 * 30)`; scenes laid end to end; `totalFrames` = sum.
- Cues: each item's cue word → its aligned `startMs` → frame; missing cue → staggered reveal (6 frames apart from scene start).
- Captions: words grouped greedily into lines of at most 4 words or 18 characters, breaking at punctuation; current word highlighted; overrides applied by `(sceneId, wordIndex)`.
- Music: track chosen by mood (seeded by project id so it is stable), base gain -14 dB, ducked to -20 dB under speech with 150 ms ramps, 1 s fades.

### 5. Render (Remotion)

- `bundle()` once per renderer deploy (cached), `selectComposition('Explainer', { inputProps: renderInput })`, `renderMedia({ codec: 'h264', crf: 20, audioCodec: 'aac', audioBitrate: '192k', concurrency })`.
- Assets are loaded by signed URL (Phase 3) or local path (Phase 1); fonts bundled.
- Progress callback writes to the job record at most every 2 s.
- Output: MP4 + JPEG thumbnail (frame 15 of the hook scene).

### Retries and timeouts

| Step    | Timeout        | Retries (transient)            | Permanent errors                            |
| ------- | -------------- | ------------------------------ | ------------------------------------------- |
| Plan    | 60 s           | 3 (2 s, 8 s, 30 s)             | schema invalid after repair, safety refusal |
| Voice   | 60 s per scene | 5 (5 s → 5 min)                | invalid voice, quota exhausted              |
| Timing  | 30 s per scene | 3, then fallback               | none (always falls back)                    |
| Compose | 10 s           | 1                              | schema invalid                              |
| Render  | 10 min         | 2 (lower concurrency on retry) | composition error                           |

Transient = HTTP 429, 5xx, timeouts, network resets. Each attempt is logged with step, attempt number and latency.

## Phase 1: local pipeline

Phase 1 runs entirely on the founder's machine: `apps/cli` wires the pipeline to local adapters and writes everything into a project folder.

| Concern     | Phase 1 implementation                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------------------------ |
| Entry point | `apps/cli` (commander): `new`, `ideas`, `plan`, `voice`, `timing`, `compose`, `render`, `make`, `status`, `studio` |
| Storage     | `storage-local`: keys map to `projects/<slug>/...` and `library/...`                                               |
| Repo        | `repo-file`: `input.json`, `storyboard.json`, `state.json` per project                                             |
| Queue       | none: steps run in-process, sequentially, with a per-project lock file                                             |
| Renderer    | `@remotion/renderer` in-process; Remotion Studio for preview                                                       |
| Secrets     | `.env` loaded with dotenv                                                                                          |
| Logs        | pino to `logs/run-<timestamp>.log` and pretty output to the terminal                                               |

**`state.json`**

```json
{
  "projectSlug": "how-compound-interest-works",
  "version": 3,
  "steps": {
    "plan": {
      "status": "done",
      "inputHash": "9f2c1a07b4e3d811",
      "finishedAt": "2026-11-20T10:02:11Z"
    },
    "voice": { "status": "done", "scenes": { "s1": "a1b2c3d4e5f60718", "s2": "0c9d8e7f6a5b4c3d" } },
    "timing": {
      "status": "failed",
      "error": { "code": "DEEPGRAM_TIMEOUT", "message": "timed out after 30s", "retryable": true }
    },
    "compose": { "status": "pending" },
    "render": { "status": "pending" }
  },
  "usage": { "geminiCalls": 2, "ttsChars": 912, "deepgramSec": 58.4 }
}
```

**`make` algorithm:** acquire lock → load and validate input and storyboard → for each step, compute input hash → skip if output exists for that hash → run with retries → write output, then update `state.json` atomically (write temp file, rename) → release lock. A crash leaves the last completed step recorded, so the next `make` resumes there.

## Phase 2: dashboard on the local pipeline

Phase 2 adds `apps/web` (Next.js) on top of the same pipeline, still running locally, so the UI is proven before any cloud spend.

- **Data:** `repo-file` keeps working for a single user; switching to `repo-mongo` against a free Atlas cluster is optional at the end of Phase 2.
- **Jobs:** `queue-inproc` (a small in-memory queue with persistence to `jobs.json`) runs steps in a background worker inside the Next.js dev server or a sidecar Node process.
- **Live status:** the browser polls `GET /api/projects/:id/status` every 2 s while a run is active (Server-Sent Events are a later upgrade).
- **Preview:** `@remotion/player` renders the storyboard in the browser with estimated timing before any voice credits are spent; after a render, the MP4 plays from local storage.
- **Revisions:** chat panel calls the plan step's revision mode; patches create a new version file (`versions/v<N>.json`, last 20 kept).
- **Auth:** none in Phase 2 (localhost only).

**Screens built in Phase 2:** Home (the approved dashboard design), Project editor (idea → storyboard → generate → review), Templates, Voices and music, Settings.

## Phase 3: production architecture

In production the browser talks only to Vercel; Vercel writes to MongoDB and enqueues Cloud Tasks; Cloud Run workers do all AI calls and rendering; every file lives in R2.

&#91;embedded content: Production architecture · Phase 3 onward\]

The browser never calls GCP or a vendor directly. Vercel enqueues work; Cloud Tasks delivers it to the worker or renderer; both read and write MongoDB and R2.

| Component         | Service                                                                                | Config                                                                                                 |
| ----------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Web app + web API | Vercel (Next.js App Router, Node runtime)                                              | Region close to GCP region; env vars per environment                                                   |
| Database          | MongoDB Atlas (M10 at launch; M0 free for staging)                                     | Same cloud region as Cloud Run (GCP `asia-south1` or `us-central1`); VPC peering or IP allowlist       |
| Object storage    | Cloudflare R2, buckets `az-media-<env>` (private) and `az-library` (private)           | S3 API; signed URLs; no egress fees                                                                    |
| Job queues        | Cloud Tasks: `q-plan`, `q-voice`, `q-timing`, `q-render`, `q-publish`, `q-maintenance` | Per-queue rate limits matching vendor limits (below)                                                   |
| Worker            | Cloud Run service `worker` (Node 20)                                                   | 1 vCPU, 1 GiB, concurrency 20, min 0, max 20, timeout 15 min                                           |
| Renderer          | Cloud Run service `renderer` (Node 20 + Chrome + FFmpeg image)                         | 4 vCPU, 8 GiB, concurrency 1, min 0 (1 during business hours later), max 10, timeout 15 min            |
| Scheduler         | Cloud Scheduler                                                                        | `sweep-due-posts` every 1 min, `sweep-stuck-jobs` every 5 min, `refresh-tokens` daily, `cleanup` daily |
| Secrets           | GCP Secret Manager (+ Vercel encrypted env)                                            | API keys, token encryption key, signing secrets                                                        |
| Email             | Resend                                                                                 | Render done, render failed, post failed, reconnect needed                                              |
| Monitoring        | Sentry, Cloud Logging, Atlas metrics, uptime checks                                    | Alerts to email                                                                                        |

**Queue rate limits** (start values; tune with vendor plans)

| Queue           | Max dispatches/s | Max concurrent | Retry config                          |
| --------------- | ---------------- | -------------- | ------------------------------------- |
| `q-plan`        | 5                | 10             | 3 attempts, min backoff 2 s, max 60 s |
| `q-voice`       | 2                | 4              | 6 attempts, 5 s → 5 min               |
| `q-timing`      | 5                | 10             | 4 attempts, 2 s → 60 s                |
| `q-render`      | 1                | 10             | 3 attempts, 30 s → 5 min              |
| `q-publish`     | 1                | 5              | 5 attempts, 30 s → 30 min             |
| `q-maintenance` | 1                | 2              | 3 attempts                            |

Workers authenticate Cloud Tasks by verifying the OIDC token's audience and service account; Vercel calls nothing on GCP except `tasks.create` with a dedicated service account.

## Data model (MongoDB)

One database per environment (`autozenly_dev`, `autozenly_staging`, `autozenly_prod`) with 17 collections; media lives in R2 and MongoDB stores only keys and metadata. All timestamps are UTC `Date`; ids are `ObjectId` unless noted.

| Collection                                    | Phase | Purpose                                                        |
| --------------------------------------------- | ----- | -------------------------------------------------------------- |
| `users`                                       | 3     | Account, profile, plan, limits                                 |
| `accounts`, `sessions`, `verification_tokens` | 3     | Auth.js adapter collections                                    |
| `projects`                                    | 3     | One video project: input, settings, current storyboard, status |
| `project_versions`                            | 3     | Storyboard snapshots for undo and restore (last 20)            |
| `chat_messages`                               | 3     | Revision chat and the patches it produced                      |
| `runs`                                        | 3     | One generation run (plan or generate) and its step progress    |
| `jobs`                                        | 3     | One unit of queued work (a step for one scene or one project)  |
| `assets`                                      | 3     | Audio, timing and thumbnails by content hash                   |
| `renders`                                     | 3     | Rendered MP4s per project version                              |
| `social_accounts`                             | 4     | Connected Instagram accounts and encrypted tokens              |
| `posts`                                       | 4     | Publish-now and scheduled Reels                                |
| `usage_daily`                                 | 3     | Per-user daily counters for caps and cost                      |
| `credit_ledger`                               | 5     | Append-only credit grants and spends                           |
| `subscriptions`, `billing_events`             | 5     | Plan state and idempotent webhook log                          |

### Key documents

**`projects`**

```json
{
  "_id": { "$oid": "673c9f1e2a4b8c0012ab34cd" },
  "userId": { "$oid": "673c9e002a4b8c0012ab0001" },
  "title": "How compound interest works",
  "status": "ready",
  "failedStep": null,
  "input": { "mode": "topic", "topic": "How compound interest works", "notes": null },
  "storyboard": {
    "title": "...",
    "settings": { "lengthSec": 60, "templateId": "clean-light", "voiceId": "brian", "...": "..." },
    "scenes": [],
    "captionOverrides": []
  },
  "version": 7,
  "activeRunId": null,
  "currentRenderId": { "$oid": "673ca1aa2a4b8c0012ab9999" },
  "thumbnailKey": "p/673c9f1e.../thumbs/673ca1aa.jpg",
  "durationSec": 58.4,
  "createdAt": { "$date": "2026-11-20T09:00:00Z" },
  "updatedAt": { "$date": "2026-11-20T09:14:00Z" },
  "deletedAt": null
}
```

**`runs`**: `{ _id, projectId, userId, kind: 'plan'|'generate'|'revise', baseVersion, status: 'running'|'succeeded'|'failed'|'cancelled', steps: { plan, voice, timing, compose, render: { status, total, done, progress, error } }, startedAt, finishedAt }`

**`jobs`**: `{ _id, runId, projectId, userId, type: 'plan'|'voice'|'timing'|'compose'|'render'|'publish'|'ideas'|'caption'|'maintenance', sceneId?, inputHash, status: 'queued'|'running'|'succeeded'|'failed'|'cancelled', attempt, maxAttempts, lease: { owner, until }, progress, result?, error?: { code, message, retryable }, queuedAt, startedAt, finishedAt }`

**`assets`**: `{ _id, userId, projectId, kind: 'audio'|'timing'|'thumbnail', sceneId, inputHash, r2Key, bytes, durationMs?, meta?, refCount, createdAt, lastUsedAt }`

**`renders`**: `{ _id, projectId, userId, version, composeHash, r2Key, thumbKey, bytes, durationSec, width: 1080, height: 1920, fps: 30, templateId, createdAt }`

**`social_accounts`**: `{ _id, userId, platform: 'instagram', igUserId, username, accountType, profilePicUrl, tokenCiphertext, tokenIv, tokenTag, tokenExpiresAt, status: 'active'|'needs_reconnect'|'revoked', createdAt, updatedAt }`

**`posts`**: `{ _id, userId, projectId, renderId, socialAccountId, caption, status: 'scheduled'|'publishing'|'published'|'failed'|'cancelled', scheduledAt, containerId?, mediaId?, permalink?, attempts, lock: { owner, until }, error?, createdAt, publishedAt? }`

**`usage_daily`**: `{ _id, userId, date: '2026-11-20', storyboards, revisions, renders, ttsChars, deepgramSec, renderSec, estCostUsd }`

**`credit_ledger`**: `{ _id, userId, delta, reason: 'plan_grant'|'topup'|'render'|'refund'|'admin', refType?, refId?, balanceAfter, createdAt }`

### Validators (example: `projects`)

```js
db.createCollection('projects', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['userId', 'title', 'status', 'input', 'version', 'createdAt', 'updatedAt'],
      properties: {
        userId: { bsonType: 'objectId' },
        title: { bsonType: 'string', maxLength: 100 },
        status: {
          enum: [
            'draft',
            'planning',
            'voicing',
            'timing',
            'composing',
            'rendering',
            'ready',
            'outdated',
            'failed',
          ],
        },
        version: { bsonType: 'int', minimum: 1 },
        input: {
          bsonType: 'object',
          required: ['mode'],
          properties: {
            mode: { enum: ['topic', 'notes', 'brainstorm'] },
            topic: { bsonType: ['string', 'null'], maxLength: 200 },
            notes: { bsonType: ['string', 'null'], maxLength: 8000 },
          },
        },
        deletedAt: { bsonType: ['date', 'null'] },
      },
    },
  },
  validationLevel: 'moderate',
});
```

Zod remains the main validation layer in code; `$jsonSchema` validators guard against bad writes from scripts or bugs.

### Indexes

```js
db.users.createIndex({ email: 1 }, { unique: true });

db.projects.createIndex({ userId: 1, deletedAt: 1, updatedAt: -1 }); // dashboard list
db.projects.createIndex({ userId: 1, status: 1, updatedAt: -1 }); // status filter
db.projects.createIndex({ userId: 1, title: 'text' }); // search (Atlas Search later)

db.project_versions.createIndex({ projectId: 1, version: -1 }, { unique: true });
db.chat_messages.createIndex({ projectId: 1, createdAt: 1 });

db.runs.createIndex({ projectId: 1, startedAt: -1 });
db.runs.createIndex({ status: 1, startedAt: 1 });

db.jobs.createIndex({ runId: 1, type: 1, sceneId: 1 });
db.jobs.createIndex({ status: 1, 'lease.until': 1 }); // stuck-job sweeper
db.jobs.createIndex({ type: 1, inputHash: 1, status: 1 }); // dedupe
db.jobs.createIndex({ finishedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 }); // TTL: 30 days

db.assets.createIndex({ userId: 1, kind: 1, inputHash: 1 }, { unique: true });
db.assets.createIndex({ refCount: 1, lastUsedAt: 1 }); // cleanup

db.renders.createIndex({ projectId: 1, createdAt: -1 });

db.social_accounts.createIndex({ userId: 1, platform: 1 });
db.social_accounts.createIndex({ platform: 1, igUserId: 1 }, { unique: true });
db.social_accounts.createIndex({ status: 1, tokenExpiresAt: 1 });

db.posts.createIndex({ status: 1, scheduledAt: 1 }); // due-post sweeper
db.posts.createIndex({ userId: 1, scheduledAt: -1 });
db.posts.createIndex({ renderId: 1, socialAccountId: 1, status: 1 });

db.usage_daily.createIndex({ userId: 1, date: 1 }, { unique: true });
db.credit_ledger.createIndex({ userId: 1, createdAt: -1 });
db.billing_events.createIndex({ provider: 1, eventId: 1 }, { unique: true });
```

## Database queries

Every query below is written for the Node.js MongoDB driver and scoped by `userId` wherever a user owns the data; repositories in `repo-mongo` wrap them one-to-one.

### Projects

```ts
// Q1 Create project
await db.projects.insertOne({
  userId,
  title,
  status: 'draft',
  failedStep: null,
  input,
  storyboard: null,
  version: 1,
  activeRunId: null,
  currentRenderId: null,
  createdAt: now,
  updatedAt: now,
  deletedAt: null,
});

// Q2 Dashboard list (keyset pagination, 24 per page)
db.projects
  .find(
    {
      userId,
      deletedAt: null,
      ...(status && { status }),
      ...(cursor && { updatedAt: { $lt: cursor } }),
    },
    { projection: { storyboard: 0, input: 0 } },
  )
  .sort({ updatedAt: -1 })
  .limit(24);

// Q3 Search by title
db.projects
  .find(
    { userId, deletedAt: null, $text: { $search: q } },
    { projection: { score: { $meta: 'textScore' }, storyboard: 0 } },
  )
  .sort({ score: { $meta: 'textScore' } })
  .limit(24);

// Q4 Get one project (ownership enforced)
db.projects.findOne({ _id: projectId, userId, deletedAt: null });

// Q5 Autosave with optimistic concurrency (409 if version moved)
const res = await db.projects.findOneAndUpdate(
  { _id: projectId, userId, version: clientVersion },
  {
    $set: { storyboard, title, updatedAt: now, status: wasReady ? 'outdated' : currentStatus },
    $inc: { version: 1 },
  },
  { returnDocument: 'after' },
);
if (!res) throw new ConflictError();

// Q6 Snapshot a version, keep last 20
await db.project_versions.insertOne({
  projectId,
  version: newVersion,
  storyboard,
  reason,
  createdAt: now,
});
const cutoff = await db.project_versions
  .find({ projectId })
  .sort({ version: -1 })
  .skip(20)
  .limit(1)
  .next();
if (cutoff) await db.project_versions.deleteMany({ projectId, version: { $lte: cutoff.version } });

// Q7 Restore a version
const v = await db.project_versions.findOne({ projectId, version });
// then Q5 with storyboard = v.storyboard, reason 'restore'

// Q8 Soft delete project and cancel its scheduled posts (transaction)
await session.withTransaction(async () => {
  await db.projects.updateOne(
    { _id: projectId, userId },
    { $set: { deletedAt: now } },
    { session },
  );
  await db.posts.updateMany(
    { projectId, status: 'scheduled' },
    { $set: { status: 'cancelled' } },
    { session },
  );
});

// Q9 Duplicate project
const src = await db.projects.findOne({ _id: projectId, userId });
await db.projects.insertOne({
  ...omit(src, ['_id', 'currentRenderId', 'activeRunId']),
  title: src.title + ' (copy)',
  status: 'draft',
  version: 1,
  createdAt: now,
  updatedAt: now,
});
```

### Runs and jobs

```ts
// Q10 Start a run only if none is active (atomic guard)
const runId = new ObjectId();
const p = await db.projects.findOneAndUpdate(
  { _id: projectId, userId, activeRunId: null },
  { $set: { activeRunId: runId, status: firstStatus, failedStep: null, updatedAt: now } },
  { returnDocument: 'after' });
if (!p) throw new ConflictError('A run is already active');
await db.runs.insertOne({ _id: runId, projectId, userId, kind, baseVersion: p.version, status: 'running', steps: initialSteps, startedAt: now });

// Q11 Create jobs for changed scenes, skipping hashes already done (dedupe)
const existing = await db.assets.find({ userId, kind: 'audio', inputHash: { $in: hashes } }, { projection: { inputHash: 1 } }).toArray();
const todo = scenes.filter(s => !existing.some(a => a.inputHash === s.hash));
await db.jobs.insertMany(todo.map(s => ({ runId, projectId, userId, type: 'voice', sceneId: s.id, inputHash: s.hash,
  status: 'queued', attempt: 0, maxAttempts: 6, queuedAt: now })));

// Q12 Claim a job (lease) when a worker receives a task
const job = await db.jobs.findOneAndUpdate(
  { _id: jobId, $or: [ { status: 'queued' }, { status: 'running', 'lease.until': { $lt: now } } ] },
  { $set: { status: 'running', lease: { owner: workerId, until: addSec(now, leaseSec) }, startedAt: now }, $inc: { attempt: 1 } },
  { returnDocument: 'after' });
if (!job) return ack(); // already done or held by another worker

// Q13 Heartbeat / progress
db.jobs.updateOne({ _id: jobId, 'lease.owner': workerId }, { $set: { progress, 'lease.until': addSec(now, leaseSec) } });

// Q14 Complete a job and count it on the run
await db.jobs.updateOne({ _id: jobId, 'lease.owner': workerId }, { $set: { status: 'succeeded', result, finishedAt: now }, $unset: { lease: '' } });
const run = await db.runs.findOneAndUpdate({ _id: runId }, { $inc: { [`steps.${type}.done`]: 1 } }, { returnDocument: 'after' });
if (run.steps[type].done === run.steps[type].total) await advanceRun(run); // enqueue next step exactly once (Q15)

// Q15 Advance a step exactly once (guard on step status)
const moved = await db.runs.updateOne({ _id: runId, [`steps.${next}.status`]: 'pending' }, { $set: { [`steps.${next}.status`]: 'running' } });
if (moved.modifiedCount === 1) { await db.projects.updateOne({ _id: projectId }, { $set: { status: statusFor(next), updatedAt: now } }); await enqueue(next); }

// Q16 Fail a job permanently and fail the run
await db.jobs.updateOne({ _id: jobId }, { $set: { status: 'failed', error, finishedAt: now }, $unset: { lease: '' } });
await db.runs.updateOne({ _id: runId, status: 'running' }, { $set: { status: 'failed', [`steps.${type}.status`]: 'failed', [`steps.${type}.error`]: error, finishedAt: now } });
await db.projects.updateOne({ _id: projectId, activeRunId: runId }, { $set: { status: 'failed', failedStep: type, activeRunId: null, updatedAt: now } });

// Q17 Finish a run successfully
await db.renders.insertOne({ projectId, userId, version: run.baseVersion, composeHash, r2Key, thumbKey, bytes, durationSec, width: 1080, height: 1920, fps: 30, templateId, createdAt: now });
await db.projects.updateOne({ _id: projectId, activeRunId: runId },
  [{ $set: { activeRunId: null, currentRenderId: renderId, thumbnailKey: thumbKey, durationSec, updatedAt: now,
      status: { $cond: [{ $eq: ['$version', run.baseVersion] }, 'ready', 'outdated'] } } }]);
await db.runs.updateOne({ _id: runId }, { $set: { status: 'succeeded', finishedAt: now } });

// Q18 Stuck-job sweeper (every 5 min): re-enqueue expired leases
db.jobs.find({ status: 'running', 'lease.until': { $lt: now } }).limit(100);

// Q19 Status poll for the editor
db.runs.findOne({ projectId, userId }, { sort: { startedAt: -1 }, projection: { status: 1, steps: 1, startedAt: 1, finishedAt: 1 } });
```

### Assets and renders

```ts
// Q20 Upsert an asset by content hash (idempotent)
await db.assets.updateOne(
  { userId, kind, inputHash },
  {
    $setOnInsert: { projectId, sceneId, r2Key, bytes, durationMs, createdAt: now, refCount: 0 },
    $set: { lastUsedAt: now },
  },
  { upsert: true },
);

// Q21 Assets referenced by a project's current storyboard
db.assets.find({ userId, inputHash: { $in: currentHashes } });

// Q22 Cleanup candidates: unreferenced for 7+ days
db.assets.find({ refCount: { $lte: 0 }, lastUsedAt: { $lt: subDays(now, 7) } }).limit(500);

// Q23 Keep the latest 3 renders per project
const old = await db.renders.find({ projectId }).sort({ createdAt: -1 }).skip(3).toArray();
// delete R2 objects, then:
await db.renders.deleteMany({ _id: { $in: old.map((r) => r._id) } });
```

### Usage, caps and credits

```ts
// Q24 Check and increment the daily render cap in one atomic step
const day = toDateKey(now, 'UTC');
try {
  const u = await db.usage_daily.findOneAndUpdate(
    { userId, date: day, renders: { $lt: cap } },
    { $inc: { renders: 1 } },
    { upsert: true, returnDocument: 'after' },
  );
} catch (e) {
  if (isDuplicateKey(e)) throw new CapReachedError();
  throw e;
} // upsert collides when the cap filter fails

// Q25 Record vendor usage after each step
db.usage_daily.updateOne(
  { userId, date: day },
  { $inc: { ttsChars, deepgramSec, renderSec, estCostUsd } },
  { upsert: true },
);

// Q26 Spend credits (Phase 5) with a balance check
await session.withTransaction(async () => {
  const u = await db.users.findOneAndUpdate(
    { _id: userId, credits: { $gte: cost } },
    { $inc: { credits: -cost } },
    { session, returnDocument: 'after' },
  );
  if (!u) throw new InsufficientCreditsError();
  await db.credit_ledger.insertOne(
    {
      userId,
      delta: -cost,
      reason: 'render',
      refType: 'run',
      refId: runId,
      balanceAfter: u.credits,
      createdAt: now,
    },
    { session },
  );
});
```

### Instagram and posts (Phase 4)

```ts
// Q27 Upsert connected account
db.social_accounts.updateOne(
  { platform: 'instagram', igUserId },
  {
    $set: {
      userId,
      username,
      accountType,
      profilePicUrl,
      tokenCiphertext,
      tokenIv,
      tokenTag,
      tokenExpiresAt,
      status: 'active',
      updatedAt: now,
    },
    $setOnInsert: { createdAt: now },
  },
  { upsert: true },
);

// Q28 Tokens to refresh (daily)
db.social_accounts.find({ status: 'active', tokenExpiresAt: { $lt: addDays(now, 10) } });

// Q29 Create a scheduled post (block duplicates of the same render to the same account)
const dup = await db.posts.findOne({
  renderId,
  socialAccountId,
  status: { $in: ['scheduled', 'publishing', 'published'] },
});
if (dup) throw new ConflictError();
await db.posts.insertOne({
  userId,
  projectId,
  renderId,
  socialAccountId,
  caption,
  status: 'scheduled',
  scheduledAt,
  attempts: 0,
  createdAt: now,
});

// Q30 Claim a due post exactly once (sweeper or task)
const post = await db.posts.findOneAndUpdate(
  { _id: postId, status: 'scheduled', scheduledAt: { $lte: addMin(now, 5) } },
  {
    $set: { status: 'publishing', lock: { owner: workerId, until: addMin(now, 15) } },
    $inc: { attempts: 1 },
  },
  { returnDocument: 'after' },
);

// Q31 Due posts for the 1-minute sweeper
db.posts
  .find({ status: 'scheduled', scheduledAt: { $lte: now } })
  .sort({ scheduledAt: 1 })
  .limit(50);

// Q32 Mark published (never publish twice: guard on mediaId)
db.posts.updateOne(
  { _id: postId, mediaId: { $exists: false } },
  { $set: { status: 'published', mediaId, permalink, publishedAt: now }, $unset: { lock: '' } },
);

// Q33 Calendar view
db.posts.find({ userId, scheduledAt: { $gte: from, $lt: to } }).sort({ scheduledAt: 1 });
```

### Admin aggregations

```js
// Q34 Render failure rate by step, last 24 h
db.jobs.aggregate([
  { $match: { finishedAt: { $gte: since } } },
  {
    $group: {
      _id: '$type',
      total: { $sum: 1 },
      failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
    },
  },
  { $project: { total: 1, failed: 1, failRate: { $divide: ['$failed', '$total'] } } },
]);

// Q35 Daily spend estimate across users
db.usage_daily.aggregate([
  { $match: { date: { $gte: '2026-11-01' } } },
  {
    $group: {
      _id: '$date',
      usd: { $sum: '$estCostUsd' },
      renders: { $sum: '$renders' },
      users: { $addToSet: '$userId' },
    },
  },
  { $project: { usd: 1, renders: 1, activeUsers: { $size: '$users' } } },
  { $sort: { _id: 1 } },
]);

// Q36 Median render time, last 7 days
db.jobs.aggregate([
  { $match: { type: 'render', status: 'succeeded', finishedAt: { $gte: since } } },
  { $project: { sec: { $divide: [{ $subtract: ['$finishedAt', '$startedAt'] }, 1000] } } },
  {
    $group: {
      _id: null,
      median: { $median: { input: '$sec', method: 'approximate' } },
      p90: { $percentile: { input: '$sec', p: [0.9], method: 'approximate' } },
    },
  },
]);
```

Q24's upsert pattern relies on the unique `{userId, date}` index: when the cap filter excludes the existing document, the upsert tries to insert a duplicate and fails, which is read as "cap reached".

## API design

The browser calls only the web API (Next.js route handlers, JSON, session cookie); the worker API is internal and accepts only signed Cloud Tasks requests.

**Conventions:** JSON bodies validated with Zod; errors as `{ "error": { "code": "CONFLICT", "message": "...", "retryable": false } }`; `409` on version or run conflicts; `429` with `retryAfter` on caps and rate limits; ids are hex ObjectId strings; every route checks ownership via `userId` from the session.

### Web API

| Method and path                                                | Body / query                                            | Returns                                                  | Queries                             |
| -------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------- | ----------------------------------- |
| `GET /api/projects`                                            | `status?`, `q?`, `cursor?`                              | `{ items, nextCursor }`                                  | Q2, Q3                              |
| `POST /api/projects`                                           | `{ mode, topic?, notes?, settings }`                    | project                                                  | Q1                                  |
| `GET /api/projects/:id`                                        |                                                         | project with storyboard                                  | Q4                                  |
| `PATCH /api/projects/:id`                                      | `{ version, storyboard?, title? }`                      | project                                                  | Q5, Q6                              |
| `DELETE /api/projects/:id`                                     |                                                         | `204`                                                    | Q8                                  |
| `POST /api/projects/:id/duplicate`                             |                                                         | project                                                  | Q9                                  |
| `POST /api/ideas`                                              | `{ subject, exclude?: string[] }`                       | `{ ideas: [{ title, hook, angle }] }` (sync, under 10 s) | none                                |
| `POST /api/projects/:id/plan`                                  |                                                         | `{ runId }` (202)                                        | Q10, Q11                            |
| `POST /api/projects/:id/scenes/:sceneId/regenerate`            | `{ instruction? }`                                      | `{ runId }`                                              | Q10                                 |
| `POST /api/projects/:id/chat`                                  | `{ message }`                                           | `{ messageId, summary, patch }` or `{ question }`        | chat insert                         |
| `POST /api/projects/:id/chat/:messageId/apply`                 | `{ version }`                                           | project                                                  | Q5, Q6                              |
| `GET /api/projects/:id/versions`                               |                                                         | `[{ version, reason, createdAt }]`                       | versions find                       |
| `POST /api/projects/:id/versions/:v/restore`                   | `{ version }`                                           | project                                                  | Q7, Q5                              |
| `PATCH /api/projects/:id/captions`                             | `{ version, overrides }`                                | project                                                  | Q5                                  |
| `POST /api/projects/:id/generate`                              | `{ version }`                                           | `{ runId }` (202)                                        | Q24, Q10, Q11                       |
| `POST /api/projects/:id/retry`                                 |                                                         | `{ runId }`                                              | Q10                                 |
| `POST /api/projects/:id/cancel`                                |                                                         | `204`                                                    | run and jobs update                 |
| `GET /api/projects/:id/status`                                 |                                                         | `{ status, run: { steps, progress } }`                   | Q19                                 |
| `GET /api/projects/:id/download`                               |                                                         | `{ url }` (signed, 1 h)                                  | render find                         |
| `GET /api/catalog`                                             |                                                         | `{ voices, templates, music }`                           | config                              |
| `GET /api/usage`                                               |                                                         | today's usage and caps                                   | usage find                          |
| `GET /api/instagram/connect`                                   |                                                         | 302 to Instagram                                         | state insert                        |
| `GET /api/instagram/callback`                                  | `code`, `state`                                         | 302 to settings                                          | Q27                                 |
| `GET /api/social-accounts` / `DELETE /api/social-accounts/:id` |                                                         | list / `204`                                             | find / update                       |
| `POST /api/projects/:id/caption-suggestion`                    |                                                         | `{ caption, hashtags }`                                  | none                                |
| `POST /api/posts`                                              | `{ projectId, socialAccountId, caption, scheduledAt? }` | post                                                     | Q29                                 |
| `GET /api/posts`                                               | `from`, `to`                                            | posts                                                    | Q33                                 |
| `PATCH /api/posts/:id` / `DELETE /api/posts/:id`               | `{ caption?, scheduledAt? }`                            | post / `204`                                             | guarded update                      |
| `POST /api/billing/checkout` (Phase 5)                         | `{ plan }`                                              | `{ url }`                                                | none                                |
| `POST /api/billing/webhook` (Phase 5)                          | provider payload                                        | `200`                                                    | billing\_events, subscriptions, Q26 |

**Example: start generation**

```http
POST /api/projects/673c9f1e2a4b8c0012ab34cd/generate
{ "version": 7 }

202 Accepted
{ "runId": "673ca0102a4b8c0012ab5555", "steps": ["voice", "timing", "compose", "render"], "changedScenes": ["s3", "s4"] }
```

### Worker API (Cloud Run, OIDC only)

| Endpoint                      | Payload                                    | Does                                        |
| ----------------------------- | ------------------------------------------ | ------------------------------------------- |
| `POST /tasks/plan`            | `{ jobId }`                                | Gemini storyboard, ideas mapping, revisions |
| `POST /tasks/voice`           | `{ jobId }`                                | One scene's audio                           |
| `POST /tasks/timing`          | `{ jobId }`                                | One scene's word timings                    |
| `POST /tasks/compose`         | `{ jobId }`                                | Builds RenderInput, enqueues render         |
| `POST /tasks/render`          | `{ jobId }` (routed to `renderer` service) | Remotion render, thumbnail                  |
| `POST /tasks/publish`         | `{ postId }`                               | Instagram container → poll → publish        |
| `POST /cron/sweep-stuck-jobs` |                                            | Q18, re-enqueue                             |
| `POST /cron/sweep-due-posts`  |                                            | Q31 → enqueue publish                       |
| `POST /cron/refresh-tokens`   |                                            | Q28                                         |
| `POST /cron/cleanup`          |                                            | Q22, Q23, R2 deletes                        |

Every handler: verify OIDC → claim (Q12 or Q30) → do work with heartbeats (Q13) → complete (Q14) or fail (Q16) → return `200` (so Cloud Tasks does not retry a finished job) or `5xx` (to let Cloud Tasks retry a transient failure).

## Job orchestration

A generation run is a small fan-out/fan-in graph driven by the database: voice and timing fan out per changed scene, compose and render run once, and each completion decides the next step atomically.

**Run lifecycle (generate)**

1. Web API checks the cap (Q24), starts the run (Q10), computes scene hashes, creates voice jobs for missing audio (Q11) and enqueues one Cloud Task per job (task name = `job-<jobId>`, so a duplicate enqueue is rejected by Cloud Tasks).
2. Each voice job, on success, upserts its asset (Q20) and enqueues its scene's timing job.
3. Each timing job increments `steps.timing.done` (Q14). The job that makes `done == total` advances the run (Q15) and enqueues compose.
4. Compose writes `render-input.json` to R2 and enqueues render.
5. Render writes the MP4 and thumbnail, then finishes the run (Q17) and sends the notification.
6. Scenes whose audio already exists skip voice and timing; a visual-only change starts at compose.

**Exactly-once effects on at-least-once delivery**

- Cloud Tasks may deliver a task more than once. Every handler claims its job with a lease (Q12); a second delivery finds the job `running` with a live lease or `succeeded` and returns `200` without work.
- Outputs are keyed by content hash, so a repeated write produces the same object.
- Step advancement is guarded by a status condition (Q15), so two finishing jobs cannot both enqueue compose.
- Publishing is guarded by `mediaId` (Q32) and a post lock (Q30).

**Leases and heartbeats:** lease length 2 minutes (render 5 minutes); workers extend it every 30 s while working (Q13). The 5-minute sweeper (Q18) re-enqueues jobs whose lease expired, up to `maxAttempts`, then fails them (Q16).

**Cancellation:** `POST /cancel` sets the run to `cancelled` and queued jobs to `cancelled`; running handlers check the run status between sub-steps and stop. The project returns to `draft` or `outdated`.

**Concurrency per user:** at most 2 active runs per user (checked in Q10 with a count) and 1 per project, so one user cannot fill the render queue.

**Version drift:** a run renders the storyboard version it started with (`baseVersion`). If the user edits during the run, Q17 marks the project `outdated` instead of `ready`.

## Phase 4: Instagram integration

Phase 4 adds the `publisher-instagram` adapter, two collections (`social_accounts`, `posts`), a publish queue and three cron jobs; nothing in the pipeline changes.

**Connect (Instagram API with Instagram Login)**

1. `GET /api/instagram/connect`: create a random `state` (stored in an HTTP-only cookie and a short-lived DB record, 10 min), redirect to the Instagram authorize URL with scopes `instagram_business_basic,instagram_business_content_publish`.
2. Callback: verify `state` → exchange code for a short-lived token → exchange for a long-lived token (about 60 days) → `GET /me?fields=user_id,username,account_type,profile_picture_url` → reject personal accounts → encrypt the token with AES-256-GCM (key from Secret Manager, random 12-byte IV) → Q27.
3. Daily refresh (Q28): refresh tokens expiring within 10 days; on failure set `needs_reconnect` and email the user.

**Publish (Reels)**

1. Claim the post (Q30) → decrypt token → check quota with `GET /{ig-user-id}/content_publishing_limit` (100 posts per 24 h).
2. Signed R2 URL for the render (2 h) → `POST /{ig-user-id}/media` with `media_type=REELS`, `video_url`, `caption`, `share_to_feed=true` → container id saved on the post.
3. Poll `GET /{container-id}?fields=status_code` every 10 s (max 10 min): `FINISHED` → continue; `ERROR`/`EXPIRED` → one retry with a fresh URL, then fail.
4. `POST /{ig-user-id}/media_publish` → media id → `GET /{media-id}?fields=permalink` → Q32 → notify.

**Scheduling:** each scheduled post gets a Cloud Task with `scheduleTime = scheduledAt - 5 min` (container processing time) plus the 1-minute sweeper (Q31) as a safety net. Reschedule = update `scheduledAt` and create a new task; the old task finds the post's time changed and exits.

**Failure handling:** token errors → `needs_reconnect`, post `failed` with a reconnect prompt; quota reached → post re-queued after the window resets; format errors → `failed` with Meta's message. A post with a `mediaId` is never published again.

**Meta app review:** privacy policy, data deletion endpoint (`POST /api/instagram/data-deletion`, deletes tokens and posts for the Instagram user), screencast of connect and publish, test credentials.

## Phase 5: launch readiness

Phase 5 turns the product public: real accounts, plans and credits, usage caps, analytics and paid vendor plans.

**Auth:** Auth.js with Google and email magic link (Resend); database sessions in MongoDB; CSRF protection built in; `users.role` (`user` | `admin`) gates the admin page.

**Billing:** Paddle or Lemon Squeezy as merchant of record (handles global tax and accepts payouts to Nepal more easily than Stripe; confirm availability before choosing). Hosted checkout; webhooks drive state.

| Webhook event                      | Effect                                                              |
| ---------------------------------- | ------------------------------------------------------------------- |
| subscription created / renewed     | `subscriptions` upsert; grant monthly credits (ledger `plan_grant`) |
| subscription updated (plan change) | update plan and limits; prorate credits per plan rules              |
| subscription cancelled / past due  | keep access to period end; then `plan = free`                       |
| one-time top-up paid               | ledger `topup`                                                      |

Webhooks are verified by signature and recorded in `billing_events` (unique `eventId`), so a replayed event is ignored.

**Credits model:** 1 credit = one video up to 90 s with motion graphics (later: AI clips cost extra credits). `users.credits` holds the balance for fast checks; `credit_ledger` is the append-only truth (Q26 writes both in a transaction). A failed run refunds its credits automatically (ledger `refund`).

**Usage caps:** per plan, enforced with Q24 before any paid vendor call; caps live in a config map keyed by plan (`free`, `creator`, `pro`, `business`).

**Analytics:** PostHog (cloud) with server-side events from the web API and worker: `signup_completed`, `project_created`, `storyboard_generated`, `revision_applied`, `render_completed`, `render_failed`, `video_downloaded`, `instagram_connected`, `post_published`. No storyboard text or personal data in event properties.

**Vendor upgrades before launch:** ElevenLabs paid plan (commercial license), Gemini paid key (higher limits, no training on data), Deepgram pay-as-you-go, Atlas M10, Cloud Run min instance 1 for the worker during peak hours.

## Storage layout and retention

All media sits in private R2 buckets addressed by content-hash keys; the browser and Instagram only ever see short-lived signed URLs.

```
az-media-<env>/
  u/<userId>/p/<projectId>/audio/<sceneId>-<hash>.mp3
  u/<userId>/p/<projectId>/timing/<sceneId>-<hash>.json
  u/<userId>/p/<projectId>/compose/<composeHash>.json
  u/<userId>/p/<projectId>/renders/<renderId>.mp4
  u/<userId>/p/<projectId>/thumbs/<renderId>.jpg
az-library/
  music/<trackId>.mp3, music/tracks.json
  lottie/<animId>.json
  fonts/<family>/<file>.woff2
```

| Object                         | Signed URL lifetime          | Retention                                                        |
| ------------------------------ | ---------------------------- | ---------------------------------------------------------------- |
| Render MP4 (download / player) | 1 h                          | Latest 3 per project; all deleted 30 days after project deletion |
| Render MP4 (Instagram fetch)   | 2 h                          | as above                                                         |
| Thumbnails                     | 24 h (cached in the browser) | with its render                                                  |
| Audio, timing, compose JSON    | worker only                  | 7 days after no longer referenced                                |
| Library assets                 | renderer only                | permanent, versioned by file name                                |

**Delivery:** the dashboard player streams the MP4 directly from R2 via signed URL (R2 supports range requests). A Cloudflare custom domain (`media.autozenly.com`) with signed URLs can be added later for caching.

**Deletion:** account deletion enqueues a maintenance job that deletes the `u/<userId>/` prefix, then the database records, within 30 days (Meta and privacy-law requirement).

## Security, observability and reliability

**Security**

- Every web route resolves `userId` from the session and includes it in every query filter; no endpoint accepts a `userId` from the client.
- Secrets in GCP Secret Manager and Vercel encrypted env vars; separate keys per environment; keys rotated on staff changes.
- Instagram tokens encrypted at rest (AES-256-GCM); decrypted only inside the worker for the publish call.
- Worker endpoints verify Cloud Tasks / Scheduler OIDC tokens (audience = service URL, issuer = Google, email = the queue's service account).
- R2 buckets private; signed URLs only; object keys contain unguessable ObjectIds.
- Rate limits (Upstash Redis or an in-memory token bucket on Vercel at first): 60 requests/min per user, 10 chat revisions/min per project, 5 idea calls/min.
- Prompt-injection hygiene: user notes are passed to Gemini as quoted data; LLM output is always schema-validated before use and never executed.
- Content safety: plan step refuses harmful topics; refusals logged for review.
- Dependency scanning (Dependabot) and a pinned renderer image.

**Observability**

- Structured JSON logs (pino) with `requestId`, `userId`, `projectId`, `runId`, `jobId` on every line; Cloud Logging and Vercel logs.
- Sentry on web, worker and renderer with release tags.
- Admin page from aggregations Q34–Q36: queue depth, failure rate by step, render time p50/p90, daily spend.
- Alerts: render failure rate over 10% in 1 h; any vendor returning 401/403; Cloud Tasks queue age over 10 min; daily spend over 80% of ceiling; Atlas CPU over 80%.

**Reliability targets:** 95% of runs succeed without user action; 99% after one retry; p90 time from generate to ready under 4 minutes for a 60 s video; no data loss on worker crash (verified by a chaos test that kills the renderer mid-render).

**Backups:** Atlas continuous backup with point-in-time restore (M10+); R2 renders are re-creatable from storyboards, so R2 is not backed up separately.

## Environments, CI/CD and configuration

| Environment | Web                         | Worker / renderer     | Database                       | Storage            | Used for                           |
| ----------- | --------------------------- | --------------------- | ------------------------------ | ------------------ | ---------------------------------- |
| Local       | `next dev`                  | in-process            | files (Phases 1–2) or Atlas M0 | local disk         | development, Phase 1–2 testing     |
| Staging     | Vercel preview (per branch) | Cloud Run `*-staging` | Atlas M0 `autozenly_staging`   | `az-media-staging` | integration tests, Meta app review |
| Production  | Vercel production           | Cloud Run `*-prod`    | Atlas M10 `autozenly_prod`     | `az-media-prod`    | users                              |

**CI (GitHub Actions):** on every PR, `pnpm turbo lint typecheck test`; pipeline unit tests with recorded vendor fixtures (no live API calls); a golden-render test renders 3 fixed storyboards at 540×960 and compares frame hashes within a tolerance.

**CD:** merge to `main` → Vercel deploys web; Cloud Build builds `worker` and `renderer` images, deploys to staging, runs a smoke test (one real 30 s video), then promotes to production on manual approval. Terraform in `infra/` manages queues, scheduler jobs, service accounts, secrets and buckets.

**Configuration:** typed config loaded and validated with Zod at start-up (fail fast on a missing key).

```
GEMINI_API_KEY, GEMINI_MODEL, ELEVENLABS_API_KEY, ELEVENLABS_MODEL, DEEPGRAM_API_KEY,
MONGODB_URI, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_MEDIA, R2_BUCKET_LIBRARY,
GCP_PROJECT, GCP_REGION, TASKS_SERVICE_ACCOUNT, WORKER_URL, RENDERER_URL,
AUTH_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, RESEND_API_KEY,
IG_APP_ID, IG_APP_SECRET, TOKEN_ENCRYPTION_KEY, BILLING_WEBHOOK_SECRET, POSTHOG_KEY, SENTRY_DSN
```

## Capacity and cost model

At launch scale (about 100 active users, 50 videos a day), the variable cost per 60-second video is roughly $0.15–$0.30 and fixed infrastructure is roughly $80–$150 a month. These are planning estimates; confirm against current vendor prices before setting plan prices.

| Cost item          | Basis                                     | Per 60 s video    |
| ------------------ | ----------------------------------------- | ----------------- |
| Gemini Flash       | plan + 2 revisions, a few thousand tokens | about $0.01       |
| ElevenLabs         | about 900 characters on a paid plan       | about $0.10–$0.20 |
| Deepgram Nova-3    | 60 s of audio                             | under $0.01       |
| Cloud Run renderer | about 2 min on 4 vCPU / 8 GiB             | about $0.02–$0.05 |
| R2                 | storage only, no egress fee               | under $0.01       |

| Fixed monthly                                          | Estimate                |
| ------------------------------------------------------ | ----------------------- |
| MongoDB Atlas M10                                      | about $60               |
| Vercel Pro                                             | $20 per member          |
| Cloud Run idle, Cloud Tasks, Scheduler, Secret Manager | under $20 at this scale |
| Sentry, Resend, PostHog                                | free tiers at first     |

**Throughput:** one renderer instance renders one 60 s video in about 2 minutes, so 10 instances handle about 300 videos an hour. The binding limits are vendor rate limits (ElevenLabs concurrency on the chosen plan), which the `q-voice` queue settings respect.

**Scaling path:** raise Cloud Run max instances → move rendering to Remotion Lambda if Cloud Run cold starts hurt → Atlas M20+ when the projects collection passes a few million documents → shard nothing until then.

## Open decisions

- GCP region: `asia-south1` (Mumbai, closest to Nepal and India users) or `us-central1` (closest to most vendors and US users)?
- Billing provider: Paddle or Lemon Squeezy (check payouts and support for a Nepal-based seller)?
- Renderer: Cloud Run (chosen) versus Remotion Lambda on AWS if render speed or cold starts become a problem.
- Rate limiting store: in-memory on Vercel at first, or Upstash Redis from the start?
- Atlas Search for project search instead of the `$text` index once project counts grow?
- Remotion company license: needed once the company is larger than Remotion's free tier allows.
