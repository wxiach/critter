import type { CropId, ItemId } from '../core/types';
import { PALETTE } from './palette';
import { PixelBuffer, posMod } from './pixelBuffer';

export const TILE_SIZE = 32;

function hash2d(x: number, y: number, seed: number): number {
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return (n ^ (n >>> 16)) >>> 0;
}

export function renderGrassTile(variant: 0 | 1 | 2): PixelBuffer {
  const buf = new PixelBuffer(TILE_SIZE, TILE_SIZE);
  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const h = hash2d(x, y, 17 + variant * 31) % 100;
      let col: string = PALETTE.grassBase;
      if (h < 14) col = PALETTE.grassLight;
      else if (h < 28) col = PALETTE.grassMid;
      else if (h < 34) col = PALETTE.grassShade;
      buf.px(x, y, col);
    }
  }

  // Hand-placed cozy grass tufts & subtle clover
  const tufts: ReadonlyArray<readonly [number, number]> =
    variant === 0
      ? [
          [6, 9],
          [22, 18],
          [11, 26],
        ]
      : variant === 1
        ? [
            [15, 7],
            [5, 22],
            [25, 25],
          ]
        : [
            [8, 14],
            [21, 9],
            [17, 25],
          ];

  for (const [tx, ty] of tufts) {
    buf.px(tx, ty, PALETTE.grassShade);
    buf.px(tx + 1, ty, PALETTE.grassShade);
    buf.px(tx - 1, ty - 1, PALETTE.grassLight);
    buf.px(tx + 1, ty - 1, PALETTE.grassLight);
    buf.px(tx + 2, ty - 1, PALETTE.grassMid);
  }

  if (variant === 2) {
    // Tiny cute white clover fleck
    buf.px(25, 21, PALETTE.daisyWhite);
    buf.px(26, 21, PALETTE.daisyCenter);
    buf.px(25, 22, PALETTE.grassDark);
  }
  return buf;
}

export function renderPathTile(variant: 0 | 1): PixelBuffer {
  const buf = new PixelBuffer(TILE_SIZE, TILE_SIZE);
  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const h = hash2d(x, y, 91 + variant * 13) % 100;
      let col: string = PALETTE.pathBase;
      if (h < 18) col = PALETTE.pathLight;
      else if (h < 36) col = PALETTE.pathShade;
      buf.px(x, y, col);
    }
  }
  // Tiny warm pebbles
  const pebbles: ReadonlyArray<readonly [number, number]> =
    variant === 0
      ? [
          [7, 8],
          [22, 14],
          [13, 25],
        ]
      : [
          [19, 7],
          [9, 19],
          [24, 24],
        ];
  for (const [px, py] of pebbles) {
    buf.rect(px, py, 2, 2, PALETTE.pathPebble);
    buf.px(px, py, PALETTE.pathLight);
  }
  return buf;
}

export function renderSoilTile(state: 'untilled' | 'tilled' | 'watered'): PixelBuffer {
  const buf = new PixelBuffer(TILE_SIZE, TILE_SIZE);
  // Subtle grassy outer rim so farm plots nestle organically into the meadow!
  buf.rect(0, 0, TILE_SIZE, TILE_SIZE, PALETTE.grassMid);
  buf.roundedRect(1, 1, 30, 30, 4, PALETTE.outlineSoft);

  if (state === 'untilled') {
    buf.roundedRectFn(2, 2, 28, 28, 3, (px, py) => {
      const h = hash2d(px, py, 44) % 100;
      if (h < 16) return PALETTE.soilUntilledLight;
      if (h < 34) return PALETTE.soilUntilledShade;
      return PALETTE.soilUntilledBase;
    });
    return buf;
  }

  const light = state === 'watered' ? PALETTE.soilWateredLight : PALETTE.soilTilledLight;
  const base = state === 'watered' ? PALETTE.soilWateredBase : PALETTE.soilTilledBase;
  const groove = state === 'watered' ? PALETTE.soilWateredGroove : PALETTE.soilTilledGroove;

  buf.roundedRectFn(2, 2, 28, 28, 3, (px, py, _lx, ly) => {
    const furrow = posMod(ly, 7);
    if (furrow === 0 || furrow === 6) return groove;
    if (furrow === 1 || furrow === 2) {
      return hash2d(px, py, 73) % 5 === 0 ? base : light;
    }
    return hash2d(px, py, 73) % 6 === 0 ? groove : base;
  });

  if (state === 'watered') {
    // Crisp moist highlight droplets along ridges
    buf.px(7, 4, PALETTE.waterBase);
    buf.px(21, 11, PALETTE.waterBase);
    buf.px(11, 18, PALETTE.waterBase);
    buf.px(24, 25, PALETTE.waterBase);
  }

  return buf;
}

export function renderFertilizedOverlay(): PixelBuffer {
  const buf = new PixelBuffer(TILE_SIZE, TILE_SIZE);
  const spots: ReadonlyArray<readonly [number, number]> = [
    [6, 6],
    [24, 9],
    [12, 22],
    [23, 24],
    [17, 13],
  ];
  for (const [x, y] of spots) {
    buf.px(x, y, PALETTE.sparkleWhite);
    buf.px(x - 1, y, PALETTE.sparkleGold);
    buf.px(x + 1, y, PALETTE.sparkleGold);
    buf.px(x, y - 1, PALETTE.sparkleGold);
    buf.px(x, y + 1, PALETTE.sparkleGold);
  }
  return buf;
}

