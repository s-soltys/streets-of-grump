/**
 * Animated 480x360 scene blockouts for the STORY PITCH tab (Studio-only).
 *
 * Existing characters and layers use the shipped sheets. New places and enemies are chunky
 * placeholder pixel puppets: they show staging, scale and movement, not final art.
 */

import { ENTRANCE_BOSSES, ENTRANCE_STYLES, type EntranceBossId, type EntranceStyleId } from './storyPitchCatalog';

type Ctx = CanvasRenderingContext2D;
const W = 480;
const H = 360;
const U = 2;

const cache = new Map<string, HTMLImageElement>();

function img(path: string): HTMLImageElement | null {
  let el = cache.get(path);
  if (!el) {
    el = new Image();
    el.src = `../assets/${path}.png`;
    cache.set(path, el);
  }
  return el.complete && el.naturalWidth > 0 ? el : null;
}

const CELL: Record<string, readonly [number, number, number]> = {
  'hero-danny': [120, 120, 114], 'hero-brian': [120, 120, 114], 'hero-arin': [120, 120, 114],
  'boss-sven': [160, 160, 152], 'boss-yujiro': [160, 160, 152],
  'boss-baki': [144, 144, 136], 'miniboss-jock': [144, 144, 136], 'enemy-darknut': [144, 144, 136],
  'enemy-docker': [144, 144, 136], 'biker-berlin': [144, 120, 114], 'biker-fantasy': [144, 120, 114],
  corvid: [48, 36, 34], seagull: [48, 36, 34]
};

interface SpriteOpts { flip?: boolean; k?: number; alpha?: number; ink?: string; rot?: number }

const inkCanvas = document.createElement('canvas');

function sprite(c: Ctx, key: string, frame: number, x: number, footY: number, o: SpriteOpts = {}): void {
  const im = img(`sprites/${key}`);
  if (!im) return;
  const [fw, fh, foot] = CELL[key] ?? [120, 120, 114];
  const cols = Math.max(1, Math.floor(im.naturalWidth / fw));
  const sx = (frame % cols) * fw;
  const sy = Math.floor(frame / cols) * fh;
  const k = o.k ?? 1;
  let src: CanvasImageSource = im;
  let ox = sx;
  let oy = sy;
  if (o.ink) {
    inkCanvas.width = fw;
    inkCanvas.height = fh;
    const ic = inkCanvas.getContext('2d');
    if (!ic) return;
    ic.drawImage(im, sx, sy, fw, fh, 0, 0, fw, fh);
    ic.globalCompositeOperation = 'source-atop';
    ic.fillStyle = o.ink;
    ic.fillRect(0, 0, fw, fh);
    src = inkCanvas;
    ox = 0;
    oy = 0;
  }
  c.save();
  c.globalAlpha *= o.alpha ?? 1;
  c.translate(Math.round(x), Math.round(footY));
  if (o.rot) c.rotate(o.rot);
  c.scale((o.flip ? -1 : 1) * k, k);
  c.drawImage(src, ox, oy, fw, fh, -fw / 2, -foot, fw, fh);
  c.restore();
}

function shadow(c: Ctx, x: number, y: number, w = 38): void {
  c.fillStyle = 'rgba(5,6,14,0.42)';
  c.beginPath();
  c.ellipse(Math.round(x), Math.round(y), w / 2, w / 8, 0, 0, Math.PI * 2);
  c.fill();
}

const idle = (t: number, off = 0): number => [8, 9, 8, 10][Math.floor(t * 4 + off) % 4];
const hash = (n: number): number => {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
};

type HeroPose = 'idle' | 'walk' | 'hurt' | 'win' | 'jump' | 'down';

function heroes(c: Ctx, t: number, xs: readonly [number, number, number], y: number, pose: HeroPose = 'idle', flip = false): void {
  (['hero-brian', 'hero-danny', 'hero-arin'] as const).forEach((key, i) => {
    const fy = y + [-14, 6, 16][i];
    const frame = pose === 'walk' ? Math.floor(t * 10 + i * 2) % 8
      : pose === 'hurt' ? 15 : pose === 'win' ? 28 : pose === 'jump' ? 11 : pose === 'down' ? 27 : idle(t, i);
    shadow(c, xs[i], fy);
    sprite(c, key, frame, xs[i], fy, { flip });
  });
}

function layer(c: Ctx, path: string, y: number, scroll = 0): void {
  const im = img(`art/${path}`);
  if (!im) return;
  const w = im.naturalWidth;
  for (let x = -(((scroll % w) + w) % w); x < W; x += w) c.drawImage(im, Math.round(x), y);
}

