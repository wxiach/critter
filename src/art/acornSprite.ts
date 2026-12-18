import type { Gender, GrowthStage, PetActivity } from '../core/types';
import { PALETTE } from './palette';
import { PixelBuffer, posMod } from './pixelBuffer';

export type PetDirection = 'down' | 'up' | 'left' | 'right';

export const PET_LOGICAL_WIDTH = 80;
export const PET_LOGICAL_HEIGHT = 64;

export interface DesktopPetRenderOptions {
  gender: Gender;
  stage: GrowthStage;
  activity: PetActivity;
  tick: number;
  eggWarmth?: number;
  facing?: 'left' | 'right';
  walkOffsetX?: number;
  isWalking?: boolean;
  blinking?: boolean;
  petHeartBurst?: number;
}

type FaceExpression =
  | 'normal'
  | 'blink'
  | 'happy'
  | 'eating'
  | 'bath'
  | 'sick'
  | 'sleep'
  | 'study';

interface CapOptions {
  gender: Gender;
  stage: GrowthStage;
  tilt?: number;
  compact?: boolean;
}

const HEART_LARGE = [
  '.rr.rr.',
  'rprrrpr',
  'rprrrrr',
  '.rrrrr.',
  '..rrr..',
  '...r...',
];

const HEART_SMALL = [
  '.r.r.',
  'rprrr',
  '.rrr.',
  '..r..',
];

const SPARKLE_4 = [
  '..g..',
  '.gwg.',
  'gwwwg',
  '.gwg.',
  '..g..',
];

const SPARKLE_3 = [
  '.g.',
  'gwg',
  '.g.',
];

const GLYPH_Z_BIG = [
  'zzzzz',
  '...z.',
  '..z..',
  '.z...',
  'zzzzz',
];

const GLYPH_Z_SMALL = [
  'zzzz',
  '..z.',
  '.z..',
  'zzzz',
];

function drawHeart(buf: PixelBuffer, x: number, y: number, small = false): void {
  buf.layer(PALETTE.outline, (sub) => {
    sub.stamp(small ? HEART_SMALL : HEART_LARGE, x, y, {
      r: PALETTE.heartRed,
      p: PALETTE.heartPink,
    });
  });
}

function drawSparkle(buf: PixelBuffer, x: number, y: number, small = false): void {
  buf.stamp(small ? SPARKLE_3 : SPARKLE_4, x, y, {
    g: PALETTE.sparkleGold,
    w: PALETTE.sparkleWhite,
  });
}

function drawContactShadow(buf: PixelBuffer, cx: number, cy: number, rx: number, ry: number): void {
  buf.ellipse(cx, cy, rx + 2, ry + 0.6, PALETTE.contactShadowSoft);
  buf.ellipse(cx, cy, rx, ry, PALETTE.contactShadow);
}

/**
 * Draws the signature diamond-hatched chestnut oak acorn cap with curved woody stem
 * and stage/gender accessories (oak leaf, boy feather, boy brass explorer goggles,
 * girl white daisy & red berry).
 */
export function drawAcornCap(
  buf: PixelBuffer,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  opts: CapOptions,
): void {
  const { gender, stage, compact = false } = opts;
  const hasLeaf = stage === 'youth' || stage === 'adult';
  const hasFeather = stage === 'youth' && gender === 'boy';
  const hasGoggles = stage === 'adult' && gender === 'boy';
  const hasDaisy = stage === 'adult' && gender === 'girl';

  // 1. Curved woody stem + fresh oak leaf (behind/above dome)
  buf.layer(PALETTE.outline, (sub) => {
    const stemBaseY = Math.round(cy - ry + 1);
    const stemH = compact ? 3 : 5;
    for (let i = 0; i < stemH; i++) {
      const sx = Math.round(cx + Math.floor(i * 0.55));
      const sy = stemBaseY - i;
      sub.px(sx, sy, i === stemH - 1 ? PALETTE.stemLight : PALETTE.stemBase);
      sub.px(sx + 1, sy, PALETTE.stemDark);
    }
    if (!compact) {
      sub.px(cx + 2, stemBaseY - stemH + 1, PALETTE.stemLight);
    }

    if (hasLeaf) {
      const lx = Math.round(cx + (compact ? 2 : 3));
      const ly = stemBaseY - (compact ? 2 : 3);
      if (compact) {
        sub.stamp(
          ['.hh..', 'hbbh.', '.sbs.'],
          lx,
          ly,
          {
            h: PALETTE.leafHighlight,
            b: PALETTE.leafBase,
            s: PALETTE.leafShade,
          },
        );
      } else {
        sub.stamp(
          [
            '...hh..',
            '.hhbbh.',
            'hbbhbbh',
            '.sbbbs.',
            '..ss...',
          ],
          lx,
          ly - 1,
          {
            h: PALETTE.leafHighlight,
            b: PALETTE.leafBase,
            s: PALETTE.leafShade,
          },
        );
      }
    }

    // Youth Boy spotted feather tucked into right side of cap
    if (hasFeather && !compact) {
      const fx = Math.round(cx + rx - 4);
      const fy = Math.round(cy - ry - 1);
      sub.stamp(
        [
          '....dd',
          '...dmm',
          '..dmlm',
          '.dlmm.',
          '.llm..',
          'll....',
        ],
        fx,
        fy,
        {
          l: PALETTE.featherLight,
          m: PALETTE.featherMid,
          d: PALETTE.featherDark,
        },
      );
    }
  });

  // 2. Main chestnut acorn cap dome with crisp diamond cross-hatching & curved hugging brim
  buf.layer(PALETTE.outline, (sub) => {
    const period = compact ? 3 : 4;
    const minX = Math.floor(cx - rx - 1);
    const maxX = Math.ceil(cx + rx + 1);
    const minY = Math.floor(cy - ry - 1);
    const maxY = Math.ceil(cy + Math.max(3, Math.round(ry * 0.62)));

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const nx = dx / rx;
        const ny = (y - cy) / ry;
        // Organic curved acorn cupule brim: arches softly up over forehead center,
        // hugs smoothly down around the left/right temples (matches concept art!)
        const brimCurve =
          cy + ry * (compact ? 0.08 : 0.06) + nx * nx * (compact ? 2.4 : 4.2);
        const insideDome =
          nx * nx + ny * ny <= 1.05 && y <= brimCurve + (compact ? 1.6 : 2.1);
        if (!insideDome) continue;

        const distFromBrim = brimCurve + (compact ? 1.6 : 2.1) - y;
        const light = -nx * 0.55 - ny * 0.55; // Top-left warm lighting

        if (distFromBrim <= (compact ? 1.5 : 2.3)) {
          // Rolled brim band with subtle vertical scallop ribs
          const rib = posMod(Math.round(dx), 3) === 0;
          if (rib || light < -0.25) {
            sub.px(x, y, PALETTE.capBrimDark);
          } else if (light > 0.25) {
            sub.px(x, y, PALETTE.capBrimLight);
          } else {
            sub.px(x, y, PALETTE.capBrimBase);
          }
        } else {
          // Diamond cross-hatch texture!
          const u = posMod(Math.round(x - cx + y - cy), period);
          const v = posMod(Math.round(x - cx - (y - cy)), period);
          const isGroove = u === 0 || v === 0;
          const isCenter = !compact && u === 2 && v === 2;

          if (isGroove) {
            sub.px(x, y, light > 0.25 ? PALETTE.capMid : PALETTE.capDark);
          } else if (isCenter && light > -0.1) {
            sub.px(x, y, light > 0.35 ? PALETTE.capHighlight : PALETTE.capLight);
          } else if (light > 0.4) {
            sub.px(x, y, PALETTE.capHighlight);
          } else if (light > 0.05) {
            sub.px(x, y, PALETTE.capLight);
          } else if (light > -0.35) {
            sub.px(x, y, PALETTE.capBase);
          } else {
            sub.px(x, y, PALETTE.capMid);
          }
        }
      }
    }
  });

  // 3. Adult Boy vintage brass explorer goggles strapped across front of acorn cap
  if (hasGoggles) {
    buf.layer(PALETTE.outline, (sub) => {
      const gy = Math.round(cy - (compact ? 1 : 2));
      const strapW = Math.round(rx + 0.5);
      // Leather strap around cap
      sub.rect(cx - strapW, gy, strapW * 2 + 1, compact ? 2 : 3, PALETTE.leatherDark);
      if (!compact) {
        sub.rect(cx - strapW + 1, gy, strapW * 2 - 1, 1, PALETTE.leatherBase);
      }

      if (compact) {
        // Compact 32x32 goggles
        for (const side of [-3, 3]) {
          sub.ellipse(cx + side, gy + 0.5, 2.6, 2.2, PALETTE.brassBase);
          sub.px(cx + side - 1, gy - 1, PALETTE.brassHighlight);
          sub.rect(cx + side - 1, gy, 2, 2, PALETTE.goggleLens);
          sub.px(cx + side - 1, gy, PALETTE.goggleShine);
        }
      } else {
        // High-detail 80x64 explorer goggles
        const bridgeX = cx;
        sub.rect(bridgeX - 1, gy, 3, 2, PALETTE.brassShade);
        sub.px(bridgeX, gy, PALETTE.brassHighlight);

        for (const side of [-5, 5]) {
          const gx = cx + side;
          sub.ellipseFn(gx, gy + 0.5, 4.2, 3.6, (_px, _py, nx, ny) => {
            const r2 = nx * nx + ny * ny;
            if (r2 > 0.52) {
              // Brass rim
              return nx + ny < -0.2 ? PALETTE.brassHighlight : ny > 0.35 ? PALETTE.brassShade : PALETTE.brassBase;
            }
            // Glass lens
            if (nx < -0.05 && ny < -0.05) return PALETTE.goggleShine;
            return ny > 0.25 ? PALETTE.goggleLensDark : PALETTE.goggleLens;
          });
        }
      }
    });
  }

  // 4. Adult Girl white daisy + glossy red berry tucked on right brim
  if (hasDaisy) {
    buf.layer(PALETTE.outline, (sub) => {
      const dx = Math.round(cx + rx - (compact ? 4 : 6));
      const dy = Math.round(cy - (compact ? 2 : 4));
      if (compact) {
        sub.stamp(
          [
            '.w.',
            'wyw',
            '.wb',
          ],
          dx,
          dy,
          {
            w: PALETTE.daisyWhite,
            y: PALETTE.daisyCenter,
            b: PALETTE.berryRed,
          },
        );
      } else {
        sub.stamp(
          [
            '..ww...',
            '.wddw..',
            'wwyyww.',
            'wdyydw.',
            '.wddwsr',
            '..wwrrr',
            '....rbr',
          ],
          dx,
          dy,
          {
            w: PALETTE.daisyWhite,
            d: PALETTE.daisyShade,
            y: PALETTE.daisyCenter,
            r: PALETTE.berryRed,
            b: PALETTE.berryDark,
            s: PALETTE.berryShine,
          },
        );
      }
    });
  }
}

