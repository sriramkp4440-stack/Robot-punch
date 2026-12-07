import { LANES, PLAYER_CONFIG, PLAYER_X, ARENA_FLOOR_Y, STRIKE_ZONE } from '../core/constants.js';

export const PLAYER_ACTION = Object.freeze({
  IDLE: 'IDLE',
  PUNCH_ACTIVE: 'PUNCH_ACTIVE',
  PUNCH_RECOVERY: 'PUNCH_RECOVERY',
  WHIFF_RECOVERY: 'WHIFF_RECOVERY',
  HURT: 'HURT',
});

/**
 * Center-ring Player Robot entity.
 * Handles directional facing, punch active/recovery/whiff states,
 * input buffering, invulnerability windows, and animation state.
 */
export class PlayerRobot {
  constructor(maxHp = PLAYER_CONFIG.MAX_HP) {
    this.x = PLAYER_X;
    this.y = ARENA_FLOOR_Y;
    this.reset(maxHp);
  }

  reset(maxHp = PLAYER_CONFIG.MAX_HP) {
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.facing = LANES.RIGHT;
    this.action = PLAYER_ACTION.IDLE;
    this.actionTimer = 0;
    this.actionDuration = 0;
    this.activePunchConsumed = false;
    this.invulnTimer = 0;
    this.hitFlashTimer = 0;
    this.animTime = 0;
    this.bufferedPunch = null; // { lane, ttl }
  }

  isIdle() {
    return this.action === PLAYER_ACTION.IDLE;
  }

  isPunchActive() {
    return this.action === PLAYER_ACTION.PUNCH_ACTIVE;
  }

  /**
   * Queues or immediately executes a directional punch.
   * Returns true if punch started immediately.
   */
  requestPunch(lane) {
    const normalizedLane = lane === LANES.LEFT ? LANES.LEFT : LANES.RIGHT;
    if (this.isIdle()) {
      return this.#startPunch(normalizedLane);
    }
    this.bufferedPunch = {
      lane: normalizedLane,
      ttl: STRIKE_ZONE.INPUT_BUFFER_SEC,
    };
    return false;
  }

  #startPunch(lane) {
    this.facing = lane;
    this.action = PLAYER_ACTION.PUNCH_ACTIVE;
    this.actionDuration = PLAYER_CONFIG.PUNCH_ACTIVE_SEC;
    this.actionTimer = this.actionDuration;
    this.activePunchConsumed = false;
    this.bufferedPunch = null;
    return true;
  }

  /**
   * Called by CombatSystem when an active punch connects cleanly.
   * Transitions to fast hit-recovery (no whiff penalty).
   */
  confirmHit() {
    this.activePunchConsumed = true;
    this.action = PLAYER_ACTION.PUNCH_RECOVERY;
    this.actionDuration = PLAYER_CONFIG.PUNCH_RECOVERY_SEC;
    this.actionTimer = this.actionDuration;
  }

  /**
   * Called when punch hits a shock hazard instead of a clean enemy.
   */
  triggerHazardShock(damage = 1) {
    this.activePunchConsumed = true;
    this.bufferedPunch = null;
    this.takeDamage(damage, true);
  }

  takeDamage(amount = 1, bypassInvuln = false) {
    if (!bypassInvuln && this.invulnTimer > 0) {
      return false;
    }
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = PLAYER_CONFIG.HIT_INVULN_SEC;
    this.hitFlashTimer = 0.22;
    this.action = PLAYER_ACTION.HURT;
    this.actionDuration = 0.2;
    this.actionTimer = this.actionDuration;
    this.activePunchConsumed = true;
    return true;
  }

  update(dt) {
    this.animTime += dt;

    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    }
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }
    if (this.bufferedPunch) {
      this.bufferedPunch.ttl -= dt;
      if (this.bufferedPunch.ttl <= 0) {
        this.bufferedPunch = null;
      }
    }

    if (this.action !== PLAYER_ACTION.IDLE) {
      this.actionTimer -= dt;
      if (this.actionTimer <= 0) {
        if (this.action === PLAYER_ACTION.PUNCH_ACTIVE) {
          // Punch window closed without hitting anything => whiff recovery
          this.action = this.activePunchConsumed
            ? PLAYER_ACTION.PUNCH_RECOVERY
            : PLAYER_ACTION.WHIFF_RECOVERY;
          this.actionDuration = this.activePunchConsumed
            ? PLAYER_CONFIG.PUNCH_RECOVERY_SEC
            : PLAYER_CONFIG.WHIFF_RECOVERY_SEC;
          this.actionTimer = this.actionDuration;
          return { whiffed: !this.activePunchConsumed };
        }
        this.action = PLAYER_ACTION.IDLE;
        this.actionTimer = 0;
        this.actionDuration = 0;

        if (this.bufferedPunch) {
          const nextLane = this.bufferedPunch.lane;
          this.#startPunch(nextLane);
        }
      }
    }
    return { whiffed: false };
  }

  /**
   * Normalized arm extension [0..1] for rendering the piston punch.
   */
  getPunchExtension() {
    if (this.action === PLAYER_ACTION.PUNCH_ACTIVE && this.actionDuration > 0) {
      const progress = 1 - this.actionTimer / this.actionDuration;
      return Math.min(1, progress * 1.8);
    }
    if (
      (this.action === PLAYER_ACTION.PUNCH_RECOVERY ||
        this.action === PLAYER_ACTION.WHIFF_RECOVERY) &&
      this.actionDuration > 0
    ) {
      return Math.max(0, this.actionTimer / this.actionDuration);
    }
    return 0;
  }
}