function rect(c: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function grad(c: Ctx, stops: readonly string[], y0 = 0, y1 = H): void {
  const g = c.createLinearGradient(0, y0, 0, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  c.fillStyle = g;
  c.fillRect(0, y0, W, y1 - y0);
}

function poly(c: Ctx, pts: readonly number[], color: string): void {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fill();
}

function disc(c: Ctx, x: number, y: number, r: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

function glow(c: Ctx, x: number, y: number, r: number, rgb: string, a: number): void {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}

function sign(c: Ctx, text: string, x: number, y: number, bg: string, fg: string, size = 10): void {
  c.font = `bold ${size}px ui-monospace, Menlo, monospace`;
  const w = Math.ceil(c.measureText(text).width) + 10;
  rect(c, x - w / 2 - 1, y - size / 2 - 5, w + 2, size + 10, '#05060e');
  rect(c, x - w / 2, y - size / 2 - 4, w, size + 8, bg);
  c.fillStyle = fg;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, Math.round(x), Math.round(y) + 1);
}

// ------------------------------------------------------------------ PUPPETS

type Pen = (x: number, y: number, w: number, h: number, color: string) => void;
const puppetCanvas = document.createElement('canvas');
puppetCanvas.width = 160;
puppetCanvas.height = 160;

/** Draws at 1/2 scale (feet at 0,0), adds a dark outline, then blits at 2x so edges stay chunky. */
function puppet(c: Ctx, x: number, footY: number, draw: (p: Pen) => void, o: { flip?: boolean; k?: number; rot?: number; ink?: string; alpha?: number } = {}): void {
  const pc = puppetCanvas.getContext('2d');
  if (!pc) return;
  const pen = (dx: number, dy: number, color: string | null): Pen => (px, py, w, h, col) => {
    pc.fillStyle = color ?? col;
    pc.fillRect(80 + dx + Math.round(px), 120 + dy + Math.round(py), Math.round(w), Math.round(h));
  };
  pc.clearRect(0, 0, 160, 160);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) draw(pen(dx, dy, '#120c1c'));
  draw(pen(0, 0, o.ink ?? null));
  const k = (o.k ?? 1) * U;
  c.save();
  c.globalAlpha *= o.alpha ?? 1;
  c.translate(Math.round(x), Math.round(footY));
  if (o.rot) c.rotate(o.rot);
  c.scale((o.flip ? -1 : 1) * k, k);
  c.drawImage(puppetCanvas, -80, -120);
  c.restore();
}

interface PersonSpec {
  skin?: string; hair?: string; top: string; topShade?: string; legs: string; shoes?: string;
  build?: number; tall?: number; hairLong?: boolean; bald?: boolean; mouth?: boolean; skirt?: boolean;
  extra?: (p: Pen, s: number) => void;
}

/** Generic right-facing person, about 43 units (86px) tall. `s` is the stride phase in -1..1. */
function person(spec: PersonSpec, s = 0): (p: Pen) => void {
  const b = spec.build ?? 0;
  const tl = spec.tall ?? 0;
  const skin = spec.skin ?? '#e8b48c';
  const hair = spec.hair ?? '#4a2f1d';
  const shoes = spec.shoes ?? '#20202c';
  const shade = spec.topShade ?? 'rgba(10,8,24,0.28)';
  return (p) => {
    const st = Math.round(s * 4);
    const hip = -17 - tl;
    if (spec.skirt) {
      p(-6 - b, hip, 12 + b * 2, 15 + tl, spec.legs);
      p(-8 - b, hip + 7, 16 + b * 2, 9 + tl, spec.legs);
    } else {
      p(-5 - b - st, hip, 5 + b, 15 + tl, spec.legs);
      p(1 + st, hip, 5 + b, 15 + tl, spec.legs);
      p(-6 - b - st, -3, 7 + b, 3, shoes);
      p(1 + st, -3, 8 + b, 3, shoes);
    }
    p(-7 - b, hip - 16, 14 + b * 2, 17, spec.top);
    p(-7 - b, hip - 16, 4, 17, shade);
    p(-10 - b, hip - 15, 4, 11, spec.top);
    p(5 + b, hip - 13, 9, 4, spec.top);
    p(13 + b, hip - 14, 4, 5, skin);
    p(-10 - b, hip - 5, 4, 4, skin);
    const hy = hip - 28;
    p(-5, hy, 11, 11, skin);
    if (!spec.bald) {
      p(-6, hy - 3, 12, 5, hair);
      p(-7, hy - 1, 4, spec.hairLong ? 15 : 7, hair);
    }
    p(3, hy + 4, 2, 2, '#14101c');
    if (spec.mouth) p(2, hy + 7, 4, 3, '#5a1020');
    spec.extra?.(p, hy);
  };
}

const step = (t: number, off = 0): number => Math.sin(t * 7 + off);

function foe(c: Ctx, x: number, y: number, t: number, spec: PersonSpec, o: { flip?: boolean; k?: number; ink?: string; alpha?: number; rot?: number } = {}): void {
  shadow(c, x, y, 34 * (o.k ?? 1));
  puppet(c, x, y, person(spec, step(t, x)), { flip: true, ...o });
}

const JK_SPEC: PersonSpec = {
  skin: '#f0c3a4', hair: '#d08a4c', hairLong: true, top: '#22346a', topShade: '#16224a', legs: '#1b2444', shoes: '#4a2230', tall: 1,
  extra: (p, hy) => {
    p(-1, hy + 12, 5, 9, '#f3e9d8');
    p(3, hy + 4, 2, 1, '#2a4a7a');
    p(2, hy + 8, 4, 1, '#b04050');
    p(5, hy + 2, 1, 6, '#d08a4c');
    p(17, hy + 2, 2, 14, '#f5f0ff');
    p(16, hy - 8, 3, 11, '#a855f7');
    p(17, hy - 14, 3, 12, '#d8b4fe');
    p(19, hy - 17, 2, 7, '#a855f7');
  }
};

function jk(c: Ctx, x: number, y: number, t: number, o: { flip?: boolean; k?: number; ink?: string; alpha?: number } = {}): void {
  const k = o.k ?? 1;
  if (!o.ink) glow(c, x + (o.flip === false ? 36 : -36) * k, y - 100 * k, 40 * k, '168,85,247', 0.5 + 0.2 * Math.sin(t * 5));
  puppet(c, x, y, person(JK_SPEC, 0), { flip: true, ...o });
}

const QUEEN: PersonSpec = {
  skin: '#e2a67e', hair: '#f472b6', hairLong: true, top: '#e11d8f', legs: '#e11d8f', skirt: true, tall: 4, mouth: true,
  extra: (p, hy) => {
    p(-8, hy - 12, 16, 11, '#f9a8d4');
    p(-5, hy - 17, 10, 6, '#f472b6');
    for (let i = 0; i < 7; i++) p(-6 + (i * 5) % 12, hy + 14 + i * 4, 1, 1, '#fff3b0');
    p(15, hy + 7, 2, 7, '#cbd5e1');
  }
};

function crows(c: Ctx, t: number, spots: readonly (readonly [number, number])[]): void {
  spots.forEach(([x, y], i) => {
    const caw = Math.floor(t * 1.4 + i * 1.7) % 5 === 0;
    sprite(c, 'corvid', caw ? 1 : 0, x, y, { flip: i % 2 === 0 });
  });
}

function chicken(p: Pen): void {
  p(-6, -10, 12, 8, '#f8fafc'); p(-8, -13, 4, 7, '#f8fafc'); p(3, -15, 6, 7, '#f8fafc');
  p(4, -18, 4, 3, '#ef4444'); p(9, -13, 3, 2, '#f59e0b'); p(6, -13, 1, 1, '#b91c1c');
  p(-2, -2, 1, 2, '#f59e0b'); p(3, -2, 1, 2, '#f59e0b');
}

function murloc(p: Pen): void {
  p(-9, -20, 18, 14, '#3b82a0'); p(-7, -8, 5, 8, '#2f6f8a'); p(3, -8, 5, 8, '#2f6f8a');
  p(-11, -30, 20, 14, '#4aa3bf'); p(3, -36, 6, 7, '#fef9c3'); p(6, -34, 2, 3, '#111');
  p(-4, -21, 13, 4, '#7f1d1d'); p(-3, -21, 1, 2, '#fff'); p(1, -21, 1, 2, '#fff'); p(5, -21, 1, 2, '#fff');
  p(-14, -34, 4, 12, '#a3e635'); p(-8, -12, 16, 4, '#e11d48'); p(14, -34, 1, 34, '#a16207'); p(13, -39, 3, 6, '#e2e8f0');
}

function leeroy(run: number): (p: Pen) => void {
  return (p) => {
    const s = Math.round(run * 7);
    p(-7 - s, -17, 7, 17, '#8a93ad'); p(1 + s, -17, 7, 17, '#a7b0c8');
    p(-11, -38, 22, 22, '#b8c0d8'); p(-11, -38, 6, 22, '#7c86a4'); p(-4, -36, 9, 18, '#f5c542');
    p(-20, -44, 14, 12, '#f5c542'); p(6, -44, 14, 12, '#f5c542'); p(-18, -47, 3, 4, '#fff1b8'); p(14, -47, 3, 4, '#fff1b8');
    p(-6, -54, 13, 13, '#e8b48c'); p(-7, -58, 14, 5, '#5b3a1e'); p(-8, -56, 4, 10, '#5b3a1e');
    p(2, -47, 5, 5, '#5a1020'); p(2, -51, 2, 2, '#14101c');
    p(15, -36, 5, 5, '#e8b48c'); p(18, -58, 3, 24, '#e2e8f0'); p(15, -36, 9, 2, '#f5c542');
    p(-12, -18, 6, 6, '#c2703a'); p(-14, -15, 3, 2, '#fff7e0');
  };
}

function hedgehog(smile: number): (p: Pen) => void {
  return (p) => {
    p(-5, -22, 4, 20, '#3f6fd8'); p(2, -22, 4, 20, '#4b7ff0'); p(-7, -4, 8, 4, '#c81e2c'); p(1, -4, 9, 4, '#e63946');
    p(-6, -38, 12, 17, '#4b7ff0'); p(-1, -36, 6, 13, '#e6cfae'); p(6, -36, 9, 3, '#4b7ff0'); p(14, -37, 4, 4, '#e6cfae');
    p(-9, -36, 3, 13, '#3f6fd8'); p(-9, -58, 18, 19, '#4b7ff0');
    p(-16, -57, 8, 5, '#3560c0'); p(-18, -50, 10, 5, '#3560c0'); p(-15, -43, 8, 5, '#3560c0'); p(-5, -62, 4, 5, '#4b7ff0');
    p(1, -48, 10, 9, '#e6cfae'); p(1, -54, 4, 4, '#fff'); p(6, -54, 4, 4, '#fff'); p(3, -53, 1, 2, '#0a3'); p(8, -53, 1, 2, '#0a3');
    p(10, -49, 3, 2, '#14101c');
    if (smile > 0) {
      p(1, -45, 11, 5, '#5a1020');
      for (let i = 0; i < 5; i++) p(2 + i * 2, -45, 1, 4, '#fffdf0');
    } else p(3, -43, 6, 1, '#5a3a2a');
  };
}

function sephiganon(p: Pen): void {
  p(-7, -20, 6, 20, '#15151f'); p(2, -20, 6, 20, '#1d1d2a'); p(-13, -46, 26, 30, '#1a1a26'); p(-15, -26, 30, 14, '#15151f');
  p(-3, -45, 8, 18, '#4d7c4a'); p(-19, -49, 11, 8, '#c9a227'); p(9, -49, 11, 8, '#c9a227');
  p(-6, -63, 14, 14, '#5d9459'); p(-9, -68, 18, 7, '#e5e7f0'); p(-13, -66, 7, 42, '#cbd0de'); p(-8, -62, 3, 26, '#f4f6fb');
  p(0, -64, 4, 2, '#f5c542'); p(3, -58, 2, 2, '#ffde59'); p(5, -53, 3, 2, '#fff');
  p(-34, -66, 14, 6, '#0b0b12'); p(-38, -60, 18, 6, '#0b0b12'); p(-36, -54, 16, 6, '#14141f'); p(-31, -48, 12, 6, '#0b0b12');
  p(14, -42, 5, 5, '#5d9459');
}

function bot(kind: 'bug' | 'wasp' | 'crab', t: number): (p: Pen) => void {
  return (p) => {
    if (kind === 'bug') {
      p(-13, -16, 24, 12, '#d92c3a'); p(-9, -20, 16, 5, '#ef4a56'); p(-4, -18, 3, 3, '#14101c'); p(4, -13, 3, 3, '#14101c');
      p(10, -14, 7, 9, Math.floor(t * 3) % 3 ? '#1d4ed8' : '#dbeafe'); p(-9, -6, 7, 6, '#1f2937'); p(4, -6, 7, 6, '#1f2937');
    } else if (kind === 'wasp') {
      p(-10, -20, 18, 9, '#facc15'); p(-5, -20, 3, 9, '#14101c'); p(1, -20, 3, 9, '#14101c'); p(8, -21, 8, 9, '#60a5fa');
      p(-6, -28 + Math.round(Math.sin(t * 40) * 2), 10, 5, '#e0f2fe'); p(-15, -14, 6, 3, '#94a3b8'); p(11, -9, 6, 3, '#f472b6');
    } else {
      p(-11, -15, 22, 10, '#ea580c'); p(-14, -5, 4, 5, '#9a3412'); p(10, -5, 4, 5, '#9a3412'); p(-4, -20, 2, 5, '#ea580c'); p(3, -20, 2, 5, '#ea580c');
      p(-20, -24, 8, 8, '#7c2d12'); p(13, -24, 8, 8, '#7c2d12'); p(-7, -29, 14, 6, '#fff'); p(-5, -24, 10, 4, '#fff');
    }
  };
}

function duke(p: Pen): void {
  p(-5, -20, 11, 14, '#2c5a50'); p(-8, -40, 17, 21, '#4d9484'); p(-8, -40, 5, 21, '#356e61'); p(-13, -38, 6, 26, '#2c5a50');
  p(-10, -41, 7, 4, '#a7c9a0'); p(5, -41, 7, 4, '#a7c9a0'); p(-5, -53, 11, 12, '#66b09c'); p(2, -48, 2, 2, '#14101c'); p(5, -47, 2, 3, '#66b09c');
  p(9, -36, 9, 4, '#4d9484'); p(17, -37, 4, 5, '#66b09c'); p(19, -60, 2, 24, '#cfe8dc');
  p(-6, -55, 11, 2, '#c2410c'); p(-4, -59, 7, 4, '#f97316'); p(-3, -62, 5, 3, '#ffffff'); p(-2, -66, 3, 4, '#f97316');
}

function dukeOnFoot(p: Pen): void {
  p(-6, -10, 5, 10, '#2c5a50'); p(2, -10, 5, 10, '#356e61');
  duke((x, y, w, h, col) => p(x, y - 3, w, h, col));
}

function gator(p: Pen): void {
  p(-24, -8, 36, 7, '#4d7c0f'); p(10, -11, 18, 5, '#65a30d'); p(10, -5, 18, 3, '#65a30d'); p(12, -6, 14, 1, '#fff');
  p(11, -14, 4, 4, '#a3e635'); p(-34, -6, 12, 4, '#3f6212'); p(-14, -2, 4, 3, '#3f6212'); p(4, -2, 4, 3, '#3f6212');
}

function convertible(c: Ctx, x: number, y: number): void {
  puppet(c, x, y, (p) => {
    p(-40, -15, 80, 10, '#ec4899'); p(-34, -20, 30, 6, '#f472b6'); p(16, -18, 24, 5, '#f472b6'); p(6, -26, 3, 11, '#bae6fd');
    p(-30, -22, 14, 4, '#fff7ed'); p(-31, -9, 14, 9, '#14101c'); p(18, -9, 14, 9, '#14101c'); p(-27, -6, 6, 4, '#cbd5e1'); p(22, -6, 6, 4, '#cbd5e1');
    p(38, -13, 3, 4, '#fef08a'); p(-42, -13, 3, 4, '#ef4444');
  });
}

// ------------------------------------------------------------------ SCENERY

function berlinSky(c: Ctx): void {
  layer(c, 'sky-berlin-night', 0);
  layer(c, 'far-berlin-skyline', 50, 330);
}

function tvTower(c: Ctx, x: number, base: number, color: string, ball: string): void {
  rect(c, x - 3, base - 190, 6, 190, color);
  poly(c, [x - 9, base, x - 3, base - 90, x + 3, base - 90, x + 9, base], color);
  disc(c, x, base - 150, 14, ball);
  rect(c, x - 14, base - 151, 28, 3, 'rgba(255,220,140,0.65)');
  rect(c, x - 1, base - 232, 2, 46, color);
}

function altbau(c: Ctx, x: number, y: number, w: number, wall: string, shop: string, seed: number): void {
  const h = 176;
  rect(c, x, y - h, w, h, wall);
  rect(c, x, y - h, w, 7, 'rgba(255,255,255,0.28)');
  rect(c, x - 2, y - h - 4, w + 4, 5, '#3b2f45');
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 4; i++) {
      const wx = x + 10 + i * ((w - 20) / 4) + 3;
      const wy = y - h + 18 + r * 38;
      rect(c, wx - 2, wy - 4, 17, 28, 'rgba(255,255,255,0.22)');
      rect(c, wx, wy, 13, 22, hash(seed + r * 5 + i) > 0.45 ? '#ffd98a' : '#27304f');
      rect(c, wx + 6, wy, 1, 22, 'rgba(20,16,28,0.6)');
    }
    if (r > 0) {
      rect(c, x + w * 0.3, y - h + 42 + (r - 1) * 38 + 36, w * 0.4, 3, '#efe7dc');
      for (let b = 0; b < 7; b++) rect(c, x + w * 0.3 + b * (w * 0.4 / 7) + 2, y - h + 30 + r * 38 - 1, 1, 12, 'rgba(20,16,28,0.55)');
    }
  }
  rect(c, x + 6, y - 44, w - 12, 44, '#1b1a28');
  rect(c, x + 10, y - 34, w - 20, 34, '#ffca70');
  sign(c, shop, x + w / 2, y - 44, '#7a1f3a', '#ffe7b0', 9);
}

function tram(c: Ctx, x: number, y: number): void {
  rect(c, x, y - 52, 210, 48, '#05060e');
  rect(c, x + 2, y - 50, 206, 44, '#f5c211');
  rect(c, x + 2, y - 14, 206, 8, '#d49b06');
  for (let i = 0; i < 6; i++) rect(c, x + 12 + i * 32, y - 43, 25, 20, '#ffeeb8');
  for (let i = 0; i < 9; i++) rect(c, x + 16 + i * 21, y - 35, 7, 12, '#4a3a5a');
  rect(c, x + 178, y - 49, 26, 9, '#14101c');
  c.fillStyle = '#ffb020';
  c.font = 'bold 8px ui-monospace, Menlo, monospace';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('M10', x + 191, y - 44);
}

function road(c: Ctx, base: string, line: string, y = 214): void {
  grad(c, [base, '#0b0a14'], y, H);
  rect(c, 0, y, W, 3, line);
  for (let i = 0; i < 26; i++) rect(c, hash(i) * W, y + 12 + hash(i + 40) * 130, 14 + hash(i + 9) * 26, 1, 'rgba(255,255,255,0.07)');
}