export function renderWaterTile(variant: 0 | 1): PixelBuffer {
  const buf = new PixelBuffer(TILE_SIZE, TILE_SIZE);
  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const wave = posMod(x + y * 2 + variant * 6, 12);
      if (wave < 2) buf.px(x, y, PALETTE.pondLight);
      else if (wave > 9) buf.px(x, y, PALETTE.pondDeep);
      else buf.px(x, y, PALETTE.pondBase);
    }
  }
  const ox = variant === 0 ? 0 : 6;
  buf.rect((5 + ox) % 24, 8, 6, 1, PALETTE.pondHighlight);
  buf.rect((16 + ox) % 24, 20, 7, 1, PALETTE.pondHighlight);
  buf.rect((10 + ox) % 24, 26, 4, 1, PALETTE.pondHighlight);
  return buf;
}

/**
 * Renders 4-stage crisp pixel crops (0 = sprout, 1 = shoots, 2 = budding, 3 = ripe harvestable!)
 */
export function renderCropSprite(cropId: CropId, stage: 0 | 1 | 2 | 3): PixelBuffer {
  const buf = new PixelBuffer(TILE_SIZE, TILE_SIZE);
  const cx = 16;

  if (stage === 0) {
    // Stage 0: Cute tiny newly-planted seeds + twin baby sprouts
    buf.layer(PALETTE.outline, (sub) => {
      sub.ellipse(11, 22, 2, 1.4, PALETTE.strawBase);
      sub.ellipse(21, 20, 2, 1.4, PALETTE.strawBase);
      sub.rect(cx, 20, 1, 5, PALETTE.leafShade);
      sub.ellipse(cx - 2, 19, 2.2, 1.4, PALETTE.leafHighlight);
      sub.ellipse(cx + 2, 19, 2.2, 1.4, PALETTE.leafBase);
    });
    return buf;
  }

  if (stage === 1) {
    // Stage 1: Perky young leafy shoots
    buf.layer(PALETTE.outline, (sub) => {
      sub.rect(cx - 1, 18, 2, 8, PALETTE.leafShade);
      sub.ellipse(cx - 5, 17, 4.2, 2.6, PALETTE.leafBase);
      sub.ellipse(cx - 5, 16, 3.0, 1.5, PALETTE.leafHighlight);
      sub.ellipse(cx + 5, 17, 4.2, 2.6, PALETTE.leafBase);
      sub.ellipse(cx + 5, 16, 3.0, 1.5, PALETTE.leafHighlight);
      sub.ellipse(cx, 14, 3.0, 3.2, PALETTE.leafHighlight);
    });
    return buf;
  }

  if (stage === 2) {
    // Stage 2: Lush growing plant with crop-specific buds!
    buf.layer(PALETTE.outline, (sub) => {
      sub.ellipse(cx - 6, 18, 5, 3.5, PALETTE.leafShade);
      sub.ellipse(cx + 6, 18, 5, 3.5, PALETTE.leafShade);
      sub.ellipse(cx - 4, 15, 5, 4, PALETTE.leafBase);
      sub.ellipse(cx + 4, 15, 5, 4, PALETTE.leafBase);
      sub.ellipse(cx, 13, 4.5, 4, PALETTE.leafHighlight);

      if (cropId === 'radish') {
        sub.ellipse(cx, 23, 3.6, 2.8, PALETTE.radishPink);
      } else if (cropId === 'lettuce') {
        sub.ellipse(cx, 20, 6, 5, PALETTE.lettuceBase);
        sub.ellipse(cx - 1, 18, 4, 3, PALETTE.lettuceLight);
      } else if (cropId === 'strawberry') {
        // Tiny white strawberry blossoms!
        sub.rect(cx - 6, 16, 3, 3, PALETTE.daisyWhite);
        sub.px(cx - 5, 17, PALETTE.daisyCenter);
        sub.rect(cx + 4, 17, 3, 3, PALETTE.daisyWhite);
        sub.px(cx + 5, 18, PALETTE.daisyCenter);
      } else if (cropId === 'pumpkin') {
        sub.ellipse(cx, 21, 5, 4, PALETTE.leafBase);
        sub.ellipse(cx + 2, 16, 2.5, 2.5, PALETTE.pumpkinHighlight);
      }
    });
    return buf;
  }

  // Stage 3: Ripe, plump, unmistakable harvest-ready crop!
  buf.layer(PALETTE.outline, (sub) => {
    if (cropId === 'radish') {
      // Lush leafy crown
      sub.ellipse(cx - 5, 11, 4.5, 3, PALETTE.leafBase);
      sub.ellipse(cx + 5, 11, 4.5, 3, PALETTE.leafBase);
      sub.ellipse(cx, 9, 4, 4, PALETTE.leafHighlight);
      sub.rect(cx - 1, 12, 2, 4, PALETTE.leafShade);
      // Plump ruby-red & white-tipped radish peeking out!
      sub.ellipseFn(cx, 21, 6.8, 6.2, (_px, _py, nx, ny) => {
        if (ny > 0.48) return PALETTE.radishWhite;
        if (nx < -0.15 && ny < 0) return PALETTE.radishPink;
        return PALETTE.radishRed;
      });
      sub.px(cx - 3, 18, PALETTE.eyeShine);
    } else if (cropId === 'lettuce') {
      // Lush ruffled crisp pastoral lettuce head!
      sub.ellipse(cx, 19, 10, 8.5, PALETTE.lettuceShade);
      sub.ellipse(cx - 4, 17, 6.5, 5.5, PALETTE.lettuceBase);
      sub.ellipse(cx + 4, 17, 6.5, 5.5, PALETTE.lettuceBase);
      sub.ellipse(cx, 15, 7, 5.5, PALETTE.lettuceLight);
      sub.ellipse(cx - 1, 18, 4.5, 3.8, PALETTE.lettuceBase);
      sub.ellipse(cx, 16, 3.2, 2.4, PALETTE.daisyWhite);
    } else if (cropId === 'strawberry') {
      // Lush bush bursting with 3 plump ruby strawberries!
      sub.ellipse(cx, 16, 10, 7.5, PALETTE.leafShade);
      sub.ellipse(cx - 3, 14, 7, 5.5, PALETTE.leafBase);
      sub.ellipse(cx + 4, 14, 6.5, 5.2, PALETTE.leafHighlight);

      const berries: ReadonlyArray<readonly [number, number]> = [
        [cx - 5, 20],
        [cx + 5, 20],
        [cx, 23],
      ];
      for (const [bx, by] of berries) {
        sub.ellipse(bx, by, 3.5, 4, PALETTE.strawberryRed);
        sub.px(bx - 1, by - 1, PALETTE.berryShine);
        sub.px(bx + 1, by + 1, PALETTE.strawberrySeed);
        sub.px(bx - 1, by + 2, PALETTE.strawberrySeed);
        sub.rect(bx - 1, by - 4, 3, 1, PALETTE.leafHighlight);
      }
    } else {
      // Huge plump ribbed golden-orange pumpkin!
      sub.ellipse(cx - 7, 13, 5, 3, PALETTE.leafBase);
      sub.ellipse(cx + 7, 14, 4.5, 2.8, PALETTE.leafHighlight);
      sub.rect(cx - 1, 9, 3, 5, PALETTE.stemBase);
      sub.px(cx + 2, 9, PALETTE.leafBase);
      sub.ellipseFn(cx, 20, 10.5, 7.8, (px, _py, nx, ny) => {
        // Distinct pumpkin ribs!
        if (Math.abs(px - (cx - 4)) === 0 || Math.abs(px - (cx + 4)) === 0) {
          return PALETTE.pumpkinShade;
        }
        if (nx < -0.15 && ny < 0) return PALETTE.pumpkinHighlight;
        if (ny > 0.45 || nx > 0.55) return PALETTE.pumpkinShade;
        return PALETTE.pumpkinBase;
      });
      sub.rect(cx - 6, 16, 2, 2, PALETTE.sparkleWhite);
    }
  });
  return buf;
}

