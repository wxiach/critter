import Phaser from 'phaser';
import { CROPS } from '../core';
import type { CropId, FarmTile, Gender, GrowthStage, SaveState } from '../core';
import {
  getCropTextureKey,
  getPetTextureKey,
  registerPhaserTextures,
} from '../art/sprites';
import {
  WORLD_BASE_HEIGHT,
  WORLD_BASE_WIDTH,
  createDefaultHomesteadLayout,
  getCropAssetUrl,
  getPetStageAssetUrl,
  getPetStateAssetUrl,
  getUiIconUrl,
  type NormalizedHomesteadLayout,
} from './homesteadAssets';
import { getDayPhaseVisual, type LandmarkId } from './mapLayout';

export type FarmTool = 'auto' | 'till' | 'plant' | 'water' | 'fertilize' | 'harvest';

export type WorldFxKind =
  | 'till'
  | 'plant'
  | 'water'
  | 'fertilize'
  | 'harvest'
  | 'heart'
  | 'sparkle';

export interface FarmActionFeedback {
  ok: boolean;
  floatingText?: string;
  fx?: WorldFxKind;
}

export interface NearbyPrompt {
  kind: 'landmark' | 'farm';
  label: string;
  sublabel: string;
  landmarkId?: LandmarkId;
  tileId?: number;
}

export interface HomesteadSceneBridge {
  getState: () => SaveState;
  getSelectedTool: () => FarmTool;
  getSelectedSeed: () => CropId;
  getLayout: () => NormalizedHomesteadLayout;
  onFarmInteract: (tileId: number) => FarmActionFeedback;
  onLandmarkInteract: (landmarkId: LandmarkId) => void;
  onPetSelfClick: () => FarmActionFeedback;
  onNearbyPromptChange: (prompt: NearbyPrompt | null) => void;
}

interface PlotVisual {
  tileId: number;
  x: number;
  y: number;
  w: number;
  h: number;
  poly: Phaser.Math.Vector2[];
  soilGfx: Phaser.GameObjects.Graphics;
  crop: Phaser.GameObjects.Image;
  readyBadge: Phaser.GameObjects.Container;
  lastVisualHash: string;
}

interface AmbientMote {
  dot: Phaser.GameObjects.Arc;
  glow: Phaser.GameObjects.Arc;
  baseX: number;
  baseY: number;
  ampX: number;
  ampY: number;
  speed: number;
  phase: number;
}

interface PendingWalkTarget {
  x: number;
  y: number;
  arrivalKind: 'none' | 'farm' | 'landmark';
  tileId?: number;
  landmarkId?: LandmarkId;
  interactDist: number;
}

const LANDMARK_META: Record<LandmarkId, { label: string; actionHint: string }> = {
  kitchen: { label: '橡木小屋 · 厨房', actionHint: '打开自宅厨房与休整' },
  shop: { label: '村庄杂货铺', actionHint: '与杂货店老板交易' },
  clinic: { label: '小镇诊所与布告栏', actionHint: '查看诊所照料与布告栏' },
  well: { label: '清泉石井', actionHint: '打一桶清甜井水' },
};

function getCropVisualStage(tile: FarmTile): 0 | 1 | 2 | 3 {
  if (tile.ready || tile.growthProgress >= 1) return 3;
  if (tile.growthProgress >= 0.6) return 2;
  if (tile.growthProgress >= 0.25) return 1;
  return 0;
}

function getHdPetKey(gender: Gender, stage: GrowthStage): string {
  return stage === 'egg' ? 'hd_pet_egg' : `hd_pet_${gender}_${stage}`;
}

function getHdCropKey(cropId: CropId, stage: 0 | 1 | 2 | 3): string {
  return `hd_crop_${cropId}_${stage}`;
}

export class HomesteadScene extends Phaser.Scene {
  private bridge: HomesteadSceneBridge;
  private layout: NormalizedHomesteadLayout;
  private currentState: SaveState;
  private sceneReady = false;
  private modalOpen = false;

  // Player state
  private player!: Phaser.GameObjects.Image;
  private playerShadow!: Phaser.GameObjects.Ellipse;
  private playerSleepTag!: Phaser.GameObjects.Text;
  private playerX = WORLD_BASE_WIDTH * 0.56;
  private playerY = WORLD_BASE_HEIGHT * 0.5;
  private facingLeft = false;
  private isMoving = false;
  private walkPhase = 0;
  private hopOffset = 0;
  private readonly moveSpeed = 220;

  // Click-to-walk target
  private walkTarget: PendingWalkTarget | null = null;
  private moveMarker!: Phaser.GameObjects.Graphics;
  private moveMarkerTimer = 0;

  // Interactive world visuals
  private plotVisuals: PlotVisual[] = [];
  private hoverGfx!: Phaser.GameObjects.Graphics;
  private hoveredPlotId: number | null = null;
  private hoveredLandmarkId: LandmarkId | null = null;
  private clinicAlertBadge!: Phaser.GameObjects.Container;

  // Living world ambient elements
  private motes: AmbientMote[] = [];
  private lanternPools: Phaser.GameObjects.Arc[] = [];
  private dayTintOverlay!: Phaser.GameObjects.Rectangle;
  private chimneyTimer = 0;
  private pondRippleTimer = 0;
  private sleepZTimer = 0;
  private dayCheckTimer = 0;
  private elapsedSec = 0;

  // Window keyboard state (non-capturing so text inputs in React modals work cleanly)
  private keyState: Record<string, boolean> = {};
  private onWindowKeyDown?: (ev: KeyboardEvent) => void;
  private onWindowKeyUp?: (ev: KeyboardEvent) => void;
  private onWindowBlur?: () => void;

  private lastPromptKey = '';

  constructor(bridge: HomesteadSceneBridge) {
    super({ key: 'HomesteadScene' });
    this.bridge = bridge;
    this.layout = bridge.getLayout() ?? createDefaultHomesteadLayout();
    this.currentState = bridge.getState();
  }

