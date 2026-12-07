import test from 'node:test';
import assert from 'node:assert/strict';

import { LANES, PLAYER_X, STRIKE_ZONE } from '../src/core/constants.js';
import { ENEMY_TYPES, createEnemy } from '../src/entities/enemy.js';
import { BOSS_STATE, OmegaBoss } from '../src/entities/boss.js';
import { WaveSpawner } from '../src/systems/spawner.js';

test('Enemy factory constructs all 7 distinct enemy archetypes', () => {
  const types = Object.values(ENEMY_TYPES);
  assert.equal(types.length, 7);

  for (const type of types) {
    const bot = createEnemy(type, LANES.RIGHT, 1);
    assert.equal(bot.type, type);
    assert.equal(bot.lane, LANES.RIGHT);
    assert.ok(bot.speed > 0);
  }

  const heavy = createEnemy(ENEMY_TYPES.HEAVY, LANES.LEFT);
  assert.equal(heavy.hp, 2);
});

test('WaveSpawner progresses through multiple waves and enforces lane separation', () => {
  const spawner = new WaveSpawner({
    waves: [
      {
        label: 'Wave 1',
        entries: [
          { type: 'standard', lane: LANES.RIGHT, delay: 0.1 },
          { type: 'standard', lane: LANES.RIGHT, delay: 0.05 }, // blocked until separation met
        ],
      },
      {
        label: 'Wave 2',
        entries: [{ type: 'sprint', lane: LANES.LEFT, delay: 0.1 }],
      },
    ],
  });

  const enemies = [];
  const spawn = (e) => enemies.push(e);

  // Spawn first enemy
  spawner.update(0.6, enemies, spawn);
  assert.equal(enemies.length, 1);

  // Immediately try second enemy on same lane -> held back by anti-stacking
  spawner.update(0.1, enemies, spawn);
  assert.equal(enemies.length, 1);

  // Move first enemy away from edge, then second spawns cleanly
  enemies[0].x -= 140;
  spawner.update(0.2, enemies, spawn);
  assert.equal(enemies.length, 2);

  // Defeat wave 1 enemies to advance to wave 2
  enemies.forEach((e) => e.applyHit(1));
  enemies.forEach((e) => e.update(1.0));
  const activeOnly = enemies.filter((e) => !e.shouldRemove());

  spawner.update(0.1, activeOnly, spawn);
  assert.equal(spawner.waveIndex, 1);
});

test('OmegaBoss advances through 3 phases and transitions to DEFEATED at 0 HP', () => {
  const boss = new OmegaBoss(9);
  assert.equal(boss.phase, 1);

  // Drop to <= 66% (6/9) -> Phase 2
  for (let i = 0; i < 3; i++) boss.applyCounterHit(1);
  assert.equal(boss.phase, 2);

  // Drop to <= 33% (3/9) -> Phase 3
  for (let i = 0; i < 3; i++) boss.applyCounterHit(1);
  assert.equal(boss.phase, 3);

  // Defeat boss
  for (let i = 0; i < 3; i++) boss.applyCounterHit(1);
  assert.equal(boss.hp, 0);
  assert.equal(boss.state, BOSS_STATE.DEFEATED);
  assert.equal(boss.isAlive(), false);
  assert.ok(PLAYER_X > STRIKE_ZONE.PERFECT_CENTER);
});
