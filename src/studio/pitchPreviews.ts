/**
 * Bespoke Looping 60fps HTML5 Canvas Motion Previews for Dev Studio Visual Pitches.
 *
 * Batches 05 and 07: Scenes, Hit Feel, Atmosphere & Combat Polish using real
 * game sprites and art for crisp Before/After Split-Wipe comparisons.
 */

import {
  FX_FRAMES,
  HELD_WEAPON_FRAMES,
  HERO_V4_FRAMES,
  PROP_FRAMES
} from '../data/spriteFrames';
import { foleySamples } from '../audio/combatFoley';
import type { SfxName } from '../audio/sfx';
import * as motion from '../systems/CombatMotion';
import { PARTICLE_MS, paintParticle, type ParticleKind } from '../systems/CombatParticles';
import { VISUAL_FLAG_BATCHES, type VisualFlagKey } from '../systems/VisualFlags';

const CELL = 120;
const DANNY_COLS = 10;
const HERO_V3_COLS = 8;
const CORNER_COLS = 6;
const ENEMY_EXT_COLS = 4;
const BOSS_EXT_COLS = 4;
const PROPS_COLS = 17;
const FX_COLS = 6;
const WEAPONS_COLS = 12;

const dannyImg = new Image();
const brianImg = new Image();
const arinImg = new Image();
const cornerImg = new Image();
const subcrawlImg = new Image();
const bossImg = new Image();
const propsImg = new Image();
const fxImg = new Image();
const weaponsImg = new Image();
const itemsImg = new Image();
const dannyPortImg = new Image();
const conePortImg = new Image();
const titleBgImg = new Image();
const cutsceneImg = new Image();
let assetsStarted = false;

export function ensurePreviewAssetsLoaded(): void {
  if (assetsStarted) return;
  assetsStarted = true;
  dannyImg.src = '../assets/sprites/hero-danny.png';
  brianImg.src = '../assets/sprites/hero-brian.png';
  arinImg.src = '../assets/sprites/hero-arin.png';
  cornerImg.src = '../assets/sprites/enemy-corner.png';
  subcrawlImg.src = '../assets/sprites/enemy-subcrawl.png';
  bossImg.src = '../assets/sprites/boss-conehead.png';
  propsImg.src = '../assets/sprites/props.png';
  fxImg.src = '../assets/sprites/fx.png';
  weaponsImg.src = '../assets/sprites/held-weapons.png';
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
  footY = 114,
  pivotY = -34
): void {
  if (!img.complete || img.naturalWidth <= 0) return;
  const sx = (frame % cols) * cellW;
  const sy = Math.floor(frame / cols) * cellH;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x), Math.round(groundY - z));
  if (angleDeg !== 0) {
    if (pivotY !== 0) ctx.translate(0, pivotY);
    ctx.rotate((angleDeg * Math.PI) / 180);
    if (pivotY !== 0) ctx.translate(0, -pivotY);
  }
  ctx.scale(facing, 1);
  ctx.drawImage(img, sx, sy, cellW, cellH, -cellW / 2, -footY, cellW, cellH);
  ctx.restore();
}