/**
 * Cozy 16-bit Oak & Terracotta Homestead Cottage (128×112)
 */
export function renderCottageSprite(): PixelBuffer {
  const buf = new PixelBuffer(128, 112);

  // Soft ground shadow
  buf.ellipse(64, 106, 56, 7, PALETTE.contactShadow);

  // Stone chimney rising on right side of roof
  buf.layer(PALETTE.outline, (sub) => {
    sub.rectFn(88, 10, 16, 30, (px, py) => {
      if (posMod(py, 5) === 0) return PALETTE.stoneShade;
      const brick = posMod(px + (Math.floor(py / 5) % 2) * 4, 8);
      return brick === 0 ? PALETTE.stoneShade : px < 94 ? PALETTE.stoneLight : PALETTE.stoneBase;
    });
    sub.rect(86, 8, 20, 4, PALETTE.stoneLight);
    sub.rect(86, 11, 20, 1, PALETTE.stoneShade);
  });

  // Cozy smoke puffs above chimney
  buf.ellipse(98, 4, 4, 2.5, '#ffffff88');
  buf.ellipse(104, 2, 3, 2, '#ffffff55');

  // Main cottage walls (warm cream plaster + timber beams + stone foundation)
  buf.layer(PALETTE.outline, (sub) => {
    sub.rectFn(14, 52, 100, 52, (px, py) => {
      if (py >= 94) {
        // Cobblestone foundation
        const brick = posMod(px + (Math.floor(py / 4) % 2) * 5, 10);
        if (posMod(py, 4) === 0 || brick === 0) return PALETTE.stoneShade;
        return brick < 4 ? PALETTE.stoneLight : PALETTE.stoneBase;
      }
      // Subtle plaster shading under eaves
      if (py < 58) return PALETTE.wallShade;
      if (px < 50) return PALETTE.wallLight;
      return PALETTE.wallBase;
    });

    // Oak timber posts & horizontal beam
    sub.rect(14, 52, 6, 52, PALETTE.woodBase);
    sub.rect(15, 52, 2, 52, PALETTE.woodLight);
    sub.rect(108, 52, 6, 52, PALETTE.woodShade);
    sub.rect(14, 54, 100, 5, PALETTE.woodShade);
    sub.rect(14, 92, 100, 3, PALETTE.woodDark);

    // Arched oak front door centered at bottom
    sub.roundedRect(52, 66, 24, 38, 10, PALETTE.woodDark);
    sub.roundedRectFn(54, 68, 20, 36, 9, (px, py) => {
      if (posMod(px - 54, 5) === 0) return PALETTE.woodDark;
      return py < 74 ? PALETTE.woodShade : px < 64 ? PALETTE.woodLight : PALETTE.woodBase;
    });
    // Brass door handle & warm stone doorstep
    sub.rect(68, 86, 3, 3, PALETTE.brassHighlight);
    sub.roundedRect(48, 101, 32, 6, 2, PALETTE.stoneLight);
    sub.rect(48, 105, 32, 2, PALETTE.stoneShade);

    // Two warm glowing cottage windows + wooden flowerboxes!
    for (const wx of [25, 83]) {
      sub.rect(wx - 2, 65, 20, 20, PALETTE.woodDark);
      sub.rect(wx, 67, 16, 16, PALETTE.windowGlow);
      sub.rect(wx + 1, 68, 6, 6, PALETTE.windowLight);
      sub.rect(wx + 7, 67, 2, 16, PALETTE.woodBase);
      sub.rect(wx, 74, 16, 2, PALETTE.woodBase);
      // Flowerbox beneath window
      sub.rect(wx - 2, 84, 20, 6, PALETTE.woodBase);
      sub.rect(wx - 2, 84, 20, 2, PALETTE.woodLight);
      sub.ellipse(wx + 3, 83, 3, 2, PALETTE.leafBase);
      sub.ellipse(wx + 8, 82, 3, 2, PALETTE.leafHighlight);
      sub.ellipse(wx + 13, 83, 3, 2, PALETTE.leafBase);
      sub.px(wx + 3, 82, PALETTE.berryRed);
      sub.px(wx + 8, 81, PALETTE.daisyWhite);
      sub.px(wx + 13, 82, PALETTE.sparkleGold);
    }
  });

  // Warm terracotta shingled pitched roof (overlapping scallops!)
  buf.layer(PALETTE.outline, (sub) => {
    sub.polyFn(
      [
        [64, 14],
        [122, 54],
        [118, 60],
        [10, 60],
        [6, 54],
      ],
      (px, py) => {
        if (py >= 56) return PALETTE.woodDark; // Roof eaves fascia
        const row = Math.floor((py - 14) / 6);
        const col = posMod(px + (row % 2) * 4, 8);
        const rowY = posMod(py - 14, 6);
        if (rowY === 5 || col === 0) return PALETTE.roofDark;
        if (px < 64 && rowY <= 2) return PALETTE.roofHighlight;
        if (px > 76) return PALETTE.roofShade;
        return PALETTE.roofBase;
      },
    );
    // Cute triangular attic dormer gable with round oak window
    sub.poly(
      [
        [64, 26],
        [80, 44],
        [48, 44],
      ],
      PALETTE.wallLight,
    );
    sub.line(64, 25, 81, 44, PALETTE.woodBase);
    sub.line(64, 25, 47, 44, PALETTE.woodLight);
    sub.ellipse(64, 38, 5, 5, PALETTE.woodDark);
    sub.ellipse(64, 38, 3.6, 3.6, PALETTE.windowGlow);
    sub.px(63, 37, PALETTE.windowLight);
  });

  return buf;
}

