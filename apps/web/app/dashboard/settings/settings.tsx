'use client';

import { useEffect, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  type EditorSettings,
  LENGTHS,
  MUSIC_MOODS,
  STYLE_AUTO,
  STYLE_AUTO_NAME,
  TEMPLATES,
  TONES,
  VOICES,
} from '../../../lib/editor-content';
import { loadPreferences, resetPreferences, savePreferences } from '../../../lib/preferences';
import { DashboardShell } from '../shell';

type PipelineStatus = {
  mode: string;
  keys: {
    openrouter: boolean;
    gemini: boolean;
    elevenlabs: boolean;
    deepgram: boolean;
  };
};

const KEY_ROWS: { id: keyof PipelineStatus['keys']; label: string; role: string }[] = [
  { id: 'openrouter', label: 'OpenRouter', role: 'Storyboard planning & revisions' },
  { id: 'gemini', label: 'Gemini', role: 'Alternate storyboard planner' },
  { id: 'elevenlabs', label: 'ElevenLabs', role: 'Voiceover synthesis' },
  { id: 'deepgram', label: 'Deepgram', role: 'Word-level caption timing' },
];

export function SettingsScreen() {
  const [form, setForm] = useState<EditorSettings>(DEFAULT_SETTINGS);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [status, setStatus] = useState<PipelineStatus | null>(null);

  useEffect(() => {
    setForm(loadPreferences());
    fetch('/api/settings/status', { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<PipelineStatus>) : null))
      .then((data) => {
        if (data) setStatus(data);
      })
      .catch(() => {});
  }, []);

  function onSave(e: React.FormEvent) {
    e.preventDefault();
    const saved = savePreferences(form);
    setForm(saved);
    setSavedMsg('Default settings saved for new videos.');
  }

  function onReset() {
    const defaults = resetPreferences();
    setForm(defaults);
    setSavedMsg('Reset to factory defaults.');
  }

  return (
    <DashboardShell active="settings">
      <header className="top">
        <div className="col" style={{ gap: 4 }}>
          <span className="mono" style={{ fontSize: 12, color: 'var(--accent)' }}>
            SETTINGS
          </span>
          <h1 className="greet">Workspace settings</h1>
          <span className="sub">
            Set defaults for new projects and check local pipeline configuration.
          </span>
        </div>
      </header>

      <section aria-labelledby="defaults-heading" className="create">
        <div className="col" style={{ gap: 4 }}>
          <h2 id="defaults-heading" className="h-sec">
            Default video settings
          </h2>
          <span className="sub">Applied automatically whenever you open the New video editor.</span>
        </div>

        <form className="settings-form" onSubmit={onSave}>
          <div className="settings-row">
            <span className="settings-label">Default length</span>
            <fieldset className="lengths">
              <legend className="sr-only">Default length</legend>
              {LENGTHS.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={n === form.lengthSec}
                  className={n === form.lengthSec ? 'on' : ''}
                  onClick={() => {
                    setForm((f) => ({ ...f, lengthSec: n }));
                    setSavedMsg(null);
                  }}
                >
                  {n}s
                </button>
              ))}
            </fieldset>
          </div>

          <div className="settings-grid">
            <label className="settings-field">
              <span className="settings-label">Template</span>
              <select
                value={form.templateId}
                onChange={(e) => {
                  setForm((f) => ({
                    ...f,
                    templateId: e.target.value as EditorSettings['templateId'],
                  }));
                  setSavedMsg(null);
                }}
              >
                <option value={STYLE_AUTO}>{STYLE_AUTO_NAME}</option>
                {TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="settings-field">
              <span className="settings-label">Voice</span>
              <select
                value={form.voiceId}
                onChange={(e) => {
                  setForm((f) => ({
                    ...f,
                    voiceId: e.target.value as EditorSettings['voiceId'],
                  }));
                  setSavedMsg(null);
                }}
              >
                {VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="settings-field">
              <span className="settings-label">Background music</span>
              <select
                value={form.musicMood}
                onChange={(e) => {
                  setForm((f) => ({
                    ...f,
                    musicMood: e.target.value as EditorSettings['musicMood'],
                  }));
                  setSavedMsg(null);
                }}
              >
                {MUSIC_MOODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="settings-field">
              <span className="settings-label">Tone</span>
              <select
                value={form.tone}
                onChange={(e) => {
                  setForm((f) => ({
                    ...f,
                    tone: e.target.value as EditorSettings['tone'],
                  }));
                  setSavedMsg(null);
                }}
              >
                {TONES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="row-between fwrap" style={{ gap: 12, paddingTop: 4 }}>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="submit" className="go">
                Save defaults
              </button>
              <button type="button" className="screen-btn-ghost" onClick={onReset}>
                Reset
              </button>
            </div>
            {savedMsg && (
              <span className="settings-saved" role="status">
                {savedMsg}
              </span>
            )}
          </div>
        </form>
      </section>

      <section aria-labelledby="pipeline-heading" className="create">
        <div className="row-between fwrap">
          <div className="col" style={{ gap: 4 }}>
            <h2 id="pipeline-heading" className="h-sec">
              Local pipeline &amp; API keys
            </h2>
            <span className="sub">
              Web runs use offline stand-ins so no credits are spent. Keys are read from your local{' '}
              <code>.env</code> file (never shown in the browser).
            </span>
          </div>
          <span className="status-pill">Mode: {status?.mode ?? 'offline'}</span>
        </div>

        <ul className="key-list">
          {KEY_ROWS.map((k) => {
            const configured = status ? status.keys[k.id] : false;
            return (
              <li key={k.id} className="key-row">
                <div className="col" style={{ gap: 2 }}>
                  <span style={{ fontSize: 14, fontWeight: 500 }}>{k.label}</span>
                  <span style={{ fontSize: 12, color: '#6B6B66' }}>{k.role}</span>
                </div>
                <span className={configured ? 'key-badge ok' : 'key-badge'}>
                  {status ? (configured ? 'Configured in .env' : 'Not set (offline)') : 'Checking…'}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </DashboardShell>
  );
}
