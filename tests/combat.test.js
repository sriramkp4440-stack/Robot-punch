import test from 'node:test';
import assert from 'node:assert/strict';

import { LANES, PLAYER_X, STRIKE_ZONE, TIMING_JUDGEMENT } from '../src/core/constants.js';
import { PlayerRobot } from '../src/entities/player.js';
import {
  CombatSystem,
  ENEMY_STATE,
  TrainingEnemy,
  calculatePunchScore,
  evaluateTimingWindow,
} from '../src/systems/combatSystem.js';

function makeRun() {
  return {
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfectHits: 0,
    goodHits: 0,
    whiffs: 0,
    defeatedCount: 0,
  };
}

test('evaluateTimingWindow classifies PERFECT, GOOD, and out-of-range', () => {
  assert.equal(evaluateTimingWindow(STRIKE_ZONE.PERFECT_CENTER), TIMING_JUDGEMENT.PERFECT);
  assert.equal(evaluateTimingWindow(STRIKE_ZONE.GOOD_MAX - 5), TIMING_JUDGEMENT.GOOD);
  assert.equal(evaluateTimingWindow(STRIKE_ZONE.GOOD_MIN + 4), TIMING_JUDGEMENT.GOOD);
  assert.equal(evaluateTimingWindow(STRIKE_ZONE.GOOD_MAX + 30), null);
  assert.equal(evaluateTimingWindow(STRIKE_ZONE.MIN_DIST - 5), null);
});

test('CombatSystem awards PERFECT score, combo, and defeats single-HP bot', () => {
  const player = new PlayerRobot(5);
  const combat = new CombatSystem();
  const run = makeRun();

  const enemy = new TrainingEnemy({
    lane: LANES.RIGHT,
    x: PLAYER_X + STRIKE_ZONE.PERFECT_CENTER,
    hp: 1,
    points: 100,
  });

  player.requestPunch(LANES.RIGHT);
  const events = combat.resolve({ player, enemies: [enemy], hazards: [], run });

  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'defeat');
  assert.equal(events[0].judgement, TIMING_JUDGEMENT.PERFECT);
  assert.equal(enemy.state, ENEMY_STATE.DEFEATED);
  assert.equal(run.defeatedCount, 1);
  assert.equal(run.perfectHits, 1);
  assert.equal(run.combo, 1);
  assert.equal(run.score, calculatePunchScore(100, TIMING_JUDGEMENT.PERFECT, 1));
});

test('CombatSystem staggers multi-HP armored bot on first punch and defeats on second', () => {
  const player = new PlayerRobot(5);
  const combat = new CombatSystem();
  const run = makeRun();

  const heavy = new TrainingEnemy({
    type: 'heavy',
    lane: LANES.LEFT,
    x: PLAYER_X - STRIKE_ZONE.PERFECT_CENTER,
    hp: 2,
    points: 200,
  });

  player.requestPunch(LANES.LEFT);
  const ev1 = combat.resolve({ player, enemies: [heavy], hazards: [], run });
  assert.equal(ev1[0].type, 'hit');
  assert.equal(heavy.hp, 1);
  assert.equal(heavy.state, ENEMY_STATE.STAGGERED);
  assert.equal(run.defeatedCount, 0);

  // Move heavy back into strike zone & reset player to idle for second punch
  player.update(0.4);
  heavy.state = ENEMY_STATE.APPROACHING;
  heavy.x = PLAYER_X - STRIKE_ZONE.PERFECT_CENTER;

  player.requestPunch(LANES.LEFT);
  const ev2 = combat.resolve({ player, enemies: [heavy], hazards: [], run });
  assert.equal(ev2[0].type, 'defeat');
  assert.equal(heavy.hp, 0);
  assert.equal(run.defeatedCount, 1);
  assert.equal(run.combo, 2);
});

test('CombatSystem damages player when unpunched bot breaches center zone', () => {
  const player = new PlayerRobot(5);
  const combat = new CombatSystem();
  const run = makeRun();
  run.combo = 4;

  const intruder = new TrainingEnemy({
    lane: LANES.RIGHT,
    x: PLAYER_X + STRIKE_ZONE.MIN_DIST - 2,
    damage: 1,
  });

  const events = combat.resolve({ player, enemies: [intruder], hazards: [], run });
  assert.equal(events[0].type, 'playerHit');
  assert.equal(player.hp, 4);
  assert.equal(run.combo, 0);
});
