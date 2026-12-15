import test from 'node:test';
import assert from 'node:assert/strict';

import { LANES } from '../src/core/constants.js';
import { InputManager } from '../src/core/inputManager.js';

function createMockTarget() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type, event) {
      for (const fn of listeners.get(type) || []) {
        fn(event);
      }
    },
  };
}

test('InputManager handles keyboard punches, pause, restart, and cleans up listeners', () => {
  const target = createMockTarget();
  const calls = [];
  const input = new InputManager({
    target,
    onPunch: (lane) => calls.push(['punch', lane]),
    onSmartPunch: () => calls.push(['smart']),
    onPause: () => calls.push(['pause']),
    onRestart: () => calls.push(['restart']),
  });

  const noop = () => {};
  target.dispatch('keydown', { code: 'ArrowLeft', repeat: false, preventDefault: noop });
  target.dispatch('keydown', { code: 'KeyD', repeat: false, preventDefault: noop });
  target.dispatch('keydown', { code: 'Space', repeat: false, preventDefault: noop });
  target.dispatch('keydown', { code: 'KeyP', repeat: false, preventDefault: noop });
  target.dispatch('keydown', { code: 'KeyR', repeat: false, preventDefault: noop });
  // Held-key repeat should be ignored
  target.dispatch('keydown', { code: 'KeyA', repeat: true, preventDefault: noop });

  assert.deepEqual(calls, [
    ['punch', LANES.LEFT],
    ['punch', LANES.RIGHT],
    ['smart'],
    ['pause'],
    ['restart'],
  ]);

  input.destroy();
  assert.equal(target.listeners.get('keydown').size, 0);
});

test('InputManager binds touch buttons and left/right canvas taps cleanly', () => {
  const target = createMockTarget();
  target.PointerEvent = function PointerEvent() {};
  const canvas = createMockTarget();
  canvas.getBoundingClientRect = () => ({ left: 0, width: 800 });

  const punches = [];
  const input = new InputManager({
    target,
    onPunch: (lane) => punches.push(lane),
  });

  const leftBtn = createMockTarget();
  input.bindTouchButton(leftBtn, LANES.LEFT);
  input.bindCanvasTap(canvas);

  leftBtn.dispatch('pointerdown', { preventDefault: () => {} });
  canvas.dispatch('pointerdown', { clientX: 600, preventDefault: () => {} });
  canvas.dispatch('pointerdown', { clientX: 150, preventDefault: () => {} });

  assert.deepEqual(punches, [LANES.LEFT, LANES.RIGHT, LANES.LEFT]);

  input.destroy();
  assert.equal(leftBtn.listeners.get('pointerdown').size, 0);
  assert.equal(canvas.listeners.get('pointerdown').size, 0);
});

test('InputManager uses touchstart fallbacks when Pointer Events are unavailable', () => {
  const target = createMockTarget();
  const canvas = createMockTarget();
  canvas.getBoundingClientRect = () => ({ left: 0, width: 800 });

  const punches = [];
  const input = new InputManager({
    target,
    onPunch: (lane) => punches.push(lane),
  });

  const leftBtn = createMockTarget();
  input.bindTouchButton(leftBtn, LANES.LEFT);
  input.bindCanvasTap(canvas);

  leftBtn.dispatch('touchstart', { preventDefault: () => {} });
  canvas.dispatch('touchstart', {
    touches: [{ clientX: 600 }],
    preventDefault: () => {},
  });
  canvas.dispatch('touchstart', {
    touches: [{ clientX: 150 }],
    preventDefault: () => {},
  });

  assert.deepEqual(punches, [LANES.LEFT, LANES.RIGHT, LANES.LEFT]);

  input.destroy();
  assert.equal(leftBtn.listeners.get('touchstart').size, 0);
  assert.equal(canvas.listeners.get('touchstart').size, 0);
});
