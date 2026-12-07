import { LANES, STRIKE_ZONE } from '../core/constants.js';
import { TrainingEnemy } from '../systems/combatSystem.js';

export const ENEMY_TYPES = Object.freeze({
  STANDARD: 'standard',
  SPRINT: 'sprint',
  HOPPER: 'hopper',
  FEINT: 'feint',
  HEAVY: 'heavy',
  VISOR: 'visor',
  PHASE: 'phase',
});

/**
 * Standard training robot: steady approach speed.
 */
export class StandardBot extends TrainingEnemy {
  constructor(lane = LANES.RIGHT, speedMult = 1) {
    super({
      type: ENEMY_TYPES.STANDARD,
      lane,
      speed: 135 * speedMult,
      hp: 1,
      points: 100,
    });
  }
}

/**
 * Sprint training robot: high-velocity approach.
 */
export class SprintBot extends TrainingEnemy {
  constructor(lane = LANES.RIGHT, speedMult = 1) {
    super({
      type: ENEMY_TYPES.SPRINT,
      lane,
      speed: 225 * speedMult,
      hp: 1,
      points: 140,
    });
  }
}

/**
 * Hopper robot: alternates brief pause-telegraphs with rapid lunges.
 */
export class HopperBot extends TrainingEnemy {
  constructor(lane = LANES.RIGHT, speedMult = 1) {
    super({
      type: ENEMY_TYPES.HOPPER,
      lane,
      speed: 170 * speedMult,
      hp: 1,
      points: 160,
    });
    this.cycleTime = 0;
  }

  updateApproach(dt) {
    this.cycleTime = (this.cycleTime + dt) % 1.05;
    // Pause [0.42..0.68], then lunge [0.68..1.05]
    if (this.cycleTime >= 0.42 && this.cycleTime < 0.68) {
      return;
    }
    const mult = this.cycleTime >= 0.68 ? 1.55 : 0.95;
    this.x += this.dir * this.speed * mult * dt;
  }
}

/**
 * Feint-Step robot: briefly steps backward mid-approach to bait early punches.
 */
export class FeintBot extends TrainingEnemy {
  constructor(lane = LANES.RIGHT, speedMult = 1) {
    super({
      type: ENEMY_TYPES.FEINT,
      lane,
      speed: 165 * speedMult,
      hp: 1,
      points: 175,
    });
    this.hasFeinted = false;
    this.feintTimer = 0;
  }

  updateApproach(dt) {
    const dist = this.getDistanceToPlayer();
    if (!this.hasFeinted && dist <= STRIKE_ZONE.GOOD_MAX + 95 && dist > STRIKE_ZONE.GOOD_MAX + 15) {
      this.hasFeinted = true;
      this.feintTimer = 0.28;
    }

    if (this.feintTimer > 0) {
      this.feintTimer -= dt;
      this.x -= this.dir * (this.speed * 0.45) * dt;
      return;
    }

    const lungeBoost = this.hasFeinted ? 1.28 : 1.0;
    this.x += this.dir * this.speed * lungeBoost * dt;
  }
}

/**
 * Armored Heavy robot: requires 2 timed punches (first cracks armor & knocks back).
 */
export class HeavyBot extends TrainingEnemy {
  constructor(lane = LANES.RIGHT, speedMult = 1) {
    super({
      type: ENEMY_TYPES.HEAVY,
      lane,
      speed: 108 * speedMult,
      hp: 2,
      points: 230,
      radius: 28,
    });
  }
}

/**
 * Visor-Guard robot: toggles front shield; opens visor cleanly as it enters strike distance.
 */
export class VisorBot extends TrainingEnemy {
  constructor(lane = LANES.RIGHT, speedMult = 1) {
    super({
      type: ENEMY_TYPES.VISOR,
      lane,
      speed: 142 * speedMult,
      hp: 1,
      points: 195,
    });
    this.shieldClock = 0;
  }

  updateApproach(dt) {
    this.shieldClock += dt;
    const dist = this.getDistanceToPlayer();

    // Guarantees a fair open window inside strike zone while alternating earlier
    if (dist <= STRIKE_ZONE.GOOD_MAX + 18) {
      this.visorOpen = true;
    } else {
      this.visorOpen = Math.floor(this.shieldClock / 0.55) % 2 === 0;
    }

    this.x += this.dir * this.speed * dt;
  }
}

/**
 * Phase-Blink robot: performs a telegraphed micro-blink before entering the strike bracket.
 */
export class PhaseBot extends TrainingEnemy {
  constructor(lane = LANES.RIGHT, speedMult = 1) {
    super({
      type: ENEMY_TYPES.PHASE,
      lane,
      speed: 160 * speedMult,
      hp: 1,
      points: 240,
    });
    this.hasPhased = false;
    this.telegraphTimer = 0;
  }

  updateApproach(dt) {
    const dist = this.getDistanceToPlayer();
    if (!this.hasPhased && dist <= STRIKE_ZONE.GOOD_MAX + 115 && dist > STRIKE_ZONE.GOOD_MAX + 65) {
      if (this.telegraphTimer === 0) {
        this.telegraphTimer = 0.22;
      }
    }

    if (this.telegraphTimer > 0) {
      this.telegraphTimer -= dt;
      this.visible = Math.floor(this.telegraphTimer * 30) % 2 === 0;
      if (this.telegraphTimer <= 0) {
        this.telegraphTimer = -1;
        this.hasPhased = true;
        this.visible = true;
        this.x += this.dir * 52;
      }
      return;
    }

    this.visible = true;
    this.x += this.dir * this.speed * dt;
  }
}

/**
 * Factory creating the requested robot archetype.
 */
export function createEnemy(type = ENEMY_TYPES.STANDARD, lane = LANES.RIGHT, speedMult = 1) {
  switch (type) {
    case ENEMY_TYPES.SPRINT:
      return new SprintBot(lane, speedMult);
    case ENEMY_TYPES.HOPPER:
      return new HopperBot(lane, speedMult);
    case ENEMY_TYPES.FEINT:
      return new FeintBot(lane, speedMult);
    case ENEMY_TYPES.HEAVY:
      return new HeavyBot(lane, speedMult);
    case ENEMY_TYPES.VISOR:
      return new VisorBot(lane, speedMult);
    case ENEMY_TYPES.PHASE:
      return new PhaseBot(lane, speedMult);
    case ENEMY_TYPES.STANDARD:
    default:
      return new StandardBot(lane, speedMult);
  }
}