function barRoom(c: Ctx, t: number, dark: number): void {
  grad(c, ['#3a1238', '#5a1b45'], 0, 214);
  for (let i = 0; i < 24; i++) rect(c, 150 + i * 8, 34, 7, 132, i % 2 ? '#d8a93a' : '#b8862a');
  for (let i = 0; i < 24; i++) rect(c, 150 + i * 8 + Math.floor(t * 6 + i * 3) % 6, 40 + (i * 29 + Math.floor(t * 9) * 7) % 120, 2, 2, '#fff7cf');
  rect(c, 138, 166, 216, 20, '#7a2a55');
  rect(c, 138, 166, 216, 3, '#f472b6');
  rect(c, 0, 118, 118, 96, '#2a1424');
  rect(c, 0, 116, 122, 6, '#a5673a');
  for (let i = 0; i < 9; i++) rect(c, 8 + i * 12, 62 + (i % 2) * 4, 6, 22, ['#4ade80', '#f59e0b', '#38bdf8', '#f472b6'][i % 4]);
  rect(c, 0, 86, 116, 3, '#6b3f28');
  grad(c, ['#4a2438', '#1c0d1a'], 206, H);
  for (let i = 0; i < 9; i++) rect(c, i * 58 - 20, 206, 2, 154, 'rgba(0,0,0,0.2)');
  sign(c, 'TIPSY BEAR', 64, 34, '#2b0f22', dark > 0.5 ? '#5a3a58' : '#ff8fd0', 14);
  disc(c, 46, 60, 0, '#000');
  for (let i = 0; i < 14; i++) rect(c, 370 + i * 8, 24 + Math.round(Math.sin(i / 13 * Math.PI) * 14), 7, 9, ['#f59e0b', '#38bdf8', '#f472b6', '#4ade80'][i % 4]);
  sign(c, 'HAPPY BIRTHDAY', 418, 58, '#1b1030', '#ffe08a', 10);
}

function partyTable(c: Ctx, x: number, y: number, t: number, candles: number): void {
  rect(c, x - 34, y - 62, 6, 62, '#8a5a3a'); rect(c, x - 34, y - 34, 30, 5, '#8a5a3a'); rect(c, x - 8, y - 34, 5, 34, '#8a5a3a');
  poly(c, [x - 34, y - 63, x - 20, y - 88, x - 14, y - 60], '#f472b6');
  [['#ef4444', -44, -112], ['#38bdf8', -30, -122], ['#facc15', -16, -110]].forEach(([col, dx, dy], i) => {
    const bx = x + Number(dx) + Math.sin(t * 1.6 + i) * 2;
    rect(c, bx, y + Number(dy), 1, 60, '#cbd5e1');
    disc(c, bx, y + Number(dy), 9, String(col));
  });
  rect(c, x + 8, y - 30, 60, 5, '#c98a5a'); rect(c, x + 34, y - 26, 6, 26, '#8a5a3a');
  rect(c, x + 18, y - 48, 38, 18, '#fff1f2'); rect(c, x + 18, y - 42, 38, 4, '#f472b6');
  for (let i = 0; i < 5; i++) {
    rect(c, x + 22 + i * 7, y - 56, 2, 8, '#7dd3fc');
    if (i < candles) {
      rect(c, x + 22 + i * 7, y - 60 - (Math.floor(t * 8 + i) % 2), 2, 4, '#fde047');
      glow(c, x + 23 + i * 7, y - 58, 14, '255,200,90', 0.35);
    }
  }
}

function weltzeituhr(c: Ctx, x: number, y: number, t: number): void {
  poly(c, [x - 16, y, x - 10, y - 66, x + 10, y - 66, x + 16, y], '#4c5670');
  rect(c, x - 70, y - 118, 140, 52, '#1d2233');
  const cities = ['BERLIN', 'GLASGOW', 'VICE CITY', 'TOKYO', 'AZEROTH'];
  for (let i = 0; i < 10; i++) {
    const px = ((i * 28 + t * 9) % 168) - 84;
    if (px < -70 || px > 56) continue;
    rect(c, x + px, y - 117, 13, 50, '#8f9ab8');
    rect(c, x + px, y - 117, 3, 50, '#c5cde0');
  }
  rect(c, x - 72, y - 120, 144, 4, '#c5cde0');
  rect(c, x - 72, y - 68, 144, 4, '#6d7896');
  sign(c, cities[Math.floor(t / 1.6) % cities.length], x, y - 93, '#0b0c16', '#ffd98a', 10);
  c.strokeStyle = '#a9b4d0';
  c.lineWidth = 2;
  for (const r of [18, 30, 42]) {
    c.beginPath();
    c.ellipse(x, y - 138, r, r * 0.34, 0.16, 0, Math.PI * 2);
    c.stroke();
    disc(c, x + Math.cos(t * (60 / r) * 0.5) * r, y - 138 + Math.sin(t * (60 / r) * 0.5) * r * 0.34, 3, '#ffd98a');
  }
  disc(c, x, y - 138, 6, '#ffb84a');
}

function rain(c: Ctx, t: number): void {
  c.strokeStyle = 'rgba(160,190,230,0.32)';
  c.lineWidth = 1;
  c.beginPath();
  for (let i = 0; i < 60; i++) {
    const x = (hash(i) * 560 - t * 130 + 5600) % 560 - 40;
    const y = (hash(i + 90) * H + t * 480) % H;
    c.moveTo(x, y);
    c.lineTo(x - 4, y + 13);
  }
  c.stroke();
}

function confetti(c: Ctx, t: number): void {
  for (let i = 0; i < 34; i++) {
    rect(c, hash(i) * W + Math.sin(t * 2 + i) * 8, (hash(i + 7) * H + t * 34) % H, 3, 3, ['#facc15', '#38bdf8', '#f472b6', '#4ade80'][i % 4]);
  }
}