/**
 * Rustic Village Grocery Stall (96×80) with red-cream striped awning & produce crates!
 */
export function renderStallSprite(): PixelBuffer {
  const buf = new PixelBuffer(96, 80);

  buf.ellipse(48, 74, 42, 6, PALETTE.contactShadow);

  buf.layer(PALETTE.outline, (sub) => {
    // Timber support posts
    sub.rect(10, 26, 6, 46, PALETTE.woodBase);
    sub.rect(11, 26, 2, 46, PALETTE.woodLight);
    sub.rect(80, 26, 6, 46, PALETTE.woodShade);

    // Back timber shelving shadow
    sub.rect(16, 32, 64, 20, PALETTE.woodDark);

    // Wooden front counter
    sub.rectFn(8, 48, 80, 26, (px, py) => {
      if (py < 52) return PALETTE.woodHighlight;
      if (py === 52) return PALETTE.woodDark;
      if (posMod(px, 10) === 0) return PALETTE.woodDark;
      return px < 48 ? PALETTE.woodLight : PALETTE.woodBase;
    });

    // Colorful produce crates displayed on counter!
    // Left crate: ruby radishes & greens
    sub.rect(15, 41, 18, 9, PALETTE.woodBase);
    sub.rect(16, 42, 16, 7, PALETTE.woodShade);
    for (const rx of [19, 24, 29]) {
      sub.ellipse(rx, 43, 2.5, 2.5, PALETTE.radishRed);
      sub.px(rx, 40, PALETTE.leafHighlight);
    }

    // Center crate: fresh baked bread & milk
    sub.rect(39, 41, 18, 9, PALETTE.woodBase);
    sub.ellipse(44, 44, 4, 2.5, PALETTE.pieCrustLight);
    sub.rect(50, 39, 5, 8, PALETTE.foamWhite);
    sub.rect(50, 41, 5, 2, PALETTE.awningRed);

    // Right crate: sweet strawberries & pumpkin
    sub.rect(63, 41, 18, 9, PALETTE.woodBase);
    sub.ellipse(68, 44, 3, 2.8, PALETTE.strawberryRed);
    sub.ellipse(75, 43, 3.8, 3.2, PALETTE.pumpkinBase);
    sub.px(74, 42, PALETTE.pumpkinHighlight);

    // Red & Cream striped scalloped cloth awning
    sub.polyFn(
      [
        [10, 12],
        [86, 12],
        [92, 31],
        [4, 31],
      ],
      (px, py) => {
        const stripe = Math.floor((px - 4) / 11);
        const isRed = posMod(stripe, 2) === 0;
        if (py >= 28) {
          // Scalloped hem shadow
          if (posMod(px - 4, 11) === 0) return null;
          return isRed ? PALETTE.awningRedDark : PALETTE.awningCreamShade;
        }
        return isRed ? PALETTE.awningRed : PALETTE.awningCream;
      },
    );

    // Hanging wooden signboard on top
    sub.roundedRect(31, 4, 34, 10, 2, PALETTE.parchmentBase);
    sub.rect(33, 6, 30, 6, PALETTE.parchmentLight);
    sub.rect(36, 8, 24, 2, PALETTE.woodShade);
  });

  return buf;
}

/**
 * Friendly Village NPCs (32×40) — Shopkeeper & Clinic Doctor!
 */
