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

    const theme = THEME_CONFIG[snapshot.preferences?.theme] || THEME_CONFIG.cyber;

    this.#drawArenaBackground(ctx, snapshot, theme);
    this.#drawStrikeZones(ctx, snapshot.player, theme);
    this.#drawHazards(ctx, snapshot.hazards || []);
    this.#drawEnemies(ctx, snapshot.enemies || []);
    this.#drawBoss(ctx, snapshot.boss || null);
    this.#drawPlayer(ctx, snapshot.player, snapshot.preferences);
    this.#drawParticles(ctx, snapshot.particles || [], snapshot.rings || []);
    this.#drawFloatingTexts(ctx, snapshot.floatingTexts || []);
    this.#drawLevelIntroBanner(ctx, snapshot, theme);
    this.#drawTutorialCue(ctx, snapshot);

    ctx.restore();
  }

  #drawArenaBackground(ctx, snapshot, theme) {
    const backgroundTop = snapshot.preferences?.backgroundColor || theme.bgTop;
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    grad.addColorStop(0, backgroundTop);
    grad.addColorStop(0.76, theme.bgBottom);
    grad.addColorStop(1, theme.bgTop);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Subtle cyber-dojo vertical light columns tinted by active theme
    ctx.save();
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = theme.accent;
    for (let x = 80; x < CANVAS_WIDTH; x += 160) {
      ctx.fillRect(x, 0, 2, ARENA_FLOOR_Y);
    }
    ctx.restore();

    // Horizon & perspective grid floor
    ctx.fillStyle = theme.bgBottom;
    ctx.fillRect(0, ARENA_FLOOR_Y, CANVAS_WIDTH, CANVAS_HEIGHT - ARENA_FLOOR_Y);

    ctx.strokeStyle = theme.grid;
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
    ctx.fillStyle = theme.rail;
    ctx.fillRect(0, ARENA_FLOOR_Y - 5, CANVAS_WIDTH, 8);
    ctx.fillStyle = theme.robot;
    ctx.fillRect(0, ARENA_FLOOR_Y - 2, CANVAS_WIDTH, 2);

    // Level banner watermark
    if (snapshot.levelTitle) {
      ctx.fillStyle = 'rgba(154, 173, 179, 0.30)';
      ctx.font = '600 14px Bahnschrift, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `SECTOR ${String(snapshot.currentLevelNumber || 1).padStart(2, '0')} // ${snapshot.levelTitle.toUpperCase()}`,
        PLAYER_X,
        44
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

    // Floor shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(player.x, ARENA_FLOOR_Y + 4, 34, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Legs / Thruster base
    ctx.fillStyle = '#26383d';
    const legWidth = avatar === 'sentinel' ? 16 : 14;
    ctx.fillRect(px - 18, py - 24, legWidth, 24);
    ctx.fillRect(px + 4, py - 24, legWidth, 24);
    ctx.fillStyle = accent;
    ctx.fillRect(px - 20, py - 6, 18, 6);
    ctx.fillRect(px + 2, py - 6, 18, 6);

    // Torso chassis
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
    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    if (avatar === 'chibi') {
      this.#roundedRectPath(ctx, px - 25, py - 74, 50, 52, 12);
      ctx.fill();
      ctx.stroke();
    } else {
      const bodyWidth = avatar === 'sentinel' ? 54 : 48;
      ctx.fillRect(px - bodyWidth / 2, py - 74, bodyWidth, 52);
      ctx.strokeRect(px - bodyWidth / 2, py - 74, bodyWidth, 52);
      if (avatar === 'sentinel') {
        ctx.fillStyle = '#1d2c31';
        ctx.fillRect(px - 34, py - 70, 10, 28);
        ctx.fillRect(px + 24, py - 70, 10, 28);
      }
    }

    // Chest reactor core
    ctx.fillStyle = player.action === PLAYER_ACTION.WHIFF_RECOVERY ? PALETTE.AMBER : accent;
    ctx.beginPath();
    ctx.arc(px, py - 48, 9, 0, Math.PI * 2);
    ctx.fill();

    // Head & glowing visor
    ctx.fillStyle = avatar === 'sentinel' ? '#22353a' : '#31494d';
    const headWidth = avatar === 'chibi' ? 42 : avatar === 'sentinel' ? 42 : 36;
    const headX = px - headWidth / 2;
    if (avatar === 'chibi') {
      this.#roundedRectPath(ctx, headX, py - 104, headWidth, 32, 10);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillRect(headX, py - 102, headWidth, 26);
      ctx.strokeRect(headX, py - 102, headWidth, 26);
    }

    // Antenna
    ctx.strokeStyle = accent;
    ctx.beginPath();
    ctx.moveTo(px, py - (avatar === 'chibi' ? 104 : 102));
    ctx.lineTo(px, py - (avatar === 'chibi' ? 110 : avatar === 'sentinel' ? 118 : 114));
    ctx.stroke();
    ctx.fillStyle = avatar === 'sentinel' ? PALETTE.MAGENTA : PALETTE.AMBER;
    ctx.beginPath();
    ctx.arc(px, py - (avatar === 'chibi' ? 112 : avatar === 'sentinel' ? 120 : 116), 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Visor oriented toward facing direction
    ctx.fillStyle = player.hitFlashTimer > 0 ? '#ffffff' : accent;
    const visorWidth = avatar === 'sentinel' ? 22 : 14;
    ctx.fillRect(px + (dir > 0 ? -2 : -visorWidth + 2), py - 94, visorWidth, avatar === 'chibi' ? 7 : 8);

    // Piston Punch Arm
    const ext = player.getPunchExtension ? player.getPunchExtension() : 0;
    const armBaseX = px + dir * 20;
    const armY = py - 56;
    const reach = 18 + ext * 76;

    // Piston shaft
    ctx.strokeStyle = '#9bb8b4';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(armBaseX, armY);
    ctx.lineTo(armBaseX + dir * reach, armY);
    ctx.stroke();

    // Boxing power glove (universal rounded-rect path for full webview compatibility)
    const fistX = armBaseX + dir * reach;
    ctx.fillStyle = player.action === PLAYER_ACTION.PUNCH_ACTIVE ? PALETTE.AMBER : accent;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    this.#roundedRectPath(ctx, fistX - 12, armY - 13, 24, 26, 6);
    ctx.fill();
    ctx.stroke();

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

      // Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.ellipse(0, 4, 24, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Treads / Legs
      ctx.fillStyle = '#1b2438';
      ctx.fillRect(-18, -16, 36, 16);
      ctx.fillStyle = colors.trim;
      ctx.fillRect(-14, -6, 8, 4);
      ctx.fillRect(6, -6, 8, 4);

      // Chassis
      const w = enemy.type === 'heavy' ? 46 : 38;
      const h = enemy.type === 'heavy' ? 54 : 46;
      ctx.fillStyle = isFlash ? '#ffffff' : colors.body;
      ctx.strokeStyle = inStrike ? PALETTE.AMBER : colors.trim;
      ctx.lineWidth = inStrike ? 3 : 1.5;
      ctx.fillRect(-w / 2, -16 - h, w, h);
      ctx.strokeRect(-w / 2, -16 - h, w, h);

      // Visor / Guard shield indicator
      if (enemy.type === 'visor' && !enemy.visorOpen) {
        ctx.fillStyle = PALETTE.CYAN;
        ctx.fillRect(dir > 0 ? w / 2 - 4 : -w / 2 - 6, -16 - h + 4, 10, h - 8);
      } else {
        ctx.fillStyle = isFlash ? PALETTE.AMBER : '#0b1020';
        ctx.fillRect(dir > 0 ? 0 : -14, -16 - h + 10, 14, 10);
        ctx.fillStyle = PALETTE.AMBER;
        ctx.fillRect(dir > 0 ? 4 : -10, -16 - h + 13, 6, 4);
      }

      // Multi-HP pip indicator for Armored Heavy
      if (enemy.maxHp > 1 && enemy.hp > 0) {
        for (let i = 0; i < enemy.maxHp; i++) {
          ctx.fillStyle = i < enemy.hp ? PALETTE.AMBER : 'rgba(255,255,255,0.2)';
          ctx.fillRect(-12 + i * 14, -26 - h, 10, 5);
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

  #drawParticles(ctx, particles, rings) {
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
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = theme.bgTop;
    ctx.fillRect(PLAYER_X - 240, 128, 480, 74);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(PLAYER_X - 240, 128, 480, 74);

    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.AMBER;
    ctx.font = '700 18px Bahnschrift, "Segoe UI", sans-serif';
    ctx.fillText(
      `LEVEL ${String(snapshot.currentLevelNumber).padStart(2, '0')} — ${snapshot.levelTitle.toUpperCase()}`,
      PLAYER_X,
      158
    );
    ctx.fillStyle = PALETTE.WHITE;
    ctx.font = '500 13px Bahnschrift, "Segoe UI", sans-serif';
    ctx.fillText(snapshot.levelConfig.description, PLAYER_X, 184);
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
      ctx.fillStyle = 'rgba(244, 247, 255, 0.78)';
      ctx.font = '600 14px Bahnschrift, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        'PRESS [A / ←] OR [D / →] WHEN A BOT ENTERS THE STRIKE BRACKET',
        PLAYER_X,
        CANVAS_HEIGHT - 24
      );
    }
  }
}
