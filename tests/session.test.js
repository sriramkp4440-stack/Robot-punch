import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { GAME_STATES, SESSION_TIMEOUT_MS, TOTAL_LEVELS } from '../src/core/constants.js';
import { GameEngine } from '../src/core/gameEngine.js';
import { SessionManager } from '../src/core/sessionManager.js';
import { ProgressionStore, createMemoryStorage } from '../src/core/storage.js';
import { AudioManager } from '../src/audio/audioManager.js';
import { getTrackIdForLevel } from '../src/audio/bgmConfig.js';

const MIN_MS = 60 * 1000;

function setupSession(startTime = 1_700_000_000_000) {
  let fakeNow = startTime;
  const adapter = createMemoryStorage();
  const store = new ProgressionStore(adapter);
  const engine = new GameEngine({ store });
  const session = new SessionManager({
    engine,
    store,
    adapter,
    now: () => fakeNow,
  });

  // Progress through Levels 1..3 so Level 4 is unlocked
  for (let lvl = 1; lvl <= 3; lvl++) {
    assert.equal(engine.startLevel(lvl), true);
    assert.equal(engine.completeCurrentLevel(), true);
  }
  assert.equal(engine.startLevel(4), true);
  session.markActive(fakeNow);

  return {
    adapter,
    store,
    engine,
    session,
    advanceMs: (ms) => {
      fakeNow += ms;
    },
    getNow: () => fakeNow,
  };
}

test('Scenario 1: Background for 10 minutes preserves progress and opens Level Select', () => {
  const { store, engine, session, advanceMs } = setupSession();
  session.markBackground();
  assert.equal(engine.state, GAME_STATES.PAUSED);

  advanceMs(10 * MIN_MS);
  const res = session.handleForeground();
  assert.equal(res.action, 'restored_level_select');
  assert.equal(engine.state, GAME_STATES.LEVEL_SELECT);
  assert.equal(store.isLevelCompleted(3), true);
  assert.equal(store.isLevelUnlocked(4), true);
  assert.equal(store.isLevelUnlocked(5), false);
});

test('Scenario 2: Background for 20 minutes preserves progress and allows replay/continue', () => {
  const { store, engine, session, advanceMs } = setupSession();
  session.markBackground();

  advanceMs(20 * MIN_MS);
  const res = session.handleForeground();
  assert.equal(res.action, 'restored_level_select');
  assert.equal(engine.state, GAME_STATES.LEVEL_SELECT);
  assert.equal(store.isLevelCompleted(1), true);
  assert.equal(store.isLevelCompleted(2), true);
  assert.equal(store.isLevelCompleted(3), true);
  assert.equal(store.isLevelUnlocked(4), true);

  // Can replay earlier unlocked level or continue at latest unlocked level
  assert.equal(engine.startLevel(2), true);
  assert.equal(engine.startLevel(4), true);
});

test('Scenario 3: Background for exactly 30 minutes preserves progress (inclusive limit)', () => {
  const { store, engine, session, advanceMs } = setupSession();
  session.markBackground();

  advanceMs(SESSION_TIMEOUT_MS); // exactly 30 minutes
  const res = session.handleForeground();
  assert.equal(res.action, 'restored_level_select');
  assert.equal(engine.state, GAME_STATES.LEVEL_SELECT);
  assert.equal(store.isLevelUnlocked(4), true);
  assert.equal(store.isLevelCompleted(3), true);
});

test('Scenario 4: Background for more than 30 minutes resets progression and restarts Level 1 without duplicate reset', () => {
  const { store, engine, session, advanceMs } = setupSession();
  session.markBackground();

  advanceMs(SESSION_TIMEOUT_MS + 1); // 30 minutes + 1ms
  const res = session.handleForeground();
  assert.equal(res.action, 'reset_to_level_1');
  assert.equal(engine.state, GAME_STATES.PLAYING);
  assert.equal(engine.currentLevelNumber, 1);
  assert.equal(store.isLevelUnlocked(1), true);
  for (let lvl = 2; lvl <= TOTAL_LEVELS; lvl++) {
    assert.equal(store.isLevelUnlocked(lvl), false);
    assert.equal(store.isLevelCompleted(lvl), false);
  }
  assert.equal(store.isLevelCompleted(1), false);

  // Duplicate foreground event (e.g. blur/focus + visibilitychange) must not reset again
  const second = session.handleForeground();
  assert.equal(second.action, 'none');
});

