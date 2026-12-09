import {
  DEFAULT_SETTINGS,
  type EditorSettings,
  LANGUAGES,
  LENGTHS,
  MASCOT_CHOICES,
  MUSIC_MOODS,
  STYLE_AUTO,
  TEMPLATES,
  TONES,
  VOICES,
} from './editor-content';

const STORAGE_KEY = 'autozenly:defaults';

/** Safely validates a partial settings object against the allowed editor choices. */
export function sanitizeSettings(raw: unknown, fallback = DEFAULT_SETTINGS): EditorSettings {
  if (typeof raw !== 'object' || raw === null) return fallback;
  const r = raw as Record<string, unknown>;
  const lengthSec = LENGTHS.includes(r.lengthSec as EditorSettings['lengthSec'])
    ? (r.lengthSec as EditorSettings['lengthSec'])
    : fallback.lengthSec;
  const templateId =
    r.templateId === STYLE_AUTO || TEMPLATES.some((t) => t.id === r.templateId)
      ? (r.templateId as EditorSettings['templateId'])
      : fallback.templateId;
  const voiceId = VOICES.some((v) => v.id === r.voiceId)
    ? (r.voiceId as EditorSettings['voiceId'])
    : fallback.voiceId;
  const musicMood = MUSIC_MOODS.some((m) => m.id === r.musicMood)
    ? (r.musicMood as EditorSettings['musicMood'])
    : fallback.musicMood;
  const tone = TONES.some((t) => t.id === r.tone)
    ? (r.tone as EditorSettings['tone'])
    : fallback.tone;
  const language = LANGUAGES.some((l) => l.id === r.language)
    ? (r.language as EditorSettings['language'])
    : fallback.language;
  const mascot = MASCOT_CHOICES.some((m) => m.id === r.mascot)
    ? (r.mascot as EditorSettings['mascot'])
    : fallback.mascot;
  return {
    lengthSec,
    templateId,
    voiceId,
    musicMood,
    tone,
    ...(language ? { language } : {}),
    ...(mascot ? { mascot } : {}),
  };
}

export function loadPreferences(): EditorSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function savePreferences(next: Partial<EditorSettings>): EditorSettings {
  const merged = sanitizeSettings({ ...loadPreferences(), ...next });
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // Ignore storage quota / privacy mode errors.
    }
  }
  return merged;
}

export function resetPreferences(): EditorSettings {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }
  return DEFAULT_SETTINGS;
}
