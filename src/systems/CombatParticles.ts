import type Phaser from 'phaser';

export const PARTICLE_MS = {
  sparkTrails: 200, footPlumes: 245, contactLight: 155, landingCloud: 285, fragmentFlight: 400
};
export type ParticleKind = keyof typeof PARTICLE_MS;

function haze(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, h);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(0.42, color + '88');
  g.addColorStop(1, color + '00');
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

// Local origin at the hit or shoe. Productized Batch 08 smooth treatments
// (silk, haze, lens, split, shards) cached into per-scene CanvasTexture atlases.
export function paintParticle(ctx: CanvasRenderingContext2D, kind: ParticleKind, t: number): void {
  if (t < 0 || t >= 1) return;
  const u = 1 - (1 - t) ** 2;
  ctx.save();
  if (kind === 'sparkTrails') {
    const count = 6;
    for (let i = 0; i < count; i++) {
      const a = (i / (count - 1) - 0.5) * 1.55 - 0.24;
      const r = 5 + u * (24 + (i * 13) % 17);
      const x = r * Math.cos(a);
      const y = r * Math.sin(a) + t * t * 10;
      const length = (1 - t) * (10 + i % 4 * 3);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + t * t * 0.6);
      ctx.globalAlpha = (1 - t) ** 0.7;
      haze(ctx, -length * 0.3, 0, length * 0.85, 3.8, '#ffb737');
      const g = ctx.createLinearGradient(-length, 0, 0, 0);
      g.addColorStop(0, '#ff8b1000');
      g.addColorStop(0.68, '#ffcf44');
      g.addColorStop(1, '#ffffff');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-length, 0);
      ctx.quadraticCurveTo(-length * 0.35, -1.6, 0, -0.8);
      ctx.lineTo(0, 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (kind === 'contactLight') {
    ctx.globalAlpha = 1 - t;
    haze(ctx, 0, 0, 10 + u * 32, 8 + u * 26, '#ff9236');
    for (let i = 0; i < 2; i++) {
      ctx.rotate(Math.PI / 2);
      haze(ctx, 0, 0, (i % 2 ? 38 : 23) * (0.52 + u), 3 + 2 * t, '#ffe597');
    }
    const core = 10 * (1 - t) + 1;
    haze(ctx, 0, 0, core, core, '#ffffff');
  } else if (kind === 'fragmentFlight') {
    for (let i = 0; i < 8; i++) {
      const sign = i % 2 ? 1 : -1;
      const speed = 16 + (i * 17) % 25;
      const x = sign * speed * t;
      const y = 31 * t ** 2 - 86 * t * (1 - t);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(i + sign * (4 + i % 4) * t);
      ctx.globalAlpha = Math.min(1, 4 * (1 - t));
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : '#b5c8dc';
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(3, -2);
      ctx.lineTo(2, 1.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else {
    const foot = kind === 'footPlumes';
    const distance = foot ? 23 : 30;
    for (let i = 0; i < (foot ? 5 : 10); i++) {
      const side = foot || i % 2 ? -1 : 1;
      const f = (i * 7 % 11) / 11;
      const x = side * (3 + distance * (0.5 + f * 0.55) * u);
      const y = -8 * (0.45 + f) * u;
      ctx.globalAlpha = (0.25 + 0.18 * f) * (1 - t ** 1.5);
      haze(ctx, x, y, 4 + u * (11 + f * 4), 2 + u * 5, i % 3 ? '#c1cde0' : '#fff1db');
    }
  }
  ctx.restore();
}

const caches = new WeakMap<Phaser.Scene, { keys: Set<string>; active: number }>();

export function emitParticle(scene: Phaser.Scene, kind: ParticleKind, x: number, y: number,
  depth: number, dir = 1, scale = 1, tint?: number): boolean {
  let cache = caches.get(scene);
  if (!cache) {
    const keys = new Set<string>();
    caches.set(scene, cache = { keys, active: 0 });
    scene.events.once('shutdown', () => {
      for (const key of keys) scene.textures.remove(key);
      caches.delete(scene);
    });
  }
  if (cache.active >= 24) return true;
  const key = 'combat-' + kind;
  const duration = PARTICLE_MS[kind];
  const frames = Math.ceil(duration * 0.06);
  const size = 128;
  if (!cache.keys.has(key)) {
    if (!scene.textures.exists(key)) {
      const tex = scene.textures.createCanvas(key, size * 4, size * Math.ceil(frames / 4));
      if (!tex) return false;
      const ctx = tex.getContext();
      for (let i = 0; i < frames; i++) {
        const left = size * (i % 4);
        const top = size * Math.floor(i / 4);
        ctx.save();
        ctx.beginPath();
        ctx.rect(left, top, size, size);
        ctx.clip();
        ctx.translate(left + size / 2, top + size / 2);
        paintParticle(ctx, kind, i / frames);
        ctx.restore();
        tex.add(i, 0, left, top, size, size);
      }
      tex.refresh();
    }
    cache.keys.add(key);
  }
  const sprite = scene.add.image(x, y, key, 0).setDepth(depth).setFlipX(dir < 0).setScale(scale);
  if (tint !== undefined) sprite.setTint(tint);
  cache.active++;
  sprite.once('destroy', () => cache.active--);
  scene.tweens.addCounter({
    from: 0, to: frames, duration,
    onUpdate: tween => { if (sprite.active) sprite.setFrame(Math.min(frames - 1, Math.floor(tween.getValue() ?? 0))); },
    onComplete: () => { if (sprite.active) sprite.destroy(); }
  });
  return true;
}
