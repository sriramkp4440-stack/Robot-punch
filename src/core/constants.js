/**
 * Core game constants for ROBOT PUNCH (Arcade G0110 Core).
 * Shared across simulation engine, renderer, UI, and automated tests.
 */

export const GAME_TITLE = 'ROBOT PUNCH';
export const GAME_SUBTITLE = 'ARCADE G0110 CORE';
export const TOTAL_LEVELS = 15;
export const LEVEL_TIME_LIMIT_SEC = 180;
export const FAST_CLEAR_THRESHOLD_SEC = 90;
export const FAST_CLEAR_BONUS_SEC = 180;
export const MAX_PAUSES_PER_LEVEL = 3;
export const PHONE_INTERRUPTION_RESTART_MS = 5 * 60 * 1000;
export const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
export const SESSION_STORAGE_KEY = 'robot_punch_g0110_session_v1';
export const SECOND_CHANCE_RESTART_DELAY = 2;
export const THEME_IDS = Object.freeze(['cyber', 'ember', 'forest']);
export const AVATAR_IDS = Object.freeze(['classic', 'sentinel', 'chibi']);
export const THEME_CONFIG = Object.freeze({
  cyber: Object.freeze({
    accent: '#71e5d2',
    bgTop: '#101a20',
    bgBottom: '#18262b',
    grid: '#29474a',
    rail: '#3a6260',
    robot: '#71e5d2',
  }),
  ember: Object.freeze({
    accent: '#ff8a3d',
    bgTop: '#1b0b12',
    bgBottom: '#3a1720',
    grid: '#69303a',
    rail: '#8f3d45',
    robot: '#ff8a3d',
  }),
  forest: Object.freeze({
    accent: '#55e6a5',
    bgTop: '#071711',
    bgBottom: '#123327',
    grid: '#205b44',
    rail: '#287653',
    robot: '#55e6a5',
  }),
});

export const CANVAS_WIDTH = 960;
export const CANVAS_HEIGHT = 540;
export const ARENA_FLOOR_Y = 415;
export const PLAYER_X = CANVAS_WIDTH / 2;

export const MAX_DT = 0.05; // Clamp delta time (50ms) to protect against tab-switch spikes

export const GAME_STATES = Object.freeze({
  MENU: 'MENU',
  LEVEL_SELECT: 'LEVEL_SELECT',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  EXIT_CONFIRM: 'EXIT_CONFIRM',
  EXITED: 'EXITED',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  GAME_OVER: 'GAME_OVER',
  VICTORY: 'VICTORY',
});

export const LANES = Object.freeze({
  LEFT: 'left',
  RIGHT: 'right',
});

/**
 * Strike zones measured as horizontal distance from center player anchor (PLAYER_X).
 * Enemies approach from Left (x < PLAYER_X) or Right (x > PLAYER_X).
 */
export const STRIKE_ZONE = Object.freeze({
  MIN_DIST: 52,          // Closer than this = impact on player
  PERFECT_CENTER: 96,    // Ideal timed punch distance
  PERFECT_HALF: 22,      // [74..118] => PERFECT
  GOOD_MIN: 54,          // [54..74) or (118..146] => GOOD
  GOOD_MAX: 146,
  INPUT_BUFFER_SEC: 0.085,
});

export const PLAYER_CONFIG = Object.freeze({
  MAX_HP: 5,
  PUNCH_ACTIVE_SEC: 0.14,
  PUNCH_RECOVERY_SEC: 0.14,
  WHIFF_RECOVERY_SEC: 0.27,
  HIT_INVULN_SEC: 0.45,
});

export const TIMING_JUDGEMENT = Object.freeze({
  PERFECT: 'PERFECT',
  GOOD: 'GOOD',
  WHIFF: 'WHIFF',
  HAZARD_SHOCK: 'HAZARD_SHOCK',
});

export const SCORE_CONFIG = Object.freeze({
  PERFECT_MULTIPLIER: 1.5,
  GOOD_MULTIPLIER: 1.0,
  COMBO_STEP_BONUS: 15,
  MAX_COMBO_BONUS: 150,
  HP_CLEAR_BONUS: 120,
  TIME_CLEAR_BONUS_PER_SEC: 15,
});

export const STORAGE_KEY = 'robot_punch_g0110_save_v1';

export const PALETTE = Object.freeze({
  BG_TOP: '#101a20',
  BG_BOTTOM: '#18262b',
  GRID: '#29474a',
  RAIL: '#3a6260',
  CYAN: '#71e5d2',
  AMBER: '#f3c77a',
  MAGENTA: '#e98eb7',
  GREEN: '#8bd6ad',
  RED: '#f47e87',
  WHITE: '#edf4f3',
  MUTED: '#9aadb3',
});
