import { TOTAL_LEVELS } from '../core/constants.js';

export const BGM_SLOT_IDS = Object.freeze(['bgm1', 'bgm2', 'bgm3']);

export const SUPPORTED_AUDIO_FORMATS = Object.freeze([
  { ext: 'mp3', mime: 'audio/mpeg' },
  { ext: 'mpeg', mime: 'audio/mpeg' },
  { ext: 'ogg', mime: 'audio/ogg' },
  { ext: 'wav', mime: 'audio/wav' },
]);

export const BGM_TRACKS = Object.freeze({
  bgm1: Object.freeze({
    id: 'bgm1',
    label: 'BGM 1',
    basePath: './assets/audio/bgm1',
    configuredSources: Object.freeze([
      { url: './assets/audio/11%20bgm.mpeg', mime: 'audio/mpeg', label: '11 bgm.mpeg' },
    ]),
    levels: Object.freeze([1, 4, 7, 10, 13]),
  }),
  bgm2: Object.freeze({
    id: 'bgm2',
    label: 'BGM 2',
    basePath: './assets/audio/bgm2',
    configuredSources: Object.freeze([
      { url: './assets/audio/Animal%20bgm.mpeg', mime: 'audio/mpeg', label: 'Animal bgm.mpeg' },
    ]),
    levels: Object.freeze([2, 5, 8, 11, 14]),
  }),
  bgm3: Object.freeze({
    id: 'bgm3',
    label: 'BGM 3',
    basePath: './assets/audio/bgm3',
    configuredSources: Object.freeze([
      { url: './assets/audio/Marco%20bgm.mpeg', mime: 'audio/mpeg', label: 'Marco bgm.mpeg' },
    ]),
    levels: Object.freeze([3, 6, 9, 12, 15]),
  }),
});

/**
 * Maps any level [1..15] to its rotating BGM slot:
 * - Levels 1, 4, 7, 10, 13 -> bgm1
 * - Levels 2, 5, 8, 11, 14 -> bgm2
 * - Levels 3, 6, 9, 12, 15 -> bgm3
 */
export function getTrackIdForLevel(levelNumber) {
  if (!Number.isInteger(levelNumber) || levelNumber < 1 || levelNumber > TOTAL_LEVELS) {
    return null;
  }
  const slotIndex = (levelNumber - 1) % BGM_SLOT_IDS.length;
  return BGM_SLOT_IDS[slotIndex];
}

export function getTrackConfig(trackId) {
  return BGM_TRACKS[trackId] || null;
}
