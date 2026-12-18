#!/usr/bin/env node
/**
 * High-Craft Transparent PNG Cutout & Contact-Sheet QA Pipeline for Critter.
 *
 * Uses border flood-fill chroma keying + pure-magenta interior pocket clearing
 * + true chroma-unmixing edge despill (zero magenta halos, zero holes in warm sprites)
 * + valley-aware cell slicing so no hats, tools, or sparkles are ever clipped.
 *
 * Usage:
 *   NODE_PATH=<path-to-sharp-node_modules> node scripts/cut-assets.mjs \
 *     --map-base <path> \
 *     --pet-stages <path> \
 *     --pet-states <path> \
 *     --crops <path> \
 *     --icons <path> \
 *     [--qa-dir <scratch-qa-dir>]
 *
 * Individual sheets can also be re-run standalone by passing only the flags needed.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const ASSETS_ROOT = path.join(REPO_ROOT, 'public', 'assets');

// Resolve sharp from NODE_PATH, local node_modules, or optional scratch helper
const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require('sharp');
} catch {
  const envNodePath = process.env.SHARP_MODULE_PATH || process.env.NODE_PATH;
  if (envNodePath) {
    for (const dir of envNodePath.split(path.delimiter)) {
      const candidate = path.join(dir, 'sharp');
      if (fs.existsSync(candidate)) {
        sharp = require(candidate);
        break;
      }
    }
  }
}
if (!sharp) {
  console.error(
    'Error: `sharp` module not found. Install in a scratch folder and pass NODE_PATH=<scratch>/node_modules.',
  );
  process.exit(1);
}

// ==================== CLI PARSING ====================

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (k.startsWith('--')) {
      const key = k.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i += 1;
      }
    }
  }
  return args;
}

// ==================== CHROMA KEYING & UNMIX DESPILL ====================

/**
 * Computes magenta dominance score for a pixel relative to pure #FF00FF.
 * For warm art (browns, creams, greens, crimson reds, yellows, blues),
 * min(r, b) - g is <= 0, whereas magenta (#FF00FF) has min(r, b) - g = 255.
 */
function magentaSpill(r, g, b) {
  return Math.min(r, b) - g;
}

/**
 * Checks whether a pixel is clearly background magenta for border flood-fill.
 * Uses Euclidean distance to key color plus magenta dominance so shaded/JPEG-noisy
 * magenta gets cleanly flooded without ever entering warm-colored sprites.
 */
function isBorderBackground(r, g, b, keyR, keyG, keyB, opts) {
  const spill = magentaSpill(r, g, b);
  if (spill < opts.floodMinSpill) return false;
  const rbDiff = Math.abs(r - b);
  if (rbDiff > opts.floodMaxRbDiff) return false;
  const dr = r - keyR;
  const dg = g - keyG;
  const db = b - keyB;
  const dist = Math.sqrt(dr * dr + dg * dg + db * db);
  return dist <= opts.floodMaxDist || (spill >= opts.strongSpill && rbDiff <= opts.strongRbDiff);
}

/**
 * Strict check for enclosed interior pure-magenta background holes
 * (e.g., between legs, inside watering-can handle, inside basket arch).
 */
function isInteriorPureMagenta(r, g, b, opts) {
  const spill = magentaSpill(r, g, b);
  const rbDiff = Math.abs(r - b);
  return (
    spill >= opts.interiorMinSpill &&
    r >= opts.interiorMinRB &&
    b >= opts.interiorMinRB &&
    g <= opts.interiorMaxG &&
    rbDiff <= opts.interiorMaxRbDiff
  );
}

/**
 * Samples median key color from the 4 corners of the image (handles slight
 * AI color drift like #FE04FA vs #FF00FF).
 */
