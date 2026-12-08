// Text in the scene is drawn onto canvases with the system font, so nothing is
// fetched from the network.

import { CanvasTexture, SRGBColorSpace } from 'three';
import type { SignPlate } from '../rules/describe';

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const cache = new Map<string, CanvasTexture>();

function finish(canvas: HTMLCanvasElement): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const TONE = { red: '#c93636', green: '#177a43', blue: '#1b4fa8' } as const;

export const PLATE_W = 1.7;
export const plateHeight = (plate: SignPlate) => (plate.tone === 'blue' ? 0.78 : 1.22);

/** One static sign plate, like the ones on the pole today. */
export function plateTexture(plate: SignPlate): CanvasTexture {
  const key = `plate|${plate.tone}|${plate.lines.join('|')}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 512;
  const H = Math.round((W * plateHeight(plate)) / PLATE_W);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  const color = TONE[plate.tone];
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, W, H);
  g.lineWidth = 18;
  g.strokeStyle = color;
  g.beginPath();
  g.roundRect(14, 14, W - 28, H - 28, 30);
  g.stroke();
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const arrow = plate.tone !== 'blue';
  const rows = plate.lines.length;
  const top = 50;
  const bottom = H - (arrow ? 86 : 46);
  const step = (bottom - top) / rows;
  plate.lines.forEach((text, i) => {
    let size = Math.min(72, step * 0.92);
    g.font = `800 ${size}px ${FONT}`;
    while (g.measureText(text).width > W - 84 && size > 20) {
      size -= 2;
      g.font = `800 ${size}px ${FONT}`;
    }
    g.fillText(text, W / 2, top + step * (i + 0.5));
  });
  if (arrow) {
    const y = H - 58;
    g.lineWidth = 10;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(W / 2 - 84, y);
    g.lineTo(W / 2 + 84, y);
    g.moveTo(W / 2 - 62, y - 20);
    g.lineTo(W / 2 - 86, y);
    g.lineTo(W / 2 - 62, y + 20);
    g.moveTo(W / 2 + 62, y - 20);
    g.lineTo(W / 2 + 86, y);
    g.lineTo(W / 2 + 62, y + 20);
    g.stroke();
  }
  const tex = finish(canvas);
  cache.set(key, tex);
  return tex;
}

/** A shop sign or street-name blade. */
export function labelTexture(text: string, bg: string, fg: string, aspect: number): CanvasTexture {
  const key = `label|${text}|${bg}|${fg}|${aspect}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const H = 128;
  const W = Math.round(H * aspect);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = 78;
  g.font = `800 ${size}px ${FONT}`;
  while (g.measureText(text).width > W - 40 && size > 16) {
    size -= 2;
    g.font = `800 ${size}px ${FONT}`;
  }
  g.fillText(text, W / 2, H / 2 + 3);
  const tex = finish(canvas);
  cache.set(key, tex);
  return tex;
}

/** The sky: blue overhead, warm haze at the horizon. */
export function skyTexture(): CanvasTexture {
  const hit = cache.get('sky');
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const g = canvas.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#6fa5d8');
  grad.addColorStop(0.5, '#b7d3e6');
  grad.addColorStop(0.8, '#f6dfbf');
  grad.addColorStop(1, '#f9d3a4');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  const tex = finish(canvas);
  cache.set('sky', tex);
  return tex;
}
