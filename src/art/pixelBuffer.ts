export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

const colorCache = new Map<string, Rgba>();

export function parseColor(hex: string): Rgba {
  const cached = colorCache.get(hex);
  if (cached) return cached;

  let clean = hex.trim();
  if (clean.startsWith('#')) {
    clean = clean.slice(1);
  }
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 255;

  if (clean.length === 3) {
    r = parseInt(clean[0] + clean[0], 16);
    g = parseInt(clean[1] + clean[1], 16);
    b = parseInt(clean[2] + clean[2], 16);
  } else if (clean.length === 6) {
    r = parseInt(clean.slice(0, 2), 16);
    g = parseInt(clean.slice(2, 4), 16);
    b = parseInt(clean.slice(4, 6), 16);
  } else if (clean.length === 8) {
    r = parseInt(clean.slice(0, 2), 16);
    g = parseInt(clean.slice(2, 4), 16);
    b = parseInt(clean.slice(4, 6), 16);
    a = parseInt(clean.slice(6, 8), 16);
  }

  const rgba: Rgba = { r, g, b, a };
  colorCache.set(hex, rgba);
  return rgba;
}

export function posMod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

/**
 * Crisp integer pixel-grid rasterizer (zero browser anti-aliasing).
 * Every shape writes exact discrete pixels with optional layered 1px outlines.
 */
export class PixelBuffer {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  clear(): void {
    this.data.fill(0);
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  isOpaque(x: number, y: number): boolean {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return false;
    return this.data[(iy * this.width + ix) * 4 + 3] >= 200;
  }

  hasAlpha(x: number, y: number): boolean {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return false;
    return this.data[(iy * this.width + ix) * 4 + 3] > 0;
  }

  px(x: number, y: number, color: string | null | undefined): void {
    if (!color) return;
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return;

    const c = parseColor(color);
    const idx = (iy * this.width + ix) * 4;
    if (c.a === 255) {
      this.data[idx] = c.r;
      this.data[idx + 1] = c.g;
      this.data[idx + 2] = c.b;
      this.data[idx + 3] = 255;
      return;
    }
    if (c.a === 0) return;

    // Porter-Duff source-over blend for explicit translucent shadows / lamp glow
    const srcA = c.a / 255;
    const dstA = this.data[idx + 3] / 255;
    const outA = srcA + dstA * (1 - srcA);
    if (outA <= 0) return;
    this.data[idx] = Math.round((c.r * srcA + this.data[idx] * dstA * (1 - srcA)) / outA);
    this.data[idx + 1] = Math.round((c.g * srcA + this.data[idx + 1] * dstA * (1 - srcA)) / outA);
    this.data[idx + 2] = Math.round((c.b * srcA + this.data[idx + 2] * dstA * (1 - srcA)) / outA);
    this.data[idx + 3] = Math.round(outA * 255);
  }

  erase(x: number, y: number): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return;
    const idx = (iy * this.width + ix) * 4;
    this.data[idx + 3] = 0;
  }

