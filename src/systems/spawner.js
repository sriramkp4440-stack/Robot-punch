import { CANVAS_WIDTH, LANES } from '../core/constants.js';
import { createEnemy } from '../entities/enemy.js';

const MIN_LANE_SEPARATION = 96;

/**
 * Schedules structured wave spawns and continuous survival/boss drone spawns
 * with anti-stacking lane separation.
 */
export class WaveSpawner {
  constructor(levelConfig) {
    this.config = levelConfig || {};
    this.waves = Array.isArray(this.config.waves) ? this.config.waves : [];
    this.continuous = Boolean(this.config.continuous);

    this.waveIndex = 0;
    this.entryIndex = 0;
    this.spawnTimer = 0.5;
    this.continuousTimer = 0.4;
    this.totalSpawned = 0;
    this.wavePauseTimer = 0;
    this.pendingWaveEvent = false;
  }

  isFinished() {
    if (this.continuous) return false;
    if (this.waves.length === 0) return true;
    return this.waveIndex >= this.waves.length;
  }

  #canSpawnOnLane(lane, activeEnemies) {
    const spawnX = lane === LANES.LEFT ? -36 : CANVAS_WIDTH + 36;
    for (const enemy of activeEnemies) {
      if (!enemy.isAlive() || enemy.lane !== lane) continue;
      if (Math.abs(enemy.x - spawnX) < MIN_LANE_SEPARATION) {
        return false;
      }
    }
    return true;
  }

  #resolveLane(laneSpec) {
    if (laneSpec === LANES.LEFT || laneSpec === LANES.RIGHT) {
      return laneSpec;
    }
    return this.totalSpawned % 2 === 0 ? LANES.RIGHT : LANES.LEFT;
  }

  update(dt, activeEnemies, onSpawn) {
    const events = [];

    if (this.continuous) {
      this.continuousTimer -= dt;
      if (this.continuousTimer <= 0) {
        const pool = this.config.enemyPool || ['standard'];
        const type = pool[this.totalSpawned % pool.length];
        const lane = this.#resolveLane(this.config.laneMode || 'alternate');
        if (this.#canSpawnOnLane(lane, activeEnemies)) {
          const speedMult = this.config.speedMult ?? 1;
          const enemy = createEnemy(type, lane, speedMult);
          onSpawn(enemy);
          this.totalSpawned += 1;
          const baseInt = this.config.spawnInterval ?? 1.15;
          const minInt = this.config.minSpawnInterval ?? 0.65;
          const ramp = Math.max(minInt, baseInt - this.totalSpawned * 0.015);
          this.continuousTimer = ramp;
        } else {
          this.continuousTimer = 0.14;
        }
      }
      return events;
    }

    if (this.isFinished()) {
      return events;
    }

    if (this.wavePauseTimer > 0) {
      this.wavePauseTimer -= dt;
      return events;
    }

    const currentWave = this.waves[this.waveIndex];
    if (!currentWave) return events;

    if (this.entryIndex === 0 && !this.pendingWaveEvent) {
      this.pendingWaveEvent = true;
      events.push({
        type: 'waveStart',
        waveNumber: this.waveIndex + 1,
        totalWaves: this.waves.length,
        label: currentWave.label || `WAVE ${this.waveIndex + 1}`,
      });
    }

    if (this.entryIndex < currentWave.entries.length) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const entry = currentWave.entries[this.entryIndex];
        const lane = this.#resolveLane(entry.lane);
        if (this.#canSpawnOnLane(lane, activeEnemies)) {
          const enemy = createEnemy(entry.type, lane, entry.speedMult ?? 1);
          onSpawn(enemy);
          this.totalSpawned += 1;
          this.entryIndex += 1;
          const nextEntry = currentWave.entries[this.entryIndex];
          this.spawnTimer = nextEntry ? nextEntry.delay ?? 0.9 : 0;
        } else {
          this.spawnTimer = 0.12;
        }
      }
    } else {
      // Wait for current wave enemies to clear before advancing wave
      const aliveCount = activeEnemies.filter((e) => e.isAlive()).length;
      if (aliveCount === 0) {
        this.waveIndex += 1;
        this.entryIndex = 0;
        this.pendingWaveEvent = false;
        if (this.waveIndex < this.waves.length) {
          this.wavePauseTimer = currentWave.nextWaveDelay ?? 0.9;
          this.spawnTimer = 0.25;
        }
      }
    }

    return events;
  }
}
