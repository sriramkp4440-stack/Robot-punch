import {
  ARENA_FLOOR_Y,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  LANES,
  PALETTE,
  PLAYER_X,
  STRIKE_ZONE,
  THEME_CONFIG,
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
    this.viewport = {
      viewLeft: 0,
      viewTop: 0,
      viewWidth: CANVAS_WIDTH,
      viewHeight: CANVAS_HEIGHT,
      viewRight: CANVAS_WIDTH,
      viewBottom: CANVAS_HEIGHT,
      isPortrait: false,
      scale: 1,
    };
  }

  /**
   * Scales internal backing buffer to match CSS display aspect ratio cleanly
   * with 1:1 uniform world scaling (adapts seamlessly to portrait mobile).
   */
  resizeForDPR() {
    if (!this.canvas || typeof window === 'undefined') return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = typeof this.canvas.getBoundingClientRect === 'function'
      ? this.canvas.getBoundingClientRect()
      : null;
    const cssW = rect && rect.width > 20 ? rect.width : CANVAS_WIDTH;
    const cssH = rect && rect.height > 20 ? rect.height : CANVAS_HEIGHT;

    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    const isPortrait = cssH > cssW * 1.05;
    let scale;
    let viewWidth;
    let viewHeight;
    let viewLeft;
    let viewTop;

    if (isPortrait) {
      viewWidth = 760;
      scale = cssW / viewWidth;
      viewHeight = cssH / scale;
      viewLeft = PLAYER_X - viewWidth / 2;
      viewTop = Math.min(0, ARENA_FLOOR_Y - viewHeight * 0.6);
    } else {
      scale = Math.min(cssW / CANVAS_WIDTH, cssH / CANVAS_HEIGHT);
      viewWidth = cssW / scale;
      viewHeight = cssH / scale;
      viewLeft = (CANVAS_WIDTH - viewWidth) / 2;
      viewTop = (CANVAS_HEIGHT - viewHeight) / 2;
    }

    this.viewport = {
      viewLeft,
      viewTop,
      viewWidth,
      viewHeight,
      viewRight: viewLeft + viewWidth,
      viewBottom: viewTop + viewHeight,
      isPortrait,
      scale,
    };

    const totalScale = dpr * scale;
    this.ctx.setTransform(totalScale, 0, 0, totalScale, -viewLeft * totalScale, -viewTop * totalScale);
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

    const theme = THEME_CONFIG[snapshot.preferences?.theme] || THEME_CONFIG.cyber;

    this.#drawArenaBackground(ctx, snapshot, theme);
    this.#drawStrikeZones(ctx, snapshot.player, theme);
    this.#drawHazards(ctx, snapshot.hazards || []);
    this.#drawEnemies(ctx, snapshot.enemies || []);
    this.#drawBoss(ctx, snapshot.boss || null);
    this.#drawPlayer(ctx, snapshot.player, snapshot.preferences);
    this.#drawParticles(ctx, snapshot.particles || [], snapshot.rings || [], snapshot.beats || []);
    this.#drawOffscreenIndicators(ctx, snapshot);
    this.#drawFloatingTexts(ctx, snapshot.floatingTexts || []);
    this.#drawLevelIntroBanner(ctx, snapshot, theme);
    this.#drawTutorialCue(ctx, snapshot);

    ctx.restore();
  }

  #drawArenaBackground(ctx, snapshot, theme) {
    const { viewLeft, viewTop, viewWidth, viewRight, viewBottom } = this.viewport;
    const backgroundTop = snapshot.preferences?.backgroundColor || theme.bgTop;
    const gradTop = Math.min(0, viewTop - 20);
    const grad = ctx.createLinearGradient(0, gradTop, 0, Math.max(CANVAS_HEIGHT, viewBottom + 20));
    grad.addColorStop(0, backgroundTop);
    grad.addColorStop(0.76, theme.bgBottom);
    grad.addColorStop(1, theme.bgTop);
    ctx.fillStyle = grad;
    ctx.fillRect(viewLeft - 24, gradTop, viewWidth + 48, Math.max(CANVAS_HEIGHT, viewBottom + 24) - gradTop);

    // Subtle cyber-dojo vertical light columns tinted by active theme
    ctx.save();
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = theme.accent;
    const colStart = Math.floor(viewLeft / 160) * 160 - 80;
    for (let x = colStart; x <= viewRight + 80; x += 160) {
      ctx.fillRect(x, gradTop, 2, ARENA_FLOOR_Y - gradTop);
    }
    ctx.restore();

    // Horizon & perspective grid floor
    const floorBottom = Math.max(CANVAS_HEIGHT, viewBottom + 24);
    ctx.fillStyle = theme.bgBottom;
    ctx.fillRect(viewLeft - 24, ARENA_FLOOR_Y, viewWidth + 48, floorBottom - ARENA_FLOOR_Y);

    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    for (let y = ARENA_FLOOR_Y + 20; y < floorBottom; y += 26) {
      ctx.beginPath();
      ctx.moveTo(viewLeft - 24, y);
      ctx.lineTo(viewRight + 24, y);
      ctx.stroke();
    }

    const baseDepth = Math.max(1, CANVAS_HEIGHT - ARENA_FLOOR_Y);
    const depthRatio = (floorBottom - ARENA_FLOOR_Y) / baseDepth;
    for (let i = -7; i <= 7; i++) {
      const topX = PLAYER_X + i * 75;
      const baseBotX = PLAYER_X + i * 130;
      const botX = topX + (baseBotX - topX) * depthRatio;
      ctx.beginPath();
      ctx.moveTo(topX, ARENA_FLOOR_Y);
      ctx.lineTo(botX, floorBottom);
      ctx.stroke();
    }

    // Dual approach rail track
    ctx.fillStyle = theme.rail;
    ctx.fillRect(viewLeft - 24, ARENA_FLOOR_Y - 5, viewWidth + 48, 8);
    ctx.fillStyle = theme.robot;
    ctx.fillRect(viewLeft - 24, ARENA_FLOOR_Y - 2, viewWidth + 48, 2);

    // Level banner watermark
    if (snapshot.levelTitle) {
      ctx.fillStyle = 'rgba(154, 173, 179, 0.30)';
      ctx.font = '600 14px Bahnschrift, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `SECTOR ${String(snapshot.currentLevelNumber || 1).padStart(2, '0')} // ${snapshot.levelTitle.toUpperCase()}`,
        PLAYER_X,
        Math.max(36, viewTop + 34)
      );
    }
  }

  #drawStrikeZones(ctx, player, theme = THEME_CONFIG.cyber) {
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

      // GOOD zone bracket tinted by active theme accent
      ctx.save();
      ctx.globalAlpha = isActiveSide ? 0.2 : 0.08;
      ctx.fillStyle = theme.accent;
      ctx.fillRect(goodLeft, ARENA_FLOOR_Y - 102, goodW, 98);
      ctx.restore();

      // PERFECT core zone
      ctx.fillStyle = isActiveSide ? 'rgba(139, 214, 173, 0.28)' : 'rgba(243, 199, 122, 0.12)';
      ctx.fillRect(perfLeft, ARENA_FLOOR_Y - 102, perfW, 98);

      ctx.save();
      ctx.globalAlpha = isActiveSide ? 1 : 0.45;
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(goodLeft, ARENA_FLOOR_Y - 102, goodW, 98);
      ctx.restore();

      ctx.strokeStyle = PALETTE.AMBER;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(perfLeft, ARENA_FLOOR_Y - 102, perfW, 98);

      ctx.fillStyle = 'rgba(243, 199, 122, 0.82)';
      ctx.font = '700 10px Bahnschrift, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('STRIKE', (perfMin + perfMax) / 2, ARENA_FLOOR_Y - 108);
    };

    drawSide(-1);
    drawSide(1);
  }

  #drawPlayer(ctx, player, preferences = {}) {
    if (!player) return;
    const avatar = preferences.avatar || 'classic';
    const theme = THEME_CONFIG[preferences.theme] || THEME_CONFIG.cyber;
    const accent = theme.robot;

    // Flicker during hit invulnerability
    if (player.invulnTimer > 0 && Math.floor(player.invulnTimer * 24) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    const dir = player.facing === LANES.LEFT ? -1 : 1;
    const bob = player.action === PLAYER_ACTION.IDLE ? Math.sin(player.animTime * 6) * 2.5 : 0;
    const hurtShift = player.action === PLAYER_ACTION.HURT ? -dir * 8 : 0;
    const px = player.x + hurtShift;
    const py = player.y + bob;

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.beginPath();
    ctx.ellipse(player.x, ARENA_FLOOR_Y + 4, 38, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    const bodyGradient = ctx.createLinearGradient(px - 30, py - 80, px + 30, py - 20);
    bodyGradient.addColorStop(0, '#78929a');
    bodyGradient.addColorStop(0.22, avatar === 'sentinel' ? '#30464c' : '#43585d');
    bodyGradient.addColorStop(0.72, avatar === 'chibi' ? '#2d4649' : '#22343a');
    bodyGradient.addColorStop(1, '#101a20');

    // Articulated legs and armored feet
    ctx.strokeStyle = '#9bb4b8';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px - 10, py - 30);
    ctx.lineTo(px - 13, py - 12);
    ctx.moveTo(px + 10, py - 30);
    ctx.lineTo(px + 13, py - 12);
    ctx.stroke();
    ctx.fillStyle = '#17252b';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    this.#roundedRectPath(ctx, px - 24, py - 12, 22, 12, 4);
    ctx.fill();
    ctx.stroke();
    this.#roundedRectPath(ctx, px + 2, py - 12, 22, 12, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.fillRect(px - 20, py - 5, 14, 3);
    ctx.fillRect(px + 6, py - 5, 14, 3);

    // Torso shell with layered armor
    const bodyColor =
      player.hitFlashTimer > 0
        ? PALETTE.RED
        : player.action === PLAYER_ACTION.WHIFF_RECOVERY
        ? '#53666b'
        : avatar === 'sentinel'
        ? '#293b40'
        : avatar === 'chibi'
        ? '#354c51'
        : '#2d4147';
    ctx.fillStyle = player.hitFlashTimer > 0 ? bodyColor : bodyGradient;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
    if (avatar === 'chibi') {
      this.#roundedRectPath(ctx, px - 27, py - 76, 54, 54, 13);
      ctx.fill();
      ctx.stroke();
    } else {
      const bodyWidth = avatar === 'sentinel' ? 58 : 52;
      this.#roundedRectPath(ctx, px - bodyWidth / 2, py - 76, bodyWidth, 54, 8);
      ctx.fill();
      ctx.stroke();
      if (avatar === 'sentinel') {
        ctx.fillStyle = '#16262c';
        ctx.fillRect(px - 37, py - 69, 11, 31);
        ctx.fillRect(px + 26, py - 69, 11, 31);
      }
    }

    ctx.strokeStyle = 'rgba(220, 245, 242, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px - 16, py - 65);
    ctx.lineTo(px - 7, py - 60);
    ctx.lineTo(px - 16, py - 52);
    ctx.moveTo(px + 16, py - 65);
    ctx.lineTo(px + 7, py - 60);
    ctx.lineTo(px + 16, py - 52);
    ctx.stroke();

    // Reactor core and energy halo
    ctx.save();
    ctx.shadowBlur = 16;
    ctx.shadowColor = accent;
    ctx.fillStyle = player.action === PLAYER_ACTION.WHIFF_RECOVERY ? PALETTE.AMBER : accent;
    ctx.beginPath();
    ctx.arc(px, py - 48, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#efffff';
    ctx.beginPath();
    ctx.arc(px, py - 48, 4, 0, Math.PI * 2);
    ctx.fill();

    // In-game identity plate
    const robotName = String(preferences.robotName || 'VETTAIYAN').trim().slice(0, 16).toUpperCase();
    ctx.fillStyle = '#0b1419';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    this.#roundedRectPath(ctx, px - 25, py - 36, 50, 13, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.WHITE;
    ctx.font = '700 8px Bahnschrift, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(robotName, px, py - 29.5);
    ctx.textBaseline = 'alphabetic';

    // Helmet, faceplate and glowing visor
    const headGradient = ctx.createLinearGradient(px - 25, py - 108, px + 25, py - 76);
    headGradient.addColorStop(0, '#93adb1');
    headGradient.addColorStop(0.28, avatar === 'sentinel' ? '#31484e' : '#3d555b');
    headGradient.addColorStop(1, '#17262c');
    ctx.fillStyle = headGradient;
    const headWidth = avatar === 'chibi' ? 44 : avatar === 'sentinel' ? 44 : 38;
    const headX = px - headWidth / 2;
    if (avatar === 'chibi') {
      this.#roundedRectPath(ctx, headX, py - 106, headWidth, 34, 11);
      ctx.fill();
      ctx.stroke();
    } else {
      this.#roundedRectPath(ctx, headX, py - 104, headWidth, 30, 7);
      ctx.fill();
      ctx.stroke();
    }

    // Crown antenna
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py - (avatar === 'chibi' ? 106 : 104));
    ctx.lineTo(px, py - (avatar === 'chibi' ? 114 : avatar === 'sentinel' ? 122 : 118));
    ctx.stroke();
    ctx.fillStyle = avatar === 'sentinel' ? PALETTE.MAGENTA : PALETTE.AMBER;
    ctx.beginPath();
    ctx.arc(px, py - (avatar === 'chibi' ? 116 : avatar === 'sentinel' ? 124 : 120), 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.shadowBlur = 12;
    ctx.shadowColor = accent;
    ctx.fillStyle = player.hitFlashTimer > 0 ? '#ffffff' : accent;
    const visorWidth = avatar === 'sentinel' ? 26 : avatar === 'chibi' ? 22 : 18;
    const visorX = px + (dir > 0 ? -4 : -visorWidth + 4);
    this.#roundedRectPath(ctx, visorX, py - 94, visorWidth, avatar === 'chibi' ? 8 : 9, 3);
    ctx.fill();
    ctx.restore();

    // Avatar-specific mechanical identity
    if (avatar === 'sentinel') {
      ctx.fillStyle = '#15252b';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      for (const side of [-1, 1]) {
        this.#roundedRectPath(ctx, px + side * 31 - 10, py - 70, 20, 22, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = PALETTE.MAGENTA;
        ctx.beginPath();
        ctx.arc(px + side * 31, py - 59, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#15252b';
      }
      ctx.strokeStyle = 'rgba(233, 142, 183, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px - 18, py - 69);
      ctx.lineTo(px, py - 61);
      ctx.lineTo(px + 18, py - 69);
      ctx.stroke();
    } else if (avatar === 'chibi') {
      ctx.fillStyle = '#263d42';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(px + side * 25, py - 91, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(px + side * 25, py - 91, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#263d42';
      }
      ctx.fillStyle = '#efffff';
      ctx.beginPath();
      ctx.arc(px - 6, py - 92, 2.5, 0, Math.PI * 2);
      ctx.arc(px + 6, py - 92, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#19282d';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      for (const side of [-1, 1]) {
        this.#roundedRectPath(ctx, px + side * 27 - 9, py - 68, 18, 15, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(px + side * 27, py - 60, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#19282d';
      }
    }

    // Piston punch arm with shoulder and glowing glove
    const ext = player.getPunchExtension ? player.getPunchExtension() : 0;
    const armBaseX = px + dir * 20;
    const armY = py - 56;
    const reachScale = avatar === 'sentinel' ? 0.92 : avatar === 'chibi' ? 0.72 : 1;
    const reach = (18 + ext * 76) * reachScale;

    ctx.fillStyle = '#17262c';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(armBaseX, armY, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = avatar === 'sentinel' ? '#83999d' : '#9bb8b4';
    ctx.lineWidth = avatar === 'sentinel' ? 11 : avatar === 'chibi' ? 7 : 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(armBaseX, armY);
    ctx.lineTo(armBaseX + dir * reach, armY);
    ctx.stroke();

    const fistX = armBaseX + dir * reach;
    ctx.save();
    ctx.shadowBlur = player.action === PLAYER_ACTION.PUNCH_ACTIVE ? 18 : 8;
    ctx.shadowColor = player.action === PLAYER_ACTION.PUNCH_ACTIVE ? PALETTE.AMBER : accent;
    ctx.fillStyle = player.action === PLAYER_ACTION.PUNCH_ACTIVE ? PALETTE.AMBER : accent;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    const gloveW = avatar === 'sentinel' ? 32 : avatar === 'chibi' ? 22 : 26;
    const gloveH = avatar === 'sentinel' ? 32 : avatar === 'chibi' ? 24 : 28;
    this.#roundedRectPath(ctx, fistX - gloveW / 2, armY - gloveH / 2, gloveW, gloveH, avatar === 'chibi' ? 11 : 7);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.globalAlpha = 1;
  }

  #roundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  #drawHazards(ctx, hazards) {
    for (const h of hazards) {
      if (h.type === 'arcGate') {
        const dir = h.lane === LANES.LEFT ? -1 : 1;
        const zoneA = PLAYER_X + dir * STRIKE_ZONE.GOOD_MIN;
        const zoneB = PLAYER_X + dir * STRIKE_ZONE.GOOD_MAX;
        const left = Math.min(zoneA, zoneB);
        const w = Math.abs(zoneB - zoneA);

        // Emitter cap above strike bracket
        ctx.fillStyle = '#253257';
        ctx.fillRect(left + w / 2 - 22, ARENA_FLOOR_Y - 126, 44, 10);

        if (h.phase === 'WARNING') {
          ctx.fillStyle = 'rgba(243, 199, 122, 0.20)';
          ctx.fillRect(left, ARENA_FLOOR_Y - 116, w, 112);
          ctx.strokeStyle = PALETTE.AMBER;
          ctx.lineWidth = 2;
          ctx.strokeRect(left, ARENA_FLOOR_Y - 116, w, 112);
        } else if (h.phase === 'ACTIVE') {
          ctx.fillStyle = 'rgba(233, 142, 183, 0.26)';
          ctx.fillRect(left, ARENA_FLOOR_Y - 116, w, 112);
          ctx.strokeStyle = PALETTE.MAGENTA;
          ctx.lineWidth = 3;
          ctx.strokeRect(left, ARENA_FLOOR_Y - 116, w, 112);

          // Lightning bolt zig-zag
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          const midX = left + w / 2;
          ctx.moveTo(midX, ARENA_FLOOR_Y - 114);
          ctx.lineTo(midX - 10, ARENA_FLOOR_Y - 76);
          ctx.lineTo(midX + 10, ARENA_FLOOR_Y - 46);
          ctx.lineTo(midX, ARENA_FLOOR_Y - 6);
          ctx.stroke();
        }
      } else if (h.type === 'laserSweeper') {
        const left = h.x - h.width / 2;
        // Emitter drone
        ctx.fillStyle = '#334155';
        ctx.fillRect(h.x - 16, 72, 32, 16);
        ctx.fillStyle = PALETTE.MAGENTA;
        ctx.fillRect(h.x - 8, 86, 16, 6);

        // Sweeping beam
        ctx.fillStyle = 'rgba(233, 142, 183, 0.28)';
        ctx.fillRect(left, 92, h.width, ARENA_FLOOR_Y - 92);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(h.x - 2, 92, 4, ARENA_FLOOR_Y - 92);
      } else if (h.type === 'floorCoil') {
        const drawCoilSide = (dir) => {
          const zA = PLAYER_X + dir * STRIKE_ZONE.GOOD_MIN;
          const zB = PLAYER_X + dir * STRIKE_ZONE.GOOD_MAX;
          const left = Math.min(zA, zB);
          const w = Math.abs(zB - zA);
          if (h.phase === 'WARNING') {
            ctx.fillStyle = 'rgba(243, 199, 122, 0.28)';
            ctx.fillRect(left, ARENA_FLOOR_Y - 18, w, 18);
          } else if (h.phase === 'ACTIVE') {
            ctx.fillStyle = 'rgba(233, 142, 183, 0.34)';
            ctx.fillRect(left, ARENA_FLOOR_Y - 96, w, 96);
          }
        };
        drawCoilSide(-1);
        drawCoilSide(1);
      }
    }
  }

  #drawEnemies(ctx, enemies) {
    for (const enemy of enemies) {
      if (!enemy.visible) continue;
      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      ctx.rotate(enemy.rotation || 0);

      const dir = enemy.dir; // +1 moving right, -1 moving left
      const isFlash = enemy.hitFlashTimer > 0;
      const inStrike = Math.abs(enemy.x - PLAYER_X) <= STRIKE_ZONE.GOOD_MAX;

      // Color identity per robot class
      const paletteByType = {
        standard: { body: '#d94862', trim: '#ff8a9e' },
        sprint: { body: '#ff7b00', trim: '#ffd166' },
        hopper: { body: '#8f44fd', trim: '#c792ff' },
        feint: { body: '#00a896', trim: '#70f8ba' },
        heavy: { body: '#5a6882', trim: '#ffb300' },
        visor: { body: '#2563eb', trim: '#93c5fd' },
        phase: { body: '#d946ef', trim: '#f5d0fe' },
      };
      const colors = paletteByType[enemy.type] || paletteByType.standard;

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.beginPath();
      ctx.ellipse(0, 4, enemy.type === 'heavy' ? 30 : 25, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      const w = enemy.type === 'heavy' ? 50 : enemy.type === 'hopper' ? 42 : 40;
      const h = enemy.type === 'heavy' ? 58 : enemy.type === 'sprint' ? 42 : 48;
      const bodyGradient = ctx.createLinearGradient(-w / 2, -h - 18, w / 2, -12);
      bodyGradient.addColorStop(0, colors.trim);
      bodyGradient.addColorStop(0.28, isFlash ? '#ffffff' : colors.body);
      bodyGradient.addColorStop(1, '#111827');

      // Articulated legs / treads
      ctx.strokeStyle = '#7b8798';
      ctx.lineWidth = enemy.type === 'heavy' ? 8 : 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-10, -18);
      ctx.lineTo(-13, -5);
      ctx.moveTo(10, -18);
      ctx.lineTo(13, -5);
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.strokeStyle = colors.trim;
      ctx.lineWidth = 1.5;
      this.#roundedRectPath(ctx, -23, -10, 18, 11, 4);
      ctx.fill();
      ctx.stroke();
      this.#roundedRectPath(ctx, 5, -10, 18, 11, 4);
      ctx.fill();
      ctx.stroke();

      // Main chassis
      ctx.fillStyle = bodyGradient;
      ctx.strokeStyle = inStrike ? PALETTE.AMBER : colors.trim;
      ctx.lineWidth = inStrike ? 3 : 2;
      this.#roundedRectPath(ctx, -w / 2, -16 - h, w, h, enemy.type === 'hopper' ? 14 : 7);
      ctx.fill();
      ctx.stroke();

      // Chest armor and reactor
      ctx.fillStyle = 'rgba(5, 10, 20, 0.62)';
      this.#roundedRectPath(ctx, -w * 0.27, -h - 8, w * 0.54, h * 0.46, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.24)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.save();
      ctx.shadowBlur = 14;
      ctx.shadowColor = colors.trim;
      ctx.fillStyle = colors.trim;
      ctx.beginPath();
      ctx.arc(0, -h - 2, enemy.type === 'heavy' ? 8 : 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Head and visor
      ctx.fillStyle = isFlash ? '#ffffff' : '#263341';
      ctx.strokeStyle = colors.trim;
      ctx.lineWidth = 1.5;
      this.#roundedRectPath(ctx, -w * 0.38, -h - 33, w * 0.76, 20, 5);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.shadowBlur = 10;
      ctx.shadowColor = colors.trim;
      ctx.fillStyle = colors.trim;
      const visorW = enemy.type === 'visor' ? 26 : 20;
      const visorX = dir > 0 ? -3 : -visorW + 3;
      this.#roundedRectPath(ctx, visorX, -h - 27, visorW, 7, 3);
      ctx.fill();
      ctx.restore();

      // Machined surface highlights and fasteners
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-w * 0.34, -h - 6);
      ctx.lineTo(w * 0.34, -h - 6);
      ctx.moveTo(-w * 0.34, -16);
      ctx.lineTo(w * 0.34, -16);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      for (const bx of [-w * 0.37, w * 0.37]) {
        ctx.beginPath();
        ctx.arc(bx, -h - 12, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Type-specific silhouette details
      if (enemy.type === 'standard') {
        ctx.fillStyle = '#1a2632';
        ctx.strokeStyle = colors.trim;
        ctx.lineWidth = 1.5;
        this.#roundedRectPath(ctx, -w * 0.18, -h - 1, w * 0.36, 16, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = colors.trim;
        ctx.fillRect(-w * 0.11, -h + 4, w * 0.22, 2);
      } else if (enemy.type === 'sprint') {
        ctx.fillStyle = colors.trim;
        ctx.beginPath();
        ctx.moveTo(-w / 2, -h - 11);
        ctx.lineTo(-w / 2 - 13, -h - 4);
        ctx.lineTo(-w / 2, -h + 2);
        ctx.fill();
        ctx.fillStyle = '#1a2632';
        ctx.strokeStyle = colors.trim;
        ctx.lineWidth = 2;
        for (const side of [-1, 1]) {
          this.#roundedRectPath(ctx, side * w * 0.28 - 5, -h - 14, 10, 27, 4);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = PALETTE.AMBER;
        ctx.fillRect(-w * 0.2, -h - 10, w * 0.4, 3);
      } else if (enemy.type === 'hopper') {
        ctx.strokeStyle = colors.trim;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-12, -13);
        ctx.lineTo(-18, -3);
        ctx.moveTo(12, -13);
        ctx.lineTo(18, -3);
        ctx.stroke();
        ctx.strokeStyle = '#c792ff';
        ctx.lineWidth = 2;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(side * 10, -16, 7, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (enemy.type === 'feint') {
        ctx.fillStyle = colors.trim;
        ctx.beginPath();
        ctx.moveTo(dir > 0 ? w / 2 : -w / 2, -h - 5);
        ctx.lineTo(dir > 0 ? w / 2 + 18 : -w / 2 - 18, -h + 7);
        ctx.lineTo(dir > 0 ? w / 2 : -w / 2, -h + 14);
        ctx.fill();
        ctx.fillStyle = '#0d2928';
        ctx.strokeStyle = colors.trim;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-w * 0.26, -h - 18);
        ctx.lineTo(0, -h - 25);
        ctx.lineTo(w * 0.26, -h - 18);
        ctx.stroke();
      } else if (enemy.type === 'heavy') {
        ctx.fillStyle = '#1b2433';
        ctx.fillRect(-w / 2 - 10, -h - 7, 10, h - 10);
        ctx.fillRect(w / 2, -h - 7, 10, h - 10);
        ctx.strokeStyle = colors.trim;
        ctx.strokeRect(-w / 2 - 10, -h - 7, 10, h - 10);
        ctx.strokeRect(w / 2, -h - 7, 10, h - 10);
        ctx.fillStyle = '#0d1520';
        ctx.strokeStyle = colors.trim;
        ctx.lineWidth = 2;
        for (const side of [-1, 1]) {
          this.#roundedRectPath(ctx, side * w * 0.42 - 8, -h - 13, 16, 25, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = PALETTE.AMBER;
          ctx.beginPath();
          ctx.arc(side * w * 0.42, -h, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0d1520';
        }
      } else if (enemy.type === 'visor') {
        ctx.fillStyle = enemy.visorOpen ? 'rgba(37,99,235,0.12)' : 'rgba(147,197,253,0.72)';
        ctx.strokeStyle = colors.trim;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(dir > 0 ? w / 2 : -w / 2, -h - 8);
        ctx.lineTo(dir > 0 ? w / 2 + 10 : -w / 2 - 10, -h + 12);
        ctx.lineTo(dir > 0 ? w / 2 : -w / 2, -h + 28);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(147,197,253,0.24)';
        ctx.fillRect(-w * 0.31, -h - 12, w * 0.62, 5);
      } else if (enemy.type === 'phase') {
        ctx.save();
        ctx.globalAlpha = 0.42;
        ctx.strokeStyle = colors.trim;
        ctx.lineWidth = 2;
        ctx.strokeRect(-w / 2 - 8, -h - 24, w + 16, h + 24);
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.strokeStyle = colors.trim;
        ctx.lineWidth = 2;
        ctx.strokeRect(-w / 2 - 14, -h - 29, w + 28, h + 34);
        ctx.restore();
      }

      // Guard shield indicator
      if (enemy.type === 'visor' && !enemy.visorOpen) {
        ctx.fillStyle = 'rgba(147,197,253,0.72)';
        ctx.fillRect(dir > 0 ? w / 2 - 2 : -w / 2 - 8, -h - 7, 10, h - 8);
      }

      // Multi-HP armor pips
      if (enemy.maxHp > 1 && enemy.hp > 0) {
        for (let i = 0; i < enemy.maxHp; i++) {
          ctx.fillStyle = i < enemy.hp ? PALETTE.AMBER : 'rgba(255,255,255,0.2)';
          ctx.fillRect(-12 + i * 14, -h - 40, 10, 5);
        }
      }

      ctx.restore();
    }
  }

  #drawBoss(ctx, boss) {
    if (!boss) return;
    ctx.save();
    ctx.translate(boss.x, boss.y);

    const isFlash = boss.hitFlashTimer > 0;
    const isTelegraph = boss.state === 'TELEGRAPH_CHARGE';
    const phaseColors = {
      1: { body: '#6d28d9', core: PALETTE.CYAN },
      2: { body: '#be123c', core: PALETTE.AMBER },
      3: { body: '#991b1b', core: PALETTE.MAGENTA },
    };
    const style = phaseColors[boss.phase] || phaseColors[1];

    // Boss chassis
    ctx.fillStyle = isFlash ? '#ffffff' : style.body;
    ctx.strokeStyle = isTelegraph ? PALETTE.AMBER : style.core;
    ctx.lineWidth = isTelegraph ? 4 : 2.5;
    ctx.fillRect(-44, -92, 88, 76);
    ctx.strokeRect(-44, -92, 88, 76);

    // Shoulder pistons
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-56, -78, 12, 42);
    ctx.fillRect(44, -78, 12, 42);

    // Reactor Core
    ctx.fillStyle = style.core;
    ctx.beginPath();
    ctx.arc(0, -52, 16, 0, Math.PI * 2);
    ctx.fill();

    // Boss Health Bar above boss
    const barW = 110;
    const ratio = Math.max(0, boss.hp / boss.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(-barW / 2, -114, barW, 10);
    ctx.fillStyle = style.core;
    ctx.fillRect(-barW / 2, -114, barW * ratio, 10);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.strokeRect(-barW / 2, -114, barW, 10);

    if (isTelegraph) {
      ctx.fillStyle = PALETTE.AMBER;
      ctx.font = '700 14px Bahnschrift, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`! COUNTER ${boss.lane.toUpperCase()} !`, 0, -126);
    }

    ctx.restore();
  }

  #drawParticles(ctx, particles, rings, beats = []) {
    for (const beat of beats) {
      const alpha = Math.max(0, beat.ttl / beat.maxTtl);
      ctx.save();
      ctx.translate(beat.x, beat.y);
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = beat.color;
      ctx.shadowColor = beat.color;
      ctx.shadowBlur = beat.strong ? 18 : 10;
      ctx.lineWidth = beat.strong ? 4 : 3;
      ctx.beginPath();
      ctx.arc(0, 0, beat.radius, 0, Math.PI * 2);
      ctx.stroke();

      const rayCount = beat.strong ? 12 : 8;
      ctx.lineWidth = beat.strong ? 3 : 2;
      for (let i = 0; i < rayCount; i++) {
        const angle = (Math.PI * 2 * i) / rayCount;
        const inner = beat.radius * 0.72;
        const outer = beat.radius * (beat.strong ? 1.42 : 1.24);
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
        ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const r of rings) {
      const alpha = Math.max(0, r.ttl / r.maxTtl);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const p of particles) {
      const alpha = Math.max(0, p.ttl / p.maxTtl);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.restore();
    }
  }

  #drawLevelIntroBanner(ctx, snapshot, theme = THEME_CONFIG.cyber) {
    const t = snapshot.levelIntroTimer || 0;
    if (t <= 0 || !snapshot.levelConfig) return;

    const alpha = Math.min(1, t * 1.4);
    const bannerY = Math.max(58, ARENA_FLOOR_Y - 242);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = theme.bgTop;
    ctx.fillRect(PLAYER_X - 220, bannerY, 440, 74);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(PLAYER_X - 220, bannerY, 440, 74);

    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.AMBER;
    ctx.font = '700 17px Bahnschrift, "Segoe UI", sans-serif';
    ctx.fillText(
      `LEVEL ${String(snapshot.currentLevelNumber).padStart(2, '0')} — ${snapshot.levelTitle.toUpperCase()}`,
      PLAYER_X,
      bannerY + 30
    );
    ctx.fillStyle = PALETTE.WHITE;
    ctx.font = '500 12px Bahnschrift, "Segoe UI", sans-serif';
    ctx.fillText(snapshot.levelConfig.description, PLAYER_X, bannerY + 56);
    ctx.restore();
  }

  #drawOffscreenIndicators(ctx, snapshot) {
    const { viewLeft, viewRight, isPortrait } = this.viewport;
    if (!isPortrait) return;

    let leftThreat = false;
    let rightThreat = false;
    for (const enemy of snapshot.enemies || []) {
      if (enemy.state === 'defeated') continue;
      if (enemy.x < viewLeft + 16) leftThreat = true;
      if (enemy.x > viewRight - 16) rightThreat = true;
    }
    if (snapshot.boss && snapshot.boss.hp > 0) {
      if (snapshot.boss.x < viewLeft + 16) leftThreat = true;
      if (snapshot.boss.x > viewRight - 16) rightThreat = true;
    }
    if (!leftThreat && !rightThreat) return;

    const pulse = 0.55 + 0.45 * Math.sin(this.bgTime * 10);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = PALETTE.CORAL;
    ctx.font = '800 18px Bahnschrift, "Segoe UI", sans-serif';
    ctx.textBaseline = 'middle';
    if (leftThreat) {
      ctx.textAlign = 'left';
      ctx.fillText('◀ BOT', viewLeft + 14, ARENA_FLOOR_Y - 56);
    }
    if (rightThreat) {
      ctx.textAlign = 'right';
      ctx.fillText('BOT ▶', viewRight - 14, ARENA_FLOOR_Y - 56);
    }
    ctx.restore();
  }

  #drawFloatingTexts(ctx, floatingTexts) {
    for (const ft of floatingTexts) {
      const alpha = Math.max(0, Math.min(1, ft.ttl / ft.maxTtl));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 16px Bahnschrift, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#050814';
      ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  #drawTutorialCue(ctx, snapshot) {
    if (snapshot.currentLevelNumber === 1 && snapshot.player?.action === PLAYER_ACTION.IDLE) {
      const { viewBottom, isPortrait } = this.viewport;
      const cueY = isPortrait ? Math.min(viewBottom - 26, ARENA_FLOOR_Y + 96) : CANVAS_HEIGHT - 24;
      ctx.fillStyle = 'rgba(244, 247, 255, 0.78)';
      ctx.font = '600 14px Bahnschrift, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        isPortrait
          ? 'TAP LEFT OR RIGHT WHEN A BOT ENTERS STRIKE ZONE'
          : 'PRESS [A / ←] OR [D / →] WHEN A BOT ENTERS THE STRIKE BRACKET',
        PLAYER_X,
        cueY
      );
    }
  }
}
