import type Phaser from 'phaser';
import { ALL_CROP_IDS, ALL_ITEM_IDS } from '../core/catalog';
import type { CropId, Gender, GrowthStage, ItemId } from '../core/types';
import {
  PET_LOGICAL_HEIGHT,
  PET_LOGICAL_WIDTH,
  renderDesktopPetBuffer,
  renderPortraitBuffer,
  renderWalkableAcornBuffer,
  type DesktopPetRenderOptions,
  type PetDirection,
} from './acornSprite';
import {
  TILE_SIZE,
  renderBushProp,
  renderCloudProp,
  renderCottageSprite,
  renderCropSprite,
  renderFenceSprite,
  renderFertilizedOverlay,
  renderFlowerProp,
  renderFxIcon,
  renderGrassTile,
  renderItemIconBuffer,
  renderNpcSprite,
  renderOakTreeSprite,
  renderPathTile,
  renderSignpostSprite,
  renderSoilTile,
  renderStallSprite,
  renderWaterTile,
  renderWellSprite,
} from './worldArt';

export { PALETTE } from './palette';
export { PixelBuffer } from './pixelBuffer';
export * from './assets';
export {
  HD_PET_BUFFER_HEIGHT,
  HD_PET_BUFFER_SCALE,
  HD_PET_BUFFER_WIDTH,
  HD_PET_CSS_HEIGHT,
  HD_PET_CSS_WIDTH,
  renderDesktopPetHd,
  type HdDesktopPetRenderOptions,
} from './petRenderer';
export {
  PET_LOGICAL_WIDTH,
  PET_LOGICAL_HEIGHT,
  TILE_SIZE,
  type DesktopPetRenderOptions,
  type PetDirection,
};

export const TEXTURE_KEYS = {
  grass0: 'tile_grass_0',
  grass1: 'tile_grass_1',
  grass2: 'tile_grass_2',
  path0: 'tile_path_0',
  path1: 'tile_path_1',
  soilUntilled: 'tile_soil_untilled',
  soilTilled: 'tile_soil_tilled',
  soilWatered: 'tile_soil_watered',
  fertilized: 'tile_fertilized',
  water0: 'tile_water_0',
  water1: 'tile_water_1',

  cottage: 'prop_cottage',
  stall: 'prop_stall',
  npcShopkeeper: 'prop_npc_shopkeeper',
  npcDoctor: 'prop_npc_doctor',
  signpost: 'prop_signpost',
  treeOak: 'prop_tree_oak',
  well: 'prop_well',
  fenceH: 'prop_fence_h',
  fenceV: 'prop_fence_v',
  fencePost: 'prop_fence_post',
  flower0: 'prop_flower_0',
  flower1: 'prop_flower_1',
  flower2: 'prop_flower_2',
  bush: 'prop_bush',
  cloud: 'prop_cloud',

  iconHarvestReady: 'icon_harvest_ready',
  iconHeart: 'icon_heart',
  iconWaterDrop: 'icon_water_drop',
  iconSparkle: 'icon_sparkle',
} as const;

export function getPetTextureKey(
  gender: Gender,
  stage: GrowthStage,
  dir: PetDirection,
  frame: 0 | 1 | 2,
): string {
  return `pet_${gender}_${stage}_${dir}_${frame}`;
}

export function getCropTextureKey(cropId: CropId, stage: 0 | 1 | 2 | 3): string {
  return `crop_${cropId}_${stage}`;
}

export function getItemTextureKey(itemId: ItemId): string {
  return `item_${itemId}`;
}

let sharedScratchCanvas: HTMLCanvasElement | null = null;

function getScratchCanvas(): HTMLCanvasElement {
  if (!sharedScratchCanvas) {
    sharedScratchCanvas = document.createElement('canvas');
    sharedScratchCanvas.width = PET_LOGICAL_WIDTH;
    sharedScratchCanvas.height = PET_LOGICAL_HEIGHT;
  }
  return sharedScratchCanvas;
}

/**
 * Renders the 80×64 transparent-cutout Acorn Sprite into a logical offscreen HTMLCanvasElement.
 */
export function renderDesktopPetCanvas(opts: DesktopPetRenderOptions): HTMLCanvasElement {
  const buf = renderDesktopPetBuffer(opts);
  return buf.toCanvas();
}

/**
 * Renders the HD pixel-art transparent cutout Desktop Pet onto a target Canvas2D context
 * using crisp integer pixel scaling with `imageSmoothingEnabled = false`.
 */
export function renderDesktopPet(
  ctx: CanvasRenderingContext2D,
  opts: DesktopPetRenderOptions,
  scale = 3,
): void {
  const intScale = Math.max(1, Math.round(scale));
  const targetW = PET_LOGICAL_WIDTH * intScale;
  const targetH = PET_LOGICAL_HEIGHT * intScale;

  const buf = renderDesktopPetBuffer(opts);
  const scratch = getScratchCanvas();
  buf.toCanvas(scratch);

  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(scratch, 0, 0, PET_LOGICAL_WIDTH, PET_LOGICAL_HEIGHT, 0, 0, targetW, targetH);
}

const portraitCache = new Map<string, string>();

/**
 * Returns a crisp 32×32 HTMLCanvasElement portrait of the Acorn Sprite.
 */
export function renderPortraitCanvas(gender: Gender, stage: GrowthStage): HTMLCanvasElement {
  return renderPortraitBuffer(gender, stage).toCanvas();
}