export function renderNpcSprite(role: 'shopkeeper' | 'doctor'): PixelBuffer {
  const buf = new PixelBuffer(32, 40);
  const cx = 16;

  buf.ellipse(cx, 37, 8, 2.6, PALETTE.contactShadow);

  buf.layer(PALETTE.outline, (sub) => {
    // Boots
    sub.ellipse(cx - 3, 36, 2.5, 2, PALETTE.leatherDark);
    sub.ellipse(cx + 3, 36, 2.5, 2, PALETTE.leatherDark);

    // Body / Apron or White Clinic Coat
    sub.roundedRectFn(cx - 7, 21, 15, 14, 4, (px, py) => {
      if (role === 'shopkeeper') {
        if (Math.abs(px - cx) <= 4 && py >= 23) return PALETTE.sageBase;
        return px < cx ? PALETTE.woodLight : PALETTE.woodBase;
      }
      // Clinic doctor crisp white coat
      if (Math.abs(px - cx) <= 1 && py >= 25) return PALETTE.towelShade;
      return px < cx ? PALETTE.clinicWhite : PALETTE.towelShade;
    });

    if (role === 'doctor') {
      // Little red clinic cross badge on coat!
      sub.rect(cx + 3, 24, 1, 3, PALETTE.clinicCross);
      sub.rect(cx + 2, 25, 3, 1, PALETTE.clinicCross);
    } else {
      // Shopkeeper apron pocket
      sub.rect(cx - 2, 28, 5, 3, PALETTE.sageShade);
    }

    // Head
    sub.ellipseFn(cx, 15, 6.5, 6.2, (_px, _py, nx, ny) =>
      nx < -0.1 && ny < -0.1 ? PALETTE.bodyHighlight : ny > 0.4 ? PALETTE.bodyShade : PALETTE.bodyBase,
    );

    // Friendly eyes & rosy cheeks
    sub.rect(cx - 4, 15, 2, 2, PALETTE.eye);
    sub.px(cx - 4, 15, PALETTE.eyeShine);
    sub.rect(cx + 2, 15, 2, 2, PALETTE.eye);
    sub.px(cx + 2, 15, PALETTE.eyeShine);
    sub.rect(cx - 5, 17, 2, 1, PALETTE.cheek);
    sub.rect(cx + 3, 17, 2, 1, PALETTE.cheek);
    sub.rect(cx - 1, 18, 3, 1, PALETTE.mouth);

    if (role === 'shopkeeper') {
      // Cozy straw sunhat with red ribbon!
      sub.ellipse(cx, 10, 10.5, 3, PALETTE.strawBase);
      sub.ellipse(cx, 8, 6.5, 4.2, PALETTE.strawLight);
      sub.rect(cx - 6, 9, 13, 2, PALETTE.rustBase);
    } else {
      // Tidy brown hair + doctor cap with cross
      sub.ellipse(cx, 10, 7, 3.8, PALETTE.capBase);
      sub.roundedRect(cx - 4, 5, 9, 5, 1, PALETTE.clinicWhite);
      sub.rect(cx, 6, 1, 3, PALETTE.clinicCross);
      sub.rect(cx - 1, 7, 3, 1, PALETTE.clinicCross);
    }
  });

  return buf;
}

/**
 * Clinic & Village Notice Board Signpost (32×40)
 */
export function renderSignpostSprite(): PixelBuffer {
  const buf = new PixelBuffer(32, 40);
  buf.ellipse(16, 37, 10, 2.8, PALETTE.contactShadow);

  buf.layer(PALETTE.outline, (sub) => {
    // Two wooden posts
    sub.rect(7, 18, 4, 19, PALETTE.woodShade);
    sub.rect(21, 18, 4, 19, PALETTE.woodShade);
    // Main bulletin board frame
    sub.roundedRect(3, 10, 26, 18, 2, PALETTE.woodBase);
    sub.rect(5, 12, 22, 14, PALETTE.woodDark);
    // Pinned parchment notices
    sub.rect(6, 13, 9, 10, PALETTE.parchmentLight);
    sub.line(7, 16, 13, 16, PALETTE.inkLine);
    sub.line(7, 19, 12, 19, PALETTE.inkLine);
    // Clinic cross notice on right!
    sub.rect(17, 13, 9, 11, PALETTE.clinicWhite);
    sub.rect(21, 15, 1, 5, PALETTE.clinicCross);
    sub.rect(19, 17, 5, 1, PALETTE.clinicCross);
    // Mini shingle roof cap
    sub.poly(
      [
        [1, 11],
        [16, 4],
        [31, 11],
      ],
      PALETTE.roofBase,
    );
    sub.line(3, 10, 16, 5, PALETTE.roofHighlight);
  });
  return buf;
}

/**
 * Lush Pastoral Oak Tree (64×80) with layered canopy & tiny hanging acorns!
 */
export function renderOakTreeSprite(): PixelBuffer {
  const buf = new PixelBuffer(64, 80);
  buf.ellipse(32, 74, 20, 5.5, PALETTE.contactShadow);

  // Sturdy gnarled oak trunk & roots
  buf.layer(PALETTE.outline, (sub) => {
    sub.polyFn(
      [
        [26, 42],
        [38, 42],
        [42, 72],
        [36, 75],
        [28, 75],
        [22, 72],
      ],
      (px, py) => {
        if (posMod(px, 4) === 0 && py > 46) return PALETTE.woodDark;
        if (px < 30) return PALETTE.woodLight;
        if (px > 36) return PALETTE.woodShade;
        return PALETTE.woodBase;
      },
    );
  });

  // Layered rich pastoral leafy canopy with cozy organic scalloped clusters
  buf.layer(PALETTE.outline, (sub) => {
    const blobs: ReadonlyArray<readonly [number, number, number, number]> = [
      [32, 35, 23, 16],
      [15, 37, 11, 10],
      [49, 37, 11, 10],
      [18, 25, 11, 10],
      [46, 25, 11, 10],
      [25, 19, 13, 11],
      [39, 19, 13, 11],
      [32, 13, 12, 9],
      [23, 44, 10, 7],
      [41, 44, 10, 7],
    ];
    for (const [bx, by, rx, ry] of blobs) {
      sub.ellipseFn(bx, by, rx, ry, (px, py, nx, ny) => {
        const dither = posMod(px + py, 3) === 0;
        const light = -nx * 0.45 - ny * 0.55;
        if (py > 40) return dither ? PALETTE.grassDark : PALETTE.grassShade;
        if (light > 0.35) return PALETTE.leafHighlight;
        if (light > 0.0) return PALETTE.leafBase;
        if (light > -0.35) return PALETTE.grassMid;
        return PALETTE.grassShade;
      });
    }

    // Cute tiny acorns peeking in canopy!
    const acorns: ReadonlyArray<readonly [number, number]> = [
      [21, 31],
      [42, 28],
      [33, 39],
    ];
    for (const [ax, ay] of acorns) {
      sub.rect(ax - 1, ay, 3, 2, PALETTE.capBase);
      sub.rect(ax - 1, ay + 2, 3, 2, PALETTE.eggMid);
    }
  });

  return buf;
}

