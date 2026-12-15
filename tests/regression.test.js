import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  GAME_STATES,
  LEVEL_TIME_LIMIT_SEC,
  PLAYER_X,
  STRIKE_ZONE,
  TOTAL_LEVELS,
} from '../src/core/constants.js';
import { GameEngine } from '../src/core/gameEngine.js';
import { ProgressionStore, createMemoryStorage } from '../src/core/storage.js';
import { evaluateTimingWindow } from '../src/systems/combatSystem.js';
import { ArenaRenderer } from '../src/ui/renderer.js';

/**
 * Full 15-level campaign simulation with a hazard-aware timed-punch bot.
 * Verifies every level is genuinely winnable within its timeLimit and HP budget.
 */
test('All 15 levels are completable end-to-end with timed punches and hazard discipline', () => {
  const store = new ProgressionStore(createMemoryStorage());
  const engine = new GameEngine({ store });

  for (let lvl = 1; lvl <= TOTAL_LEVELS; lvl++) {
    assert.equal(engine.startLevel(lvl), true, `Level ${lvl} should be unlocked & startable`);

    let ticks = 0;
    const maxTicks = 24000; // up to 400 simulated seconds, including fast-clear time bonuses

    while (engine.state === GAME_STATES.PLAYING && ticks < maxTicks) {
      ticks += 1;

      const targets = [];
      const boss = engine.boss;
      if (boss && boss.isAlive() && boss.isChargingInLane()) {
        const bDist = boss.getDistanceToPlayer();
        const blocked = engine.hazards.some((h) => h.blocksPunch(boss.lane));
        if (!blocked && evaluateTimingWindow(bDist)) {
          targets.push({ lane: boss.lane, dist: bDist });
        }
      }

      for (const e of engine.enemies) {
        if (!e.isAlive() || !e.canBePunchedCleanly()) continue;
        const dist = e.getDistanceToPlayer();
        if (!evaluateTimingWindow(dist)) continue;
        if (engine.hazards.some((h) => h.blocksPunch(e.lane))) continue;
        targets.push({ lane: e.lane, dist });
      }

      targets.sort((a, b) => a.dist - b.dist);
      if (targets.length > 0 && engine.player.isIdle()) {
        engine.punch(targets[0].lane);
      }

      engine.update(1 / 60);
    }

    const expectedEnd = lvl === TOTAL_LEVELS ? GAME_STATES.VICTORY : GAME_STATES.LEVEL_COMPLETE;
    assert.equal(
      engine.state,
      expectedEnd,
      `Level ${lvl} ended in ${engine.state} (${engine.run.failReason}) instead of ${expectedEnd} (defeated=${engine.run.defeatedCount}, hp=${engine.run.hp}, time=${engine.run.timeRemaining.toFixed(2)})`
    );
    assert.ok(engine.run.score > 0, `Level ${lvl} should award positive score`);
    assert.equal(store.isLevelCompleted(lvl), true, `Level ${lvl} must be marked completed`);
  }
});

test('Pause freezes simulation timers and Restart preserves permanent unlocked levels', () => {
  const store = new ProgressionStore(createMemoryStorage());
  store.recordLevelWin(1, 1500);
  const engine = new GameEngine({ store });

  assert.equal(engine.startLevel(2), true);
  engine.update(0.5);
  const timeBeforePause = engine.run.timeRemaining;

  assert.equal(engine.pause(), true);
  assert.equal(engine.state, GAME_STATES.PAUSED);
  engine.update(2.0);
  assert.equal(engine.run.timeRemaining, timeBeforePause);

  assert.equal(engine.resume(), true);
  assert.equal(engine.state, GAME_STATES.PLAYING);

  // The first failure offers one retry of the failed level.
  engine.failCurrentLevel('ROBOT INTEGRITY DEPLETED');
  assert.equal(engine.state, GAME_STATES.GAME_OVER);
  assert.equal(engine.restartLevel(), true);
  assert.equal(engine.state, GAME_STATES.PLAYING);
  assert.equal(engine.currentLevelNumber, 2);
  assert.equal(engine.secondChanceUsed, true);
  assert.equal(store.isLevelCompleted(1), true);
  assert.equal(store.isLevelUnlocked(2), true);
  assert.equal(store.isLevelUnlocked(3), false);

  // Failing again after using that retry sends the game back to Level 1.
  assert.equal(engine.failCurrentLevel('ROBOT INTEGRITY DEPLETED'), true);
  assert.equal(engine.state, GAME_STATES.GAME_OVER);
  assert.equal(engine.restartLevel(), true);
  assert.equal(engine.state, GAME_STATES.PLAYING);
  assert.equal(engine.currentLevelNumber, 1);
  assert.equal(engine.secondChanceUsed, false);
  assert.equal(store.isLevelCompleted(1), false);
  assert.equal(store.isLevelUnlocked(1), true);
  assert.equal(store.isLevelUnlocked(2), false);
});