function detectKeyColor(rgba, width, height) {
  const samplesR = [];
  const samplesG = [];
  const samplesB = [];
  const pad = Math.min(8, Math.floor(Math.min(width, height) / 20));
  const corners = [
    [pad, pad],
    [width - 1 - pad, pad],
    [pad, height - 1 - pad],
    [width - 1 - pad, height - 1 - pad],
    [Math.floor(width / 2), pad],
    [Math.floor(width / 2), height - 1 - pad],
    [pad, Math.floor(height / 2)],
    [width - 1 - pad, Math.floor(height / 2)],
  ];
  for (const [cx, cy] of corners) {
    const idx = (cy * width + cx) * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    if (magentaSpill(r, g, b) > 80) {
      samplesR.push(r);
      samplesG.push(g);
      samplesB.push(b);
    }
  }
  if (samplesR.length === 0) {
    return { r: 255, g: 0, b: 255 };
  }
  const med = (arr) => {
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };
  return { r: med(samplesR), g: med(samplesG), b: med(samplesB) };
}

/**
 * Runs border flood-fill + enclosed pure-magenta hole removal + distance-field
 * chroma-unmix edge despill on an RGBA buffer IN PLACE.
 */
function chromaKeyAndDespill(rgba, width, height, customOpts = {}) {
  const opts = {
    floodMinSpill: 42,
    floodMaxRbDiff: 82,
    floodMaxDist: 145,
    strongSpill: 88,
    strongRbDiff: 64,
    interiorMinSpill: 74,
    interiorMinRB: 148,
    interiorMaxG: 164,
    interiorMaxRbDiff: 48,
    edgeRadius: 4,
    edgeHardClearSpill: 115,
    edgeSoftSpillFloor: 10,
    minAlphaCutoff: 14,
    ...customOpts,
  };

  const total = width * height;
  const key = detectKeyColor(rgba, width, height);
  const bgMask = new Uint8Array(total); // 1 = transparent background
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const trySeed = (x, y) => {
    const p = y * width + x;
    if (bgMask[p]) return;
    const idx = p * 4;
    if (isBorderBackground(rgba[idx], rgba[idx + 1], rgba[idx + 2], key.r, key.g, key.b, opts)) {
      bgMask[p] = 1;
      queue[qTail++] = p;
    }
  };

  // Seed all 4 borders
  for (let x = 0; x < width; x++) {
    trySeed(x, 0);
    trySeed(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    trySeed(0, y);
    trySeed(width - 1, y);
  }

  // BFS flood-fill from borders
  while (qHead < qTail) {
    const p = queue[qHead++];
    const x = p % width;
    const y = (p - x) / width;

    const neighbors = [
      x > 0 ? p - 1 : -1,
      x + 1 < width ? p + 1 : -1,
      y > 0 ? p - width : -1,
      y + 1 < height ? p + width : -1,
    ];
    for (let i = 0; i < 4; i++) {
      const np = neighbors[i];
      if (np < 0 || bgMask[np]) continue;
      const idx = np * 4;
      if (isBorderBackground(rgba[idx], rgba[idx + 1], rgba[idx + 2], key.r, key.g, key.b, opts)) {
        bgMask[np] = 1;
        queue[qTail++] = np;
      }
    }
  }

  // Pass 2: Seed enclosed pure-magenta holes (e.g. handle loops, between legs)
  // and flood outward ONLY to strongly magenta pixels inside the hole.
  qHead = 0;
  qTail = 0;
  for (let p = 0; p < total; p++) {
    if (bgMask[p]) continue;
    const idx = p * 4;
    if (isInteriorPureMagenta(rgba[idx], rgba[idx + 1], rgba[idx + 2], opts)) {
      bgMask[p] = 1;
      queue[qTail++] = p;
    }
  }
  while (qHead < qTail) {
    const p = queue[qHead++];
    const x = p % width;
    const y = (p - x) / width;
    const neighbors = [
      x > 0 ? p - 1 : -1,
      x + 1 < width ? p + 1 : -1,
      y > 0 ? p - width : -1,
      y + 1 < height ? p + width : -1,
    ];
    for (let i = 0; i < 4; i++) {
      const np = neighbors[i];
      if (np < 0 || bgMask[np]) continue;
      const idx = np * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      // Slightly looser expansion for anti-aliased edge of interior hole
      if (magentaSpill(r, g, b) >= 48 && Math.abs(r - b) <= 62 && g < 175) {
        bgMask[np] = 1;
        queue[qTail++] = np;
      }
    }
  }

  // Pass 3: Compute BFS distance from transparent background up to edgeRadius
  const distField = new Uint8Array(total);
  distField.fill(255);
  qHead = 0;
  qTail = 0;
  for (let p = 0; p < total; p++) {
    if (bgMask[p]) {
      distField[p] = 0;
      rgba[p * 4] = 0;
      rgba[p * 4 + 1] = 0;
      rgba[p * 4 + 2] = 0;
      rgba[p * 4 + 3] = 0;
      queue[qTail++] = p;
    }
  }

  while (qHead < qTail) {
    const p = queue[qHead++];
    const d = distField[p];
    if (d >= opts.edgeRadius) continue;
    const x = p % width;
    const y = (p - x) / width;
    const nd = d + 1;
    // 8-connected distance propagation for thorough corner despill
    for (let dy = -1; dy <= 1; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= height) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        if (nx < 0 || nx >= width) continue;
        const np = ny * width + nx;
        if (distField[np] > nd) {
          distField[np] = nd;
          queue[qTail++] = np;
        }
      }
    }
  }

  // Pass 4: Chroma-unmix & smooth despill on pixels within edgeRadius of background
  const keySpan = Math.max(180, Math.min(key.r, key.b) - key.g);
  for (let p = 0; p < total; p++) {
    const d = distField[p];
    if (d === 0 || d > opts.edgeRadius) continue;

    const idx = p * 4;
    let r = rgba[idx];
    let g = rgba[idx + 1];
    let b = rgba[idx + 2];
    const spill = magentaSpill(r, g, b);

    if (spill <= 2) continue;

    // Immediate boundary pixels (d <= 2): true alpha unmixing against key color
    if (d <= 2) {
      if (spill >= opts.edgeHardClearSpill && Math.abs(r - b) <= 85) {
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
        continue;
      }

      if (spill >= opts.edgeSoftSpillFloor) {
        const bgFrac = Math.min(0.98, Math.max(0, spill / keySpan));
        const alpha = 1 - bgFrac;
        const alphaByte = Math.round(alpha * 255);
        if (alphaByte < opts.minAlphaCutoff) {
          rgba[idx] = 0;
          rgba[idx + 1] = 0;
          rgba[idx + 2] = 0;
          rgba[idx + 3] = 0;
          continue;
        }

        // Unmix key color out of foreground
        const invA = 1 / Math.max(0.18, alpha);
        let fgR = Math.round((r - bgFrac * key.r) * invA);
        let fgG = Math.round((g - bgFrac * key.g) * invA);
        let fgB = Math.round((b - bgFrac * key.b) * invA);

        fgR = Math.max(0, Math.min(255, fgR));
        fgG = Math.max(0, Math.min(255, fgG));
        fgB = Math.max(0, Math.min(255, fgB));

        // Extra safety clamp: remove any residual purple cast on semi-transparent fringe
        const postSpill = magentaSpill(fgR, fgG, fgB);
        if (postSpill > 0) {
          fgR = Math.max(0, fgR - postSpill);
          fgB = Math.max(0, fgB - postSpill);
        }

        rgba[idx] = fgR;
        rgba[idx + 1] = fgG;
        rgba[idx + 2] = fgB;
        rgba[idx + 3] = d === 1 ? alphaByte : Math.min(255, Math.round((alpha * 0.65 + 0.35) * 255));
      } else {
        // Gentle despill only
        rgba[idx] = Math.max(0, r - spill);
        rgba[idx + 2] = Math.max(0, b - spill);
      }
    } else {
      // d == 3..4: subtle color despill (keep alpha 255 so outline stays solid!)
      const despillAmt = Math.round(spill * (d === 3 ? 0.9 : 0.65));
      rgba[idx] = Math.max(0, r - despillAmt);
      rgba[idx + 2] = Math.max(0, b - despillAmt);
    }
  }

  // Pass 5: Clean up 1-pixel orphaned semi-transparent dust specks floating in background
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      const a = rgba[p * 4 + 3];
      if (a === 0 || a > 200) continue;
      let opaqueNeighbors = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (rgba[((y + dy) * width + (x + dx)) * 4 + 3] > 60) {
            opaqueNeighbors += 1;
          }
        }
      }
      if (opaqueNeighbors <= 1) {
        rgba[p * 4] = 0;
        rgba[p * 4 + 1] = 0;
        rgba[p * 4 + 2] = 0;
        rgba[p * 4 + 3] = 0;
      }
    }
  }

  return key;
}