/**
 * Cobblestone Village Well (48×56) with wooden shingled roof!
 */
export function renderWellSprite(): PixelBuffer {
  const buf = new PixelBuffer(48, 56);
  buf.ellipse(24, 51, 17, 4.5, PALETTE.contactShadow);

  buf.layer(PALETTE.outline, (sub) => {
    // Stone base
    sub.roundedRectFn(10, 32, 28, 19, 4, (px, py) => {
      if (posMod(py, 5) === 0 || posMod(px + (Math.floor(py / 5) % 2) * 4, 8) === 0) {
        return PALETTE.stoneShade;
      }
      return px < 22 ? PALETTE.stoneLight : PALETTE.stoneBase;
    });
    // Shimmering water rim
    sub.ellipse(24, 32, 13, 4.5, PALETTE.stoneLight);
    sub.ellipse(24, 32.5, 10, 3, PALETTE.pondBase);
    sub.ellipse(22, 32, 5, 1.4, PALETTE.pondHighlight);

    // Timber posts & rope roller
    sub.rect(12, 15, 3, 18, PALETTE.woodBase);
    sub.rect(33, 15, 3, 18, PALETTE.woodShade);
    sub.rect(14, 21, 20, 2, PALETTE.woodLight);
    sub.rect(23, 22, 2, 8, PALETTE.strawBase);

    // Cozy shingled roof
    sub.polyFn(
      [
        [24, 4],
        [44, 17],
        [4, 17],
      ],
      (px, py) => {
        if (posMod(py, 4) === 0) return PALETTE.roofDark;
        return px < 24 ? PALETTE.roofHighlight : PALETTE.roofBase;
      },
    );
  });
  return buf;
}

export function renderFenceSprite(kind: 'h' | 'v' | 'post'): PixelBuffer {
  const buf = new PixelBuffer(TILE_SIZE, TILE_SIZE);
  buf.layer(PALETTE.outline, (sub) => {
    if (kind === 'h') {
      sub.rect(0, 12, 32, 4, PALETTE.woodLight);
      sub.rect(0, 15, 32, 1, PALETTE.woodShade);
      sub.rect(0, 21, 32, 4, PALETTE.woodBase);
      sub.rect(0, 24, 32, 1, PALETTE.woodDark);
      sub.roundedRect(3, 8, 6, 20, 1, PALETTE.woodBase);
      sub.rect(4, 9, 2, 18, PALETTE.woodLight);
      sub.roundedRect(23, 8, 6, 20, 1, PALETTE.woodBase);
      sub.rect(24, 9, 2, 18, PALETTE.woodLight);
    } else if (kind === 'v') {
      sub.rect(13, 0, 6, 32, PALETTE.woodBase);
      sub.rect(14, 0, 2, 32, PALETTE.woodLight);
      sub.rect(17, 0, 2, 32, PALETTE.woodShade);
      sub.roundedRect(12, 10, 8, 12, 1, PALETTE.woodLight);
      sub.rect(12, 20, 8, 2, PALETTE.woodDark);
    } else {
      sub.roundedRect(11, 7, 10, 22, 2, PALETTE.woodBase);
      sub.rect(12, 8, 3, 20, PALETTE.woodLight);
      sub.rect(18, 8, 2, 20, PALETTE.woodShade);
    }
  });
  return buf;
}

export function renderFlowerProp(variant: 0 | 1 | 2): PixelBuffer {
  const buf = new PixelBuffer(TILE_SIZE, TILE_SIZE);
  const petal =
    variant === 0 ? PALETTE.daisyWhite : variant === 1 ? PALETTE.sparkleGold : PALETTE.radishPink;
  const center =
    variant === 0 ? PALETTE.daisyCenter : variant === 1 ? PALETTE.roofBase : PALETTE.sparkleWhite;

  buf.layer(PALETTE.outlineSoft, (sub) => {
    const blossoms: ReadonlyArray<readonly [number, number]> = [
      [10, 12],
      [21, 16],
      [14, 23],
    ];
    for (const [fx, fy] of blossoms) {
      sub.rect(fx, fy + 2, 1, 4, PALETTE.leafShade);
      sub.px(fx - 1, fy + 4, PALETTE.leafBase);
      sub.px(fx + 1, fy + 4, PALETTE.leafBase);
      sub.px(fx - 1, fy, petal);
      sub.px(fx + 1, fy, petal);
      sub.px(fx, fy - 1, petal);
      sub.px(fx, fy + 1, petal);
      sub.px(fx, fy, center);
    }
  });
  return buf;
}

export function renderBushProp(): PixelBuffer {
  const buf = new PixelBuffer(TILE_SIZE, TILE_SIZE);
  buf.ellipse(16, 27, 11, 3, PALETTE.contactShadow);
  buf.layer(PALETTE.outline, (sub) => {
    sub.ellipse(16, 19, 11, 8, PALETTE.grassShade);
    sub.ellipse(11, 17, 7, 6, PALETTE.leafBase);
    sub.ellipse(21, 17, 7, 6, PALETTE.leafBase);
    sub.ellipse(16, 14, 7.5, 5.5, PALETTE.leafHighlight);
    // Cute tiny red berries
    sub.rect(11, 18, 2, 2, PALETTE.berryRed);
    sub.rect(20, 16, 2, 2, PALETTE.berryRed);
    sub.rect(16, 21, 2, 2, PALETTE.berryRed);
  });
  return buf;
}

