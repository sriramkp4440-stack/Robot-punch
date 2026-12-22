import test from 'node:test';
import assert from 'node:assert/strict';

import { AudioManager } from '../src/audio/audioManager.js';
import { BackgroundMusicManager } from '../src/audio/backgroundMusicManager.js';
import { getTrackIdForLevel } from '../src/audio/bgmConfig.js';
import { ProgressionStore, createMemoryStorage } from '../src/core/storage.js';

function createMockAudioFactory({ failFirstPlay = false } = {}) {
  const instances = [];
  let shouldRejectPlay = failFirstPlay;

  const factory = () => {
    const el = {
      src: '',
      loop: false,
      preload: '',
      volume: 1,
      currentTime: 0,
      paused: true,
      playCalls: 0,
      pauseCalls: 0,
      listeners: {},
      canPlayType: (mime) => (mime === 'audio/mpeg' || mime === 'audio/ogg' || mime === 'audio/wav' ? 'probably' : ''),
      addEventListener(type, fn) {
        this.listeners[type] = fn;
      },
      async play() {
        this.playCalls += 1;
        if (shouldRejectPlay) {
          shouldRejectPlay = false;
          throw new Error('Autoplay blocked');
        }
        this.paused = false;
      },
      pause() {
        this.pauseCalls += 1;
        this.paused = true;
      },
    };
    instances.push(el);
    return el;
  };

  return { factory, instances };
}

test('Exact 15-level custom BGM rotation maps levels 1..15 to bgm1, bgm2, bgm3', () => {
  const expected = [
    'bgm1', 'bgm2', 'bgm3',
    'bgm1', 'bgm2', 'bgm3',
    'bgm1', 'bgm2', 'bgm3',
    'bgm1', 'bgm2', 'bgm3',
    'bgm1', 'bgm2', 'bgm3',
  ];
  for (let lvl = 1; lvl <= 15; lvl++) {
    assert.equal(getTrackIdForLevel(lvl), expected[lvl - 1], `Level ${lvl} mapping`);
  }
  assert.equal(getTrackIdForLevel(0), null);
  assert.equal(getTrackIdForLevel(16), null);
});

test('BackgroundMusicManager rotates cleanly across all 15 levels without overlapping tracks', async () => {
  const store = new ProgressionStore(createMemoryStorage());
  const { factory, instances } = createMockAudioFactory();
  const bgm = new BackgroundMusicManager({ store, createAudio: factory, fadeDurationMs: 0 });

  bgm.setCustomTrackSource('bgm1', 'blob:track1', 'movie1.mp3');
  bgm.setCustomTrackSource('bgm2', 'blob:track2', 'movie2.ogg');
  bgm.setCustomTrackSource('bgm3', 'blob:track3', 'movie3.wav');

  for (let lvl = 1; lvl <= 15; lvl++) {
    const ok = await bgm.playForLevel(lvl);
    assert.equal(ok, true, `Level ${lvl} should play`);
    assert.equal(bgm.activeTrackId, `bgm${((lvl - 1) % 3) + 1}`);

    // Verify single active playing track invariant
    const playingNow = instances.filter((a) => !a.paused);
    assert.equal(playingNow.length, 1, `Exactly 1 track should be playing at Level ${lvl}`);
    assert.equal(playingNow[0].loop, true);
    assert.equal(playingNow[0].src, `blob:track${((lvl - 1) % 3) + 1}`);
  }

  // Calling playForLevel again while same track is playing must not restart it
  const current = bgm.activeAudio;
  const playCountBefore = current.playCalls;
  await bgm.playForLevel(15);
  assert.equal(bgm.activeAudio, current);
  assert.equal(current.playCalls, playCountBefore);
});

test('BackgroundMusicManager starts preloaded BGM synchronously within the first interaction', async () => {
  const store = new ProgressionStore(createMemoryStorage());
  const { factory, instances } = createMockAudioFactory();
  const bgm = new BackgroundMusicManager({ store, createAudio: factory, fadeDurationMs: 0 });

  bgm.setCustomTrackSource('bgm1', 'blob:track1', 'movie1.mp3');

  const playPromise = bgm.playForLevel(1);
  assert.equal(instances.length, 1);
  assert.equal(instances[0].playCalls, 1, 'play() must run before any async source resolution');

  assert.equal(await playPromise, true);
  assert.equal(bgm.isPlaying, true);
});

test('BackgroundMusicManager pauses and resumes from the exact playback position', async () => {
  const store = new ProgressionStore(createMemoryStorage());
  const { factory } = createMockAudioFactory();
  const bgm = new BackgroundMusicManager({ store, createAudio: factory, fadeDurationMs: 0 });

  bgm.setCustomTrackSource('bgm1', 'blob:track1', 'movie1.mp3');
  await bgm.playForLevel(1);

  bgm.activeAudio.currentTime = 42.5;
  await bgm.pause();
  assert.equal(bgm.activeAudio.paused, true);
  assert.equal(bgm.activeAudio.currentTime, 42.5);

  await bgm.resume();
  assert.equal(bgm.activeAudio.paused, false);
  assert.equal(bgm.activeAudio.currentTime, 42.5);
});