function smoke(c: Ctx, t: number, amount: number): void {
  for (let i = 0; i < 18; i++) {
    const x = (hash(i) * 600 + t * (12 + (i % 5) * 6)) % 600 - 60;
    const r = (30 + hash(i + 3) * 40) * amount;
    if (r < 1) continue;
    const y = 330 - hash(i + 11) * 120 * amount;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(150,90,220,0.38)');
    g.addColorStop(1, 'rgba(80,40,140,0)');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function runes(c: Ctx, x: number, y: number, rx: number, ry: number, t: number, rgb = '192,132,252'): void {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineWidth = 2;
  for (let k = 0; k < 3; k++) {
    c.strokeStyle = `rgba(${rgb},${0.8 - k * 0.2})`;
    c.beginPath();
    c.ellipse(x, y, rx * (1 - k * 0.22), ry * (1 - k * 0.22), 0, 0, Math.PI * 2);
    c.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const a = t * 0.8 + (i / 14) * Math.PI * 2;
    rect(c, x + Math.cos(a) * rx * 0.89 - 3, y + Math.sin(a) * ry * 0.89 - 3, 6, 6, `rgba(${rgb},0.9)`);
  }
  c.restore();
}

function vortex(c: Ctx, x: number, y: number, r: number, t: number, colors: readonly string[]): void {
  c.lineWidth = 3;
  for (let arm = 0; arm < 9; arm++) {
    c.strokeStyle = colors[arm % colors.length];
    c.beginPath();
    for (let s = 0; s <= 24; s++) {
      const q = s / 24;
      const a = (arm / 9) * Math.PI * 2 + q * 4.4 - t * 3;
      const px = x + Math.cos(a) * r * q;
      const py = y + Math.sin(a) * r * q;
      if (s) c.lineTo(px, py);
      else c.moveTo(px, py);
    }
    c.stroke();
  }
}

function checker(c: Ctx, y: number, scroll: number): void {
  for (let gy = 0; gy < 10; gy++) {
    for (let gx = -1; gx < 24; gx++) {
      rect(c, gx * 24 - (scroll % 48), y + gy * 16, 24, 16, (gx + gy) % 2 ? '#b8702c' : '#7a431a');
    }
  }
  rect(c, 0, y - 9, W, 14, '#3fbf3a');
  for (let i = 0; i < 40; i++) rect(c, i * 12 - (scroll % 12), y + 5, 6, 5, '#3fbf3a');
  rect(c, 0, y - 9, W, 3, '#8df06a');
}

function loop(c: Ctx, x: number, y: number, r: number): void {
  c.lineWidth = 22;
  c.strokeStyle = '#7a431a';
  c.beginPath(); c.arc(x, y - r, r, 0, Math.PI * 2); c.stroke();
  c.lineWidth = 12;
  c.setLineDash([12, 12]);
  c.strokeStyle = '#c98238';
  c.beginPath(); c.arc(x, y - r, r + 3, 0, Math.PI * 2); c.stroke();
  c.setLineDash([]);
  c.lineWidth = 5;
  c.strokeStyle = '#4fd048';
  c.beginPath(); c.arc(x, y - r, r - 11, 0, Math.PI * 2); c.stroke();
}

function ring(c: Ctx, x: number, y: number, t: number, off = 0): void {
  const w = Math.abs(Math.cos(t * 4 + off)) * 7 + 1;
  c.lineWidth = 3;
  c.strokeStyle = '#ffd23f';
  c.beginPath();
  c.ellipse(x, y, w, 8, 0, 0, Math.PI * 2);
  c.stroke();
}

function palm(c: Ctx, x: number, y: number, h: number, leaf: string): void {
  for (let i = 0; i < h / 6; i++) rect(c, x + Math.sin(i / 5) * 5, y - i * 6 - 6, 7, 6, i % 2 ? '#8a5a34' : '#6f4526');
  const tx = x + Math.sin(h / 30) * 5 + 3;
  for (const a of [-2.9, -2.3, -1.6, -0.9, -0.2, 0.3, 2.8]) {
    poly(c, [tx, y - h - 3, tx + Math.cos(a - 0.2) * 26, y - h + Math.sin(a - 0.2) * 18, tx + Math.cos(a) * 40, y - h + Math.sin(a) * 18 + 13, tx + 2, y - h + 4], leaf);
  }
}

function sentence(c: Ctx, text: string, x: number, y: number, rot: number, size = 11): void {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.font = `italic bold ${size}px Georgia, serif`;
  c.textAlign = 'center';
  c.fillStyle = 'rgba(226,190,255,0.92)';
  c.shadowColor = '#a855f7';
  c.shadowBlur = 9;
  c.fillText(text, 0, 0);
  c.restore();
}

// ------------------------------------------------------------------ SCENES

type SceneDraw = (c: Ctx, t: number) => void;

const LOOP = 8;

const SCENES: Record<string, SceneDraw> = {
  'prologue-party': (c, t) => {
    barRoom(c, t, 0);
    const beat = Math.abs(Math.sin(t * 4));
    poly(c, [236, 0, 252, 0, 296, 190, 200, 190], 'rgba(255,200,240,0.16)');
    foe(c, 246, 172, t * 0.4, QUEEN, { flip: false });
    glow(c, 246, 90, 110, '255,120,200', 0.25 + beat * 0.15);
    for (let i = 0; i < 9; i++) puppet(c, 150 + i * 24, 212 - Math.abs(Math.sin(t * 4 + i)) * 5, (p) => { p(-5, -14, 10, 14, ['#38214a', '#4a2a3a', '#263a5a'][i % 3]); p(-4, -23, 8, 9, ['#c98d68', '#8a5a3c', '#e8b48c'][i % 3]); p(-4, -25, 8, 3, '#1c1420'); });
    partyTable(c, 386, 292, t, 5);
    heroes(c, t, [84, 168, 262], 312, Math.floor(t) % 4 === 3 ? 'win' : 'idle');
    confetti(c, t);
  },
  'prologue-blackout': (c, t) => {
    const q = t % LOOP;
    const dark = Math.min(1, q / 1.2);
    barRoom(c, 0, dark);
    partyTable(c, 386, 292, t, Math.max(0, 5 - Math.floor(q * 4)));
    rect(c, 0, 0, W, H, `rgba(8,3,22,${0.8 * dark})`);
    smoke(c, t, dark);
    const jkA = Math.max(0, Math.min(1, (q - 1.8) / 0.8));
    if (jkA > 0) {
      glow(c, 246, 90, 170, '150,70,230', 0.55 * jkA);
      c.save();
      c.beginPath(); c.rect(0, 0, W, 188); c.clip();
      jk(c, 262, 318 + Math.sin(t * 5) * 2, t, { k: 2.6, alpha: 0.78 * jkA });
      c.restore();
      for (let y = 0; y < 188; y += 4) rect(c, 110, y, 280, 1, 'rgba(10,2,30,0.28)');
    }
    heroes(c, t, [70, 150, 236], 318, q > 1.8 ? 'hurt' : 'idle');
    smoke(c, t + 40, dark * 0.6);
  },
  'berlin-prenzlberg': (c, t) => {
    berlinSky(c);
    tvTower(c, 392, 170, '#29335c', '#3a4678');
    altbau(c, -4, 214, 118, '#c98f8a', 'BROT & WUT', 3);
    altbau(c, 118, 214, 124, '#8fae9a', 'FLAT WHITE', 9);
    altbau(c, 350, 214, 134, '#c9b27c', 'SPAETI TO THE PARTY', 17);
    rect(c, 0, 84, W, 9, '#2f6a52'); rect(c, 0, 93, W, 3, '#1c4636');
    for (let i = 0; i < 3; i++) { rect(c, 252 + i * 118 - 236, 93, 7, 121, '#2f6a52'); rect(c, 252 + i * 118 - 236, 93, 2, 121, '#58a383'); }
    road(c, '#3a3a52', '#8c88a0');
    rect(c, 0, 224, W, 2, '#6d6a80'); rect(c, 0, 236, W, 2, '#6d6a80');
    tram(c, ((t * 70) % 800) - 230, 236);
    heroes(c, t, [92, 150, 196], 312, 'walk');
    foe(c, 372, 304, t, { top: '#5b7a5a', legs: '#40506e', hair: '#6b4326', extra: (p, hy) => { p(-3, hy + 8, 8, 6, '#6b4326'); p(14, hy + 26, 20, 11, '#1f2937'); p(26, hy + 17, 10, 10, '#334155'); p(15, hy + 36, 7, 6, '#0b0c14'); p(28, hy + 36, 7, 6, '#0b0c14'); } });
    foe(c, 436, 332, t, { top: '#ece7da', legs: '#2f2f3d', hair: '#111', extra: (p, hy) => { p(-6, hy - 4, 12, 4, '#ea580c'); p(15, hy + 6, 4, 26, '#c98a4a'); } });
    glow(c, 60, 196, 90, '255,190,90', 0.24); glow(c, 430, 196, 90, '255,190,90', 0.24);
  },
  'berlin-sven': (c, t) => {
    berlinSky(c);
    rect(c, 170, 10, 310, 204, '#3b3d4a');
    for (let i = 0; i < 7; i++) { rect(c, 180 + i * 44, 20, 26, 96, '#2a2b37'); rect(c, 180 + i * 44, 20, 3, 96, '#565969'); }
    const on = Math.floor(t * 8) % 3 === 0;
    rect(c, 330, 120, 76, 94, '#0b0b12'); rect(c, 336, 126, 64, 88, on ? '#ff3b4e' : '#5a0f1c');
    glow(c, 368, 170, 120, '255,50,70', on ? 0.5 : 0.2);
    sign(c, 'HEUTE LEIDER NICHT', 246, 146, '#1c1d28', '#ef4444', 11);
    road(c, '#2c2c3c', '#5a5a70');
    for (let i = 0; i < 8; i++) foe(c, 16 + i * 24, 232, 0, { top: '#15151f', legs: '#0f0f18', hair: i % 3 ? '#22d3ee' : '#ec4899', skin: '#b98a70' }, { flip: false, k: 0.72 });
    rect(c, 292, 276, 4, 40, '#d4a017'); rect(c, 440, 276, 4, 40, '#d4a017'); rect(c, 294, 284, 148, 5, '#9f1239');
    const no = Math.floor(t / 1.6) % 2 === 1;
    shadow(c, 366, 300, 64);
    sprite(c, 'boss-sven', no ? 4 : 0, 366, 300, { flip: true, k: 1.12 });
    heroes(c, t, [96, 166, 224], 322, no ? 'hurt' : 'idle');
  },
  'berlin-u8-baki': (c, t) => {
    grad(c, ['#0a0d16', '#141826'], 0, 220);
    for (let i = 0; i < 8; i++) rect(c, W - ((t * 520 + i * 90) % 720), 66 + (i % 3) * 18, 46, 3, i % 2 ? '#ffe08a' : '#7dd3fc');
    rect(c, 0, 0, W, 44, '#d9d3bf'); rect(c, 0, 40, W, 5, '#8d8672');
    for (let i = 0; i < 5; i++) { rect(c, i * 104 - 12, 44, 14, 122, '#e8e2cf'); rect(c, i * 104 + 2, 118, 90, 48, '#2a3f7a'); for (let k = 0; k < 22; k++) rect(c, i * 104 + 4 + hash(k + i) * 84, 122 + hash(k * 3 + i) * 40, 5, 4, ['#ef4444', '#0b0c14', '#e2e8f0'][k % 3]); }
    rect(c, 0, 164, W, 50, '#b9b3a0');
    sign(c, 'U8  ALEXANDERPLATZ', 240, 22, '#1e5aa8', '#ffffff', 11);
    grad(c, ['#5a5f6e', '#262a38'], 212, H);
    for (const x of [70, 214, 356]) { rect(c, x, 40, 5, 190, '#f5c211'); rect(c, x, 40, 2, 190, '#fff0a0'); }
    const sway = Math.sin(t * 2.2) * 4;
    for (const x of [122, 290, 418]) foe(c, x, 188, 0, { top: ['#64748b', '#92400e', '#365314'][Math.floor(x / 150)], legs: '#1f2937', extra: (p, hy) => { p(6, hy + 9, 12, 13, '#f1efe6'); p(8, hy + 12, 8, 1, '#555'); } }, { k: 0.78 });
    const hit = Math.floor(t * 9) % 2;
    heroes(c, t, [58 + sway, 120 + sway - hit * 4, 172 + sway], 320, 'hurt');
    shadow(c, 300 + sway, 312, 50);
    for (let i = 3; i > 0; i--) sprite(c, 'boss-baki', i % 2 ? 4 : 5, 300 + i * 16 + sway, 312, { flip: true, alpha: 0.2, ink: 'rgba(239,68,68,0.8)' });
    sprite(c, 'boss-baki', hit ? 4 : 5, 296 + sway, 312, { flip: true });
    c.strokeStyle = 'rgba(255,240,200,0.75)'; c.lineWidth = 2;
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(214 + sway, 258, ((t * 90 + i * 22) % 66) + 6, 2.2, 4.1); c.stroke(); }
  },
  'berlin-alex-crows': (c, t) => {
    grad(c, ['#241a55', '#6a3f9a', '#f08a7a', '#ffd0a0'], 0, 214);
    tvTower(c, 372, 214, '#3a2c66', '#5a4690');
    for (let i = 0; i < 9; i++) rect(c, i * 58 - 10, 134 + hash(i) * 34, 50, 90, '#2f2458');
    tram(c, 470 - ((t * 38) % 760), 218);
    grad(c, ['#5a4a7a', '#221a3a'], 214, H);
    weltzeituhr(c, 232, 268, t);
    runes(c, 232, 306, 188, 42, t);
    crows(c, t, [[168, 152], [196, 152], [270, 152], [298, 152], [44, 256], [430, 262], [456, 300], [22, 316]]);
    const ex = img('sprites/corvid-elder');
    if (ex) c.drawImage(ex, 0, 0, 96, 80, 330, 208, 96, 80);
    heroes(c, t, [150, 228, 314], 318, 'win');
    for (let i = 0; i < 16; i++) { const a = t * 1.6 + i * 0.4; rect(c, 232 + Math.cos(a) * (120 + (i % 4) * 16), 290 - ((t * 40 + i * 17) % 190), 5, 2, i % 2 ? '#c084fc' : '#facc15'); }
    const thief = (t * 46) % 620 - 60;
    sprite(c, 'corvid', 2 + (Math.floor(t * 9) % 2), thief, 60 + Math.sin(t * 3) * 6);
    rect(c, thief - 7, 62 + Math.sin(t * 3) * 6, 15, 4, '#b4532a');
  },
  'berlin-kotti-hanmas': (c, t) => {
    berlinSky(c);
    layer(c, 'mid-berlin-street', 48, 60);
    const tr = img('art/far-berlin-ubahn-train');
    if (tr) c.drawImage(tr, 0, 0, 480, 120, W - ((t * 110) % 900), 4, 260, 65);
    layer(c, 'road-berlin', 212, 40);
    sign(c, 'U KOTTBUSSER TOR', 96, 74, '#1e5aa8', '#ffffff', 10);
    sign(c, 'MIT ALLES. MIT JEDEM.', 366, 138, '#7a1010', '#ffe08a', 9);
    const slam = t % 4;
    if (slam > 2 && slam < 2.6) { c.strokeStyle = '#ffcf44'; c.lineWidth = 3; c.beginPath(); c.ellipse(386, 306, (slam - 2) * 190, (slam - 2) * 48, 0, 0, Math.PI * 2); c.stroke(); }
    shadow(c, 386, 302, 64); sprite(c, 'boss-yujiro', slam > 1.9 && slam < 2.8 ? 5 : 0, 386, 302, { flip: true });
    shadow(c, 300, 328, 50); sprite(c, 'boss-baki', Math.floor(t * 5) % 2 ? 0 : 4, 300, 328, { flip: true });
    heroes(c, t, [58, 124, 190], 312);
    for (let i = 0; i < 10; i++) rect(c, 60 + i * 15, 300 - ((t * 30 + i * 23) % 110), 4, 2, i % 2 ? '#c084fc' : '#facc15');
  },
  'berlin-spaghetti': (c, t) => {
    const q = t % LOOP;
    grad(c, ['#4a2418', '#7a3a22'], 0, 214);
    for (let i = 0; i < 6; i++) { rect(c, i * 88 + 10, 26, 54, 60, '#2a130c'); rect(c, i * 88 + 14, 30, 46, 52, ['#8a5a34', '#5a6a3a', '#7a2f2a'][i % 3]); }
    sign(c, 'AGLIO E OGRE  8,50', 240, 112, '#1f2f24', '#f5efe0', 11);
    grad(c, ['#5a2f1c', '#24110a'], 206, H);
    shadow(c, 392, 300, 60); sprite(c, 'boss-yujiro', 0, 392, 300, { flip: true });
    shadow(c, 92, 296, 50); sprite(c, 'boss-baki', 0, 92, 296);
    heroes(c, t, [160, 236, 312], 296);
    for (let gx = 0; gx < 14; gx++) for (let gy = 0; gy < 3; gy++) rect(c, 142 + gx * 14, 276 + gy * 10, 14, 10, (gx + gy) % 2 ? '#f5efe0' : '#c81e2c');
    rect(c, 230, 306, 18, 54, '#3a1c10');
    for (let i = 0; i < 40; i++) { const a = hash(i) * 6.28; rect(c, 240 + Math.cos(a) * hash(i + 5) * 38, 270 - hash(i + 9) * 24, 14, 2, i % 3 ? '#f3cf6b' : '#dca93e'); }
    for (const x of [218, 246, 262]) disc(c, x, 254, 5, '#7a2f1a');
    rect(c, 170, 250, 7, 26, '#2f5a3a'); rect(c, 172, 238, 3, 12, '#fff1d0'); glow(c, 173, 236, 90, '255,180,80', 0.4 + Math.sin(t * 9) * 0.05);
    const v = Math.max(0, (q - 4) / 4);
    if (v > 0) {
      const r = 20 + v * v * 420;
      c.save();
      c.beginPath(); c.arc(324, 214, r, 0, Math.PI * 2); c.clip();
      layer(c, 'sky-glasgow-night', 0); layer(c, 'far-glasgow-skyline', 110, 40); layer(c, 'road-glasgow', 214);
      rain(c, t);
      c.restore();
      vortex(c, 324, 214, r, t, ['#f3cf6b', '#dca93e', '#c084fc']);
    }
  },
  'glasgow-street': (c, t) => {
    layer(c, 'sky-glasgow-night', 0);
    layer(c, 'far-glasgow-skyline', 40, 100 + t * 4);
    layer(c, 'mid-glasgow-street', 48, t * 14);
    rect(c, 0, 26, W, 50, '#33404a'); rect(c, 0, 26, W, 4, '#c9a24a'); rect(c, 0, 72, W, 6, '#c9a24a');
    for (let i = 0; i < 16; i++) { rect(c, i * 31 + 3, 34, 25, 34, '#9fc4d8'); rect(c, i * 31 + 3, 34, 25, 12, '#d9eef6'); }
    layer(c, 'road-glasgow', 212, t * 34);
    sign(c, 'THE CODFATHER', 104, 128, '#0f3a5a', '#ffe08a', 11);
    sign(c, 'THE SAUCY HAUL', 352, 122, '#5a1030', '#ffd0e4', 11);
    heroes(c, t, [82, 140, 196], 310, 'walk');
    foe(c, 316, 300, t * 1.6, { top: '#22d3ee', legs: '#0ea5b7', hair: '#c2602a', mouth: true, build: 3 }, { k: 0.66 });
    foe(c, 376, 326, t, { top: '#8a5a9a', legs: '#5a6a7a', hair: '#d8dbe4', build: 5, skirt: true, extra: (p, hy) => { p(-7, hy - 5, 14, 5, '#e0f2fe'); p(15, hy + 1, 7, 26, '#94a3b8'); p(14, hy - 4, 9, 6, '#64748b'); } });
    foe(c, 436, 298, t, { top: '#1f3a2a', legs: '#b91c1c', hair: '#c2410c', skirt: true, build: 3, extra: (p, hy) => { p(8, hy + 14, 11, 9, '#7a1f3a'); p(10, hy, 2, 14, '#1c1917'); p(15, hy + 1, 2, 13, '#1c1917'); } });
    if (t % 3 > 1.8) { glow(c, 392, 244, 40, '255,120,30', 0.8); poly(c, [408, 246, 352, 230, 362, 246, 350, 262], '#ff9a2e'); }
    sprite(c, 'seagull', Math.floor(t * 8) % 3, 470 - ((t * 60) % 540), 96 + Math.sin(t * 2) * 10, { flip: true, k: 1.6 });
    rain(c, t);
  },
  'glasgow-duke': (c, t) => {
    layer(c, 'sky-glasgow-night', 0); layer(c, 'far-glasgow-skyline', 48, 300);
    rect(c, 90, 40, 300, 174, '#8a8672'); poly(c, [80, 44, 240, 4, 400, 44], '#a39e88');
    for (let i = 0; i < 8; i++) { rect(c, 102 + i * 36, 50, 18, 164, '#c9c3aa'); rect(c, 102 + i * 36, 50, 5, 164, '#e8e2c8'); }
    for (let i = 0; i < 30; i++) disc(c, i * 17, 30 + Math.sin(i * 0.7) * 9, 2, i % 2 ? '#ffe08a' : '#fff7d6');
    layer(c, 'road-glasgow', 212);
    rect(c, 40, 176, 74, 56, '#6b6a72'); rect(c, 34, 170, 86, 8, '#8d8c96');
    sign(c, 'BACK IN 5 MIN', 77, 206, '#3a3a44', '#ffe08a', 8);
    const cone = (x: number, y: number, s = 1): void => { poly(c, [x - 8 * s, y, x, y - 22 * s, x + 8 * s, y], '#f97316'); poly(c, [x - 5 * s, y - 8 * s, x - 3 * s, y - 14 * s, x + 3 * s, y - 14 * s, x + 5 * s, y - 8 * s], '#fff'); rect(c, x - 11 * s, y - 2, 22 * s, 3, '#c2410c'); };
    for (let i = 0; i < 9; i++) cone(30 + hash(i) * 420, 252 + hash(i + 30) * 96, 0.8);
    const q = (t % 5) / 5;
    const x = 540 - q * 640;
    const hop = Math.abs(Math.sin(t * 9)) * 9;
    puppet(c, x, 312 - hop, (p) => { const l = Math.round(Math.sin(t * 9) * 5); p(-26, -30, 46, 16, '#3f7f70'); p(-26, -30, 46, 4, '#66b09c'); p(13, -40, 10, 14, '#3f7f70'); p(17, -46, 10, 10, '#3f7f70'); p(12, -46, 6, 14, '#2c5a50'); p(20, -48, 9, 9, '#4d9484'); p(27, -44, 9, 6, '#4d9484'); p(25, -46, 2, 2, '#ffde59'); p(-32, -30, 7, 18, '#2c5a50'); p(-22 - l, -14, 5, 14, '#356e61'); p(-12 + l, -14, 5, 14, '#2c5a50'); p(6 - l, -14, 5, 14, '#356e61'); p(14 + l, -14, 5, 14, '#2c5a50'); p(20, -51, 8, 3, '#f97316'); p(22, -55, 4, 4, '#fff'); p(23, -59, 2, 4, '#f97316'); }, { flip: true });
    puppet(c, x + 4, 268 - hop + 26, duke, { flip: true });
    const duck = x > 40 && x < 250;
    heroes(c, t, [88, 158, 224], duck ? 296 - 30 * Math.sin(((250 - x) / 210) * Math.PI) : 316, duck ? 'jump' : 'idle');
    rain(c, t);
  },
  'brexit-tunnel': (c, t) => {
    grad(c, ['#1c2430', '#3a4654'], 0, 200);
    for (let r = 0; r < 7; r++) for (let i = -1; i < 14; i++) rect(c, i * 40 + (r % 2) * 20 - ((t * 420) % 40), 48 + r * 20, 38, 18, (i + r) % 3 ? '#d9d5c4' : '#c4bfab');
    for (let i = 0; i < 4; i++) { const lx = W - ((t * 420 + i * 170) % 680); rect(c, lx, 18, 60, 8, '#fff3c4'); glow(c, lx + 30, 24, 70, '255,240,180', 0.25); }
    rect(c, 300, 50, 170, 56, '#05060e'); rect(c, 304, 54, 162, 48, '#0f9d58');
    sign(c, 'BREXIT  >>>', 385, 72, '#0f9d58', '#ffffff', 18);
    sign(c, 'NO RE-ENTRY', 385, 94, '#0b7a44', '#d7ffe8', 9);
    grad(c, ['#3b3f4c', '#15171f'], 196, H);
    for (const y of [246, 296]) for (let i = 0; i < 9; i++) rect(c, W - ((t * 560 + i * 70) % 630), y, 38, 4, '#ffcf44');
    const portal = 470;
    vortex(c, portal, 150, 60, t, ['#a855f7', '#48e0f0', '#d8b4fe']); glow(c, portal, 150, 130, '168,85,247', 0.6);
    const bx = 400 - (t * 60) % 180;
    rect(c, bx - 60, 162, 130, 66, '#05060e'); rect(c, bx - 57, 165, 124, 60, '#d81f2a');
    for (let i = 0; i < 5; i++) { rect(c, bx - 50 + i * 24, 170, 18, 12, '#ffe9b0'); rect(c, bx - 50 + i * 24, 206, 18, 12, '#ffe9b0'); }
    sign(c, 'BIG PROMISE HERE', bx + 5, 194, '#d81f2a', '#ffffff', 9);
    for (let i = 0; i < 2; i++) { const dx = 340 + i * 80 + Math.sin(t * 2 + i) * 14; const dy = 268 + i * 34 + Math.sin(t * 5 + i) * 5; puppet(c, dx, dy, (p) => { p(-7, -12, 14, 9, '#64748b'); p(-5, -9, 3, 3, '#ef4444'); p(-6, -19, 12, 6, '#14101c'); p(-9, -14, 18, 2, '#14101c'); p(9, -10, 1, 14, '#1c1917'); p(-4, -3, 8, 7, '#fff7e0'); }); }
    const by = 312 + Math.sin(t * 6) * 3;
    rect(c, 62, by - 44, 126, 36, '#05060e'); rect(c, 64, by - 42, 122, 32, '#f0761c'); rect(c, 64, by - 18, 122, 8, '#b8500c');
    sprite(c, 'hero-brian', 8, 92, by - 24); sprite(c, 'hero-danny', 28, 126, by - 24); sprite(c, 'hero-arin', idle(t), 160, by - 24);
    rect(c, 64, by - 30, 122, 20, '#f0761c'); rect(c, 72, by - 28, 32, 10, '#ffe9b0'); rect(c, 112, by - 28, 32, 10, '#ffe9b0');
    disc(c, 84, by - 4, 12, '#14101c'); disc(c, 166, by - 4, 12, '#14101c'); disc(c, 84, by - 4, 4, '#cbd5e1'); disc(c, 166, by - 4, 4, '#cbd5e1');
    for (let i = 0; i < 8; i++) rect(c, 50 - ((t * 300 + i * 20) % 90), by - 34 + i * 4, 26, 2, 'rgba(255,255,255,0.45)');
  },
  'jk-ritual': (c, t) => {
    const q = t % LOOP;
    layer(c, 'sky-glasgow-rift', 0); grad(c, ['rgba(24,8,44,0)', '#120822'], 120, 230);
    const tear = Math.max(0, Math.min(1, (q - 2.6) / 1.6));
    const worlds = [['#c2571a', '#3a1206'], ['#4fc3f7', '#3fbf3a'], ['#34d399', '#1e3a8a'], ['#fb7185', '#7c2d92'], ['#c084fc', '#1e1b4b']];
    if (tear > 0) {
      worlds.forEach(([a, b], i) => {
        const cx = 48 + i * 96;
        const hh = 150 * tear;
        const g = c.createLinearGradient(0, 100 - hh / 2, 0, 100 + hh / 2);
        g.addColorStop(0, a); g.addColorStop(1, b);
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(cx - 40, 100 - hh * 0.4); c.lineTo(cx - 8, 100 - hh / 2); c.lineTo(cx + 40, 100 - hh * 0.36);
        c.lineTo(cx + 32, 100 + hh * 0.42); c.lineTo(cx - 4, 100 + hh / 2); c.lineTo(cx - 36, 100 + hh * 0.38);
        c.closePath(); c.fill();
        c.lineWidth = 3; c.strokeStyle = '#fff7e0'; c.stroke();
        if (tear > 0.6) sign(c, ['ORCS', 'LOOPS', 'KEYS', 'CRIME', 'SHIPS'][i], cx, 100, '#120822', '#fff7e0', 9);
      });
    }
    poly(c, [0, 250, 480, 232, 480, 360, 0, 360], '#2a2036'); poly(c, [0, 250, 480, 232, 480, 240, 0, 258], '#5a4a72');
    runes(c, 350, 292, 90 + tear * 60, 22 + tear * 12, t);
    puppet(c, 356 - Math.sin(t - 0.35) * 8, 292, (p) => { p(-10, -4, 30, 4, '#0a0514'); p(-24, -6, 16, 3, '#0a0514'); p(18, -7, 18, 3, '#0a0514'); }, { alpha: 0.8 });
    jk(c, 356 + Math.sin(t) * 8, 290 - tear * 26, t);
    for (let i = 0; i < 3; i++) sentence(c, ['"NO. NEW DRAFT."', '"meanwhile, in another genre..."', '"they were never in Glasgow"'][i], 240 + Math.cos(t * 0.7 + i * 2.1) * 130, 196 + Math.sin(t * 0.7 + i * 2.1) * 26, Math.sin(t + i) * 0.1, 13);
    if (tear > 0.3) {
      (['hero-brian', 'hero-danny', 'hero-arin'] as const).forEach((k, i) => sprite(c, k, 15, 90 + i * 64, 300 - tear * (70 + i * 22) + Math.sin(t * 4 + i) * 6, { rot: Math.sin(t * 2 + i) * 0.7 }));
      rect(c, 262, 150 - tear * 30, 10, 5, '#dc2626');
    } else heroes(c, t, [82, 146, 206], 322);
    for (let i = 0; i < 14; i++) { const a = t * 1.3 + i; rect(c, 240 + Math.cos(a) * 200 * hash(i + 2), 180 + Math.sin(a) * 90, 9, 7, '#f3e9d8'); }
  },
  'wow-level': (c, t) => {
    grad(c, ['#f0913a', '#ffd27a', '#ffe9b0'], 0, 214);
    for (let i = 0; i < 6; i++) poly(c, [i * 100 - 60, 214, i * 100 + 20, 78 + hash(i) * 50, i * 100 + 100, 214], '#b3542a');
    rect(c, 292, 52, 168, 162, '#7a2a1a'); rect(c, 336, 106, 80, 108, '#2a0f0a');
    for (let i = 0; i < 6; i++) poly(c, [292 + i * 30, 54, 304 + i * 30, 16, 316 + i * 30, 54], '#4a1a10');
    for (const x of [280, 448]) { rect(c, x, 34, 24, 180, '#5a2014'); poly(c, [x - 6, 36, x + 12, 2, x + 30, 36], '#a83a20'); }
    sign(c, 'LFG', 376, 82, '#7f1d1d', '#ffd23f', 16);
    for (let i = 0; i < 3; i++) { const x = 20 + i * 88; rect(c, x, 150, 72, 64, '#8a5a34'); poly(c, [x - 6, 152, x + 36, 122, x + 78, 152], ['#c2410c', '#1d4ed8', '#7c3aed'][i]); }
    grad(c, ['#c98a4a', '#6b3f1e'], 212, H); rect(c, 0, 212, W, 5, '#e0ad6a');
    rect(c, 160, 214, 36, 0, '#000');
    foe(c, 236, 232, 0, { top: '#b91c1c', legs: '#475569', build: 5, skin: '#6aa84f', bald: true }, { k: 0.86 });
    const by = 118 + Math.sin(t * 3) * 4; rect(c, 232, by, 9, 24, '#ffd23f'); rect(c, 232, by + 29, 9, 8, '#ffd23f'); glow(c, 236, by + 16, 34, '255,210,60', 0.5);
    heroes(c, t, [70, 132, 190], 314);
    shadow(c, 300, 300); puppet(c, 300, 300 - Math.abs(step(t)) * 6, murloc, { flip: true }); shadow(c, 344, 336); puppet(c, 344, 336 - Math.abs(step(t, 1)) * 6, murloc, { flip: true, k: 0.86 });
    foe(c, 408, 310, t, { top: '#6b4a2a', legs: '#4a3420', skin: '#6aa84f', bald: true, build: 7, tall: 3, mouth: true, extra: (p, hy) => { p(-26, hy + 6, 20, 13, '#9aa3b8'); p(10, hy + 6, 20, 13, '#9aa3b8'); p(-24, hy, 4, 7, '#e2e8f0'); p(24, hy, 4, 7, '#e2e8f0'); p(4, hy + 8, 2, 4, '#fff'); } });
    foe(c, 456, 342, t * 1.5, { top: '#2563eb', legs: '#78350f', hair: '#f472b6', extra: (p, hy) => { p(-2, hy + 2, 9, 4, '#fbbf24'); p(-19, hy + 8, 13, 18, '#a16207'); p(-16, hy + 4, 7, 5, '#ffd23f'); } }, { k: 0.6 });
  },
  'wow-leeroy': (c, t) => {
    grad(c, ['#1a0f1c', '#3a1a1a'], 0, 214);
    for (let i = 0; i < 7; i++) { rect(c, i * 76 - 10, 20, 26, 194, '#2a1a26'); rect(c, i * 76 - 10, 20, 5, 194, '#4a2f3e'); }
    for (let i = 0; i < 5; i++) glow(c, 40 + i * 100, 214, 60, '255,90,20', 0.35);
    grad(c, ['#4a3034', '#170d12'], 212, H);
    for (let i = 0; i < 16; i++) { const x = 14 + i * 30; const y = 222 + (i % 3) * 7; disc(c, x, y - 8, 9, i % 2 ? '#6b7a3a' : '#7a4a5a'); disc(c, x - 3, y - 12, 3, 'rgba(255,255,255,0.3)'); }
    for (let i = 0; i < 4; i++) foe(c, 24 + i * 26, 226, 0, { top: ['#1d4ed8', '#7c3aed', '#15803d', '#be123c'][i], legs: '#1f2937', build: 2 }, { k: 0.62, flip: i < 2 });
    const cyc = t % 8;
    const DASH = 1.5;
    if (cyc < 4.5) {
      const n = Math.floor(cyc / DASH);
      const q = (cyc % DASH) / DASH;
      const right = n % 2 === 0;
      const x = right ? -60 + q * 600 : 540 - q * 600;
      for (let i = 1; i < 6; i++) { const tx = x - (right ? 1 : -1) * i * 22; puppet(c, tx, 316, leeroy(0.6), { flip: !right, alpha: 0.16, ink: '#ff9a2e' }); disc(c, tx - (right ? 20 : -20), 314, 9 - i, 'rgba(220,200,170,0.5)'); }
      shadow(c, x, 316, 60); puppet(c, x, 316, leeroy(Math.sin(t * 22)), { flip: !right });
      heroes(c, t, [150, 232, 316], 300 - 66 * Math.max(0, Math.sin(q * Math.PI)), 'jump');
    } else {
      const fall = Math.min(1, (cyc - 4.5) / 0.5);
      shadow(c, 372, 330, 70); puppet(c, 356 + fall * 26, 318, leeroy(0.3), { rot: fall * 1.45 });
      for (let i = 0; i < 4; i++) { const a = t * 5 + i * 1.57; rect(c, 428 + Math.cos(a) * 20, 268 + Math.sin(a) * 6, 5, 5, '#ffd23f'); }
      const hit = Math.floor(t * 7) % 2;
      shadow(c, 262, 310); sprite(c, 'hero-danny', hit ? 17 : 18, 262, 310); shadow(c, 236, 336); sprite(c, 'hero-arin', hit ? 20 : 19, 236, 336); shadow(c, 150, 300); sprite(c, 'hero-brian', idle(t), 150, 300);
      if (hit) glow(c, 330, 286, 34, '255,210,80', 0.9);
      sign(c, 'NOW HIT HIM', 356, 212, '#05060e', '#ffcf44', 11);
    }
  },
  'sonic-level': (c, t) => {
    grad(c, ['#2f8fe8', '#8fd4ff'], 0, 200);
    for (let i = 0; i < 5; i++) { const x = (i * 130 - t * 8 + 650) % 650 - 80; disc(c, x, 40 + (i % 2) * 22, 16, '#fff'); disc(c, x + 18, 44 + (i % 2) * 22, 20, '#fff'); disc(c, x + 40, 46 + (i % 2) * 22, 14, '#fff'); }
    for (let i = 0; i < 6; i++) { poly(c, [i * 100 - 60, 214, i * 100, 120 + hash(i) * 30, i * 100 + 70, 214], i % 2 ? '#2f9e5a' : '#268a4c'); }
    rect(c, 26, 120, 34, 94, '#7fd8ff'); for (let i = 0; i < 6; i++) rect(c, 28 + i * 6, 120 + ((t * 90 + i * 30) % 90), 2, 14, '#fff');
    loop(c, 250, 222, 76);
    palm(c, 132, 220, 92, '#2fae4a'); palm(c, 404, 220, 74, '#2fae4a');
    checker(c, 224, t * 90);
    sign(c, 'GOTTA GO FAX', 420, 196, '#7a431a', '#ffe08a', 11);
    rect(c, 440, 206, 34, 18, '#d6d3c4'); rect(c, 448, 198 - ((t * 10) % 10), 18, 12, '#fff');
    const a = -Math.PI / 2 + ((t * 1.5) % (Math.PI * 2)) + Math.PI;
    sprite(c, 'hero-arin', Math.floor(t * 12) % 8, 250 + Math.cos(a) * 46, 152 + Math.sin(a) * 46, { rot: a - Math.PI / 2, k: 0.62 });
    shadow(c, 86, 314); sprite(c, 'hero-danny', Math.floor(t * 12) % 8, 86, 314); shadow(c, 148, 296); sprite(c, 'hero-brian', Math.floor(t * 12 + 3) % 8, 148, 296);
    for (let i = 0; i < 7; i++) ring(c, 196 + i * 20, 256 - Math.sin((i / 6) * Math.PI) * 24, t, i * 0.4);
    shadow(c, 352, 304); puppet(c, 352 - Math.sin(t * 2) * 18, 304, bot('bug', t), { flip: true });
    puppet(c, 420, 262 + Math.sin(t * 4) * 8, bot('wasp', t), { flip: true });
    shadow(c, 430, 338); puppet(c, 430, 338, bot('crab', t), { flip: true }); disc(c, 398 - ((t * 60) % 80), 292 - Math.sin(((t * 60) % 80) / 80 * Math.PI) * 40, 6, '#7c2d12');
  },
  'sonic-boss': (c, t) => {
    grad(c, ['#5b2a86', '#f0719a', '#ffc27a'], 0, 214);
    disc(c, 240, 170, 60, '#fff0b8');
    for (let i = 0; i < 6; i++) poly(c, [i * 100 - 60, 214, i * 100, 130 + hash(i + 3) * 40, i * 100 + 70, 214], '#5a2a5a');
    palm(c, 50, 220, 104, '#3a1a4a'); palm(c, 420, 220, 90, '#3a1a4a');
    rect(c, 352, 146, 70, 48, '#14101c'); for (let i = 0; i < 6; i++) poly(c, [352 + i * 12, 146, 360 + i * 12, 146, 354 + i * 12, 156, 346 + i * 12, 156], '#fff'); sign(c, 'TRAILER 1  TAKE 1', 387, 176, '#14101c', '#f4f1e6', 8);
    checker(c, 224, 0);
    const q = t % 6;
    if (q < 2.6) {
      const x = 240 + Math.sin(q * 5) * 190; const y = 292 - Math.abs(Math.sin(q * 8)) * 80;
      for (let i = 1; i < 5; i++) disc(c, x - Math.cos(q * 5) * i * 15, y + i * 2, 22 - i * 3, `rgba(75,127,240,${0.42 - i * 0.08})`);
      disc(c, x, y, 24, '#3560c0'); vortex(c, x, y, 24, t * 6, ['#7fb0ff', '#4b7ff0']);
      heroes(c, t, [80, 150, 216], 326, 'hurt');
    } else {
      const smile = q > 3.8 ? 1 : 0;
      shadow(c, 340, 326, 50); puppet(c, 340, 326, hedgehog(smile), { flip: true, k: 1.12 });
      if (smile) {
        c.save(); c.beginPath(); c.rect(22, 20, 180, 118); c.clip();
        rect(c, 22, 20, 180, 118, '#2a1030'); puppet(c, 84, 446, hedgehog(1), { k: 3.6 }); c.restore();
        c.lineWidth = 3; c.strokeStyle = '#ffcf44'; c.strokeRect(22, 20, 180, 118);
      }
      heroes(c, t, [70, 134, 198], 326, smile ? 'hurt' : 'idle', smile > 0);
    }
  },
  'ffzelda-level': (c, t) => {
    layer(c, 'sky-fantasy-meadow', 0); layer(c, 'far-fantasy-castle', 34); layer(c, 'mid-fantasy-zelda', 48); layer(c, 'road-zelda', 212);
    c.save();
    c.beginPath(); c.moveTo(258, 0); c.lineTo(W, 0); c.lineTo(W, H); c.lineTo(212, H); c.closePath(); c.clip();
    grad(c, ['#04121f', '#0b3a4a', '#0f6a5a'], 0, 214); grad(c, ['#14505a', '#061a24'], 212, H);
    for (let i = 0; i < 12; i++) { const x = 250 + i * 22; const h = 40 + hash(i) * 90; poly(c, [x - 9, 214, x - 6, 214 - h, x, 214 - h - 16, x + 7, 214 - h, x + 10, 214], i % 2 ? '#3fd0e8' : '#7ff0c8'); poly(c, [x - 6, 214 - h, x, 214 - h - 16, x - 1, 214], 'rgba(255,255,255,0.35)'); }
    glow(c, 370, 150, 140, '60,240,200', 0.35);
    c.restore();
    c.lineWidth = 4; c.strokeStyle = '#f5efe0'; c.beginPath(); c.moveTo(258, 0); c.lineTo(212, H); c.stroke();
    for (let i = 0; i < 4; i++) { rect(c, 24 + i * 22, 224 + (i % 2) * 6, 15, 14, '#b4603a'); rect(c, 27 + i * 22, 220 + (i % 2) * 6, 9, 5, '#8a4426'); }
    heroes(c, t, [66, 124, 184], 314, 'idle');
    rect(c, 178, 190 + Math.sin(t * 3) * 2, 5, 12, '#ffd23f'); disc(c, 180, 188 + Math.sin(t * 3) * 2, 5, '#ffd23f'); glow(c, 180, 192, 40, '255,220,90', 0.7);
    const turn = Math.floor(t / 1.2) % 3;
    const adv = (i: number): number => (turn === i ? Math.sin(((t % 1.2) / 1.2) * Math.PI) * 34 : 0);
    shadow(c, 316 - adv(0), 280); sprite(c, 'enemy-blackmage', turn === 0 ? 5 : 0, 316 - adv(0), 280, { flip: true });
    foe(c, 356 - adv(1), 316, turn === 1 ? t : 0, { top: '#7a5a34', legs: '#6b4a2a', skin: '#5fae4a', bald: true, extra: (p, hy) => { p(-8, hy - 4, 15, 17, '#8a6a3e'); p(0, hy + 2, 7, 7, '#5fae4a'); p(3, hy + 3, 3, 3, '#fde047'); p(16, hy + 4, 3, 13, '#e2e8f0'); p(-14, hy + 14, 6, 8, '#fbbf24'); } }, { k: 0.72 });
    shadow(c, 424 - adv(2), 338, 50); sprite(c, 'enemy-darknut', turn === 2 ? 4 : 0, 424 - adv(2), 338, { flip: true });
    for (let i = 0; i < 6; i++) puppet(c, 230 + i * 13 + Math.sin(t * 9 + i) * 3, 346 - Math.abs(Math.sin(t * 8 + i)) * 12, chicken, { flip: true, k: 0.62 });
  },
  'ffzelda-boss': (c, t) => {
    grad(c, ['#1a0608', '#7a1f14', '#f08a2e'], 0, 214);
    for (let i = 0; i < 5; i++) { rect(c, i * 116 - 6, 0, 22, 214, '#2a1420'); rect(c, i * 116 - 6, 0, 5, 214, '#5a3044'); poly(c, [i * 116 + 32, 150, i * 116 + 32, 60, i * 116 + 58, 26, i * 116 + 84, 60, i * 116 + 84, 150], ['#38bdf8', '#a855f7', '#34d399'][i % 3]); }
    for (let i = 0; i < 26; i++) rect(c, hash(i) * W, 220 - ((t * 60 + hash(i + 5) * 220) % 220), 3, 3, '#ffd27a');
    grad(c, ['#4a2030', '#160810'], 212, H);
    for (let i = 0; i < 6; i++) { sprite(c, 'enemy-blackmage', 0, 30 + i * 30, 224 - Math.abs(Math.sin(t * 2 + i)) * 4, { k: 0.5 }); }
    const swing = Math.sin(t * 1.4);
    const ang = -0.05 + swing * 0.09;
    shadow(c, 404, 312, 60); puppet(c, 404, 312, sephiganon, { flip: true, k: 1.1 });
    c.save(); c.translate(366, 222); c.rotate(ang); rect(c, -440, -3, 440, 6, '#05060e'); rect(c, -440, -2, 440, 4, '#dbe4f5'); rect(c, -440, -2, 440, 1, '#fff'); rect(c, -4, -9, 6, 18, '#c9a227'); c.restore();
    heroes(c, t, [90, 160, 232], 334, 'hurt');
    for (let i = 0; i < 9; i++) poly(c, [380 + Math.sin(t + i) * 80, (t * 30 + i * 44) % 330, 386 + Math.sin(t + i) * 80, (t * 30 + i * 44) % 330 + 3, 378 + Math.sin(t + i) * 80, (t * 30 + i * 44) % 330 + 10], '#0b0b12');
  },
  'gta-level': (c, t) => {
    grad(c, ['#4a1d7a', '#e0408a', '#ff9a5a', '#ffd9a0'], 0, 214);
    disc(c, 150, 150, 46, '#fff0b8'); for (let i = 0; i < 5; i++) rect(c, 100, 146 + i * 9, 100, 2 + i, '#ff9a5a');
    rect(c, 0, 184, W, 30, '#b0407a'); for (let i = 0; i < 18; i++) rect(c, hash(i) * W, 186 + hash(i + 4) * 26, 22, 1, '#ffd9a0');
    const hotels: [number, string, string][] = [[266, '#f9a8d4', 'HOTEL'], [340, '#99f6e4', 'OCEAN'], [414, '#fde68a', 'VICE-ISH']];
    hotels.forEach(([x, col, name], i) => { rect(c, x, 82 - i * 12, 68, 132 + i * 12, col); rect(c, x + 28, 66 - i * 12, 12, 40, col); for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) rect(c, x + 7 + k * 20, 104 + r * 24, 14, 11, (r + k) % 2 ? '#fff3c4' : '#5a3a7a'); sign(c, name, x + 34, 88 - i * 8, '#2a1040', '#ff8fd0', 9); });
    palm(c, 24, 216, 122, '#2a1a4a'); palm(c, 236, 216, 104, '#2a1a4a');
    for (let i = 0; i < 5; i++) { const lit = i < 1 + (Math.floor(t * 0.8) % 5); c.font = 'bold 22px sans-serif'; c.textAlign = 'center'; c.fillStyle = lit ? '#ffd23f' : 'rgba(20,10,40,0.45)'; c.fillText('\u2605', 176 + i * 26, 28); }
    grad(c, ['#8a7a94', '#3a2f4a'], 212, H); rect(c, 0, 212, W, 5, '#e6d2c4'); for (let i = 0; i < 7; i++) rect(c, i * 80, 352, 44, 4, '#ffd23f');
    foe(c, 386, 238, 0, { skin: '#c98d68', hair: '#2a1a16', hairLong: true, top: '#f4f1e6', legs: '#3a5a8a' }, { k: 0.94 });
    foe(c, 436, 238, 0, { skin: '#d9a47e', hair: '#1d4ed8', top: '#14b8a6', legs: '#c9b48a', extra: (p, hy) => { p(-9, hy, 4, 2, '#1d4ed8'); p(-4, hy + 13, 2, 2, '#fff'); p(2, hy + 17, 2, 2, '#fff'); p(0, hy + 9, 6, 2, '#6b4326'); } }, { k: 0.98 });
    convertible(c, 408, 262);
    heroes(c, t, [60, 124, 188], 322);
    foe(c, 292, 312, t, { skin: '#e0805a', hair: '#e8c46a', hairLong: true, top: '#e0805a', legs: '#2563eb', mouth: true });
    puppet(c, 262, 270 + Math.sin(t * 8) * 3, gator, { flip: true, k: 0.9 });
    foe(c, 350, 338, t, { top: '#a3e635', legs: '#14101c', hair: '#f472b6', extra: (p, hy) => { p(17, hy - 8, 1, 22, '#cbd5e1'); p(14, hy - 16, 8, 8, '#fff7cf'); p(16, hy - 14, 4, 4, '#334155'); } });
    glow(c, 318, 250, 24, '255,250,210', 0.5);
  },
  airships: (c, t) => {
    layer(c, 'sky-fantasy-storm', 0); grad(c, ['rgba(20,8,44,0)', '#1a0f38'], 120, 230);
    layer(c, 'far-fantasy-islands', 40, t * 8);
    const bob = Math.sin(t * 1.4) * 3;
    c.save(); c.translate(0, bob); layer(c, 'mid-fantasy-airship', 48, 40); c.restore();
    layer(c, 'road-airship', 212, 40);
    poly(c, [250, 146, 330, 120, 344, 190, 256, 198], '#e8e2d0');
    c.save(); c.globalAlpha = 0.6;
    puppet(c, 300 + Math.sin(t * 1.3) * 4, 196, (p) => { p(-4, -26, 9, 26, '#1a0f2a'); p(-3, -34, 8, 9, '#1a0f2a'); for (let i = 0; i < 4; i++) { p(-20 - (i % 2) * 4, -30 + i * 7, 18, 2, '#1a0f2a'); p(5, -28 + i * 7, 18 + (i % 2) * 4, 2, '#1a0f2a'); } });
    c.restore();
    rect(c, 336, 216, 144, 40, '#5a3418'); rect(c, 336, 212, 144, 6, '#c98a4a');
    jk(c, 416, 214, t);
    const cx = 210 + Math.sin(t * 1.2) * 6;
    rect(c, cx - 1, 0, 2, 66, '#8a7a5a');
    c.strokeStyle = '#d8b4fe'; c.lineWidth = 2;
    for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(cx, 62); c.quadraticCurveTo(cx + i * 13, 80, cx + i * 9, 128); c.stroke(); }
    sentence(c, 'and then she waited', cx, 98, 0, 9); poly(c, [cx - 8, 126, cx, 108, cx + 8, 126], '#f472b6'); disc(c, cx + 14, 102, 6, '#38bdf8'); glow(c, cx, 100, 50, '192,132,252', 0.4);
    const land = Math.min(1, (t % LOOP) / 1.6);
    const cy = -40 + land * 372;
    convertible(c, 104, cy);
    if (land < 1) { poly(c, [60, cy - 96, 104, cy - 130, 148, cy - 96], '#f472b6'); rect(c, 66, cy - 96, 1, 60, '#fff'); rect(c, 142, cy - 96, 1, 60, '#fff'); }
    if (land >= 1) heroes(c, t, [190, 246, 296], 326);
  },
  'act4-open': (c, t) => {
    grad(c, ['#0b0714', '#1c0d2a'], 0, H);
    barRoom(c, 0, 1); rect(c, 0, 0, W, H, 'rgba(8,4,20,0.72)');
    poly(c, [300, 0, 420, 0, 470, 320, 300, 320], 'rgba(255,220,160,0.08)');
    partyTable(c, 372, 300, t, 1);
    sentence(c, 'to be written', 190, 170, -0.05, 26);
    const a = 0.12 + Math.max(0, Math.sin(t * 0.9)) * 0.3;
    puppet(c, 150, 330, (p) => { p(-6, -36, 13, 36, '#05020c'); p(-5, -48, 11, 13, '#05020c'); for (let i = 0; i < 4; i++) { p(-32 + i * 3, -40 + i * 9, 28, 3, '#05020c'); p(6, -42 + i * 9, 30 - i * 3, 3, '#05020c'); } p(1, -43, 2, 2, '#c084fc'); }, { k: 1.4, alpha: a });
  }
};