test('Scenario 5: Close and reopen browser within 30 minutes restores progress on Level Select', () => {
  const { adapter, getNow, advanceMs, session } = setupSession();
  session.markBackground(getNow());

  // Simulate closing browser and reopening 18 minutes later with fresh store/engine/session
  advanceMs(18 * MIN_MS);
  const newStore = new ProgressionStore(adapter);
  const newEngine = new GameEngine({ store: newStore });
  const newSession = new SessionManager({
    engine: newEngine,
    store: newStore,
    adapter,
    now: getNow,
  });

  const launch = newSession.restoreOnLaunch();
  assert.equal(launch.action, 'restored_level_select');
  assert.equal(newEngine.state, GAME_STATES.LEVEL_SELECT);
  assert.equal(newStore.isLevelUnlocked(4), true);
  assert.equal(newStore.isLevelCompleted(3), true);
});

test('Scenario 6: Close and reopen browser after more than 30 minutes resets and starts at Level 1', () => {
  const { adapter, getNow, advanceMs, session } = setupSession();
  session.markBackground(getNow());

  // Simulate closing browser and reopening 31 minutes later
  advanceMs(31 * MIN_MS);
  const newStore = new ProgressionStore(adapter);
  const newEngine = new GameEngine({ store: newStore });
  const newSession = new SessionManager({
    engine: newEngine,
    store: newStore,
    adapter,
    now: getNow,
  });

  const launch = newSession.restoreOnLaunch();
  assert.equal(launch.action, 'reset_to_level_1');
  assert.equal(newEngine.state, GAME_STATES.PLAYING);
  assert.equal(newEngine.currentLevelNumber, 1);
  assert.equal(newStore.isLevelUnlocked(1), true);
  assert.equal(newStore.isLevelUnlocked(2), false);
  assert.equal(newStore.isLevelCompleted(1), false);
});

test('Scenario 7 & 8: Theme controls and automatic BGM rotation remain available', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.equal(html.includes('id="pref-bgm-1"'), false);
  assert.equal(html.includes('id="pref-bgm-2"'), false);
  assert.equal(html.includes('id="pref-bgm-3"'), false);
  assert.equal(html.includes('id="pref-theme"'), true);
  assert.equal(html.includes('id="pref-background"'), true);

  // Automatic 3-track rotation remains fixed across all 15 levels
  assert.equal(getTrackIdForLevel(1), 'bgm1');
  assert.equal(getTrackIdForLevel(2), 'bgm2');
  assert.equal(getTrackIdForLevel(3), 'bgm3');
  assert.equal(getTrackIdForLevel(13), 'bgm1');
  assert.equal(getTrackIdForLevel(14), 'bgm2');
  assert.equal(getTrackIdForLevel(15), 'bgm3');

  // Saved theme and background colour are used by the engine snapshot
  const store = new ProgressionStore(createMemoryStorage());
  store.setGameSettings({ theme: 'ember', backgroundColor: '#123456' });
  const engine = new GameEngine({ store });
  assert.equal(engine.getSnapshot().preferences.theme, 'ember');
  assert.equal(engine.getSnapshot().preferences.backgroundColor, '#123456');

  // Existing SFX methods & controls remain intact
  const sfx = new AudioManager({ store });
  assert.equal(sfx.getSfxVolume(), 0.75);
  assert.equal(sfx.areEffectsEnabled(), true);
  sfx.playUiClick();
  sfx.playPunchWhoosh();
  sfx.playHit(true);
  sfx.playDefeat();
});

test('Exiting the game clears campaign progress and reopens from Level 1', () => {
  const { adapter, getNow, session } = setupSession();
  session.markExit(getNow());

  const newStore = new ProgressionStore(adapter);
  const newEngine = new GameEngine({ store: newStore });
  const newSession = new SessionManager({
    engine: newEngine,
    store: newStore,
    adapter,
    now: getNow,
  });

  const launch = newSession.restoreOnLaunch();
  assert.equal(launch.action, 'restart_from_level_1');
  assert.equal(newEngine.state, GAME_STATES.PLAYING);
  assert.equal(newEngine.currentLevelNumber, 1);
  assert.equal(newStore.isLevelUnlocked(1), true);
  assert.equal(newStore.isLevelUnlocked(2), false);
});