  preload(): void {
    this.layout = this.bridge.getLayout();

    // Suppress unhandled noise if an asset is still syncing; procedural fallbacks cover any miss
    this.load.on('loaderror', () => {
      // Handled gracefully via textures.exists checks in create()
    });

    // 1. Lush pastoral homestead backdrop
    this.load.image('hd_map_base', this.layout.mapBaseUrl);

    // 2. Acorn Sprite transparent stage PNGs
    this.load.image('hd_pet_egg', getPetStageAssetUrl('boy', 'egg'));
    const genders: readonly Gender[] = ['boy', 'girl'];
    const stages: readonly GrowthStage[] = ['baby', 'youth', 'adult'];
    for (const gender of genders) {
      for (const stage of stages) {
        this.load.image(getHdPetKey(gender, stage), getPetStageAssetUrl(gender, stage));
      }
    }
    const sleepUrl = getPetStateAssetUrl('sleep');
    if (sleepUrl) this.load.image('hd_pet_state_sleep', sleepUrl);
    const sickUrl = getPetStateAssetUrl('sick');
    if (sickUrl) this.load.image('hd_pet_state_sick', sickUrl);

    // 3. 16 HD transparent crop PNGs (4 crops × 4 stages)
    const cropIds: readonly CropId[] = ['radish', 'lettuce', 'strawberry', 'pumpkin'];
    const cropStages: readonly (0 | 1 | 2 | 3)[] = [0, 1, 2, 3];
    for (const cid of cropIds) {
      for (const st of cropStages) {
        this.load.image(getHdCropKey(cid, st), getCropAssetUrl(cid, st));
      }
    }

    // 4. FX & HUD particle icons
    this.load.image('hd_icon_heart', getUiIconUrl('stat-mood'));
    this.load.image('hd_icon_water', getUiIconUrl('stat-clean'));
    this.load.image('hd_icon_sparkle', getUiIconUrl('tool-auto'));
    this.load.image('hd_icon_basket', getUiIconUrl('tool-basket'));
  }

  create(): void {
    this.layout = this.bridge.getLayout();
    // Register procedural textures lazily only as safety fallback if any HD file is absent
    if (!this.textures.exists('hd_pet_boy_baby') || !this.textures.exists('hd_crop_radish_3')) {
      registerPhaserTextures(this);
    }

    this.cameras.main.setBackgroundColor('#2f4b24');
    this.cameras.main.setRoundPixels(false);

    this.buildBackdrop();
    this.buildFarmPlots();
    this.buildClinicAlert();
    this.buildPlayer();
    this.buildAmbientDetails();
    this.buildDayLighting();
    this.buildInteractionGraphics();
    this.setupInputs();

    this.cameras.main.startFollow(this.player, false, 0.12, 0.12);
    this.applyCameraFit();

    this.scale.on('resize', this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanupListeners, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanupListeners, this);

    this.sceneReady = true;
    this.syncState(this.bridge.getState());
  }

  public syncState(state: SaveState): void {
    this.currentState = state;
    if (!this.sceneReady) return;

    this.refreshFarmPlots();
    this.refreshPlayerSprite();
    this.refreshClinicAlert();
    this.updateNearbyPrompt();
  }

  public applyLayout(layout: NormalizedHomesteadLayout): void {
    this.layout = layout;
    if (!this.sceneReady) return;
    // Reposition plots dynamically if manifest finished loading after scene boot
    for (const pv of this.plotVisuals) {
      const def = this.layout.plots[pv.tileId];
      if (!def) continue;
      pv.x = def.cx * WORLD_BASE_WIDTH;
      pv.y = def.cy * WORLD_BASE_HEIGHT;
      pv.w = def.w * WORLD_BASE_WIDTH;
      pv.h = def.h * WORLD_BASE_HEIGHT;
      pv.poly = def.polygon.map(
        (pt) => new Phaser.Math.Vector2(pt.x * WORLD_BASE_WIDTH, pt.y * WORLD_BASE_HEIGHT),
      );
      pv.crop.setPosition(pv.x, pv.y + pv.h * 0.24);
      pv.crop.setDepth(pv.y + 4);
      pv.readyBadge.setPosition(pv.x, pv.y - pv.h * 0.48);
      pv.lastVisualHash = '';
    }
    const cl = this.layout.landmarks.clinic;
    this.clinicAlertBadge.setPosition(
      cl.x * WORLD_BASE_WIDTH,
      cl.y * WORLD_BASE_HEIGHT - 56,
    );
    this.refreshFarmPlots();
  }

  public setModalOpen(open: boolean): void {
    this.modalOpen = open;
    if (open) {
      this.keyState = {};
      this.walkTarget = null;
      this.clearHover();
    }
  }

  public triggerNearbyAction(): void {
    if (this.modalOpen || !this.sceneReady) return;
    const nearLm = this.findNearestLandmarkInRange();
    if (nearLm) {
      this.executeLandmark(nearLm);
      return;
    }
    const nearPlot = this.findNearestPlotInRange(112);
    if (nearPlot !== null) {
      this.executeFarmPlot(nearPlot);
    }
  }

  public spawnWorldEffect(
    fx: WorldFxKind,
    worldX?: number,
    worldY?: number,
    label?: string,
  ): void {
    if (!this.sceneReady) return;
    const x = worldX ?? this.playerX;
    const y = worldY ?? this.playerY - 36;
    this.spawnBurstParticles(fx, x, y);
    if (label) {
      this.spawnFloatingText(x, y - 16, label, fx);
    }
  }

  // ==================== WORLD CONSTRUCTION ====================

  private buildBackdrop(): void {
    if (this.textures.exists('hd_map_base')) {
      const bg = this.add.image(0, 0, 'hd_map_base').setOrigin(0, 0).setDepth(0);
      bg.setDisplaySize(WORLD_BASE_WIDTH, WORLD_BASE_HEIGHT);
    } else {
      // Soft meadow fallback while image loads
      const g = this.add.graphics().setDepth(0);
      g.fillStyle(0x74a850, 1);
      g.fillRect(0, 0, WORLD_BASE_WIDTH, WORLD_BASE_HEIGHT);
    }
  }

  private buildFarmPlots(): void {
    this.plotVisuals = [];

    for (let id = 0; id < 12; id += 1) {
      const def = this.layout.plots[id]!;
      const x = def.cx * WORLD_BASE_WIDTH;
      const y = def.cy * WORLD_BASE_HEIGHT;
      const w = def.w * WORLD_BASE_WIDTH;
      const h = def.h * WORLD_BASE_HEIGHT;
      const poly = def.polygon.map(
        (pt) => new Phaser.Math.Vector2(pt.x * WORLD_BASE_WIDTH, pt.y * WORLD_BASE_HEIGHT),
      );

      const soilGfx = this.add.graphics().setDepth(10);

      const initialCropTex = this.resolveCropTexture('radish', 0);
      const crop = this.add
        .image(x, y + h * 0.24, initialCropTex)
        .setOrigin(0.5, 0.86)
        .setDepth(y + 4)
        .setVisible(false);

      // Ready-to-harvest golden parchment medallion with custom harvest basket icon
      const badgeBg = this.add
        .circle(0, 0, 14, 0xfcf2d8, 0.96)
        .setStrokeStyle(2.5, 0x3b2116);
      const badgeRing = this.add
        .circle(0, 0, 17, 0xffdf6b, 0.32);
      const badgeIconKey = this.textures.exists('hd_icon_basket')
        ? 'hd_icon_basket'
        : 'icon_harvest_ready';
      const badgeIcon = this.add.image(0, 0, badgeIconKey);
      badgeIcon.setDisplaySize(19, 19);

      const readyBadge = this.add
        .container(x, y - h * 0.48, [badgeRing, badgeBg, badgeIcon])
        .setDepth(1180)
        .setVisible(false);

      this.plotVisuals.push({
        tileId: id,
        x,
        y,
        w,
        h,
        poly,
        soilGfx,
        crop,
        readyBadge,
        lastVisualHash: '',
      });
    }
  }