// ==================== VALLEY-AWARE GRID SLICING ====================

/**
 * Finds clean cut lines between grid rows/cols by searching near expected
 * uniform boundaries for the row/column with fewest opaque pixels.
 */
function findCutLines(rgba, width, height, count, axis, searchFraction = 0.22) {
  const length = axis === 'x' ? width : height;
  const cross = axis === 'x' ? height : width;
  const counts = new Int32Array(length);

  for (let i = 0; i < length; i++) {
    let c = 0;
    for (let j = 0; j < cross; j++) {
      const x = axis === 'x' ? i : j;
      const y = axis === 'x' ? j : i;
      if (rgba[(y * width + x) * 4 + 3] > 24) c += 1;
    }
    counts[i] = c;
  }

  const cuts = [0];
  const cellSize = length / count;
  const radius = Math.floor(cellSize * searchFraction);

  for (let k = 1; k < count; k++) {
    const ideal = Math.round(k * cellSize);
    const lo = Math.max(cuts[k - 1] + 16, ideal - radius);
    const hi = Math.min(length - 16, ideal + radius);

    // Find minimum opaque count; break ties by preferring widest zero-band center near ideal
    let minVal = Infinity;
    for (let pos = lo; pos <= hi; pos++) {
      if (counts[pos] < minVal) minVal = counts[pos];
    }

    // Collect positions achieving minVal and pick the one closest to ideal
    let bestPos = ideal;
    let bestDist = Infinity;
    for (let pos = lo; pos <= hi; pos++) {
      if (counts[pos] === minVal) {
        const d = Math.abs(pos - ideal);
        if (d < bestDist) {
          bestDist = d;
          bestPos = pos;
        }
      }
    }
    cuts.push(bestPos);
  }
  cuts.push(length);
  return cuts;
}