export const SCENE_LOOP_SEC = LOOP;

export function drawStoryScene(c: Ctx, sceneId: string, t: number): void {
  c.imageSmoothingEnabled = false;
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, W, H);
  rect(c, 0, 0, W, H, '#05060e');
  SCENES[sceneId]?.(c, t);
}

export function hasStoryBlockout(sceneId: string): boolean {
  return Boolean(SCENES[sceneId]);
}

// ------------------------------------------------------------------ BOSS ENTRANCE LAB

const BOSS_KEY: Record<EntranceBossId, { key: string; stage: 'club' | 'train' | 'kotti' | 'square'; accent: string; portrait: string }> = {
  sven: { key: 'boss-sven', stage: 'club', accent: '#38bdf8', portrait: 'art/portrait-boss-sven-anim' },
  baki: { key: 'boss-baki', stage: 'train', accent: '#f59e0b', portrait: 'art/portrait-boss-baki-anim' },
  yujiro: { key: 'boss-yujiro', stage: 'kotti', accent: '#ef4444', portrait: 'art/portrait-boss-yujiro-anim' },
  duke: { key: '', stage: 'square', accent: '#5fb39c', portrait: '' }
};

const ease = (v: number): number => { const q = Math.max(0, Math.min(1, v)); return 1 - (1 - q) ** 3; };
const span = (ms: number, from: number, to: number): number => Math.max(0, Math.min(1, (ms - from) / (to - from)));

