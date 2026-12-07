import { ARENA_FLOOR_Y, CANVAS_WIDTH, LANES, PLAYER_X, STRIKE_ZONE } from '../core/constants.js';
import { ENEMY_TYPES } from './enemy.js';

export const BOSS_STATE = Object.freeze({
  HOVER: 'HOVER',
  TELEGRAPH_CHARGE: 'TELEGRAPH_CHARGE',
  CHARGING: 'CHARGING',
  STAGGERED: 'STAGGERED',
  DEFEATED: 'DEFEATED',
});

/**
 * Level 15 Final Boss: G0110-OMEGA.
 * Features 3 escalating combat phases, drone deployment, and rail counter-charges
 * that integrate cleanly with the core timed-punch mechanic.
 */
export class OmegaBoss {
  constructor(maxHp = 15) {
    this.name = 'G0110-OMEGA';
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.phase = 1;

    this.x = PLAYER_X;
    this.y = 148;
    this.lane = LANES.RIGHT;
    this.dir = -1;
    this.state = BOSS_STATE.HOVER;
    this.stateTimer = 2.0;
    this.droneTimer = 1.6;
    this.chargeCount = 0;
    this.hitFlashTimer = 0;
    this.feintDone = false;
    this.hoverClock = 0;
    this.hasDamagedPlayer = false;
  }

  isAlive() {
    return this.state !== BOSS_STATE.DEFEATED;
  }

  isChargingInLane() {
    return this.state === BOSS_STATE.CHARGING;
  }

  getDistanceToPlayer() {
    return Math.abs(this.x - PLAYER_X);
  }

  getChargeSpeed() {
    if (this.phase === 1) return 245;
    if (this.phase === 2) return 285;
    return 330;
  }

  #recomputePhase() {
    const ratio = this.hp / this.maxHp;
    const nextPhase = ratio > 2 / 3 ? 1 : ratio > 1 / 3 ? 2 : 3;
    const changed = nextPhase !== this.phase;
    this.phase = nextPhase;
    return changed;
  }

  applyCounterHit(damage = 1) {
    if (!this.isAlive()) return { defeated: false, phaseChanged: false };
    this.hp = Math.max(0, this.hp - damage);
    this.hitFlashTimer = 0.22;

    if (this.hp <= 0) {
      this.state = BOSS_STATE.DEFEATED;
      this.stateTimer = 1.2;
      return { defeated: true, phaseChanged: false };
    }

    const phaseChanged = this.#recomputePhase();
    this.state = BOSS_STATE.STAGGERED;
    this.stateTimer = 0.55;
    return { defeated: false, phaseChanged };
  }

  update(dt, { onDeployDrone = null } = {}) {
    const events = [];
    this.hoverClock += dt;
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }

    if (this.state === BOSS_STATE.DEFEATED) {
      this.y += 45 * dt;
      return events;
    }

    // Deploy flanking training drones while hovering
    if (this.state === BOSS_STATE.HOVER) {
      this.x = PLAYER_X + Math.sin(this.hoverClock * (1.8 + this.phase * 0.5)) * 130;
      this.y = 142 + Math.cos(this.hoverClock * 3) * 10;

      this.droneTimer -= dt;
      if (this.droneTimer <= 0 && typeof onDeployDrone === 'function') {
        const lane = this.chargeCount % 2 === 0 ? LANES.LEFT : LANES.RIGHT;
        const poolByPhase = {
          1: [ENEMY_TYPES.STANDARD, ENEMY_TYPES.SPRINT],
          2: [ENEMY_TYPES.SPRINT, ENEMY_TYPES.HOPPER, ENEMY_TYPES.VISOR],
          3: [ENEMY_TYPES.PHASE, ENEMY_TYPES.SPRINT, ENEMY_TYPES.FEINT],
        };
        const pool = poolByPhase[this.phase];
        const type = pool[Math.floor(this.hoverClock * 10) % pool.length];
        onDeployDrone(type, lane, 1 + (this.phase - 1) * 0.08);
        this.droneTimer = this.phase === 1 ? 2.4 : this.phase === 2 ? 1.9 : 1.5;
      }

      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.chargeCount += 1;
        this.lane = this.chargeCount % 2 === 1 ? LANES.RIGHT : LANES.LEFT;
        this.dir = this.lane === LANES.LEFT ? 1 : -1;
        this.x = this.lane === LANES.LEFT ? 54 : CANVAS_WIDTH - 54;
        this.y = ARENA_FLOOR_Y;
        this.state = BOSS_STATE.TELEGRAPH_CHARGE;
        this.stateTimer = this.phase === 3 ? 0.58 : 0.78;
        this.feintDone = false;
        this.hasDamagedPlayer = false;
        events.push({ type: 'bossTelegraph', lane: this.lane, phase: this.phase });
      }
    } else if (this.state === BOSS_STATE.TELEGRAPH_CHARGE) {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.state = BOSS_STATE.CHARGING;
      }
    } else if (this.state === BOSS_STATE.CHARGING) {
      // Phase 2 & 3 include a mid-charge stutter-feint
      const dist = this.getDistanceToPlayer();
      if (this.phase >= 2 && !this.feintDone && dist <= STRIKE_ZONE.GOOD_MAX + 90) {
        this.feintDone = true;
        this.x -= this.dir * 24;
      }
      this.x += this.dir * this.getChargeSpeed() * dt;
    } else if (this.state === BOSS_STATE.STAGGERED) {
      this.x -= this.dir * 180 * dt;
      this.y = Math.max(148, this.y - 260 * dt);
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.state = BOSS_STATE.HOVER;
        this.stateTimer = this.phase === 1 ? 2.3 : this.phase === 2 ? 1.85 : 1.35;
      }
    }

    return events;
  }
}
