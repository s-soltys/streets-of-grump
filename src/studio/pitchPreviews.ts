/**
 * Bespoke Looping 60fps HTML5 Canvas Motion Previews for Dev Studio Visual Pitches.
 *
 * Batches 05 and 07: Scenes, Hit Feel, Atmosphere & Combat Polish using real
 * game sprites and art for crisp Before/After Split-Wipe comparisons.
 */

import { getWeaponTiming, ITEM_DEFS } from '../data/items';
import { ENEMY_V4_FRAMES, HERO_V4_FRAMES } from '../data/spriteFrames';
import { resolveWeaponRigTransform } from '../data/weaponSockets';
import * as motion from '../systems/CombatMotion';
import { VISUAL_FLAG_BATCHES, type VisualFlagKey } from '../systems/VisualFlags';

const CELL = 120;
const DANNY_COLS = 10;
const CORNER_COLS = 6;

const heldImg = new Image();
const dannyImg = new Image();
const brianImg = new Image();
const cornerImg = new Image();
const bossImg = new Image();
const itemsImg = new Image();
const dannyPortImg = new Image();
const conePortImg = new Image();
const titleBgImg = new Image();
const cutsceneImg = new Image();
let assetsStarted = false;

export function ensurePreviewAssetsLoaded(): void {
  if (assetsStarted) return;
  assetsStarted = true;
  heldImg.src = '../assets/sprites/held-weapons.png';
  dannyImg.src = '../assets/sprites/hero-danny.png';
  brianImg.src = '../assets/sprites/hero-brian.png';
  cornerImg.src = '../assets/sprites/enemy-corner.png';
  bossImg.src = '../assets/sprites/boss-conehead.png';
  itemsImg.src = '../assets/sprites/items.png';
  dannyPortImg.src = '../assets/art/portrait-danny-anim.png';
  conePortImg.src = '../assets/art/portrait-boss-conehead-anim.png';
  titleBgImg.src = '../assets/art/title-bg.png';
  cutsceneImg.src = '../assets/art/cutscene-intro.png';
}

function drawCell(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cols: number,
  frame: number,
  x: number,
  groundY: number,
  z = 0,
  facing: 1 | -1 = 1,
  angleDeg = 0,
  alpha = 1,
  cellW = CELL,
  cellH = CELL,
  footY = 114
): void {
  if (!img.complete || img.naturalWidth <= 0) return;
  const sx = (frame % cols) * cellW;
  const sy = Math.floor(frame / cols) * cellH;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x), Math.round(groundY - z));
  if (angleDeg !== 0) {
    ctx.translate(0, -34);
    ctx.rotate((angleDeg * Math.PI) / 180);
    ctx.translate(0, 34);
  }
  ctx.scale(facing, 1);
  ctx.drawImage(img, sx, sy, cellW, cellH, -cellW / 2, -footY, cellW, cellH);
  ctx.restore();
}

function drawStreet(ctx: CanvasRenderingContext2D, w: number, h: number, groundY: number): void {
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#141c33';
  ctx.fillRect(0, groundY - 38, w, 26);
  ctx.fillStyle = '#1a223b';
  ctx.fillRect(0, groundY - 12, w, h - (groundY - 12));
  ctx.fillStyle = 'rgba(255, 207, 68, 0.25)';
  ctx.fillRect(0, groundY - 12, w, 1);
}

function drawShadow(ctx: CanvasRenderingContext2D, x: number, groundY: number, z = 0): void {
  ctx.fillStyle = 'rgba(5, 6, 14, 0.54)';
  ctx.beginPath();
  ctx.ellipse(Math.round(x), groundY + 2, Math.max(8, 17 - z * 0.14), 4, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawCross(ctx: CanvasRenderingContext2D, x: number, y: number, col = '#ffcf44', sz = 10): void {
  ctx.fillStyle = '#05060e';
  ctx.fillRect(Math.round(x) - 2, Math.round(y) - sz, 4, sz * 2);
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x) - sz, Math.round(y) - 2, sz * 2, 4);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(Math.round(x) - 3, Math.round(y) - 3, 6, 6);
}

const swordTiming = getWeaponTiming('hero_sword');
const sword = ITEM_DEFS.hero_sword;
const wield = [swordTiming.swing1Ms, swordTiming.swing2Ms, swordTiming.swing3Ms];
const combo = [185, 200, 300];
const attackNames = ['jab1', 'jab2', 'finisher'] as const;
const swingNames = ['weapon_swing_1', 'weapon_swing_2', 'weapon_swing_3'] as const;

