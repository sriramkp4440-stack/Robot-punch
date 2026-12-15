import { LANES } from '../core/constants.js';

/**
 * Unified keyboard and pointer/touch input manager.
 * Supports keyboard, dedicated touch arcade pads, and direct canvas left/right taps.
 * Properly cleans up all listeners on destroy() to prevent memory leaks.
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
    this.cleanupCallbacks = [];
    this.supportsPointerEvents = typeof target?.PointerEvent !== 'undefined';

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
      element.classList?.add('pressed');
      this.onPunch?.(lane);
    };
    const onUp = () => {
      element.classList?.remove('pressed');
    };
    const onContext = (event) => event.preventDefault();

    if (this.supportsPointerEvents) {
      element.addEventListener('pointerdown', onDown);
      element.addEventListener('pointerup', onUp);
      element.addEventListener('pointercancel', onUp);
      element.addEventListener('pointerleave', onUp);
    } else {
      element.addEventListener('touchstart', onDown);
      element.addEventListener('touchend', onUp);
      element.addEventListener('touchcancel', onUp);
    }
    element.addEventListener('contextmenu', onContext);

    this.cleanupCallbacks.push(() => {
      if (this.supportsPointerEvents) {
        element.removeEventListener('pointerdown', onDown);
        element.removeEventListener('pointerup', onUp);
        element.removeEventListener('pointercancel', onUp);
        element.removeEventListener('pointerleave', onUp);
      } else {
        element.removeEventListener('touchstart', onDown);
        element.removeEventListener('touchend', onUp);
        element.removeEventListener('touchcancel', onUp);
      }
      element.removeEventListener('contextmenu', onContext);
    });
  }

  /**
   * Allows players on touch or mouse devices to tap directly on the left/right
   * half of the arena canvas to punch that side.
   */
  bindCanvasTap(canvas) {
    if (!canvas) return;
    const onDown = (event) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const clientX = event.touches?.[0]?.clientX ?? event.clientX;
      if (!Number.isFinite(clientX)) return;
      const relX = clientX - rect.left;
      const lane = relX < rect.width / 2 ? LANES.LEFT : LANES.RIGHT;
      this.onPunch?.(lane);
    };
    const onContext = (event) => event.preventDefault();

    if (this.supportsPointerEvents) {
      canvas.addEventListener('pointerdown', onDown);
    } else {
      canvas.addEventListener('touchstart', onDown);
    }
    canvas.addEventListener('contextmenu', onContext);

    this.cleanupCallbacks.push(() => {
      if (this.supportsPointerEvents) {
        canvas.removeEventListener('pointerdown', onDown);
      } else {
        canvas.removeEventListener('touchstart', onDown);
      }
      canvas.removeEventListener('contextmenu', onContext);
    });
  }

  destroy() {
    if (this.target && typeof this.target.removeEventListener === 'function') {
      this.target.removeEventListener('keydown', this._boundKeyDown);
    }
    for (const cleanup of this.cleanupCallbacks) {
      cleanup();
    }
    this.cleanupCallbacks = [];
  }
}
