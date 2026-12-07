import {
  ARENA_FLOOR_Y,
  CANVAS_WIDTH,
  LANES,
  PLAYER_X,
  SCORE_CONFIG,
  STRIKE_ZONE,
  TIMING_JUDGEMENT,
} from '../core/constants.js';

export const ENEMY_STATE = Object.freeze({
  APPROACHING: 'APPROACHING',
  STAGGERED: 'STAGGERED',
  DEFEATED: 'DEFEATED',
});

let nextEnemyId = 1;

/**
 * Training robot entity base & behavior controller.
 * Extended across enemy archetypes in Phase 4.
 */
export class TrainingEnemy {
  constructor({
    type = 'standard',
    lane = LANES.RIGHT,
    speed = 135,
    hp = 1,
    points = 100,
    damage = 1,
    radius = 24,
    x = null,
    pattern = {},
  } = {}) {
    this.id = nextEnemyId++;
    this.type = type;
    this.lane = lane;
    this.dir = lane === LANES.LEFT ? 1 : -1; // Moves toward center PLAYER_X
    this.x = x !== null ? x : lane === LANES.LEFT ? -36 : CANVAS_WIDTH + 36;
    this.y = ARENA_FLOOR_Y;
    this.baseSpeed = speed;
    this.speed = speed;
    this.maxHp = hp;
    this.hp = hp;
    this.points = points;
    this.damage = damage;
    this.radius = radius;
    this.pattern = pattern;

    this.state = ENEMY_STATE.APPROACHING;
    this.stateTimer = 0;
    this.elapsed = 0;
    this.hitFlashTimer = 0;
    this.knockbackVel = 0;
    this.defeatVelX = 0;
    this.defeatVelY = 0;
    this.rotation = 0;
    this.visorOpen = true;
    this.visible = true;
    this.hasDamagedPlayer = false;
  }

  getDistanceToPlayer() {
    return Math.abs(this.x - PLAYER_X);
  }

  isAlive() {
    return this.state !== ENEMY_STATE.DEFEATED;
  }

  canBePunchedCleanly() {
    return this.isAlive() && this.visorOpen;
  }

  applyHit(damage = 1, knockbackSpeed = 240) {
    if (!this.isAlive()) return { defeated: false };

    this.hp = Math.max(0, this.hp - damage);
    this.hitFlashTimer = 0.16;

    if (this.hp <= 0) {
      this.state = ENEMY_STATE.DEFEATED;
      this.stateTimer = 0.45;
      // Launch away from center
      this.defeatVelX = -this.dir * (knockbackSpeed * 1.35);
      this.defeatVelY = -260;
      return { defeated: true };
    }

    this.state = ENEMY_STATE.STAGGERED;
    this.stateTimer = 0.28;
    this.knockbackVel = -this.dir * knockbackSpeed;
    return { defeated: false };
  }

  update(dt) {
    this.elapsed += dt;
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }

    if (this.state === ENEMY_STATE.DEFEATED) {
      this.stateTimer -= dt;
      this.x += this.defeatVelX * dt;
      this.y += this.defeatVelY * dt;
      this.defeatVelY += 860 * dt;
      this.rotation += -this.dir * 8 * dt;
      return;
    }

    if (this.state === ENEMY_STATE.STAGGERED) {
      this.stateTimer -= dt;
      this.x += this.knockbackVel * dt;
      this.knockbackVel *= Math.pow(0.05, dt);
      if (this.stateTimer <= 0) {
        this.state = ENEMY_STATE.APPROACHING;
      }
      return;
    }

    this.updateApproach(dt);
  }

  updateApproach(dt) {
    this.x += this.dir * this.speed * dt;
  }

  shouldRemove() {
    return this.state === ENEMY_STATE.DEFEATED && this.stateTimer <= 0;
  }
}

/**
 * Evaluates a target's distance against the calibrated Strike Zone.
 */
export function evaluateTimingWindow(distance) {
  const perfDiff = Math.abs(distance - STRIKE_ZONE.PERFECT_CENTER);
  if (perfDiff <= STRIKE_ZONE.PERFECT_HALF) {
    return TIMING_JUDGEMENT.PERFECT;
  }
  if (distance >= STRIKE_ZONE.GOOD_MIN && distance <= STRIKE_ZONE.GOOD_MAX) {
    return TIMING_JUDGEMENT.GOOD;
  }
  return null;
}

export function calculatePunchScore(basePoints, judgement, comboAfterHit) {
  const mult =
    judgement === TIMING_JUDGEMENT.PERFECT
      ? SCORE_CONFIG.PERFECT_MULTIPLIER
      : SCORE_CONFIG.GOOD_MULTIPLIER;
  const comboBonus = Math.min(
    SCORE_CONFIG.MAX_COMBO_BONUS,
    Math.max(0, comboAfterHit - 1) * SCORE_CONFIG.COMBO_STEP_BONUS
  );
  return Math.round(basePoints * mult) + comboBonus;
}

/**
 * Handles active punch collision against approaching bots, hazard interference,
 * and enemy breach impact against the player robot.
 */
