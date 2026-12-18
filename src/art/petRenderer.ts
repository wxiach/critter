import type { Gender, GrowthStage, PetActivity } from '../core/types';
import {
  PET_LOGICAL_HEIGHT,
  PET_LOGICAL_WIDTH,
  renderDesktopPetBuffer,
  type DesktopPetRenderOptions,
} from './acornSprite';
import { getLoadedAssetImage, resolveDesktopPetAssetUrl } from './assets';
import { PALETTE } from './palette';

export const HD_PET_CSS_WIDTH = 220;
export const HD_PET_CSS_HEIGHT = 188;
export const HD_PET_BUFFER_SCALE = 2; // 440×376 retina backing canvas
export const HD_PET_BUFFER_WIDTH = HD_PET_CSS_WIDTH * HD_PET_BUFFER_SCALE;
export const HD_PET_BUFFER_HEIGHT = HD_PET_CSS_HEIGHT * HD_PET_BUFFER_SCALE;

export interface HdDesktopPetRenderOptions extends DesktopPetRenderOptions {
  /** Continuous elapsed time in seconds for silky smooth breathing/sway/particles */
  timeSec: number;
}

interface TightBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

const boundsCache = new WeakMap<HTMLImageElement, TightBounds>();

/**
 * Computes tight non-transparent bounding box of a transparent PNG once and caches it,
 * so feet and cutout props align cleanly onto a consistent baseline with zero clipping.
 */
function getTightImageBounds(img: HTMLImageElement): TightBounds {
  const cached = boundsCache.get(img);
  if (cached) return cached;

  const fallback: TightBounds = {
    x: 0,
    y: 0,
    w: img.naturalWidth || 256,
    h: img.naturalHeight || 256,
  };

  if (typeof document === 'undefined' || !img.naturalWidth || !img.naturalHeight) {
    return fallback;
  }

  try {
    const sampleMax = 128;
    const scale = Math.min(1, sampleMax / Math.max(img.naturalWidth, img.naturalHeight));
    const sw = Math.max(1, Math.round(img.naturalWidth * scale));
    const sh = Math.max(1, Math.round(img.naturalHeight * scale));
    const probe = document.createElement('canvas');
    probe.width = sw;
    probe.height = sh;
    const pctx = probe.getContext('2d', { willReadFrequently: true });
    if (!pctx) return fallback;

    pctx.drawImage(img, 0, 0, sw, sh);
    const { data } = pctx.getImageData(0, 0, sw, sh);

    let minX = sw;
    let minY = sh;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        if (data[(y * sw + x) * 4 + 3] > 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      boundsCache.set(img, fallback);
      return fallback;
    }

    const inv = 1 / scale;
    const pad = 2;
    const bx = Math.max(0, Math.floor(minX * inv) - pad);
    const by = Math.max(0, Math.floor(minY * inv) - pad);
    const ex = Math.min(img.naturalWidth, Math.ceil((maxX + 1) * inv) + pad);
    const ey = Math.min(img.naturalHeight, Math.ceil((maxY + 1) * inv) + pad);

    const bounds: TightBounds = {
      x: bx,
      y: by,
      w: Math.max(1, ex - bx),
      h: Math.max(1, ey - by),
    };
    boundsCache.set(img, bounds);
    return bounds;
  } catch {
    boundsCache.set(img, fallback);
    return fallback;
  }
}

function drawCrispHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  alpha = 1,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(-size, -size * 0.25, -size * 0.75, -size, 0, -size * 0.42);
  ctx.bezierCurveTo(size * 0.75, -size, size, -size * 0.25, 0, size * 0.35);
  ctx.closePath();
  ctx.fillStyle = PALETTE.heartRed;
  ctx.fill();
  ctx.lineWidth = Math.max(2, size * 0.18);
  ctx.strokeStyle = PALETTE.outline;
  ctx.stroke();

  // Warm pink highlight dot
  ctx.fillStyle = PALETTE.heartShine;
  ctx.beginPath();
  ctx.arc(-size * 0.32, -size * 0.44, size * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCrispSparkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  alpha = 1,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.34;
    const angle = (i * Math.PI) / 4;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = PALETTE.sparkleGold;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.outlineSoft;
  ctx.stroke();

  ctx.fillStyle = PALETTE.sparkleWhite;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBubble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  alpha = 0.92,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.15, cx, cy, r);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.55, 'rgba(196, 236, 252, 0.55)');
  grad.addColorStop(1, 'rgba(114, 189, 224, 0.85)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(72, 134, 168, 0.82)';
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - r * 0.34, cy - r * 0.34, Math.max(2, r * 0.22), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFloatingZzz(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  alpha: number,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `900 ${Math.round(size)}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#fff9ec';
  ctx.strokeText('Z', x, y);
  ctx.fillStyle = '#5c3824';
  ctx.fillText('Z', x, y);
  ctx.restore();
}

function drawWarmAura(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  intensity = 0.42,
): void {
  const grad = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius);
  grad.addColorStop(0, `rgba(255, 238, 152, ${intensity})`);
  grad.addColorStop(0.55, `rgba(255, 198, 92, ${intensity * 0.45})`);
  grad.addColorStop(1, 'rgba(255, 180, 70, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawClinicBadge(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  // Carved oak + cream clinic cross plaque
  ctx.fillStyle = '#4a2c17';
  ctx.beginPath();
  ctx.roundRect(-24, -22, 48, 44, 10);
  ctx.fill();

  ctx.fillStyle = '#c88d55';
  ctx.beginPath();
  ctx.roundRect(-21, -19, 42, 38, 8);
  ctx.fill();

  ctx.fillStyle = '#fff9eb';
  ctx.beginPath();
  ctx.roundRect(-17, -15, 34, 30, 6);
  ctx.fill();

  // Crisp crimson cross
  ctx.fillStyle = '#d94840';
  ctx.fillRect(-4, -10, 8, 20);
  ctx.fillRect(-10, -4, 20, 8);
  ctx.restore();
}

function getTargetDimensions(
  stage: GrowthStage,
  activity: PetActivity,
  isWideScene: boolean,
): { maxW: number; maxH: number; shadowRx: number } {
  if (stage === 'egg') {
    return { maxW: 268, maxH: 268, shadowRx: 78 };
  }
  if (isWideScene) {
    if (activity === 'bath' || activity === 'sleep' || activity === 'study') {
      return { maxW: 372, maxH: 296, shadowRx: 118 };
    }
    if (activity === 'eating') {
      return { maxW: 360, maxH: 292, shadowRx: 112 };
    }
    if (activity === 'sick' || activity === 'clinic') {
      return { maxW: 344, maxH: 292, shadowRx: 102 };
    }
    return { maxW: 310, maxH: 292, shadowRx: 80 };
  }

  // Stage-scaled standing silhouettes (wider allowance on adult for explorer axe / garden hoe)
  if (stage === 'baby') {
    return { maxW: 248, maxH: 248, shadowRx: 66 };
  }
  if (stage === 'youth') {
    return { maxW: 288, maxH: 276, shadowRx: 74 };
  }
  return { maxW: 326, maxH: 290, shadowRx: 80 };
}

let proceduralFallbackCanvas: HTMLCanvasElement | null = null;

function renderProceduralFallback(
  ctx: CanvasRenderingContext2D,
  opts: DesktopPetRenderOptions,
): void {
  const buf = renderDesktopPetBuffer(opts);
  if (!proceduralFallbackCanvas) {
    proceduralFallbackCanvas = document.createElement('canvas');
    proceduralFallbackCanvas.width = PET_LOGICAL_WIDTH;
    proceduralFallbackCanvas.height = PET_LOGICAL_HEIGHT;
  }
  buf.toCanvas(proceduralFallbackCanvas);

  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  // Fit 80×64 cleanly centered with crisp nearest-neighbor scaling
  const scale = Math.max(1, Math.floor(Math.min(w / PET_LOGICAL_WIDTH, h / PET_LOGICAL_HEIGHT)));
  const drawW = PET_LOGICAL_WIDTH * scale;
  const drawH = PET_LOGICAL_HEIGHT * scale;
  const ox = Math.round((w - drawW) / 2);
  const oy = Math.round(h - drawH - 8);

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(proceduralFallbackCanvas, 0, 0, PET_LOGICAL_WIDTH, PET_LOGICAL_HEIGHT, ox, oy, drawW, drawH);
}

/**
 * Renders the High-Craft Transparent Desktop Pet onto a retina Canvas2D context (`440×376` -> `220×188` CSS).
 * Uses real alpha-transparent HD PNGs from `/assets/pet/*.png` with silky breathing/walk/hop/FX animations,
 * and falls back seamlessly to procedural `PixelBuffer` while loading (zero blank flicker, zero background box!).
 */
export function renderDesktopPetHd(
  ctx: CanvasRenderingContext2D,
  opts: HdDesktopPetRenderOptions,
): void {
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  ctx.clearRect(0, 0, cw, ch);

  const {
    gender,
    stage,
    activity,
    timeSec,
    eggWarmth = 0,
    facing = 'right',
    walkOffsetX = 0,
    isWalking = false,
    petHeartBurst = 0,
  } = opts;

  const assetUrl = resolveDesktopPetAssetUrl(gender, stage, activity);
  const img = getLoadedAssetImage(assetUrl);

  // Seamless instant fallback (also handles `runaway` signpost cutout!)
  if (!img) {
    renderProceduralFallback(ctx, opts);
    return;
  }

  const bounds = getTightImageBounds(img);
  const isStateScene =
    stage !== 'egg' &&
    (activity === 'happy' ||
      activity === 'eating' ||
      activity === 'bath' ||
      activity === 'sick' ||
      activity === 'sleep' ||
      activity === 'study' ||
      activity === 'clinic');

  const { maxW, maxH, shadowRx } = getTargetDimensions(stage, activity, isStateScene);
  const fitScale = Math.min(maxW / bounds.w, maxH / bounds.h);
  const drawW = bounds.w * fitScale;
  const drawH = bounds.h * fitScale;

  const groundY = ch - 26;
  const patrolShiftPx = !isStateScene && stage !== 'egg' ? walkOffsetX * 2.2 : 0;
  let anchorX = cw / 2 + patrolShiftPx;
  let liftY = 0;
  let scaleX = 1;
  let scaleY = 1;
  let rotRad = 0;
  const flipX = !isStateScene && stage !== 'egg' && facing === 'left';

  // Silky state-specific motion rig!
  if (stage === 'egg') {
    const idleWobble = Math.sin(timeSec * 3.1) * 0.045 * (Math.sin(timeSec * 0.9) > 0.25 ? 1 : 0.2);
    const warmBounce = petHeartBurst > 0 ? Math.abs(Math.sin(petHeartBurst * Math.PI * 2)) : 0;
    rotRad = idleWobble + (petHeartBurst > 0 ? Math.sin(timeSec * 22) * 0.09 * petHeartBurst : 0);
    liftY = warmBounce * 18;
    scaleY = 1 + Math.sin(timeSec * 2.4) * 0.018 + warmBounce * 0.06;
    scaleX = 1 - Math.sin(timeSec * 2.4) * 0.014 - warmBounce * 0.04;
  } else if (activity === 'happy') {
    const jumpWave = Math.abs(Math.sin(timeSec * 5.2));
    liftY = jumpWave * 22;
    scaleY = 1 + (jumpWave - 0.3) * 0.06;
    scaleX = 1 - (jumpWave - 0.3) * 0.05;
    rotRad = Math.sin(timeSec * 5.2) * 0.045;
  } else if (activity === 'eating') {
    const chew = Math.sin(timeSec * 7.5);
    scaleY = 1 + chew * 0.025;
    scaleX = 1 - chew * 0.02;
  } else if (activity === 'bath') {
    const soak = Math.sin(timeSec * 2.1);
    scaleY = 1 + soak * 0.014;
    scaleX = 1 - soak * 0.01;
  } else if (activity === 'sick' || activity === 'clinic') {
    const shiverGate = Math.sin(timeSec * 2.2) > 0.72 ? 1 : 0;
    anchorX += shiverGate * Math.sin(timeSec * 46) * 2.6;
    scaleY = 1 + Math.sin(timeSec * 2.0) * 0.012;
  } else if (activity === 'sleep') {
    const breath = Math.sin(timeSec * 1.65);
    scaleY = 1 + breath * 0.022;
    scaleX = 1 - breath * 0.012;
  } else if (activity === 'study') {
    const studyNod = Math.sin(timeSec * 3.4);
    scaleY = 1 + studyNod * 0.015;
    rotRad = Math.sin(timeSec * 1.7) * 0.012;
  } else {
    // Calm idle / patrol walk / petting hop!
    const breath = Math.sin(timeSec * 2.7);
    scaleY = 1 + breath * 0.024;
    scaleX = 1 - breath * 0.018;

    if (isWalking) {
      const stride = Math.sin(timeSec * 10.5);
      liftY += Math.abs(stride) * 7.5;
      rotRad += stride * 0.075;
    }
    if (petHeartBurst > 0) {
      const hop = Math.sin(petHeartBurst * Math.PI);
      liftY += hop * 22;
      scaleY += hop * 0.065;
      scaleX -= hop * 0.045;
    }
  }

  // 1. Ambient behind-sprite glow for Egg, Sleep (oil lamp), and Study (candle)
  if (stage === 'egg' && activity !== 'sleep') {
    const auraStrength = 0.24 + (eggWarmth / 100) * 0.28 + Math.sin(timeSec * 3) * 0.06;
    drawWarmAura(ctx, anchorX, groundY - drawH * 0.48, 138, auraStrength);
  } else if (activity === 'sleep') {
    const flicker = 0.38 + Math.sin(timeSec * 11) * 0.07 + Math.cos(timeSec * 17) * 0.04;
    drawWarmAura(ctx, anchorX + drawW * 0.31, groundY - drawH * 0.36, 98, flicker);
  } else if (activity === 'study') {
    const flicker = 0.34 + Math.sin(timeSec * 13) * 0.06;
    drawWarmAura(ctx, anchorX - drawW * 0.32, groundY - drawH * 0.56, 72, flicker);
  }

  // 2. Soft grounded contact shadow beneath feet / compact props
  const shadowScale = Math.max(0.65, 1 - liftY / 85);
  ctx.save();
  ctx.fillStyle = 'rgba(59, 33, 22, 0.22)';
  ctx.beginPath();
  ctx.ellipse(anchorX, groundY + 4, shadowRx * shadowScale, 13 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3. Draw high-craft transparent PNG anchored cleanly at bottom-center
  ctx.save();
  ctx.translate(anchorX, groundY - liftY);
  ctx.rotate(rotRad);
  ctx.scale(flipX ? -scaleX : scaleX, scaleY);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    bounds.x,
    bounds.y,
    bounds.w,
    bounds.h,
    -drawW / 2,
    -drawH,
    drawW,
    drawH,
  );
  ctx.restore();

  // 4. Subtle, non-cluttering foreground micro-particles (respecting art baked into state PNGs)
  if (petHeartBurst > 0) {
    const intensity = Math.min(1, petHeartBurst * 1.5);
    const rise = (1 - petHeartBurst) * 52;
    drawCrispHeart(ctx, anchorX - 96, groundY - 224 - rise * 0.8, 14, intensity);
    drawCrispHeart(ctx, anchorX + 94, groundY - 238 - rise, 17, intensity);
    drawCrispSparkle(ctx, anchorX - 74, groundY - 268 - rise * 0.45, 9, intensity * 0.9);
  } else if (activity === 'bath') {
    // 2 gentle rising bubbles high above the tub (never obscuring baked foam/bubbles)
    for (let i = 0; i < 2; i++) {
      const cycle = (timeSec * 0.36 + i * 0.5) % 1;
      const bx = anchorX - 66 + i * 110 + Math.sin(timeSec * 2.3 + i * 2) * 8;
      const by = groundY - 215 - cycle * 95;
      const br = 7 + i * 3;
      const alpha = cycle < 0.18 ? cycle / 0.18 : cycle > 0.78 ? (1 - cycle) / 0.22 : 0.85;
      drawBubble(ctx, bx, by, br, alpha);
    }
  } else if (activity === 'clinic') {
    drawClinicBadge(ctx, anchorX + 124, groundY - 246 + Math.sin(timeSec * 2.5) * 4);
  } else if (activity === 'sleep') {
    // Single softly drifting Z high above the baked Zzz for living motion
    const cycle = (timeSec * 0.32) % 1;
    const zx = anchorX + 44 + cycle * 26 + Math.sin(cycle * Math.PI * 2) * 5;
    const zy = groundY - 228 - cycle * 72;
    const alpha = cycle < 0.2 ? cycle / 0.2 : cycle > 0.72 ? (1 - cycle) / 0.28 : 0.88;
    drawFloatingZzz(ctx, zx, zy, 18 + cycle * 10, alpha);
  }
}
