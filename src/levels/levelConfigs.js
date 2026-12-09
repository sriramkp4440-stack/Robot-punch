import {
  LANES,
  LEVEL_TIME_LIMIT_SEC,
  SCORE_CONFIG,
  TOTAL_LEVELS,
} from '../core/constants.js';
import { ENEMY_TYPES } from '../entities/enemy.js';

export const OBJECTIVE_TYPES = Object.freeze({
  QUOTA: 'quota',
  WAVES: 'waves',
  SURVIVAL: 'survival',
  BOSS: 'boss',
});

function buildWave(label, specs, nextWaveDelay = 0.85) {
  return {
    label,
    nextWaveDelay,
    entries: specs.map(([type, lane, delay = 0.9, speedMult = 1]) => ({
      type,
      lane,
      delay,
      speedMult,
    })),
  };
}

/**
 * Complete 15-level configuration for ROBOT PUNCH (Arcade G0110 Core).
 * Every level defines unique objectives, enemy mixes, hazards, and win/fail rules.
 */
export const LEVELS = Object.freeze([
  // LEVEL 1 – Basic Punch Tutorial
  {
    levelNumber: 1,
    name: 'Basic Punch Tutorial',
    shortName: 'TUTORIAL',
    description: 'Time your punches when bots enter the glowing strike bracket.',
    objectiveType: OBJECTIVE_TYPES.QUOTA,
    targetCount: 8,
    timeLimit: LEVEL_TIME_LIMIT_SEC,
    playerHp: 5,
    hazards: [],
    waves: [
      buildWave('TUTORIAL DRILL', [
        [ENEMY_TYPES.STANDARD, LANES.RIGHT, 0.7, 0.78],
        [ENEMY_TYPES.STANDARD, LANES.RIGHT, 1.45, 0.78],
        [ENEMY_TYPES.STANDARD, LANES.RIGHT, 1.35, 0.82],
        [ENEMY_TYPES.STANDARD, LANES.LEFT, 1.45, 0.8],
        [ENEMY_TYPES.STANDARD, LANES.LEFT, 1.3, 0.82],
        [ENEMY_TYPES.STANDARD, LANES.RIGHT, 1.25, 0.85],
        [ENEMY_TYPES.STANDARD, LANES.LEFT, 1.2, 0.85],
        [ENEMY_TYPES.STANDARD, LANES.RIGHT, 1.15, 0.88],
        [ENEMY_TYPES.STANDARD, LANES.LEFT, 1.15, 0.88],
      ]),
    ],
  },

  // LEVEL 2 – Arena Hazard Introduction
  {
    levelNumber: 2,
    name: 'Arena Hazard Introduction',
    shortName: 'ARC GATES',
    description: 'Avoid punching while the Arc Gate pulses red-magenta over the bracket.',
    objectiveType: OBJECTIVE_TYPES.QUOTA,
    targetCount: 10,
    timeLimit: LEVEL_TIME_LIMIT_SEC,
    playerHp: 5,
    hazards: [{ type: 'arcGate', lane: LANES.RIGHT, period: 3.4, activeDuration: 0.55, phaseOffset: 0.4 }],
    continuous: true,
    enemyPool: [ENEMY_TYPES.STANDARD],
    laneMode: 'alternate',
    spawnInterval: 1.35,
    minSpawnInterval: 1.05,
    speedMult: 0.92,
  },

  // LEVEL 3 – Increasing Robot Speed
  {
    levelNumber: 3,
    name: 'Increasing Robot Speed',
    shortName: 'SPRINT BOTS',
    description: 'High-speed Sprint Bots join the arena. React fast on both rails!',
    objectiveType: OBJECTIVE_TYPES.QUOTA,
    targetCount: 12,
    timeLimit: LEVEL_TIME_LIMIT_SEC,
    playerHp: 5,
    hazards: [{ type: 'arcGate', lane: LANES.LEFT, period: 3.6, activeDuration: 0.45, phaseOffset: 1.0 }],
    continuous: true,
    enemyPool: [ENEMY_TYPES.STANDARD, ENEMY_TYPES.SPRINT, ENEMY_TYPES.SPRINT],
    laneMode: 'alternate',
    spawnInterval: 1.22,
    minSpawnInterval: 0.88,
    speedMult: 1.0,
  },

  // LEVEL 4 – Multiple Robot Waves
  {
    levelNumber: 4,
    name: 'Multiple Robot Waves',
    shortName: '3 WAVES',
    description: 'Clear 3 escalating training robot waves in sequence.',
    objectiveType: OBJECTIVE_TYPES.WAVES,
    targetCount: 15,
    timeLimit: LEVEL_TIME_LIMIT_SEC,
    playerHp: 5,
    hazards: [{ type: 'arcGate', lane: LANES.RIGHT, period: 3.3, activeDuration: 0.45, phaseOffset: 0.2 }],
    waves: [
      buildWave('WAVE 1 // WARMUP', [
        [ENEMY_TYPES.STANDARD, LANES.RIGHT, 0.7, 1.0],
        [ENEMY_TYPES.STANDARD, LANES.LEFT, 1.1, 1.0],
        [ENEMY_TYPES.SPRINT, LANES.RIGHT, 1.05, 0.95],
        [ENEMY_TYPES.STANDARD, LANES.LEFT, 1.0, 1.0],
      ]),
      buildWave('WAVE 2 // CROSSFIRE', [
        [ENEMY_TYPES.SPRINT, LANES.LEFT, 0.75, 1.0],
        [ENEMY_TYPES.SPRINT, LANES.RIGHT, 0.95, 1.0],
        [ENEMY_TYPES.STANDARD, LANES.LEFT, 0.9, 1.05],
        [ENEMY_TYPES.SPRINT, LANES.RIGHT, 0.9, 1.02],
        [ENEMY_TYPES.SPRINT, LANES.LEFT, 0.85, 1.02],
      ]),
      buildWave('WAVE 3 // OVERLOAD', [
        [ENEMY_TYPES.SPRINT, LANES.RIGHT, 0.7, 1.06],
        [ENEMY_TYPES.SPRINT, LANES.LEFT, 0.82, 1.06],
        [ENEMY_TYPES.STANDARD, LANES.RIGHT, 0.85, 1.1],
        [ENEMY_TYPES.SPRINT, LANES.LEFT, 0.8, 1.08],
        [ENEMY_TYPES.SPRINT, LANES.RIGHT, 0.8, 1.08],
        [ENEMY_TYPES.SPRINT, LANES.LEFT, 0.78, 1.1],
      ]),
    ],
  },

  // LEVEL 5 – Different Robot Movement Patterns
  {
    levelNumber: 5,
    name: 'Different Robot Movement Patterns',
    shortName: 'HOP & FEINT',
    description: 'Watch Hopper lunges and Feint-Step baits before committing your punch.',
    objectiveType: OBJECTIVE_TYPES.QUOTA,
    targetCount: 14,
    timeLimit: LEVEL_TIME_LIMIT_SEC,
    playerHp: 5,
    hazards: [{ type: 'arcGate', lane: LANES.LEFT, period: 3.5, activeDuration: 0.45, phaseOffset: 0.6 }],
    continuous: true,
    enemyPool: [ENEMY_TYPES.HOPPER, ENEMY_TYPES.FEINT, ENEMY_TYPES.STANDARD, ENEMY_TYPES.HOPPER],
    laneMode: 'alternate',
    spawnInterval: 1.25,
    minSpawnInterval: 0.9,
    speedMult: 1.0,
  },

  // LEVEL 6 – Moving Arena Hazards
  {
    levelNumber: 6,
    name: 'Moving Arena Hazards',
    shortName: 'LASER SWEEP',
    description: 'Sweeping laser beams glide across the strike zones. Time the safe gap!',
    objectiveType: OBJECTIVE_TYPES.QUOTA,
    targetCount: 14,
    timeLimit: LEVEL_TIME_LIMIT_SEC,
    playerHp: 5,
    hazards: [{ type: 'laserSweeper', speed: 240, width: 26, startX: 140 }],
    continuous: true,
    enemyPool: [ENEMY_TYPES.STANDARD, ENEMY_TYPES.SPRINT, ENEMY_TYPES.STANDARD],
    laneMode: 'alternate',
    spawnInterval: 1.18,
    minSpawnInterval: 0.85,
    speedMult: 1.02,
  },

  // LEVEL 7 – Combined Challenges
  {
    levelNumber: 7,
    name: 'Combined Challenges',
    shortName: 'COMBINED',
    description: 'Fast Sprint & Hopper bots alongside Arc Gates and Laser Sweepers.',
    objectiveType: OBJECTIVE_TYPES.QUOTA,
    targetCount: 16,
    timeLimit: LEVEL_TIME_LIMIT_SEC,
    playerHp: 5,
    hazards: [
      { type: 'arcGate', lane: LANES.RIGHT, period: 3.2, activeDuration: 0.42, phaseOffset: 0.3 },
      { type: 'laserSweeper', speed: 250, width: 26, startX: 820 },
    ],
    continuous: true,
    enemyPool: [ENEMY_TYPES.SPRINT, ENEMY_TYPES.HOPPER, ENEMY_TYPES.FEINT],
    laneMode: 'alternate',
    spawnInterval: 1.12,
    minSpawnInterval: 0.8,
    speedMult: 1.03,
  },

  // LEVEL 8 – Multiple Enemy Types
  {
    levelNumber: 8,
    name: 'Multiple Enemy Types',
    shortName: 'MULTI-CLASS',
    description: 'Heavy Armored bots take 2 hits; Visor bots block punches until shields open!',
    objectiveType: OBJECTIVE_TYPES.QUOTA,
    targetCount: 16,
    timeLimit: LEVEL_TIME_LIMIT_SEC,
    playerHp: 5,
    hazards: [{ type: 'arcGate', lane: LANES.LEFT, period: 3.4, activeDuration: 0.44, phaseOffset: 0.8 }],
    continuous: true,
    enemyPool: [
      ENEMY_TYPES.HEAVY,
      ENEMY_TYPES.VISOR,
      ENEMY_TYPES.SPRINT,
      ENEMY_TYPES.STANDARD,
    ],
    laneMode: 'alternate',
    spawnInterval: 1.15,
    minSpawnInterval: 0.84,
    speedMult: 1.02,
  },

  // LEVEL 9 – Time Challenge
  {
    levelNumber: 9,
    name: 'Time Challenge',
    shortName: 'TIME ATTACK',
    description: 'Smash 22 bots before the 3-minute countdown expires!',
    objectiveType: OBJECTIVE_TYPES.QUOTA,
    targetCount: 22,
    timeLimit: LEVEL_TIME_LIMIT_SEC,
    playerHp: 5,
    hazards: [{ type: 'arcGate', lane: LANES.RIGHT, period: 3.1, activeDuration: 0.4, phaseOffset: 0.5 }],
    continuous: true,
    enemyPool: [ENEMY_TYPES.SPRINT, ENEMY_TYPES.STANDARD, ENEMY_TYPES.HOPPER],
    laneMode: 'alternate',
    spawnInterval: 0.82,
    minSpawnInterval: 0.58,
    speedMult: 1.08,
  },

  // LEVEL 10 – Complex Enemy Patterns
  {
    levelNumber: 10,
    name: 'Complex Enemy Patterns',
    shortName: 'TACTICAL OPS',
    description: 'Synchronized multi-type formations with moving arena hazards.',
    objectiveType: OBJECTIVE_TYPES.WAVES,
    targetCount: 18,
    timeLimit: LEVEL_TIME_LIMIT_SEC,
    playerHp: 5,
    hazards: [
      { type: 'laserSweeper', speed: 255, width: 26, startX: 120 },
      { type: 'arcGate', lane: LANES.LEFT, period: 3.2, activeDuration: 0.42, phaseOffset: 0.4 },
    ],
    waves: [
      buildWave('PATTERN 1 // HEAVY SHIELD', [
        [ENEMY_TYPES.HEAVY, LANES.RIGHT, 0.7, 1.05],
        [ENEMY_TYPES.VISOR, LANES.LEFT, 1.0, 1.05],
        [ENEMY_TYPES.SPRINT, LANES.RIGHT, 0.85, 1.08],
        [ENEMY_TYPES.FEINT, LANES.LEFT, 0.95, 1.05],
        [ENEMY_TYPES.VISOR, LANES.RIGHT, 0.9, 1.05],
        [ENEMY_TYPES.HEAVY, LANES.LEFT, 0.95, 1.05],
      ]),
      buildWave('PATTERN 2 // PINCH LUNGE', [
        [ENEMY_TYPES.HOPPER, LANES.LEFT, 0.75, 1.08],
        [ENEMY_TYPES.SPRINT, LANES.RIGHT, 0.75, 1.1],
        [ENEMY_TYPES.VISOR, LANES.LEFT, 0.9, 1.08],
        [ENEMY_TYPES.FEINT, LANES.RIGHT, 0.85, 1.08],
        [ENEMY_TYPES.HEAVY, LANES.RIGHT, 0.95, 1.08],
        [ENEMY_TYPES.SPRINT, LANES.LEFT, 0.8, 1.12],
      ]),
      buildWave('PATTERN 3 // GAUNTLET', [
        [ENEMY_TYPES.VISOR, LANES.RIGHT, 0.7, 1.1],
        [ENEMY_TYPES.HEAVY, LANES.LEFT, 0.85, 1.1],
        [ENEMY_TYPES.SPRINT, LANES.RIGHT, 0.8, 1.12],
        [ENEMY_TYPES.HOPPER, LANES.LEFT, 0.85, 1.1],
        [ENEMY_TYPES.FEINT, LANES.RIGHT, 0.8, 1.1],
        [ENEMY_TYPES.HEAVY, LANES.LEFT, 0.9, 1.1],
      ]),
    ],
  },

  // LEVEL 11 – Continuous Robot Waves
  {
    levelNumber: 11,
    name: 'Continuous Robot Waves',
    shortName: '5 RAPID WAVES',
    description: 'Endure 5 back-to-back high-tempo waves with minimal recovery.',
    objectiveType: OBJECTIVE_TYPES.WAVES,
    targetCount: 24,
    timeLimit: LEVEL_TIME_LIMIT_SEC,
    playerHp: 5,
    hazards: [{ type: 'arcGate', lane: LANES.RIGHT, period: 3.0, activeDuration: 0.42, phaseOffset: 0.3 }],
    waves: [
      buildWave('WAVE 1 / 5', [
        [ENEMY_TYPES.SPRINT, LANES.RIGHT, 0.65, 1.08],
        [ENEMY_TYPES.SPRINT, LANES.LEFT, 0.78, 1.08],
        [ENEMY_TYPES.HOPPER, LANES.RIGHT, 0.82, 1.08],
        [ENEMY_TYPES.STANDARD, LANES.LEFT, 0.75, 1.12],
      ], 0.45),
      buildWave('WAVE 2 / 5', [
        [ENEMY_TYPES.FEINT, LANES.LEFT, 0.65, 1.1],
        [ENEMY_TYPES.VISOR, LANES.RIGHT, 0.8, 1.08],
        [ENEMY_TYPES.SPRINT, LANES.LEFT, 0.75, 1.12],
        [ENEMY_TYPES.HEAVY, LANES.RIGHT, 0.85, 1.08],
        [ENEMY_TYPES.SPRINT, LANES.LEFT, 0.75, 1.12],
      ], 0.45),
      buildWave('WAVE 3 / 5', [
        [ENEMY_TYPES.HOPPER, LANES.RIGHT, 0.65, 1.12],
        [ENEMY_TYPES.HOPPER, LANES.LEFT, 0.75, 1.12],
        [ENEMY_TYPES.SPRINT, LANES.RIGHT, 0.72, 1.14],
        [ENEMY_TYPES.FEINT, LANES.LEFT, 0.8, 1.12],
        [ENEMY_TYPES.VISOR, LANES.RIGHT, 0.82, 1.1],
      ], 0.45),
      buildWave('WAVE 4 / 5', [
        [ENEMY_TYPES.HEAVY, LANES.LEFT, 0.65, 1.1],
        [ENEMY_TYPES.SPRINT, LANES.RIGHT, 0.72, 1.15],
        [ENEMY_TYPES.VISOR, LANES.LEFT, 0.82, 1.12],
        [ENEMY_TYPES.SPRINT, LANES.RIGHT, 0.72, 1.15],
        [ENEMY_TYPES.FEINT, LANES.LEFT, 0.78, 1.12],
      ], 0.45),
      buildWave('WAVE 5 / 5', [
        [ENEMY_TYPES.SPRINT, LANES.RIGHT, 0.6, 1.16],
        [ENEMY_TYPES.SPRINT, LANES.LEFT, 0.68, 1.16],
        [ENEMY_TYPES.HEAVY, LANES.RIGHT, 0.8, 1.12],
        [ENEMY_TYPES.HOPPER, LANES.LEFT, 0.75, 1.14],
        [ENEMY_TYPES.SPRINT, LANES.RIGHT, 0.7, 1.18],
      ], 0.45),
    ],
  },

  // LEVEL 12 – Advanced Hazard Challenge
  {
    levelNumber: 12,
    name: 'Advanced Hazard Challenge',
    shortName: 'HAZARD MATRIX',
    description: 'Dual Sweeping Lasers and Floor Shock Coils demand surgical punch timing.',
    objectiveType: OBJECTIVE_TYPES.QUOTA,
    targetCount: 18,
    timeLimit: LEVEL_TIME_LIMIT_SEC,
    playerHp: 5,
    hazards: [
      { type: 'laserSweeper', speed: 270, width: 24, startX: 100 },
      { type: 'laserSweeper', speed: -270, width: 24, startX: 860 },
      { type: 'floorCoil', period: 3.6, activeDuration: 0.38, phaseOffset: 1.1 },
    ],
    continuous: true,
    enemyPool: [ENEMY_TYPES.SPRINT, ENEMY_TYPES.VISOR, ENEMY_TYPES.HOPPER, ENEMY_TYPES.FEINT],
    laneMode: 'alternate',
    spawnInterval: 1.02,
    minSpawnInterval: 0.74,
    speedMult: 1.0,
  },

  // LEVEL 13 – Advanced Enemy Challenge
  {
    levelNumber: 13,
    name: 'Advanced Enemy Challenge',
    shortName: 'PHASE ELITES',
    description: 'Phase-Blink bots teleport closer mid-approach alongside elite squads.',
    objectiveType: OBJECTIVE_TYPES.WAVES,
    targetCount: 20,
    timeLimit: LEVEL_TIME_LIMIT_SEC,
    playerHp: 5,
    hazards: [{ type: 'laserSweeper', speed: 265, width: 26, startX: 160 }],
    waves: [
      buildWave('ELITE 1 // BLINK', [
        [ENEMY_TYPES.PHASE, LANES.RIGHT, 0.7, 1.05],
        [ENEMY_TYPES.PHASE, LANES.LEFT, 0.95, 1.05],
        [ENEMY_TYPES.SPRINT, LANES.RIGHT, 0.85, 1.14],
        [ENEMY_TYPES.VISOR, LANES.LEFT, 0.9, 1.1],
        [ENEMY_TYPES.PHASE, LANES.RIGHT, 0.9, 1.08],
      ]),
      buildWave('ELITE 2 // ARMOR BLINK', [
        [ENEMY_TYPES.HEAVY, LANES.LEFT, 0.7, 1.1],
        [ENEMY_TYPES.PHASE, LANES.RIGHT, 0.85, 1.1],
        [ENEMY_TYPES.FEINT, LANES.LEFT, 0.85, 1.12],
        [ENEMY_TYPES.PHASE, LANES.RIGHT, 0.82, 1.1],
        [ENEMY_TYPES.HEAVY, LANES.LEFT, 0.9, 1.1],
      ]),
      buildWave('ELITE 3 // SURGE', [
        [ENEMY_TYPES.PHASE, LANES.LEFT, 0.68, 1.12],
        [ENEMY_TYPES.SPRINT, LANES.RIGHT, 0.72, 1.16],
        [ENEMY_TYPES.HOPPER, LANES.LEFT, 0.78, 1.14],
        [ENEMY_TYPES.VISOR, LANES.RIGHT, 0.82, 1.12],
        [ENEMY_TYPES.PHASE, LANES.LEFT, 0.78, 1.14],
      ]),
      buildWave('ELITE 4 // APEX', [
        [ENEMY_TYPES.PHASE, LANES.RIGHT, 0.65, 1.14],
        [ENEMY_TYPES.PHASE, LANES.LEFT, 0.74, 1.14],
        [ENEMY_TYPES.HEAVY, LANES.RIGHT, 0.8, 1.12],
        [ENEMY_TYPES.VISOR, LANES.LEFT, 0.82, 1.14],
        [ENEMY_TYPES.SPRINT, LANES.RIGHT, 0.7, 1.18],
      ]),
    ],
  },

  // LEVEL 14 – Survival Challenge
  {
    levelNumber: 14,
    name: 'Survival Challenge',
    shortName: 'SURVIVAL 3M',
    description: 'Survive 3 relentless minutes against every robot class and hazard!',
    objectiveType: OBJECTIVE_TYPES.SURVIVAL,
    targetCount: 0,
    timeLimit: LEVEL_TIME_LIMIT_SEC,
    playerHp: 5,
    hazards: [
      { type: 'arcGate', lane: LANES.LEFT, period: 3.2, activeDuration: 0.4, phaseOffset: 0.4 },
      { type: 'laserSweeper', speed: 270, width: 24, startX: 780 },
    ],
    continuous: true,
    enemyPool: [
      ENEMY_TYPES.SPRINT,
      ENEMY_TYPES.PHASE,
      ENEMY_TYPES.HOPPER,
      ENEMY_TYPES.VISOR,
      ENEMY_TYPES.FEINT,
      ENEMY_TYPES.HEAVY,
    ],
    laneMode: 'alternate',
    spawnInterval: 0.95,
    minSpawnInterval: 0.65,
    speedMult: 1.08,
  },

  // LEVEL 15 – FINAL BOSS CHALLENGE
  {
    levelNumber: 15,
    name: 'FINAL BOSS: G0110-OMEGA',
    shortName: 'FINAL BOSS',
    description: 'Counter G0110-OMEGA rail charges across 3 phases and shatter its core!',
    objectiveType: OBJECTIVE_TYPES.BOSS,
    targetCount: 1,
    bossHp: 12,
    timeLimit: LEVEL_TIME_LIMIT_SEC,
    playerHp: 6,
    hazards: [
      { type: 'arcGate', lane: LANES.RIGHT, period: 3.8, activeDuration: 0.42, phaseOffset: 0.8 },
    ],
    waves: [],
  },
]);

export function getLevelConfig(levelNumber) {
  if (!Number.isInteger(levelNumber) || levelNumber < 1 || levelNumber > TOTAL_LEVELS) {
    return null;
  }
  return LEVELS[levelNumber - 1];
}

export function calculateCompletionBonus(run, levelConfig) {
  const hpBonus = Math.max(0, run.hp) * SCORE_CONFIG.HP_CLEAR_BONUS;
  const timeBonus =
    levelConfig?.objectiveType === OBJECTIVE_TYPES.SURVIVAL
      ? 400
      : Math.max(0, Math.round(run.timeRemaining)) * SCORE_CONFIG.TIME_CLEAR_BONUS_PER_SEC;
  return hpBonus + timeBonus;
}
