import { AVATAR_IDS, STORAGE_KEY, THEME_IDS, TOTAL_LEVELS } from './constants.js';

/**
 * Creates a clean default progression payload.
 */
export function createDefaultSave() {
  return {
    version: 1,
    unlockedUpTo: 1,
    completedLevels: [],
    bestScores: {},
    totalScore: 0,
    audio: {
      muted: false,
      effectsEnabled: true,
      bgmEnabled: true,
      bgmMuted: false,
      bgmVolume: 0.45,
      sfxVolume: 0.75,
    },
    settings: {
      theme: 'cyber',
      backgroundColor: '#101a20',
      avatar: 'classic',
      robotName: 'VETTAIYAN',
    },
  };
}

/**
 * In-memory fallback adapter for non-browser / restricted environments.
 */
export function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, val) => map.set(key, String(val)),
    removeItem: (key) => map.delete(key),
  };
}

function getDefaultStorageAdapter() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore restricted storage access errors
  }
  return createMemoryStorage();
}

/**
 * Sanitizes parsed save data so corrupted/tampered storage cannot break lock rules.
 */
export function sanitizeSaveData(raw) {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') {
    return base;
  }

  const completedSet = new Set();
  if (Array.isArray(raw.completedLevels)) {
    for (const lvl of raw.completedLevels) {
      const n = Number(lvl);
      if (Number.isInteger(n) && n >= 1 && n <= TOTAL_LEVELS) {
        completedSet.add(n);
      }
    }
  }

  // Ensure sequential integrity: unlockedUpTo is at least 1 and at most contiguous completed + 1
  let contiguousMax = 0;
  for (let i = 1; i <= TOTAL_LEVELS; i++) {
    if (completedSet.has(i)) {
      contiguousMax = i;
    } else {
      break;
    }
  }

  const candidateUnlocked = Number.isInteger(raw.unlockedUpTo) ? raw.unlockedUpTo : 1;
  const maxAllowedUnlock = Math.min(TOTAL_LEVELS, contiguousMax + 1);
  base.unlockedUpTo = Math.max(1, Math.min(candidateUnlocked, maxAllowedUnlock));
  base.completedLevels = Array.from(completedSet).sort((a, b) => a - b);

  if (raw.bestScores && typeof raw.bestScores === 'object') {
    for (let i = 1; i <= TOTAL_LEVELS; i++) {
      const val = Number(raw.bestScores[i]);
      if (Number.isFinite(val) && val >= 0) {
        base.bestScores[i] = Math.floor(val);
      }
    }
  }

  base.totalScore = Object.values(base.bestScores).reduce((sum, v) => sum + v, 0);

  if (raw.audio && typeof raw.audio === 'object') {
    base.audio.muted = Boolean(raw.audio.muted);
    if (typeof raw.audio.effectsEnabled === 'boolean') {
      base.audio.effectsEnabled = raw.audio.effectsEnabled;
    }
    if (typeof raw.audio.bgmEnabled === 'boolean') {
      base.audio.bgmEnabled = raw.audio.bgmEnabled;
    }
    base.audio.bgmMuted = Boolean(raw.audio.bgmMuted);
    if (Number.isFinite(raw.audio.bgmVolume)) {
      base.audio.bgmVolume = Math.max(0, Math.min(1, Number(raw.audio.bgmVolume)));
    }
    if (Number.isFinite(raw.audio.sfxVolume)) {
      base.audio.sfxVolume = Math.max(0, Math.min(1, Number(raw.audio.sfxVolume)));
    }
  }

  if (raw.settings && typeof raw.settings === 'object') {
    if (THEME_IDS.includes(raw.settings.theme)) {
      base.settings.theme = raw.settings.theme;
    }
    if (
      typeof raw.settings.backgroundColor === 'string' &&
      /^#[0-9a-f]{6}$/i.test(raw.settings.backgroundColor)
    ) {
      base.settings.backgroundColor = raw.settings.backgroundColor;
    }
    if (AVATAR_IDS.includes(raw.settings.avatar)) {
      base.settings.avatar = raw.settings.avatar;
    }
    if (typeof raw.settings.robotName === 'string') {
      const cleanName = raw.settings.robotName.trim().slice(0, 16);
      if (cleanName) {
        base.settings.robotName = cleanName;
      }
    }
  }

  return base;
}