  rect(x: number, y: number, w: number, h: number, color: string): void {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = x0 + Math.round(w);
    const y1 = y0 + Math.round(h);
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.px(px, py, color);
      }
    }
  }

  rectFn(
    x: number,
    y: number,
    w: number,
    h: number,
    fn: (px: number, py: number, lx: number, ly: number) => string | null | undefined,
  ): void {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    for (let ly = 0; ly < rh; ly++) {
      for (let lx = 0; lx < rw; lx++) {
        const col = fn(x0 + lx, y0 + ly, lx, ly);
        if (col) this.px(x0 + lx, y0 + ly, col);
      }
    }
  }

  roundedRect(x: number, y: number, w: number, h: number, r: number, color: string): void {
    this.roundedRectFn(x, y, w, h, r, () => color);
  }

  roundedRectFn(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fn: (px: number, py: number, lx: number, ly: number) => string | null | undefined,
  ): void {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    const rad = Math.max(0, Math.min(r, Math.floor(Math.min(rw, rh) / 2)));

    for (let ly = 0; ly < rh; ly++) {
      for (let lx = 0; lx < rw; lx++) {
        let inside = true;
        if (rad > 0) {
          const cx = lx < rad ? rad - 0.5 : lx >= rw - rad ? rw - rad - 0.5 : lx;
          const cy = ly < rad ? rad - 0.5 : ly >= rh - rad ? rh - rad - 0.5 : ly;
          const dx = lx - cx;
          const dy = ly - cy;
          if (dx * dx + dy * dy > rad * rad + 0.15) {
            inside = false;
          }
        }
        if (inside) {
          const col = fn(x0 + lx, y0 + ly, lx, ly);
          if (col) this.px(x0 + lx, y0 + ly, col);
        }
      }
    }
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, color: string): void {
    this.ellipseFn(cx, cy, rx, ry, () => color);
  }

  ellipseFn(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    fn: (px: number, py: number, nx: number, ny: number) => string | null | undefined,
  ): void {
    if (rx <= 0 || ry <= 0) return;
    const minX = Math.floor(cx - rx - 1);
    const maxX = Math.ceil(cx + rx + 1);
    const minY = Math.floor(cy - ry - 1);
    const maxY = Math.ceil(cy + ry + 1);

    for (let py = minY; py <= maxY; py++) {
      const ny = (py - cy) / ry;
      const ny2 = ny * ny;
      if (ny2 > 1.05) continue;
      for (let px = minX; px <= maxX; px++) {
        const nx = (px - cx) / rx;
        if (nx * nx + ny2 <= 1.0) {
          const col = fn(px, py, nx, ny);
          if (col) this.px(px, py, col);
        }
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, color: string): void {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);

    const dx = Math.abs(ix1 - ix0);
    const dy = -Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;

    while (true) {
      this.px(ix0, iy0, color);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        ix0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        iy0 += sy;
      }
    }
  }

  poly(points: ReadonlyArray<readonly [number, number]>, color: string): void {
    this.polyFn(points, () => color);
  }

  polyFn(
    points: ReadonlyArray<readonly [number, number]>,
    fn: (px: number, py: number) => string | null | undefined,
  ): void {
    if (points.length < 3) return;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [, py] of points) {
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    const yStart = Math.max(0, Math.floor(minY));
    const yEnd = Math.min(this.height - 1, Math.ceil(maxY));

    for (let y = yStart; y <= yEnd; y++) {
      const scanY = y + 0.5;
      const nodes: number[] = [];
      let j = points.length - 1;
      for (let i = 0; i < points.length; i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if ((yi < scanY && yj >= scanY) || (yj < scanY && yi >= scanY)) {
          nodes.push(xi + ((scanY - yi) / (yj - yi)) * (xj - xi));
        }
        j = i;
      }
      nodes.sort((a, b) => a - b);
      for (let i = 0; i < nodes.length - 1; i += 2) {
        const xStart = Math.max(0, Math.floor(nodes[i]));
        const xEnd = Math.min(this.width - 1, Math.floor(nodes[i + 1]));
        for (let x = xStart; x <= xEnd; x++) {
          const col = fn(x, y);
          if (col) this.px(x, y, col);
        }
      }
    }
  }

  stamp(
    rows: readonly string[],
    x: number,
    y: number,
    palette: Record<string, string>,
    flipX = false,
  ): void {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const len = row.length;
      for (let c = 0; c < len; c++) {
        const ch = row[flipX ? len - 1 - c : c];
        if (ch === '.' || ch === ' ') continue;
        const col = palette[ch];
        if (col) {
          this.px(x0 + c, y0 + r, col);
        }
      }
    }
  }

  /**
   * Adds a crisp 1px outer pixel-art outline around all opaque pixels.
   */
  addOutline(outlineColor: string, connectivity: '4' | '8' = '4'): void {
    const w = this.width;
    const h = this.height;
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      if (this.data[i * 4 + 3] >= 200) {
        mask[i] = 1;
      }
    }

    const dirs4: ReadonlyArray<readonly [number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const dirs8: ReadonlyArray<readonly [number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ];
    const dirs = connectivity === '8' ? dirs8 : dirs4;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (mask[y * w + x] === 1) continue;
        let touches = false;
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h && mask[ny * w + nx] === 1) {
            touches = true;
            break;
          }
        }
        if (touches) {
          this.px(x, y, outlineColor);
        }
      }
    }
  }

  /**
   * Composites another PixelBuffer onto this buffer at (ox, oy).
   */
  blit(src: PixelBuffer, ox = 0, oy = 0, flipX = false): void {
    const dx0 = Math.round(ox);
    const dy0 = Math.round(oy);
    for (let sy = 0; sy < src.height; sy++) {
      const dy = dy0 + sy;
      if (dy < 0 || dy >= this.height) continue;
      for (let sx = 0; sx < src.width; sx++) {
        const actualSx = flipX ? src.width - 1 - sx : sx;
        const dx = dx0 + sx;
        if (dx < 0 || dx >= this.width) continue;
        const sIdx = (sy * src.width + actualSx) * 4;
        const sa = src.data[sIdx + 3];
        if (sa === 0) continue;
        const dIdx = (dy * this.width + dx) * 4;
        if (sa === 255) {
          this.data[dIdx] = src.data[sIdx];
          this.data[dIdx + 1] = src.data[sIdx + 1];
          this.data[dIdx + 2] = src.data[sIdx + 2];
          this.data[dIdx + 3] = 255;
        } else {
          const srcA = sa / 255;
          const dstA = this.data[dIdx + 3] / 255;
          const outA = srcA + dstA * (1 - srcA);
          if (outA <= 0) continue;
          this.data[dIdx] = Math.round((src.data[sIdx] * srcA + this.data[dIdx] * dstA * (1 - srcA)) / outA);
          this.data[dIdx + 1] = Math.round(
            (src.data[sIdx + 1] * srcA + this.data[dIdx + 1] * dstA * (1 - srcA)) / outA,
          );
          this.data[dIdx + 2] = Math.round(
            (src.data[sIdx + 2] * srcA + this.data[dIdx + 2] * dstA * (1 - srcA)) / outA,
          );
          this.data[dIdx + 3] = Math.round(outA * 255);
        }
      }
    }
  }

  /**
   * Helper: draws onto an isolated sub-layer, applies a 1px crisp outline, and blits onto this buffer.
   */
  layer(outlineColor: string | null, drawFn: (sub: PixelBuffer) => void, flipX = false): void {
    const sub = new PixelBuffer(this.width, this.height);
    drawFn(sub);
    if (outlineColor) {
      sub.addOutline(outlineColor, '4');
    }
    this.blit(sub, 0, 0, flipX);
  }

  /**
   * Exports buffer contents to an HTMLCanvasElement (creating one if omitted).
   */
  toCanvas(target?: HTMLCanvasElement): HTMLCanvasElement {
    const canvas = target ?? document.createElement('canvas');
    if (canvas.width !== this.width) canvas.width = this.width;
    if (canvas.height !== this.height) canvas.height = this.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    const imageData = ctx.createImageData(this.width, this.height);
    imageData.data.set(this.data);
    ctx.putImageData(imageData, 0, 0);
    return canvas;
  }
}
