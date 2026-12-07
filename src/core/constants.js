/**
 * Core game constants for ROBOT PUNCH (Arcade G0110 Core).
 * Shared across simulation engine, renderer, UI, and automated tests.
 */

export const GAME_TITLE = 'ROBOT PUNCH';
export const GAME_SUBTITLE = 'ARCADE G0110 CORE';
export const TOTAL_LEVELS = 15;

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
  BG_TOP: '#070b18',
  BG_BOTTOM: '#111936',
  GRID: '#1c2b59',
  RAIL: '#2b3e78',
  CYAN: '#00e5ff',
  AMBER: '#ffb300',
  MAGENTA: '#ff2e93',
  GREEN: '#2ee59d',
  RED: '#ff4757',
  WHITE: '#f4f7ff',
  MUTED: '#8c9bc4',
});