  private buildClinicAlert(): void {
    const cl = this.layout.landmarks.clinic;
    const x = cl.x * WORLD_BASE_WIDTH;
    const y = cl.y * WORLD_BASE_HEIGHT - 56;

    const pill = this.add
      .circle(0, 0, 13, 0xd94436, 0.96)
      .setStrokeStyle(2.5, 0x3b2116);
    const bang = this.add
      .text(0, 0, '!', {
        fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#fffef5',
      })
      .setOrigin(0.5);

    this.clinicAlertBadge = this.add
      .container(x, y, [pill, bang])
      .setDepth(1220)
      .setVisible(false);
  }

  private buildPlayer(): void {
    this.playerX = this.layout.spawn.x * WORLD_BASE_WIDTH;
    this.playerY = this.layout.spawn.y * WORLD_BASE_HEIGHT;

    this.playerShadow = this.add
      .ellipse(this.playerX, this.playerY + 4, 46, 17, 0x2a180c, 0.3)
      .setDepth(this.playerY - 4);

    const texKey = this.resolvePlayerTexture();
    this.player = this.add
      .image(this.playerX, this.playerY, texKey)
      .setOrigin(0.5, 0.93)
      .setDepth(this.playerY + 8);
    this.applyPlayerDisplaySize();

    this.playerSleepTag = this.add
      .text(this.playerX + 26, this.playerY - 68, 'Zzz', {
        fontFamily: 'ui-monospace, Menlo, monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#eef4ff',
        stroke: '#243054',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(1230)
      .setVisible(false);
  }

  private buildAmbientDetails(): void {
    // 18 sunlit golden pollen motes / evening fireflies scattered across the meadow
    this.motes = [];
    const seeds = [
      [0.14, 0.35], [0.22, 0.52], [0.35, 0.44], [0.43, 0.31], [0.56, 0.28],
      [0.64, 0.42], [0.74, 0.48], [0.85, 0.44], [0.47, 0.72], [0.62, 0.77],
      [0.31, 0.76], [0.19, 0.78], [0.78, 0.66], [0.88, 0.62], [0.51, 0.56],
      [0.39, 0.64], [0.69, 0.24], [0.11, 0.55],
    ] as const;

    seeds.forEach(([nx, ny], i) => {
      const bx = nx * WORLD_BASE_WIDTH;
      const by = ny * WORLD_BASE_HEIGHT;
      const glow = this.add.circle(bx, by, 10, 0xffe478, 0.16).setDepth(1320);
      const dot = this.add.circle(bx, by, 2.2, 0xfff8c7, 0.65).setDepth(1321);
      this.motes.push({
        dot,
        glow,
        baseX: bx,
        baseY: by,
        ampX: 16 + (i % 4) * 7,
        ampY: 10 + (i % 3) * 6,
        speed: 0.55 + (i % 5) * 0.14,
        phase: i * 0.95,
      });
    });

    // Warm golden glow pools for Cottage windows & Grocery Stall lantern during dusk/night
    const lanternCoords = [
      [0.21, 0.34, 48],
      [0.33, 0.34, 42],
      [0.70, 0.24, 46],
      [0.81, 0.28, 42],
      [0.91, 0.70, 38],
    ] as const;
    this.lanternPools = lanternCoords.map(([nx, ny, r]) =>
      this.add
        .circle(nx * WORLD_BASE_WIDTH, ny * WORLD_BASE_HEIGHT, r, 0xffca63, 0.24)
        .setDepth(1420)
        .setVisible(false),
    );
  }

  private buildDayLighting(): void {
    this.dayTintOverlay = this.add
      .rectangle(0, 0, WORLD_BASE_WIDTH, WORLD_BASE_HEIGHT, 0xfff5d6, 0.0)
      .setOrigin(0, 0)
      .setDepth(1400);
    this.refreshDayLighting();
  }

  private buildInteractionGraphics(): void {
    this.hoverGfx = this.add.graphics().setDepth(1150);
    this.moveMarker = this.add.graphics().setDepth(1145);
  }

  // ==================== INPUTS ====================

  private setupInputs(): void {
    this.onWindowKeyDown = (ev: KeyboardEvent) => {
      if (this.modalOpen) return;
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = ev.key.toLowerCase();
      if (
        key === 'w' ||
        key === 'a' ||
        key === 's' ||
        key === 'd' ||
        key === 'arrowup' ||
        key === 'arrowdown' ||
        key === 'arrowleft' ||
        key === 'arrowright'
      ) {
        this.keyState[key] = true;
        this.walkTarget = null;
      } else if ((key === 'e' || key === ' ') && !ev.repeat) {
        ev.preventDefault();
        this.triggerNearbyAction();
      }
    };

    this.onWindowKeyUp = (ev: KeyboardEvent) => {
      const key = ev.key.toLowerCase();
      if (key in this.keyState) {
        this.keyState[key] = false;
      }
    };

    this.onWindowBlur = () => {
      this.keyState = {};
    };

    window.addEventListener('keydown', this.onWindowKeyDown);
    window.addEventListener('keyup', this.onWindowKeyUp);
    window.addEventListener('blur', this.onWindowBlur);

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.modalOpen) {
        this.clearHover();
        return;
      }
      this.handlePointerHover(pointer.worldX, pointer.worldY);
    });

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.modalOpen) return;
      if (pointer.rightButtonDown()) return;
      this.handleWorldClick(pointer.worldX, pointer.worldY);
    });
  }

  private cleanupListeners(): void {
    this.sceneReady = false;
    if (this.onWindowKeyDown) {
      window.removeEventListener('keydown', this.onWindowKeyDown);
      this.onWindowKeyDown = undefined;
    }
    if (this.onWindowKeyUp) {
      window.removeEventListener('keyup', this.onWindowKeyUp);
      this.onWindowKeyUp = undefined;
    }
    if (this.onWindowBlur) {
      window.removeEventListener('blur', this.onWindowBlur);
      this.onWindowBlur = undefined;
    }
    this.scale.off('resize', this.handleResize, this);
  }

  private handleResize(): void {
    if (!this.cameras?.main) return;
    this.applyCameraFit();
  }

  private applyCameraFit(): void {
    const cam = this.cameras.main;
    const vw = Math.max(1, this.scale.width);
    const vh = Math.max(1, this.scale.height);

    // Cover cleanly: exact 1:1 on all 16:9 viewports (960×540, 800×450, 1280×720), zero empty voids on 16:10 / split view
    const zoom = Math.max(vw / WORLD_BASE_WIDTH, vh / WORLD_BASE_HEIGHT);
    cam.setZoom(zoom);
    cam.setBounds(0, 0, WORLD_BASE_WIDTH, WORLD_BASE_HEIGHT);

    const visibleW = vw / zoom;
    const visibleH = vh / zoom;
    const cx = visibleW >= WORLD_BASE_WIDTH - 2 ? WORLD_BASE_WIDTH / 2 : this.playerX;
    const cy = visibleH >= WORLD_BASE_HEIGHT - 2 ? WORLD_BASE_HEIGHT / 2 : this.playerY;
    cam.centerOn(cx, cy);
  }

  // ==================== POINTER HIT-TESTING & INTERACTION ====================

  private pointInPolygon(px: number, py: number, poly: Phaser.Math.Vector2[]): boolean {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i]!.x;
      const yi = poly[i]!.y;
      const xj = poly[j]!.x;
      const yj = poly[j]!.y;
      const intersect =
        yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-6) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  private hitTestPlot(worldX: number, worldY: number): number | null {
    // 1. Exact isometric 4-corner polygon check
    for (const pv of this.plotVisuals) {
      if (pv.poly.length >= 4 && this.pointInPolygon(worldX, worldY, pv.poly)) {
        return pv.tileId;
      }
    }
    // 2. Generous fallback within center ellipse for easy clicking on crop tops
    let bestId: number | null = null;
    let bestScore = Infinity;
    for (const pv of this.plotVisuals) {
      const dx = (worldX - pv.x) / (pv.w * 0.45);
      const dy = (worldY - (pv.y - pv.h * 0.1)) / (pv.h * 0.5);
      const d2 = dx * dx + dy * dy;
      if (d2 <= 1.0 && d2 < bestScore) {
        bestScore = d2;
        bestId = pv.tileId;
      }
    }
    return bestId;
  }

  private hitTestLandmark(worldX: number, worldY: number): LandmarkId | null {
    const nx = worldX / WORLD_BASE_WIDTH;
    const ny = worldY / WORLD_BASE_HEIGHT;
    const ids: LandmarkId[] = ['kitchen', 'shop', 'clinic', 'well'];
    for (const id of ids) {
      const lm = this.layout.landmarks[id];
      if (lm.bounds) {
        const b = lm.bounds;
        if (nx >= b.x && nx <= b.x + b.w && ny >= b.y && ny <= b.y + b.h) {
          return id;
        }
      }
      const lx = lm.x * WORLD_BASE_WIDTH;
      const ly = lm.y * WORLD_BASE_HEIGHT;
      const r = lm.radius * WORLD_BASE_WIDTH;
      if (Phaser.Math.Distance.Between(worldX, worldY, lx, ly) <= r) {
        return id;
      }
    }
    return null;
  }

  private handlePointerHover(worldX: number, worldY: number): void {
    const plotId = this.hitTestPlot(worldX, worldY);
    const lmId = plotId === null ? this.hitTestLandmark(worldX, worldY) : null;

    this.hoveredPlotId = plotId;
    this.hoveredLandmarkId = lmId;
    this.hoverGfx.clear();

    if (plotId !== null) {
      const pv = this.plotVisuals[plotId];
      if (pv && pv.poly.length >= 4) {
        this.hoverGfx.fillStyle(0xfff7cf, 0.18);
        this.hoverGfx.fillPoints(pv.poly, true);
        this.hoverGfx.lineStyle(3, 0xfff5c0, 0.94);
        this.hoverGfx.strokePoints(pv.poly, true, true);
      }
      this.input.setDefaultCursor('pointer');
    } else if (lmId !== null) {
      const lm = this.layout.landmarks[lmId];
      const lx = lm.standX * WORLD_BASE_WIDTH;
      const ly = lm.standY * WORLD_BASE_HEIGHT;
      this.hoverGfx.lineStyle(2.5, 0xffe8a3, 0.78);
      this.hoverGfx.strokeEllipse(lx, ly, 62, 26);
      this.input.setDefaultCursor('pointer');
    } else {
      const distPlayer = Phaser.Math.Distance.Between(
        worldX,
        worldY,
        this.playerX,
        this.playerY - 36,
      );
      this.input.setDefaultCursor(distPlayer <= 40 ? 'pointer' : 'default');
    }
  }

  private clearHover(): void {
    this.hoveredPlotId = null;
    this.hoveredLandmarkId = null;
    this.hoverGfx?.clear();
    this.input?.setDefaultCursor('default');
  }

  private handleWorldClick(worldX: number, worldY: number): void {
    if (
      worldX < 0 ||
      worldX > WORLD_BASE_WIDTH ||
      worldY < 0 ||
      worldY > WORLD_BASE_HEIGHT
    ) {
      return;
    }

    // 1. Direct click on the Acorn Sprite -> Pet / Warm Egg!
    if (
      Phaser.Math.Distance.Between(worldX, worldY, this.playerX, this.playerY - 30) <= 36
    ) {
      const fb = this.bridge.onPetSelfClick();
      this.playPlayerHop();
      this.spawnWorldEffect(
        fb.fx ?? 'heart',
        this.playerX,
        this.playerY - 62,
        fb.floatingText,
      );
      return;
    }

    // 2. Clicked a Farm Plot (0..11)
    const plotId = this.hitTestPlot(worldX, worldY);
    if (plotId !== null) {
      const pv = this.plotVisuals[plotId]!;
      const dist = Phaser.Math.Distance.Between(this.playerX, this.playerY, pv.x, pv.y);
      if (dist <= 110) {
        this.faceTowards(pv.x);
        this.executeFarmPlot(plotId);
      } else {
        this.walkTarget = {
          x: pv.x,
          y: pv.y + 6,
          arrivalKind: 'farm',
          tileId: plotId,
          interactDist: 86,
        };
      }
      return;
    }

    // 3. Clicked a Landmark (Cottage, Shop Stall, Clinic Board, Stone Well)
    const lmId = this.hitTestLandmark(worldX, worldY);
    if (lmId !== null) {
      const lm = this.layout.landmarks[lmId];
      const standX = lm.standX * WORLD_BASE_WIDTH;
      const standY = lm.standY * WORLD_BASE_HEIGHT;
      const dist = Phaser.Math.Distance.Between(this.playerX, this.playerY, standX, standY);
      if (dist <= 105) {
        this.faceTowards(lm.x * WORLD_BASE_WIDTH);
        this.executeLandmark(lmId);
      } else {
        this.walkTarget = {
          x: standX,
          y: standY,
          arrivalKind: 'landmark',
          landmarkId: lmId,
          interactDist: 44,
        };
      }
      return;
    }

    // 4. Clicked open ground -> smooth click-to-walk!
    const clamped = this.clampToWalkable(worldX, worldY);
    this.walkTarget = {
      x: clamped.x,
      y: clamped.y,
      arrivalKind: 'none',
      interactDist: 10,
    };
    this.showClickRipple(clamped.x, clamped.y);
  }

  private showClickRipple(x: number, y: number): void {
    this.moveMarkerTimer = 0.48;
    this.moveMarker.clear();
    this.moveMarker.setData('x', x);
    this.moveMarker.setData('y', y);
  }

  private executeFarmPlot(tileId: number): void {
    const pv = this.plotVisuals[tileId];
    const fb = this.bridge.onFarmInteract(tileId);
    this.playPlayerHop();

    if (pv) {
      if (fb.fx) {
        this.spawnBurstParticles(fb.fx, pv.x, pv.y - 6);
      }
      if (fb.floatingText) {
        this.spawnFloatingText(
          pv.x,
          pv.y - 28,
          fb.floatingText,
          fb.ok ? (fb.fx ?? 'sparkle') : 'till',
        );
      }
    }
  }

  private executeLandmark(landmarkId: LandmarkId): void {
    if (landmarkId === 'well') {
      const lm = this.layout.landmarks.well;
      const wx = lm.x * WORLD_BASE_WIDTH;
      const wy = lm.y * WORLD_BASE_HEIGHT;
      this.spawnBurstParticles('water', wx, wy - 10);
      this.spawnFloatingText(wx, wy - 36, '打满清甜井水!', 'water');
    }
    this.bridge.onLandmarkInteract(landmarkId);
  }

  // ==================== 60FPS UPDATE LOOP ====================

  update(_time: number, delta: number): void {
    if (!this.sceneReady) return;
    const dt = Math.min(delta / 1000, 0.05);
    this.elapsedSec += dt;

    this.updateMovement(dt);
    this.updateAnimations(dt);
    this.updateAmbientEffects(dt);
    this.updateNearbyPrompt();

    this.dayCheckTimer += dt;
    if (this.dayCheckTimer >= 15) {
      this.dayCheckTimer = 0;
      this.refreshDayLighting();
    }
  }

  private updateMovement(dt: number): void {
    if (this.modalOpen) {
      this.isMoving = false;
      return;
    }

    let vx = 0;
    let vy = 0;
    if (this.keyState['a'] || this.keyState['arrowleft']) vx -= 1;
    if (this.keyState['d'] || this.keyState['arrowright']) vx += 1;
    if (this.keyState['w'] || this.keyState['arrowup']) vy -= 1;
    if (this.keyState['s'] || this.keyState['arrowdown']) vy += 1;

    if (vx !== 0 || vy !== 0) {
      const len = Math.hypot(vx, vy);
      const stepX = (vx / len) * this.moveSpeed * dt;
      const stepY = (vy / len) * this.moveSpeed * dt;
      if (vx < 0) this.facingLeft = true;
      else if (vx > 0) this.facingLeft = false;
      this.movePlayerSlide(stepX, stepY);
      this.isMoving = true;
      return;
    }

    if (this.walkTarget) {
      const dx = this.walkTarget.x - this.playerX;
      const dy = this.walkTarget.y - this.playerY;
      const dist = Math.hypot(dx, dy);

      if (dist <= this.walkTarget.interactDist) {
        const arrived = this.walkTarget;
        this.walkTarget = null;
        this.isMoving = false;
        if (arrived.arrivalKind === 'farm' && arrived.tileId !== undefined) {
          this.faceTowards(arrived.x);
          this.executeFarmPlot(arrived.tileId);
        } else if (arrived.arrivalKind === 'landmark' && arrived.landmarkId) {
          const lm = this.layout.landmarks[arrived.landmarkId];
          this.faceTowards(lm.x * WORLD_BASE_WIDTH);
          this.executeLandmark(arrived.landmarkId);
        }
        return;
      }

      const step = Math.min(dist, this.moveSpeed * dt);
      const mx = (dx / dist) * step;
      const my = (dy / dist) * step;
      if (Math.abs(dx) > 4) {
        this.facingLeft = dx < 0;
      }

      const prevX = this.playerX;
      const prevY = this.playerY;
      this.movePlayerSlide(mx, my);

      // Gentle obstacle detour if stuck against a solid landmark
      const moved = Math.hypot(this.playerX - prevX, this.playerY - prevY);
      if (moved < step * 0.25) {
        const perpX = (-dy / dist) * step;
        const perpY = (dx / dist) * step;
        this.movePlayerSlide(perpX, perpY);
      }

      this.isMoving = true;
      return;
    }

    this.isMoving = false;
  }

  private clampToWalkable(x: number, y: number): { x: number; y: number } {
    const wb = this.layout.walkBounds;
    return {
      x: Phaser.Math.Clamp(x, wb.minX * WORLD_BASE_WIDTH, wb.maxX * WORLD_BASE_WIDTH),
      y: Phaser.Math.Clamp(y, wb.minY * WORLD_BASE_HEIGHT, wb.maxY * WORLD_BASE_HEIGHT),
    };
  }

  private hitsObstacle(x: number, y: number): boolean {
    const nx = x / WORLD_BASE_WIDTH;
    const ny = y / WORLD_BASE_HEIGHT;
    for (const ob of this.layout.obstacles) {
      if (ob.shape === 'rect') {
        if (nx >= ob.x && nx <= ob.x + ob.w && ny >= ob.y && ny <= ob.y + ob.h) {
          return true;
        }
      } else if (ob.shape === 'ellipse') {
        const dx = (nx - ob.cx) / ob.rx;
        const dy = (ny - ob.cy) / ob.ry;
        if (dx * dx + dy * dy < 1) {
          return true;
        }
      } else {
        const dx = nx - ob.cx;
        const dy = (ny - ob.cy) * (WORLD_BASE_HEIGHT / WORLD_BASE_WIDTH);
        if (dx * dx + dy * dy < ob.r * ob.r) {
          return true;
        }
      }
    }
    return false;
  }

  private movePlayerSlide(dx: number, dy: number): void {
    const tryX = this.clampToWalkable(this.playerX + dx, this.playerY);
    if (!this.hitsObstacle(tryX.x, tryX.y)) {
      this.playerX = tryX.x;
    }
    const tryY = this.clampToWalkable(this.playerX, this.playerY + dy);
    if (!this.hitsObstacle(tryY.x, tryY.y)) {
      this.playerY = tryY.y;
    }
  }

  private faceTowards(targetX: number): void {
    if (Math.abs(targetX - this.playerX) > 4) {
      this.facingLeft = targetX < this.playerX;
    }
  }

  private playPlayerHop(): void {
    this.tweens.killTweensOf(this);
    this.hopOffset = 0;
    this.tweens.add({
      targets: this,
      hopOffset: 12,
      duration: 95,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  // ==================== VISUAL SYNC & LIVING ANIMATIONS ====================

  private updateAnimations(dt: number): void {
    // 1. Acorn Sprite silky waddle / idle breathing animation
    this.refreshPlayerTextureIfNeeded();
    this.player.setFlipX(this.facingLeft);

    if (this.isMoving) {
      this.walkPhase += dt * 12;
      const waddleHop = Math.abs(Math.sin(this.walkPhase)) * 5.5;
      const wobbleRot = Math.sin(this.walkPhase) * 0.075;
      this.player.setPosition(this.playerX, this.playerY - waddleHop - this.hopOffset);
      this.player.setRotation(wobbleRot);
      this.playerShadow.setScale(1 - waddleHop * 0.025, 1 - waddleHop * 0.02);
    } else {
      this.walkPhase = 0;
      const breath = Math.sin(this.elapsedSec * 2.8);
      this.player.setPosition(this.playerX, this.playerY - this.hopOffset);
      this.player.setRotation(0);
      this.applyPlayerDisplaySize(1 - breath * 0.014, 1 + breath * 0.022);
      this.playerShadow.setScale(1, 1);
    }

    this.player.setDepth(this.playerY + 8);
    this.playerShadow.setPosition(this.playerX, this.playerY + 3);
    this.playerShadow.setDepth(this.playerY - 4);

    // 2. Sleep Zzz indicator
    const isSleeping = this.currentState.activity === 'sleep' && !this.isMoving;
    this.playerSleepTag.setVisible(isSleeping);
    if (isSleeping) {
      this.playerSleepTag.setPosition(
        this.playerX + 28,
        this.playerY - 68 + Math.sin(this.elapsedSec * 2.4) * 3,
      );
      this.sleepZTimer += dt;
      if (this.sleepZTimer >= 2.2) {
        this.sleepZTimer = 0;
        this.spawnFloatingText(this.playerX + 24, this.playerY - 72, 'Zzz', 'water');
      }
    }

    // 3. Gentle wind sway on crops + bobbing harvest badges
    const bob = Math.sin(this.elapsedSec * 4.1) * 4;
    for (const pv of this.plotVisuals) {
      if (pv.crop.visible) {
        pv.crop.setRotation(Math.sin(this.elapsedSec * 2.1 + pv.tileId * 0.7) * 0.032);
      }
      if (pv.readyBadge.visible) {
        pv.readyBadge.setY(pv.y - pv.h * 0.46 + bob);
      }
    }

    // 4. Clinic alert bounce
    if (this.clinicAlertBadge.visible) {
      const cl = this.layout.landmarks.clinic;
      this.clinicAlertBadge.setY(
        cl.y * WORLD_BASE_HEIGHT - 56 + Math.sin(this.elapsedSec * 5) * 4,
      );
    }

    // 5. Click-to-walk destination ring
    if (this.moveMarkerTimer > 0) {
      this.moveMarkerTimer = Math.max(0, this.moveMarkerTimer - dt);
      const t = 1 - this.moveMarkerTimer / 0.48;
      const mx = (this.moveMarker.getData('x') as number) ?? 0;
      const my = (this.moveMarker.getData('y') as number) ?? 0;
      this.moveMarker.clear();
      if (this.moveMarkerTimer > 0) {
        this.moveMarker.lineStyle(2.5, 0xfff3be, (1 - t) * 0.9);
        this.moveMarker.strokeEllipse(mx, my, 14 + t * 24, 8 + t * 14);
      }
    }
  }

  private updateAmbientEffects(dt: number): void {
    // 1. Cozy oak cottage chimney smoke
    this.chimneyTimer += dt;
    if (this.chimneyTimer >= 1.15) {
      this.chimneyTimer = 0;
      const sx = this.layout.chimneyTip.x * WORLD_BASE_WIDTH;
      const sy = this.layout.chimneyTip.y * WORLD_BASE_HEIGHT;
      const puff = this.add.circle(sx, sy, 7, 0xfff9ee, 0.42).setDepth(1310);
      this.tweens.add({
        targets: puff,
        x: sx + Phaser.Math.Between(18, 42),
        y: sy - Phaser.Math.Between(36, 58),
        scale: 2.3,
        alpha: 0,
        duration: 2400,
        ease: 'Sine.easeOut',
        onComplete: () => puff.destroy(),
      });
    }

    // 2. Lily-pad pond gentle shimmer ripples
    this.pondRippleTimer += dt;
    if (this.pondRippleTimer >= 1.55) {
      this.pondRippleTimer = 0;
      const pc = this.layout.pondCenter;
      const rx =
        (pc.x + Phaser.Math.FloatBetween(-pc.rx * 0.45, pc.rx * 0.45)) * WORLD_BASE_WIDTH;
      const ry =
        (pc.y + Phaser.Math.FloatBetween(-pc.ry * 0.35, pc.ry * 0.35)) * WORLD_BASE_HEIGHT;
      const ring = this.add
        .ellipse(rx, ry, 10, 5, 0xffffff, 0)
        .setStrokeStyle(1.5, 0xd8f5ff, 0.55)
        .setDepth(12);
      this.tweens.add({
        targets: ring,
        scaleX: 2.8,
        scaleY: 2.4,
        alpha: 0,
        duration: 1450,
        ease: 'Sine.easeOut',
        onComplete: () => ring.destroy(),
      });
    }

    // 3. Sunlit golden pollen motes (day) / glowing fireflies (evening & night)
    const phase = getDayPhaseVisual();
    for (const m of this.motes) {
      const t = this.elapsedSec * m.speed + m.phase;
      const x = m.baseX + Math.sin(t) * m.ampX;
      const y = m.baseY + Math.cos(t * 0.85) * m.ampY;
      const pulse = 0.32 + (Math.sin(t * 2.2) + 1) * 0.34;
      m.dot.setPosition(x, y);
      m.glow.setPosition(x, y);
      if (phase.firefliesActive) {
        m.dot.setFillStyle(0xfff59e, pulse);
        m.glow.setVisible(true);
        m.glow.setAlpha(pulse * 0.35);
      } else {
        m.dot.setFillStyle(0xfffbe3, pulse * 0.52);
        m.glow.setVisible(true);
        m.glow.setAlpha(pulse * 0.14);
      }
    }
  }

  private refreshDayLighting(): void {
    const visual = getDayPhaseVisual();
    const alpha =
      visual.phase === 'day'
        ? 0.0
        : visual.phase === 'morning'
          ? 0.08
          : visual.phase === 'evening'
            ? 0.16
            : 0.25;
    this.dayTintOverlay.setFillStyle(visual.overlayColor, alpha);
    for (const pool of this.lanternPools) {
      pool.setVisible(visual.lanternsLit);
    }
  }

  private refreshFarmPlots(): void {
    const tiles = this.currentState.farm;
    for (const pv of this.plotVisuals) {
      const tile = tiles[pv.tileId];
      if (!tile) continue;

      const hash = `${tile.tilled ? 1 : 0}:${tile.watered ? 1 : 0}:${tile.fertilized ? 1 : 0}:${
        tile.cropId ?? ''
      }:${getCropVisualStage(tile)}:${tile.ready ? 1 : 0}`;
      if (hash === pv.lastVisualHash) continue;
      pv.lastVisualHash = hash;

      // Redraw exact isometric diamond soil overlay aligned to the painted dirt bed
      pv.soilGfx.clear();
      if (tile.tilled && pv.poly.length >= 4) {
        const shrunk = pv.poly.map(
          (pt) =>
            new Phaser.Math.Vector2(
              pv.x + (pt.x - pv.x) * 0.84,
              pv.y + (pt.y - pv.y) * 0.84,
            ),
        );
        const fill = tile.watered ? 0x351b0c : 0x693d1d;
        const alpha = tile.watered ? 0.54 : 0.34;
        pv.soilGfx.fillStyle(fill, alpha);
        pv.soilGfx.fillPoints(shrunk, true);

        // Parallel isometric furrow ridges aligned cleanly along edge top -> right
        const top = shrunk[0]!;
        const right = shrunk[1]!;
        const bottom = shrunk[2]!;
        const left = shrunk[3]!;
        pv.soilGfx.lineStyle(2, tile.watered ? 0x220f05 : 0x4b2810, 0.44);
        for (const t of [0.25, 0.5, 0.75]) {
          const sx = Phaser.Math.Linear(top.x, left.x, t);
          const sy = Phaser.Math.Linear(top.y, left.y, t);
          const ex = Phaser.Math.Linear(right.x, bottom.x, t);
          const ey = Phaser.Math.Linear(right.y, bottom.y, t);
          pv.soilGfx.beginPath();
          pv.soilGfx.moveTo(
            Phaser.Math.Linear(sx, ex, 0.14),
            Phaser.Math.Linear(sy, ey, 0.14),
          );
          pv.soilGfx.lineTo(
            Phaser.Math.Linear(sx, ex, 0.86),
            Phaser.Math.Linear(sy, ey, 0.86),
          );
          pv.soilGfx.strokePath();
        }
      }

      if (tile.tilled && tile.fertilized) {
        pv.soilGfx.fillStyle(0xffeb7a, 0.9);
        pv.soilGfx.fillCircle(pv.x - pv.w * 0.18, pv.y - pv.h * 0.06, 2.8);
        pv.soilGfx.fillCircle(pv.x + pv.w * 0.2, pv.y + pv.h * 0.1, 2.5);
        pv.soilGfx.fillCircle(pv.x + pv.w * 0.03, pv.y - pv.h * 0.16, 2.3);
      }

      // Lush HD crop sprite (natural stage 0..3 growth scale is baked into 128×128 bottom-aligned PNGs!)
      if (tile.cropId) {
        const stage = getCropVisualStage(tile);
        const texKey = this.resolveCropTexture(tile.cropId, stage);
        pv.crop.setTexture(texKey);
        const isHd = texKey.startsWith('hd_crop_');
        const targetSize = isHd ? 82 : 52 + stage * 8;
        pv.crop.setDisplaySize(targetSize, targetSize);
        pv.crop.setVisible(true);
        pv.readyBadge.setVisible(tile.ready);
      } else {
        pv.crop.setVisible(false);
        pv.readyBadge.setVisible(false);
      }
    }
  }

  private resolveCropTexture(cropId: CropId, stage: 0 | 1 | 2 | 3): string {
    const hdKey = getHdCropKey(cropId, stage);
    if (this.textures.exists(hdKey)) return hdKey;
    return getCropTextureKey(cropId, stage);
  }

  private resolvePlayerTexture(): string {
    if (!this.isMoving && this.currentState.stage !== 'egg') {
      if (this.currentState.activity === 'sleep' && this.textures.exists('hd_pet_state_sleep')) {
        return 'hd_pet_state_sleep';
      }
      if (this.currentState.activity === 'sick' && this.textures.exists('hd_pet_state_sick')) {
        return 'hd_pet_state_sick';
      }
    }
    const stageKey = getHdPetKey(this.currentState.gender, this.currentState.stage);
    if (this.textures.exists(stageKey)) return stageKey;
    return getPetTextureKey(this.currentState.gender, this.currentState.stage, 'down', 0);
  }

  private refreshPlayerSprite(): void {
    if (!this.player) return;
    const desired = this.resolvePlayerTexture();
    if (this.player.texture.key !== desired && this.textures.exists(desired)) {
      this.player.setTexture(desired);
    }
    this.applyPlayerDisplaySize();
  }

  private refreshPlayerTextureIfNeeded(): void {
    const desired = this.resolvePlayerTexture();
    if (this.player.texture.key !== desired && this.textures.exists(desired)) {
      this.player.setTexture(desired);
      this.applyPlayerDisplaySize();
    }
  }

  private applyPlayerDisplaySize(multX = 1, multY = 1): void {
    // Bottom-aligned 256×256 PNGs already bake natural egg < baby < youth < adult scale!
    const isHd = this.player.texture.key.startsWith('hd_pet_');
    const baseH = isHd ? 106 : 74;
    const tex = this.player.texture.getSourceImage() as
      | HTMLImageElement
      | HTMLCanvasElement
      | undefined;
    const aspect = tex && tex.height > 0 ? tex.width / tex.height : 1;
    this.player.setDisplaySize(baseH * aspect * multX, baseH * multY);
  }

  private refreshClinicAlert(): void {
    const urgent =
      this.currentState.activity === 'sick' ||
      this.currentState.activity === 'clinic' ||
      this.currentState.activity === 'runaway';
    this.clinicAlertBadge.setVisible(urgent);
  }

  // ==================== PROXIMITY & PROMPTS ====================

  private findNearestLandmarkInRange(): LandmarkId | null {
    const ids: LandmarkId[] = ['kitchen', 'shop', 'clinic', 'well'];
    let best: LandmarkId | null = null;
    let bestDist = Infinity;

    for (const id of ids) {
      const lm = this.layout.landmarks[id];
      const d = Phaser.Math.Distance.Between(
        this.playerX,
        this.playerY,
        lm.standX * WORLD_BASE_WIDTH,
        lm.standY * WORLD_BASE_HEIGHT,
      );
      if (d <= 105 && d < bestDist) {
        bestDist = d;
        best = id;
      }
    }
    return best;
  }

  private findNearestPlotInRange(maxDist: number): number | null {
    let bestId: number | null = null;
    let bestDist = Infinity;
    for (const pv of this.plotVisuals) {
      const d = Phaser.Math.Distance.Between(this.playerX, this.playerY, pv.x, pv.y);
      if (d <= maxDist && d < bestDist) {
        bestDist = d;
        bestId = pv.tileId;
      }
    }
    return bestId;
  }

  private updateNearbyPrompt(): void {
    let prompt: NearbyPrompt | null = null;

    if (this.hoveredPlotId !== null) {
      const tile = this.currentState.farm[this.hoveredPlotId];
      if (tile) prompt = this.buildFarmPrompt(tile);
    } else if (this.hoveredLandmarkId !== null) {
      const meta = LANDMARK_META[this.hoveredLandmarkId];
      prompt = {
        kind: 'landmark',
        label: meta.label,
        sublabel: `点击前往并${meta.actionHint}`,
        landmarkId: this.hoveredLandmarkId,
      };
    } else {
      const nearLm = this.findNearestLandmarkInRange();
      if (nearLm) {
        const meta = LANDMARK_META[nearLm];
        prompt = {
          kind: 'landmark',
          label: meta.label,
          sublabel: `按 E 或点击 ${meta.actionHint}`,
          landmarkId: nearLm,
        };
      }
    }

    const key = prompt
      ? `${prompt.kind}:${prompt.landmarkId ?? prompt.tileId}:${prompt.label}:${prompt.sublabel}`
      : '';
    if (key !== this.lastPromptKey) {
      this.lastPromptKey = key;
      this.bridge.onNearbyPromptChange(prompt);
    }
  }

  private buildFarmPrompt(tile: FarmTile): NearbyPrompt {
    if (!tile.tilled) {
      return {
        kind: 'farm',
        tileId: tile.id,
        label: `菜地 #${tile.id + 1} · 未翻土`,
        sublabel: '点击或按 E 翻土开垦',
      };
    }
    if (!tile.cropId) {
      const seedName = CROPS[this.bridge.getSelectedSeed()].name;
      return {
        kind: 'farm',
        tileId: tile.id,
        label: `菜地 #${tile.id + 1} · 已翻土${tile.watered ? ' (湿润)' : ''}`,
        sublabel: `点击或按 E 种下「${seedName}」`,
      };
    }
    const crop = CROPS[tile.cropId];
    if (tile.ready) {
      return {
        kind: 'farm',
        tileId: tile.id,
        label: `${crop.name} · 已成熟`,
        sublabel: '点击或按 E 立刻收获',
      };
    }
    const pct = Math.floor(tile.growthProgress * 100);
    const flags = [tile.watered ? '已浇水' : '可浇水', tile.fertilized ? '已施肥' : '']
      .filter(Boolean)
      .join(' · ');
    return {
      kind: 'farm',
      tileId: tile.id,
      label: `${crop.name} (${pct}%)`,
      sublabel: flags,
    };
  }

  // ==================== PARTICLES & FLOATING TEXT ====================

  private spawnBurstParticles(fx: WorldFxKind, x: number, y: number): void {
    const texMap: Partial<Record<WorldFxKind, string>> = {
      water: 'hd_icon_water',
      fertilize: 'hd_icon_sparkle',
      harvest: 'hd_icon_sparkle',
      heart: 'hd_icon_heart',
      sparkle: 'hd_icon_sparkle',
    };
    const texKey = texMap[fx];
    const hasIcon = Boolean(texKey && this.textures.exists(texKey));
    const count = fx === 'harvest' || fx === 'water' ? 8 : 6;

    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Phaser.Math.FloatBetween(-0.28, 0.28);
      const dist = Phaser.Math.Between(22, 46);
      const targetX = x + Math.cos(angle) * dist;
      const targetY =
        fx === 'water'
          ? y + Phaser.Math.Between(-18, 18)
          : y + Math.sin(angle) * dist - Phaser.Math.Between(12, 26);

      if (hasIcon && texKey) {
        const sprite = this.add.image(x, y, texKey).setDepth(1330);
        sprite.setDisplaySize(16, 16);
        this.tweens.add({
          targets: sprite,
          x: targetX,
          y: targetY,
          alpha: 0,
          scale: sprite.scale * 0.55,
          duration: 560,
          ease: 'Cubic.easeOut',
          onComplete: () => sprite.destroy(),
        });
      } else {
        const color =
          fx === 'till'
            ? i % 2 === 0
              ? 0x8d582d
              : 0x5c3618
            : i % 2 === 0
              ? 0x7bc950
              : 0xd9f29e;
        const puff = this.add.circle(x, y, 4.5, color, 0.92).setDepth(1330);
        this.tweens.add({
          targets: puff,
          x: targetX,
          y: targetY,
          alpha: 0,
          scale: 0.4,
          duration: 500,
          ease: 'Quad.easeOut',
          onComplete: () => puff.destroy(),
        });
      }
    }
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    fx: WorldFxKind,
  ): void {
    const colorMap: Record<WorldFxKind, string> = {
      till: '#ffeab8',
      plant: '#cdf8aa',
      water: '#b5ecff',
      fertilize: '#ffe97a',
      harvest: '#ffe26d',
      heart: '#ffb7c5',
      sparkle: '#fff5be',
    };

    const label = this.add
      .text(x, y, text, {
        fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: '15px',
        fontStyle: 'bold',
        color: colorMap[fx] ?? '#fff6e0',
        stroke: '#3b2116',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(1370);

    this.tweens.add({
      targets: label,
      y: y - 34,
      alpha: 0,
      duration: 1200,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }
}