test('Pause allowance is three per level and a failed timeout gets one retry before restarting Level 1', () => {
  const store = new ProgressionStore(createMemoryStorage());
  store.setGameSettings({ theme: 'ember', backgroundColor: '#112233', avatar: 'sentinel' });
  for (let i = 1; i <= 4; i++) {
    store.recordLevelWin(i, 1000);
  }
  assert.equal(store.isLevelUnlocked(5), true);

  const engine = new GameEngine({ store });
  assert.equal(engine.startLevel(1), true);

  for (let i = 0; i < 3; i++) {
    assert.equal(engine.pause(), true);
    assert.equal(engine.resume(), true);
  }
  assert.equal(engine.pause(), false);
  assert.equal(engine.run.pauseCount, 3);

  assert.equal(engine.startLevel(5), true);
  engine.run.timeRemaining = 0.01;
  engine.update(0.05);
  assert.equal(engine.state, GAME_STATES.GAME_OVER);
  assert.equal(engine.run.failReason, 'TIME EXPIRED');
  assert.equal(engine.autoRestartTimer, 0);
  assert.equal(store.isLevelUnlocked(5), true);
  assert.equal(store.isLevelCompleted(4), true);
  // Preferences remain preserved
  assert.deepEqual(store.getSnapshot().settings, {
    theme: 'ember',
    backgroundColor: '#112233',
    avatar: 'sentinel',
    robotName: 'VETTAIYAN',
  });

  // The first failure retries Level 5 and uses the one second chance.
  assert.equal(engine.restartLevel(), true);
  assert.equal(engine.currentLevelNumber, 5);
  assert.equal(engine.secondChanceUsed, true);
  assert.equal(store.isLevelUnlocked(5), true);

  // A second failure locks all later levels, then automatically restarts at Level 1.
  engine.run.timeRemaining = 0.01;
  engine.update(0.05);
  assert.equal(engine.state, GAME_STATES.GAME_OVER);
  assert.equal(engine.autoRestartTimer, 2);
  assert.equal(store.isLevelUnlocked(1), true);
  for (let level = 2; level <= TOTAL_LEVELS; level++) {
    assert.equal(store.isLevelUnlocked(level), false);
    assert.equal(store.isLevelCompleted(level), false);
  }
  assert.deepEqual(store.getSnapshot().settings, {
    theme: 'ember',
    backgroundColor: '#112233',
    avatar: 'sentinel',
    robotName: 'VETTAIYAN',
  });
  for (let i = 0; i < 40; i++) {
    engine.update(0.05);
  }
  assert.equal(engine.state, GAME_STATES.PLAYING);
  assert.equal(engine.currentLevelNumber, 1);
  assert.equal(engine.run.timeRemaining, LEVEL_TIME_LIMIT_SEC);
  assert.equal(engine.run.pauseCount, 0);
  assert.equal(engine.secondChanceUsed, false);
  assert.equal(store.isLevelUnlocked(1), true);
  assert.equal(store.isLevelUnlocked(5), false);
});

test('Returning to Main Menu within active session preserves unlocked progression', () => {
  const store = new ProgressionStore(createMemoryStorage());
  store.setGameSettings({ avatar: 'chibi' });
  const engine = new GameEngine({ store });

  assert.equal(engine.startLevel(1), true);
  engine.run.elapsedTime = 20;
  assert.equal(engine.completeCurrentLevel(), true);
  assert.equal(store.isLevelUnlocked(2), true);
  assert.equal(engine.startLevel(2), true);

  engine.openMenu();
  assert.equal(engine.state, GAME_STATES.MENU);
  assert.equal(store.isLevelUnlocked(1), true);
  assert.equal(store.isLevelUnlocked(2), true);
  assert.equal(store.isLevelCompleted(1), true);
  assert.equal(store.getSnapshot().settings.avatar, 'chibi');
});

