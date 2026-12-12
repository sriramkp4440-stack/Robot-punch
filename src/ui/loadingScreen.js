/**
 * Controls the startup loading screen overlay, driving progress from real
 * initialization and asset-loading tasks with smooth visual pacing before
 * revealing the Main Menu.
 */
export class LoadingScreenController {
  constructor({
    screenEl = null,
    barFillEl = null,
    percentEl = null,
    statusEl = null,
    minDurationMs = 2800,
    completionDelayMs = 450,
    fadeOutMs = 450,
  } = {}) {
    this.screenEl = screenEl;
    this.barFillEl = barFillEl;
    this.percentEl = percentEl;
    this.statusEl = statusEl;
    this.minDurationMs = minDurationMs;
    this.completionDelayMs = completionDelayMs;
    this.fadeOutMs = fadeOutMs;
    this.finished = false;
  }

  setProgress(percent, statusText) {
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    if (this.barFillEl) {
      this.barFillEl.style.width = `${clamped}%`;
    }
    if (this.percentEl) {
      this.percentEl.textContent = `${clamped}%`;
    }
    const progressWrap = this.screenEl?.querySelector?.('[role="progressbar"]');
    if (progressWrap) {
      progressWrap.setAttribute('aria-valuenow', String(clamped));
    }
    if (this.statusEl && statusText) {
      this.statusEl.textContent = statusText;
    }
  }

  async #animateStep(fromPercent, toPercent, statusText, durationMs) {
    if (durationMs <= 16) {
      this.setProgress(toPercent, statusText);
      return;
    }
    const start = Date.now();
    const steps = Math.max(4, Math.min(20, Math.floor(durationMs / 40)));
    const interval = Math.max(16, Math.floor(durationMs / steps));

    for (let s = 1; s <= steps; s++) {
      await new Promise((r) => setTimeout(r, interval));
      const elapsed = Date.now() - start;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 2);
      const val = fromPercent + (toPercent - fromPercent) * eased;
      this.setProgress(val, statusText);
      if (t >= 1) break;
    }
    this.setProgress(toPercent, statusText);
  }

  async run(tasks = []) {
    if (this.finished) return;

    this.setProgress(0, 'INITIALIZING GAME...');

    const total = tasks.length;
    if (total === 0) {
      await this.#animateStep(0, 100, 'SYSTEM READY', this.minDurationMs);
      await this.finish();
      return;
    }

    const startTime = Date.now();
    let currentPercent = 0;

    for (let i = 0; i < total; i++) {
      const task = tasks[i];
      const stepLabel = task?.label || 'LOADING...';
      this.setProgress(currentPercent, stepLabel);

      try {
        if (typeof task?.run === 'function') {
          await task.run();
        }
      } catch {
        // Non-fatal asset/warmup failure must not block game startup
      }

      const targetPercent = ((i + 1) / total) * 100;
      const targetElapsedMs = (this.minDurationMs * (i + 1)) / total;
      const remainingMs = Math.max(0, targetElapsedMs - (Date.now() - startTime));
      const endLabel = i + 1 === total ? 'SYSTEM READY' : stepLabel;

      await this.#animateStep(currentPercent, targetPercent, endLabel, remainingMs);
      currentPercent = targetPercent;
    }

    await this.finish();
  }

  async finish() {
    if (this.finished) return;
    this.finished = true;

    this.setProgress(100, 'SYSTEM READY');
    this.screenEl?.classList.add('loading-complete');

    if (this.completionDelayMs > 0) {
      await new Promise((r) => setTimeout(r, this.completionDelayMs));
    }

    if (this.screenEl) {
      this.screenEl.classList.add('fade-out');
      if (this.fadeOutMs > 0) {
        await new Promise((r) => setTimeout(r, this.fadeOutMs));
      }
      this.screenEl.classList.remove('active', 'fade-out', 'loading-complete');
      this.screenEl.setAttribute('aria-hidden', 'true');
    }
  }
}