/**
 * Removes tiny detached noise specks (< minArea px) far from main sprite inside a cell.
 */
function removeStraySpecks(rgba, w, h, minArea = 10, maxKeepDist = 26) {
  const total = w * h;
  const labels = new Int32Array(total);
  const compSizes = [0];
  const compBounds = [null];
  const queue = new Int32Array(total);
  let nextLabel = 1;

  for (let p = 0; p < total; p++) {
    if (labels[p] || rgba[p * 4 + 3] <= 20) continue;
    const label = nextLabel++;
    let head = 0;
    let tail = 0;
    labels[p] = label;
    queue[tail++] = p;
    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    while (head < tail) {
      const cur = queue[head++];
      const x = cur % w;
      const y = (cur - x) / w;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          const np = ny * w + nx;
          if (!labels[np] && rgba[np * 4 + 3] > 20) {
            labels[np] = label;
            queue[tail++] = np;
          }
        }
      }
    }
    compSizes.push(tail);
    compBounds.push({ minX, minY, maxX, maxY });
  }

  if (nextLabel <= 2) return;

  // Find largest component (the main sprite)
  let mainLabel = 1;
  for (let l = 2; l < nextLabel; l++) {
    if (compSizes[l] > compSizes[mainLabel]) mainLabel = l;
  }
  const mb = compBounds[mainLabel];

  const drop = new Uint8Array(nextLabel);
  for (let l = 1; l < nextLabel; l++) {
    if (l === mainLabel) continue;
    const b = compBounds[l];
    // Distance from component bbox to main sprite bbox
    const dx = Math.max(0, mb.minX - b.maxX, b.minX - mb.maxX);
    const dy = Math.max(0, mb.minY - b.maxY, b.minY - mb.maxY);
    const gap = Math.hypot(dx, dy);
    if (compSizes[l] < minArea && gap > 6) {
      drop[l] = 1;
    } else if (compSizes[l] < 40 && gap > maxKeepDist) {
      drop[l] = 1;
    }
  }

  for (let p = 0; p < total; p++) {
    const l = labels[p];
    if (l && drop[l]) {
      rgba[p * 4] = 0;
      rgba[p * 4 + 1] = 0;
      rgba[p * 4 + 2] = 0;
      rgba[p * 4 + 3] = 0;
    }
  }
}

