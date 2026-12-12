import { GAME_STATES, SESSION_STORAGE_KEY, SESSION_TIMEOUT_MS } from './constants.js';

/**
 * Timestamp-based 30-minute background session manager.
 * Preserves level progress across interruptions/tab-switches/browser-closes
 * up to 30 minutes (inclusive), and resets to Level 1 after >30 minutes.
 */
export class SessionManager {
  constructor({
    engine,
    store,
    adapter = null,
    storageKey = SESSION_STORAGE_KEY,
    timeoutMs = SESSION_TIMEOUT_MS,
    now = () => Date.now(),
  } = {}) {
    this.engine = engine;
    this.store = store;
    this.adapter = adapter || store?.adapter;
    this.storageKey = storageKey;
    this.timeoutMs = timeoutMs;
    this.now = now;
    this.hasResetForCurrentTimeout = false;
  }

  #readMeta() {
    try {
      const raw = this.adapter?.getItem(this.storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      return {
        backgroundEnteredAt: Number.isFinite(parsed.backgroundEnteredAt) ? parsed.backgroundEnteredAt : null,
        lastActiveAt: Number.isFinite(parsed.lastActiveAt) ? parsed.lastActiveAt : null,
        wasInSession: Boolean(parsed.wasInSession),
        restartFromLevelOneOnLaunch: Boolean(parsed.restartFromLevelOneOnLaunch),
      };
    } catch {
      return null;
    }
  }

