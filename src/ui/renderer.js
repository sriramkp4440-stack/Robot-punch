import {
  ARENA_FLOOR_Y,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  LANES,
  PALETTE,
  PLAYER_X,
  STRIKE_ZONE,
} from '../core/constants.js';
import { PLAYER_ACTION } from '../entities/player.js';

/**
 * 2D Canvas Renderer for ROBOT PUNCH.
 * Renders cyber-dojo arena, calibrated strike zones, player robot,
 * approaching enemies, hazards, and visual effects.
 */
export class ArenaRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.bgTime = 0;
  }

  /**
   * Scales internal backing buffer for crisp HiDPI rendering while
   * maintaining logical 960x540 coordinates.
   */
  resizeForDPR() {
    if (!this.canvas || typeof window === 'undefined') return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(CANVAS_WIDTH * dpr);
    const targetH = Math.round(CANVAS_HEIGHT * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  render(snapshot, dt = 0.016) {
    if (!this.ctx) return;
    this.resizeForDPR();
    this.bgTime += dt;

    const ctx = this.ctx;
    ctx.save();

    if (snapshot.shakeOffset) {
      ctx.translate(snapshot.shakeOffset.x, snapshot.shakeOffset.y);
    }

    this.#drawArenaBackground(ctx, snapshot);
    this.#drawStrikeZones(ctx, snapshot.player);
    this.#drawHazards(ctx, snapshot.hazards || []);
    this.#drawEnemies(ctx, snapshot.enemies || []);
    this.#drawBoss(ctx, snapshot.boss || null);
    this.#drawPlayer(ctx, snapshot.player);
    this.#drawParticles(ctx, snapshot.particles || []);
    this.#drawFloatingTexts(ctx, snapshot.floatingTexts || []);
    this.#drawTutorialCue(ctx, snapshot);

    ctx.restore();
  }

  #drawArenaBackground(ctx, snapshot) {
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    grad.addColorStop(0, PALETTE.BG_TOP);
    grad.addColorStop(0.76, PALETTE.BG_BOTTOM);
    grad.addColorStop(1, '#090e20');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Subtle cyber-dojo vertical light columns
    ctx.fillStyle = 'rgba(0, 229, 255, 0.04)';
    for (let x = 80; x < CANVAS_WIDTH; x += 160) {
      ctx.fillRect(x, 0, 2, ARENA_FLOOR_Y);
    }

    // Horizon & perspective grid floor
    ctx.fillStyle = '#0d152e';
    ctx.fillRect(0, ARENA_FLOOR_Y, CANVAS_WIDTH, CANVAS_HEIGHT - ARENA_FLOOR_Y);

    ctx.strokeStyle = PALETTE.GRID;
    ctx.lineWidth = 1;
    for (let y = ARENA_FLOOR_Y + 20; y < CANVAS_HEIGHT; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(CANVAS_WIDTH, y);
      ctx.stroke();
    }

    for (let i = -6; i <= 6; i++) {
      const topX = PLAYER_X + i * 75;
      const botX = PLAYER_X + i * 130;
      ctx.beginPath();
      ctx.moveTo(topX, ARENA_FLOOR_Y);
      ctx.lineTo(botX, CANVAS_HEIGHT);
      ctx.stroke();
    }

    // Dual approach rail track
    ctx.fillStyle = PALETTE.RAIL;
    ctx.fillRect(0, ARENA_FLOOR_Y - 5, CANVAS_WIDTH, 8);
    ctx.fillStyle = 'rgba(0, 229, 255, 0.35)';
    ctx.fillRect(0, ARENA_FLOOR_Y - 2, CANVAS_WIDTH, 2);

    // Level banner watermark
    if (snapshot.levelTitle) {
      ctx.fillStyle = 'rgba(140, 155, 196, 0.28)';
      ctx.font = 'bold 14px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `SECTOR ${String(snapshot.currentLevelNumber || 1).padStart(2, '0')} // ${snapshot.levelTitle.toUpperCase()}`,
        PLAYER_X,
        44
      );
    }
  }

  #drawStrikeZones(ctx, player) {
    const drawSide = (dir) => {
      const goodOuter = PLAYER_X + dir * STRIKE_ZONE.GOOD_MAX;
      const goodInner = PLAYER_X + dir * STRIKE_ZONE.GOOD_MIN;
      const perfMin = PLAYER_X + dir * (STRIKE_ZONE.PERFECT_CENTER - STRIKE_ZONE.PERFECT_HALF);
      const perfMax = PLAYER_X + dir * (STRIKE_ZONE.PERFECT_CENTER + STRIKE_ZONE.PERFECT_HALF);

      const goodLeft = Math.min(goodOuter, goodInner);
      const goodW = Math.abs(goodOuter - goodInner);
      const perfLeft = Math.min(perfMin, perfMax);
      const perfW = Math.abs(perfMax - perfMin);

      const isActiveSide =
        player &&
        player.action === PLAYER_ACTION.PUNCH_ACTIVE &&
        ((dir === -1 && player.facing === LANES.LEFT) ||
          (dir === 1 && player.facing === LANES.RIGHT));

      // GOOD zone bracket
      ctx.fillStyle = isActiveSide ? 'rgba(0, 229, 255, 0.18)' : 'rgba(0, 229, 255, 0.08)';
      ctx.fillRect(goodLeft, ARENA_FLOOR_Y - 102, goodW, 98);

      // PERFECT core zone
      ctx.fillStyle = isActiveSide ? 'rgba(46, 229, 157, 0.32)' : 'rgba(255, 179, 0, 0.14)';
      ctx.fillRect(perfLeft, ARENA_FLOOR_Y - 102, perfW, 98);

      ctx.strokeStyle = isActiveSide ? PALETTE.CYAN : 'rgba(0, 229, 255, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(goodLeft, ARENA_FLOOR_Y - 102, goodW, 98);

      ctx.strokeStyle = PALETTE.AMBER;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(perfLeft, ARENA_FLOOR_Y - 102, perfW, 98);

      ctx.fillStyle = 'rgba(255, 179, 0, 0.72)';
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('STRIKE', (perfMin + perfMax) / 2, ARENA_FLOOR_Y - 108);
    };

    drawSide(-1);
    drawSide(1);
  }

  #drawPlayer(ctx, player) {
    if (!player) return;

    // Flicker during hit invulnerability
    if (player.invulnTimer > 0 && Math.floor(player.invulnTimer * 24) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    const dir = player.facing === LANES.LEFT ? -1 : 1;
    const bob = player.action === PLAYER_ACTION.IDLE ? Math.sin(player.animTime * 6) * 2.5 : 0;
    const hurtShift = player.action === PLAYER_ACTION.HURT ? -dir * 8 : 0;
    const px = player.x + hurtShift;
    const py = player.y + bob;

    // Floor shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(player.x, ARENA_FLOOR_Y + 4, 34, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Legs / Thruster base
    ctx.fillStyle = '#1f2f5c';
    ctx.fillRect(px - 18, py - 24, 14, 24);
    ctx.fillRect(px + 4, py - 24, 14, 24);
    ctx.fillStyle = PALETTE.CYAN;
    ctx.fillRect(px - 20, py - 6, 18, 6);
    ctx.fillRect(px + 2, py - 6, 18, 6);

    // Torso chassis
    const bodyColor =
      player.hitFlashTimer > 0
        ? PALETTE.RED
        : player.action === PLAYER_ACTION.WHIFF_RECOVERY
        ? '#5b688a'
        : '#2a407a';
    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = PALETTE.CYAN;
    ctx.lineWidth = 2;
    ctx.fillRect(px - 24, py - 74, 48, 52);
    ctx.strokeRect(px - 24, py - 74, 48, 52);

    // Chest reactor core
    ctx.fillStyle = player.action === PLAYER_ACTION.WHIFF_RECOVERY ? PALETTE.AMBER : PALETTE.CYAN;
    ctx.beginPath();
    ctx.arc(px, py - 48, 9, 0, Math.PI * 2);
    ctx.fill();

    // Head & glowing visor
    ctx.fillStyle = '#334d94';
    ctx.fillRect(px - 18, py - 102, 36, 26);
    ctx.strokeRect(px - 18, py - 102, 36, 26);

    // Antenna
    ctx.strokeStyle = PALETTE.CYAN;
    ctx.beginPath();
    ctx.moveTo(px, py - 102);
    ctx.lineTo(px, py - 114);
    ctx.stroke();
    ctx.fillStyle = PALETTE.AMBER;
    ctx.beginPath();
    ctx.arc(px, py - 116, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Visor oriented toward facing direction
    ctx.fillStyle = player.hitFlashTimer > 0 ? '#ffffff' : PALETTE.CYAN;
    ctx.fillRect(px + (dir > 0 ? 0 : -14), py - 94, 14, 8);

    // Piston Punch Arm
    const ext = player.getPunchExtension ? player.getPunchExtension() : 0;
    const armBaseX = px + dir * 20;
    const armY = py - 56;
    const reach = 18 + ext * 76;

    // Piston shaft
    ctx.strokeStyle = '#9db7ff';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(armBaseX, armY);
    ctx.lineTo(armBaseX + dir * reach, armY);
    ctx.stroke();

    // Boxing power glove
    const fistX = armBaseX + dir * reach;
    ctx.fillStyle = player.action === PLAYER_ACTION.PUNCH_ACTIVE ? PALETTE.AMBER : PALETTE.CYAN;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(fistX - 12, armY - 13, 24, 26, 6);
    ctx.fill();
    ctx.stroke();

    ctx.globalAlpha = 1;
  }

  #drawHazards() {
    // Implemented in Phase 6
  }

  #drawEnemies() {
    // Implemented in Phase 3 & 4
  }

  #drawBoss() {
    // Implemented in Phase 4 & 5
  }

  #drawParticles() {
    // Implemented in Phase 8
  }

  #drawFloatingTexts() {
    // Implemented in Phase 3 & 8
  }

  #drawTutorialCue(ctx, snapshot) {
    if (snapshot.currentLevelNumber === 1 && snapshot.player?.action === PLAYER_ACTION.IDLE) {
      ctx.fillStyle = 'rgba(244, 247, 255, 0.78)';
      ctx.font = 'bold 14px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        'PRESS [A / ←] OR [D / →] WHEN A BOT ENTERS THE STRIKE BRACKET',
        PLAYER_X,
        CANVAS_HEIGHT - 24
      );
    }
  }
}
