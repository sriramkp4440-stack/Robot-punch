import test from 'node:test';
import assert from 'node:assert/strict';

import { GAME_STATES, TOTAL_LEVELS } from '../src/core/constants.js';
import { ProgressionStore, createMemoryStorage, sanitizeSaveData } from '../src/core/storage.js';
import { GameEngine } from '../src/core/gameEngine.js';

test('ProgressionStore initializes with only Level 1 unlocked', () => {
  const store = new ProgressionStore(createMemoryStorage());
  assert.equal(store.isLevelUnlocked(1), true);
  for (let i = 2; i <= TOTAL_LEVELS; i++) {
    assert.equal(store.isLevelUnlocked(i), false, `Level ${i} should start locked`);
  }
});

test('ProgressionStore unlocks levels sequentially and preserves best scores', () => {
  const store = new ProgressionStore(createMemoryStorage());

  // Attempting to win a locked level must be rejected
  assert.equal(store.recordLevelWin(2, 500), false);
  assert.equal(store.isLevelUnlocked(2), false);

  assert.equal(store.recordLevelWin(1, 1200), true);
  assert.equal(store.isLevelCompleted(1), true);
  assert.equal(store.isLevelUnlocked(2), true);
  assert.equal(store.isLevelUnlocked(3), false);
  assert.equal(store.getBestScore(1), 1200);

  // Lower replay score should not overwrite higher best score
  assert.equal(store.recordLevelWin(1, 800), true);
  assert.equal(store.getBestScore(1), 1200);
});

test('sanitizeSaveData prevents skipping levels via tampered storage', () => {
  const tampered = sanitizeSaveData({
    unlockedUpTo: 15,
    completedLevels: [1, 14], // skipped 2..13
    bestScores: { 1: 500, 14: 9999 },
  });
  assert.equal(tampered.unlockedUpTo, 2);
});

test('Game appearance and sound-effect preferences are validated and persisted', () => {
  const adapter = createMemoryStorage();
  const store = new ProgressionStore(adapter);
  store.setGameSettings({
    theme: 'ember',
    backgroundColor: '#123456',
    avatar: 'sentinel',
    robotName: 'MY ROBOT',
  });
  store.setAudioSettings({ effectsEnabled: false, sfxVolume: 0.3 });

  const restored = new ProgressionStore(adapter).getSnapshot();
  assert.deepEqual(restored.settings, {
    theme: 'ember',
    backgroundColor: '#123456',
    avatar: 'sentinel',
    robotName: 'MY ROBOT',
  });
  assert.equal(restored.audio.effectsEnabled, false);
  assert.equal(restored.audio.sfxVolume, 0.3);

  const sanitized = sanitizeSaveData({
    settings: { theme: 'invalid', backgroundColor: 'red', avatar: 'invalid' },
  });
  assert.equal(sanitized.settings.theme, 'cyber');
  assert.equal(sanitized.settings.backgroundColor, '#101a20');
  assert.equal(sanitized.settings.avatar, 'classic');
  assert.equal(sanitized.settings.robotName, 'VETTAIYAN');
});

test('GameEngine enforces locked-level restrictions and Victory on Level 15', () => {
  const store = new ProgressionStore(createMemoryStorage());
  const engine = new GameEngine({ store });

  assert.equal(engine.startLevel(2), false);
  assert.equal(engine.state, GAME_STATES.MENU);

  assert.equal(engine.startLevel(1), true);
  assert.equal(engine.state, GAME_STATES.PLAYING);

  // Restart must not wipe permanent progress
  for (let lvl = 1; lvl <= 14; lvl++) {
    assert.equal(engine.startLevel(lvl), true);
    assert.equal(engine.completeCurrentLevel(), true);
    assert.equal(engine.state, GAME_STATES.LEVEL_COMPLETE);
  }

  assert.equal(engine.startLevel(15), true);
  assert.equal(engine.restartLevel(), true);
  assert.equal(store.isLevelUnlocked(15), true);
  assert.equal(engine.completeCurrentLevel(), true);
  assert.equal(engine.state, GAME_STATES.VICTORY);
});