test('BackgroundMusicManager controls remain completely independent from SFX settings', async () => {
  const store = new ProgressionStore(createMemoryStorage());
  const sfx = new AudioManager({ store });
  const { factory } = createMockAudioFactory();
  const bgm = new BackgroundMusicManager({ store, createAudio: factory, fadeDurationMs: 0 });

  bgm.setCustomTrackSource('bgm2', 'blob:track2', 'movie2.mp3');
  await bgm.playForLevel(2);

  // Changing BGM volume, muting BGM, and disabling BGM must never alter SFX
  bgm.setVolume(0.2);
  assert.equal(sfx.getSfxVolume(), 0.75);
  assert.equal(bgm.toggleMute(), true);
  assert.equal(sfx.isMuted(), false);
  assert.equal(sfx.areEffectsEnabled(), true);
  assert.equal(bgm.activeAudio.volume, 0);

  assert.equal(bgm.setEnabled(false), false);
  assert.equal(sfx.areEffectsEnabled(), true);
  assert.equal(sfx.isMuted(), false);
});

test('BackgroundMusicManager does not substitute default audio when missing and retries after autoplay unlock', async () => {
  const store = new ProgressionStore(createMemoryStorage());
  const { factory } = createMockAudioFactory({ failFirstPlay: true });
  const bgm = new BackgroundMusicManager({ store, createAudio: factory, fadeDurationMs: 0 });

  // No file supplied for bgm1 -> stays silent (never plays default music)
  const missingResult = await bgm.playForLevel(1);
  assert.equal(missingResult, false);
  assert.equal(bgm.isPlaying, false);

  // Supply custom track, first play blocked by autoplay -> resumes cleanly on unlock()
  bgm.setCustomTrackSource('bgm1', 'blob:track1', 'movie1.mp3');
  const blockedPlay = await bgm.playForLevel(1);
  assert.equal(blockedPlay, false);
  assert.ok(bgm.pendingTrackRequest);

  bgm.unlock();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(bgm.isPlaying, true);
  assert.equal(bgm.activeAudio.paused, false);
});

test('BackgroundMusicManager transitions synchronously across levels without losing mobile user gesture', async () => {
  const store = new ProgressionStore(createMemoryStorage());
  const { factory, instances } = createMockAudioFactory();
  const bgm = new BackgroundMusicManager({ store, createAudio: factory, fadeDurationMs: 280 });

  bgm.setCustomTrackSource('bgm1', 'blob:track1', 'movie1.mp3');
  bgm.setCustomTrackSource('bgm2', 'blob:track2', 'movie2.mp3');

  await bgm.playForLevel(1);
  assert.equal(instances[0].playsInline, true);

  const transitionPromise = bgm.playForLevel(2);
  assert.equal(instances.length, 2, 'New level audio element must be created synchronously');
  assert.equal(instances[0].paused, true, 'Previous level track stops synchronously without overlap');
  assert.equal(instances[1].playCalls, 1, 'play() must execute synchronously inside user gesture');

  await transitionPromise;
  await bgm.stop(false);
});

test('AudioManager plays silent unlock buffer for iOS/mobile WebView compatibility', () => {
  const originalWindow = globalThis.window;
  let bufferStarted = false;
  let resumed = false;

  globalThis.window = {
    AudioContext: class MockAudioContext {
      constructor() {
        this.state = 'suspended';
        this.sampleRate = 44100;
        this.currentTime = 0;
        this.destination = {};
      }
      createGain() {
        return { gain: { value: 1, setTargetAtTime() {} }, connect() {} };
      }
      createBuffer() {
        return { getChannelData: () => new Float32Array(1) };
      }
      createBufferSource() {
        return {
          buffer: null,
          connect() {},
          start() {
            bufferStarted = true;
          },
        };
      }
      resume() {
        resumed = true;
        this.state = 'running';
        return Promise.resolve();
      }
    },
  };

  try {
    const audio = new AudioManager({ store: new ProgressionStore(createMemoryStorage()) });
    assert.equal(audio.unlock(), true);
    assert.equal(resumed, true);
    assert.equal(bufferStarted, true);
    assert.equal(audio.unlocked, true);
  } finally {
    globalThis.window = originalWindow;
  }
});

test('BackgroundMusicManager avoids duplicate play() during unlock, clears activeLevel on stop, and falls back when HEAD is 405', async () => {
  const store = new ProgressionStore(createMemoryStorage());
  const { factory, instances } = createMockAudioFactory();
  const bgm = new BackgroundMusicManager({ store, createAudio: factory, fadeDurationMs: 0 });

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    if (init.method === 'HEAD') {
      return { ok: false, status: 405 };
    }
    return {
      ok: String(url).includes('11%20bgm.mpeg'),
      status: String(url).includes('11%20bgm.mpeg') ? 206 : 404,
      body: { cancel: () => Promise.resolve() },
    };
  };

  try {
    const playPromise = bgm.playForLevel(1);
    await new Promise((r) => setTimeout(r, 0));
    bgm.unlock();
    assert.equal(await playPromise, true);
    const active = instances.find((a) => !a.paused);
    assert.ok(active);
    assert.equal(active.playCalls, 1, 'unlock() must not trigger a duplicate play() call');

    await bgm.stop(false);
    assert.equal(bgm.activeLevel, null);
    bgm.unlock();
    assert.equal(instances.filter((a) => !a.paused).length, 0, 'unlock() after stop() must not restart BGM');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
