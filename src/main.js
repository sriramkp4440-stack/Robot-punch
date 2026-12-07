import { CANVAS_HEIGHT, CANVAS_WIDTH, GAME_TITLE, PALETTE, TOTAL_LEVELS } from './core/constants.js';
import { GameEngine } from './core/gameEngine.js';
import { ProgressionStore } from './core/storage.js';

/**
 * Phase 1 Bootstrap: initializes progression store, centralized engine,
 * initial canvas frame, and menu navigation smoke wiring.
 */
function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas?.getContext('2d');
  const store = new ProgressionStore();
  const engine = new GameEngine({ store });

  const screens = {
    MENU: document.getElementById('screen-menu'),
    LEVEL_SELECT: document.getElementById('screen-levels'),
    PLAYING: null,
    PAUSED: document.getElementById('screen-pause'),
    LEVEL_COMPLETE: document.getElementById('screen-complete'),
    GAME_OVER: document.getElementById('screen-gameover'),
    VICTORY: document.getElementById('screen-victory'),
  };

  function syncScreens(state) {
    Object.values(screens).forEach((el) => el?.classList.remove('active'));
    screens[state]?.classList.add('active');

    const progressSummary = document.getElementById('menu-progress-summary');
    if (progressSummary) {
      const snap = store.getSnapshot();
      progressSummary.textContent = `Unlocked: Level ${snap.unlockedUpTo} / ${TOTAL_LEVELS} • Best Total: ${snap.totalScore}`;
    }
  }

  function renderLevelGrid() {
    const grid = document.getElementById('level-grid');
    if (!grid) return;
    grid.innerHTML = '';

    for (let i = 1; i <= TOTAL_LEVELS; i++) {
      const unlocked = store.isLevelUnlocked(i);
      const completed = store.isLevelCompleted(i);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `level-card ${unlocked ? '' : 'locked'} ${completed ? 'completed' : ''}`;
      btn.disabled = !unlocked;
      btn.innerHTML = `
        <span class="level-card-num">LVL ${String(i).padStart(2, '0')}</span>
        <span class="level-card-name">${i === 15 ? 'FINAL BOSS' : `ARENA ${i}`}</span>
        <span class="level-card-status">${completed ? 'CLEARED' : unlocked ? 'READY' : 'LOCKED'}</span>
      `;
      if (unlocked) {
        btn.addEventListener('click', () => {
          engine.startLevel(i);
        });
      }
      grid.appendChild(btn);
    }
  }

  if (ctx) {
    ctx.fillStyle = PALETTE.BG_TOP;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.fillStyle = PALETTE.CYAN;
    ctx.font = 'bold 28px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${GAME_TITLE} // ARENA INITIALIZED`, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
  }

  engine.subscribe((_evt, snap) => {
    syncScreens(snap.state);
    if (snap.state === 'LEVEL_SELECT') {
      renderLevelGrid();
    }
  });

  document.getElementById('btn-start')?.addEventListener('click', () => {
    engine.startLevel(store.getSnapshot().unlockedUpTo);
  });
  document.getElementById('btn-levels')?.addEventListener('click', () => engine.openLevelSelect());
  document.getElementById('btn-levels-back')?.addEventListener('click', () => engine.openMenu());
  document.getElementById('btn-pause-menu')?.addEventListener('click', () => engine.openMenu());

  syncScreens(engine.state);
}

if (typeof document !== 'undefined') {
  bootstrap();
}
