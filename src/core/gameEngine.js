import {
  GAME_STATES,
  FAST_CLEAR_BONUS_SEC,
  FAST_CLEAR_THRESHOLD_SEC,
  LANES,
  MAX_DT,
  MAX_PAUSES_PER_LEVEL,
  PALETTE,
  PLAYER_CONFIG,
  PLAYER_X,
  SECOND_CHANCE_RESTART_DELAY,
  TOTAL_LEVELS,
} from './constants.js';
import { ProgressionStore } from './storage.js';
import { PlayerRobot } from '../entities/player.js';
import { createEnemy } from '../entities/enemy.js';
import { createHazards } from '../entities/hazard.js';
import { OmegaBoss } from '../entities/boss.js';
import { CombatSystem } from '../systems/combatSystem.js';
import { ParticleSystem } from '../systems/particleSystem.js';
import { WaveSpawner } from '../systems/spawner.js';
import {
  OBJECTIVE_TYPES,
  calculateCompletionBonus,
  getLevelConfig,
} from '../levels/levelConfigs.js';

/**
 * Centralized game state manager and simulation coordinator for ROBOT PUNCH.
 */
export class GameEngine {
  constructor({ store = new ProgressionStore(), onStateChange = null } = {}) {
    this.store = store;
    this.onStateChange = onStateChange;
    this.combatSystem = new CombatSystem();
    this.vfx = new ParticleSystem();

    this.state = GAME_STATES.MENU;
    this.currentLevelNumber = 1;
    this.levelConfig = null;

    this.player = new PlayerRobot(PLAYER_CONFIG.MAX_HP);
    this.enemies = [];
    this.hazards = [];
    this.boss = null;
    this.spawner = null;
    this.floatingTexts = [];
    this.levelIntroTimer = 0;
    this.hitStopTimer = 0;
    this.autoRestartTimer = 0;
    this.pendingLevelTimeBonus = null;
    this.secondChanceUsed = false;
    this.exitReturnState = GAME_STATES.PLAYING;

    this.run = this.#createEmptyRun(1);
    this.listeners = new Set();
  }

  #createEmptyRun(levelNumber) {
    return {
      levelNumber,
      score: 0,
      completionBonus: 0,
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
      pauseCount: 0,
      bonusTimeApplied: 0,
      timeBonusAwarded: 0,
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
    this.autoRestartTimer = 0;
    this.secondChanceUsed = false;
    this.setState(GAME_STATES.MENU);
  }

  openLevelSelect() {
    this.autoRestartTimer = 0;
    this.secondChanceUsed = false;
    this.setState(GAME_STATES.LEVEL_SELECT);
  }

