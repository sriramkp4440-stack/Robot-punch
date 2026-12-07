import { GAME_STATES, MAX_DT, PLAYER_CONFIG, TOTAL_LEVELS } from './constants.js';
import { ProgressionStore } from './storage.js';

/**
 * Centralized game state manager for ROBOT PUNCH.
 * Enforces level locks, run lifecycle, pause/resume, and restart invariants.
 */
export class GameEngine {
  constructor({ store = new ProgressionStore(), onStateChange = null } = {}) {
    this.store = store;
    this.onStateChange = onStateChange;

    this.state = GAME_STATES.MENU;
    this.currentLevelNumber = 1;
    this.levelConfig = null;

    this.run = this.#createEmptyRun(1);
    this.listeners = new Set();
  }

  #createEmptyRun(levelNumber) {
    return {
      levelNumber,
      score: 0,
      combo: 0,
      maxCombo: 0,
      perfectHits: 0,
      goodHits: 0,
      whiffs: 0,
      defeatedCount: 0,
      targetCount: 0,
      waveIndex: 0,
      totalWaves: 1,
      timeRemaining: 0,
      elapsedTime: 0,
      hp: PLAYER_CONFIG.MAX_HP,
      maxHp: PLAYER_CONFIG.MAX_HP,
      failReason: '',
    };
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  #emit(eventType, payload = {}) {
    const snapshot = this.getSnapshot();
    if (typeof this.onStateChange === 'function') {
      this.onStateChange(eventType, snapshot, payload);
    }
    for (const listener of this.listeners) {
      listener(eventType, snapshot, payload);
    }
  }

  setState(nextState, payload = {}) {
    this.state = nextState;
    this.#emit('stateChange', { state: nextState, ...payload });
  }

  openMenu() {
    this.setState(GAME_STATES.MENU);
  }

  openLevelSelect() {
    this.setState(GAME_STATES.LEVEL_SELECT);
  }

  /**
   * Starts a level only if it is unlocked in persistent progression.
   * Returns true if started, false if blocked by lock restrictions.
   */
  startLevel(levelNumber, levelConfig = null) {
    if (!this.store.isLevelUnlocked(levelNumber)) {
      this.#emit('levelLocked', { levelNumber });
      return false;
    }

    this.currentLevelNumber = levelNumber;
    this.levelConfig = levelConfig;
    this.run = this.#createEmptyRun(levelNumber);

    if (levelConfig) {
      this.run.timeRemaining = levelConfig.timeLimit ?? 60;
      this.run.targetCount = levelConfig.targetCount ?? 0;
      this.run.totalWaves = levelConfig.waves ? levelConfig.waves.length : 1;
      this.run.maxHp = levelConfig.playerHp ?? PLAYER_CONFIG.MAX_HP;
      this.run.hp = this.run.maxHp;
    }

    this.setState(GAME_STATES.PLAYING, { levelNumber });
    return true;
  }

  pause() {
    if (this.state !== GAME_STATES.PLAYING) {
      return false;
    }
    this.setState(GAME_STATES.PAUSED);
    return true;
  }

  resume() {
    if (this.state !== GAME_STATES.PAUSED) {
      return false;
    }
    this.setState(GAME_STATES.PLAYING);
    return true;
  }

  togglePause() {
    if (this.state === GAME_STATES.PLAYING) {
      return this.pause();
    }
    if (this.state === GAME_STATES.PAUSED) {
      return this.resume();
    }
    return false;
  }

  /**
   * Restarts the active level cleanly without altering permanent progression.
   */
  restartLevel() {
    return this.startLevel(this.currentLevelNumber, this.levelConfig);
  }

  completeCurrentLevel() {
    if (this.state !== GAME_STATES.PLAYING) {
      return false;
    }

    this.store.recordLevelWin(this.currentLevelNumber, this.run.score);

    if (this.currentLevelNumber >= TOTAL_LEVELS) {
      this.setState(GAME_STATES.VICTORY, { levelNumber: this.currentLevelNumber });
    } else {
      this.setState(GAME_STATES.LEVEL_COMPLETE, { levelNumber: this.currentLevelNumber });
    }
    return true;
  }

  failCurrentLevel(reason = 'INTEGRITY DEPLETED') {
    if (this.state !== GAME_STATES.PLAYING) {
      return false;
    }
    this.run.failReason = reason;
    this.setState(GAME_STATES.GAME_OVER, { reason });
    return true;
  }

  update(rawDt) {
    if (this.state !== GAME_STATES.PLAYING) {
      return;
    }
    const dt = Math.max(0, Math.min(MAX_DT, Number(rawDt) || 0));
    this.run.elapsedTime += dt;
  }

  getSnapshot() {
    return {
      state: this.state,
      currentLevelNumber: this.currentLevelNumber,
      run: { ...this.run },
      progression: this.store.getSnapshot(),
    };
  }
}