/**
 * Draws the Acorn Sprite's expressive pixel face (eyes, cheeks, mouth, optional fever patch / tears / thermometer).
 */
function drawFace(
  buf: PixelBuffer,
  cx: number,
  eyeY: number,
  expression: FaceExpression,
  opts?: {
    eyeSpacing?: number;
    feverPatch?: boolean;
    thermometer?: boolean;
    chewPhase?: number;
    tearFrame?: number;
  },
): void {
  const sp = opts?.eyeSpacing ?? 5;
  const lx = cx - sp;
  const rx = cx + sp;

  // Forehead cooling fever patch (sick state)
  if (opts?.feverPatch) {
    buf.layer(PALETTE.outlineSoft, (sub) => {
      sub.roundedRect(cx - 5, eyeY - 6, 11, 4, 1, PALETTE.patchWhite);
      sub.rect(cx - 4, eyeY - 3, 9, 1, PALETTE.patchBlue);
      sub.px(cx - 3, eyeY - 5, PALETTE.eyeShine);
    });
  }

  // Rosy cheeks
  const cheekCol = expression === 'bath' || expression === 'happy' ? PALETTE.cheek : PALETTE.cheekSoft;
  const cheekW = expression === 'eating' && (opts?.chewPhase ?? 0) % 2 === 1 ? 4 : 3;
  buf.rect(lx - 2, eyeY + 2, cheekW, 2, cheekCol);
  buf.rect(rx - (cheekW - 2), eyeY + 2, cheekW, 2, cheekCol);
  buf.px(lx - 1, eyeY + 2, PALETTE.cheek);
  buf.px(rx + 1, eyeY + 2, PALETTE.cheek);

  // Eyes by expression
  if (expression === 'blink') {
    buf.rect(lx - 1, eyeY, 3, 1, PALETTE.eye);
    buf.rect(rx - 1, eyeY, 3, 1, PALETTE.eye);
  } else if (expression === 'happy' || expression === 'bath' || expression === 'eating') {
    // Joyful upward crescent eyes ^ ^
    for (const ex of [lx, rx]) {
      buf.px(ex - 1, eyeY, PALETTE.eye);
      buf.px(ex, eyeY - 1, PALETTE.eye);
      buf.px(ex + 1, eyeY, PALETTE.eye);
    }
  } else if (expression === 'sleep') {
    // Peaceful downward curved lashes u u
    for (const ex of [lx, rx]) {
      buf.px(ex - 1, eyeY - 1, PALETTE.eye);
      buf.px(ex, eyeY, PALETTE.eye);
      buf.px(ex + 1, eyeY - 1, PALETTE.eye);
    }
  } else if (expression === 'sick') {
    // Drooping worried brows + teary glossy eyes
    buf.line(lx - 2, eyeY - 2, lx + 1, eyeY - 3, PALETTE.outlineSoft);
    buf.line(rx - 1, eyeY - 3, rx + 2, eyeY - 2, PALETTE.outlineSoft);
    for (const ex of [lx, rx]) {
      buf.rect(ex - 1, eyeY - 1, 3, 3, PALETTE.eye);
      buf.px(ex - 1, eyeY - 1, PALETTE.eyeShine);
      buf.px(ex + 1, eyeY + 1, PALETTE.tear);
    }
    // Glistening animated teardrop under left/right eye
    const dropY = (opts?.tearFrame ?? 0) % 2;
    buf.px(lx - 1, eyeY + 2 + dropY, PALETTE.tear);
    buf.px(lx - 1, eyeY + 1 + dropY, PALETTE.tearShine);
    buf.px(rx + 1, eyeY + 2 + ((dropY + 1) % 2), PALETTE.tear);
  } else {
    // Crisp sparkling 3x3 dark dot eyes with bright top-left white highlight
    const lookDown = expression === 'study' ? 1 : 0;
    for (const ex of [lx, rx]) {
      buf.rect(ex - 1, eyeY - 1 + lookDown, 3, 3, PALETTE.eye);
      // Soften corners slightly while preserving crispness
      buf.px(ex - 1, eyeY - 1 + lookDown, PALETTE.eyeShine);
    }
  }

  // Mouth
  const my = eyeY + 2;
  if (expression === 'happy') {
    buf.rect(cx - 2, my - 1, 5, 1, PALETTE.eye);
    buf.rect(cx - 1, my, 3, 2, PALETTE.mouthOpen);
    buf.px(cx, my + 1, PALETTE.mouthTongue);
    buf.px(cx - 2, my, PALETTE.eye);
    buf.px(cx + 2, my, PALETTE.eye);
    buf.rect(cx - 1, my + 2, 3, 1, PALETTE.eye);
  } else if (expression === 'eating') {
    if ((opts?.chewPhase ?? 0) % 2 === 0) {
      buf.rect(cx - 1, my, 3, 2, PALETTE.mouthOpen);
      buf.px(cx - 2, my, PALETTE.eye);
      buf.px(cx + 2, my, PALETTE.eye);
    } else {
      buf.px(cx - 1, my, PALETTE.eye);
      buf.px(cx, my + 1, PALETTE.eye);
      buf.px(cx + 1, my, PALETTE.eye);
    }
  } else if (expression === 'sick') {
    // Little worried frown
    buf.px(cx - 1, my + 1, PALETTE.eye);
    buf.px(cx, my, PALETTE.eye);
    buf.px(cx + 1, my + 1, PALETTE.eye);
  } else if (expression === 'sleep') {
    buf.px(cx - 1, my, PALETTE.outlineSoft);
    buf.px(cx, my, PALETTE.outlineSoft);
  } else {
    // Delicate sweet smiling arc cleanly separated from eyes
    buf.px(cx - 1, my, PALETTE.eye);
    buf.px(cx, my + 1, PALETTE.eye);
    buf.px(cx + 1, my, PALETTE.eye);
  }

  // Classic white glass thermometer with red tip (sick state)
  if (opts?.thermometer) {
    buf.layer(PALETTE.outline, (sub) => {
      for (let i = 0; i < 8; i++) {
        const tx = cx + 1 + i;
        const ty = my + Math.floor(i * 0.45);
        sub.px(tx, ty, i >= 6 ? PALETTE.thermoRed : PALETTE.thermoWhite);
        sub.px(tx, ty + 1, i >= 6 ? PALETTE.thermoRed : PALETTE.thermoGray);
      }
    });
  }
}

/**
 * Draws the Acorn Egg in a cozy woven golden-straw nest (Stage 1: egg).
 */
