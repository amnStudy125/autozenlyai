'use client';

import { useEffect, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, type EditorSettings } from '../../../lib/editor-content';
import { loadPreferences, savePreferences } from '../../../lib/preferences';
import { DashboardShell } from '../shell';

const VOICE_DETAILS: {
  id: EditorSettings['voiceId'];
  name: string;
  style: string;
  accent: string;
  freq: number;
}[] = [
  {
    id: 'brian',
    name: 'Brian',
    style: 'Warm, clear narrator',
    accent: 'American · Deep',
    freq: 196,
  },
  {
    id: 'rachel',
    name: 'Rachel',
    style: 'Calm, conversational explainer',
    accent: 'American · Crisp',
    freq: 294,
  },
  {
    id: 'adam',
    name: 'Adam',
    style: 'Punchy, energetic facts',
    accent: 'American · Bold',
    freq: 165,
  },
  {
    id: 'sarah',
    name: 'Sarah',
    style: 'Friendly teacher tone',
    accent: 'American · Soft',
    freq: 330,
  },
];

const MUSIC_DETAILS: {
  id: EditorSettings['musicMood'];
  name: string;
  desc: string;
  chords: number[];
}[] = [
  {
    id: 'calm',
    name: 'Calm',
    desc: 'Soft lo-fi pads, ducks cleanly under speech',
    chords: [261.6, 329.6, 392.0],
  },
  {
    id: 'upbeat',
    name: 'Upbeat',
    desc: 'Bright pulse for quick tips and listicles',
    chords: [293.7, 370.0, 440.0],
  },
  {
    id: 'inspiring',
    name: 'Inspiring',
    desc: 'Warm rising chords for stories and big ideas',
    chords: [220.0, 277.2, 329.6],
  },
  {
    id: 'tech',
    name: 'Tech',
    desc: 'Clean synth texture for AI, code, and finance',
    chords: [246.9, 311.1, 370.0],
  },
  { id: 'none', name: 'None', desc: 'Voiceover only, no background track', chords: [] },
];

