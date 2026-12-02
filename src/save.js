const SETTINGS_KEY = 'sanguine.settings.v1';
const PROGRESS_KEY = 'sanguine.progress.v1';

export const DEFAULT_SETTINGS = {
  sensitivity: 1.0,
  invertY: false,
  invertX: false,
  quality: 'medium',
  fpsLimit: 0,
  viewDistance: 80,
  particles: 1.0,
  volume: 0.8,
  music: 0.65,
  sfx: 0.9,
  scanlines: true,
  showFps: false,
  buttonSize: 1.0,
  buttonOpacity: 0.72,
  mirror: false,
  layout: {},
  touchMode: null,
};

export const DEFAULT_PROGRESS = {
  unlockedWeapons: ['revolver', 'shotgun', 'nailgun'],
  rocketUnlocked: true, // the prologue contains the rocket pickup; the arsenal screen already presents it
  best: {},
  totalRuns: 0,
  totalKills: 0,
  secretsFound: [],
};

function safeParse(raw, fallback) {
  try {
    if (!raw) return structuredClone(fallback);
    const parsed = JSON.parse(raw);
    return { ...structuredClone(fallback), ...parsed };
  } catch {
    return structuredClone(fallback);
  }
}

export const settings = safeParse(localStorage.getItem(SETTINGS_KEY), DEFAULT_SETTINGS);
export const progress = safeParse(localStorage.getItem(PROGRESS_KEY), DEFAULT_PROGRESS);
if (settings.touchMode === null) settings.touchMode = null;

export function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {}
}
export function saveProgress() {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)); } catch {}
}

export function recordRun(result) {
  progress.totalRuns++;
  progress.totalKills += result.kills;
  const prev = progress.best.prologue;
  if (!prev || result.total > prev.total) {
    progress.best.prologue = {
      total: result.total, time: result.time, style: result.styleScore,
      kills: result.kills, accuracy: result.accuracy, deaths: result.deaths,
      grade: result.grade, secrets: result.secrets,
    };
  }
  for (const s of result.secretIds || []) {
    if (!progress.secretsFound.includes(s)) progress.secretsFound.push(s);
  }
  saveProgress();
}

export function resetLayout() {
  settings.layout = {};
  saveSettings();
}

export function resetProgress() {
  const fresh = structuredClone(DEFAULT_PROGRESS);
  Object.assign(progress, fresh);
  saveProgress();
}