function drawAcornEggScene(
  buf: PixelBuffer,
  tick: number,
  eggWarmth: number,
  activity: PetActivity,
  petHeartBurst: number,
): void {
  const cx = 40;
  const isHappy = activity === 'happy' || petHeartBurst > 0;
  const isSleep = activity === 'sleep';
  const wobble = isHappy
    ? Math.round(Math.sin(tick * 0.9) * 2)
    : tick % 20 < 4
      ? (tick % 2 === 0 ? 1 : -1)
      : 0;
  const bounceY = isHappy ? -Math.abs(Math.round(Math.sin(tick * 0.8) * 3)) : 0;

  // Contact shadow
  drawContactShadow(buf, cx, 55, 16, 4);

  // Subtle golden warmth glow halo behind egg
  const glowRadius = eggWarmth >= 50 || isHappy ? 18 : 14;
  if (!isSleep) {
    buf.ellipse(cx, 39 + bounceY, glowRadius, glowRadius - 2, PALETTE.eggGlowSoft);
  }

  // Back rim of straw nest
  buf.layer(PALETTE.outline, (sub) => {
    sub.ellipseFn(cx, 48, 16, 6.5, (px, py, nx, ny) => {
      const weave = posMod(px + py * 2, 4);
      if (ny < 0) return weave === 0 ? PALETTE.strawDark : PALETTE.strawShade;
      return weave === 0 ? PALETTE.strawShade : PALETTE.strawBase;
    });
  });

  // Glowing cracked ivory Acorn Egg body (plump oval silhouette hugging the nest)
  const eggCx = cx + wobble;
  const eggCy = 39 + bounceY;
  buf.layer(PALETTE.outline, (sub) => {
    sub.ellipseFn(eggCx, eggCy, 11.4, 12.2, (_px, _py, nx, ny) => {
      const light = -nx * 0.55 - ny * 0.45;
      if (nx > -0.58 && nx < -0.18 && ny > -0.55 && ny < 0.05) {
        return PALETTE.eggHighlight;
      }
      if (light > 0.35) return PALETTE.eggBase;
      if (light > -0.2) return PALETTE.eggMid;
      return PALETTE.eggShade;
    });

    // Golden warm crack lines (more visible as warmth increases!)
    const crackCol = eggWarmth >= 60 ? PALETTE.eggGlow : PALETTE.eggCrack;
    sub.line(eggCx + 2, eggCy + 2, eggCx + 5, eggCy - 1, PALETTE.eggCrack);
    sub.line(eggCx + 5, eggCy - 1, eggCx + 7, eggCy + 1, PALETTE.eggCrack);
    sub.line(eggCx + 3, eggCy + 1, eggCx + 5, eggCy - 2, crackCol);

    if (eggWarmth >= 30) {
      sub.line(eggCx - 4, eggCy + 3, eggCx - 1, eggCy + 1, PALETTE.eggCrack);
      sub.line(eggCx - 1, eggCy + 1, eggCx + 2, eggCy + 2, PALETTE.eggCrack);
      sub.px(eggCx - 1, eggCy, PALETTE.eggGlow);
    }
    if (eggWarmth >= 65) {
      sub.line(eggCx - 6, eggCy - 2, eggCx - 3, eggCy, PALETTE.eggCrack);
      sub.px(eggCx + 4, eggCy - 2, PALETTE.eggGlow);
      sub.px(eggCx - 3, eggCy + 1, PALETTE.eggGlow);
    }
  });

  // Acorn cap perched snugly on top of plump egg
  drawAcornCap(buf, eggCx, eggCy - 10, 12.8, 8.2, {
    gender: 'boy',
    stage: 'egg',
  });

  // Front woven rim of straw nest wrapping around egg bottom
  buf.layer(PALETTE.outline, (sub) => {
    sub.ellipseFn(cx, 50, 16.5, 6.2, (px, py, nx, ny) => {
      if (ny < -0.25 && Math.abs(nx) < 0.72) return null; // Cutout hollow so egg sits inside!
      const strand = posMod(px * 2 + py * 3, 5);
      if (ny > 0.45) return strand === 0 ? PALETTE.strawDark : PALETTE.strawShade;
      if (strand === 0) return PALETTE.strawLight;
      if (strand === 1 || strand === 2) return PALETTE.strawBase;
      return PALETTE.strawShade;
    });
    // Cute stray straw wisps sticking out of nest sides
    sub.line(cx - 17, 49, cx - 14, 50, PALETTE.strawLight);
    sub.line(cx + 14, 50, cx + 18, 48, PALETTE.strawLight);
    sub.line(cx - 15, 53, cx - 11, 52, PALETTE.strawBase);
    sub.line(cx + 12, 53, cx + 16, 52, PALETTE.strawBase);
  });

  // Sparkles & feedback
  if (isSleep) {
    const zOff = tick % 6;
    buf.stamp(GLYPH_Z_SMALL, cx + 13, 21 - Math.floor(zOff / 2), { z: PALETTE.zzzInk });
    buf.stamp(GLYPH_Z_BIG, cx + 19, 13 - Math.floor(zOff / 2), { z: PALETTE.zzzLight });
  } else {
    const spPhase = Math.floor(tick / 3) % 4;
    drawSparkle(buf, cx - 18, 25 + (spPhase % 2), spPhase % 2 === 1);
    drawSparkle(buf, cx + 15, 22 + ((spPhase + 1) % 2), spPhase % 2 === 0);
    if (eggWarmth >= 40) {
      drawSparkle(buf, cx + 17, 36, true);
    }
    if (isHappy) {
      drawHeart(buf, cx - 17, 15 - (tick % 4), true);
      drawHeart(buf, cx + 12, 13 - ((tick + 2) % 4), false);
    }
  }
}

/**
 * Draws the Acorn Sprite standing, walking, jumping, or sitting with full stage & gender outfit detail.
 */