/**
 * Extracts a sub-rectangle RGBA buffer from a sheet.
 */
function extractRect(rgba, sheetW, x0, y0, x1, y1) {
  const w = x1 - x0;
  const h = y1 - y0;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    const srcOff = ((y0 + y) * sheetW + x0) * 4;
    const dstOff = y * w * 4;
    rgba.copy(out, dstOff, srcOff, srcOff + w * 4);
  }
  return { data: out, width: w, height: h };
}

/**
 * Trims transparent margins, scales cleanly to target square, and aligns
 * ('bottom' for characters/crops or 'center' for icons/portraits).
 */
async function packSpriteToSquare(cellBuf, cellW, cellH, outPath, opts) {
  const {
    size,
    align = 'bottom',
    padFraction = 0.06,
    bottomPadFraction = 0.05,
    fillRatio = null,
    maxScale = 2.0,
    trimAlpha = 18,
  } = opts;

  removeStraySpecks(cellBuf, cellW, cellH);

  // Find tight bounding box
  let minX = cellW;
  let minY = cellH;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < cellH; y++) {
    for (let x = 0; x < cellW; x++) {
      if (cellBuf[(y * cellW + x) * 4 + 3] >= trimAlpha) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    throw new Error(`Empty sprite detected for ${outPath}`);
  }

  // Keep 1px safety border around tight bounds when available
  minX = Math.max(0, minX - 1);
  minY = Math.max(0, minY - 1);
  maxX = Math.min(cellW - 1, maxX + 1);
  maxY = Math.min(cellH - 1, maxY + 1);

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const cropped = extractRect(cellBuf, cellW, minX, minY, maxX + 1, maxY + 1);

  const usableW = fillRatio
    ? Math.round(size * fillRatio)
    : Math.round(size * (1 - padFraction * 2));
  const usableH = fillRatio
    ? Math.round(size * fillRatio)
    : align === 'bottom'
      ? Math.round(size * (1 - padFraction - bottomPadFraction))
      : Math.round(size * (1 - padFraction * 2));

  const scale = Math.min(maxScale, usableW / cropW, usableH / cropH);
  const dstW = Math.max(1, Math.round(cropW * scale));
  const dstH = Math.max(1, Math.round(cropH * scale));

  const resizedPng = await sharp(cropped.data, {
    raw: { width: cropW, height: cropH, channels: 4 },
  })
    .resize(dstW, dstH, { kernel: sharp.kernel.lanczos3, fit: 'fill' })
    .png()
    .toBuffer();

  const left = Math.round((size - dstW) / 2);
  const top =
    align === 'bottom'
      ? Math.round(size - dstH - size * bottomPadFraction)
      : Math.round((size - dstH) / 2);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: resizedPng, left: Math.max(0, left), top: Math.max(0, top) }])
    .png({ compressionLevel: 9 })
    .toFile(outPath);

  return { cropW, cropH, dstW, dstH, outPath };
}

/**
 * Generates a head-and-shoulders close-up portrait PNG from a full character PNG,
 * cropping symmetrically around the head center so held tools (like a watering can)
 * are excluded and framing matches portrait-boy.png 1:1.
 */
