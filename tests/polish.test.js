import test from 'node:test';
import assert from 'node:assert/strict';

import { AudioManager } from '../src/audio/audioManager.js';
import { ProgressionStore, createMemoryStorage } from '../src/core/storage.js';
import { ParticleSystem } from '../src/systems/particleSystem.js';

test('ParticleSystem caps particles, updates shockwave rings, and decays screen shake', () => {
  const vfx = new ParticleSystem();
  for (let i = 0; i < 20; i++) {
    vfx.burst(400, 300, { count: 12, ring: true });
  }
  assert.ok(vfx.particles.length <= 140);
  assert.equal(vfx.rings.length, 20);

  vfx.addShake(10);
  vfx.update(0.2);
  assert.ok(vfx.shakeIntensity < 10);

  vfx.update(0.5);
  assert.equal(vfx.particles.length, 0);
  assert.equal(vfx.rings.length, 0);
  assert.equal(vfx.shakeIntensity, 0);
});

test('AudioManager handles headless/non-browser environments and mute toggle safely', () => {
  const store = new ProgressionStore(createMemoryStorage());
  const audio = new AudioManager({ store });

  assert.equal(audio.isMuted(), false);
  assert.equal(audio.getBgmVolume(), 0.45);
  audio.setIntensity('boss');
  assert.equal(audio.bgmIntensity, 'boss');
  audio.setIntensity('invalid');
  assert.equal(audio.bgmIntensity, 'heroic');
  assert.equal(audio.toggleMute(), true);
  assert.equal(audio.isMuted(), true);

  // Calling SFX & BGM methods without window/AudioContext must not throw
  audio.playUiClick();
  audio.playPunchWhoosh();
  audio.playHit(true);
  audio.playDefeat();
  audio.playLevelComplete();
  audio.playGameOver();
  audio.startBGM();
  audio.stopBGM();
});