function text(c: Ctx, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center'): void {
  c.font = `bold ${size}px ui-monospace, Menlo, monospace`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillStyle = '#05060e';
  c.fillText(s, x + 2, y + 2);
  c.fillStyle = color;
  c.fillText(s, x, y);
}

function portraitTile(c: Ctx, path: string, frame: number, x: number, y: number, s: number, border: string): void {
  rect(c, x - 2, y - 2, s + 4, s + 4, border);
  if (!path) {
    c.save();
    c.beginPath();
    c.rect(x, y, s, s);
    c.clip();
    rect(c, x, y, s, s, '#1c2a3a');
    puppet(c, x + s / 2, y + s * 2.05, duke, { k: s / 56 });
    c.restore();
    return;
  }
  const im = img(path);
  if (im) c.drawImage(im, frame * 96, 0, 96, 96, x, y, s, s);
}

function speech(c: Ctx, path: string, frame: number, name: string, color: string, line: string, q: number, right: boolean): void {
  rect(c, 14, 286, 452, 62, '#ffcf44');
  rect(c, 16, 288, 448, 58, '#05060e');
  portraitTile(c, path, frame, right ? 408 : 22, 292, 50, color);
  const tx = right ? 26 : 84;
  text(c, name, tx, 302, 10, color, 'left');
  text(c, line.slice(0, Math.ceil(line.length * Math.min(1, q * 2.2))), tx, 324, 12, '#f4f1e6', 'left');
}