async function derivePortraitFromFullSprite(srcPngPath, outPngPath, size = 256) {
  const { data, info } = await sharp(srcPngPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height } = info;
  let minY = height;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] >= 24) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const fullH = maxY - minY + 1;

  // Measure acorn-cap & face center (rows 22%..52% from top of sprite, above held tools)
  const capTop = minY + Math.round(fullH * 0.22);
  const capBot = minY + Math.round(fullH * 0.52);
  let headMinX = width;
  let headMaxX = -1;
  for (let y = capTop; y <= capBot; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] >= 24) {
        if (x < headMinX) headMinX = x;
        if (x > headMaxX) headMaxX = x;
      }
    }
  }
  const headCenterX = Math.round((headMinX + headMaxX) / 2);
  const headHalfW = Math.round((headMaxX - headMinX) * 0.56);
  const cropX0 = Math.max(0, headCenterX - headHalfW);
  const cropX1 = Math.min(width, headCenterX + headHalfW);
  const bustBottom = Math.min(height, minY + Math.round(fullH * 0.72));

  const bust = extractRect(data, width, cropX0, minY, cropX1, bustBottom);
  return packSpriteToSquare(bust.data, bust.width, bust.height, outPngPath, {
    size,
    align: 'bottom',
    padFraction: 0.05,
    bottomPadFraction: 0.02,
    fillRatio: 0.90,
  });
}

// ==================== SHEET PROCESSORS ====================

async function processGridSheet(sheetPath, spec) {
  const { data, info } = await sharp(sheetPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height } = info;
  const buf = Buffer.from(data);
  const key = chromaKeyAndDespill(buf, width, height, spec.chromaOpts);
  console.log(
    `[cut] ${spec.name}: ${width}x${height}, detected key RGB(${key.r},${key.g},${key.b})`,
  );

  const xCuts = findCutLines(buf, width, height, spec.cols, 'x', spec.searchFraction ?? 0.2);
  const yCuts = findCutLines(buf, width, height, spec.rows, 'y', spec.searchFraction ?? 0.2);
  console.log(`      xCuts=${JSON.stringify(xCuts)} yCuts=${JSON.stringify(yCuts)}`);

  const results = [];
  for (let r = 0; r < spec.rows; r++) {
    for (let c = 0; c < spec.cols; c++) {
      const idx = r * spec.cols + c;
      const item = spec.items[idx];
      if (!item) continue;
      const cell = extractRect(buf, width, xCuts[c], yCuts[r], xCuts[c + 1], yCuts[r + 1]);
      const outPath = path.join(ASSETS_ROOT, item.relPath);
      const infoOut = await packSpriteToSquare(cell.data, cell.width, cell.height, outPath, {
        size: item.size ?? spec.size,
        align: item.align ?? spec.align ?? 'bottom',
        padFraction: item.padFraction ?? spec.padFraction ?? 0.06,
        bottomPadFraction: item.bottomPadFraction ?? spec.bottomPadFraction ?? 0.05,
        fillRatio: item.fillRatio ?? spec.fillRatio ?? null,
      });
      results.push({ ...item, ...infoOut });
    }
  }
  return results;
}

async function processMapBase(mapPath, outPath, targetW = 1280, targetH = 720) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await sharp(mapPath)
    .resize(targetW, targetH, { kernel: sharp.kernel.lanczos3, fit: 'cover' })
    .png({ compressionLevel: 9 })
    .toFile(outPath);
  console.log(`[map] Wrote ${outPath} (${targetW}x${targetH})`);
}

// ==================== QA CONTACT SHEET ====================

function makeCheckerboardBuffer(width, height, cell = 12) {
  const buf = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dark = ((Math.floor(x / cell) + Math.floor(y / cell)) & 1) === 1;
      const v = dark ? 204 : 242;
      const idx = (y * width + x) * 4;
      buf[idx] = v;
      buf[idx + 1] = v;
      buf[idx + 2] = v;
      buf[idx + 3] = 255;
    }
  }
  return buf;
}

