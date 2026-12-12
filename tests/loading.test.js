import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { LoadingScreenController } from '../src/ui/loadingScreen.js';

function createMockElement() {
  const classes = new Set(['active']);
  const attrs = {};
  return {
    style: {},
    textContent: '',
    classList: {
      add: (...names) => names.forEach((n) => classes.add(n)),
      remove: (...names) => names.forEach((n) => classes.delete(n)),
      contains: (n) => classes.has(n),
    },
    setAttribute: (k, v) => {
      attrs[k] = v;
    },
    getAttribute: (k) => attrs[k],
  };
}

test('LoadingScreenController tracks real task progress from 0% to 100% and hides cleanly', async () => {
  const screenEl = createMockElement();
  const barFillEl = createMockElement();
  const percentEl = createMockElement();
  const statusEl = createMockElement();

  const controller = new LoadingScreenController({
    screenEl,
    barFillEl,
    percentEl,
    statusEl,
    minDurationMs: 0,
    completionDelayMs: 0,
    fadeOutMs: 0,
  });

  const observedPercents = [];
  const tasks = [
    {
      label: 'STEP 1',
      run: async () => {
        observedPercents.push(percentEl.textContent);
      },
    },
    {
      label: 'STEP 2',
      run: async () => {
        observedPercents.push(percentEl.textContent);
      },
    },
    {
      label: 'STEP 3',
      run: async () => {
        observedPercents.push(percentEl.textContent);
      },
    },
    {
      label: 'STEP 4',
      run: async () => {
        observedPercents.push(percentEl.textContent);
      },
    },
  ];

  await controller.run(tasks);

  assert.deepEqual(observedPercents, ['0%', '25%', '50%', '75%']);
  assert.equal(percentEl.textContent, '100%');
  assert.equal(barFillEl.style.width, '100%');
  assert.equal(statusEl.textContent, 'SYSTEM READY');
  assert.equal(screenEl.classList.contains('active'), false);
  assert.equal(screenEl.getAttribute('aria-hidden'), 'true');
});

test('LoadingScreenController recovers gracefully when a non-fatal asset task rejects', async () => {
  const screenEl = createMockElement();
  const barFillEl = createMockElement();
  const percentEl = createMockElement();
  const statusEl = createMockElement();

  const controller = new LoadingScreenController({
    screenEl,
    barFillEl,
    percentEl,
    statusEl,
    minDurationMs: 0,
    completionDelayMs: 0,
    fadeOutMs: 0,
  });

  await controller.run([
    { label: 'OK TASK', run: async () => {} },
    {
      label: 'FAILING TASK',
      run: async () => {
        throw new Error('Asset error');
      },
    },
  ]);

  assert.equal(percentEl.textContent, '100%');
  assert.equal(screenEl.classList.contains('active'), false);
});

test('LoadingScreenController paces fast loads smoothly across minDurationMs', async () => {
  const screenEl = createMockElement();
  const barFillEl = createMockElement();
  const percentEl = createMockElement();
  const statusEl = createMockElement();

  const controller = new LoadingScreenController({
    screenEl,
    barFillEl,
    percentEl,
    statusEl,
    minDurationMs: 180,
    completionDelayMs: 0,
    fadeOutMs: 0,
  });

  const t0 = Date.now();
  await controller.run([
    { label: 'A', run: async () => {} },
    { label: 'B', run: async () => {} },
  ]);
  const elapsed = Date.now() - t0;

  assert.ok(elapsed >= 150, `Expected paced duration >= 150ms, got ${elapsed}ms`);
  assert.equal(percentEl.textContent, '100%');
});

test('index.html includes loading screen elements and animated robot illustration', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('id="screen-loading"'));
  assert.ok(html.includes('id="loading-bar-fill"'));
  assert.ok(html.includes('id="loading-percent"'));
  assert.ok(html.includes('id="loading-status"'));
  assert.ok(html.includes('loading-robot-svg'));
});
