import { AudioManager } from './audio/audioManager.js';
import { BackgroundMusicManager } from './audio/backgroundMusicManager.js';
import { GAME_STATES, LANES, PHONE_INTERRUPTION_RESTART_MS } from './core/constants.js';
import { GameEngine } from './core/gameEngine.js';
import { InputManager } from './core/inputManager.js';
import { ProgressionStore } from './core/storage.js';
import { ArenaRenderer } from './ui/renderer.js';
import { UIManager } from './ui/uiManager.js';

/**
 * Application bootstrapper for ROBOT PUNCH (Arcade G0110 Core).
 */
function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  const renderer = canvas ? new ArenaRenderer(canvas) : null;
  const store = new ProgressionStore();
  // Always start fresh from Level 1 when launching/reopening the game while preserving preferences
  store.resetAllProgress();
  const audio = new AudioManager({ store });
  let ui = null;
  const bgm = new BackgroundMusicManager({
    store,
    onStatusChange: () => ui?.syncBgmStatus(),
  });
  const engine = new GameEngine({ store });
  ui = new UIManager({ engine, store, audio, bgm });

  void bgm.initStoredTracks();

  // Unlock both SFX AudioContext and HTML5 BGM playback cleanly on first user interaction
  const unlockAudio = () => {
    audio.unlock();
    bgm.unlock();
  };
  window.addEventListener('pointerdown', unlockAudio, { passive: true });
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
        if (snap.state === GAME_STATES.PLAYING) {
          const isResumingSameLevel =
            previousState === GAME_STATES.PAUSED && previousLevel === snap.currentLevelNumber;
          if (isResumingSameLevel) {
            void bgm.resume();
          } else {
            void bgm.playForLevel(snap.currentLevelNumber);
          }
        } else if (snap.state === GAME_STATES.PAUSED) {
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

  let interruptionTimer = null;
  let interruptionStartedAt = 0;
  let pausedForInterruption = false;
  const handleInterruption = () => {
    if (interruptionStartedAt || engine.state !== GAME_STATES.PLAYING) return;
    interruptionStartedAt = Date.now();
    pausedForInterruption = engine.pause();
    interruptionTimer = window.setTimeout(() => {
      if (engine.state === GAME_STATES.PLAYING || engine.state === GAME_STATES.PAUSED) {
        engine.restartLevel();
      }
      interruptionStartedAt = 0;
      interruptionTimer = null;
      pausedForInterruption = false;
    }, PHONE_INTERRUPTION_RESTART_MS);
  };
  const handleForeground = () => {
    if (!interruptionStartedAt) return;
    const elapsed = Date.now() - interruptionStartedAt;
    if (interruptionTimer !== null) {
      window.clearTimeout(interruptionTimer);
      interruptionTimer = null;
    }
    interruptionStartedAt = 0;
    if (elapsed >= PHONE_INTERRUPTION_RESTART_MS) {
      if (engine.state === GAME_STATES.PLAYING || engine.state === GAME_STATES.PAUSED) {
        engine.restartLevel();
      }
    } else if (pausedForInterruption && engine.state === GAME_STATES.PAUSED) {
      engine.resume();
    }
    pausedForInterruption = false;
  };

  window.addEventListener('blur', handleInterruption);
  window.addEventListener('focus', handleForeground);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      handleInterruption();
    } else {
      handleForeground();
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

  ui.onStateChange(engine.getSnapshot());
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
}