export function renderCloudProp(): PixelBuffer {
  const buf = new PixelBuffer(64, 32);
  buf.ellipse(32, 18, 22, 8, '#ffffff99');
  buf.ellipse(22, 14, 12, 9, '#ffffffcc');
  buf.ellipse(36, 12, 14, 10, '#ffffffcc');
  buf.ellipse(46, 17, 10, 7, '#ffffffaa');
  return buf;
}

export function renderFxIcon(kind: 'harvest' | 'heart' | 'water' | 'sparkle'): PixelBuffer {
  const buf = new PixelBuffer(16, 16);
  if (kind === 'harvest') {
    buf.layer(PALETTE.outline, (sub) => {
      sub.roundedRect(2, 1, 12, 10, 3, PALETTE.parchmentLight);
      sub.rect(7, 11, 2, 2, PALETTE.parchmentLight);
      // Golden star inside bubble
      sub.rect(7, 3, 2, 6, PALETTE.sparkleGold);
      sub.rect(5, 5, 6, 2, PALETTE.sparkleGold);
      sub.px(7, 5, PALETTE.sparkleWhite);
    });
  } else if (kind === 'heart') {
    buf.layer(PALETTE.outline, (sub) => {
      sub.stamp(
        ['.rr.rr.', 'rprrrpr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'],
        4,
        5,
        { r: PALETTE.heartRed, p: PALETTE.heartPink },
      );
    });
  } else if (kind === 'water') {
    buf.layer(PALETTE.outline, (sub) => {
      sub.poly(
        [
          [8, 2],
          [12, 9],
          [11, 13],
          [5, 13],
          [4, 9],
        ],
        PALETTE.waterBase,
      );
      sub.rect(6, 8, 2, 3, PALETTE.foamWhite);
    });
  } else {
    buf.stamp(
      ['...g...', '..gwg..', '.gwwwg.', 'gwwwwwg', '.gwwwg.', '..gwg..', '...g...'],
      4,
      4,
      { g: PALETTE.sparkleGold, w: PALETTE.sparkleWhite },
    );
  }
  return buf;
}

/**
 * Renders crisp 24×24 pixel art item icons for ALL 17 items!
 * Usable both in Phaser 3 (`item_${itemId}`) and React UI (`getItemIconDataUrl(itemId)`).
 */