function drawAcornCharacter(
  buf: PixelBuffer,
  cx: number,
  feetY: number,
  opts: {
    gender: Gender;
    stage: GrowthStage;
    expression: FaceExpression;
    armPose?: 'idle' | 'raised' | 'holding' | 'walk';
    legPose?: 'stand' | 'walkL' | 'walkR' | 'sit' | 'jump';
    hideCap?: boolean;
    facingLeft?: boolean;
    bobY?: number;
    feverPatch?: boolean;
    thermometer?: boolean;
    chewPhase?: number;
    tearFrame?: number;
    towelOnHead?: boolean;
    showSatchel?: boolean;
  },
): void {
  const {
    gender,
    stage,
    expression,
    armPose = 'idle',
    legPose = 'stand',
    hideCap = false,
    facingLeft = false,
    bobY = 0,
    feverPatch = false,
    thermometer = false,
    chewPhase = 0,
    tearFrame = 0,
    towelOnHead = false,
    showSatchel = stage === 'adult',
  } = opts;

  const isBaby = stage === 'baby';
  const isAdult = stage === 'adult';
  const isBoy = gender === 'boy';

  // Stage-accurate chubby mochi proportions (plump baby -> agile youth -> sturdy adult)
  const bodyRx = isBaby ? 10.8 : isAdult ? 12.2 : 11.4;
  const bodyRy = isBaby ? 11.2 : isAdult ? 14.5 : 13.4;
  const bodyCy = feetY - (legPose === 'sit' ? bodyRy + 1 : bodyRy + (isBaby ? 2 : 3.5)) + bobY;
  const capCy = bodyCy - bodyRy + (isBaby ? 0.5 : 1.0);
  const capRx = isBaby ? 13.8 : isAdult ? 15.2 : 14.4;
  const capRy = isBaby ? 8.5 : isAdult ? 9.0 : 8.8;
  const eyeY = Math.round(bodyCy - bodyRy * 0.25);

  // Render onto a centered character sub-buffer so we can cleanly mirror left/right facing if walking!
  const charBuf = new PixelBuffer(buf.width, buf.height);

  // 1. Legs / Boots (behind torso)
  charBuf.layer(PALETTE.outline, (sub) => {
    const legY = feetY - 3 + bobY;
    const isBoots = isAdult && isBoy;
    const footMain = isBoots ? PALETTE.leatherBase : PALETTE.bodyBase;
    const footShade = isBoots ? PALETTE.leatherDark : PALETTE.bodyShade;
    const footHi = isBoots ? PALETTE.leatherLight : PALETTE.bodyHighlight;

    const drawFoot = (fx: number, fy: number, rx: number, ry: number) => {
      sub.ellipseFn(fx, fy, rx, ry, (_px, _py, nx, ny) => {
        if (ny < -0.2 && nx < 0.2) return footHi;
        if (ny > 0.35 || nx > 0.45) return footShade;
        return footMain;
      });
    };

    if (legPose === 'sit') {
      drawFoot(cx - 5, feetY - 2 + bobY, 3.3, 2.5);
      drawFoot(cx + 5, feetY - 2 + bobY, 3.3, 2.5);
    } else if (legPose === 'jump') {
      drawFoot(cx - 6, legY - 1, 3.2, 2.6);
      drawFoot(cx + 6, legY - 2, 3.2, 2.6);
    } else if (legPose === 'walkL') {
      drawFoot(cx - 5, legY - 1, 3.2, 2.6);
      drawFoot(cx + 5, legY + 1, 3.2, 2.6);
    } else if (legPose === 'walkR') {
      drawFoot(cx - 5, legY + 1, 3.2, 2.6);
      drawFoot(cx + 5, legY - 1, 3.2, 2.6);
    } else {
      drawFoot(cx - 4.8, legY, isBoots ? 3.5 : 3.0, isBoots ? 2.8 : 2.4);
      drawFoot(cx + 4.8, legY, isBoots ? 3.5 : 3.0, isBoots ? 2.8 : 2.4);
    }
  });

  // 2. Arms (behind or beside torso depending on pose)
  charBuf.layer(PALETTE.outline, (sub) => {
    const armY = Math.round(bodyCy + (isBaby ? 2 : 1));
    if (armPose === 'raised') {
      // Celebratory arms raised high!
      sub.ellipseFn(cx - bodyRx - 2.5, armY - 4, 3.4, 2.5, (_px, _py, _nx, ny) =>
        ny < 0 ? PALETTE.bodyBase : PALETTE.bodyShade,
      );
      sub.ellipseFn(cx + bodyRx + 2.5, armY - 4, 3.4, 2.5, (_px, _py, _nx, ny) =>
        ny < 0 ? PALETTE.bodyBase : PALETTE.bodyShade,
      );
    } else if (armPose === 'walk') {
      sub.ellipseFn(cx - bodyRx - 1.5, armY + 1, 2.8, 3.2, (_px, _py, _nx, ny) =>
        ny < 0 ? PALETTE.bodyBase : PALETTE.bodyShade,
      );
      sub.ellipseFn(cx + bodyRx + 1.5, armY - 1, 2.8, 3.2, (_px, _py, _nx, ny) =>
        ny < 0 ? PALETTE.bodyBase : PALETTE.bodyShade,
      );
    } else if (armPose === 'holding') {
      sub.ellipseFn(cx - bodyRx + 1, armY + 2, 3.2, 2.4, () => PALETTE.bodyBase);
      sub.ellipseFn(cx + bodyRx - 1, armY + 2, 3.2, 2.4, () => PALETTE.bodyBase);
    } else {
      // Relaxed cute stubby arms
      sub.ellipseFn(cx - bodyRx - 1.2, armY + 2, 2.6, 3.3, (_px, _py, _nx, ny) =>
        ny < 0 ? PALETTE.bodyBase : PALETTE.bodyShade,
      );
      sub.ellipseFn(cx + bodyRx + 1.2, armY + 2, 2.6, 3.3, (_px, _py, _nx, ny) =>
        ny < 0 ? PALETTE.bodyBase : PALETTE.bodyShade,
      );
    }
  });

  // 3. Chubby luminous creamy milk-white mochi body + Gender/Stage Outfits
  charBuf.layer(PALETTE.outline, (sub) => {
    const neckY = Math.round(bodyCy + (isBaby ? 3.5 : 3.2));

    // Draw plump mochi body silhouette
    sub.ellipseFn(cx, bodyCy, bodyRx, bodyRy, (px, py, nx, ny) => {
      // Soft pear-like mochi shape: slightly wider tummy at bottom
      const light = -nx * 0.45 - ny * 0.45;
      let col: string = PALETTE.bodyBase;
      if (nx < -0.1 && ny < -0.1 && light > 0.32) col = PALETTE.bodyHighlight;
      else if (light < -0.32 || ny > 0.62) col = PALETTE.bodyShade;
      else if (light < -0.05) col = PALETTE.bodyMid;

      // Outfit overlay on lower torso (Youth & Adult)
      if (!isBaby && py >= neckY + 2) {
        if (isBoy) {
          // Indigo denim overalls (bib in center + shorts across lower half)
          const inShorts = py >= neckY + 5;
          const inBib = Math.abs(px - cx) <= 5 && py >= neckY + 3;
          const inStraps =
            (Math.abs(px - (cx - 5)) <= 1 || Math.abs(px - (cx + 5)) <= 1) && py >= neckY + 1;

          if (inShorts || inBib || inStraps) {
            const dLight = -nx * 0.5 - (py - neckY - 6) * 0.08;
            if (py >= Math.round(bodyCy + bodyRy - 2)) {
              return PALETTE.denimDark; // Hem cuff shadow
            }
            if (dLight > 0.25) return PALETTE.denimHighlight;
            if (dLight > -0.2) return PALETTE.denimBase;
            return PALETTE.denimShade;
          }
        } else {
          // Sage-green pastoral apron
          const inApron =
            py >= neckY + 4 && Math.abs(px - cx) <= bodyRx - (isAdult ? 1 : 2.2);
          const inStraps =
            (Math.abs(px - (cx - 4)) <= 1 || Math.abs(px - (cx + 4)) <= 1) && py >= neckY + 1;
          if (inApron || inStraps) {
            const sLight = -nx * 0.45 - (py - neckY - 5) * 0.07;
            if (py >= Math.round(bodyCy + bodyRy - 2)) return PALETTE.sageDark;
            if (sLight > 0.25) return PALETTE.sageHighlight;
            if (sLight > -0.2) return PALETTE.sageBase;
            return PALETTE.sageShade;
          }
        }
      }

      return col;
    });

    // Outfit crisp seam & button details
    if (!isBaby) {
      if (isBoy) {
        // Two bright brass overall buttons
        sub.px(cx - 5, neckY + 4, PALETTE.brassHighlight);
        sub.px(cx + 5, neckY + 4, PALETTE.brassHighlight);
        // Front denim pocket outline & seam
        sub.rect(cx - 3, neckY + 6, 7, 1, PALETTE.denimDark);
        sub.rect(cx - 3, neckY + 9, 7, 1, PALETTE.denimDark);
        sub.rect(cx - 3, neckY + 6, 1, 4, PALETTE.denimDark);
        sub.rect(cx + 3, neckY + 6, 1, 4, PALETTE.denimDark);
        // Short leg divider seam at very bottom
        sub.rect(cx, Math.round(bodyCy + bodyRy - 3), 1, 3, PALETTE.denimDark);
      } else {
        // Sage apron stitched front pocket
        sub.rect(cx - 3, neckY + 6, 7, 1, PALETTE.sageDark);
        sub.rect(cx - 3, neckY + 9, 7, 1, PALETTE.sageDark);
        sub.rect(cx - 3, neckY + 6, 1, 4, PALETTE.sageDark);
        sub.rect(cx + 3, neckY + 6, 1, 4, PALETTE.sageDark);
        if (isAdult) {
          // Tiny brass buttons on adult apron straps
          sub.px(cx - 4, neckY + 4, PALETTE.brassHighlight);
          sub.px(cx + 4, neckY + 4, PALETTE.brassHighlight);
        }
      }
    }

    // Neckerchief / Bandana (ALL post-egg stages — cleanly below smiling mouth!)
    const bandY = Math.round(bodyCy + (isBaby ? 3.8 : 3.0));
    const bandLight = isBaby
      ? isBoy
        ? PALETTE.babyBlueLight
        : PALETTE.sageHighlight
      : isBoy
        ? PALETTE.rustLight
        : PALETTE.sageHighlight;
    const bandBase = isBaby
      ? isBoy
        ? PALETTE.babyBlueBase
        : PALETTE.sageBase
      : isBoy
        ? PALETTE.rustBase
        : PALETTE.sageBase;
    const bandDark = isBaby
      ? isBoy
        ? PALETTE.babyBlueDark
        : PALETTE.sageShade
      : isBoy
        ? PALETTE.rustShade
        : PALETTE.sageDark;

    // Bandana triangle draped under chin
    sub.polyFn(
      [
        [cx - bodyRx + 1.5, bandY],
        [cx + bodyRx - 1.5, bandY],
        [cx + 1, bandY + (isBaby ? 4.8 : 5.5)],
        [cx - 1, bandY + (isBaby ? 4.8 : 5.5)],
      ],
      (px, py) => {
        if (py === bandY) return bandLight;
        if (px > cx + 2 || py >= bandY + 4) return bandDark;
        // Adult boy subtle olive/gold patterned dot on bandana
        if (isAdult && isBoy && posMod(px + py, 3) === 0 && py > bandY + 1) {
          return PALETTE.sageHighlight;
        }
        return bandBase;
      },
    );
    // Cute knot / fluttering ribbon tail on right side
    sub.rect(cx - 1, bandY + 1, 3, 2, bandDark);
    sub.px(cx, bandY + 1, bandLight);
    if (!isBoy || isBaby) {
      // Fluttering scarf tail on side
      sub.rect(cx + bodyRx - 2, bandY + 1, 4, 2, bandBase);
      sub.px(cx + bodyRx + 1, bandY + 2, bandDark);
    }
  });

  // 4. Adult crossbody brown leather satchel
  if (showSatchel) {
    charBuf.layer(PALETTE.outline, (sub) => {
      const strapTopX = cx - 5;
      const strapTopY = Math.round(bodyCy + 4);
      const bagX = cx + 5;
      const bagY = Math.round(bodyCy + 9);
      sub.line(strapTopX, strapTopY, bagX + 1, bagY, PALETTE.leatherBase);
      sub.roundedRect(bagX, bagY, 6, 5, 1, PALETTE.leatherBase);
      sub.rect(bagX, bagY, 6, 2, PALETTE.leatherLight);
      sub.rect(bagX, bagY + 4, 6, 1, PALETTE.leatherDark);
      sub.px(bagX + 2, bagY + 2, PALETTE.brassHighlight); // Brass clasp!
    });
  }

  // 5. Face features
  drawFace(charBuf, cx, eyeY, expression, {
    eyeSpacing: isBaby ? 4 : 5,
    feverPatch,
    thermometer,
    chewPhase,
    tearFrame,
  });

  // 6. Acorn Cap OR Folded Bath Towel
  if (towelOnHead) {
    charBuf.layer(PALETTE.outline, (sub) => {
      sub.roundedRectFn(cx - 7, Math.round(bodyCy - bodyRy - 3), 15, 6, 2, (_px, _py, lx, ly) => {
        if (ly >= 4 || lx >= 12) return PALETTE.towelShade;
        if (ly === 2 && lx > 1 && lx < 13) return PALETTE.towelShade; // Fold crease!
        return PALETTE.towelWhite;
      });
    });
  } else if (!hideCap) {
    drawAcornCap(charBuf, cx, capCy, capRx, capRy, { gender, stage });
  }

  buf.blit(charBuf, 0, 0, facingLeft);
}

/**
 * #2 EATING: Compact red-white checkered picnic mat + sitting Acorn Sprite + strawberry pie slice + crumbs!
 */
function drawEatingScene(
  buf: PixelBuffer,
  gender: Gender,
  stage: GrowthStage,
  tick: number,
): void {
  const cx = 40;
  const chewPhase = Math.floor(tick / 3) % 2;

  // Compact diamond-perspective red-white checkered picnic mat (NO background box!)
  buf.layer(PALETTE.outline, (sub) => {
    sub.polyFn(
      [
        [cx, 37],
        [cx + 31, 49],
        [cx, 60],
        [cx - 31, 49],
      ],
      (px, py) => {
        // Transform into diamond UV checkerboard coordinates
        const dx = px - cx;
        const dy = (py - 49) * 2.4;
        const u = Math.floor((dx + dy + 100) / 6);
        const v = Math.floor((dx - dy + 100) / 6);
        const evenU = posMod(u, 2) === 0;
        const evenV = posMod(v, 2) === 0;
        if (evenU && evenV) return PALETTE.matRed;
        if (!evenU && !evenV) return PALETTE.matWhite;
        return PALETTE.matPink;
      },
    );
  });

  // Sitting sprite right in the center of the picnic mat
  drawAcornCharacter(buf, cx, 53, {
    gender,
    stage,
    expression: 'eating',
    armPose: 'holding',
    legPose: 'sit',
    bobY: chewPhase === 1 ? -1 : 0,
    chewPhase,
    showSatchel: false,
  });

  // Yummy Strawberry Pie Slice held happily in front!
  const pieX = cx - 9;
  const pieY = 39 + (chewPhase === 1 ? -1 : 0);
  buf.layer(PALETTE.outline, (sub) => {
    // Golden pie crust edge on left
    sub.roundedRect(pieX, pieY, 4, 8, 1, PALETTE.pieCrustBase);
    sub.rect(pieX, pieY, 2, 6, PALETTE.pieCrustLight);
    // Triangular slice body
    sub.poly(
      [
        [pieX + 3, pieY + 1],
        [pieX + 14, pieY + 4],
        [pieX + 14, pieY + 7],
        [pieX + 3, pieY + 8],
      ],
      PALETTE.pieCrustBase,
    );
    // Cream top & juicy ruby strawberry filling
    sub.poly(
      [
        [pieX + 3, pieY + 1],
        [pieX + 14, pieY + 4],
        [pieX + 3, pieY + 5],
      ],
      PALETTE.pieCream,
    );
    sub.rect(pieX + 4, pieY + 5, 9, 2, PALETTE.pieFill);
    sub.px(pieX + 6, pieY + 6, PALETTE.pieFillDark);
    // Whole glossy red strawberry perched on top of pie!
    sub.ellipse(pieX + 7, pieY + 1, 2.4, 2.3, PALETTE.strawberryRed);
    sub.px(pieX + 6, pieY, PALETTE.berryShine);
    sub.px(pieX + 7, pieY - 1, PALETTE.leafBase);
    sub.px(pieX + 8, pieY - 1, PALETTE.leafHighlight);
  });

  // Cute animated crumbs & golden delicious sparkles
  const sp = Math.floor(tick / 4) % 2;
  drawSparkle(buf, cx - 22, 27 + sp, true);
  drawSparkle(buf, cx + 19, 25 + (1 - sp), false);
  buf.px(cx - 14, 38 - sp, PALETTE.pieCrustLight);
  buf.px(cx + 12, 39 + sp, PALETTE.pieCrustBase);
}