export function drawBossEntrance(c: Ctx, bossId: EntranceBossId, style: EntranceStyleId, ms: number): void {
  const def = ENTRANCE_BOSSES.find((b) => b.id === bossId) ?? ENTRANCE_BOSSES[0];
  const cfg = BOSS_KEY[bossId];
  const t = ms / 1000;
  c.imageSmoothingEnabled = false;
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  rect(c, 0, 0, W, H, '#05060e');

  const pan = style === 'today' ? Math.sin(span(ms, 0, 1100) * Math.PI) * 96 : 0;
  c.save();
  c.translate(-pan, 0);
  if (cfg.stage === 'train') { layer(c, 'sky-berlin-underground', 40); layer(c, 'far-berlin-ubahn-train', 88, t * 50); layer(c, 'mid-berlin-ubahn', 46); layer(c, 'road-ubahn', 212); }
  else if (cfg.stage === 'square') { layer(c, 'sky-glasgow-night', 0); layer(c, 'far-glasgow-skyline', 44); layer(c, 'mid-glasgow-subway', 48, 260); layer(c, 'road-glasgow', 212); }
  else { layer(c, 'sky-berlin-night', 0); layer(c, 'far-berlin-skyline', 44); layer(c, 'mid-berlin-street', 48, cfg.stage === 'club' ? 0 : 200); layer(c, 'road-berlin', 212); }

  const signature = style === 'signature';
  const staged = style === 'walkon' || signature;
  const enter = style === 'today' ? ease(span(ms, 500, 1500)) : style === 'card' ? ease(span(ms, 100, 700)) : ease(span(ms, 350, 1150));
  let bx = 540 - enter * 180;
  let by = 312;
  let ink: string | undefined;
  let bossVisible = true;
  let door = 0;
  if (signature && bossId === 'sven') { door = ease(span(ms, 200, 800)); bx = 360; ink = ms < 1150 ? '#0b0b14' : undefined; bossVisible = ms > 350; by = 300 + ease(span(ms, 800, 1200)) * 12; }
  if (signature && bossId === 'baki') { bx = 340; bossVisible = ms > 900; }
  if (signature && bossId === 'duke') { bx = 392 - ease(span(ms, 600, 1100)) * 40; by = 250 + span(ms, 700, 1050) * 62; ink = undefined; }
  if (staged && !signature && ms < 1150) ink = '#0b0b14';

  if (door > 0) {
    rect(c, 312, 116, 96, 98, '#14151f'); rect(c, 318, 122, 84, 92, Math.floor(t * 9) % 2 ? '#ff3b4e' : '#7a1424');
    rect(c, 318, 122, 84 * (1 - door), 92, '#4a4d5c'); glow(c, 360, 180, 120, '255,50,70', 0.5 * door);
  }
  const dim = staged ? 0.5 * span(ms, 0, 300) * (1 - span(ms, 4200, 4500)) : 0;
  if (dim > 0) rect(c, -100, 0, 700, H, `rgba(5,4,14,${dim})`);
  if (signature && bossId === 'baki' && ms < 1000) rect(c, -100, 0, 700, H, Math.floor(ms / 90) % 3 === 0 && ms < 420 ? 'rgba(5,4,14,0.2)' : 'rgba(3,2,8,0.97)');

  const lineA = staged ? ms > 1250 && ms < 2600 : false;
  const lineB = staged ? ms >= 2600 && ms < 3650 : false;
  heroes(c, t, [70, 128, 184], 312);
  if (signature && bossId === 'yujiro') {
    const q = span(ms, 150, 1100);
    c.strokeStyle = '#05060e'; c.lineWidth = 3; c.beginPath(); c.moveTo(480, 312); for (let i = 1; i <= Math.floor(q * 10); i++) c.lineTo(480 - i * 26, 312 + (i % 2 ? -7 : 8)); c.stroke();
  }
  if (signature && bossId === 'duke') { rect(c, 360, 250, 74, 56, '#6b6a72'); rect(c, 354, 244, 86, 8, '#8d8c96'); }
  if (bossVisible) {
    if (by > 280) shadow(c, bx, 312, 64);
    if (bossId === 'duke') puppet(c, bx, by + 6, dukeOnFoot, { flip: true, ink });
    else sprite(c, cfg.key, lineA ? (Math.floor(ms / 160) % 2 ? 0 : 5) : Math.floor(ms / 160) % 2 && enter < 1 ? 1 : 0, bx, by, { flip: true, ink });
  }
  c.restore();

  if (style === 'today') {
    if (ms < 900) {
      const a = 1 - span(ms, 760, 900);
      c.save(); c.globalAlpha = a; rect(c, 0, 0, W, H, 'rgba(5,3,12,0.56)'); rect(c, 0, 0, W, 48, '#090512'); rect(c, 0, 312, W, 48, '#090512');
      const off = (1 - ease(span(ms, 0, 140))) * -64;
      poly(c, [-24 + off, 134, 504 + off, 108, 504 + off, 244, -24 + off, 270], '#16050e'); poly(c, [-24 + off, 132, 504 + off, 106, 504 + off, 110, -24 + off, 136], cfg.accent); poly(c, [-24 + off, 268, 504 + off, 242, 504 + off, 246, -24 + off, 272], '#ffcf44');
      portraitTile(c, cfg.portrait, 3, 56 + off, 138, 96, '#ffcf44');
      text(c, 'BOSS CHALLENGER', 312, 150, 8, '#ff4c4c'); text(c, def.name, 312, 180, 20, '#ffcf44'); text(c, `"${def.epithet}"`, 312, 208, 9, '#9be2ff');
      c.restore();
    }
    if (ms < 2800) {
      const sy = 0.15 + 0.85 * ease(span(ms, 0, 260));
      c.save(); c.translate(240, 112); c.scale(1, sy); rect(c, -240, -22, W, 44, 'rgba(22,5,12,0.9)'); const p = Math.floor(ms / 180) % 2; rect(c, -240, -22, W, 2, p ? '#ef4444' : '#ffcf44'); rect(c, -240, 20, W, 2, p ? '#ffcf44' : '#ef4444');
      text(c, 'WARNING!', 0, -13, 8, p ? '#ff4c4c' : '#ffcf44'); text(c, def.name, 0, 1, 13, '#ffcf44'); text(c, def.epithet, 0, 14, 8, '#9be2ff'); c.restore();
    } else speech(c, cfg.portrait, 2, def.name, cfg.accent, def.lines[0].text, span(ms, 2900, 3600), true);
  } else if (style === 'card') {
    const inn = ease(span(ms, 0, 200)); const out = ease(span(ms, 2100, 2350));
    if (out < 1) {
      const off = (1 - inn) * -480 + out * 480;
      rect(c, 0, 0, W, H, `rgba(5,3,12,${0.45 * inn * (1 - out)})`);
      poly(c, [off - 24, 124, off + 504, 96, off + 504, 246, off - 24, 274], '#0b0716'); poly(c, [off - 24, 121, off + 504, 93, off + 504, 97, off - 24, 125], cfg.accent); poly(c, [off - 24, 273, off + 504, 245, off + 504, 249, off - 24, 277], '#ffcf44');
      portraitTile(c, cfg.portrait, Math.floor(ms / 140) % 2 && ms > 500 ? 2 : 0, off + 34, 134, 112, cfg.accent);
      text(c, def.name, off + 172, 158, 24, '#ffcf44', 'left'); text(c, def.epithet, off + 172, 182, 10, '#9be2ff', 'left');
      const l = def.lines[0].text; text(c, `"${l.slice(0, Math.ceil(l.length * span(ms, 400, 1000)))}"`, off + 172, 212, 13, '#f4f1e6', 'left');
    } else text(c, 'FIGHT!', 240, 150, 30, '#ffcf44');
  } else {
    if (lineA) speech(c, cfg.portrait, Math.floor(ms / 140) % 2 ? 2 : 1, def.name, cfg.accent, def.lines[0].text, span(ms, 1250, 2300), true);
    if (lineB) { const who = def.lines[1].who === 'arin' ? 'arin' : 'danny'; speech(c, `art/portrait-${who}-anim`, Math.floor(ms / 140) % 2 ? 2 : 1, who === 'arin' ? 'ARIN HANSON' : 'DANNY SEXBANG', who === 'arin' ? '#f59e0b' : '#3fa9f5', def.lines[1].text, span(ms, 2600, 3400), false); }
    if (ms >= 3650 && ms < 4500) {
      const q = ease(span(ms, 3650, 3830)); const a = 1 - span(ms, 4350, 4500);
      c.save(); c.globalAlpha = a; rect(c, 0, 100, W * q, 56, 'rgba(5,6,14,0.88)'); rect(c, 0, 100, W * q, 2, cfg.accent); rect(c, 0, 154, W * q, 2, '#ffcf44');
      if (q > 0.5) { text(c, def.name, 240, 122, 26, '#ffcf44'); text(c, def.epithet, 240, 143, 9, '#9be2ff'); }
      c.restore();
    }
    if (ms >= 4500) text(c, 'FIGHT!', 240, 150, 30 + (1 - ease(span(ms, 4500, 4620))) * 24, '#ffcf44');
  }
}

export function entranceDuration(style: EntranceStyleId): number {
  return ENTRANCE_STYLES.find((s) => s.id === style)?.durationMs ?? 4000;
}
