/**
 * Controls the startup loading screen overlay, driving progress from real
 * initialization and asset-loading tasks before revealing the Main Menu.
 */
export class LoadingScreenController {
  constructor({
    screenEl = null,
    barFillEl = null,
    percentEl = null,
    statusEl = null,
    completionDelayMs = 240,
    fadeOutMs = 320,
  } = {}) {
    this.screenEl = screenEl;
    this.barFillEl = barFillEl;
    this.percentEl = percentEl;
    this.statusEl = statusEl;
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

  async run(tasks = []) {
    if (this.finished) return;

    this.setProgress(0, 'INITIALIZING GAME...');

    const total = tasks.length;
    if (total === 0) {
      this.setProgress(100, 'SYSTEM READY');
      await this.finish();
      return;
    }

    for (let i = 0; i < total; i++) {
      const task = tasks[i];
      if (task?.label) {
        this.setProgress((i / total) * 100, task.label);
      }
      try {
        if (typeof task?.run === 'function') {
          await task.run();
        }
      } catch {
        // Non-fatal asset/warmup failure must not block game startup
      }
      const nextPercent = ((i + 1) / total) * 100;
      const nextLabel = i + 1 === total ? 'SYSTEM READY' : task?.label;
      this.setProgress(nextPercent, nextLabel);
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
