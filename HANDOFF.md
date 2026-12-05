# Handoff

For the next developer or AI agent. Read in this order: `STATUS.md` (where we are), this file (how we work), `docs/PRD.md` (what we build), `docs/SYSTEM_DESIGN.md` (how it fits together), `README.md` (commands).

## What AutoZenly is

A tool that turns a topic or notes into a 30–90 s vertical explainer video (1080×1920 MP4): an AI storyboard, ElevenLabs voiceover, Remotion motion graphics, word-synced captions and music. Later: a web dashboard, cloud backend, Instagram publishing and billing.

## Done so far

- **Phase 0:** pnpm + Turborepo monorepo, Biome, TypeScript strict, Vitest, CI.
- **Phase 1 (engine):** the `pnpm az` CLI makes full videos locally: plan → voice → timing → images → compose → render, with per-step caching and re-runs, 12 scene layouts, 3 templates, free-text scene descriptions, a credit check, a usage log and the `ideas` command. A first real video was made on Aman's Mac. The 10-video scorecard is deferred.
- **Phase 2 (started):** public homepage at `/`, `/dashboard` screen and animated homepage cards, all merged (PRs #32, #34, #35).

Designs: the approved Claude Design project (homepage and dashboard) is at https://claude.ai/artifact/1XJhFeK5TAAxzRBbfbCrV7 (`project/Home.dc.html`, `project/Main.dc.html`). Light theme, Geist font, accent `#4B3CF5`, background `#F6F6F4`.

## Next, step by step

Each line is one small step. Ask Aman before starting each one.

1. Project editor screen (idea → storyboard → generate → review), sample data first.
2. Connect the editor to the local pipeline through API routes (`packages/pipeline`), running jobs in-process (`queue-inproc`) with status polling.
3. `@remotion/player` preview before spending voice credits.
4. Revision chat (patch mode) and version history.
5. Templates, Voices and music, Settings screens. Beta waitlist form.
6. Phase 3 production backend (hosting is moving to AWS; confirm the plan with Aman first), then Phase 4 Instagram, then Phase 5 launch. See the tables in `STATUS.md`.

## Run locally

Node 22+, pnpm 10.

```bash
pnpm install
pnpm dev                     # web app at http://localhost:3000 (/ and /dashboard)
pnpm test && pnpm typecheck && pnpm lint && pnpm build
pnpm az new --topic "Why is the sky blue?" --length 30 --make   # a full video
pnpm az ideas personal finance --offline                          # no API calls
AUTOZENLY_OFFLINE=1 pnpm az make <slug>                           # offline stand-ins, no credits
```

## Environment keys (`.env`, names only, never commit values)

`LLM_PROVIDER`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `ELEVENLABS_API_KEY`, `ELEVENLABS_MODEL`, `DEEPGRAM_API_KEY`, optional `IMAGE_PROVIDER`, `HF_API_KEY_ID`, `HF_API_KEY_SECRET`, `HIGGSFIELD_IMAGE_MODEL`, `RENDER_CONCURRENCY`, `REMOTION_BROWSER_EXECUTABLE`, `AUTOZENLY_OFFLINE`. See `.env.example`. Aman adds keys himself; never print, log or ask for key values.

## Aman's working rules

1. **One small step at a time.** Propose one step, wait for Aman's yes, then build it.
2. **Ask before each gate:** code review, manual testing and merge each need Aman's OK.
3. **Phase by phase:** finish the engine and current phase before moving on; design after engine.
4. **Save credits:** prefer offline stand-ins and sample data; don't spend voice, planner or image credits without asking.
5. **Git:** work on a branch from `dev`, open a PR into `dev`. Never push to `main` or change production (www.autozenlyai.com) without approval. Never commit `.env`.
6. **Update `STATUS.md`** in every PR that changes status.
7. Keep messages short and plain: what was done, what's next, what you need from Aman.

## Prompt for the next AI agent

```text
You are continuing development of AutoZenly, an AI explainer-video generator, in the repo
amansingh812/social_media_automation, branch `dev`.

First read, in order: STATUS.md, HANDOFF.md, docs/PRD.md, docs/SYSTEM_DESIGN.md, README.md.
STATUS.md is the source of truth for what is done and what is next.

Rules from the owner, Aman:
- Work one small step at a time. Propose the next step from STATUS.md "Now", wait for his
  approval, then build it.
- Ask his OK before code review, before manual testing and before every merge.
- Branch from `dev`, open a PR into `dev`, never touch `main` or production.
- Keep AI and API credit use low: use offline stand-ins and sample data unless he approves.
- Never print, log, commit or ask for API keys; he edits .env himself.
- Run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` before asking for review.
- After each step, update STATUS.md ("Now", item rows, open PRs) in the same PR.

Start by summarising where the project is (from STATUS.md) in a few lines and proposing
the single next step. Do not write code until he says yes.
```