export class CombatSystem {
  resolve({ player, enemies, hazards = [], boss = null, run }) {
    const events = [];

    // 1. Resolve active player punch (single hit per active punch window)
    if (player.isPunchActive() && !player.activePunchConsumed) {
      // Check if an active shock hazard covers the punched strike zone
      const blockingHazard = hazards.find(
        (h) => typeof h.blocksPunch === 'function' && h.blocksPunch(player.facing)
      );

      if (blockingHazard) {
        player.triggerHazardShock(blockingHazard.damage ?? 1);
        run.combo = 0;
        events.push({
          type: 'hazardShock',
          lane: player.facing,
          hazard: blockingHazard,
          damage: blockingHazard.damage ?? 1,
        });
      } else {
        const hitResult = this.#resolvePunchAgainstTargets(player, enemies, boss, run);
        if (hitResult) {
          events.push(hitResult);
        }
      }
    }

    // 2. Resolve enemy breach contact against center player
    for (const enemy of enemies) {
      if (!enemy.isAlive() || enemy.hasDamagedPlayer) continue;
      if (enemy.getDistanceToPlayer() <= STRIKE_ZONE.MIN_DIST) {
        enemy.hasDamagedPlayer = true;
        const dealt = player.takeDamage(enemy.damage);
        enemy.applyHit(enemy.hp, 260);
        if (dealt) {
          run.combo = 0;
          events.push({
            type: 'playerHit',
            lane: enemy.lane,
            enemy,
            damage: enemy.damage,
          });
        }
      }
    }

    // 3. Resolve boss charge breach contact
    if (boss && boss.isAlive() && boss.isChargingInLane() && !boss.hasDamagedPlayer) {
      if (boss.getDistanceToPlayer() <= STRIKE_ZONE.MIN_DIST + 8) {
        boss.hasDamagedPlayer = true;
        const dealt = player.takeDamage(1);
        boss.applyCounterHit(0); // Push boss back into stagger/hover after slam
        if (dealt) {
          run.combo = 0;
          events.push({
            type: 'playerHit',
            lane: boss.lane,
            boss,
            damage: 1,
          });
        }
      }
    }

    return events;
  }

  #resolvePunchAgainstTargets(player, enemies, boss, run) {
    // Check charging boss first if it's in the punched lane's strike bracket
    if (boss && boss.isAlive() && boss.isChargingInLane() && boss.lane === player.facing) {
      const bossDist = boss.getDistanceToPlayer();
      const judgement = evaluateTimingWindow(bossDist);
      if (judgement) {
        player.confirmHit();
        const dmg = judgement === TIMING_JUDGEMENT.PERFECT ? 2 : 1;
        const { defeated, phaseChanged } = boss.applyCounterHit(dmg);
        run.combo += 1;
        run.maxCombo = Math.max(run.maxCombo, run.combo);
        if (judgement === TIMING_JUDGEMENT.PERFECT) run.perfectHits += 1;
        else run.goodHits += 1;

        const earned = calculatePunchScore(defeated ? 1000 : 250, judgement, run.combo);
        run.score += earned;
        return {
          type: defeated ? 'bossDefeat' : 'bossHit',
          judgement,
          phaseChanged,
          lane: player.facing,
          scoreGained: earned,
          x: boss.x,
          y: boss.y - 95,
        };
      }
    }

    return this.#resolvePunchAgainstEnemies(player, enemies, run);
  }

  #resolvePunchAgainstEnemies(player, enemies, run) {
    const candidates = enemies
      .filter((e) => e.isAlive() && e.lane === player.facing)
      .map((enemy) => {
        const dist = enemy.getDistanceToPlayer();
        const judgement = evaluateTimingWindow(dist);
        return { enemy, dist, judgement };
      })
      .filter((item) => item.judgement !== null)
      .sort((a, b) => a.dist - b.dist);

    if (candidates.length === 0) {
      return null;
    }

    const { enemy, judgement } = candidates[0];

    // Check visor/guard state (used by Visor-Guard enemy type)
    if (!enemy.canBePunchedCleanly()) {
      player.confirmHit();
      enemy.state = ENEMY_STATE.STAGGERED;
      enemy.stateTimer = 0.16;
      enemy.knockbackVel = -enemy.dir * 95;
      run.combo = 0;
      return {
        type: 'blocked',
        lane: player.facing,
        enemy,
        x: enemy.x,
        y: enemy.y - 68,
      };
    }

    player.confirmHit();
    const { defeated } = enemy.applyHit(1, judgement === TIMING_JUDGEMENT.PERFECT ? 290 : 210);

    run.combo += 1;
    run.maxCombo = Math.max(run.maxCombo, run.combo);
    if (judgement === TIMING_JUDGEMENT.PERFECT) {
      run.perfectHits += 1;
    } else {
      run.goodHits += 1;
    }

    const earned = calculatePunchScore(
      defeated ? enemy.points : Math.round(enemy.points * 0.4),
      judgement,
      run.combo
    );
    run.score += earned;

    if (defeated) {
      run.defeatedCount += 1;
    }

    return {
      type: defeated ? 'defeat' : 'hit',
      judgement,
      lane: player.facing,
      enemy,
      scoreGained: earned,
      x: enemy.x,
      y: enemy.y - 68,
    };
  }
}
