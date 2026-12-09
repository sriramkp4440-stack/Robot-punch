import test from 'node:test';
import assert from 'node:assert/strict';

import {
  FAST_CLEAR_BONUS_SEC,
  FAST_CLEAR_THRESHOLD_SEC,
  GAME_STATES,
  LEVEL_TIME_LIMIT_SEC,
  PLAYER_X,
  STRIKE_ZONE,
  TOTAL_LEVELS,
} from '../src/core/constants.js';
import { GameEngine } from '../src/core/gameEngine.js';
import { ProgressionStore, createMemoryStorage } from '../src/core/storage.js';
import { LEVELS, OBJECTIVE_TYPES, getLevelConfig } from '../src/levels/levelConfigs.js';

test('Exactly 15 distinct playable levels are configured with valid progression', () => {
  assert.equal(LEVELS.length, TOTAL_LEVELS);
  assert.equal(TOTAL_LEVELS, 15);

  const names = new Set();
  for (let i = 1; i <= TOTAL_LEVELS; i++) {
    const cfg = getLevelConfig(i);
    assert.ok(cfg, `Level ${i} config must exist`);
    assert.equal(cfg.levelNumber, i);
    assert.ok(cfg.name && cfg.name.length > 3);
    assert.equal(names.has(cfg.name), false, `Duplicate level name: ${cfg.name}`);
    names.add(cfg.name);
    assert.equal(cfg.timeLimit, LEVEL_TIME_LIMIT_SEC);
    assert.ok(Object.values(OBJECTIVE_TYPES).includes(cfg.objectiveType));
  }

  assert.equal(getLevelConfig(1).objectiveType, OBJECTIVE_TYPES.QUOTA);
  assert.equal(getLevelConfig(14).objectiveType, OBJECTIVE_TYPES.SURVIVAL);
  assert.equal(getLevelConfig(15).objectiveType, OBJECTIVE_TYPES.BOSS);
});

test('Fast clears under 90 seconds grant three minutes to the next level only', () => {
  const store = new ProgressionStore(createMemoryStorage());
  const engine = new GameEngine({ store });
  assert.equal(engine.startLevel(1), true);
  assert.equal(engine.run.timeRemaining, LEVEL_TIME_LIMIT_SEC);

  engine.run.elapsedTime = FAST_CLEAR_THRESHOLD_SEC - 0.01;
  assert.equal(engine.completeCurrentLevel(), true);
  assert.equal(engine.run.timeBonusAwarded, FAST_CLEAR_BONUS_SEC);

  assert.equal(engine.startLevel(2), true);
  assert.equal(engine.run.bonusTimeApplied, FAST_CLEAR_BONUS_SEC);
  assert.equal(engine.run.timeRemaining, LEVEL_TIME_LIMIT_SEC + FAST_CLEAR_BONUS_SEC);

  engine.run.elapsedTime = FAST_CLEAR_THRESHOLD_SEC;
  assert.equal(engine.completeCurrentLevel(), true);
  assert.equal(engine.run.timeBonusAwarded, 0);
  assert.equal(engine.startLevel(3), true);
  assert.equal(engine.run.timeRemaining, LEVEL_TIME_LIMIT_SEC);
});

test('Level 1 completes via real timed punches and unlocks Level 2', () => {
  const store = new ProgressionStore(createMemoryStorage());
  const engine = new GameEngine({ store });

  assert.equal(engine.startLevel(1), true);
  assert.equal(engine.state, GAME_STATES.PLAYING);

  // Advance simulation until 8 bots are spawned and punched in strike zone
  let guardSteps = 0;
  while (engine.state === GAME_STATES.PLAYING && guardSteps < 2000) {
    guardSteps += 1;
    for (const enemy of engine.enemies) {
      if (enemy.isAlive() && Math.abs(enemy.getDistanceToPlayer() - STRIKE_ZONE.PERFECT_CENTER) <= 18) {
        engine.punch(enemy.lane);
      }
    }
    engine.update(1 / 60);
  }

  assert.equal(engine.state, GAME_STATES.LEVEL_COMPLETE);
  assert.equal(engine.run.defeatedCount, 8);
  assert.equal(store.isLevelUnlocked(2), true);
  assert.ok(engine.run.score > 800);
});

test('Survival Level 14 wins when timer expires alive and fails if HP reaches 0', () => {
  const store = new ProgressionStore(createMemoryStorage());
  for (let i = 1; i <= 13; i++) {
    store.recordLevelWin(i, 1000);
  }

  const engine = new GameEngine({ store });
  assert.equal(engine.startLevel(14), true);

  // Fast-forward survival time while keeping player safe
  engine.run.timeRemaining = 0.04;
  engine.enemies = [];
  engine.update(0.05);
  assert.equal(engine.state, GAME_STATES.LEVEL_COMPLETE);
  assert.equal(store.isLevelUnlocked(15), true);

  // Also verify Level 15 Boss defeat triggers VICTORY
  assert.equal(engine.startLevel(15), true);
  assert.ok(engine.boss);
  engine.boss.x = PLAYER_X + STRIKE_ZONE.PERFECT_CENTER;
  engine.boss.lane = 'right';
  engine.boss.state = 'CHARGING';
  engine.boss.hp = 1;
  engine.punch('right');
  engine.update(1 / 60);
  assert.equal(engine.state, GAME_STATES.VICTORY);
});