// Reconstruct the unmodified clips at their registered rates. The proposed side
// samples the game's motion functions directly, including when seeking backwards.
function clip(seq: readonly number[], ms: number, fps: number): number {
  return seq[Math.min(seq.length - 1, Math.floor(ms * fps / 1000))];
}

function motionPreview(ctx: CanvasRenderingContext2D, key: VisualFlagKey, mode: string,
  seconds: number, cx: number, ground: number): void {
  const enabled = mode !== 'off';
  const loop = (seconds % 4) * 1000;
  const ms = loop % 2000;
  const dir = loop < 2000 ? 1 : -1;
  const hero = (frame: number, x: number, z = 0, facing: 1 | -1 = dir, angle = 0, offset = 0) => {
    drawShadow(ctx, x, ground, z);
    drawCell(ctx, dannyImg, DANNY_COLS, frame, x + offset * facing, ground, z, facing, angle * facing);
  };
  const enemy = (frame: number, x: number, z = 0, offset = 0, y = ground) => {
    drawShadow(ctx, x, y, z);
    drawCell(ctx, cornerImg, CORNER_COLS, frame, x - offset, y, z, -1);
  };

  if (key === 'comboPoses' || key === 'bladePath') {
    const armed = key === 'bladePath';
    const durations = armed ? wield : combo;
    let elapsed = ms - 230;
    let i = 0;
    let x = cx - dir * 22;
    // Integrate the same exponential step decay as P55 at 60 Hz.
    for (; i < 3 && elapsed >= 0; i++) {
      const ticks = Math.min(durations[i], elapsed) * 0.06;
      const decay = Math.pow(0.015, 1 / 60);
      x += dir * [65, 95, 145][i] / 60 * (1 - decay ** ticks) / (1 - decay);
      if (elapsed < durations[i]) break;
      elapsed -= durations[i];
    }
    let frame = armed ? 56 : 8;
    let offset = 0;
    let angle: number | undefined;
    let state: string = 'idle';
    let p = 0;
    if (i < 3 && elapsed >= 0) {
      p = elapsed / durations[i];
      if (armed) {
        const name = swingNames[i];
        state = name;
        const start = [0.22, 0.24, 0.32][i];
        const pose = enabled ? motion.bladePose(i + 1, p, start, [0.58, 0.6, 0.66][i], true, mode, -16, false) : undefined;
        const seq = HERO_V4_FRAMES[name];
        frame = pose?.frame ?? seq[Math.floor(p * seq.length)];
        const t = (p - (i === 2 ? 0.32 : 0.24)) / (i === 2 ? 0.68 : 0.76);
        offset = pose?.x ?? Math.round(t < 0 ? [-3, -2, -5][i] : i === 2 ? 10 * (1 - (1 - t) ** 4) : (5 + i * 2) * (1 - 2 ** (-10 * t)));
        angle = pose?.wrist;
      } else {
        const name = attackNames[i];
        const pose = enabled ? motion.comboPose(name, p, [0.14, 0.16, 0.24][i], [0.66, 0.68, 0.7][i], i < 2, true, mode) : undefined;
        frame = pose?.frame ?? clip(HERO_V4_FRAMES[name], elapsed, [24, 22, 20][i]);
        offset = pose?.x ?? (i === 2 ? 7 : 4);
      }
    }
    hero(frame, x, 0, dir, 0, offset);
    if (armed && heldImg.naturalWidth) {
      const rig = resolveWeaponRigTransform({ heroId: 'danny', state, frameIdx: frame, progress: p,
        timeMs: loop, facing: dir, anchorX: Math.round(x) + dir * offset, anchorY: ground, swingAngleDeg: angle });
      ctx.save();
      ctx.translate(rig.x, rig.y);
      ctx.rotate(rig.worldAngleDeg * Math.PI / 180);
      ctx.scale(dir, 1);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(heldImg, sword.heldFrame! * 60, 0, 60, 60, -12, -48, 60, 60);
      ctx.restore();
    }
  } else if (key === 'stridePhase') {
    const walk = Math.min(ms, 620) * 0.142;
    const run = Math.min(640, Math.max(0, ms - 620)) * 0.142 * 1.42;
    const sprint = ms >= 620;
    const phase = motion.advanceStride(walk / 74, run, 74 * 1.45);
    const baseline = sprint ? (run / (74 * 1.45) + Math.max(0, ms - 1260) * 0.65 * 15 / 8000) : walk / 74;
    // A tracking camera keeps both feet inside the wipe. Curb seams show
    // when travel stops while the player is still holding the direction.
    const travel = Math.round(dir * (walk + run));
    ctx.fillStyle = '#090e20';
    for (let x = -300; x < 640; x += 74) ctx.fillRect(x - travel, ground - 38, 2, 26);
    hero(motion.strideFrame(enabled ? phase : baseline % 1, sprint, true, mode), cx);
  } else if (key === 'groundTransitions') {
    const stop = ms >= 1200;
    const pivot = ms >= 600;
    const t = stop ? ms - 1200 : pivot ? ms - 600 : ms;
    const pose = enabled && pivot ? motion.plantPose(t, !stop, mode) : undefined;
    const x = cx + dir * (Math.max(0, 600 - Math.abs(ms - 600)) * 0.142 - 42);
    hero(pose?.frame ?? (stop ? 8 : motion.strideFrame((ms * 0.142 / 74) % 1, false, true, 'off')),
      x, 0, pivot ? (dir === 1 ? -1 : 1) : dir, 0, pose?.x);
  } else if (key === 'rollPhases') {
    const t = (loop % 1000) - 330;
    const facing = loop % 2000 < 1000 ? 1 : -1;
    const p = Math.min(1, Math.max(0, t / 260));
    const distance = 0.26 * 275 * (Math.min(p, 0.65) + Math.max(0, p - 0.65) * 0.55);
    const pose = enabled ? motion.rollPose(p, true, mode) : undefined;
    const frame = t < 0 || p >= 1 ? 8 : pose?.frame ?? clip(HERO_V4_FRAMES.dodge, t, 20);
    hero(frame, cx + facing * (distance - 30), 0, facing, 0, pose?.x);
  } else if (key === 'airPoses') {
    const t = Math.max(0, ms - 200);
    const z = Math.max(0, 0.368 * t - 0.0005175 * t * t);
    const vz = 368 - 1.035 * t;
    const elapsed = t - (dir === 1 ? 120 : 470);
    const pose = enabled && elapsed >= 0 && z > 0
      ? motion.airPose(Math.min(1, elapsed / 320), 0.12, 0.82, z, vz, false, true, mode) : undefined;
    const frame = z <= 0 ? (t > 710 && t < 766 ? 32 : 8) : elapsed >= 0
      ? pose?.frame ?? clip(HERO_V4_FRAMES.jump_kick, elapsed, 16)
      : t < 55 ? 32 : vz > 165 ? 11 : vz > 65 ? 70 : vz >= -65 ? 33 : 71;
    hero(frame, cx, z, dir, 0, pose?.x);
  } else if (key === 'throwDuet') {
    const t = ms - 250;
    const lift = Math.min(1, Math.max(0, t / 145));
    const p = Math.max(0, t / 380);
    const pose = enabled && t >= 0 && p < 1 ? motion.throwPose(lift, p, true, mode) : undefined;
    const hx = cx - 25 - Math.max(0, Math.min(1, (t - 180) / 550)) * 65;
    const flight = (t - 145) / 1000;
    const duration = (235 + Math.sqrt(235 ** 2 + 2 * 930 * 34)) / 930;
    const z = t < 0 ? 0 : flight < 0 ? 12 + Math.sin(lift * Math.PI / 2) * 22
      : Math.max(0, 34 + 235 * flight - 465 * flight ** 2);
    const lifting = enabled ? z < (mode === 'double_turn' ? 22 : 29) : t < 83;
    const ef = t < 0 ? 24 : flight < 0 ? (lifting ? 27 : 35)
      : flight >= duration ? 7 : enabled ? motion.tumbleFrame(flight / duration, mode) : 30 + Math.floor(flight * 15) % 4;
    enemy(ef, hx + (t < 0 ? 38 : 34 - lift * 16) + Math.max(0, Math.min(duration, flight)) * 305, z);
    const frame = t < 0 ? 89 : p >= 1 ? 8 : pose?.frame ?? (p < 0.38 ? 91 : p < 0.68 ? 26 : p < 0.88 ? 54 : 45);
    hero(frame, hx, 0, 1, 0, pose?.x);
  } else if (key === 'fallPoses') {
    const t = ms - 220;
    const bounce = t >= 448;
    const seconds = (bounce ? t - 448 : t) / 1000;
    const speed = bounce ? 112 : 232;
    const z = Math.max(0, speed * seconds - 517.5 * seconds ** 2);
    const vz = speed - 1035 * seconds;
    const pose = enabled ? motion.fallPose(true, z, vz, bounce, 860 - t, mode) : undefined;
    const active = t >= 0 && t < 860;
    hero(active ? pose?.frame ?? clip(HERO_V4_FRAMES.knockdown, t, 10) : 8,
      cx + dir * (26 - 52 * Math.min(1, Math.max(0, t / 660))), z, dir,
      active ? pose?.tilt ?? (z > 2 ? Math.min(12, Math.max(-14, -vz * 0.055)) : 0) : 0);
  } else if (key === 'enemyFootwork') {
    const dx = Math.min(ms, 1000) * 0.05;
    const dy = Math.max(0, ms - 1000) * 0.028;
    const sign = dir === 1 ? -1 : 1;
    const x = cx + sign * (25 - dx);
    const seq = ENEMY_V4_FRAMES.walk;
    const phase = dir === 1 ? 0 : motion.advanceStride(0, -50 + 28 * 1.35, 66);
    const retreat = motion.enemyStride(phase, sign * dx, 0, 66, seq, mode);
    const gait = dy > 0 ? motion.enemyStride(retreat.phase, 0, dir * dy, 66, seq, mode) : retreat;
    enemy(enabled ? gait.frame : seq[Math.floor(loop * 0.00605) % 8], x, 0, 0, ground - 15 + dir * (dy - 14));
  } else if (key === 'enemyContact') {
    const t = (loop % 1000) - 310;
    const seq = ENEMY_V4_FRAMES.attack1;
    const pose = enabled ? motion.enemyStrike(seq, 360 - t, 360, 200, mode) : undefined;
    const active = t >= 0 && t < 360;
    hero(t > 160 && t < 340 ? 15 : 8, cx - 32, 0, 1);
    enemy(active ? pose?.frame ?? clip(seq, t, 12) : 0, cx + 14, 0, active ? pose?.x : 0);
  }
}

