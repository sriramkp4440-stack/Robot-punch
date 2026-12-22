import { PALETTE } from '../core/constants.js';

const MAX_PARTICLES = 140;

/**
 * Capped particle, shockwave, and screen-shake VFX manager.
 */
export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.rings = [];
    this.beats = [];
    this.shakeIntensity = 0;
    this.shakeOffset = { x: 0, y: 0 };
  }

  reset() {
    this.particles = [];
    this.rings = [];
    this.beats = [];
    this.shakeIntensity = 0;
    this.shakeOffset = { x: 0, y: 0 };
  }

  addShake(amount = 6) {
    this.shakeIntensity = Math.min(18, Math.max(this.shakeIntensity, amount));
  }

  burst(x, y, { color = PALETTE.CYAN, count = 12, speed = 220, ring = false } = {}) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const angle = (Math.PI * 2 * i) / count + ((i % 3) - 1) * 0.2;
      const spd = speed * (0.55 + ((i * 37) % 10) / 15);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 45,
        size: 3 + (i % 3),
        color,
        ttl: 0.38,
        maxTtl: 0.38,
      });
    }

    if (ring) {
      this.rings.push({
        x,
        y,
        radius: 12,
        maxRadius: 68,
        color,
        ttl: 0.28,
        maxTtl: 0.28,
      });
    }
  }

  beat(x, y, { color = PALETTE.CYAN, strong = false } = {}) {
    this.beats.push({
      x,
      y,
      radius: strong ? 18 : 12,
      maxRadius: strong ? 96 : 72,
      color,
      strong,
      ttl: strong ? 0.38 : 0.28,
      maxTtl: strong ? 0.38 : 0.28,
    });
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.ttl -= dt;
      if (p.ttl <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 420 * dt;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.ttl -= dt;
      if (r.ttl <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const prog = 1 - r.ttl / r.maxTtl;
      r.radius = 12 + (r.maxRadius - 12) * prog;
    }

    for (let i = this.beats.length - 1; i >= 0; i--) {
      const beat = this.beats[i];
      beat.ttl -= dt;
      if (beat.ttl <= 0) {
        this.beats.splice(i, 1);
        continue;
      }
      const prog = 1 - beat.ttl / beat.maxTtl;
      beat.radius = (beat.strong ? 18 : 12) +
        (beat.maxRadius - (beat.strong ? 18 : 12)) * prog;
    }

    if (this.shakeIntensity > 0.2) {
      this.shakeIntensity *= Math.pow(0.002, dt);
      if (this.shakeIntensity <= 0.2) {
        this.shakeIntensity = 0;
        this.shakeOffset.x = 0;
        this.shakeOffset.y = 0;
      } else {
        this.shakeOffset.x = (Math.random() * 2 - 1) * this.shakeIntensity;
        this.shakeOffset.y = (Math.random() * 2 - 1) * this.shakeIntensity;
      }
    } else {
      this.shakeIntensity = 0;
      this.shakeOffset.x = 0;
      this.shakeOffset.y = 0;
    }
  }
}
