import { LANES } from '../core/constants.js';

/**
 * Unified keyboard and pointer/touch input manager.
 * Properly cleans up event listeners on destroy() to avoid leaks.
 */
export class InputManager {
  constructor({
    onPunch = null,
    onSmartPunch = null,
    onPause = null,
    onRestart = null,
    target = typeof window !== 'undefined' ? window : null,
  } = {}) {
    this.onPunch = onPunch;
    this.onSmartPunch = onSmartPunch;
    this.onPause = onPause;
    this.onRestart = onRestart;
    this.target = target;
    this.boundTouchElements = [];

    this._boundKeyDown = this.#handleKeyDown.bind(this);
    if (this.target && typeof this.target.addEventListener === 'function') {
      this.target.addEventListener('keydown', this._boundKeyDown);
    }
  }

  #handleKeyDown(event) {
    if (event.repeat) return;

    switch (event.code) {
      case 'ArrowLeft':
      case 'KeyA':
        event.preventDefault();
        this.onPunch?.(LANES.LEFT);
        break;
      case 'ArrowRight':
      case 'KeyD':
        event.preventDefault();
        this.onPunch?.(LANES.RIGHT);
        break;
      case 'Space':
        event.preventDefault();
        this.onSmartPunch?.();
        break;
      case 'KeyP':
      case 'Escape':
        event.preventDefault();
        this.onPause?.();
        break;
      case 'KeyR':
        event.preventDefault();
        this.onRestart?.();
        break;
      default:
        break;
    }
  }

  bindTouchButton(element, lane) {
    if (!element) return;
    const onDown = (event) => {
      event.preventDefault();
      element.classList.add('pressed');
      this.onPunch?.(lane);
    };
    const onUp = () => {
      element.classList.remove('pressed');
    };
    element.addEventListener('pointerdown', onDown);
    element.addEventListener('pointerup', onUp);
    element.addEventListener('pointercancel', onUp);
    element.addEventListener('pointerleave', onUp);
    this.boundTouchElements.push({ element, onDown, onUp });
  }

  destroy() {
    if (this.target && typeof this.target.removeEventListener === 'function') {
      this.target.removeEventListener('keydown', this._boundKeyDown);
    }
    for (const { element, onDown, onUp } of this.boundTouchElements) {
      element.removeEventListener('pointerdown', onDown);
      element.removeEventListener('pointerup', onUp);
      element.removeEventListener('pointercancel', onUp);
      element.removeEventListener('pointerleave', onUp);
    }
    this.boundTouchElements = [];
  }
}