/**
 * #3 BATH: Compact wooden oak barrel tub with foam + capless round mochi head with folded towel
 * + tiny wooden stool on the right holding the sprite's stage/gender acorn cap + floating bubbles!
 */
function drawBathScene(
  buf: PixelBuffer,
  gender: Gender,
  stage: GrowthStage,
  tick: number,
): void {
  const tubCx = 33;
  const tubTopY = 34;
  const bob = Math.floor(tick / 5) % 2;

  // Soft shadows beneath tub & stool
  drawContactShadow(buf, tubCx, 56, 20, 4.5);
  drawContactShadow(buf, 63, 56, 8, 2.5);

  // Back rim of oak wooden barrel
  buf.layer(PALETTE.outline, (sub) => {
    sub.ellipse(tubCx, tubTopY, 19.5, 5.5, PALETTE.woodDark);
    sub.ellipse(tubCx, tubTopY + 0.5, 17.5, 4.3, PALETTE.waterBase);
    sub.ellipse(tubCx - 3, tubTopY + 1, 11, 2.4, PALETTE.waterLight);
  });

  // Acorn Sprite's smooth round creamy mochi head (WITHOUT acorn cap!) peeking from bath water
  buf.layer(PALETTE.outline, (sub) => {
    const headCy = 29 + bob;
    sub.ellipseFn(tubCx + 1, headCy, 10.5, 9.5, (_px, _py, nx, ny) => {
      const light = -nx * 0.5 - ny * 0.45;
      if (light > 0.35) return PALETTE.bodyHighlight;
      if (light < -0.28) return PALETTE.bodyShade;
      if (light < 0) return PALETTE.bodyMid;
      return PALETTE.bodyBase;
    });
  });

  // Blissful bath expression + folded white towel perched on top of smooth head!
  drawFace(buf, tubCx + 1, 28 + bob, 'bath', { eyeSpacing: 4 });
  buf.layer(PALETTE.outline, (sub) => {
    sub.roundedRectFn(tubCx - 6, 17 + bob, 14, 5, 2, (_px, _py, lx, ly) => {
      if (ly >= 4 || lx >= 11) return PALETTE.towelShade;
      if (ly === 2 && lx > 1 && lx < 12) return PALETTE.towelShade;
      return PALETTE.towelWhite;
    });
  });

  // Fluffy foamy bathwater rim in front of head
  buf.layer(PALETTE.outlineSoft, (sub) => {
    const foamSpots: ReadonlyArray<readonly [number, number, number]> = [
      [tubCx - 14, tubTopY + 1, 4],
      [tubCx - 9, tubTopY + 2, 4.5],
      [tubCx - 3, tubTopY + 3, 4],
      [tubCx + 4, tubTopY + 3, 4.5],
      [tubCx + 10, tubTopY + 2, 4],
      [tubCx + 14, tubTopY + 1, 3.5],
    ];
    for (const [fx, fy, fr] of foamSpots) {
      sub.ellipse(fx, fy, fr, fr * 0.72, PALETTE.foamWhite);
      sub.ellipse(fx, fy + 1, fr * 0.85, fr * 0.4, PALETTE.foamBlue);
    }
  });

  // Front oak wooden barrel body (tapered vertical staves + 2 iron hoops)
  buf.layer(PALETTE.outline, (sub) => {
    for (let y = tubTopY + 2; y <= 55; y++) {
      const t = (y - (tubTopY + 2)) / (55 - (tubTopY + 2));
      const halfW = Math.round(19.5 - t * 3.2);
      const curveDip = Math.round(Math.sin(Math.PI * 0.5) * 3.2);
      for (let x = tubCx - halfW; x <= tubCx + halfW; x++) {
        const nx = (x - tubCx) / halfW;
        // Curved barrel bottom edge
        if (y > 52 && nx * nx + ((y - 52) / 3.5) * ((y - 52) / 3.5) > 1.05) continue;
        // Curved barrel top lip
        const rimY = tubTopY + 2 + Math.round((1 - nx * nx) * curveDip);
        if (y < rimY) continue;

        // Iron hoops at upper & lower third
        const hoop1 = y >= tubTopY + 8 + Math.round((1 - nx * nx) * 2) && y <= tubTopY + 10 + Math.round((1 - nx * nx) * 2);
        const hoop2 = y >= tubTopY + 16 + Math.round((1 - nx * nx) * 2) && y <= tubTopY + 18 + Math.round((1 - nx * nx) * 2);
        if (hoop1 || hoop2) {
          sub.px(x, y, nx < -0.15 ? PALETTE.ironHighlight : nx > 0.45 ? PALETTE.ironDark : PALETTE.ironBase);
          continue;
        }

        // Oak staves with crisp vertical plank seams
        const staveEdge = posMod(x - tubCx + 24, 6) === 0;
        if (staveEdge) {
          sub.px(x, y, PALETTE.woodDark);
        } else if (nx < -0.35) {
          sub.px(x, y, PALETTE.woodHighlight);
        } else if (nx < 0.15) {
          sub.px(x, y, PALETTE.woodLight);
        } else if (nx < 0.55) {
          sub.px(x, y, PALETTE.woodBase);
        } else {
          sub.px(x, y, PALETTE.woodShade);
        }
      }
    }
  });

  // Foam spillover cloud at left base of tub
  buf.layer(PALETTE.outlineSoft, (sub) => {
    sub.ellipse(14, 53, 5.5, 3.2, PALETTE.foamWhite);
    sub.ellipse(19, 55, 4.5, 2.5, PALETTE.foamBlue);
    sub.ellipse(11, 55, 3.2, 2.2, PALETTE.foamWhite);
  });

  // Tiny 3-legged wooden stool beside tub on the right holding the sprite's ACORN CAP!
  const stoolX = 63;
  buf.layer(PALETTE.outline, (sub) => {
    // 3 wooden stool legs
    sub.rect(stoolX - 5, 47, 2, 8, PALETTE.woodShade);
    sub.rect(stoolX - 1, 48, 2, 8, PALETTE.woodBase);
    sub.rect(stoolX + 4, 47, 2, 8, PALETTE.woodDark);
    // Round wooden stool top
    sub.ellipse(stoolX, 46, 8, 3.2, PALETTE.woodLight);
    sub.ellipse(stoolX, 47, 7.5, 2.5, PALETTE.woodBase);
  });
  // Sprite's actual acorn cap (with exact stage/gender accessories!) resting safely on stool!
  drawAcornCap(buf, stoolX, 42, 8.8, 5.5, { gender, stage, compact: true });

  // Animated floating round soap bubbles (crisp circular pixel rings!)
  const bPhase = tick % 12;
  const drawBubble = (bx: number, by: number, size: 'sm' | 'md' | 'lg') => {
    const b = new PixelBuffer(buf.width, buf.height);
    if (size === 'lg') {
      b.ellipse(bx, by, 3.3, 3.3, PALETTE.waterLight);
      b.ellipse(bx, by, 2.2, 2.2, PALETTE.foamBlue);
      b.px(bx - 1, by - 1, PALETTE.foamWhite);
      b.addOutline(PALETTE.waterShade, '4');
    } else if (size === 'md') {
      b.roundedRect(bx - 2, by - 2, 5, 5, 2, PALETTE.waterLight);
      b.px(bx - 1, by - 1, PALETTE.foamWhite);
      b.addOutline(PALETTE.waterShade, '4');
    } else {
      b.rect(bx - 1, by - 1, 3, 3, PALETTE.waterLight);
      b.px(bx - 1, by - 1, PALETTE.foamWhite);
      b.addOutline(PALETTE.waterShade, '4');
    }
    buf.blit(b);
  };
  drawBubble(13, 25 - (bPhase % 5), 'lg');
  drawBubble(20, 14 - ((bPhase + 3) % 4), 'sm');
  drawBubble(53, 22 - ((bPhase + 2) % 5), 'md');
  drawBubble(57, 13 - ((bPhase + 5) % 4), 'sm');
}

/**
 * #4 SICK: Huddled Acorn Sprite wrapped in cozy blanket + forehead cooling fever patch
 * + glass thermometer + teary eyes + tiny steaming herbal tea mug on saucer! (NO bed/walls!)
 */