  startLevel(levelNumber, overrideConfig = null) {
    if (!this.store.isLevelUnlocked(levelNumber)) {
      this.#emit('levelLocked', { levelNumber });
      return false;
    }

    const config = overrideConfig || getLevelConfig(levelNumber);
    const bonusTime = this.pendingLevelTimeBonus?.levelNumber === levelNumber
      ? this.pendingLevelTimeBonus.seconds
      : 0;
    this.pendingLevelTimeBonus = null;
    this.currentLevelNumber = levelNumber;
    this.levelConfig = config;
    this.run = this.#createEmptyRun(levelNumber);
    this.autoRestartTimer = 0;

    const maxHp = config?.playerHp ?? PLAYER_CONFIG.MAX_HP;
    this.player.reset(maxHp);
    this.enemies = [];
    this.hazards = createHazards(config?.hazards || []);
    this.boss = config?.objectiveType === OBJECTIVE_TYPES.BOSS ? new OmegaBoss(config.bossHp ?? 15) : null;
    this.spawner = config ? new WaveSpawner(config) : null;
    this.vfx.reset();
    this.floatingTexts = [];
    this.levelIntroTimer = 1.45;
    this.hitStopTimer = 0;

    if (config) {
      this.run.bonusTimeApplied = bonusTime;
      this.run.timeRemaining = (config.timeLimit ?? 60) + bonusTime;
      this.run.targetCount = config.targetCount ?? 0;
      this.run.totalWaves = config.waves ? config.waves.length : 1;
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
    if (this.run.pauseCount >= MAX_PAUSES_PER_LEVEL) return false;
    this.run.pauseCount += 1;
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
    if (this.state === GAME_STATES.EXIT_CONFIRM) return this.cancelExitPrompt();
    return false;
  }

  /**
   * Opens in-game Exit confirmation without consuming a level pause.
   */
  openExitPrompt() {
    if (this.state !== GAME_STATES.PLAYING && this.state !== GAME_STATES.PAUSED) {
      return false;
    }
    this.exitReturnState = this.state;
    this.setState(GAME_STATES.EXIT_CONFIRM);
    return true;
  }

  cancelExitPrompt() {
    if (this.state !== GAME_STATES.EXIT_CONFIRM) return false;
    const target = this.exitReturnState === GAME_STATES.PAUSED ? GAME_STATES.PAUSED : GAME_STATES.PLAYING;
    this.setState(target);
    return true;
  }

  exitApp() {
    this.autoRestartTimer = 0;
    this.secondChanceUsed = false;
    this.setState(GAME_STATES.EXITED);
    return true;
  }

  restartLevel() {
    if (this.state === GAME_STATES.GAME_OVER) {
      this.autoRestartTimer = 0;
      if (this.secondChanceUsed) {
        this.secondChanceUsed = false;
        return this.startLevel(1);
      }
      this.secondChanceUsed = true;
      return this.startLevel(this.currentLevelNumber, this.levelConfig);
    }
    if (!this.store.isLevelUnlocked(this.currentLevelNumber)) {
      return this.startLevel(1);
    }
    return this.startLevel(this.currentLevelNumber, this.levelConfig);
  }

  completeCurrentLevel() {
    if (this.state !== GAME_STATES.PLAYING) return false;
    this.secondChanceUsed = false;
    this.run.timeBonusAwarded = 0;
    if (
      this.currentLevelNumber < TOTAL_LEVELS &&
      this.run.elapsedTime < FAST_CLEAR_THRESHOLD_SEC
    ) {
      this.run.timeBonusAwarded = FAST_CLEAR_BONUS_SEC;
      this.pendingLevelTimeBonus = {
        levelNumber: this.currentLevelNumber + 1,
        seconds: FAST_CLEAR_BONUS_SEC,
      };
    }
    const bonus = calculateCompletionBonus(this.run, this.levelConfig);
    this.run.completionBonus = bonus;
    this.run.score += bonus;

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
    if (reason === 'TIME EXPIRED') {
      this.pendingLevelTimeBonus = null;
    }
    if (this.secondChanceUsed) {
      this.store.resetAllProgress();
    }
    this.autoRestartTimer = this.secondChanceUsed ? SECOND_CHANCE_RESTART_DELAY : 0;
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

  #checkLevelOutcome() {
    if (this.run.hp <= 0) {
      this.failCurrentLevel('ROBOT INTEGRITY DEPLETED');
      return;
    }

    const cfg = this.levelConfig;
    if (!cfg) return;

    if (cfg.objectiveType === OBJECTIVE_TYPES.SURVIVAL) {
      if (this.run.timeRemaining <= 0) {
        this.completeCurrentLevel();
      }
      return;
    }

    if (this.run.timeRemaining <= 0) {
      this.failCurrentLevel('TIME EXPIRED');
      return;
    }

    if (cfg.objectiveType === OBJECTIVE_TYPES.QUOTA) {
      if (this.run.defeatedCount >= cfg.targetCount) {
        this.completeCurrentLevel();
      }
    } else if (cfg.objectiveType === OBJECTIVE_TYPES.WAVES) {
      const aliveCount = this.enemies.filter((e) => e.isAlive()).length;
      if (this.spawner?.isFinished() && aliveCount === 0) {
        this.completeCurrentLevel();
      }
    } else if (cfg.objectiveType === OBJECTIVE_TYPES.BOSS) {
      if (this.boss && !this.boss.isAlive()) {
        this.completeCurrentLevel();
      }
    }
  }

  update(rawDt) {
    const dt = Math.max(0, Math.min(MAX_DT, Number(rawDt) || 0));
    if (this.state === GAME_STATES.GAME_OVER && this.autoRestartTimer > 0) {
      this.autoRestartTimer = Math.max(0, this.autoRestartTimer - dt);
      if (this.autoRestartTimer === 0) {
        this.secondChanceUsed = false;
        this.startLevel(1);
      }
      return;
    }
    if (this.state !== GAME_STATES.PLAYING) {
      return;
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.ttl -= dt;
      ft.y -= 42 * dt;
      if (ft.ttl <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }

    this.vfx.update(dt);
    if (this.levelIntroTimer > 0) {
      this.levelIntroTimer = Math.max(0, this.levelIntroTimer - dt);
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    this.run.elapsedTime += dt;
    if (this.levelConfig) {
      this.run.timeRemaining = Math.max(0, this.run.timeRemaining - dt);
    }

    const playerStep = this.player.update(dt);
    if (playerStep.whiffed) {
      this.run.whiffs += 1;
      this.run.combo = 0;
      const dir = this.player.facing === LANES.LEFT ? -1 : 1;
      this.addFloatingText('WHIFF!', PLAYER_X + dir * 75, 310, PALETTE.MUTED);
      this.#emit('whiff', {});
    }

    if (this.spawner) {
      const spawnEvents = this.spawner.update(dt, this.enemies, (enemy) => {
        this.enemies.push(enemy);
      });
      this.run.waveIndex = Math.min(this.run.totalWaves, this.spawner.waveIndex + 1);
      for (const sev of spawnEvents) {
        if (sev.type === 'waveStart') {
          this.addFloatingText(sev.label, PLAYER_X, 160, PALETTE.CYAN);
          this.#emit('waveStart', sev);
        }
      }
    }

    if (this.boss) {
      const bossEvents = this.boss.update(dt, {
        onDeployDrone: (type, lane, speedMult) => {
          this.enemies.push(createEnemy(type, lane, speedMult));
        },
      });
      for (const bev of bossEvents) {
        this.#emit(bev.type, bev);
      }
    }

    for (const hazard of this.hazards) {
      hazard.update(dt);
    }

    for (const enemy of this.enemies) {
      enemy.update(dt);
    }

    const events = this.combatSystem.resolve({
      player: this.player,
      enemies: this.enemies,
      hazards: this.hazards,
      boss: this.boss,
      run: this.run,
    });

    for (const ev of events) {
      if (ev.type === 'defeat' || ev.type === 'hit' || ev.type === 'bossHit' || ev.type === 'bossDefeat') {
        const label =
          ev.type === 'bossDefeat'
            ? `OMEGA SHATTERED! +${ev.scoreGained}`
            : ev.judgement === 'PERFECT'
            ? `PERFECT! +${ev.scoreGained}`
            : `GOOD +${ev.scoreGained}`;
        const color = ev.judgement === 'PERFECT' ? PALETTE.AMBER : PALETTE.CYAN;
        this.addFloatingText(label, ev.x, ev.y, color);
        this.vfx.burst(ev.x, ev.y + 26, {
          color,
          count: ev.type === 'defeat' || ev.type === 'bossDefeat' ? 16 : 10,
          ring: ev.judgement === 'PERFECT' || ev.type === 'bossDefeat',
        });
        this.vfx.beat(ev.x, ev.y + 26, {
          color,
          strong: ev.type === 'defeat' || ev.type === 'bossDefeat',
        });
        this.vfx.addShake(ev.judgement === 'PERFECT' ? 7 : 4);
        if (ev.judgement === 'PERFECT' || ev.type === 'bossDefeat') {
          this.hitStopTimer = 0.036;
        }
        if (ev.phaseChanged && this.boss) {
          this.addFloatingText(`PHASE ${this.boss.phase}!`, PLAYER_X, 120, PALETTE.MAGENTA);
          this.vfx.addShake(11);
          if (this.boss.phase === 2 && this.hazards.length < 2) {
            this.hazards.push(...createHazards([{ type: 'arcGate', lane: LANES.LEFT, period: 3.4, activeDuration: 0.42, phaseOffset: 1.5 }]));
          } else if (this.boss.phase === 3 && this.hazards.length < 3) {
            this.hazards.push(...createHazards([{ type: 'laserSweeper', speed: 245, width: 24, startX: 140 }]));
          }
        }
        this.#emit(ev.type, ev);
      } else if (ev.type === 'blocked') {
        this.addFloatingText('GUARDED!', ev.x, ev.y, PALETTE.RED);
        this.vfx.burst(ev.x, ev.y + 26, { color: PALETTE.CYAN, count: 6 });
        this.#emit('blocked', ev);
      } else if (ev.type === 'playerHit') {
        this.addFloatingText('-1 HP', PLAYER_X, 290, PALETTE.RED);
        this.vfx.burst(PLAYER_X, 360, { color: PALETTE.RED, count: 14, ring: true });
        this.vfx.addShake(10);
        this.#emit('playerHit', ev);
      } else if (ev.type === 'hazardShock') {
        this.addFloatingText('SHOCKED!', PLAYER_X, 285, PALETTE.MAGENTA);
        this.vfx.burst(PLAYER_X, 355, { color: PALETTE.MAGENTA, count: 16, ring: true });
        this.vfx.addShake(11);
        this.#emit('hazardShock', ev);
      }
    }

    this.enemies = this.enemies.filter((e) => !e.shouldRemove());
    this.run.hp = this.player.hp;

    this.#checkLevelOutcome();
  }

  getSnapshot() {
    const progression = this.store.getSnapshot();
    return {
      state: this.state,
      currentLevelNumber: this.currentLevelNumber,
      levelTitle: this.levelConfig?.name ?? `Arena ${this.currentLevelNumber}`,
      levelConfig: this.levelConfig,
      run: { ...this.run },
      player: this.player,
      enemies: this.enemies,
      hazards: this.hazards,
      boss: this.boss,
      particles: this.vfx.particles,
      rings: this.vfx.rings,
      beats: this.vfx.beats,
      floatingTexts: this.floatingTexts,
      shakeOffset: this.vfx.shakeOffset,
      levelIntroTimer: this.levelIntroTimer,
      progression,
      preferences: {
        ...progression.settings,
        effectsEnabled: progression.audio.effectsEnabled,
      },
      secondChanceUsed: this.secondChanceUsed,
    };
  }
}
