import { CANVAS_WIDTH, LANES, PLAYER_X, STRIKE_ZONE } from '../core/constants.js';

export const HAZARD_PHASE = Object.freeze({
  IDLE: 'IDLE',
  WARNING: 'WARNING',
  ACTIVE: 'ACTIVE',
});

/**
 * Stationary pulsing Arc Gate positioned above a specific lane's Strike Bracket.
 * Punching into that lane while ACTIVE shocks the player robot.
 */
export class ArcGateHazard {
  constructor({
    lane = LANES.RIGHT,
    period = 3.4,
    activeDuration = 0.95,
    warningDuration = 0.65,
    phaseOffset = 0,
    damage = 1,
  } = {}) {
    this.type = 'arcGate';
    this.lane = lane;
    this.period = period;
    this.activeDuration = activeDuration;
    this.warningDuration = warningDuration;
    this.clock = phaseOffset % period;
    this.damage = damage;
    this.phase = HAZARD_PHASE.IDLE;
    this.#syncPhase();
  }

  #syncPhase() {
    const activeStart = this.period - this.activeDuration;
    const warningStart = Math.max(0, activeStart - this.warningDuration);
    if (this.clock >= activeStart) {
      this.phase = HAZARD_PHASE.ACTIVE;
    } else if (this.clock >= warningStart) {
      this.phase = HAZARD_PHASE.WARNING;
    } else {
      this.phase = HAZARD_PHASE.IDLE;
    }
  }

  update(dt) {
    this.clock = (this.clock + dt) % this.period;
    this.#syncPhase();
  }

  blocksPunch(lane) {
    return this.phase === HAZARD_PHASE.ACTIVE && this.lane === lane;
  }
}

/**
 * Moving Laser Sweeper that glides horizontally across the arena.
 * Blocks punches in a lane whenever the beam overlaps that lane's strike zone.
 */
export class LaserSweeperHazard {
  constructor({
    speed = 220,
    width = 34,
    startX = 140,
    minX = 72,
    maxX = CANVAS_WIDTH - 72,
    damage = 1,
  } = {}) {
    this.type = 'laserSweeper';
    this.speed = Math.abs(speed);
    this.dir = speed >= 0 ? 1 : -1;
    this.width = width;
    this.x = startX;
    this.minX = minX;
    this.maxX = maxX;
    this.damage = damage;
    this.phase = HAZARD_PHASE.ACTIVE;
  }

  update(dt) {
    this.x += this.dir * this.speed * dt;
    if (this.x >= this.maxX) {
      this.x = this.maxX;
      this.dir = -1;
    } else if (this.x <= this.minX) {
      this.x = this.minX;
      this.dir = 1;
    }
  }

  blocksPunch(lane) {
    const dir = lane === LANES.LEFT ? -1 : 1;
    const zoneA = PLAYER_X + dir * STRIKE_ZONE.GOOD_MIN;
    const zoneB = PLAYER_X + dir * STRIKE_ZONE.GOOD_MAX;
    const zoneMin = Math.min(zoneA, zoneB);
    const zoneMax = Math.max(zoneA, zoneB);

    const beamMin = this.x - this.width / 2;
    const beamMax = this.x + this.width / 2;
    return beamMax >= zoneMin && beamMin <= zoneMax;
  }
}

/**
 * Rhythmic Floor Coil surging across both strike brackets simultaneously.
 */
export class FloorCoilHazard {
  constructor({
    period = 3.4,
    activeDuration = 0.9,
    warningDuration = 0.65,
    phaseOffset = 0,
    damage = 1,
  } = {}) {
    this.type = 'floorCoil';
    this.period = period;
    this.activeDuration = activeDuration;
    this.warningDuration = warningDuration;
    this.clock = phaseOffset % period;
    this.damage = damage;
    this.phase = HAZARD_PHASE.IDLE;
    this.#syncPhase();
  }

  #syncPhase() {
    const activeStart = this.period - this.activeDuration;
    const warningStart = Math.max(0, activeStart - this.warningDuration);
    if (this.clock >= activeStart) {
      this.phase = HAZARD_PHASE.ACTIVE;
    } else if (this.clock >= warningStart) {
      this.phase = HAZARD_PHASE.WARNING;
    } else {
      this.phase = HAZARD_PHASE.IDLE;
    }
  }

  update(dt) {
    this.clock = (this.clock + dt) % this.period;
    this.#syncPhase();
  }

  blocksPunch() {
    return this.phase === HAZARD_PHASE.ACTIVE;
  }
}

export function createHazards(specs = []) {
  return specs.map((spec) => {
    switch (spec.type) {
      case 'laserSweeper':
        return new LaserSweeperHazard(spec);
      case 'floorCoil':
        return new FloorCoilHazard(spec);
      case 'arcGate':
      default:
        return new ArcGateHazard(spec);
    }
  });
}