test('In-game Exit prompt freezes gameplay without consuming a pause and allows Back or Exit to Front', () => {
  const store = new ProgressionStore(createMemoryStorage());
  const engine = new GameEngine({ store });

  assert.equal(engine.startLevel(1), true);
  engine.update(0.5);
  const timeBeforeExitPrompt = engine.run.timeRemaining;

  // Opening exit prompt freezes timer without consuming a pause
  assert.equal(engine.openExitPrompt(), true);
  assert.equal(engine.state, GAME_STATES.EXIT_CONFIRM);
  assert.equal(engine.run.pauseCount, 0);
  engine.update(2.0);
  assert.equal(engine.run.timeRemaining, timeBeforeExitPrompt);

  // Back to game resumes playing
  assert.equal(engine.cancelExitPrompt(), true);
  assert.equal(engine.state, GAME_STATES.PLAYING);
  assert.equal(engine.run.pauseCount, 0);

  // Opening exit prompt again and choosing Back to Front returns to Main Menu
  assert.equal(engine.openExitPrompt(), true);
  engine.openMenu();
  assert.equal(engine.state, GAME_STATES.MENU);

  // Starting again, opening exit prompt, and choosing Exit App enters EXITED state
  assert.equal(engine.startLevel(1), true);
  assert.equal(engine.openExitPrompt(), true);
  assert.equal(engine.exitApp(), true);
  assert.equal(engine.state, GAME_STATES.EXITED);
  engine.openMenu();
  assert.equal(engine.state, GAME_STATES.MENU);
});

test('Core constants sanity: player center and strike zone geometry are non-overlapping', () => {
  assert.ok(PLAYER_X > STRIKE_ZONE.GOOD_MAX);
  assert.ok(STRIKE_ZONE.MIN_DIST < STRIKE_ZONE.GOOD_MIN);
  assert.ok(STRIKE_ZONE.PERFECT_CENTER - STRIKE_ZONE.PERFECT_HALF >= STRIKE_ZONE.GOOD_MIN);
  assert.ok(STRIKE_ZONE.PERFECT_CENTER + STRIKE_ZONE.PERFECT_HALF <= STRIKE_ZONE.GOOD_MAX);
});

test('All DOM IDs referenced by main.js and uiManager.js exist in index.html', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const files = ['../src/main.js', '../src/ui/uiManager.js'];
  const ids = new Set();

  assert.equal(html.includes('id="btn-continue"'), false);
  assert.equal(html.includes('id="pref-bgm-1"'), false);
  assert.equal(html.includes('id="pref-theme"'), true);
  assert.equal(html.includes('id="screen-levels"'), true);
  assert.equal(html.includes('id="level-grid"'), true);

  for (const rel of files) {
    const src = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    for (const match of src.matchAll(/(?:getElementById|click)\(['"]([a-zA-Z0-9_-]+)['"]/g)) {
      ids.add(match[1]);
    }
  }

  assert.ok(ids.size >= 25);
  for (const id of ids) {
    assert.ok(html.includes(`id="${id}"`), `Missing DOM element id="${id}" in index.html`);
  }
});

test('ArenaRenderer computes uniform 1:1 viewport scaling in portrait mobile layout', () => {
  const originalWindow = globalThis.window;
  let lastTransform = null;
  let mockRect = { width: 390, height: 600 };

  globalThis.window = { devicePixelRatio: 2 };
  const fakeCtx = {
    setTransform: (...args) => {
      lastTransform = args;
    },
  };
  const fakeCanvas = {
    width: 960,
    height: 540,
    getContext: () => fakeCtx,
    getBoundingClientRect: () => mockRect,
  };

  try {
    const renderer = new ArenaRenderer(fakeCanvas);
    renderer.resizeForDPR();

    assert.equal(fakeCanvas.width, 780);
    assert.equal(fakeCanvas.height, 1200);
    assert.equal(renderer.viewport.isPortrait, true);
    assert.equal(renderer.viewport.viewWidth, 760);
    assert.equal(renderer.viewport.viewLeft, PLAYER_X - 380);
    assert.ok(Math.abs(lastTransform[0] - lastTransform[3]) < 1e-6, 'X and Y scales must remain uniform');

    // Landscape desktop check
    mockRect = { width: 960, height: 540 };
    renderer.resizeForDPR();
    assert.equal(fakeCanvas.width, 1920);
    assert.equal(fakeCanvas.height, 1080);
    assert.equal(renderer.viewport.isPortrait, false);
    assert.equal(lastTransform[0], 2);
    assert.equal(lastTransform[3], 2);
  } finally {
    globalThis.window = originalWindow;
  }
});
