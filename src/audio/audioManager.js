/**
 * Procedural Web Audio synthesizer for ROBOT PUNCH (Arcade G0110 Core).
 * Zero external copyrighted audio assets; handles browser autoplay policies safely.
 */
export class AudioManager {
  constructor({ store = null } = {}) {
    this.store = store;
    this.ctx = null;
    this.unlocked = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.bgmPlaying = false;
  }

  isMuted() {
    return Boolean(this.store?.getSnapshot().audio?.muted);
  }

  getSfxVolume() {
    return this.store?.getSnapshot().audio?.sfxVolume ?? 0.75;
  }

  areEffectsEnabled() {
    return this.store?.getSnapshot().audio?.effectsEnabled !== false;
  }

  getBgmVolume() {
    return this.store?.getSnapshot().audio?.bgmVolume ?? 0.45;
  }

  unlock() {
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    return true;
  }

  toggleMute() {
    if (!this.store) return false;
    const next = !this.isMuted();
    this.store.setAudioSettings({ muted: next });
    if (next) {
      this.stopBGM();
    }
    return next;
  }

  #tone({ freq = 440, endFreq = null, duration = 0.1, type = 'square', gain = 0.2, delay = 0 } = {}) {
    if (this.isMuted() || !this.areEffectsEnabled() || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    const scaledGain = Math.max(0.0001, gain * this.getSfxVolume());
    amp.gain.setValueAtTime(scaledGain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playUiClick() {
    this.unlock();
    this.#tone({ freq: 640, endFreq: 880, duration: 0.055, type: 'triangle', gain: 0.16 });
  }

  playPunchWhoosh() {
    this.unlock();
    this.#tone({ freq: 260, endFreq: 110, duration: 0.075, type: 'sawtooth', gain: 0.14 });
  }

  playHit(isPerfect = false) {
    this.unlock();
    this.#tone({ freq: 180, endFreq: 65, duration: 0.1, type: 'square', gain: 0.24 });
    if (isPerfect) {
      this.#tone({ freq: 780, endFreq: 1180, duration: 0.12, type: 'triangle', gain: 0.2, delay: 0.02 });
    }
  }

  playDefeat() {
    this.unlock();
    this.#tone({ freq: 220, endFreq: 55, duration: 0.14, type: 'sawtooth', gain: 0.25 });
    this.#tone({ freq: 520, endFreq: 780, duration: 0.11, type: 'square', gain: 0.16, delay: 0.04 });
  }

  playBlocked() {
    this.unlock();
    this.#tone({ freq: 340, endFreq: 210, duration: 0.09, type: 'square', gain: 0.2 });
  }

  playPlayerHit() {
    this.unlock();
    this.#tone({ freq: 140, endFreq: 55, duration: 0.22, type: 'sawtooth', gain: 0.28 });
  }

  playHazardShock() {
    this.unlock();
    this.#tone({ freq: 540, endFreq: 130, duration: 0.18, type: 'sawtooth', gain: 0.25 });
    this.#tone({ freq: 410, endFreq: 95, duration: 0.18, type: 'square', gain: 0.18, delay: 0.04 });
  }

  playLevelComplete() {
    this.unlock();
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      this.#tone({ freq, duration: 0.13, type: 'triangle', gain: 0.2, delay: idx * 0.08 });
    });
  }

  playVictory() {
    this.unlock();
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, idx) => {
      this.#tone({ freq, duration: 0.16, type: 'square', gain: 0.18, delay: idx * 0.09 });
    });
  }

  playGameOver() {
    this.unlock();
    [330, 262, 196, 146].forEach((freq, idx) => {
      this.#tone({ freq, duration: 0.16, type: 'sawtooth', gain: 0.18, delay: idx * 0.1 });
    });
  }

  startBGM() {
    if (this.bgmPlaying || this.isMuted() || typeof window === 'undefined') return;
    if (!this.unlocked) return;

    this.bgmPlaying = true;
    const bassNotes = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
    const leadNotes = [440, 0, 523.25, 0, 587.33, 659.25, 523.25, 440];

    this.bgmTimer = window.setInterval(() => {
      if (this.isMuted() || !this.ctx || this.ctx.state !== 'running') return;
      const step = this.bgmStep % bassNotes.length;
      const bgmScale = this.getBgmVolume() * 0.16;

      this.#bgmNote(bassNotes[step], 0.16, 'triangle', bgmScale);
      if (leadNotes[step] > 0 && this.bgmStep % 2 === 0) {
        this.#bgmNote(leadNotes[step], 0.11, 'square', bgmScale * 0.55);
      }
      this.bgmStep += 1;
    }, 185);
  }

  #bgmNote(freq, duration, type, gainValue) {
    if (!this.ctx || gainValue <= 0) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    amp.gain.setValueAtTime(Math.max(0.0001, gainValue), now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(amp);
    amp.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  stopBGM() {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.bgmPlaying = false;
  }
}