function drawTintedGhost(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cols: number,
  frame: number,
  x: number,
  groundY: number,
  facing: 1 | -1,
  angleDeg: number,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  drawCell(ctx, img, cols, frame, x, groundY, 0, facing, angleDeg, alpha, CELL, CELL, 114, 0);
  ctx.save();
  ctx.fillStyle = `rgba(72, 224, 240, ${alpha * 0.42})`;
  ctx.beginPath();
  ctx.ellipse(Math.round(x), groundY - 26, 15, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFxFrame(
  ctx: CanvasRenderingContext2D,
  frame: number,
  x: number,
  y: number,
  scaleX: number,
  scaleY: number,
  alpha: number
): void {
  if (!fxImg.complete || fxImg.naturalWidth <= 0 || alpha <= 0.01) return;
  const sx = (frame % FX_COLS) * 72;
  const sy = Math.floor(frame / FX_COLS) * 72;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(scaleX, scaleY);
  ctx.drawImage(fxImg, sx, sy, 72, 72, -36, -36, 72, 72);
  ctx.restore();
}

function drawPixelImpactBurst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: 1 | -1,
  color: string,
  heavy: boolean,
  t: number
): void {
  if (t < 0 || t >= 1) return;
  const rx = Math.round(x + dir * (heavy ? 5 : 3));
  const ry = Math.round(y);
  const arm = heavy ? 22 : 14;
  const thick = heavy ? 4 : 3;
  const diag = heavy ? 11 : 7;
  const sc = 0.65 + (heavy ? 0.53 : 0.43) * (1 - (1 - t) ** 2);
  ctx.save();
  ctx.globalAlpha = 1 - t;
  ctx.translate(rx, ry);
  ctx.scale(sc, sc);
  ctx.fillStyle = '#05060e';
  ctx.fillRect(-arm - 1, -thick / 2 - 1, arm * 2 + 2, thick + 2);
  ctx.fillRect(-thick / 2 - 1, -arm - 1, thick + 2, arm * 2 + 2);
  ctx.fillRect(-diag - 1, -diag - 1, diag * 2 + 2, diag * 2 + 2);
  ctx.fillStyle = color;
  ctx.fillRect(-arm + (dir === 1 ? 2 : -4), -Math.floor(thick / 2), arm * 2 + (dir === 1 ? 4 : 2), thick);
  ctx.fillRect(-Math.floor(thick / 2), -arm, thick, arm * 2);
  const dInner = heavy ? 8 : 5;
  ctx.fillRect(-dInner, -dInner, dInner * 2, dInner * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-dInner + 2, -dInner + 2, (dInner - 2) * 2, (dInner - 2) * 2);
  ctx.fillRect(-arm + 4, -1, arm * 2 - 8, 2);
  ctx.fillRect(-1, -arm + 4, 2, arm * 2 - 8);
  const tickOff = heavy ? 15 : 10;
  ctx.fillStyle = '#ffcf44';
  ctx.fillRect(-tickOff, -tickOff, 3, 3);
  ctx.fillRect(tickOff - 2, -tickOff, 3, 3);
  ctx.fillRect(-tickOff, tickOff - 2, 3, 3);
  ctx.fillRect(tickOff - 2, tickOff - 2, 3, 3);
  ctx.restore();
}

function drawPixelSparks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: 1 | -1,
  color: string,
  burst: boolean,
  t: number
): void {
  if (t < 0 || t >= 1) return;
  const n = burst ? 7 : 5;
  const u = 1 - (1 - t) ** 2;
  for (let i = 0; i < n; i++) {
    const ang = burst
      ? (i / n) * Math.PI * 2 + 0.15
      : (dir === 1 ? 0 : Math.PI) + ((i / (n - 1)) - 0.5) * 1.15;
    const dist = (burst ? 26 : 30) + ((i * 11) % 18);
    const sx = Math.round(x + Math.cos(ang) * dist * u);
    const sy = Math.round(y + Math.sin(ang) * dist * u + (burst ? 12 * u : 0));
    ctx.save();
    ctx.globalAlpha = 1 - t;
    ctx.translate(sx, sy);
    ctx.rotate(ang);
    ctx.fillStyle = i % 2 === 0 ? '#ffffff' : color;
    const bw = (burst ? 4 : 7) * (1 - 0.65 * t);
    const bh = burst ? 4 : 2;
    ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
    ctx.restore();
  }
}

function drawSmoothParticle(
  ctx: CanvasRenderingContext2D,
  kind: ParticleKind,
  mode: string,
  x: number,
  y: number,
  dir: 1 | -1,
  t: number,
  scale = 1
): void {
  if (t < 0 || t >= 1) return;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(dir * scale, scale);
  paintParticle(ctx, kind, mode, t);
  ctx.restore();
}

const envelopeCache = new Map<string, number[]>();

function getWaveformEnvelope(name: SfxName, mode: string, bins = 64): number[] {
  const key = `${name}:${mode}:${bins}`;
  const cached = envelopeCache.get(key);
  if (cached) return cached;
  const out: number[] = [];
  if (mode === 'off') {
    // Baseline synthetic FM sweep envelope for clear visual comparison against foley PCM
    for (let i = 0; i < bins; i++) {
      const u = i / bins;
      const decay =
        name === 'weapon_hit_blade' ? 3.8 : name === 'weapon_hit_metal' ? 4.4 : name === 'hit_heavy' ? 4.1 : name === 'dodge_roll' ? 5.0 : 6.2;
      const mod = 0.72 + 0.28 * Math.sin(u * 26);
      out.push(Math.min(1, Math.exp(-u * decay) * mod * (name === 'punch_light' ? 0.62 : 0.9)));
    }
  } else {
    const pcm = foleySamples(name, mode);
    const step = Math.floor(pcm.length / bins);
    for (let i = 0; i < bins; i++) {
      let peak = 0;
      const start = i * step;
      for (let j = 0; j < step; j++) {
        const v = Math.abs(pcm[start + j] ?? 0);
        if (v > peak) peak = v;
      }
      out.push(peak);
    }
  }
  envelopeCache.set(key, out);
  return out;
}