/**
 * Manages persistent progression, unlocked level checks, and audio preferences.
 */
export class ProgressionStore {
  constructor(adapter = getDefaultStorageAdapter(), key = STORAGE_KEY) {
    this.adapter = adapter;
    this.key = key;
    this.data = this.load();
  }

  load() {
    try {
      const serialized = this.adapter.getItem(this.key);
      if (!serialized) {
        return createDefaultSave();
      }
      return sanitizeSaveData(JSON.parse(serialized));
    } catch {
      return createDefaultSave();
    }
  }

  save() {
    try {
      this.adapter.setItem(this.key, JSON.stringify(this.data));
      return true;
    } catch {
      return false;
    }
  }

  getSnapshot() {
    return {
      ...this.data,
      completedLevels: [...this.data.completedLevels],
      bestScores: { ...this.data.bestScores },
      audio: { ...this.data.audio },
      settings: { ...this.data.settings },
    };
  }

  isLevelUnlocked(levelNumber) {
    return (
      Number.isInteger(levelNumber) &&
      levelNumber >= 1 &&
      levelNumber <= TOTAL_LEVELS &&
      levelNumber <= this.data.unlockedUpTo
    );
  }

  isLevelCompleted(levelNumber) {
    return this.data.completedLevels.includes(levelNumber);
  }

  getBestScore(levelNumber) {
    return this.data.bestScores[levelNumber] ?? 0;
  }

  recordLevelWin(levelNumber, score) {
    if (!this.isLevelUnlocked(levelNumber)) {
      return false;
    }

    if (!this.data.completedLevels.includes(levelNumber)) {
      this.data.completedLevels.push(levelNumber);
      this.data.completedLevels.sort((a, b) => a - b);
    }

    const cleanScore = Math.max(0, Math.floor(Number(score) || 0));
    const prevBest = this.data.bestScores[levelNumber] ?? 0;
    if (cleanScore > prevBest) {
      this.data.bestScores[levelNumber] = cleanScore;
    }

    if (levelNumber >= this.data.unlockedUpTo && levelNumber < TOTAL_LEVELS) {
      this.data.unlockedUpTo = levelNumber + 1;
    }

    this.data.totalScore = Object.values(this.data.bestScores).reduce((sum, v) => sum + v, 0);
    this.save();
    return true;
  }

  setAudioSettings(partial) {
    if (typeof partial.muted === 'boolean') {
      this.data.audio.muted = partial.muted;
    }
    if (typeof partial.effectsEnabled === 'boolean') {
      this.data.audio.effectsEnabled = partial.effectsEnabled;
    }
    if (typeof partial.bgmEnabled === 'boolean') {
      this.data.audio.bgmEnabled = partial.bgmEnabled;
    }
    if (typeof partial.bgmMuted === 'boolean') {
      this.data.audio.bgmMuted = partial.bgmMuted;
    }
    if (Number.isFinite(partial.bgmVolume)) {
      this.data.audio.bgmVolume = Math.max(0, Math.min(1, partial.bgmVolume));
    }
    if (Number.isFinite(partial.sfxVolume)) {
      this.data.audio.sfxVolume = Math.max(0, Math.min(1, partial.sfxVolume));
    }
    this.save();
  }

  setGameSettings(partial) {
    if (THEME_IDS.includes(partial.theme)) {
      this.data.settings.theme = partial.theme;
    }
    if (
      typeof partial.backgroundColor === 'string' &&
      /^#[0-9a-f]{6}$/i.test(partial.backgroundColor)
    ) {
      this.data.settings.backgroundColor = partial.backgroundColor;
    }
    if (AVATAR_IDS.includes(partial.avatar)) {
      this.data.settings.avatar = partial.avatar;
    }
    if (typeof partial.robotName === 'string') {
      const cleanName = partial.robotName.trim().slice(0, 16);
      this.data.settings.robotName = cleanName || 'VETTAIYAN';
    }
    this.save();
  }

  resetAllProgress() {
    const preservedAudio = { ...this.data.audio };
    const preservedSettings = { ...this.data.settings };
    this.data = createDefaultSave();
    this.data.audio = preservedAudio;
    this.data.settings = preservedSettings;
    this.save();
  }
}
