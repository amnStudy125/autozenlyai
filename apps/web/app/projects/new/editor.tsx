'use client';

import type { Scene, Storyboard } from '@autozenly/core';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  type EditorSettings,
  LANGUAGES,
  LENGTHS,
  MASCOT_CHOICES,
  MUSIC_MOODS,
  runSettings,
  STYLE_AUTO,
  STYLE_AUTO_NAME,
  styleName,
  TEMPLATES,
  TONES,
  TRY,
  toSettings,
  VOICES,
} from '../../../lib/editor-content';
import { loadPreferences } from '../../../lib/preferences';
import { previewRenderInput } from '../../../lib/preview';
import { Preview } from './preview';

type JobStatus = {
  status: 'running' | 'done' | 'failed';
  stage: number;
  error?: string;
  warning?: string;
};

type StoryboardVersion = {
  version: number;
  label: string;
  at: string;
  storyboard: Storyboard;
};

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  version?: number;
};

const MAX_VERSIONS = 20;

type LiveInfo = {
  live: boolean;
  requested: boolean;
  services: { voice: boolean; timing: boolean; pictures: boolean };
  missing: string[];
  maxVoiceChars: number;
  voiceModel: string;
  voiceProvider?: 'kokoro' | 'elevenlabs';
  script: { provider: string; model: string } | null;
};

type LiveEstimate = { text: string; overLimit: string | null };

const REVISION_SUGGESTIONS = [
  'Make the hook punchier',
  'Switch to Bold Dark',
  'Make it shorter',
  'Update the closing CTA',
] as const;

type Step = 'idea' | 'storyboard' | 'generating' | 'review';

const STEPS = ['Idea', 'Storyboard', 'Generate', 'Review'] as const;
const STEP_INDEX: Record<Step, number> = { idea: 0, storyboard: 1, generating: 2, review: 3 };

const GEN_STAGES = ['Voiceover', 'Captions & timing', 'Motion graphics', 'Rendering'] as const;

/** Layouts that carry on-screen text (rather than a list of items). */
const TEXT_LAYOUTS = new Set<Scene['visual']['type']>([
  'title_card',
  'big_statement',
  'closing_cta',
  'quote',
  'big_number',
  'bar_chart',
  'comparison',
]);

function Icon({
  d,
  size = 16,
  stroke = 'currentColor',
  width = 2,
}: {
  d: ReactNode;
  size?: number;
  stroke?: string;
  width?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={stroke}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {d}
    </svg>
  );
}

function roleLabel(role: Scene['role']) {
  return role === 'hook' ? 'Hook' : role === 'closing' ? 'Closing' : 'Body';
}

function layoutLabel(type: Scene['visual']['type']) {
  return type.replace(/_/g, ' ');
}

function sceneItemsSummary(scene: Scene): string | null {
  const v = scene.visual;
  if (v.type === 'comparison') {
    const left = (v.left ?? []).map((i) => i.label);
    const right = (v.right ?? []).map((i) => i.label);
    return `Compare: ${left.join(', ')} vs ${right.join(', ')}`;
  }
  const items = v.items ?? [];
  if (items.length === 0) return null;
  return items
    .map((i) => (i.value !== undefined ? `${i.value} · ${i.label}` : i.label))
    .join(' · ');
}

