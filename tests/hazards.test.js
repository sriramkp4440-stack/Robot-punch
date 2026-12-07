import test from 'node:test';
import assert from 'node:assert/strict';

import { LANES, PLAYER_X, STRIKE_ZONE } from '../src/core/constants.js';
import { PlayerRobot } from '../src/entities/player.js';
import { CombatSystem } from '../src/systems/combatSystem.js';
import {
  ArcGateHazard,
  FloorCoilHazard,
  HAZARD_PHASE,
  LaserSweeperHazard,
  createHazards,
} from '../src/entities/hazard.js';

test('ArcGateHazard transitions IDLE -> WARNING -> ACTIVE and blocks matching lane only', () => {
  const gate = new ArcGateHazard({
    lane: LANES.RIGHT,
    period: 3.0,
    warningDuration: 0.5,
    activeDuration: 1.0,
    phaseOffset: 0,
  });

  assert.equal(gate.phase, HAZARD_PHASE.IDLE);
  assert.equal(gate.blocksPunch(LANES.RIGHT), false);

  // Advance into WARNING [1.5..2.0)
  gate.update(1.6);
  assert.equal(gate.phase, HAZARD_PHASE.WARNING);
  assert.equal(gate.blocksPunch(LANES.RIGHT), false);

  // Advance into ACTIVE [2.0..3.0)
  gate.update(0.55);
  assert.equal(gate.phase, HAZARD_PHASE.ACTIVE);
  assert.equal(gate.blocksPunch(LANES.RIGHT), true);
  assert.equal(gate.blocksPunch(LANES.LEFT), false);
});

test('LaserSweeperHazard sweeps back and forth and blocks strike zone on overlap', () => {
  const sweeper = new LaserSweeperHazard({
    speed: 200,
    width: 30,
    startX: PLAYER_X + STRIKE_ZONE.PERFECT_CENTER,
  });

  assert.equal(sweeper.blocksPunch(LANES.RIGHT), true);
  assert.equal(sweeper.blocksPunch(LANES.LEFT), false);

  // Move out past maxX to verify bounce reversal
  sweeper.update(3.0);
  assert.equal(sweeper.dir, -1);
});

test('FloorCoilHazard blocks both lanes when ACTIVE and shocks player via CombatSystem', () => {
  const [coil] = createHazards([
    { type: 'floorCoil', period: 2.0, warningDuration: 0.4, activeDuration: 0.8, phaseOffset: 1.4 },
  ]);
  assert.ok(coil instanceof FloorCoilHazard);
  assert.equal(coil.blocksPunch(LANES.LEFT), true);
  assert.equal(coil.blocksPunch(LANES.RIGHT), true);

  const player = new PlayerRobot(5);
  const combat = new CombatSystem();
  const run = { score: 0, combo: 3, maxCombo: 3, perfectHits: 0, goodHits: 0, whiffs: 0, defeatedCount: 0 };

  player.requestPunch(LANES.LEFT);
  const events = combat.resolve({ player, enemies: [], hazards: [coil], boss: null, run });
  assert.equal(events[0].type, 'hazardShock');
  assert.equal(player.hp, 4);
  assert.equal(run.combo, 0);
});