export function VoicesScreen() {
  const [voiceId, setVoiceId] = useState<EditorSettings['voiceId']>(DEFAULT_SETTINGS.voiceId);
  const [musicMood, setMusicMood] = useState<EditorSettings['musicMood']>(
    DEFAULT_SETTINGS.musicMood,
  );
  const [playing, setPlaying] = useState<string | null>(null);
  const audioRef = useRef<{ ctx: AudioContext; timer: ReturnType<typeof setTimeout> } | null>(null);

  useEffect(() => {
    const prefs = loadPreferences();
    setVoiceId(prefs.voiceId);
    setMusicMood(prefs.musicMood);
    return () => {
      if (audioRef.current) {
        clearTimeout(audioRef.current.timer);
        void audioRef.current.ctx.close();
      }
    };
  }, []);

  function stopPreview() {
    if (audioRef.current) {
      clearTimeout(audioRef.current.timer);
      void audioRef.current.ctx.close();
      audioRef.current = null;
    }
    setPlaying(null);
  }

  function playTone(key: string, freqs: number[]) {
    if (playing === key) {
      stopPreview();
      return;
    }
    stopPreview();
    if (freqs.length === 0 || typeof window === 'undefined') return;
    try {
      const ctx = new AudioContext();
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.4);
      gain.connect(ctx.destination);
      for (const f of freqs) {
        const osc = ctx.createOscillator();
        osc.type = freqs.length > 1 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, ctx.currentTime);
        osc.connect(gain);
        osc.start();
        osc.stop(ctx.currentTime + 1.45);
      }
      const timer = setTimeout(() => {
        void ctx.close();
        audioRef.current = null;
        setPlaying(null);
      }, 1500);
      audioRef.current = { ctx, timer };
      setPlaying(key);
    } catch {
      setPlaying(null);
    }
  }

  function chooseVoice(id: EditorSettings['voiceId']) {
    const saved = savePreferences({ voiceId: id });
    setVoiceId(saved.voiceId);
  }

  function chooseMusic(id: EditorSettings['musicMood']) {
    const saved = savePreferences({ musicMood: id });
    setMusicMood(saved.musicMood);
  }

  return (
    <DashboardShell active="voices">
      <header className="top">
        <div className="col" style={{ gap: 4 }}>
          <span className="mono" style={{ fontSize: 12, color: 'var(--accent)' }}>
            VOICES &amp; MUSIC
          </span>
          <h1 className="greet">Voices &amp; music</h1>
          <span className="sub">
            Choose your default narration voice and background track mood. Local previews use
            synthesized tones — 0 credits used.
          </span>
        </div>
      </header>

      <section aria-labelledby="voices-heading" className="col block">
        <div className="col" style={{ gap: 4 }}>
          <h2 id="voices-heading" className="h-sec">
            Narration voices
          </h2>
          <span className="sub">
            Offline runs use a stand-in tone; ElevenLabs replaces it when real keys are enabled.
          </span>
        </div>
        <div className="screen-grid">
          {VOICE_DETAILS.map((v) => {
            const on = v.id === voiceId;
            const isPlaying = playing === `voice:${v.id}`;
            return (
              <article key={v.id} className={on ? 'screen-card on' : 'screen-card'}>
                <div className="row-between">
                  <div className="col" style={{ gap: 2 }}>
                    <h3 style={{ fontSize: 15, fontWeight: 600 }}>{v.name}</h3>
                    <span style={{ fontSize: 13, color: '#6B6B66' }}>{v.style}</span>
                  </div>
                  <span className="mono" style={{ fontSize: 11, color: '#6B6B66' }}>
                    {v.accent}
                  </span>
                </div>
                <div className="row-between" style={{ gap: 8 }}>
                  <button
                    type="button"
                    className="screen-btn-ghost"
                    onClick={() => playTone(`voice:${v.id}`, [v.freq])}
                  >
                    {isPlaying ? 'Stop' : 'Play tone'}
                  </button>
                  <button
                    type="button"
                    aria-pressed={on}
                    className={on ? 'use on' : 'use'}
                    onClick={() => chooseVoice(v.id)}
                  >
                    {on ? 'Default' : 'Set as default'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="music-heading" className="col block">
        <div className="col" style={{ gap: 4 }}>
          <h2 id="music-heading" className="h-sec">
            Background music
          </h2>
          <span className="sub">
            Built-in mood tracks automatically duck under narration and fade out at the end.
          </span>
        </div>
        <div className="screen-grid">
          {MUSIC_DETAILS.map((m) => {
            const on = m.id === musicMood;
            const isPlaying = playing === `music:${m.id}`;
            return (
              <article key={m.id} className={on ? 'screen-card on' : 'screen-card'}>
                <div className="col" style={{ gap: 2 }}>
                  <h3 style={{ fontSize: 15, fontWeight: 600 }}>{m.name}</h3>
                  <span style={{ fontSize: 13, color: '#6B6B66', lineHeight: 1.45 }}>{m.desc}</span>
                </div>
                <div className="row-between" style={{ gap: 8 }}>
                  {m.chords.length > 0 ? (
                    <button
                      type="button"
                      className="screen-btn-ghost"
                      onClick={() => playTone(`music:${m.id}`, m.chords)}
                    >
                      {isPlaying ? 'Stop' : 'Preview mood'}
                    </button>
                  ) : (
                    <span className="mono" style={{ fontSize: 12, color: '#6B6B66' }}>
                      Silent
                    </span>
                  )}
                  <button
                    type="button"
                    aria-pressed={on}
                    className={on ? 'use on' : 'use'}
                    onClick={() => chooseMusic(m.id)}
                  >
                    {on ? 'Default' : 'Set as default'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </DashboardShell>
  );
}
