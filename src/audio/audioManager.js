/**
 * Procedural Web Audio synthesizer for ROBOT PUNCH (Arcade G0110 Core).
 * Features a multi-layer cinematic action BGM (sub-bass, orchestral pad chords,
 * taiko/snare percussion, and heroic lead) with zero external copyrighted assets.
 */
export class AudioManager {
  constructor({ store = null } = {}) {
    this.store = store;
    this.ctx = null;
    this.noiseBuffer = null;
    this.bgmBus = null;
    this.unlocked = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.bgmPlaying = false;
    this.bgmIntensity = 'heroic'; // 'heroic' | 'tense' | 'boss'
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

  setBgmVolume(volume) {
    if (this.bgmBus && this.ctx) {
      const target = this.isMuted() ? 0 : Math.max(0, Math.min(1, volume));
      this.bgmBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
    }
  }

  setIntensity(mode = 'heroic') {
    const valid = mode === 'boss' || mode === 'tense' ? mode : 'heroic';
    if (this.bgmIntensity !== valid) {
      this.bgmIntensity = valid;
      if (this.bgmPlaying) {
        this.stopBGM();
        this.startBGM();
      }
    }
  }

  unlock() {
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.bgmBus = this.ctx.createGain();
      this.bgmBus.gain.value = this.isMuted() ? 0 : this.getBgmVolume();
      this.bgmBus.connect(this.ctx.destination);
      this.noiseBuffer = this.#createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    // iOS Safari / mobile WebViews require an actual buffer playback inside a user gesture to fully unlock audio output.
    if (!this.unlocked && typeof this.ctx.createBuffer === 'function' && typeof this.ctx.createBufferSource === 'function') {
      try {
        const silentBuffer = this.ctx.createBuffer(1, 1, Math.max(8000, this.ctx.sampleRate || 22050));
        const source = this.ctx.createBufferSource();
        source.buffer = silentBuffer;
        source.connect(this.ctx.destination);
        source.start(0);
      } catch {
        // Ignore if mock/minimal AudioContext does not support BufferSource
      }
    }
    this.unlocked = true;
    return true;
  }

  #createNoiseBuffer() {
    if (!this.ctx) return null;
    const length = Math.floor(this.ctx.sampleRate * 0.25);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  toggleMute() {
    if (!this.store) return false;
    const next = !this.isMuted();
    this.store.setAudioSettings({ muted: next });
    if (next) {
      this.stopBGM();
    } else if (this.bgmBus && this.ctx) {
      this.bgmBus.gain.setTargetAtTime(this.getBgmVolume(), this.ctx.currentTime, 0.02);
    }
    return next;
  }

  #tone({ freq = 440, endFreq = null, duration = 0.1, type = 'square', gain = 0.2, delay = 0 } = {}) {
    if (this.isMuted() || !this.areEffectsEnabled() || !this.ctx) return;
    if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      this.ctx.resume().catch(() => {});
    }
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
    this.#tone({ freq: 95, endFreq: 45, duration: 0.13, type: 'sine', gain: 0.32 });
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

