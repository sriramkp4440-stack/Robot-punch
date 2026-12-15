import { AudioManager } from './audio/audioManager.js';
import { BackgroundMusicManager } from './audio/backgroundMusicManager.js';
import { GAME_STATES, LANES } from './core/constants.js';
import { GameEngine } from './core/gameEngine.js';
import { InputManager } from './core/inputManager.js';
import { SessionManager } from './core/sessionManager.js';
import { ProgressionStore } from './core/storage.js';
import { LEVELS } from './levels/levelConfigs.js';
import { LoadingScreenController } from './ui/loadingScreen.js';
import { ArenaRenderer } from './ui/renderer.js';
import { UIManager } from './ui/uiManager.js';

/**
 * Application bootstrapper for ROBOT PUNCH (Arcade G0110 Core).
 */
async function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  const renderer = canvas ? new ArenaRenderer(canvas) : null;
  const store = new ProgressionStore();
  const audio = new AudioManager({ store });
  let ui = null;
  const bgm = new BackgroundMusicManager({
    store,
    onStatusChange: () => ui?.syncBgmStatus(),
  });
  const engine = new GameEngine({ store });
  const session = new SessionManager({ engine, store });
  const handleExitApp = () => {
    void bgm.stop(false);
    session.markExit();
    engine.exitApp();
    try {
      window.close();
    } catch {
      // Browsers that disallow script-closing user tabs stay on the clean Exited screen
    }
  };
  ui = new UIManager({ engine, store, audio, bgm, onExitApp: handleExitApp });

  const loadingScreen = new LoadingScreenController({
    screenEl: document.getElementById('screen-loading'),
    barFillEl: document.getElementById('loading-bar-fill'),
    percentEl: document.getElementById('loading-percent'),
    statusEl: document.getElementById('loading-status'),
  });

  // Unlock both SFX AudioContext and HTML5 BGM playback cleanly on first user interaction
  const unlockAudio = () => {
    audio.unlock();
    bgm.unlock();
  };
  window.addEventListener('touchstart', unlockAudio, { passive: true });
  window.addEventListener('pointerdown', unlockAudio, { passive: true });
  window.addEventListener('click', unlockAudio, { passive: true });
  window.addEventListener('keydown', unlockAudio, { passive: true });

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
  input.bindCanvasTap(canvas);

  let previousState = engine.state;
  let previousLevel = engine.currentLevelNumber;

  engine.subscribe((eventType, snap, payload) => {
    switch (eventType) {
      case 'stateChange': {
        ui.onStateChange(snap);
        if (
          snap.state === GAME_STATES.PLAYING ||
          snap.state === GAME_STATES.LEVEL_COMPLETE ||
          snap.state === GAME_STATES.LEVEL_SELECT
        ) {
          session.markActive();
        }
        if (snap.state === GAME_STATES.PLAYING) {
          const isResumingSameLevel =
            (previousState === GAME_STATES.PAUSED || previousState === GAME_STATES.EXIT_CONFIRM) &&
            previousLevel === snap.currentLevelNumber;
          if (isResumingSameLevel) {
            void bgm.resume();
          } else {
            void bgm.playForLevel(snap.currentLevelNumber);
          }
        } else if (snap.state === GAME_STATES.PAUSED || snap.state === GAME_STATES.EXIT_CONFIRM) {
          void bgm.pause();
        } else {
          void bgm.stop(true);
        }

        previousState = snap.state;
        previousLevel = snap.currentLevelNumber;

        if (snap.state === GAME_STATES.LEVEL_COMPLETE) audio.playLevelComplete();
        else if (snap.state === GAME_STATES.VICTORY) audio.playVictory();
        else if (snap.state === GAME_STATES.GAME_OVER) audio.playGameOver();
        break;
      }
      case 'punch':
        audio.playPunchWhoosh();
        break;
      case 'hit':
      case 'bossHit':
        audio.playHit(payload.judgement === 'PERFECT');
        break;
      case 'defeat':
      case 'bossDefeat':
        audio.playDefeat();
        break;
      case 'blocked':
        audio.playBlocked();
        break;
      case 'playerHit':
        audio.playPlayerHit();
        break;
      case 'hazardShock':
        audio.playHazardShock();
        break;
      default:
        break;
    }
  });

  const onBackground = () => {
    if (!loadingScreen.finished) return;
    session.markBackground();
  };
  const onForeground = () => {
    if (!loadingScreen.finished) return;
    session.handleForeground();
  };

  window.addEventListener('blur', onBackground);
  window.addEventListener('pagehide', onBackground);
  window.addEventListener('beforeunload', onBackground);
  window.addEventListener('focus', onForeground);
  window.addEventListener('pageshow', onForeground);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      onBackground();
    } else {
      onForeground();
    }
  });

  let lastTs = performance.now();
  function frame(ts) {
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;

    engine.update(dt);
    const snap = engine.getSnapshot();
    ui.updateHUD(snap);
    renderer?.render(snap, dt);
    requestAnimationFrame(frame);
  }

  // Run real initialization & asset loading while displaying the loading screen
  await loadingScreen.run([
    {
      label: 'INITIALIZING GAME ENGINE...',
      run: () => {
        if (LEVELS.length !== 15) {
          throw new Error('Unexpected level configuration count');
        }
        ui.onStateChange(engine.getSnapshot());
      },
    },
    {
      label: 'LOADING BGM TRACK 1...',
      run: () => bgm.preloadSlot('bgm1'),
    },
    {
      label: 'LOADING BGM TRACK 2...',
      run: () => bgm.preloadSlot('bgm2'),
    },
    {
      label: 'LOADING BGM TRACK 3...',
      run: () => bgm.preloadSlot('bgm3'),
    },
    {
      label: 'GETTING READY...',
      run: async () => {
        if (document.fonts?.ready) {
          await document.fonts.ready;
        }
        renderer?.render(engine.getSnapshot(), 0);
        session.restoreOnLaunch();
        engine.openMenu();
      },
    },
  ]);

  lastTs = performance.now();
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      void bootstrap();
    }, { once: true });
  } else {
    void bootstrap();
  }
}
