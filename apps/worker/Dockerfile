# syntax=docker/dockerfile:1
# Container for the video worker (apps/worker): it takes "render" jobs from MongoDB and makes
# each video with `pnpm az make` (Remotion: headless Chrome + its bundled ffmpeg).
# Build from the repository root:
#   docker build -f apps/worker/Dockerfile -t autozenly-worker .
# Cloud Run runs linux/amd64; add `--platform linux/amd64` when building for it.

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
# pnpm comes from corepack; keep its copy in a fixed folder the non-root user can read.
ENV COREPACK_HOME="/corepack"
# Libraries Chrome Headless Shell needs on Debian (see remotion.dev/docs/miscellaneous/linux-dependencies),
# plus fonts so text and emoji render (fonts-noto-core has Noto Sans Devanagari for Hindi).
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    ca-certificates \
    libnss3 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0 libgbm1 libasound2 \
    libxrandr2 libxkbcommon0 libxfixes3 libxcomposite1 libxdamage1 \
    libpango-1.0-0 libcairo2 libcups2 \
    fonts-dejavu-core fonts-noto-color-emoji fonts-noto-core \
    tini \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable \
  && corepack install -g pnpm@10.28.0 \
  && chmod -R a+rX /corepack

FROM base AS app
WORKDIR /app
# Dependencies first, so code changes don't reinstall everything.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/cli/package.json ./apps/cli/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY apps/worker/package.json ./apps/worker/package.json
COPY packages/core/package.json ./packages/core/package.json
COPY packages/adapters/package.json ./packages/adapters/package.json
COPY packages/pipeline/package.json ./packages/pipeline/package.json
COPY packages/remotion/package.json ./packages/remotion/package.json
COPY packages/repo-mongo/package.json ./packages/repo-mongo/package.json
# Runtime dependencies only (tsx is one); no test or lint tools.
RUN pnpm install --frozen-lockfile --prod \
  --filter @autozenly/worker... --filter @autozenly/cli...

COPY tsconfig.base.json ./
COPY apps/cli ./apps/cli
COPY apps/worker ./apps/worker
COPY packages ./packages

# Download Chrome Headless Shell now, so a job never waits for (or fails on) the download.
# Remotion keeps it in node_modules/.remotion under the folder it runs from; `az make` runs
# from apps/cli, so download it there.
RUN cd apps/cli && ../../packages/remotion/node_modules/.bin/remotion browser ensure

# Run as a normal user. Project folders (inputs and rendered videos) live under /app/projects;
# mount a volume there, or set AUTOZENLY_PROJECTS_DIR.
RUN groupadd --system --gid 1001 worker \
  && useradd --system --uid 1001 --gid worker --create-home --home-dir /home/worker worker \
  && mkdir -p /app/projects \
  && chown -R worker:worker /app/projects
USER worker

ENV NODE_ENV=production
ENV AUTOZENLY_ROOT=/app
ENV AUTOZENLY_PROJECTS_DIR=/app/projects
# The free Kokoro voice isn't in this image yet, so cloud videos keep the ElevenLabs voice.
ENV AUTOZENLY_VOICE_PROVIDER=elevenlabs
# tini is PID 1: it passes SIGTERM to the worker and reaps leftover Chrome processes.
# The worker runs as plain node (no pnpm wrapper) so it gets the signal directly. On SIGTERM it
# stops the current job, marks it failed (WORKER_STOPPED) and exits within a few seconds.
WORKDIR /app/apps/worker
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "--import", "tsx", "src/main.ts"]
