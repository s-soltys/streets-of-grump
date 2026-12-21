import type Phaser from 'phaser';
import type { Pin } from './notes';

const MAX_WIDTH = 960;

/** WebP keeps a 480x360 pixel-art frame around 30-50 KB. Safari cannot write WebP and falls back to JPEG. */
function encode(canvas: HTMLCanvasElement): string {
  const webp = canvas.toDataURL('image/webp', 0.82);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.85);
}

function copy(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const scale = Math.min(1, MAX_WIDTH / width);
  c.width = Math.round(width * scale);
  c.height = Math.round(height * scale);
  c.getContext('2d')!.drawImage(source, 0, 0, c.width, c.height);
  return c;
}

/** Draws the frozen frame once more and reads it back before the browser clears the WebGL buffer. */
export function grabFrame(game: Phaser.Game): string {
  const renderer = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  renderer.preRender();
  game.scene.render(renderer);
  renderer.postRender();
  return encode(copy(game.canvas, game.canvas.width, game.canvas.height));
}

export async function fromFile(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file);
  return encode(copy(bitmap, bitmap.width, bitmap.height));
}

export async function drawPins(image: string, pins: readonly Pin[], gameWidth: number): Promise<string> {
  if (!pins.length) return image;
  const img = new Image();
  img.src = image;
  await img.decode();
  const c = copy(img, img.naturalWidth, img.naturalHeight);
  const g = c.getContext('2d')!;
  const k = c.width / gameWidth;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `bold ${Math.round(11 * k)}px sans-serif`;
  pins.forEach((pin, i) => {
    const x = pin.at[0] * k;
    const y = pin.at[1] * k;
    g.beginPath();
    g.arc(x, y, 8 * k, 0, Math.PI * 2);
    g.fillStyle = '#e63946';
    g.fill();
    g.lineWidth = 1.5 * k;
    g.strokeStyle = '#fff';
    g.stroke();
    g.fillStyle = '#fff';
    g.fillText(String(i + 1), x, y + k * 0.5);
  });
  return encode(c);
}
