import { GAME_STATES, LANES, TOTAL_LEVELS } from './core/constants.js';
import { GameEngine } from './core/gameEngine.js';
import { InputManager } from './core/inputManager.js';
import { ProgressionStore } from './core/storage.js';
import { getLevelConfig } from './levels/levelConfigs.js';
import { ArenaRenderer } from './ui/renderer.js';

/**
 * Application bootstrapper for ROBOT PUNCH (Arcade G0110 Core).
 */
function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  const renderer = canvas ? new ArenaRenderer(canvas) : null;
  const store = new ProgressionStore();
  const engine = new GameEngine({ store });

  const hudEl = document.getElementById('hud');
  const touchEl = document.getElementById('touch-controls');

  const screens = {
    [GAME_STATES.MENU]: document.getElementById('screen-menu'),
    [GAME_STATES.LEVEL_SELECT]: document.getElementById('screen-levels'),
    [GAME_STATES.PLAYING]: null,
    [GAME_STATES.PAUSED]: document.getElementById('screen-pause'),
    [GAME_STATES.LEVEL_COMPLETE]: document.getElementById('screen-complete'),
    [GAME_STATES.GAME_OVER]: document.getElementById('screen-gameover'),
    [GAME_STATES.VICTORY]: document.getElementById('screen-victory'),
  };

  function syncScreens(snap) {
    Object.values(screens).forEach((el) => el?.classList.remove('active'));
    screens[snap.state]?.classList.add('active');

    const inArena = snap.state === GAME_STATES.PLAYING || snap.state === GAME_STATES.PAUSED;
    hudEl?.classList.toggle('hidden', !inArena);
    touchEl?.classList.toggle('hidden', snap.state !== GAME_STATES.PLAYING);

    const progressSummary = document.getElementById('menu-progress-summary');
    if (progressSummary) {
      progressSummary.textContent = `Unlocked: Level ${snap.progression.unlockedUpTo} / ${TOTAL_LEVELS} • Best Total: ${snap.progression.totalScore}`;
    }

    const pauseName = document.getElementById('pause-level-name');
    if (pauseName) {
      pauseName.textContent = `Level ${snap.currentLevelNumber}: ${snap.levelTitle}`;
    }
  }

  function renderLevelGrid() {
    const grid = document.getElementById('level-grid');
    if (!grid) return;
    grid.innerHTML = '';

    for (let i = 1; i <= TOTAL_LEVELS; i++) {
      const unlocked = store.isLevelUnlocked(i);
      const completed = store.isLevelCompleted(i);
      const cfg = getLevelConfig(i);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `level-card ${unlocked ? '' : 'locked'} ${completed ? 'completed' : ''}`;
      btn.disabled = !unlocked;
      btn.innerHTML = `
        <span class="level-card-num">LVL ${String(i).padStart(2, '0')}</span>
        <span class="level-card-name">${cfg?.shortName || `ARENA ${i}`}</span>
        <span class="level-card-status">${completed ? `★ ${store.getBestScore(i)}` : unlocked ? 'READY' : 'LOCKED'}</span>
      `;
      if (unlocked) {
        btn.addEventListener('click', () => {
          engine.startLevel(i);
        });
      }
      grid.appendChild(btn);
    }
  }

  const input = new InputManager({
    onPunch: (lane) => engine.punch(lane),
    onSmartPunch: () => engine.smartPunch(),
    onPause: () => engine.togglePause(),
    onRestart: () => {
      if (engine.state === GAME_STATES.PLAYING || engine.state === GAME_STATES.PAUSED) {
        engine.restartLevel();
      }
    },
  });

  input.bindTouchButton(document.getElementById('touch-left'), LANES.LEFT);
  input.bindTouchButton(document.getElementById('touch-right'), LANES.RIGHT);

  engine.subscribe((_evt, snap) => {
    syncScreens(snap);
    if (snap.state === GAME_STATES.LEVEL_SELECT) {
      renderLevelGrid();
    }
  });

  document.getElementById('btn-start')?.addEventListener('click', () => {
    engine.startLevel(store.getSnapshot().unlockedUpTo);
  });
  document.getElementById('btn-levels')?.addEventListener('click', () => engine.openLevelSelect());
  document.getElementById('btn-levels-back')?.addEventListener('click', () => engine.openMenu());
  document.getElementById('btn-pause')?.addEventListener('click', () => engine.togglePause());
  document.getElementById('btn-resume')?.addEventListener('click', () => engine.resume());
  document.getElementById('btn-pause-restart')?.addEventListener('click', () => engine.restartLevel());
  document.getElementById('btn-pause-levels')?.addEventListener('click', () => engine.openLevelSelect());
  document.getElementById('btn-pause-menu')?.addEventListener('click', () => engine.openMenu());

  // Auto-pause if player tabs away mid-match
  window.addEventListener('blur', () => {
    if (engine.state === GAME_STATES.PLAYING) {
      engine.pause();
    }
  });

  // Main animation loop
  let lastTs = performance.now();
  function frame(ts) {
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;

    engine.update(dt);
    renderer?.render(engine.getSnapshot(), dt);
    requestAnimationFrame(frame);
  }

  syncScreens(engine.getSnapshot());
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') {
  bootstrap();
}