export function renderPitchPreviewFrame(
  ctx: CanvasRenderingContext2D,
  flagKey: VisualFlagKey,
  variant: string,
  tSec: number,
  w: number,
  h: number
): void {
  ensurePreviewAssetsLoaded();
  const groundY = Math.round(h - 24);
  const cx = Math.round(w * 0.5);
  const u = (tSec % 3.2) / 3.2;

  drawStreet(ctx, w, h, groundY);
  if (VISUAL_FLAG_BATCHES[flagKey] === 'batch-07') {
    motionPreview(ctx, flagKey, variant, tSec, cx, groundY);
    return;
  }

  if (flagKey === 'perfectEvadeDrama') {
    const rollP = Math.min(1, u / 0.55);
    const hx = cx - 48 + rollP * 92;
    if (variant !== 'off' && u > 0.25 && u < 0.72) {
      drawCell(ctx, dannyImg, DANNY_COLS, 41, cx - 10, groundY, 0, 1, 0, 0.35);
      if (variant === 'mirror_phantom' && u > 0.45) {
        for (let s = 0; s < 6; s++) {
          const ang = (s / 6) * Math.PI * 2;
          const dist = (u - 0.45) * 90;
          ctx.fillStyle = s % 2 === 0 ? '#48e0f0' : '#ffffff';
          ctx.fillRect(
            Math.round(cx - 10 + Math.cos(ang) * dist),
            Math.round(groundY - 34 + Math.sin(ang) * dist),
            4,
            4
          );
        }
      }
      if (variant === 'time_snap') {
        ctx.strokeStyle = '#48e0f0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(hx, groundY - 28, 22 + (u - 0.25) * 50, 18 + (u - 0.25) * 40, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    drawShadow(ctx, cx - 64, groundY);
    drawCell(ctx, cornerImg, CORNER_COLS, 4, cx - 64, groundY, 0, 1);
    drawShadow(ctx, hx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, u < 0.55 ? 41 : 8, hx, groundY, 0, 1);
    return;
  }

  if (flagKey === 'cutscenePanelMotion') {
    const panX = variant === 'slow_pan' ? Math.sin(tSec * 1.4) * 8 : Math.sin(tSec * 1.2) * 2;
    const panelH = Math.round(h * 0.58);
    ctx.fillStyle = '#090a14';
    ctx.fillRect(0, 0, w, h);
    if (cutsceneImg.complete && cutsceneImg.naturalWidth > 0) {
      const zoom = variant === 'slow_pan' ? 1.05 : 1;
      const dw = w * zoom;
      const dh = panelH * zoom;
      ctx.drawImage(cutsceneImg, (w - dw) / 2 + panX, (panelH - dh) / 2 + 8, dw, dh);
    }
    if (variant === 'slow_pan') {
      ctx.fillStyle = '#ffcf44';
      ctx.fillRect(0, 8, w, 1);
      ctx.fillRect(0, panelH + 8, w, 1);
    }
    // Dialogue box & speaking portrait
    ctx.fillStyle = '#101324';
    ctx.fillRect(10, panelH + 14, w - 20, h - panelH - 22);
    ctx.strokeStyle = '#5c6896';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, panelH + 14, w - 20, h - panelH - 22);

    const pulse = variant === 'speaker_pulse' && u < 0.25 ? 1 + (1 - u / 0.25) * 0.14 : 1;
    const sz = Math.round(42 * pulse);
    const px = 40;
    const py = panelH + 40;
    ctx.strokeStyle = variant === 'speaker_pulse' && u < 0.14 ? '#ffffff' : '#ffcf44';
    ctx.lineWidth = 2;
    ctx.strokeRect(px - sz / 2 - 2, py - sz / 2 - 2, sz + 4, sz + 4);
    if (dannyPortImg.complete && dannyPortImg.naturalWidth > 0) {
      const frame = Math.floor(tSec * 6) % 3;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(dannyPortImg, frame * 96, 0, 96, 96, px - sz / 2, py - sz / 2, sz, sz);
    }
    ctx.fillStyle = '#ffcf44';
    ctx.font = 'bold 10px monospace';
    ctx.fillText('DANNY', 74, panelH + 34);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(74, panelH + 42, 110, 4);
    ctx.fillRect(74, panelH + 52, 82, 4);
    return;
  }

  if (flagKey === 'stageClearRankSlam') {
    ctx.fillStyle = '#0b0e1e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f5b942';
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    drawShadow(ctx, cx - 56, groundY - 4);
    drawCell(ctx, dannyImg, DANNY_COLS, 28, cx - 56, groundY - 4, 0, 1);

    const bx = cx + 44;
    const by = Math.round(h * 0.48);
    if (variant === 'neon_halo') {
      const p = 1 + 0.18 * Math.sin(tSec * 6);
      ctx.strokeStyle = 'rgba(255, 207, 68, 0.72)';
      ctx.fillStyle = 'rgba(255, 207, 68, 0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(bx, by, 34 * p, 26 * p, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    const slamP = Math.min(1, u / 0.25);
    const scale = variant === 'stamp_slam' ? 1 + (1 - slamP) * 1.3 : 1 + (1 - slamP) * 0.6;
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#0b0d18';
    ctx.fillRect(-24, -18, 48, 36);
    ctx.strokeStyle = '#ffcf44';
    ctx.lineWidth = 2;
    ctx.strokeRect(-24, -18, 48, 36);
    ctx.fillStyle = '#ffcf44';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('S', 0, 7);
    ctx.restore();
    ctx.textAlign = 'left';

    if (variant === 'stamp_slam' && u > 0.2 && u < 0.65) {
      const sp = (u - 0.2) / 0.45;
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        ctx.fillStyle = i % 3 === 0 ? '#ffcf44' : i % 3 === 1 ? '#ffffff' : '#48e0f0';
        ctx.fillRect(
          Math.round(bx + Math.cos(ang) * (20 + sp * 36)),
          Math.round(by + Math.sin(ang) * (16 + sp * 26)),
          4,
          2
        );
      }
    }
    return;
  }

  if (flagKey === 'bossSplashDrama') {
    ctx.fillStyle = '#090512';
    ctx.fillRect(0, 0, w, h);
    // Diagonal slash ribbon
    ctx.fillStyle = '#16050e';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.28);
    ctx.lineTo(w, h * 0.16);
    ctx.lineTo(w, h * 0.72);
    ctx.lineTo(0, h * 0.84);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.28);
    ctx.lineTo(w, h * 0.16);
    ctx.stroke();

    if (variant === 'diagonal_cut') {
      ctx.fillStyle = '#05060e';
      ctx.beginPath();
      ctx.moveTo(22, 16);
      ctx.lineTo(132, 16);
      ctx.lineTo(106, h - 16);
      ctx.lineTo(-4, h - 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(132, 16);
      ctx.lineTo(140, 16);
      ctx.lineTo(114, h - 16);
      ctx.lineTo(106, h - 16);
      ctx.closePath();
      ctx.fill();
    }

    const jitterX = variant === 'roar_shake' ? Math.sin(tSec * 52) * 1.8 : 0;
    const jitterY = variant === 'roar_shake' ? Math.cos(tSec * 64) * 1.3 : 0;
    const pulse = variant === 'roar_shake' ? 1 + 0.04 * Math.sin(tSec * 14) : 1;
    const psz = Math.round(68 * pulse);
    const px = 70 + jitterX;
    const py = h * 0.5 + jitterY;
    ctx.strokeStyle = '#ffcf44';
    ctx.lineWidth = 2;
    ctx.strokeRect(px - psz / 2 - 2, py - psz / 2 - 2, psz + 4, psz + 4);
    if (conePortImg.complete && conePortImg.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(conePortImg, 288, 0, 96, 96, px - psz / 2, py - psz / 2, psz, psz);
    }
    ctx.fillStyle = '#ff4c4c';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('BOSS CHALLENGER', 140, h * 0.4);
    ctx.fillStyle = '#ffcf44';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('CONEHEAD', 140, h * 0.56);
    return;
  }

  if (flagKey === 'assistCallFlash') {
    drawShadow(ctx, cx - 54, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, 8, cx - 54, groundY, 0, 1);
    const ax = cx + 26;
    if (u > 0.18 && u < 0.78) {
      const p = (u - 0.18) / 0.6;
      if (variant === 'accent_beam' && p < 0.45) {
        const bw = Math.round(28 * (1 - p / 0.45));
        ctx.fillStyle = 'rgba(72, 224, 240, 0.52)';
        ctx.fillRect(ax - bw / 2, 0, bw, groundY + 4);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.fillRect(ax - Math.max(1, bw / 4), 0, Math.max(2, bw / 2), groundY + 4);
        ctx.strokeStyle = '#48e0f0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(ax, groundY + 2, 18 + p * 44, 6 + p * 12, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (variant === 'twin_echo') {
        drawCell(ctx, brianImg, 8, 28, ax - 18, groundY, 12 + p * 10, 1, 0, 0.42);
        drawCell(ctx, brianImg, 8, 28, ax - 32, groundY, 24 + p * 16, 1, 0, 0.25);
      }
      drawShadow(ctx, ax, groundY);
      drawCell(ctx, brianImg, 8, 28, ax, groundY, 0, 1);
    }
    return;
  }

  if (flagKey === 'guardClashSparks') {
    const isBreak = u > 0.5;
    drawShadow(ctx, cx - 34, groundY);
    drawShadow(ctx, cx + 32, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, 18, cx - 34, groundY, 0, 1);
    drawCell(ctx, bossImg, 4, 7, cx + 32, groundY, 0, -1, 0, 1, 160, 160, 152);
    const ix = cx + 6;
    const iy = groundY - 40;
    if (variant !== 'off') {
      if (!isBreak && u > 0.12 && u < 0.4) {
        ctx.save();
        ctx.translate(ix, iy);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#48e0f0';
        ctx.fillRect(-14, -2, 28, 4);
        ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-14, -2, 28, 4);
        ctx.restore();
      } else if (isBreak && u < 0.85) {
        const p = (u - 0.5) / 0.35;
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          ctx.fillStyle = i % 2 === 0 ? '#ffcf44' : '#ffffff';
          ctx.fillRect(Math.round(ix + Math.cos(ang) * p * 34), Math.round(iy + Math.sin(ang) * p * 26), 6, 2);
        }
        if (variant === 'knock_wave') {
          ctx.strokeStyle = '#ffcf44';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(ix, iy, 10 + p * 38, 10 + p * 38, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    } else if (u > 0.12 && u < 0.35) {
      drawCross(ctx, ix, iy, '#99eeff', 7);
    }
    return;
  }

  if (flagKey === 'healPickupAura') {
    if (variant === 'soft_glow' && u > 0.2 && u < 0.85) {
      const p = (u - 0.2) / 0.65;
      ctx.strokeStyle = '#3be07e';
      ctx.fillStyle = 'rgba(59, 224, 126, 0.2)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, groundY + 2, 16 + p * 28, 6 + p * 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    drawShadow(ctx, cx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, 8, cx, groundY, 0, 1);
    if (u < 0.3 && itemsImg.complete && itemsImg.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(itemsImg, 0, 0, 36, 36, cx + 18, groundY - 26, 24, 24);
    }
    if (variant === 'emerald_rise' && u > 0.2) {
      for (let i = 0; i < 6; i++) {
        const sy = groundY - 10 - ((tSec * 48 + i * 18) % 52);
        const sx = cx + (i - 2.5) * 9;
        ctx.fillStyle = i % 2 === 0 ? '#3be07e' : '#ffffff';
        ctx.fillRect(Math.round(sx), Math.round(sy), 3, 3);
      }
    }
    return;
  }

  if (flagKey === 'specialCastRipple') {
    if (variant === 'flash_frame' && u > 0.15 && u < 0.35) {
      ctx.fillStyle = 'rgba(5, 6, 14, 0.56)';
      ctx.fillRect(0, 0, w, h);
    }
    if (variant === 'bloom_ripple' && u > 0.12 && u < 0.78) {
      const p = (u - 0.12) / 0.66;
      for (let i = 0; i < 2; i++) {
        const rp = Math.max(0, p - i * 0.12);
        ctx.strokeStyle = i === 0 ? '#ffffff' : '#ffcf44';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, groundY - 30, 18 + rp * 54, 12 + rp * 34, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let s = 0; s < 6; s++) {
        const ang = (s / 6) * Math.PI * 2;
        ctx.fillStyle = s % 2 === 0 ? '#ffcf44' : '#ffffff';
        ctx.fillRect(
          Math.round(cx + Math.cos(ang) * p * 44),
          Math.round(groundY - 30 + Math.sin(ang) * p * 32),
          4,
          2
        );
      }
    }
    drawShadow(ctx, cx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, u < 0.5 ? 25 : 8, cx, groundY, 0, 1);
    return;
  }

  if (flagKey === 'rainFloorRipples') {
    // Rain streaks across wet street
    ctx.fillStyle = 'rgba(168, 220, 255, 0.3)';
    for (let i = 0; i < 14; i++) {
      const rx = ((i * 29 - tSec * 36) % w + w) % w;
      const ry = ((i * 21 + tSec * 190) % groundY);
      ctx.fillRect(Math.round(rx), Math.round(ry), 1, 10);
    }
    if (variant === 'subtle_puddles') {
      for (let i = 0; i < 5; i++) {
        const cycle = (tSec * 0.8 + i * 0.21) % 1;
        ctx.strokeStyle = i % 2 === 0 ? `rgba(72, 224, 240, ${(1 - cycle) * 0.68})` : `rgba(255, 255, 255, ${(1 - cycle) * 0.6})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(38 + i * 58, groundY - 4 + (i % 2) * 10, 6 + cycle * 12, 2 + cycle * 4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (variant === 'mist_shimmer') {
      for (let i = 0; i < 5; i++) {
        const a = 0.16 + 0.22 * (0.5 + 0.5 * Math.sin(tSec * 3 + i * 1.3));
        const sx = 24 + i * 58 + Math.sin(tSec + i) * 10;
        ctx.fillStyle = i % 2 === 0 ? `rgba(72, 224, 240, ${a})` : `rgba(255, 207, 68, ${a})`;
        ctx.fillRect(Math.round(sx), groundY - 6 + (i % 2) * 12, 26, 2);
      }
    }
    drawShadow(ctx, cx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, Math.floor(tSec * 10) % 8, cx, groundY, 0, 1);
    return;
  }

  if (flagKey === 'heavyHitCameraKick') {
    const kickP = u > 0.28 && u < 0.52 ? 1 - (u - 0.28) / 0.24 : 0;
    const kickOx = variant !== 'off' ? Math.round(kickP * 8) : 0;
    const zoom = variant === 'punch_zoom' ? 1 + kickP * 0.045 : 1;
    ctx.save();
    ctx.translate(cx + kickOx, h / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-cx, -h / 2);
    drawStreet(ctx, w, h, groundY);
    drawShadow(ctx, cx - 26, groundY);
    drawShadow(ctx, cx + 28, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, u > 0.24 && u < 0.55 ? 20 : 8, cx - 26, groundY, 0, 1);
    drawCell(ctx, cornerImg, CORNER_COLS, u > 0.28 && u < 0.62 ? 23 : 0, cx + 28, groundY, 0, -1);
    if (u > 0.28 && u < 0.45) drawCross(ctx, cx + 8, groundY - 40, '#ffcf44', 12);
    ctx.restore();
    return;
  }

  if (flagKey === 'titleBackdropAlive') {
    if (titleBgImg.complete && titleBgImg.naturalWidth > 0) {
      ctx.drawImage(titleBgImg, 0, 0, w, h);
    }
    if (variant === 'neon_breathe') {
      const a = 0.14 + 0.14 * (0.5 + 0.5 * Math.sin(tSec * 2.2));
      ctx.fillStyle = `rgba(72, 224, 240, ${a})`;
      ctx.fillRect(0, h * 0.44, w, 24);
    } else if (variant === 'spotlight_sweep') {
      const sway = Math.sin(tSec * 1.1) * 28;
      ctx.fillStyle = 'rgba(255, 207, 68, 0.14)';
      ctx.beginPath();
      ctx.moveTo(54, 0);
      ctx.lineTo(14 + sway, h);
      ctx.lineTo(94 + sway, h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(72, 224, 240, 0.14)';
      ctx.beginPath();
      ctx.moveTo(w - 54, 0);
      ctx.lineTo(w - 94 - sway, h);
      ctx.lineTo(w - 14 - sway, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(10, 11, 20, 0.86)';
    ctx.fillRect(cx - 56, h * 0.34, 112, 64);
    ctx.strokeStyle = '#454e72';
    ctx.strokeRect(cx - 56, h * 0.34, 112, 64);
    if (variant === 'neon_breathe') {
      ctx.fillStyle = 'rgba(255, 207, 68, 0.25)';
      ctx.fillRect(cx - 50, h * 0.34 + 8, 100, 16);
      ctx.strokeStyle = '#ffcf44';
      ctx.strokeRect(cx - 50, h * 0.34 + 8, 100, 16);
    }
    ctx.fillStyle = '#ffcf44';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('> 1P GAME', cx, h * 0.34 + 20);
    ctx.fillStyle = '#dce2f5';
    ctx.fillText('2P CO-OP', cx, h * 0.34 + 38);
    ctx.textAlign = 'left';
    drawShadow(ctx, 42, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, 8, 42, groundY, 0, 1);
    return;
  }

  // knockdownDustWave
  const falling = u < 0.36;
  const ez = falling ? Math.round((1 - u / 0.36) * 44) : 0;
  drawShadow(ctx, cx, groundY, ez);
  drawCell(ctx, cornerImg, CORNER_COLS, falling ? 31 : 24, cx, groundY, ez, -1);
  if (!falling && u < 0.72) {
    const p = (u - 0.36) / 0.36;
    if (variant !== 'off') {
      ctx.strokeStyle = `rgba(255, 207, 68, ${1 - p})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, groundY + 1, 16 + p * 34, 5 + p * 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const dir = i === 0 ? -1 : 1;
        ctx.fillStyle = i === 1 ? '#ffcf44' : '#dbe2f4';
        ctx.fillRect(
          Math.round(cx + dir * (6 + i * 4 + p * 16)),
          Math.round(groundY - Math.sin(p * Math.PI) * (10 + i * 3)),
          3,
          3
        );
      }
    }
    if (variant === 'impact_flash' && p < 0.3) {
      ctx.fillStyle = '#05060e';
      ctx.fillRect(cx - 20, groundY - 2, 40, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 18, groundY - 1, 36, 3);
    }
  }
}

export function renderSplitComparison(
  ctx: CanvasRenderingContext2D,
  flagKey: VisualFlagKey,
  variant: string,
  variantLabel: string,
  splitRatio: number,
  tSec: number,
  w: number,
  h: number
): void {
  const splitX = Math.max(8, Math.min(w - 8, Math.round(w * splitRatio)));
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, splitX, h);
  ctx.clip();
  renderPitchPreviewFrame(ctx, flagKey, 'off', tSec, w, h);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(splitX, 0, w - splitX, h);
  ctx.clip();
  renderPitchPreviewFrame(ctx, flagKey, variant, tSec, w, h);
  ctx.restore();

  ctx.fillStyle = '#05060e';
  ctx.fillRect(splitX - 1, 0, 3, h);
  ctx.fillStyle = '#ffcf44';
  ctx.fillRect(splitX, 0, 1, h);

  ctx.font = 'bold 9px monospace';
  ctx.fillStyle = 'rgba(5, 6, 14, 0.78)';
  ctx.fillRect(4, 4, 46, 13);
  ctx.fillRect(w - 84, 4, 80, 13);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('BEFORE', 8, 13);
  ctx.fillStyle = '#48e0f0';
  ctx.fillText(variantLabel.slice(0, 12).toUpperCase(), w - 80, 13);
}
