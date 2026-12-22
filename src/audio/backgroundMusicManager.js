import {
  BGM_SLOT_IDS,
  SUPPORTED_AUDIO_FORMATS,
  getTrackConfig,
  getTrackIdForLevel,
} from './bgmConfig.js';
import {
  clearCustomBgmFile,
  loadAllCustomBgmFiles,
  saveCustomBgmFile,
} from './bgmStorage.js';

const DEFAULT_FADE_MS = 280;

/**
 * Independent custom three-track Background Music Manager for ROBOT PUNCH.
 * Handles 15-level automatic rotation, smooth fade transitions, pause/resume
 * playback position preservation, browser autoplay unlock, and isolated BGM controls
 * without altering any game sound effects.
 */
export class BackgroundMusicManager {
  constructor({
    store = null,
    createAudio = null,
    fadeDurationMs = DEFAULT_FADE_MS,
    onStatusChange = null,
  } = {}) {
    this.store = store;
    this.createAudio =
      createAudio ||
      (() => (typeof Audio !== 'undefined' ? new Audio() : null));
    this.fadeDurationMs = fadeDurationMs;
    this.onStatusChange = onStatusChange;

    this.customTracks = {}; // { [slotId]: { url, name, revokeOnClear } }
    this.localAssetCache = {}; // { [slotId]: string | null }
    this.activeAudio = null;
    this.activeTrackId = null;
    this.activeLevel = null;
    this.isPlaying = false;
    this.isPaused = false;
    this.unlocked = false;
    this.pendingTrackRequest = null; // { levelNumber }
    this.playInFlight = null;
    this.fadeTimer = null;
    this.transitionToken = 0;
  }

  isEnabled() {
    return this.store?.getSnapshot().audio?.bgmEnabled !== false;
  }

  isMuted() {
    return Boolean(this.store?.getSnapshot().audio?.bgmMuted);
  }

  getVolume() {
    return this.store?.getSnapshot().audio?.bgmVolume ?? 0.45;
  }

  getEffectiveVolume() {
    if (!this.isEnabled() || this.isMuted()) {
      return 0;
    }
    return Math.max(0, Math.min(1, this.getVolume()));
  }

  async initStoredTracks() {
    const saved = await loadAllCustomBgmFiles();
    for (const slotId of BGM_SLOT_IDS) {
      const entry = saved[slotId];
      if (entry?.blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const url = URL.createObjectURL(entry.blob);
        this.setCustomTrackSource(slotId, url, entry.name || slotId, true);
      } else {
        await this.#resolveTrackUrl(slotId);
      }
    }
    this.#notifyStatus();
  }