export function renderItemIconBuffer(itemId: ItemId): PixelBuffer {
  const buf = new PixelBuffer(24, 24);

  const drawSeedPacket = (emblemCol: string, accentCol: string) => {
    buf.layer(PALETTE.outline, (sub) => {
      sub.roundedRect(4, 3, 16, 18, 2, PALETTE.parchmentBase);
      sub.rect(4, 3, 16, 4, PALETTE.woodLight);
      sub.rect(6, 8, 12, 11, PALETTE.parchmentLight);
      sub.ellipse(12, 14, 3.6, 3.6, emblemCol);
      sub.px(11, 12, accentCol);
      sub.rect(11, 9, 2, 2, PALETTE.leafBase);
    });
  };

  switch (itemId) {
    case 'seed_radish':
      drawSeedPacket(PALETTE.radishRed, PALETTE.radishPink);
      break;
    case 'seed_lettuce':
      drawSeedPacket(PALETTE.lettuceBase, PALETTE.lettuceLight);
      break;
    case 'seed_strawberry':
      drawSeedPacket(PALETTE.strawberryRed, PALETTE.berryShine);
      break;
    case 'seed_pumpkin':
      drawSeedPacket(PALETTE.pumpkinBase, PALETTE.pumpkinHighlight);
      break;
    case 'crop_radish':
      buf.layer(PALETTE.outline, (sub) => {
        sub.ellipse(9, 6, 3, 2.5, PALETTE.leafBase);
        sub.ellipse(15, 6, 3, 2.5, PALETTE.leafHighlight);
        sub.ellipseFn(12, 14, 5.5, 5.5, (_px, _py, nx, ny) =>
          ny > 0.45 ? PALETTE.radishWhite : nx < -0.1 ? PALETTE.radishPink : PALETTE.radishRed,
        );
        sub.px(10, 12, PALETTE.eyeShine);
      });
      break;
    case 'crop_lettuce':
      buf.layer(PALETTE.outline, (sub) => {
        sub.ellipse(12, 13, 7.5, 6.8, PALETTE.lettuceShade);
        sub.ellipse(9, 12, 5, 4.5, PALETTE.lettuceBase);
        sub.ellipse(15, 12, 5, 4.5, PALETTE.lettuceBase);
        sub.ellipse(12, 10, 5, 4, PALETTE.lettuceLight);
        sub.ellipse(12, 12, 2.5, 2, PALETTE.daisyWhite);
      });
      break;
    case 'crop_strawberry':
      buf.layer(PALETTE.outline, (sub) => {
        sub.ellipse(12, 14, 6.2, 6.5, PALETTE.strawberryRed);
        sub.px(10, 11, PALETTE.berryShine);
        sub.px(13, 13, PALETTE.strawberrySeed);
        sub.px(10, 15, PALETTE.strawberrySeed);
        sub.px(14, 16, PALETTE.strawberrySeed);
        sub.ellipse(12, 7, 5.5, 2.2, PALETTE.leafBase);
        sub.rect(11, 5, 2, 2, PALETTE.leafHighlight);
      });
      break;
    case 'crop_pumpkin':
      buf.layer(PALETTE.outline, (sub) => {
        sub.rect(11, 4, 2, 4, PALETTE.stemBase);
        sub.ellipseFn(12, 14, 8, 6.5, (px, _py, nx, ny) => {
          if (px === 9 || px === 15) return PALETTE.pumpkinShade;
          return nx < -0.1 && ny < 0 ? PALETTE.pumpkinHighlight : PALETTE.pumpkinBase;
        });
      });
      break;
    case 'bread':
      buf.layer(PALETTE.outline, (sub) => {
        sub.ellipseFn(12, 13, 8.5, 5.5, (_px, _py, nx, ny) =>
          ny < -0.1 && nx < 0.2 ? PALETTE.pieCrustLight : ny > 0.4 ? PALETTE.pieCrustShade : PALETTE.pieCrustBase,
        );
        sub.line(8, 10, 10, 14, PALETTE.pieCrustShade);
        sub.line(12, 9, 14, 13, PALETTE.pieCrustShade);
        sub.line(16, 10, 17, 13, PALETTE.pieCrustShade);
      });
      break;
    case 'milk':
      buf.layer(PALETTE.outline, (sub) => {
        sub.roundedRect(7, 9, 10, 11, 2, PALETTE.foamWhite);
        sub.rect(9, 4, 6, 6, PALETTE.foamBlue);
        sub.rect(8, 3, 8, 2, PALETTE.awningRed);
        sub.rect(7, 12, 10, 4, PALETTE.waterLight);
        sub.rect(9, 10, 2, 8, PALETTE.eyeShine);
      });
      break;
    case 'strawberry_pie':
      buf.layer(PALETTE.outline, (sub) => {
        sub.roundedRect(4, 10, 4, 8, 1, PALETTE.pieCrustLight);
        sub.poly(
          [
            [7, 10],
            [20, 13],
            [20, 17],
            [7, 18],
          ],
          PALETTE.pieCrustBase,
        );
        sub.poly(
          [
            [7, 10],
            [19, 13],
            [7, 14],
          ],
          PALETTE.pieCream,
        );
        sub.rect(8, 14, 11, 2, PALETTE.pieFill);
        sub.ellipse(12, 9, 2.8, 2.6, PALETTE.strawberryRed);
        sub.px(11, 8, PALETTE.berryShine);
        sub.px(12, 6, PALETTE.leafHighlight);
      });
      break;
    case 'veggie_soup':
      buf.layer(PALETTE.outline, (sub) => {
        sub.ellipse(12, 14, 8.5, 6, PALETTE.woodBase);
        sub.ellipse(12, 12, 7.8, 3.2, PALETTE.woodLight);
        sub.ellipse(12, 12, 6.5, 2.4, PALETTE.quiltYellow);
        sub.px(9, 12, PALETTE.radishRed);
        sub.px(14, 11, PALETTE.leafBase);
        sub.px(12, 13, PALETTE.pumpkinBase);
        sub.line(9, 5, 9, 8, PALETTE.steamWhite);
        sub.line(14, 4, 14, 7, PALETTE.steamWhite);
      });
      break;
    case 'berry_milk':
      buf.layer(PALETTE.outline, (sub) => {
        sub.ellipse(17, 14, 3, 3.5, PALETTE.mugShade);
        sub.roundedRect(6, 8, 11, 11, 2, PALETTE.mugLight);
        sub.rect(7, 9, 9, 4, PALETTE.radishPink);
        sub.ellipse(11, 9, 2.4, 2.4, PALETTE.strawberryRed);
        sub.px(11, 6, PALETTE.leafHighlight);
      });
      break;
    case 'soap':
      buf.layer(PALETTE.outline, (sub) => {
        sub.roundedRect(5, 9, 14, 9, 3, PALETTE.sageHighlight);
        sub.rect(6, 15, 12, 2, PALETTE.sageBase);
        sub.px(8, 11, PALETTE.eyeShine);
        sub.ellipse(17, 6, 2.2, 2.2, PALETTE.waterLight);
        sub.ellipse(6, 6, 1.6, 1.6, PALETTE.foamWhite);
      });
      break;
    case 'herbal_tea':
      buf.layer(PALETTE.outline, (sub) => {
        sub.ellipse(12, 19, 8, 2.2, PALETTE.woodBase);
        sub.ellipse(17, 13, 2.6, 2.8, PALETTE.mugShade);
        sub.roundedRect(6, 9, 10, 9, 2, PALETTE.mugBase);
        sub.ellipse(11, 9.5, 4.2, 1.6, PALETTE.teaGreen);
        sub.line(10, 4, 10, 7, PALETTE.steamWhite);
        sub.line(13, 3, 13, 6, PALETTE.steamWhite);
      });
      break;
    case 'fertilizer':
      buf.layer(PALETTE.outline, (sub) => {
        sub.roundedRect(6, 8, 12, 12, 3, PALETTE.strawBase);
        sub.rect(8, 5, 8, 4, PALETTE.strawLight);
        sub.rect(7, 8, 10, 2, PALETTE.rustBase);
        sub.ellipse(12, 14, 3, 3, PALETTE.leafBase);
        sub.px(12, 13, PALETTE.sparkleGold);
      });
      break;
    case 'gift_ribbon':
      buf.layer(PALETTE.outline, (sub) => {
        sub.roundedRect(5, 9, 14, 11, 2, PALETTE.parchmentLight);
        sub.rect(11, 9, 2, 11, PALETTE.heartRed);
        sub.rect(5, 13, 14, 2, PALETTE.heartRed);
        sub.ellipse(9, 7, 3, 2, PALETTE.heartRed);
        sub.ellipse(15, 7, 3, 2, PALETTE.heartRed);
        sub.rect(11, 6, 2, 3, PALETTE.heartPink);
      });
      break;
  }

  return buf;
}