function drawSickScene(
  buf: PixelBuffer,
  gender: Gender,
  stage: GrowthStage,
  tick: number,
): void {
  const shiverX = tick % 10 < 2 ? (tick % 2 === 0 ? -1 : 1) : 0;
  const cx = 33 + shiverX;

  drawContactShadow(buf, 33, 56, 15, 3.8);
  drawContactShadow(buf, 58, 55, 7, 2.2);

  // Cute sitting feet peeking out beneath blanket
  buf.layer(PALETTE.outline, (sub) => {
    sub.ellipse(cx - 4, 54, 3, 2.3, PALETTE.bodyBase);
    sub.ellipse(cx + 4, 54, 3, 2.3, PALETTE.bodyShade);
  });

  // Cozy warm cream/peach blanket wrapped around shoulders & body
  buf.layer(PALETTE.outline, (sub) => {
    sub.polyFn(
      [
        [cx - 11, 35],
        [cx + 11, 35],
        [cx + 14, 52],
        [cx + 9, 55],
        [cx - 9, 55],
        [cx - 14, 52],
      ],
      (px, py) => {
        const dx = px - cx;
        // Soft blanket folds & drape lighting
        if (Math.abs(dx - 5) <= 1 && py > 40) return PALETTE.blanketDeep;
        if (Math.abs(dx + 6) <= 1 && py > 41) return PALETTE.blanketShade;
        if (dx < -2 && py < 46) return PALETTE.blanketHighlight;
        if (dx > 5 || py > 51) return PALETTE.blanketShade;
        return PALETTE.blanketBase;
      },
    );
    // Warm folded blanket collar around neck
    sub.ellipse(cx, 37, 10, 3.2, PALETTE.blanketHighlight);
    sub.rect(cx - 5, 39, 10, 2, PALETTE.blanketShade);
    // Little peek of bandana/outfit color at collar
    sub.rect(cx - 3, 38, 6, 3, gender === 'boy' ? PALETTE.rustBase : PALETTE.sageBase);
  });

  // Head above blanket
  buf.layer(PALETTE.outline, (sub) => {
    sub.ellipseFn(cx, 30, 10.5, 9, (_px, _py, nx, ny) => {
      const light = -nx * 0.45 - ny * 0.45;
      if (light > 0.3) return PALETTE.bodyHighlight;
      if (light < -0.25) return PALETTE.bodyShade;
      return PALETTE.bodyBase;
    });
  });

  // Teary sick face + white cooling fever patch + glass thermometer
  drawFace(buf, cx, 30, 'sick', {
    eyeSpacing: 4,
    feverPatch: true,
    thermometer: true,
    tearFrame: Math.floor(tick / 4),
  });

  // Acorn cap sitting slightly lower & cozy over head
  drawAcornCap(buf, cx, 21, 13.5, 8.2, { gender, stage });

  // Tiny ceramic herbal tea mug on saucer beside sprite!
  const mugX = 58;
  const mugY = 47;
  buf.layer(PALETTE.outline, (sub) => {
    // Saucer
    sub.ellipse(mugX, mugY + 7, 6.8, 2.4, PALETTE.woodBase);
    sub.ellipse(mugX, mugY + 6.5, 5.5, 1.6, PALETTE.woodLight);
    // Mug handle
    sub.ellipse(mugX + 5, mugY + 2, 2.6, 2.8, PALETTE.mugShade);
    sub.ellipse(mugX + 4.8, mugY + 2, 1.2, 1.4, PALETTE.mugLight);
    // Mug body
    sub.roundedRectFn(mugX - 4, mugY - 2, 9, 9, 2, (_px, _py, lx, ly) => {
      if (lx <= 2) return PALETTE.mugLight;
      if (lx >= 7 || ly >= 7) return PALETTE.mugShade;
      return PALETTE.mugBase;
    });
    // Warm herbal tea surface
    sub.ellipse(mugX, mugY - 1.5, 3.8, 1.4, PALETTE.teaGreen);
  });

  // Animated curling herbal tea steam wisps
  const st = Math.floor(tick / 3) % 4;
  for (let i = 0; i < 4; i++) {
    const sy = mugY - 5 - i * 2;
    const sx = mugX - 1 + ((i + st) % 2 === 0 ? 0 : 1);
    buf.px(sx, sy, PALETTE.steamWhite);
    buf.px(sx + 3, sy - 1, PALETTE.steamWhite);
  }
}

/**
 * #5 SLEEP: Curled horizontally on cream pillow under warm autumn patchwork quilt
 * + glowing mini brass oil lamp + floating crisp Zzz! (NO dark bedroom box!)
 */
function drawSleepScene(
  buf: PixelBuffer,
  gender: Gender,
  stage: GrowthStage,
  tick: number,
): void {
  const breath = Math.floor(tick / 6) % 2;
  const flicker = tick % 4;

  // Shadows
  drawContactShadow(buf, 34, 54, 24, 5);
  drawContactShadow(buf, 62, 54, 7.5, 2.8);

  // Soft warm translucent aura glow behind brass oil lamp!
  const lampX = 62;
  const lampFlameY = 41;
  buf.ellipse(lampX, lampFlameY, 13 + (flicker % 2), 13 + (flicker % 2), PALETTE.lampGlowOuter);
  buf.ellipse(lampX, lampFlameY, 8, 8, PALETTE.lampGlowInner);

  // Plump cream pillow on center-right
  buf.layer(PALETTE.outline, (sub) => {
    sub.polyFn(
      [
        [36, 40],
        [49, 39],
        [54, 46],
        [48, 52],
        [36, 49],
      ],
      (px, py) => (py > 47 || px > 49 ? PALETTE.pillowShade : PALETTE.pillowWhite),
    );
  });

  // Sleeping Acorn Sprite head resting sideways on pillow
  const headX = 41;
  const headY = 41;
  buf.layer(PALETTE.outline, (sub) => {
    sub.ellipseFn(headX, headY, 8.8, 8.2, (_px, _py, nx, ny) => {
      const light = -nx * 0.4 - ny * 0.45;
      if (light > 0.3) return PALETTE.bodyHighlight;
      if (light < -0.2) return PALETTE.bodyShade;
      return PALETTE.bodyBase;
    });
  });
  drawFace(buf, headX + 1, headY + 1, 'sleep', { eyeSpacing: 3 });

  // Acorn cap snug on sleeping head (angled slightly cozy)
  drawAcornCap(buf, headX + 2, headY - 7, 10.5, 6.8, { gender, stage, compact: true });

  // Cozy warm autumn patchwork quilt covering body (gently breathes!)
  buf.layer(PALETTE.outline, (sub) => {
    sub.polyFn(
      [
        [13, 47],
        [27, 36 - breath],
        [39, 41 - breath],
        [44, 48],
        [33, 55],
        [17, 54],
      ],
      (px, py) => {
        // Patchwork square grid!
        const qx = Math.floor((px + py * 0.5) / 6);
        const qy = Math.floor((py - px * 0.35 + 40) / 6);
        const idx = posMod(qx * 3 + qy * 5, 5);
        // Subtle fold seam lines
        if (posMod(Math.round(px + py * 0.5), 6) === 0 || posMod(Math.round(py - px * 0.35 + 40), 6) === 0) {
          return PALETTE.outlineSoft;
        }
        if (idx === 0) return PALETTE.quiltOrange;
        if (idx === 1) return PALETTE.quiltYellow;
        if (idx === 2) return PALETTE.quiltCream;
        if (idx === 3) return PALETTE.quiltRust;
        return PALETTE.quiltSage;
      },
    );
  });

  // Mini glowing brass oil lamp standing beside pillow
  buf.layer(PALETTE.outline, (sub) => {
    // Brass base
    sub.ellipse(lampX, 52, 6, 2.6, PALETTE.brassShade);
    sub.ellipse(lampX, 50.5, 5.2, 2.2, PALETTE.brassBase);
    sub.rect(lampX - 4, 48, 9, 2, PALETTE.brassHighlight);
    // Side brass handle loop
    sub.line(lampX + 5, 42, lampX + 8, 45, PALETTE.brassBase);
    sub.line(lampX + 8, 45, lampX + 7, 50, PALETTE.brassShade);
    sub.line(lampX + 7, 50, lampX + 5, 51, PALETTE.brassShade);
    // Glass chimney filled with warm light
    sub.roundedRect(lampX - 4, 37, 9, 11, 3, PALETTE.parchmentLight);
    sub.rect(lampX - 3, 38, 7, 9, PALETTE.windowGlow);
    // Flickering golden flame inside chimney
    const flameH = flicker % 2 === 0 ? 5 : 6;
    sub.ellipse(lampX, 44 - Math.floor(flameH / 2), 2.3, flameH * 0.55, PALETTE.lampFlameOuter);
    sub.ellipse(lampX, 43.5, 1.5, 2.2, PALETTE.lampFlameMid);
    sub.px(lampX, 43, PALETTE.lampFlameCore);
    // Brass cap & chimney top ring
    sub.rect(lampX - 4, 35, 9, 2, PALETTE.brassBase);
    sub.rect(lampX - 2, 32, 5, 3, PALETTE.brassHighlight);
    sub.px(lampX, 31, PALETTE.brassShade);
  });

  // Floating crisp pixel Zzz with warm cream edge so it reads clearly on dark wallpapers too!
  const zFloat = Math.floor(tick / 4) % 4;
  buf.layer(PALETTE.parchmentLight, (sub) => {
    sub.stamp(GLYPH_Z_SMALL, 52, 23 - zFloat, { z: PALETTE.zzzInk });
    sub.stamp(GLYPH_Z_BIG, 57, 15 - zFloat, { z: PALETTE.zzzInk });
  });
}

/**
 * #6 STUDY: Compact wooden oak desk + Acorn Sprite writing in open parchment book
 * with white feather quill + flickering lit candle!
 */