  /**
   * Resolves and preloads metadata for a single BGM slot without starting playback.
   */
  async preloadSlot(slotId, timeoutMs = 1500) {
    if (!BGM_SLOT_IDS.includes(slotId)) return false;

    const saved = await loadAllCustomBgmFiles();
    const entry = saved[slotId];
    if (entry?.blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const url = URL.createObjectURL(entry.blob);
      this.setCustomTrackSource(slotId, url, entry.name || slotId, true);
    }

    const url = await this.#resolveTrackUrl(slotId);
    this.#notifyStatus();
    if (!url) return false;

    const probe = this.createAudio();
    if (!probe || typeof probe.addEventListener !== 'function') return true;

    return await new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(ok);
      };
      const timer = setTimeout(() => done(true), timeoutMs);
      probe.preload = 'metadata';
      probe.addEventListener('loadedmetadata', () => done(true), { once: true });
      probe.addEventListener('error', () => done(false), { once: true });
      probe.src = url;
    });
  }

  async setUserTrackFile(slotId, file) {
    if (!BGM_SLOT_IDS.includes(slotId) || !file) return false;
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return false;
    }
    const url = URL.createObjectURL(file);
    this.setCustomTrackSource(slotId, url, file.name || slotId, true);
    await saveCustomBgmFile(slotId, file);

    // If this slot is currently active during gameplay, seamlessly reload it
    if (this.activeTrackId === slotId && this.activeLevel && (this.isPlaying || this.pendingTrackRequest)) {
      const lvl = this.activeLevel;
      this.activeTrackId = null;
      await this.playForLevel(lvl);
    }
    this.#notifyStatus();
    return true;
  }

  async clearUserTrackFile(slotId) {
    if (!BGM_SLOT_IDS.includes(slotId)) return false;
    const prev = this.customTracks[slotId];
    if (prev?.revokeOnClear && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(prev.url);
    }
    delete this.customTracks[slotId];
    delete this.localAssetCache[slotId];
    await clearCustomBgmFile(slotId);
    if (this.activeTrackId === slotId) {
      await this.stop(true);
    }
    this.#notifyStatus();
    return true;
  }

  setCustomTrackSource(slotId, url, name = slotId, revokeOnClear = false) {
    if (!BGM_SLOT_IDS.includes(slotId) || !url) return;
    const prev = this.customTracks[slotId];
    if (prev?.revokeOnClear && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(prev.url);
    }
    this.customTracks[slotId] = { url, name, revokeOnClear };
  }

  getTrackStatus(slotId) {
    if (this.customTracks[slotId]) {
      return { loaded: true, label: this.customTracks[slotId].name, source: 'custom' };
    }
    if (this.localAssetCache[slotId]) {
      return {
        loaded: true,
        label: decodeURIComponent(this.localAssetCache[slotId].split('/').pop()),
        source: 'asset',
      };
    }
    return { loaded: false, label: 'No file selected', source: 'none' };
  }

  unlock() {
    this.unlocked = true;
    if (this.pendingTrackRequest && this.isEnabled() && !this.isMuted()) {
      const { levelNumber } = this.pendingTrackRequest;
      this.pendingTrackRequest = null;
      void this.playForLevel(levelNumber);
    } else if (
      this.activeAudio &&
      !this.isPaused &&
      this.activeAudio.paused &&
      this.playInFlight !== this.activeAudio &&
      this.isEnabled() &&
      !this.isMuted() &&
      (this.isPlaying || this.activeLevel)
    ) {
      this.applyVolumeImmediate();
      void this.#tryPlayAudio(this.activeAudio, this.activeLevel).then((ok) => {
        if (ok) {
          this.isPlaying = true;
          this.applyVolumeImmediate();
        }
      });
    } else if (this.activeLevel && !this.isPaused && !this.activeAudio && this.isEnabled() && !this.isMuted()) {
      void this.playForLevel(this.activeLevel);
    }
  }

  setEnabled(enabled) {
    const next = Boolean(enabled);
    this.store?.setAudioSettings({ bgmEnabled: next });
    if (!next) {
      void this.pause();
    } else if (this.activeLevel && this.isPaused) {
      void this.resume();
    } else if (this.activeLevel) {
      void this.playForLevel(this.activeLevel);
    }
    this.#notifyStatus();
    return next;
  }

  toggleMute() {
    const next = !this.isMuted();
    this.store?.setAudioSettings({ bgmMuted: next });
    this.applyVolumeImmediate();
    if (!next && this.activeLevel && !this.isPaused && (!this.activeAudio || this.activeAudio.paused)) {
      void this.playForLevel(this.activeLevel);
    }
    this.#notifyStatus();
    return next;
  }

  setVolume(volume) {
    const clean = Math.max(0, Math.min(1, Number(volume) || 0));
    this.store?.setAudioSettings({ bgmVolume: clean });
    this.applyVolumeImmediate();
    return clean;
  }

  applyVolumeImmediate() {
    if (this.activeAudio) {
      const vol = this.getEffectiveVolume();
      this.activeAudio.volume = vol;
      this.activeAudio.muted = vol <= 0;
    }
  }

  async #resolveTrackUrl(trackId) {
    if (this.customTracks[trackId]?.url) {
      return this.customTracks[trackId].url;
    }

    if (Object.prototype.hasOwnProperty.call(this.localAssetCache, trackId)) {
      return this.localAssetCache[trackId];
    }

    const cfg = getTrackConfig(trackId);
    if (!cfg) return null;

    // Probe browser-supported configured files first, then assets/audio/bgm{1,2,3}.{mp3,mpeg,ogg,wav}
    if (typeof fetch !== 'function') {
      return null;
    }

    const probe = this.createAudio();
    const canPlay = (mime) => {
      if (!probe || typeof probe.canPlayType !== 'function') return true;
      return probe.canPlayType(mime) !== '';
    };

    const candidates = [
      ...(cfg.configuredSources || []).filter(({ mime }) => canPlay(mime)).map(({ url }) => url),
      ...SUPPORTED_AUDIO_FORMATS.filter(({ mime }) => canPlay(mime)).map(({ ext }) => `${cfg.basePath}.${ext}`),
    ];

    for (const candidateUrl of candidates) {
      try {
        let res = await fetch(candidateUrl, { method: 'HEAD' });
        if (res.status === 405 || res.status === 501) {
          res = await fetch(candidateUrl, {
            method: 'GET',
            headers: { Range: 'bytes=0-0' },
          });
          res.body?.cancel?.().catch?.(() => {});
        }
        if (res.ok) {
          this.localAssetCache[trackId] = candidateUrl;
          this.#notifyStatus();
          return candidateUrl;
        }
      } catch {
        // Ignore network/missing file errors gracefully
      }
    }

    this.localAssetCache[trackId] = null;
    return null;
  }

  /**
   * Starts or rotates to the mapped BGM track for the given level.
   * Never runs multiple tracks simultaneously; fades out previous track before fade-in.
   */
  async playForLevel(levelNumber) {
    const targetTrackId = getTrackIdForLevel(levelNumber);
    if (!targetTrackId) return false;

    this.activeLevel = levelNumber;

    // Avoid restarting unnecessarily if the exact track is already actively playing
    if (
      this.activeTrackId === targetTrackId &&
      this.activeAudio &&
      this.isPlaying &&
      !this.isPaused
    ) {
      this.applyVolumeImmediate();
      return true;
    }

    const token = ++this.transitionToken;
    let url = this.#getKnownTrackUrl(targetTrackId);
    if (url === undefined) {
      url = await this.#resolveTrackUrl(targetTrackId);
    }
    if (token !== this.transitionToken) return false;

    if (!url) {
      // No user-supplied track for this slot; stop any prior track cleanly (do not substitute default music)
      await this.#stopCurrentAudio(true);
      this.activeTrackId = targetTrackId;
      this.isPlaying = false;
      this.isPaused = false;
      return false;
    }

    // Stop any previous track synchronously so the user gesture remains active for audio.play()
    this.#stopCurrentAudioSync();

    const audio = this.createAudio();
    if (!audio) return false;

    const targetVolume = this.getEffectiveVolume();
    audio.src = url;
    audio.loop = true;
    audio.preload = 'auto';
    audio.playsInline = true;
    audio.setAttribute?.('playsinline', '');
    audio.muted = targetVolume <= 0;
    audio.volume = 0;

    audio.addEventListener?.('error', () => {
      if (this.activeAudio === audio) {
        this.isPlaying = false;
        this.isPaused = false;
      }
    });

    this.activeAudio = audio;
    this.activeTrackId = targetTrackId;
    this.isPaused = false;

    if (!this.isEnabled()) {
      this.isPlaying = false;
      return false;
    }

    const started = await this.#tryPlayAudio(audio, levelNumber);
    if (token !== this.transitionToken) {
      audio.pause?.();
      return false;
    }

    if (started) {
      this.isPlaying = true;
      await this.#fadeVolume(audio, 0, this.getEffectiveVolume(), this.fadeDurationMs);
      if (this.activeAudio === audio && !this.isPaused) {
        audio.muted = this.getEffectiveVolume() <= 0;
      }
    }
    return started;
  }

  #getKnownTrackUrl(trackId) {
    if (this.customTracks[trackId]?.url) {
      return this.customTracks[trackId].url;
    }
    if (Object.prototype.hasOwnProperty.call(this.localAssetCache, trackId)) {
      return this.localAssetCache[trackId];
    }
    return undefined;
  }

  async #tryPlayAudio(audio, levelNumber = this.activeLevel) {
    if (!audio || typeof audio.play !== 'function') return false;
    this.playInFlight = audio;
    try {
      const maybePromise = audio.play();
      if (maybePromise && typeof maybePromise.then === 'function') {
        await maybePromise;
      }
      this.unlocked = true;
      return true;
    } catch {
      // Browser autoplay restriction: defer until user interaction unlocks audio
      if (levelNumber) {
        this.pendingTrackRequest = { levelNumber };
      }
      this.isPlaying = false;
      return false;
    } finally {
      if (this.playInFlight === audio) {
        this.playInFlight = null;
      }
    }
  }

  /**
   * Pauses active BGM while preserving exact playback position (`currentTime`).
   */
  async pause() {
    const token = ++this.transitionToken;
    this.#cancelFade();
    this.pendingTrackRequest = null;

    if (!this.activeAudio || this.isPaused) {
      return false;
    }

    const audio = this.activeAudio;
    this.isPaused = true;
    this.isPlaying = false;
    await this.#fadeVolume(audio, audio.volume ?? 0, 0, Math.min(140, this.fadeDurationMs));
    if (token === this.transitionToken && this.isPaused) {
      audio.pause?.();
    }
    return true;
  }

  /**
   * Resumes paused BGM from its preserved `currentTime` without restarting.
   */
  async resume() {
    if (!this.isEnabled()) return false;
    if (!this.activeAudio) {
      return this.activeLevel ? this.playForLevel(this.activeLevel) : false;
    }
    if (!this.isPaused && !this.activeAudio.paused) {
      return true;
    }

    this.transitionToken += 1;
    this.isPaused = false;
    this.activeAudio.muted = this.getEffectiveVolume() <= 0;
    const ok = await this.#tryPlayAudio(this.activeAudio, this.activeLevel);
    if (ok) {
      this.isPlaying = true;
      await this.#fadeVolume(this.activeAudio, 0, this.getEffectiveVolume(), Math.min(180, this.fadeDurationMs));
    }
    return ok;
  }

  async stop(fadeOut = true) {
    this.transitionToken += 1;
    this.pendingTrackRequest = null;
    this.playInFlight = null;
    this.activeLevel = null;
    await this.#stopCurrentAudio(fadeOut);
    this.activeTrackId = null;
    this.isPlaying = false;
    this.isPaused = false;
  }

  #stopCurrentAudioSync() {
    this.#cancelFade();
    const audio = this.activeAudio;
    if (!audio) return;
    this.activeAudio = null;
    try {
      audio.volume = 0;
      audio.muted = true;
      audio.pause?.();
      audio.currentTime = 0;
    } catch {
      // Ignore cleanup errors on mocked/disposed elements
    }
  }

  async #stopCurrentAudio(fadeOut = true) {
    this.#cancelFade();
    const audio = this.activeAudio;
    if (!audio) return;
    this.activeAudio = null;

    if (fadeOut && !audio.paused && (audio.volume ?? 0) > 0 && this.fadeDurationMs > 0) {
      await this.#fadeVolume(audio, audio.volume, 0, this.fadeDurationMs);
    }
    try {
      audio.pause?.();
      audio.currentTime = 0;
    } catch {
      // Ignore cleanup errors on mocked/disposed elements
    }
  }

  #cancelFade() {
    if (this.fadeTimer !== null) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  #fadeVolume(audio, fromVol, toVol, durationMs) {
    this.#cancelFade();
    if (!audio) return Promise.resolve();
    if (durationMs <= 0 || fromVol === toVol) {
      audio.volume = toVol;
      return Promise.resolve();
    }

    const steps = 8;
    const stepMs = Math.max(10, Math.floor(durationMs / steps));
    let currentStep = 0;
    audio.volume = fromVol;

    return new Promise((resolve) => {
      this.fadeTimer = setInterval(() => {
        currentStep += 1;
        const t = Math.min(1, currentStep / steps);
        audio.volume = Math.max(0, Math.min(1, fromVol + (toVol - fromVol) * t));
        if (currentStep >= steps) {
          this.#cancelFade();
          resolve();
        }
      }, stepMs);
    });
  }

  #notifyStatus() {
    if (typeof this.onStatusChange === 'function') {
      this.onStatusChange();
    }
  }

  destroy() {
    void this.stop(false);
    for (const slotId of BGM_SLOT_IDS) {
      const entry = this.customTracks[slotId];
      if (entry?.revokeOnClear && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(entry.url);
      }
    }
    this.customTracks = {};
  }
}