function drawFoleyMonitor(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  name: SfxName,
  mode: string,
  progress: number,
  label: string
): void {
  const bx = 10;
  const by = h - 42;
  const bw = w - 20;
  const bh = 36;
  ctx.fillStyle = '#070a14';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = mode === 'off' ? '#475569' : '#48e0f0';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx, by, bw, bh);

  const env = getWaveformEnvelope(name, mode, 64);
  const midY = by + bh * 0.54;
  const barW = (bw - 12) / env.length;
  for (let i = 0; i < env.length; i++) {
    const u = i / env.length;
    const amp = Math.max(1, Math.round(env[i] * (bh * 0.4)));
    ctx.fillStyle = u <= progress ? (mode === 'off' ? '#94a3b8' : '#ffcf44') : mode === 'off' ? '#334155' : '#256b7d';
    ctx.fillRect(Math.round(bx + 6 + i * barW), Math.round(midY - amp), Math.max(1, Math.floor(barW) - 1), amp * 2);
  }

  const headX = Math.round(bx + 6 + Math.min(1, Math.max(0, progress)) * (bw - 12));
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(headX, by + 2, 1, bh - 4);

  ctx.font = 'bold 8px monospace';
  ctx.fillStyle = mode === 'off' ? '#cbd5e1' : '#48e0f0';
  ctx.fillText(label, bx + 6, by + 10);
}

function rollTravel(p: number): number {
  return (Math.min(p, 0.65) + Math.max(0, p - 0.65) * 0.55) / 0.8425;
}