function drawStudyScene(
  buf: PixelBuffer,
  gender: Gender,
  stage: GrowthStage,
  tick: number,
): void {
  const cx = 44;
  const writePhase = Math.floor(tick / 3) % 2;

  drawContactShadow(buf, 40, 57, 27, 4.5);

  // Soft warm glow around candle on left corner of desk
  buf.ellipse(21, 32, 8 + (tick % 2), 8 + (tick % 2), PALETTE.lampGlowInner);

  // Wooden chair back behind sprite
  buf.layer(PALETTE.outline, (sub) => {
    sub.roundedRect(cx + 3, 29, 10, 14, 1, PALETTE.woodBase);
    sub.rect(cx + 4, 30, 8, 2, PALETTE.woodLight);
  });

  // Sprite seated behind desk (raised so full cute face, eyes, cheeks & scarf sit cleanly above book!)
  drawAcornCharacter(buf, cx, 46, {
    gender,
    stage,
    expression: 'study',
    armPose: 'holding',
    legPose: 'sit',
    showSatchel: false,
  });

  // Compact oak wooden study desk (perspective top + apron + 4 legs)
  buf.layer(PALETTE.outline, (sub) => {
    // Back legs
    sub.rect(18, 46, 3, 9, PALETTE.woodDark);
    sub.rect(59, 46, 3, 9, PALETTE.woodDark);
    // Front legs
    sub.rect(15, 45, 3, 12, PALETTE.woodShade);
    sub.rect(62, 45, 3, 12, PALETTE.woodShade);
    // Desk front apron
    sub.rect(16, 44, 48, 5, PALETTE.woodBase);
    sub.rect(16, 48, 48, 1, PALETTE.woodDark);
    // Perspective tabletop
    sub.polyFn(
      [
        [18, 37],
        [62, 37],
        [66, 44],
        [14, 44],
      ],
      (px, py) => {
        if (py === 37) return PALETTE.woodHighlight;
        if (posMod(py, 3) === 0 && posMod(px, 7) < 3) return PALETTE.woodBase;
        return PALETTE.woodLight;
      },
    );
  });

  // Open cream parchment book on center of desk
  buf.layer(PALETTE.outline, (sub) => {
    sub.poly(
      [
        [30, 38],
        [43, 39],
        [41, 44],
        [27, 43],
      ],
      PALETTE.parchmentLight,
    );
    sub.poly(
      [
        [43, 39],
        [56, 38],
        [58, 43],
        [44, 44],
      ],
      PALETTE.parchmentBase,
    );
    // Center book spine crease
    sub.line(43, 39, 43, 44, PALETTE.woodBase);
    // Tiny written ink lines
    sub.line(31, 40, 39, 40, PALETTE.inkLine);
    sub.line(30, 42, 38, 42, PALETTE.inkLine);
    sub.line(46, 40, 53, 40, PALETTE.inkLine);
    sub.line(47, 42, 54, 42, PALETTE.inkLine);
  });

  // White feather quill gently writing on book!
  const qx = 34 + writePhase;
  const qy = 28 + writePhase;
  buf.layer(PALETTE.outline, (sub) => {
    sub.line(qx, qy, qx + 5, qy + 11, PALETTE.featherLight);
    sub.line(qx + 1, qy, qx + 5, qy + 9, PALETTE.daisyWhite);
    sub.line(qx + 2, qy + 2, qx + 4, qy + 6, PALETTE.featherMid);
  });

  // Lit wax candle in tiny brass holder on left corner of desk
  buf.layer(PALETTE.outline, (sub) => {
    sub.ellipse(21, 41, 4, 1.6, PALETTE.brassBase);
    sub.rect(20, 34, 3, 7, PALETTE.candleWax);
    sub.rect(22, 35, 1, 6, PALETTE.candleShade);
    // Flickering candle flame
    sub.ellipse(21, 31 - (tick % 2), 1.6, 2.6, PALETTE.lampFlameOuter);
    sub.px(21, 31, PALETTE.lampFlameMid);
    sub.px(21, 32, PALETTE.lampFlameCore);
  });
}

/**
 * #7 CLINIC: Compact transparent cutout village clinic recovery scene
 * (resting wrapped sprite + sage/white clinic cross banner + herb bottle — prompts user to rescue!).
 */
function drawClinicScene(
  buf: PixelBuffer,
  gender: Gender,
  stage: GrowthStage,
  tick: number,
): void {
  drawSickScene(buf, gender, stage, tick);

  // Floating crisp clinic cross signboard badge in top-right corner of cutout
  buf.layer(PALETTE.outline, (sub) => {
    sub.roundedRect(53, 12, 17, 15, 2, PALETTE.clinicWhite);
    sub.rect(54, 13, 15, 3, PALETTE.clinicSage);
    // Red clinic cross emblem
    sub.rect(60, 18, 3, 7, PALETTE.clinicCross);
    sub.rect(58, 20, 7, 3, PALETTE.clinicCross);
  });
}

/**
 * #8 RUNAWAY: Compact transparent cutout wooden signpost + folded goodbye parchment note
 * weighted by a tiny pebble + fading footprints + fluttering leaf!
 */
function drawRunawayScene(buf: PixelBuffer, tick: number): void {
  drawContactShadow(buf, 40, 54, 20, 4);

  // Mini rustic wooden signpost on left
  buf.layer(PALETTE.outline, (sub) => {
    sub.rect(24, 28, 4, 25, PALETTE.woodShade);
    sub.rect(25, 28, 2, 25, PALETTE.woodBase);
    // Pointing arrow board
    sub.poly(
      [
        [18, 30],
        [37, 30],
        [41, 33],
        [37, 36],
        [18, 36],
      ],
      PALETTE.woodLight,
    );
    sub.line(21, 33, 35, 33, PALETTE.woodDark);
  });

  // Folded cream goodbye note on ground weighted by pebble
  buf.layer(PALETTE.outline, (sub) => {
    sub.poly(
      [
        [36, 44],
        [52, 43],
        [55, 52],
        [38, 54],
      ],
      PALETTE.parchmentLight,
    );
    sub.line(40, 46, 49, 46, PALETTE.inkLine);
    sub.line(41, 49, 50, 49, PALETTE.inkLine);
    // Small stone holding note down
    sub.ellipse(48, 43, 3, 2, PALETTE.stoneBase);
    sub.px(47, 42, PALETTE.stoneLight);
  });

  // Cute tiny pawprints fading right + drifting green oak leaf
  buf.ellipse(59, 52, 2.2, 1.5, PALETTE.contactShadow);
  buf.ellipse(65, 50, 2.0, 1.3, PALETTE.contactShadowSoft);

  const leafX = 50 + Math.round(Math.sin(tick * 0.4) * 5);
  const leafY = 22 + (tick % 8);
  buf.layer(PALETTE.outline, (sub) => {
    sub.stamp(
      ['.hh.', 'hbbh', '.ss.'],
      leafX,
      leafY,
      {
        h: PALETTE.leafHighlight,
        b: PALETTE.leafBase,
        s: PALETTE.leafShade,
      },
    );
  });
}

/**
 * Renders the complete 80×64 transparent-cutout Desktop Pet PixelBuffer for any
 * gender, growth stage, and desktop activity. ZERO room/sky/grass background boxes!
 */
export function renderDesktopPetBuffer(opts: DesktopPetRenderOptions): PixelBuffer {
  const buf = new PixelBuffer(PET_LOGICAL_WIDTH, PET_LOGICAL_HEIGHT);
  const {
    gender,
    stage,
    activity,
    tick,
    eggWarmth = 0,
    facing = 'right',
    walkOffsetX = 0,
    isWalking = false,
    blinking = false,
    petHeartBurst = 0,
  } = opts;

  // Stage 1: Acorn Egg in woven straw nest
  if (stage === 'egg') {
    drawAcornEggScene(buf, tick, eggWarmth, activity, petHeartBurst);
    return buf;
  }

  // Activity-specific transparent cutout scenes
  if (activity === 'eating') {
    drawEatingScene(buf, gender, stage, tick);
    return buf;
  }

  if (activity === 'bath') {
    drawBathScene(buf, gender, stage, tick);
    return buf;
  }

  if (activity === 'sick') {
    drawSickScene(buf, gender, stage, tick);
    return buf;
  }

  if (activity === 'sleep') {
    drawSleepScene(buf, gender, stage, tick);
    return buf;
  }

  if (activity === 'study') {
    drawStudyScene(buf, gender, stage, tick);
    return buf;
  }

  if (activity === 'clinic') {
    drawClinicScene(buf, gender, stage, tick);
    return buf;
  }

  if (activity === 'runaway') {
    drawRunawayScene(buf, tick);
    return buf;
  }

  // #1 HAPPY joyful jump with hearts!
  if (activity === 'happy') {
    const cx = 40;
    const jumpArc = Math.abs(Math.sin(tick * 0.55));
    const jumpY = -Math.round(jumpArc * 5);
    drawContactShadow(buf, cx, 56, 11 - jumpArc * 2, 3);
    drawAcornCharacter(buf, cx, 55 + jumpY, {
      gender,
      stage,
      expression: 'happy',
      armPose: 'raised',
      legPose: 'jump',
    });

    const floatA = Math.round(Math.sin(tick * 0.45) * 2);
    const floatB = Math.round(Math.cos(tick * 0.45) * 2);
    drawHeart(buf, cx - 23, 26 + floatA, true);
    drawHeart(buf, cx + 17, 17 + floatB, false);
    drawSparkle(buf, cx - 19, 15 - floatA, true);
    drawSparkle(buf, cx + 21, 33 + floatA, true);
    return buf;
  }

  // Default: IDLE (gentle breathing bob, natural blink, optional playful patrol waddle, petting heart burst)
  const cx = Math.max(22, Math.min(58, Math.round(40 + walkOffsetX)));
  const walkStep = isWalking ? Math.floor(tick / 2) % 4 : 0;
  const breathY = isWalking ? (walkStep % 2 === 1 ? -1 : 0) : Math.floor(tick / 6) % 2 === 0 ? 0 : -1;
  const legPose = !isWalking
    ? 'stand'
    : walkStep === 1
      ? 'walkL'
      : walkStep === 3
        ? 'walkR'
        : 'stand';
  const expression: FaceExpression =
    petHeartBurst > 0 ? 'happy' : blinking ? 'blink' : 'normal';

  drawContactShadow(buf, cx, 56, stage === 'baby' ? 10 : 12, 3.2);
  drawAcornCharacter(buf, cx, 55, {
    gender,
    stage,
    expression,
    armPose: petHeartBurst > 0 ? 'raised' : isWalking ? 'walk' : 'idle',
    legPose,
    facingLeft: facing === 'left',
    bobY: breathY,
  });

  if (petHeartBurst > 0) {
    const rise = Math.min(8, Math.round((1 - petHeartBurst) * 10));
    drawHeart(buf, cx - 18, 22 - rise, true);
    drawHeart(buf, cx + 13, 18 - rise, false);
    drawSparkle(buf, cx - 12, 12 - Math.floor(rise / 2), true);
  }

  return buf;
}