  #writeMeta(meta) {
    try {
      this.adapter?.setItem(this.storageKey, JSON.stringify(meta));
    } catch {
      // Ignore storage write errors
    }
  }

  #hasPreservableProgress() {
    const snap = this.store.getSnapshot();
    return snap.unlockedUpTo > 1 || snap.completedLevels.length > 0;
  }

  /**
   * Records active session heartbeat timestamp (safe to call on level changes).
   */
  markActive(currentTime = this.now()) {
    const prev = this.#readMeta();
    const inSession =
      prev?.wasInSession ||
      this.#hasPreservableProgress() ||
      this.engine.state === GAME_STATES.PLAYING ||
      this.engine.state === GAME_STATES.PAUSED ||
      this.engine.state === GAME_STATES.EXIT_CONFIRM ||
      this.engine.state === GAME_STATES.LEVEL_SELECT ||
      this.engine.state === GAME_STATES.LEVEL_COMPLETE;

    this.#writeMeta({
      backgroundEnteredAt: null,
      lastActiveAt: currentTime,
      wasInSession: inSession,
    });
    this.hasResetForCurrentTimeout = false;
  }

  /**
   * Records background entry timestamp without overwriting an existing background timestamp.
   */
  markBackground(currentTime = this.now()) {
    if (this.engine.state === GAME_STATES.PLAYING) {
      this.engine.pause();
    }

    const prev = this.#readMeta();
    const existingBg = prev?.backgroundEnteredAt ?? null;
    const wasInSession =
      Boolean(prev?.wasInSession) ||
      this.#hasPreservableProgress() ||
      this.engine.state === GAME_STATES.PLAYING ||
      this.engine.state === GAME_STATES.PAUSED ||
      this.engine.state === GAME_STATES.EXIT_CONFIRM ||
      this.engine.state === GAME_STATES.LEVEL_SELECT ||
      this.engine.state === GAME_STATES.LEVEL_COMPLETE;

    this.#writeMeta({
      backgroundEnteredAt: existingBg !== null ? existingBg : currentTime,
      lastActiveAt: prev?.lastActiveAt ?? currentTime,
      wasInSession,
    });
  }

  /**
   * Clears campaign progress and requests a fresh Level 1 launch on reopen.
   * Theme, audio, and avatar preferences remain saved.
   */
  markExit(currentTime = this.now()) {
    this.store.resetAllProgress();
    this.engine.pendingLevelTimeBonus = null;
    this.engine.secondChanceUsed = false;
    this.engine.autoRestartTimer = 0;
    this.hasResetForCurrentTimeout = false;
    this.#writeMeta({
      backgroundEnteredAt: null,
      lastActiveAt: currentTime,
      wasInSession: false,
      restartFromLevelOneOnLaunch: true,
    });
  }

  /**
   * Evaluates elapsed background time when the player returns from background.
   * - <= 30 min: preserves progress and displays Level Selection screen.
   * - >  30 min: resets progress and restarts from Level 1 (avoiding duplicate resets).
   */
  handleForeground(currentTime = this.now()) {
    const meta = this.#readMeta();
    if (!meta || meta.backgroundEnteredAt === null) {
      return { action: 'none', elapsedMs: 0 };
    }

    const elapsedMs = Math.max(0, currentTime - meta.backgroundEnteredAt);
    const expired = elapsedMs > this.timeoutMs;

    if (expired) {
      if (!this.hasResetForCurrentTimeout) {
        this.hasResetForCurrentTimeout = true;
        this.store.resetAllProgress();
        this.engine.pendingLevelTimeBonus = null;
        this.engine.secondChanceUsed = false;
        this.engine.autoRestartTimer = 0;
        this.#writeMeta({
          backgroundEnteredAt: null,
          lastActiveAt: currentTime,
          wasInSession: true,
        });
        this.engine.startLevel(1);
      }
      return { action: 'reset_to_level_1', elapsedMs };
    }

    // Within 30 minutes: preserve all completed & unlocked levels and show Level Select
    this.hasResetForCurrentTimeout = false;
    this.#writeMeta({
      backgroundEnteredAt: null,
      lastActiveAt: currentTime,
      wasInSession: meta.wasInSession || this.#hasPreservableProgress(),
    });

    if (meta.wasInSession || this.#hasPreservableProgress()) {
      this.engine.openLevelSelect();
      return { action: 'restored_level_select', elapsedMs };
    }

    return { action: 'preserved', elapsedMs };
  }

  /**
   * Evaluates saved session metadata when the browser / game is reopened.
   * - <= 30 min with existing progress/session: restores progress & opens Level Select.
   * - >  30 min: resets progress & restarts from Level 1.
   */
  restoreOnLaunch(currentTime = this.now()) {
    const meta = this.#readMeta();
    const hasProgress = this.#hasPreservableProgress();
    const referenceTs = meta?.backgroundEnteredAt ?? meta?.lastActiveAt ?? null;

    if (meta?.restartFromLevelOneOnLaunch) {
      this.store.resetAllProgress();
      this.engine.pendingLevelTimeBonus = null;
      this.engine.secondChanceUsed = false;
      this.engine.autoRestartTimer = 0;
      this.#writeMeta({
        backgroundEnteredAt: null,
        lastActiveAt: currentTime,
        wasInSession: false,
        restartFromLevelOneOnLaunch: false,
      });
      this.engine.startLevel(1);
      return { action: 'restart_from_level_1', elapsedMs: 0 };
    }

    if (referenceTs === null && !hasProgress) {
      this.markActive(currentTime);
      return { action: 'fresh_menu', elapsedMs: 0 };
    }

    const elapsedMs = referenceTs !== null ? Math.max(0, currentTime - referenceTs) : 0;

    if (elapsedMs > this.timeoutMs) {
      this.hasResetForCurrentTimeout = true;
      this.store.resetAllProgress();
      this.engine.pendingLevelTimeBonus = null;
      this.engine.secondChanceUsed = false;
      this.engine.autoRestartTimer = 0;
      this.#writeMeta({
        backgroundEnteredAt: null,
        lastActiveAt: currentTime,
        wasInSession: true,
      });
      this.engine.startLevel(1);
      return { action: 'reset_to_level_1', elapsedMs };
    }

    this.hasResetForCurrentTimeout = false;
    this.#writeMeta({
      backgroundEnteredAt: null,
      lastActiveAt: currentTime,
      wasInSession: Boolean(meta?.wasInSession || hasProgress),
    });

    if (hasProgress || meta?.wasInSession) {
      this.engine.openLevelSelect();
      return { action: 'restored_level_select', elapsedMs };
    }

    return { action: 'fresh_menu', elapsedMs };
  }
}