/**
 * Returns a cached crisp 32×32 PNG data URL portrait for React HUD & quick-menu UI.
 */
export function getPortraitDataUrl(gender: Gender, stage: GrowthStage): string {
  const key = `${gender}_${stage}`;
  const cached = portraitCache.get(key);
  if (cached) return cached;
  const url = renderPortraitCanvas(gender, stage).toDataURL('image/png');
  portraitCache.set(key, url);
  return url;
}

const itemIconCache = new Map<ItemId, string>();

/**
 * Returns a cached crisp 24×24 PNG data URL icon for any game item (seeds, crops, dishes, care).
 */
export function getItemIconDataUrl(itemId: ItemId): string {
  const cached = itemIconCache.get(itemId);
  if (cached) return cached;
  const url = renderItemIconBuffer(itemId).toCanvas().toDataURL('image/png');
  itemIconCache.set(itemId, url);
  return url;
}

function addCanvasIfMissing(
  scene: Phaser.Scene,
  key: string,
  factory: () => HTMLCanvasElement,
): void {
  if (scene.textures.exists(key)) return;
  scene.textures.addCanvas(key, factory());
}

/**
 * Registers all crisp 16-bit pixel art textures into a Phaser 3 Scene:
 * - Walkable Acorn Sprite (boy/girl × 4 stages × 4 directions × 3 frames)
 * - Terrain & interactive farm soil tiles (grass, path, untilled, tilled, watered, fertilized, pond)
 * - 4-stage growing crops (radish, lettuce, strawberry, pumpkin)
 * - Cozy village buildings, NPCs, nature props, FX icons, and all 17 item pixel icons.
 */
export function registerPhaserTextures(scene: Phaser.Scene): void {
  const genders: readonly Gender[] = ['boy', 'girl'];
  const stages: readonly GrowthStage[] = ['egg', 'baby', 'youth', 'adult'];
  const dirs: readonly PetDirection[] = ['down', 'up', 'left', 'right'];
  const frames: readonly (0 | 1 | 2)[] = [0, 1, 2];

  // 1. Walkable Acorn Sprite directional frames (32×32)
  for (const gender of genders) {
    for (const stage of stages) {
      for (const dir of dirs) {
        for (const frame of frames) {
          const key = getPetTextureKey(gender, stage, dir, frame);
          addCanvasIfMissing(scene, key, () =>
            renderWalkableAcornBuffer(gender, stage, dir, frame).toCanvas(),
          );
        }
      }
    }
  }

  // 2. Terrain & Farm Soil Tiles (32×32)
  addCanvasIfMissing(scene, TEXTURE_KEYS.grass0, () => renderGrassTile(0).toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.grass1, () => renderGrassTile(1).toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.grass2, () => renderGrassTile(2).toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.path0, () => renderPathTile(0).toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.path1, () => renderPathTile(1).toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.soilUntilled, () => renderSoilTile('untilled').toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.soilTilled, () => renderSoilTile('tilled').toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.soilWatered, () => renderSoilTile('watered').toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.fertilized, () => renderFertilizedOverlay().toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.water0, () => renderWaterTile(0).toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.water1, () => renderWaterTile(1).toCanvas());

  // 3. Crops × 4 growth stages (32×32)
  const cropStages: readonly (0 | 1 | 2 | 3)[] = [0, 1, 2, 3];
  for (const cropId of ALL_CROP_IDS) {
    for (const cropStage of cropStages) {
      const key = getCropTextureKey(cropId, cropStage);
      addCanvasIfMissing(scene, key, () => renderCropSprite(cropId, cropStage).toCanvas());
    }
  }

  // 4. Cozy Homestead Buildings, NPCs, & Pastoral Props
  addCanvasIfMissing(scene, TEXTURE_KEYS.cottage, () => renderCottageSprite().toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.stall, () => renderStallSprite().toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.npcShopkeeper, () =>
    renderNpcSprite('shopkeeper').toCanvas(),
  );
  addCanvasIfMissing(scene, TEXTURE_KEYS.npcDoctor, () => renderNpcSprite('doctor').toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.signpost, () => renderSignpostSprite().toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.treeOak, () => renderOakTreeSprite().toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.well, () => renderWellSprite().toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.fenceH, () => renderFenceSprite('h').toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.fenceV, () => renderFenceSprite('v').toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.fencePost, () => renderFenceSprite('post').toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.flower0, () => renderFlowerProp(0).toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.flower1, () => renderFlowerProp(1).toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.flower2, () => renderFlowerProp(2).toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.bush, () => renderBushProp().toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.cloud, () => renderCloudProp().toCanvas());

  // 5. UI & Particle FX icons (16×16)
  addCanvasIfMissing(scene, TEXTURE_KEYS.iconHarvestReady, () =>
    renderFxIcon('harvest').toCanvas(),
  );
  addCanvasIfMissing(scene, TEXTURE_KEYS.iconHeart, () => renderFxIcon('heart').toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.iconWaterDrop, () => renderFxIcon('water').toCanvas());
  addCanvasIfMissing(scene, TEXTURE_KEYS.iconSparkle, () => renderFxIcon('sparkle').toCanvas());

  // 6. All 17 Item Pixel Icons (24×24)
  for (const itemId of ALL_ITEM_IDS) {
    const key = getItemTextureKey(itemId);
    addCanvasIfMissing(scene, key, () => renderItemIconBuffer(itemId).toCanvas());
  }
}
