import test from 'node:test';
import assert from 'node:assert/strict';

import { LANES, PLAYER_CONFIG } from '../src/core/constants.js';
import { PLAYER_ACTION, PlayerRobot } from '../src/entities/player.js';

test('PlayerRobot starts idle with full HP and transitions through punch states', () => {
  const player = new PlayerRobot(5);
  assert.equal(player.hp, 5);
  assert.equal(player.action, PLAYER_ACTION.IDLE);

  assert.equal(player.requestPunch(LANES.LEFT), true);
  assert.equal(player.facing, LANES.LEFT);
  assert.equal(player.action, PLAYER_ACTION.PUNCH_ACTIVE);
  assert.ok(player.getPunchExtension() >= 0);

  // Confirming a hit enters fast recovery without whiff penalty
  player.confirmHit();
  assert.equal(player.action, PLAYER_ACTION.PUNCH_RECOVERY);

  player.update(PLAYER_CONFIG.PUNCH_RECOVERY_SEC + 0.01);
  assert.equal(player.action, PLAYER_ACTION.IDLE);
});

test('PlayerRobot applies whiff recovery if active punch expires without hit', () => {
  const player = new PlayerRobot(5);
  player.requestPunch(LANES.RIGHT);

  const result = player.update(PLAYER_CONFIG.PUNCH_ACTIVE_SEC + 0.01);
  assert.equal(result.whiffed, true);
  assert.equal(player.action, PLAYER_ACTION.WHIFF_RECOVERY);

  player.update(PLAYER_CONFIG.WHIFF_RECOVERY_SEC + 0.01);
  assert.equal(player.action, PLAYER_ACTION.IDLE);
});

test('PlayerRobot buffers early punch input and executes on recovery end', () => {
  const player = new PlayerRobot(5);
  player.requestPunch(LANES.RIGHT);
  player.confirmHit();

  // Buffered slightly before recovery finishes
  player.update(PLAYER_CONFIG.PUNCH_RECOVERY_SEC - 0.03);
  assert.equal(player.requestPunch(LANES.LEFT), false);

  player.update(0.04);
  assert.equal(player.action, PLAYER_ACTION.PUNCH_ACTIVE);
  assert.equal(player.facing, LANES.LEFT);
});

test('PlayerRobot respects hit invulnerability frames and clamps HP at 0', () => {
  const player = new PlayerRobot(2);
  assert.equal(player.takeDamage(1), true);
  assert.equal(player.hp, 1);

  // Immediate follow-up hit blocked by invulnerability
  assert.equal(player.takeDamage(1), false);
  assert.equal(player.hp, 1);

  // Bypass invuln (e.g., hazard shock) still applies and clamps at 0
  assert.equal(player.takeDamage(5, true), true);
  assert.equal(player.hp, 0);
});