async function buildQaContactSheet(pngPaths, outPath, thumbSize = 112, cols = 8) {
  if (pngPaths.length === 0) return;
  const rows = Math.ceil(pngPaths.length / cols);
  const gap = 8;
  const blockW = cols * (thumbSize + gap) + gap;
  const blockH = rows * (thumbSize + gap) + gap;
  const totalH = blockH * 2 + 16;

  // Top half: dark oak #2b1d14, Bottom half: light/mid checkerboard
  const darkBg = await sharp({
    create: {
      width: blockW,
      height: blockH,
      channels: 4,
      background: { r: 43, g: 29, b: 20, alpha: 255 },
    },
  })
    .png()
    .toBuffer();

  const checkerBuf = makeCheckerboardBuffer(blockW, blockH, 10);
  const checkerBg = await sharp(checkerBuf, {
    raw: { width: blockW, height: blockH, channels: 4 },
  })
    .png()
    .toBuffer();

  const composites = [
    { input: darkBg, left: 0, top: 0 },
    { input: checkerBg, left: 0, top: blockH + 16 },
  ];

  for (let i = 0; i < pngPaths.length; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const x = gap + c * (thumbSize + gap);
    const yTop = gap + r * (thumbSize + gap);
    const yBot = blockH + 16 + yTop;
    const thumb = await sharp(pngPaths[i])
      .resize(thumbSize, thumbSize, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    composites.push({ input: thumb, left: x, top: yTop });
    composites.push({ input: thumb, left: x, top: yBot });
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await sharp({
    create: {
      width: blockW,
      height: totalH,
      channels: 4,
      background: { r: 22, g: 16, b: 12, alpha: 255 },
    },
  })
    .composite(composites)
    .png()
    .toFile(outPath);
  console.log(`[qa] Wrote contact sheet (${pngPaths.length} sprites) -> ${outPath}`);
}

// ==================== SHEET SPECS ====================

const PET_STAGES_SPEC = {
  name: 'pet-stages',
  cols: 4,
  rows: 2,
  size: 256,
  align: 'bottom',
  padFraction: 0.05,
  bottomPadFraction: 0.04,
  items: [
    { relPath: 'pet/egg.png', fillRatio: 0.84 },
    { relPath: 'pet/boy-baby.png', fillRatio: 0.80 },
    { relPath: 'pet/boy-youth.png', fillRatio: 0.90 },
    { relPath: 'pet/boy-adult.png', fillRatio: 0.94 },
    { relPath: 'pet/girl-baby.png', fillRatio: 0.80 },
    { relPath: 'pet/girl-youth.png', fillRatio: 0.90 },
    { relPath: 'pet/girl-adult.png', fillRatio: 0.94 },
    { relPath: 'pet/portrait-boy.png', align: 'bottom', bottomPadFraction: 0.02, fillRatio: 0.90 },
  ],
};

const PET_STATES_SPEC = {
  name: 'pet-states',
  cols: 3,
  rows: 2,
  size: 256,
  align: 'bottom',
  padFraction: 0.05,
  bottomPadFraction: 0.04,
  items: [
    { relPath: 'pet/state-happy.png' },
    { relPath: 'pet/state-eating.png' },
    { relPath: 'pet/state-bath.png' },
    { relPath: 'pet/state-sick.png' },
    { relPath: 'pet/state-sleep.png' },
    { relPath: 'pet/state-study.png' },
  ],
};

const CROPS_SPEC = {
  name: 'crops-pack',
  cols: 4,
  rows: 4,
  size: 128,
  align: 'bottom',
  padFraction: 0.06,
  bottomPadFraction: 0.05,
  items: [
    { relPath: 'crops/radish-0.png', fillRatio: 0.48 },
    { relPath: 'crops/radish-1.png', fillRatio: 0.68 },
    { relPath: 'crops/radish-2.png', fillRatio: 0.84 },
    { relPath: 'crops/radish-3.png', fillRatio: 0.94 },
    { relPath: 'crops/lettuce-0.png', fillRatio: 0.48 },
    { relPath: 'crops/lettuce-1.png', fillRatio: 0.68 },
    { relPath: 'crops/lettuce-2.png', fillRatio: 0.84 },
    { relPath: 'crops/lettuce-3.png', fillRatio: 0.94 },
    { relPath: 'crops/strawberry-0.png', fillRatio: 0.48 },
    { relPath: 'crops/strawberry-1.png', fillRatio: 0.68 },
    { relPath: 'crops/strawberry-2.png', fillRatio: 0.84 },
    { relPath: 'crops/strawberry-3.png', fillRatio: 0.94 },
    { relPath: 'crops/pumpkin-0.png', fillRatio: 0.48 },
    { relPath: 'crops/pumpkin-1.png', fillRatio: 0.68 },
    { relPath: 'crops/pumpkin-2.png', fillRatio: 0.84 },
    { relPath: 'crops/pumpkin-3.png', fillRatio: 0.94 },
  ],
};

const ICONS_SPEC = {
  name: 'ui-icons-pack',
  cols: 5,
  rows: 4,
  size: 96,
  align: 'center',
  padFraction: 0.08,
  items: [
    { relPath: 'icons/stat-hunger.png' },
    { relPath: 'icons/stat-clean.png' },
    { relPath: 'icons/stat-mood.png' },
    { relPath: 'icons/stat-energy.png' },
    { relPath: 'icons/coin.png' },
    { relPath: 'icons/tool-auto.png' },
    { relPath: 'icons/tool-hoe.png' },
    { relPath: 'icons/tool-water.png' },
    { relPath: 'icons/tool-fertilizer.png' },
    { relPath: 'icons/tool-basket.png' },
    { relPath: 'icons/nav-backpack.png' },
    { relPath: 'icons/nav-kitchen.png' },
    { relPath: 'icons/nav-shop.png' },
    { relPath: 'icons/nav-clinic.png' },
    { relPath: 'icons/btn-save.png' },
    { relPath: 'icons/btn-gear.png' },
    { relPath: 'icons/btn-fastforward.png' },
    { relPath: 'icons/care-bath.png' },
    { relPath: 'icons/care-tea.png' },
    { relPath: 'icons/care-lamp.png' },
  ],
};

// ==================== MAIN ====================

async function main() {
  const args = parseArgs(process.argv);
  const qaDir = args['qa-dir'] || null;

  if (args['map-base']) {
    await processMapBase(args['map-base'], path.join(ASSETS_ROOT, 'homestead', 'map-base.png'));
  }

  const petPngs = [];
  if (args['pet-stages']) {
    const res = await processGridSheet(args['pet-stages'], PET_STAGES_SPEC);
    petPngs.push(...res.map((r) => r.outPath));
    // Also cleanly derive portrait-girl.png from girl-youth.png
    const girlYouthPath = path.join(ASSETS_ROOT, 'pet', 'girl-youth.png');
    const girlPortraitPath = path.join(ASSETS_ROOT, 'pet', 'portrait-girl.png');
    if (fs.existsSync(girlYouthPath)) {
      await derivePortraitFromFullSprite(girlYouthPath, girlPortraitPath, 256);
      petPngs.push(girlPortraitPath);
      console.log(`[cut] Derived ${girlPortraitPath} from girl-youth.png`);
    }
  }

  if (args['pet-states']) {
    const res = await processGridSheet(args['pet-states'], PET_STATES_SPEC);
    petPngs.push(...res.map((r) => r.outPath));
  }

  const cropPngs = [];
  if (args['crops']) {
    const res = await processGridSheet(args['crops'], CROPS_SPEC);
    cropPngs.push(...res.map((r) => r.outPath));
  }

  const iconPngs = [];
  if (args['icons']) {
    const res = await processGridSheet(args['icons'], ICONS_SPEC);
    iconPngs.push(...res.map((r) => r.outPath));
  }

  if (qaDir) {
    if (petPngs.length) {
      await buildQaContactSheet(petPngs, path.join(qaDir, 'qa-contact-pet.png'), 140, 5);
    }
    if (cropPngs.length) {
      await buildQaContactSheet(cropPngs, path.join(qaDir, 'qa-contact-crops.png'), 112, 4);
    }
    if (iconPngs.length) {
      await buildQaContactSheet(iconPngs, path.join(qaDir, 'qa-contact-icons.png'), 96, 5);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