function renderBatch08Preview(
  ctx: CanvasRenderingContext2D,
  flagKey: VisualFlagKey,
  variant: string,
  tSec: number,
  w: number,
  h: number,
  cx: number,
  groundY: number
): void {
  const half = tSec % 2;
  const second = (tSec % 4) >= 2;

  if (flagKey === 'rollAxis') {
    const hero: 'brian' | 'danny' = second ? 'danny' : 'brian';
    const dir: 1 | -1 = second ? -1 : 1;
    const img = hero === 'danny' ? dannyImg : brianImg;
    const cols = hero === 'danny' ? DANNY_COLS : HERO_V3_COLS;
    const p = Math.min(0.999, Math.max(0, (half - 0.25) / 1.35));
    const idle = half < 0.25 || half > 1.6;
    const travel = rollTravel(p);
    const x = cx + dir * (-56 + travel * 112);

    // Road contact guideline so grounding differences read clearly
    ctx.fillStyle = 'rgba(72, 224, 240, 0.45)';
    ctx.fillRect(16, groundY, w - 32, 1);

    drawShadow(ctx, x, groundY);
    if (idle) {
      drawCell(ctx, img, cols, 8, x, groundY, 0, dir, 0, 1, CELL, CELL, 114, 0);
    } else {
      const pose = variant !== 'off'
        ? motion.shoulderRoll(p, hero, variant)
        : motion.rollPose(p, hero === 'danny');
      drawCell(ctx, img, cols, pose.frame, x + pose.x * dir, groundY + (pose.y ?? 0), 0, dir, (pose.tilt ?? 0) * dir, 1, CELL, CELL, 114, 0);
    }
    ctx.font = 'bold 8px monospace';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(hero.toUpperCase(), 8, h - 6);
    return;
  }

  if (flagKey === 'rollTrace') {
    const dir: 1 | -1 = second ? -1 : 1;
    const p = Math.min(0.999, Math.max(0, (half - 0.25) / 1.2));
    const idle = half < 0.25 || half > 1.45;
    const xAt = (q: number) => cx + dir * (-58 + rollTravel(q) * 116);
    const x = idle ? (half < 0.25 ? cx - dir * 58 : cx + dir * 58) : xAt(p);
    drawShadow(ctx, x, groundY);
    if (!idle && variant !== 'clean') {
      const ghosts = variant === 'brief' ? [0.42] : [0.16, 0.42];
      const life = variant === 'brief' ? 0.28 : 0.69;
      const baseAlpha = variant === 'brief' ? 0.22 : 0.42;
      for (const gp of ghosts) {
        const age = p - gp;
        if (age >= 0 && age < life) {
          const gPose = motion.rollPose(gp, true);
          drawTintedGhost(ctx, dannyImg, DANNY_COLS, gPose.frame, xAt(gp) + gPose.x * dir, groundY, dir, 0, baseAlpha * (1 - age / life));
        }
      }
    }
    if (idle) {
      drawCell(ctx, dannyImg, DANNY_COLS, 8, x, groundY, 0, dir, 0, 1, CELL, CELL, 114, 0);
    } else {
      const pose = motion.rollPose(p, true);
      drawCell(ctx, dannyImg, DANNY_COLS, pose.frame, x + pose.x * dir, groundY, 0, dir, 0, variant === 'clean' ? 1 : 0.88, CELL, CELL, 114, 0);
    }
    return;
  }

  if (flagKey === 'airAnchor') {
    const hero = second ? 'arin' : 'brian';
    const img = second ? arinImg : brianImg;
    const dir: 1 | -1 = second ? -1 : 1;
    const dur = 0.71;
    const tAir = half - 0.35;
    const airborne = tAir >= 0 && tAir < dur;
    const v0 = 367.425;
    const g = 1035;
    const z = airborne ? Math.max(0, v0 * tAir - 0.5 * g * tAir * tAir) : 0;
    const vz = airborne ? v0 - g * tAir : 0;
    const x = cx + dir * (-34 + Math.max(0, Math.min(1, tAir / dur)) * 68);
    let frame = 8;
    let dx = 0;
    if (airborne) {
      const pAir = tAir / dur;
      if (pAir >= 0.28 && pAir <= 0.82) {
        const kp = (pAir - 0.28) / 0.54;
        const ap = motion.airPose(kp, 0.16, 0.78, z, vz, false, false);
        frame = ap.frame;
        dx = ap.x;
      } else {
        frame = tAir < 0.055 ? 32 : vz > 85 ? 11 : Math.abs(vz) <= 85 ? 33 : 12;
      }
    }
    const shiftY = airborne ? motion.airShift(hero, frame, z, variant) : 0;
    drawShadow(ctx, x, groundY, z);
    drawCell(ctx, img, HERO_V3_COLS, frame, x + dx * dir, groundY + shiftY, z, dir);
    ctx.fillStyle = 'rgba(255, 207, 68, 0.45)';
    ctx.fillRect(Math.round(x - 18), Math.round(groundY - z - 47), 36, 1);
    ctx.font = 'bold 8px monospace';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(hero.toUpperCase(), 8, h - 6);
    return;
  }

  if (flagKey === 'foeFollowThrough') {
    const boss = second;
    const duration = boss ? 440 : 360;
    const threshold = boss ? 240 : 200;
    const elapsedMs = (half - 0.35) * 1000;
    const attacking = elapsedMs >= 0 && elapsedMs < duration;
    const remaining = duration - elapsedMs;
    const fx = cx + 26;
    drawShadow(ctx, cx - 36, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, attacking && remaining < threshold ? 15 : 8, cx - 36, groundY, 0, 1);
    drawShadow(ctx, fx, groundY);
    if (attacking) {
      const pose = variant !== 'off'
        ? motion.compactStrike(remaining, duration, threshold, boss, boss, variant)
        : { frame: boss ? 5 : 4, x: 0 };
      if (boss) {
        drawCell(ctx, bossImg, BOSS_EXT_COLS, pose.frame, fx - pose.x, groundY, 0, -1, 0, 1, 160, 160, 152);
      } else {
        drawCell(ctx, subcrawlImg, ENEMY_EXT_COLS, pose.frame, fx - pose.x, groundY, 0, -1);
      }
      if (remaining < threshold && remaining > threshold - 90) {
        drawCross(ctx, cx - 12, groundY - 40, '#ffcf44', 8);
      }
    } else if (boss) {
      drawCell(ctx, bossImg, BOSS_EXT_COLS, 0, fx, groundY, 0, -1, 0, 1, 160, 160, 152);
    } else {
      drawCell(ctx, subcrawlImg, ENEMY_EXT_COLS, 0, fx, groundY, 0, -1);
    }
    return;
  }

  if (flagKey === 'specialMotion') {
    const defensive = second;
    const duration = defensive ? 360 : 420;
    const elapsedMs = (half - 0.25) * 1000;
    const active = elapsedMs >= 0 && elapsedMs < duration;
    const p = Math.min(0.999, Math.max(0, elapsedMs / duration));
    const released = !defensive && elapsedMs >= 180;
    let frame = 8;
    let dx = 0;
    if (active) {
      if (variant !== 'off') {
        const sp = motion.specialPose(defensive, p, released, true, variant);
        frame = sp.frame;
        dx = sp.x;
      } else {
        const seq = defensive ? HERO_V4_FRAMES.special_def : HERO_V4_FRAMES.special_off;
        frame = clip(seq, elapsedMs, 20);
      }
    }
    drawShadow(ctx, cx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, frame, cx + dx, groundY, 0, 1);
    if (!defensive && released && elapsedMs < 420) {
      const bx = cx + 24 + ((elapsedMs - 180) / 240) * 90;
      ctx.fillStyle = '#48e0f0';
      ctx.beginPath();
      ctx.ellipse(Math.round(bx), groundY - 38, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (defensive && active) {
      ctx.strokeStyle = 'rgba(255, 207, 68, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, groundY - 32, 26 + p * 22, 16 + p * 12, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    return;
  }

  if (flagKey === 'sparkTrails') {
    const heavy = second;
    const hitT = (half - 0.35) / (PARTICLE_MS.sparkTrails / 1000 * 1.45);
    const hit = hitT >= 0 && hitT < 1;
    drawShadow(ctx, cx - 28, groundY);
    drawShadow(ctx, cx + 28, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, half >= 0.3 && half < 0.65 ? (heavy ? 20 : 17) : 8, cx - 28, groundY, 0, 1);
    drawCell(ctx, cornerImg, CORNER_COLS, hit ? 6 : 0, cx + 28, groundY, 0, -1);
    if (hit) {
      if (variant === 'off') {
        drawPixelSparks(ctx, cx + 10, groundY - 40, 1, heavy ? '#ffcf44' : '#99eeff', heavy, hitT);
      } else {
        drawSmoothParticle(ctx, 'sparkTrails', variant, cx + 10, groundY - 40, 1, hitT, heavy ? 1.1 : 0.9);
      }
    }
    return;
  }

  if (flagKey === 'footPlumes') {
    const rolling = second;
    const prog = Math.min(1, half / 1.8);
    const hx = cx - 64 + prog * 128;
    drawShadow(ctx, hx, groundY);
    if (rolling) {
      const rp = (half % 0.9) / 0.9;
      const pose = motion.shoulderRoll(rp, 'danny', 'shoulder');
      drawCell(ctx, dannyImg, DANNY_COLS, pose.frame, hx + pose.x, groundY + (pose.y ?? 0), 0, 1, pose.tilt ?? 0, 1, CELL, CELL, 114, 0);
    } else {
      const seq = HERO_V4_FRAMES.sprint;
      drawCell(ctx, dannyImg, DANNY_COLS, seq[Math.floor(half * 14) % seq.length], hx, groundY, 0, 1);
    }
    for (let i = 0; i < 3; i++) {
      const spawn = 0.15 + i * 0.45;
      const dt = (half - spawn) / (PARTICLE_MS.footPlumes / 1000 * 1.45);
      if (dt >= 0 && dt < 1) {
        const sx = cx - 64 + Math.min(1, spawn / 1.8) * 128 - 10;
        if (variant === 'off') {
          drawFxFrame(ctx, FX_FRAMES.dust_puff[0], sx, groundY - 6 - dt * 4, 0.75 + dt * 0.65, 0.8 + dt * 0.35, 0.85 * (1 - dt));
        } else {
          drawSmoothParticle(ctx, 'footPlumes', variant, sx, groundY - 2, 1, dt, 1);
        }
      }
    }
    return;
  }

  if (flagKey === 'contactLight') {
    const heavy = second;
    const hitT = (half - 0.32) / (PARTICLE_MS.contactLight / 1000 * 1.8);
    const hit = hitT >= 0 && hitT < 1;
    drawShadow(ctx, cx - 28, groundY);
    drawShadow(ctx, cx + 28, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, half >= 0.25 && half < 0.65 ? (heavy ? 20 : 23) : 8, cx - 28, groundY, 0, 1);
    if (!heavy && weaponsImg.complete && weaponsImg.naturalWidth > 0) {
      drawCell(ctx, weaponsImg, WEAPONS_COLS, HELD_WEAPON_FRAMES.hero_sword, cx - 8, groundY - 40, 0, 1, 56, 1, 60, 60, 48, 0);
    }
    drawCell(ctx, cornerImg, CORNER_COLS, hit ? 6 : 0, cx + 28, groundY, 0, -1);
    if (hit) {
      if (variant === 'off') {
        drawPixelImpactBurst(ctx, cx + 8, groundY - 40, 1, heavy ? '#ffcf44' : '#48e0f0', heavy, hitT);
      } else {
        drawSmoothParticle(ctx, 'contactLight', variant, cx + 8, groundY - 40, 1, hitT, heavy ? 1 : 0.8);
      }
    }
    return;
  }

  if (flagKey === 'landingCloud') {
    const enemy = second;
    const fallT = Math.min(1, half / 0.48);
    const falling = half < 0.48;
    const z = falling ? Math.round((1 - fallT * fallT) * 48) : 0;
    const cloudT = (half - 0.48) / (PARTICLE_MS.landingCloud / 1000 * 1.6);
    drawShadow(ctx, cx, groundY, z);
    if (enemy) {
      drawCell(ctx, cornerImg, CORNER_COLS, falling ? 23 : 7, cx, groundY, z, -1);
    } else {
      drawCell(ctx, dannyImg, DANNY_COLS, falling ? 12 : half < 0.62 ? 32 : 8, cx, groundY, z, 1);
    }
    if (cloudT >= 0 && cloudT < 1) {
      if (variant === 'off') {
        const base = enemy ? 1.05 : 0.55;
        drawFxFrame(ctx, FX_FRAMES.dust_puff[0], cx, groundY - 4 - cloudT * 4, base * (0.75 + cloudT * 0.65), base * (0.8 + cloudT * 0.35), 0.85 * (1 - cloudT));
      } else {
        drawSmoothParticle(ctx, 'landingCloud', variant, cx, groundY, 1, cloudT, enemy ? 1.2 : 0.8);
      }
    }
    return;
  }

  if (flagKey === 'fragmentFlight') {
    const crate = second;
    const hitT = (half - 0.34) / (PARTICLE_MS.fragmentFlight / 1000 * 1.6);
    const broken = half >= 0.34;
    const propFrame = crate
      ? (broken ? PROP_FRAMES.crate[1] : PROP_FRAMES.crate[0])
      : (broken ? PROP_FRAMES.phone_booth[2] : PROP_FRAMES.phone_booth[0]);
    drawShadow(ctx, cx - 36, groundY);
    drawShadow(ctx, cx + 22, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, half >= 0.25 && half < 0.62 ? 20 : 8, cx - 36, groundY, 0, 1);
    drawCell(ctx, propsImg, PROPS_COLS, propFrame, cx + 22, groundY, 0, 1, 0, 1, 72, 96, 88);
    if (hitT >= 0 && hitT < 1) {
      if (variant === 'off') {
        const df = crate ? FX_FRAMES.debris_wood[0] : FX_FRAMES.debris_glass[0];
        drawFxFrame(ctx, df, cx + 22, groundY - 34 + hitT * 14, 0.72 + hitT * 0.63, 0.72 + hitT * 0.63, 1 - hitT);
      } else {
        drawSmoothParticle(ctx, 'fragmentFlight', variant, cx + 22, groundY - 34, 1, hitT, 1);
      }
    }
    return;
  }

  // Sound pitches (P86 bodyFoley, P87 steelFoley, P88 floorFoley)
  const stageGround = groundY - 26;
  drawStreet(ctx, w, h - 42, stageGround);
  if (flagKey === 'bodyFoley') {
    const cue: SfxName = second ? 'hit_heavy' : 'hit_light';
    const hitT = Math.min(1, Math.max(0, (half - 0.35) / 0.85));
    const impact = half >= 0.35 && half < 0.7;
    drawShadow(ctx, cx - 28, stageGround);
    drawShadow(ctx, cx + 28, stageGround);
    drawCell(ctx, dannyImg, DANNY_COLS, impact ? (second ? 20 : 17) : 8, cx - 28, stageGround, 0, 1);
    drawCell(ctx, cornerImg, CORNER_COLS, impact ? 6 : 0, cx + 28, stageGround, 0, -1);
    if (impact) drawCross(ctx, cx + 8, stageGround - 38, second ? '#ffcf44' : '#48e0f0', second ? 10 : 7);
    drawFoleyMonitor(ctx, w, h, cue, variant, hitT, second ? 'HEAVY HIT' : 'LIGHT HIT');
    return;
  }

  if (flagKey === 'steelFoley') {
    const pipe = second;
    const cue: SfxName = pipe ? 'weapon_hit_metal' : 'weapon_hit_blade';
    const hitT = Math.min(1, Math.max(0, (half - 0.35) / 0.9));
    const impact = half >= 0.35 && half < 0.7;
    drawShadow(ctx, cx - 28, stageGround);
    drawShadow(ctx, cx + 28, stageGround);
    drawCell(ctx, dannyImg, DANNY_COLS, impact ? 23 : 56, cx - 28, stageGround, 0, 1);
    drawCell(
      ctx,
      weaponsImg,
      WEAPONS_COLS,
      pipe ? HELD_WEAPON_FRAMES.lead_pipe : HELD_WEAPON_FRAMES.hero_sword,
      cx - 8,
      stageGround - 36,
      0,
      1,
      impact ? 68 : -16,
      1,
      60,
      60,
      48,
      0
    );
    drawCell(ctx, cornerImg, CORNER_COLS, impact ? 6 : 0, cx + 28, stageGround, 0, -1);
    if (impact) drawCross(ctx, cx + 10, stageGround - 36, pipe ? '#ffcf44' : '#48e0f0', 9);
    drawFoleyMonitor(ctx, w, h, cue, variant, hitT, pipe ? 'PIPE HIT' : 'SWORD HIT');
    return;
  }

  // floorFoley
  const isLand = second;
  const cue: SfxName = isLand ? 'land_thud' : 'dodge_roll';
  const hitT = Math.min(1, Math.max(0, (half - 0.32) / 0.95));
  if (isLand) {
    const falling = half < 0.32;
    const z = falling ? Math.round((1 - (half / 0.32) ** 2) * 38) : 0;
    drawShadow(ctx, cx, stageGround, z);
    drawCell(ctx, dannyImg, DANNY_COLS, falling ? 12 : 32, cx, stageGround, z, 1);
  } else {
    const rp = Math.min(0.999, Math.max(0, (half - 0.25) / 1.0));
    const idle = half < 0.25 || half > 1.25;
    const rx = cx - 42 + rp * 84;
    drawShadow(ctx, rx, stageGround);
    if (idle) {
      drawCell(ctx, dannyImg, DANNY_COLS, 8, rx, stageGround, 0, 1);
    } else {
      const pose = motion.shoulderRoll(rp, 'danny', 'shoulder');
      drawCell(ctx, dannyImg, DANNY_COLS, pose.frame, rx + pose.x, stageGround + (pose.y ?? 0), 0, 1, pose.tilt ?? 0, 1, CELL, CELL, 114, 0);
    }
  }
  drawFoleyMonitor(ctx, w, h, cue, variant, hitT, isLand ? 'LANDING' : 'DODGE ROLL');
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

const combo = [185, 200, 300];
const attackNames = ['jab1', 'jab2', 'finisher'] as const;
// Reconstruct the unmodified clips at their registered rates. The proposed side
// samples the game's motion functions directly, including when seeking backwards.
function clip(seq: readonly number[], ms: number, fps: number): number {
  return seq[Math.min(seq.length - 1, Math.floor(ms * fps / 1000))];
}

function comboPreview(ctx: CanvasRenderingContext2D, mode: string, seconds: number, cx: number, ground: number): void {
  const dir = seconds % 4 < 2 ? 1 : -1;
  const ms = (seconds % 2) * 1000;
  const durations = combo;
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
  let frame = 8;
  let offset = 0;
  if (i < 3 && elapsed >= 0) {
    const p = elapsed / durations[i];
    const name = attackNames[i];
    const pose = mode !== 'off' ? motion.comboPose(name, p, [0.14, 0.16, 0.24][i], [0.66, 0.68, 0.7][i], i < 2, true, mode) : undefined;
    frame = pose?.frame ?? clip(HERO_V4_FRAMES[name], elapsed, [24, 22, 20][i]);
    offset = pose?.x ?? (i === 2 ? 7 : 4);
  }
  drawShadow(ctx, x, ground);
  drawCell(ctx, dannyImg, DANNY_COLS, frame, x + offset * dir, ground, 0, dir);
}

function raceFramingPreview(ctx: CanvasRenderingContext2D, variant: string, tSec: number, w: number, h: number): void {
  const loop = tSec % 4;
  const horizonY = Math.round(h * 0.56);
  const speed = 150;
  const scroll = loop * speed;
  const full = variant === 'full_horizon';
  const framed = variant !== 'off';

  // Sky and far skyline
  ctx.fillStyle = '#160a2e';
  ctx.fillRect(0, 0, w, horizonY);
  ctx.fillStyle = '#2a1450';
  ctx.fillRect(0, horizonY - 34, w, 34);
  ctx.fillStyle = '#1b1238';
  for (let i = 0; i < 12; i++) {
    const bx = Math.round((((i * 37) - scroll * 0.2) % (w + 40) + w + 40) % (w + 40)) - 20;
    ctx.fillRect(bx, horizonY - 14 - (i % 4) * 5, 16, 14 + (i % 4) * 5);
  }

  // Storm flash (full horizon)
  let flash = 0;
  if (full) {
    const strikes = [1.1, 2.9];
    for (const s0 of strikes) {
      const a = (loop - s0) * 1000;
      if (a >= 0 && a < 460) flash = a < 60 ? 1 : a < 110 ? 0.25 : a < 170 ? 0.8 : 0.8 * (1 - (a - 170) / 290);
      if (a >= 0 && a < 260 && !(a >= 60 && a < 110)) {
        const bx = s0 < 2 ? Math.round(w * 0.62) : Math.round(w * 0.24);
        ctx.strokeStyle = 'rgba(124, 58, 237, 0.6)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx, 4);
        ctx.lineTo(bx - 6, 16);
        ctx.lineTo(bx + 3, 28);
        ctx.lineTo(bx - 4, 42);
        ctx.lineTo(bx + 5, 54);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    // Horizon glow
    const pulse = 0.85 + 0.15 * Math.sin(tSec * Math.PI);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = `rgba(168, 85, 247, ${((0.03 + i * 0.03) * pulse).toFixed(3)})`;
      ctx.fillRect(0, horizonY - (6 - i) * 5, w, 5);
    }
    // Mid skyline
    for (let i = 0; i < 16; i++) {
      const bx = Math.round((((i * 23) - scroll * 0.58) % (w + 30) + w + 30) % (w + 30)) - 15;
      const bh = 6 + ((i * 7) % 14);
      ctx.fillStyle = '#0c0e22';
      ctx.fillRect(bx, horizonY - bh, 18, bh);
      ctx.fillStyle = i % 3 === 0 ? '#ffcf44' : '#48e0f0';
      ctx.fillRect(bx + 4, horizonY - bh + 3, 2, 1);
    }
    if (flash > 0) {
      ctx.fillStyle = `rgba(216, 200, 255, ${(0.3 * flash).toFixed(3)})`;
      ctx.fillRect(0, 0, w, horizonY);
    }
  }

  // Bridge pylons and cables on the far rail
  if (framed) {
    const period = 112;
    const off = scroll % period;
    for (let k = -1; k < Math.ceil(w / period) + 2; k++) {
      const px = Math.round(k * period - off);
      for (let dx = 0; dx <= period; dx += 2) {
        const t = dx / period;
        ctx.fillStyle = '#0a0c1c';
        ctx.fillRect(px + dx, Math.round(22 + 40 * 4 * t * (1 - t)), 2, 2);
      }
      ctx.fillStyle = '#0a0c1c';
      ctx.fillRect(px - 4, 20, 8, horizonY - 20);
      ctx.fillRect(px - 6, 17, 12, 4);
      ctx.fillStyle = '#48e0f0';
      ctx.fillRect(px + 2, 26, 1, horizonY - 30);
      ctx.fillStyle = '#e63946';
      ctx.fillRect(px - 1, 14, 2, 3);
    }
  }

  // Road deck with five clear lanes
  ctx.fillStyle = '#1a1c34';
  ctx.fillRect(0, horizonY, w, h - horizonY);
  ctx.fillStyle = '#48e0f0';
  ctx.fillRect(0, horizonY, w, 2);
  ctx.fillStyle = '#c084fc';
  ctx.fillRect(0, h - 6, w, 2);
  const laneH = (h - horizonY - 8) / 5;
  for (let l = 1; l < 5; l++) {
    const ly = Math.round(horizonY + 2 + l * laneH);
    for (let d = 0; d < 8; d++) {
      const dx = Math.round(((d * 48 - scroll) % (w + 48) + w + 48) % (w + 48)) - 24;
      ctx.fillStyle = l % 2 ? 'rgba(72, 224, 240, 0.4)' : 'rgba(192, 132, 252, 0.4)';
      ctx.fillRect(dx, ly, 18, 1);
    }
  }

  // Rail sheen
  if (full) {
    for (let i = 0; i < 3; i++) {
      const gx = Math.round(((i * 120 - scroll * 1.1) % (w + 40) + w + 40) % (w + 40)) - 20;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(gx, horizonY, 10, 1);
      ctx.fillRect(gx + 50, h - 6, 10, 1);
    }
  }

  // Near-edge posts
  if (framed) {
    const pp = 40;
    const po = (scroll * 1.6) % pp;
    for (let k = 0; k < Math.ceil(w / pp) + 2; k++) {
      const x = Math.round(k * pp - po);
      ctx.fillStyle = '#05060e';
      ctx.fillRect(x, h - 5, 5, 5);
      ctx.fillStyle = '#48e0f0';
      ctx.fillRect(x, h - 5, 5, 1);
    }
  }

  // Bike riding in the middle lane
  const bikeY = Math.round(horizonY + 2 + laneH * 2.5);
  ctx.fillStyle = 'rgba(72, 224, 240, 0.8)';
  ctx.fillRect(64, bikeY - 4, 10, 3);
  ctx.fillStyle = '#ffcf44';
  ctx.fillRect(74, bikeY - 8, 26, 6);
  ctx.fillStyle = '#e63946';
  ctx.fillRect(82, bikeY - 16, 8, 8);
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

  if (VISUAL_FLAG_BATCHES[flagKey] === 'batch-09') {
    raceFramingPreview(ctx, variant, tSec, w, h);
    return;
  }
  drawStreet(ctx, w, h, groundY);
  if (VISUAL_FLAG_BATCHES[flagKey] === 'batch-08') {
    renderBatch08Preview(ctx, flagKey, variant, tSec, w, h, cx, groundY);
    return;
  }
  if (VISUAL_FLAG_BATCHES[flagKey] === 'batch-07') {
    comboPreview(ctx, variant, tSec, cx, groundY);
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
