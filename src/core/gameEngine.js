import { GAME_STATES, LANES, MAX_DT, PALETTE, PLAYER_CONFIG, PLAYER_X, TOTAL_LEVELS } from './constants.js';
import { ProgressionStore } from './storage.js';
import { PlayerRobot } from '../entities/player.js';
import { CombatSystem } from '../systems/combatSystem.js';

/**
 * Centralized game state manager and simulation coordinator for ROBOT PUNCH.
 */
export class GameEngine {
  constructor({ store = new ProgressionStore(), onStateChange = null } = {}) {
    this.store = store;
    this.onStateChange = onStateChange;
    this.combatSystem = new CombatSystem();

    this.state = GAME_STATES.MENU;
    this.currentLevelNumber = 1;
    this.levelConfig = null;

    this.player = new PlayerRobot(PLAYER_CONFIG.MAX_HP);
    this.enemies = [];
    this.hazards = [];
    this.boss = null;
    this.particles = [];
    this.floatingTexts = [];
    this.shakeOffset = { x: 0, y: 0 };
    this.hitStopTimer = 0;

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

  startLevel(levelNumber, levelConfig = null) {
    if (!this.store.isLevelUnlocked(levelNumber)) {
      this.#emit('levelLocked', { levelNumber });
      return false;
    }

    this.currentLevelNumber = levelNumber;
    this.levelConfig = levelConfig;
    this.run = this.#createEmptyRun(levelNumber);

    const maxHp = levelConfig?.playerHp ?? PLAYER_CONFIG.MAX_HP;
    this.player.reset(maxHp);
    this.enemies = [];
    this.hazards = [];
    this.boss = null;
    this.particles = [];
    this.floatingTexts = [];
    this.shakeOffset = { x: 0, y: 0 };
    this.hitStopTimer = 0;

    if (levelConfig) {
      this.run.timeRemaining = levelConfig.timeLimit ?? 60;
      this.run.targetCount = levelConfig.targetCount ?? 0;
      this.run.totalWaves = levelConfig.waves ? levelConfig.waves.length : 1;
      this.run.maxHp = maxHp;
      this.run.hp = maxHp;
    }

    this.setState(GAME_STATES.PLAYING, { levelNumber });
    return true;
  }

  punch(lane) {
    if (this.state !== GAME_STATES.PLAYING) {
      return false;
    }
    const started = this.player.requestPunch(lane);
    if (started) {
      this.#emit('punch', { lane });
    }
    return started;
  }

  /**
   * Punches toward the nearest active enemy (or current facing if arena is clear).
   */
  smartPunch() {
    if (this.state !== GAME_STATES.PLAYING) {
      return false;
    }
    let bestLane = this.player.facing || LANES.RIGHT;
    let bestDist = Infinity;
    for (const e of this.enemies) {
      if (!e.isAlive()) continue;
      const dist = e.getDistanceToPlayer();
      if (dist < bestDist) {
        bestDist = dist;
        bestLane = e.lane;
      }
    }
    if (this.boss && this.boss.isAlive() && this.boss.isChargingInLane()) {
      const bDist = this.boss.getDistanceToPlayer();
      if (bDist < bestDist) {
        bestLane = this.boss.lane;
      }
    }
    return this.punch(bestLane);
  }

  pause() {
    if (this.state !== GAME_STATES.PLAYING) return false;
    this.setState(GAME_STATES.PAUSED);
    return true;
  }

  resume() {
    if (this.state !== GAME_STATES.PAUSED) return false;
    this.setState(GAME_STATES.PLAYING);
    return true;
  }

  togglePause() {
    if (this.state === GAME_STATES.PLAYING) return this.pause();
    if (this.state === GAME_STATES.PAUSED) return this.resume();
    return false;
  }

  restartLevel() {
    return this.startLevel(this.currentLevelNumber, this.levelConfig);
  }

  completeCurrentLevel() {
    if (this.state !== GAME_STATES.PLAYING) return false;
    this.store.recordLevelWin(this.currentLevelNumber, this.run.score);

    if (this.currentLevelNumber >= TOTAL_LEVELS) {
      this.setState(GAME_STATES.VICTORY, { levelNumber: this.currentLevelNumber });
    } else {
      this.setState(GAME_STATES.LEVEL_COMPLETE, { levelNumber: this.currentLevelNumber });
    }
    return true;
  }

  failCurrentLevel(reason = 'INTEGRITY DEPLETED') {
    if (this.state !== GAME_STATES.PLAYING) return false;
    this.run.failReason = reason;
    this.setState(GAME_STATES.GAME_OVER, { reason });
    return true;
  }

  addFloatingText(text, x, y, color = PALETTE.CYAN) {
    this.floatingTexts.push({
      text,
      x,
      y,
      color,
      ttl: 0.72,
      maxTtl: 0.72,
    });
  }

  update(rawDt) {
    if (this.state !== GAME_STATES.PLAYING) {
      return;
    }
    const dt = Math.max(0, Math.min(MAX_DT, Number(rawDt) || 0));

    // Update floating feedback even during micro hit-stop
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.ttl -= dt;
      ft.y -= 42 * dt;
      if (ft.ttl <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    this.run.elapsedTime += dt;

    const playerStep = this.player.update(dt);
    if (playerStep.whiffed) {
      this.run.whiffs += 1;
      this.run.combo = 0;
      const dir = this.player.facing === LANES.LEFT ? -1 : 1;
      this.addFloatingText('WHIFF!', PLAYER_X + dir * 75, 310, PALETTE.MUTED);
      this.#emit('whiff', {});
    }

    for (const enemy of this.enemies) {
      enemy.update(dt);
    }

    const events = this.combatSystem.resolve({
      player: this.player,
      enemies: this.enemies,
      hazards: this.hazards,
      run: this.run,
    });

    for (const ev of events) {
      if (ev.type === 'defeat' || ev.type === 'hit') {
        const label =
          ev.judgement === 'PERFECT'
            ? `PERFECT! +${ev.scoreGained}`
            : `GOOD +${ev.scoreGained}`;
        const color = ev.judgement === 'PERFECT' ? PALETTE.AMBER : PALETTE.CYAN;
        this.addFloatingText(label, ev.x, ev.y, color);
        if (ev.judgement === 'PERFECT') {
          this.hitStopTimer = 0.032;
        }
        this.#emit(ev.type, ev);
      } else if (ev.type === 'blocked') {
        this.addFloatingText('GUARDED!', ev.x, ev.y, PALETTE.RED);
        this.#emit('blocked', ev);
      } else if (ev.type === 'playerHit') {
        this.addFloatingText('-1 HP', PLAYER_X, 290, PALETTE.RED);
        this.#emit('playerHit', ev);
      } else if (ev.type === 'hazardShock') {
        this.addFloatingText('SHOCKED!', PLAYER_X, 285, PALETTE.MAGENTA);
        this.#emit('hazardShock', ev);
      }
    }

    this.enemies = this.enemies.filter((e) => !e.shouldRemove());
    this.run.hp = this.player.hp;

    if (this.run.hp <= 0) {
      this.failCurrentLevel('ROBOT INTEGRITY DEPLETED');
    }
  }

  getSnapshot() {
    return {
      state: this.state,
      currentLevelNumber: this.currentLevelNumber,
      levelTitle: this.levelConfig?.name ?? `Arena ${this.currentLevelNumber}`,
      run: { ...this.run },
      player: this.player,
      enemies: this.enemies,
      hazards: this.hazards,
      boss: this.boss,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      shakeOffset: this.shakeOffset,
      progression: this.store.getSnapshot(),
    };
  }
}