export function ProjectEditor() {
  const [step, setStep] = useState<Step>('idea');
  const [mode, setMode] = useState<'topic' | 'notes'>('topic');
  const [topic, setTopic] = useState('');
  const [settings, setSettings] = useState<EditorSettings>(DEFAULT_SETTINGS);
  const [storyboard, setStoryboard] = useState<Storyboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [planning, setPlanning] = useState(false);

  const [jobSlug, setJobSlug] = useState<string | null>(null);
  const [genIndex, setGenIndex] = useState(0);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const [versions, setVersions] = useState<StoryboardVersion[]>([]);
  const [activeVersion, setActiveVersion] = useState(1);
  const [nextVersion, setNextVersion] = useState(2);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [live, setLive] = useState<LiveInfo | null>(null);
  const [liveEstimate, setLiveEstimate] = useState<LiveEstimate | null>(null);
  const [confirming, setConfirming] = useState(false);
  // Whether the run in progress (or just finished) was started in live mode.
  const [runLive, setRunLive] = useState(false);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [revisionInput, setRevisionInput] = useState('');
  const [revising, setRevising] = useState(false);
  const [revisionError, setRevisionError] = useState<string | null>(null);
  const chatListRef = useRef<HTMLUListElement>(null);

  // Load saved defaults from Settings/Templates/Voices, plus optional ?template= override.
  useEffect(() => {
    const saved = loadPreferences();
    const params = new URLSearchParams(window.location.search);
    const tplParam = params.get('template');
    const override =
      tplParam === STYLE_AUTO || TEMPLATES.some((t) => t.id === tplParam)
        ? (tplParam as EditorSettings['templateId'])
        : undefined;
    const lengthParam = Number(params.get('length'));
    const lengthOverride = LENGTHS.find((n) => n === lengthParam);
    setSettings({
      ...saved,
      ...(override ? { templateId: override } : {}),
      ...(lengthOverride ? { lengthSec: lengthOverride } : {}),
    });
    // Topic or notes handed over from the Home page's "Write storyboard" box.
    const modeParam = params.get('mode');
    if (modeParam === 'topic' || modeParam === 'notes') setMode(modeParam);
    try {
      const handed = sessionStorage.getItem('az:handoff-topic');
      if (handed) setTopic(handed.slice(0, 8000));
      sessionStorage.removeItem('az:handoff-topic');
    } catch {
      // Storage blocked: start with an empty topic.
    }
  }, []);

  // Scroll to top when moving between editor steps.
  useEffect(() => {
    void step;
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [step]);

  // Keep the newest revision chat reply visible.
  useEffect(() => {
    void chat.length;
    const el = chatListRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.length]);

  // Poll the offline run sequentially until it finishes, then show the real MP4.
  useEffect(() => {
    if (step !== 'generating' || !jobSlug) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let consecutiveFailures = 0;
    const MAX_POLL_FAILURES = 6;

    const schedule = () => {
      if (!stopped) timer = setTimeout(tick, 1500);
    };

    const tick = async () => {
      try {
        const res = await fetch(`/api/projects/${jobSlug}`, { cache: 'no-store' });
        const data = (await res.json()) as JobStatus | { error?: { message?: string } | null };
        if (stopped) return;
        if (!res.ok || !('status' in data)) {
          const msg = !('status' in data) ? data.error?.message : undefined;
          setError(msg ?? 'Lost track of the run.');
          setStep('storyboard');
          return;
        }
        consecutiveFailures = 0;
        setGenIndex(Math.min(data.stage, GEN_STAGES.length - 1));
        if (data.status === 'done') {
          setWarning(data.warning ?? null);
          setVideoUrl(`/api/projects/${jobSlug}/video`);
          setStep('review');
          return;
        }
        if (data.status === 'failed') {
          setError(data.error ?? 'The run failed.');
          setStep('storyboard');
          return;
        }
        schedule();
      } catch {
        if (stopped) return;
        consecutiveFailures += 1;
        if (consecutiveFailures >= MAX_POLL_FAILURES) {
          setError('Lost connection to the server while checking progress.');
          setStep('storyboard');
          return;
        }
        schedule();
      }
    };
    tick();
    return () => {
      stopped = true;
      if (timer !== null) clearTimeout(timer);
    };
  }, [step, jobSlug]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/live')
      .then((r) => (r.ok ? (r.json() as Promise<LiveInfo>) : null))
      .then((info) => {
        if (!cancelled && info) setLive(info);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // The server's own estimate, so what the editor shows is what POST /api/projects checks.
  useEffect(() => {
    if (!live?.live || !storyboard) {
      setLiveEstimate(null);
      return;
    }
    setConfirming(false);
    let cancelled = false;
    const t = setTimeout(() => {
      fetch('/api/live/estimate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storyboard }),
      })
        .then((r) => (r.ok ? (r.json() as Promise<LiveEstimate>) : null))
        .then((e) => {
          if (!cancelled) setLiveEstimate(e);
        })
        .catch(() => {
          if (!cancelled) setLiveEstimate(null);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [live?.live, storyboard]);

  async function generate() {
    if (!storyboard || starting) return;
    // A live run spends real credits, so the first click only asks for confirmation.
    if (live?.live && !confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    setError(null);
    setVideoUrl(null);
    setGenIndex(0);
    setStarting(true);
    const confirmLive = live?.live === true;
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          [mode === 'topic' ? 'topic' : 'notes']: topic.trim(),
          settings: runSettings(settings, storyboard.settings),
          storyboard,
          versions: versions.slice(-MAX_VERSIONS),
          confirmLive,
        }),
      });
      const data = (await res.json()) as { slug: string } | { error?: { message?: string } | null };
      if (!res.ok || !('slug' in data)) {
        setError(('error' in data ? data.error?.message : undefined) ?? 'Could not start the run.');
        return;
      }
      setRunLive(confirmLive);
      setJobSlug(data.slug);
      setStep('generating');
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setStarting(false);
    }
  }

  const totalSec = storyboard?.scenes.reduce((sum, s) => sum + s.estDurationSec, 0) ?? 0;
  // The style shown and rendered: the storyboard's once there is one (the AI's pick under
  // "Let AI choose"), else the menu choice.
  const styleId = storyboard?.settings.templateId ?? settings.templateId;
  const tpl = TEMPLATES.find((t) => t.id === styleId) ?? TEMPLATES[0];
  const styleLabel = styleName(styleId);
  const voice = VOICES.find((v) => v.id === settings.voiceId) ?? VOICES[0];
  const music = MUSIC_MOODS.find((m) => m.id === settings.musicMood) ?? MUSIC_MOODS[0];
  const genStage = GEN_STAGES[genIndex] ?? GEN_STAGES[0];
  const previewInput = useMemo(
    () => (storyboard ? previewRenderInput(storyboard) : null),
    [storyboard],
  );

  async function startStoryboard() {
    const value = topic.trim();
    if (!value) {
      setError(mode === 'topic' ? 'Add a topic to continue.' : 'Paste some notes to continue.');
      return;
    }
    if (mode === 'topic' && value.length > 200) {
      setError('Keep the topic under 200 characters.');
      return;
    }
    if (mode === 'notes' && value.length > 8000) {
      setError('Keep notes under 8,000 characters.');
      return;
    }
    setError(null);
    setPlanning(true);
    try {
      const res = await fetch('/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          [mode === 'topic' ? 'topic' : 'notes']: value,
          settings: toSettings(settings),
        }),
      });
      const data = (await res.json()) as Storyboard | { error: { code: string; message: string } };
      if (!res.ok || 'error' in data) {
        const err =
          'error' in data ? data.error : { code: 'HTTP', message: 'Something went wrong.' };
        setError(err.message || err.code);
        return;
      }
      setStoryboard(data);
      setVersions([
        { version: 1, label: 'Initial storyboard', at: new Date().toISOString(), storyboard: data },
      ]);
      setActiveVersion(1);
      setNextVersion(2);
      setChat([]);
      setRevisionInput('');
      setRevisionError(null);
      setHistoryOpen(false);
      setStep('storyboard');
    } catch {
      setError('Could not reach the planner. Try again.');
    } finally {
      setPlanning(false);
    }
  }

  function updateTitle(value: string) {
    setStoryboard((prev) => (prev ? { ...prev, title: value } : prev));
  }

  /** Changing the style on the storyboard replaces the AI's pick. */
  function updateStyle(id: Storyboard['settings']['templateId']) {
    setStoryboard((prev) => {
      if (!prev) return prev;
      const { styleAuto: _auto, ...rest } = prev.settings;
      return { ...prev, settings: { ...rest, templateId: id } };
    });
  }

  function updateScene(id: string, patch: Partial<Scene>) {
    setStoryboard((prev) =>
      prev
        ? { ...prev, scenes: prev.scenes.map((s) => (s.id === id ? { ...s, ...patch } : s)) }
        : prev,
    );
  }

  function updateSceneText(id: string, raw: string) {
    const lines = raw
      .split('\n')
      .slice(0, 2)
      .map((l) => l.trim())
      .filter(Boolean);
    setStoryboard((prev) =>
      prev
        ? {
            ...prev,
            scenes: prev.scenes.map((s) =>
              s.id === id ? { ...s, visual: { ...s.visual, text: lines } } : s,
            ),
          }
        : prev,
    );
  }

  function syncEditorSettings(sb: Storyboard) {
    setSettings((prev) => {
      const lengthSec = LENGTHS.includes(sb.settings.lengthSec as EditorSettings['lengthSec'])
        ? (sb.settings.lengthSec as EditorSettings['lengthSec'])
        : prev.lengthSec;
      // Under "Let AI choose" the storyboard carries the pick; the menu stays on "Let AI choose".
      const templateId =
        prev.templateId === STYLE_AUTO && sb.settings.styleAuto
          ? prev.templateId
          : TEMPLATES.some((t) => t.id === sb.settings.templateId)
            ? (sb.settings.templateId as EditorSettings['templateId'])
            : prev.templateId;
      const voiceId = VOICES.some((v) => v.id === sb.settings.voiceId)
        ? (sb.settings.voiceId as EditorSettings['voiceId'])
        : prev.voiceId;
      const musicMood = MUSIC_MOODS.some((m) => m.id === sb.settings.musicMood)
        ? (sb.settings.musicMood as EditorSettings['musicMood'])
        : prev.musicMood;
      const tone = TONES.some((t) => t.id === sb.settings.tone)
        ? (sb.settings.tone as EditorSettings['tone'])
        : prev.tone;
      const language = sb.settings.language ?? 'en';
      return {
        lengthSec,
        templateId,
        voiceId,
        musicMood,
        tone,
        language,
        ...(prev.mascot ? { mascot: prev.mascot } : {}),
      };
    });
  }

  async function applyRevision(rawInstruction?: string) {
    if (!storyboard || revising) return;
    const instruction = (rawInstruction ?? revisionInput).trim();
    if (instruction.length < 2) {
      setRevisionError('Describe what you want to change (at least 2 characters).');
      return;
    }
    if (instruction.length > 500) {
      setRevisionError('Keep the revision instruction under 500 characters.');
      return;
    }
    setRevisionError(null);
    setRevising(true);
    try {
      const res = await fetch('/api/revise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storyboard, instruction }),
      });
      const data = (await res.json()) as
        | { summary: string; storyboard: Storyboard }
        | { error: { code: string; message: string } };
      if (!res.ok || 'error' in data) {
        setRevisionError('error' in data ? data.error.message : 'Could not apply revision.');
        return;
      }
      const ver = nextVersion;
      const entry: StoryboardVersion = {
        version: ver,
        label: data.summary,
        at: new Date().toISOString(),
        storyboard: data.storyboard,
      };
      setStoryboard(data.storyboard);
      syncEditorSettings(data.storyboard);
      setVersions((prev) => [...prev, entry].slice(-MAX_VERSIONS));
      setActiveVersion(ver);
      setNextVersion(ver + 1);
      setChat((prev) => [
        ...prev,
        { id: `u-${ver}`, role: 'user', text: instruction },
        { id: `a-${ver}`, role: 'assistant', text: data.summary, version: ver },
      ]);
      setRevisionInput('');
    } catch {
      setRevisionError('Could not reach the revision API. Try again.');
    } finally {
      setRevising(false);
    }
  }

  function restoreVersion(entry: StoryboardVersion) {
    setStoryboard(entry.storyboard);
    syncEditorSettings(entry.storyboard);
    setActiveVersion(entry.version);
    setRevisionError(null);
  }

  function reset() {
    setStep('idea');
    setMode('topic');
    setTopic('');
    setSettings(DEFAULT_SETTINGS);
    setStoryboard(null);
    setError(null);
    setJobSlug(null);
    setVideoUrl(null);
    setVersions([]);
    setActiveVersion(1);
    setNextVersion(2);
    setHistoryOpen(false);
    setChat([]);
    setRevisionInput('');
    setRevisionError(null);
  }

  return (
    <div className="editor">
      <header className="editor-top">
        <a href="/dashboard" className="editor-back">
          <Icon d={<path d="M19 12H5M11 6l-6 6 6 6" />} />
          Home
        </a>
        <ol className="editor-steps" aria-label="Progress">
          {STEPS.map((label, i) => {
            const on = i === STEP_INDEX[step];
            const done = i < STEP_INDEX[step];
            return (
              <li
                key={label}
                className={on ? 'on' : done ? 'done' : ''}
                aria-current={on ? 'step' : undefined}
              >
                <span className="editor-step-dot">{i + 1}</span>
                <span className="editor-step-label">{label}</span>
              </li>
            );
          })}
        </ol>
        <span
          className={live?.live || live?.script ? 'editor-sample editor-live' : 'editor-sample'}
        >
          {live?.live
            ? 'Live · uses credits'
            : live?.script
              ? 'Live script writing · uses LLM credits'
              : 'Offline · no credits'}
        </span>
      </header>

      <main className="editor-main">
        {step === 'idea' && (
          <section className="editor-card" aria-labelledby="idea-title">
            <span className="editor-eyebrow">New video</span>
            <h1 id="idea-title">What do you want to explain?</h1>
            <p className="editor-sub">
              Type a topic or paste your notes.{' '}
              {live?.script
                ? `${live.script.model} writes the storyboard (uses LLM credits).`
                : 'The offline planner writes the storyboard — no credits used.'}
            </p>

            <fieldset className="editor-seg">
              <legend className="sr-only">Input mode</legend>
              <button
                type="button"
                aria-pressed={mode === 'topic'}
                className={mode === 'topic' ? 'on' : ''}
                onClick={() => setMode('topic')}
              >
                Topic
              </button>
              <button
                type="button"
                aria-pressed={mode === 'notes'}
                className={mode === 'notes' ? 'on' : ''}
                onClick={() => setMode('notes')}
              >
                Paste notes
              </button>
            </fieldset>

            <label htmlFor="editor-input" className="sr-only">
              {mode === 'topic' ? 'Your topic' : 'Your notes'}
            </label>
            <textarea
              id="editor-input"
              rows={mode === 'notes' ? 8 : 3}
              placeholder={
                mode === 'topic'
                  ? 'e.g. How compound interest works, explained for beginners'
                  : 'Paste your lesson notes or article text here. We keep your facts and turn them into scenes.'
              }
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
            {error && (
              <p className="editor-error" role="alert">
                {error}
              </p>
            )}

            <div className="editor-opts">
              <div className="editor-opt">
                <span className="editor-opt-label">Length</span>
                <fieldset className="editor-lengths">
                  <legend className="sr-only">Length</legend>
                  {LENGTHS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={n === settings.lengthSec}
                      className={n === settings.lengthSec ? 'on' : ''}
                      onClick={() => setSettings((s) => ({ ...s, lengthSec: n }))}
                    >
                      {n}s
                    </button>
                  ))}
                </fieldset>
              </div>

              <label className="editor-opt">
                <span className="editor-opt-label">Style</span>
                <select
                  value={settings.templateId}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      templateId: e.target.value as EditorSettings['templateId'],
                    }))
                  }
                >
                  <option value={STYLE_AUTO}>{STYLE_AUTO_NAME}</option>
                  {TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>

              <label
                className="editor-opt"
                title="Picks the ElevenLabs voice. The free Kokoro voice uses its own default voices (one for English, one for Hindi and Hinglish)."
              >
                <span className="editor-opt-label">Voice (ElevenLabs)</span>
                <select
                  value={settings.voiceId}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      voiceId: e.target.value as EditorSettings['voiceId'],
                    }))
                  }
                >
                  {VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="editor-opt">
                <span className="editor-opt-label">Music</span>
                <select
                  value={settings.musicMood}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      musicMood: e.target.value as EditorSettings['musicMood'],
                    }))
                  }
                >
                  {MUSIC_MOODS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="editor-opt">
                <span className="editor-opt-label">Language</span>
                <select
                  value={settings.language ?? 'en'}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      language: e.target.value as EditorSettings['language'],
                    }))
                  }
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="editor-opt">
                <span className="editor-opt-label">Tone</span>
                <select
                  value={settings.tone}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, tone: e.target.value as EditorSettings['tone'] }))
                  }
                >
                  {TONES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>

              <label
                className="editor-opt"
                title="Zeni, the AutoZenly mascot, reacts on title, statement and closing scenes."
              >
                <span className="editor-opt-label">Mascot</span>
                <select
                  value={settings.mascot ?? 'auto'}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      mascot: e.target.value as EditorSettings['mascot'],
                    }))
                  }
                >
                  {MASCOT_CHOICES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              type="button"
              className="editor-cta"
              onClick={startStoryboard}
              disabled={planning}
            >
              {planning ? 'Writing storyboard…' : 'Write storyboard'}
              {!planning && <Icon d={<path d="M5 12h14M13 6l6 6-6 6" />} />}
            </button>

            <div className="editor-try">
              <span>Try:</span>
              {TRY.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setMode('topic');
                    setTopic(t);
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
          </section>
        )}

        {step === 'storyboard' && storyboard && (
          <section className="editor-card" aria-labelledby="storyboard-title">
            <div className="editor-head">
              <div className="editor-head-copy">
                <span className="editor-eyebrow">Step 2 · Storyboard</span>
                <label htmlFor="editor-title" className="sr-only">
                  Video title
                </label>
                <input
                  id="editor-title"
                  className="editor-title"
                  value={storyboard.title}
                  onChange={(e) => updateTitle(e.target.value)}
                />
                <p className="editor-sub">
                  {storyboard.scenes.length} scenes · about {Math.round(totalSec)} seconds ·{' '}
                  {styleLabel}. Edit scenes directly, ask for revisions below, or generate.
                </p>
                <label className="editor-opt editor-style-pick">
                  <span className="editor-opt-label">
                    Style
                    {storyboard.settings.styleAuto ? (
                      <span className="editor-chip editor-chip-ai">Picked by AI</span>
                    ) : null}
                  </span>
                  <select
                    value={storyboard.settings.templateId}
                    onChange={(e) =>
                      updateStyle(e.target.value as Storyboard['settings']['templateId'])
                    }
                  >
                    {TEMPLATES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {versions.length > 0 && (
                <button
                  type="button"
                  className="editor-btn-ghost editor-history-toggle"
                  aria-expanded={historyOpen}
                  onClick={() => setHistoryOpen((o) => !o)}
                >
                  v{activeVersion} · History ({versions.length}/{MAX_VERSIONS})
                </button>
              )}
            </div>

            {historyOpen && versions.length > 0 && (
              <section className="editor-history" aria-label="Version history">
                <div className="editor-history-head">
                  <span>Saved versions (last {MAX_VERSIONS} kept)</span>
                </div>
                <ol className="editor-history-list">
                  {[...versions].reverse().map((v) => {
                    const current = v.version === activeVersion;
                    return (
                      <li key={v.version} className={current ? 'on' : ''}>
                        <div className="editor-history-meta">
                          <span className="editor-chip">v{v.version}</span>
                          <span className="editor-history-label">{v.label}</span>
                        </div>
                        {current ? (
                          <span className="editor-history-current">Current</span>
                        ) : (
                          <button
                            type="button"
                            className="editor-history-restore"
                            onClick={() => restoreVersion(v)}
                          >
                            Restore
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}

            <section className="editor-revise" aria-label="Revision chat">
              <div className="editor-revise-head">
                <span className="editor-field-label">Revision chat (patch mode · offline)</span>
              </div>

              {chat.length > 0 && (
                <ul ref={chatListRef} className="editor-chat-list">
                  {chat.map((m) => (
                    <li key={m.id} className={`editor-chat-msg ${m.role}`}>
                      <span>{m.text}</span>
                      {m.version !== undefined && <span className="editor-chip">v{m.version}</span>}
                    </li>
                  ))}
                </ul>
              )}

              <form
                className="editor-revise-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  applyRevision();
                }}
              >
                <label htmlFor="editor-revise-input" className="sr-only">
                  Revision instruction
                </label>
                <input
                  id="editor-revise-input"
                  type="text"
                  placeholder="e.g. Make the hook punchier, switch to Bold Dark, or make it shorter"
                  value={revisionInput}
                  onChange={(e) => setRevisionInput(e.target.value)}
                  disabled={revising}
                />
                <button type="submit" className="editor-btn-revise" disabled={revising}>
                  {revising ? 'Applying…' : 'Apply'}
                </button>
              </form>

              <div className="editor-try">
                <span>Quick edits:</span>
                {REVISION_SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={revising}
                    onClick={() => applyRevision(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>

              {revisionError && (
                <p className="editor-error" role="alert">
                  {revisionError}
                </p>
              )}
            </section>

            <ol className="editor-scenes">
              {storyboard.scenes.map((scene, i) => {
                const summary = sceneItemsSummary(scene);
                return (
                  <li key={scene.id} className="editor-scene">
                    <div className="editor-scene-head">
                      <span className="editor-scene-num">{i + 1}</span>
                      <span className="editor-chip">{roleLabel(scene.role)}</span>
                      <span className="editor-chip">{layoutLabel(scene.visual.type)}</span>
                      <span className="editor-scene-sec">{scene.estDurationSec}s</span>
                    </div>

                    <label className="editor-field">
                      <span className="editor-field-label">Narration</span>
                      <textarea
                        rows={2}
                        value={scene.narration}
                        onChange={(e) => updateScene(scene.id, { narration: e.target.value })}
                      />
                    </label>

                    {TEXT_LAYOUTS.has(scene.visual.type) && (
                      <label className="editor-field">
                        <span className="editor-field-label">On-screen text</span>
                        <textarea
                          rows={scene.visual.text && scene.visual.text.length > 1 ? 2 : 1}
                          value={(scene.visual.text ?? []).join('\n')}
                          onChange={(e) => updateSceneText(scene.id, e.target.value)}
                        />
                      </label>
                    )}

                    {summary && <p className="editor-items">{summary}</p>}
                  </li>
                );
              })}
            </ol>

            {error && (
              <p className="editor-error" role="alert">
                {error}
              </p>
            )}

            {live?.live && storyboard && (
              <p className="editor-estimate">
                {liveEstimate?.text ?? 'Working out what this live run will cost…'}
              </p>
            )}
            {confirming && (
              <p className="editor-estimate editor-confirm" role="alert">
                This uses real credits. Click again to confirm, or go back to change the script.
              </p>
            )}

            <div className="editor-actions">
              <button type="button" className="editor-btn-ghost" onClick={() => setStep('idea')}>
                <Icon d={<path d="M19 12H5M11 6l-6 6 6 6" />} />
                Back
              </button>
              <button type="button" className="editor-cta" onClick={generate} disabled={starting}>
                {starting
                  ? 'Starting…'
                  : confirming
                    ? 'Confirm and spend credits'
                    : 'Generate video'}
                {!starting && <Icon d={<path d="M5 12h14M13 6l6 6-6 6" />} />}
              </button>
            </div>
          </section>
        )}

        {step === 'generating' && (
          <section className="editor-card editor-center" aria-live="polite">
            <div className="editor-phone">
              <img src={tpl.img} alt="" />
              <div className="editor-phone-shade" />
              <div className="editor-phone-label">{genStage}…</div>
            </div>
            <h1>Making your video</h1>
            <ol className="editor-gen-list">
              {GEN_STAGES.map((s, i) => (
                <li key={s} className={i < genIndex ? 'done' : i === genIndex ? 'on' : ''}>
                  <span className="editor-step-dot">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
            <p className="editor-sub">
              {runLive
                ? live?.voiceProvider === 'kokoro'
                  ? 'Live run: the free Kokoro voice and word-timed captions. No voice credits are used. It takes a few minutes.'
                  : 'Live run: real voice and captions. This uses your ElevenLabs and Deepgram credits and takes a few minutes.'
                : 'Offline run with stand-in voice and pictures — no API calls and no credits used. About a minute.'}
            </p>
          </section>
        )}

        {step === 'review' && storyboard && (
          <section className="editor-review" aria-labelledby="review-title">
            <div className="editor-review-left">
              <div className="editor-phone">
                {videoUrl ? (
                  // biome-ignore lint/a11y/useMediaCaption: captions are burned into the video
                  <video className="editor-video" src={videoUrl} controls autoPlay playsInline />
                ) : (
                  previewInput && <Preview input={previewInput} />
                )}
                <span className="editor-sample-tag">
                  {videoUrl
                    ? `Rendered MP4 · ${runLive ? 'live' : 'offline'} voice`
                    : 'Live preview · estimated'}
                </span>
              </div>
            </div>

            <div className="editor-card editor-review-right">
              <span className="editor-eyebrow">Step 4 · Review</span>
              <h1 id="review-title">{storyboard.title}</h1>
              <p className="editor-meta">
                {settings.lengthSec}s · {styleLabel} · Voice {voice.name} · Music {music.name}
              </p>

              <ol className="editor-scenes editor-scenes-readonly">
                {storyboard.scenes.map((scene, i) => (
                  <li key={scene.id} className="editor-scene">
                    <div className="editor-scene-head">
                      <span className="editor-scene-num">{i + 1}</span>
                      <span className="editor-chip">{roleLabel(scene.role)}</span>
                      <span className="editor-chip">{layoutLabel(scene.visual.type)}</span>
                      <span className="editor-scene-sec">{scene.estDurationSec}s</span>
                    </div>
                    <p className="editor-narration">{scene.narration}</p>
                  </li>
                ))}
              </ol>

              {warning && (
                <p className="editor-error" role="status">
                  {warning}
                </p>
              )}

              <div className="editor-actions">
                {videoUrl ? (
                  <a className="editor-cta" href={videoUrl} download>
                    Download MP4
                  </a>
                ) : (
                  <button type="button" className="editor-cta" disabled>
                    Download MP4
                    <span className="editor-soon">Soon</span>
                  </button>
                )}
                <button
                  type="button"
                  className="editor-btn-ghost"
                  onClick={() => setStep('storyboard')}
                >
                  Edit storyboard
                </button>
                <button type="button" className="editor-btn-ghost" onClick={reset}>
                  Start over
                </button>
              </div>
              <p className="editor-sub">
                {videoUrl
                  ? runLive
                    ? 'Made with a real voice and word-timed captions.'
                    : 'Made offline with a stand-in voice and pictures. Real voices come with API keys.'
                  : 'This preview uses estimated timing.'}
              </p>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