/**
 * Generates a crisp 32×32 walkable Acorn Sprite for Phaser 3 Homestead
 * supporting all 4 directions (`down`, `up`, `left`, `right`),
 * 3 animation frames (`0` idle, `1` walk step A, `2` walk step B),
 * both genders (`boy`, `girl`), and all 4 stages (`egg`, `baby`, `youth`, `adult`).
 */
export function renderWalkableAcornBuffer(
  gender: Gender,
  stage: GrowthStage,
  dir: PetDirection,
  frame: 0 | 1 | 2,
): PixelBuffer {
  const buf = new PixelBuffer(32, 32);
  const cx = 16;
  const stepBob = frame === 0 ? 0 : -1;

  // Compact contact shadow
  drawContactShadow(buf, cx, 29, 7, 2);

  // Stage 1 Egg (rolls/bounces cutely around homestead so player can explore even on Day 1!)
  if (stage === 'egg') {
    const tilt = frame === 1 ? -1 : frame === 2 ? 1 : 0;
    const ec = cx + tilt;
    buf.layer(PALETTE.outline, (sub) => {
      sub.ellipseFn(ec, 21 + stepBob, 6, 7.2, (_px, _py, nx, ny) => {
        if (nx < -0.1 && ny < -0.1) return PALETTE.eggHighlight;
        if (nx > 0.35 || ny > 0.4) return PALETTE.eggShade;
        return PALETTE.eggBase;
      });
      sub.line(ec + 1, 21 + stepBob, ec + 3, 19 + stepBob, PALETTE.eggCrack);
    });
    drawAcornCap(buf, ec, 14 + stepBob, 7.2, 4.8, { gender, stage: 'egg', compact: true });
    return buf;
  }

  const isBaby = stage === 'baby';
  const isAdult = stage === 'adult';
  const isBoy = gender === 'boy';
  const isSide = dir === 'left' || dir === 'right';
  const flipX = dir === 'left';

  const charBuf = new PixelBuffer(32, 32);
  const bodyRx = isSide ? (isBaby ? 5.2 : 5.8) : isBaby ? 5.8 : isAdult ? 6.8 : 6.2;
  const bodyRy = isBaby ? 6.2 : isAdult ? 7.8 : 7.0;
  const bodyCy = 29 - bodyRy - 2 + stepBob;
  const capCy = bodyCy - bodyRy + 1;
  const capRx = isSide ? (isBaby ? 7.2 : 7.8) : isBaby ? 7.8 : isAdult ? 8.8 : 8.2;
  const capRy = isBaby ? 5.0 : 5.4;

  // 1. Feet / Boots
  charBuf.layer(PALETTE.outline, (sub) => {
    const footCol = isAdult && isBoy ? PALETTE.leatherBase : PALETTE.bodyBase;
    const footShade = isAdult && isBoy ? PALETTE.leatherDark : PALETTE.bodyShade;
    const lOff = frame === 1 ? -1 : frame === 2 ? 1 : 0;
    const rOff = -lOff;
    if (isSide) {
      sub.ellipse(cx - 1 + lOff * 2, 28, 2.2, 1.8, footShade);
      sub.ellipse(cx + 1 + rOff * 2, 28, 2.4, 1.8, footCol);
    } else {
      sub.ellipse(cx - 3, 28 + lOff, 2.1, 1.7, footCol);
      sub.ellipse(cx + 3, 28 + rOff, 2.1, 1.7, footCol);
    }
  });

  // 2. Body + Stage/Gender Outfit
  charBuf.layer(PALETTE.outline, (sub) => {
    const neckY = Math.round(bodyCy + 1);
    sub.ellipseFn(cx, bodyCy, bodyRx, bodyRy, (px, py, nx, ny) => {
      let col: string = nx < -0.15 && ny < -0.15 ? PALETTE.bodyHighlight : nx > 0.35 || ny > 0.55 ? PALETTE.bodyShade : PALETTE.bodyBase;
      if (!isBaby && py >= neckY + 1) {
        if (isBoy) {
          if (py >= neckY + 3 || Math.abs(px - cx) <= 3) {
            return ny > 0.45 ? PALETTE.denimShade : nx < -0.1 ? PALETTE.denimHighlight : PALETTE.denimBase;
          }
        } else {
          if (py >= neckY + 2 && Math.abs(px - cx) <= bodyRx - 1) {
            return ny > 0.45 ? PALETTE.sageShade : nx < -0.1 ? PALETTE.sageHighlight : PALETTE.sageBase;
          }
        }
      }
      return col;
    });

    // Neckerchief band
    const bandCol = isBaby
      ? isBoy
        ? PALETTE.babyBlueBase
        : PALETTE.sageBase
      : isBoy
        ? PALETTE.rustBase
        : PALETTE.sageBase;
    sub.rect(cx - Math.floor(bodyRx - 1), neckY, Math.floor((bodyRx - 1) * 2) + 1, 2, bandCol);
    if (dir === 'up') {
      // Cute bandana knot / bow on back!
      sub.rect(cx - 1, neckY + 1, 3, 2, isBoy ? PALETTE.rustShade : PALETTE.sageDark);
    } else if (!isBaby && isBoy) {
      sub.px(cx - 3, neckY + 2, PALETTE.brassHighlight);
      sub.px(cx + 3, neckY + 2, PALETTE.brassHighlight);
    }
    if (isAdult) {
      // Tiny satchel pixel accent on side/hip
      const sx = isSide ? cx - 2 : cx + 3;
      sub.rect(sx, neckY + 3, 3, 3, PALETTE.leatherBase);
      sub.px(sx + 1, neckY + 4, PALETTE.brassHighlight);
    }
  });

  // 3. Face (only on down / left / right; up shows clean back of head!)
  if (dir === 'down') {
    const ey = Math.round(bodyCy - 2);
    charBuf.rect(cx - 4, ey, 2, 2, PALETTE.eye);
    charBuf.px(cx - 4, ey, PALETTE.eyeShine);
    charBuf.rect(cx + 2, ey, 2, 2, PALETTE.eye);
    charBuf.px(cx + 2, ey, PALETTE.eyeShine);
    charBuf.rect(cx - 5, ey + 2, 2, 1, PALETTE.cheek);
    charBuf.rect(cx + 3, ey + 2, 2, 1, PALETTE.cheek);
    charBuf.px(cx, ey + 2, PALETTE.eye);
  } else if (isSide) {
    // Facing right (mirrored for left)
    const ey = Math.round(bodyCy - 2);
    charBuf.rect(cx + 2, ey, 2, 2, PALETTE.eye);
    charBuf.px(cx + 2, ey, PALETTE.eyeShine);
    charBuf.rect(cx + 1, ey + 2, 2, 1, PALETTE.cheek);
  }

  // 4. Acorn Cap
  drawAcornCap(charBuf, cx, capCy, capRx, capRy, {
    gender,
    stage: dir === 'up' && isAdult && isBoy ? 'youth' : stage, // Hide front goggles when facing away (back strap shown!)
    compact: true,
  });
  if (dir === 'up' && isAdult && isBoy) {
    // Leather goggle strap across back of acorn cap
    charBuf.rect(cx - Math.floor(capRx), Math.round(capCy - 1), Math.floor(capRx * 2) + 1, 2, PALETTE.leatherDark);
  }

  buf.blit(charBuf, 0, 0, flipX);
  return buf;
}

/**
 * Generates a crisp 32×32 close-up portrait of the Acorn Sprite for HUD & quick-menu badges.
 */
export function renderPortraitBuffer(gender: Gender, stage: GrowthStage): PixelBuffer {
  const buf = new PixelBuffer(32, 32);

  if (stage === 'egg') {
    buf.layer(PALETTE.outline, (sub) => {
      sub.ellipseFn(16, 20, 7, 8.5, (_px, _py, nx, ny) =>
        nx < -0.1 && ny < -0.1 ? PALETTE.eggHighlight : ny > 0.4 ? PALETTE.eggShade : PALETTE.eggBase,
      );
      sub.line(17, 20, 20, 18, PALETTE.eggCrack);
    });
    drawAcornCap(buf, 16, 12, 8.5, 5.5, { gender, stage: 'egg', compact: true });
    drawSparkle(buf, 5, 7, true);
    drawSparkle(buf, 24, 9, true);
    return buf;
  }

  // Close-up head + shoulders
  const isBoy = gender === 'boy';
  buf.layer(PALETTE.outline, (sub) => {
    sub.ellipseFn(16, 22, 9.5, 9, (_px, _py, nx, ny) =>
      nx < -0.15 && ny < -0.15
        ? PALETTE.bodyHighlight
        : nx > 0.35 || ny > 0.55
          ? PALETTE.bodyShade
          : PALETTE.bodyBase,
    );
    const bandCol = stage === 'baby'
      ? isBoy
        ? PALETTE.babyBlueBase
        : PALETTE.sageBase
      : isBoy
        ? PALETTE.rustBase
        : PALETTE.sageBase;
    sub.rect(9, 27, 14, 4, bandCol);
  });

  drawFace(buf, 16, 21, 'normal', { eyeSpacing: 4 });
  drawAcornCap(buf, 16, 13, 11.2, 6.8, { gender, stage, compact: true });
  return buf;
}