  /**
   * Starts the multi-layer cinematic action BGM loop (64-step 4-bar minor score: Am - F - Dm - E).
   */
  startBGM() {
    if (this.bgmPlaying || this.isMuted() || typeof window === 'undefined') return;
    if (!this.unlocked) return;

    this.bgmPlaying = true;
    this.setBgmVolume(this.getBgmVolume());

    // 4 bars x 16 sixteenth-note steps: Am -> F -> Dm -> E
    const barRoots = [110.0, 87.31, 73.42, 82.41]; // A2, F2, D2, E2
    const barChords = [
      [220.0, 261.63, 329.63], // Am
      [174.61, 220.0, 261.63], // F
      [146.83, 174.61, 220.0], // Dm
      [164.81, 207.65, 246.94], // E major (tension)
    ];
    const leadPattern = [
      440, 0, 523.25, 0, 659.25, 0, 587.33, 523.25, 440, 0, 392.0, 440, 523.25, 0, 493.88, 0,
      349.23, 0, 440, 0, 523.25, 0, 659.25, 587.33, 523.25, 0, 440, 0, 392.0, 0, 440, 0,
      293.66, 0, 349.23, 0, 440, 0, 587.33, 523.25, 493.88, 0, 440, 0, 392.0, 0, 349.23, 0,
      329.63, 0, 415.3, 0, 493.88, 0, 659.25, 0, 587.33, 523.25, 493.88, 440, 415.3, 0, 493.88, 0,
    ];

    const stepMs = this.bgmIntensity === 'boss' ? 102 : this.bgmIntensity === 'tense' ? 112 : 122;

    this.bgmTimer = window.setInterval(() => {
      if (this.isMuted() || !this.ctx || this.ctx.state !== 'running') return;
      const step = this.bgmStep % 64;
      const bar = Math.floor(step / 16);
      const stepInBar = step % 16;
      const root = barRoots[bar];

      // 1. Cinematic orchestral brass/string pad on each bar downbeat
      if (stepInBar === 0) {
        this.#playPadChord(barChords[bar], stepMs * 15 / 1000);
      }

      // 2. Driving filtered sub-bass ostinato (16th-note cinematic pulse)
      const bassMult = stepInBar % 4 === 2 ? 2 : 1;
      if (stepInBar % 2 === 0 || this.bgmIntensity !== 'heroic') {
        this.#playBassPulse(root * bassMult, stepMs * 1.4 / 1000, stepInBar % 4 === 0 ? 0.24 : 0.16);
      }

      // 3. Taiko kick + snare + hi-hat percussion
      if (stepInBar === 0 || stepInBar === 6 || stepInBar === 8 || (this.bgmIntensity === 'boss' && stepInBar === 14)) {
        this.#playTaikoKick();
      }
      if (stepInBar === 4 || stepInBar === 12) {
        this.#playSnareHit();
      }
      if (stepInBar % 2 === 1) {
        this.#playHiHat(stepInBar % 4 === 3 ? 0.07 : 0.04);
      }

      // 4. Heroic film-score lead melody (+ octave harmony in boss intensity)
      const leadFreq = leadPattern[step];
      if (leadFreq > 0) {
        this.#playFilteredVoice(leadFreq, 0.22, 'sawtooth', 0.14, 2100);
        if (this.bgmIntensity === 'boss') {
          this.#playFilteredVoice(leadFreq * 2, 0.14, 'triangle', 0.07, 3200);
        }
      }

      this.bgmStep += 1;
    }, stepMs);
  }

  #playPadChord(freqs, duration) {
    if (!this.ctx || !this.bgmBus) return;
    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.linearRampToValueAtTime(1450, now + duration * 0.6);
    filter.connect(this.bgmBus);

    for (const freq of freqs) {
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      amp.gain.setValueAtTime(0.0001, now);
      amp.gain.linearRampToValueAtTime(0.045, now + 0.18);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(amp);
      amp.connect(filter);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }
  }

  #playBassPulse(freq, duration, gainVal) {
    if (!this.ctx || !this.bgmBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const amp = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + duration);

    amp.gain.setValueAtTime(gainVal, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(amp);
    amp.connect(this.bgmBus);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  #playFilteredVoice(freq, duration, type, gainVal, cutoff) {
    if (!this.ctx || !this.bgmBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const amp = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, now);

    amp.gain.setValueAtTime(gainVal, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(amp);
    amp.connect(this.bgmBus);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  #playTaikoKick() {
    if (!this.ctx || !this.bgmBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.14);
    amp.gain.setValueAtTime(0.38, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(amp);
    amp.connect(this.bgmBus);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  #playSnareHit() {
    if (!this.ctx || !this.bgmBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, now);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0.18, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    noise.connect(filter);
    filter.connect(amp);
    amp.connect(this.bgmBus);
    noise.start(now);
    noise.stop(now + 0.12);
  }

  #playHiHat(gainVal) {
    if (!this.ctx || !this.bgmBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6500, now);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gainVal, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    noise.connect(filter);
    filter.connect(amp);
    amp.connect(this.bgmBus);
    noise.start(now);
    noise.stop(now + 0.05);
  }

  stopBGM() {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.bgmPlaying = false;
  }
}
