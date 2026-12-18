import Phaser from 'phaser';
import { CROPS } from '../core';
import type { CropId, FarmTile, SaveState } from '../core';
import {
  getCropTextureKey,
  getPetTextureKey,
  registerPhaserTextures,
} from '../art/sprites';
import {
  BUSH_PLACEMENTS,
  FLOWER_PLACEMENTS,
  GARDEN_FENCES,
  LANDMARKS,
  LANTERN_POSTS,
  MAP_COLS,
  MAP_ROWS,
  OAK_TREES,
  SPAWN_TILE,
  TILE_SIZE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  createCollisionGrid,
  farmTileIdAt,
  farmTileToGrid,
  findGridPath,
  getDayPhaseVisual,
  getGroundKind,
  pxToTile,
  tileCenterPx,
  type GridPoint,
  type LandmarkId,
  type LandmarkZone,
} from './mapLayout';

export type FarmTool = 'auto' | 'till' | 'plant' | 'water' | 'fertilize' | 'harvest';

export type Direction = 'down' | 'up' | 'left' | 'right';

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
  onFarmInteract: (tileId: number) => FarmActionFeedback;
  onLandmarkInteract: (landmarkId: LandmarkId) => void;
  onPetSelfClick: () => FarmActionFeedback;
  onNearbyPromptChange: (prompt: NearbyPrompt | null) => void;
}

interface FarmVisualSlot {
  tileId: number;
  col: number;
  row: number;
  cx: number;
  cy: number;
  soil: Phaser.GameObjects.Image;
  fertilizerOverlay: Phaser.GameObjects.Image;
  crop: Phaser.GameObjects.Image;
  readyIcon: Phaser.GameObjects.Image;
}

interface FireflyParticle {
  obj: Phaser.GameObjects.Rectangle;
  glow: Phaser.GameObjects.Arc;
  baseX: number;
  baseY: number;
  ampX: number;
  ampY: number;
  speed: number;
  phase: number;
}

interface PendingArrivalAction {
  kind: 'farm' | 'landmark';
  tileId?: number;
  landmarkId?: LandmarkId;
  targetX: number;
  targetY: number;
}

function getCropVisualStage(tile: FarmTile): 0 | 1 | 2 | 3 {
  if (tile.ready || tile.growthProgress >= 1) return 3;
  if (tile.growthProgress >= 0.6) return 2;
  if (tile.growthProgress >= 0.25) return 1;
  return 0;
}

function tileHash(col: number, row: number): number {
  const n = Math.sin(col * 12.9898 + row * 78.233) * 43758.5453;
  return Math.abs(Math.floor((n - Math.floor(n)) * 1000));
}

export class HomesteadScene extends Phaser.Scene {
  private bridge: HomesteadSceneBridge;
  private collisionGrid: boolean[][] = [];
  private currentState: SaveState;
  private sceneReady = false;
  private modalOpen = false;
  private preferredZoom: 1 | 2 | 'auto' = 'auto';

  // Player state
  private player!: Phaser.GameObjects.Image;
  private playerShadow!: Phaser.GameObjects.Ellipse;
  private playerSleepTag!: Phaser.GameObjects.Text;
  private playerSickDot!: Phaser.GameObjects.Arc;
  private playerDir: Direction = 'down';
  private walkAnimTimer = 0;
  private walkFrame: 0 | 1 | 2 = 0;
  private isMoving = false;
  private readonly moveSpeed = 114;

  // Click-to-walk pathing
  private walkPath: GridPoint[] = [];
  private pendingAction: PendingArrivalAction | null = null;
  private moveMarker!: Phaser.GameObjects.Graphics;
  private moveMarkerTimer = 0;

  // World layers & visuals
  private pondTiles: Phaser.GameObjects.Image[] = [];
  private pondAnimTimer = 0;
  private pondFrame: 0 | 1 = 0;
  private farmSlots: FarmVisualSlot[] = [];
  private hoverOutline!: Phaser.GameObjects.Graphics;
  private hoveredFarmTileId: number | null = null;
  private hoveredLandmarkId: LandmarkId | null = null;

  // NPCs & animated ambient props
  private shopkeeperNpc!: Phaser.GameObjects.Image;
  private doctorNpc!: Phaser.GameObjects.Image;
  private clinicAlertIcon!: Phaser.GameObjects.Text;
  private clouds: Phaser.GameObjects.Image[] = [];
  private fireflies: FireflyParticle[] = [];
  private lanternHalos: Phaser.GameObjects.Arc[] = [];
  private dayTintOverlay!: Phaser.GameObjects.Rectangle;
  private chimneyTimer = 0;
  private sleepZTimer = 0;
  private dayCheckTimer = 0;
  private elapsedSec = 0;

  // Input keys (non-capturing so text inputs in React modals work cleanly)
  private keyState: Record<string, boolean> = {};
  private onWindowKeyDown?: (ev: KeyboardEvent) => void;
  private onWindowKeyUp?: (ev: KeyboardEvent) => void;
  private onWindowBlur?: () => void;

  // Last reported nearby prompt to avoid redundant React re-renders
  private lastPromptKey = '';

  constructor(bridge: HomesteadSceneBridge) {
    super({ key: 'HomesteadScene' });
    this.bridge = bridge;
    this.currentState = bridge.getState();
  }

  create(): void {
    this.collisionGrid = createCollisionGrid();
    registerPhaserTextures(this);

    this.cameras.main.setBackgroundColor('#2a4421');
    this.cameras.main.setRoundPixels(true);

    this.buildGroundAndPond();
    this.buildFarmGrid();
    this.buildArchitectureAndProps();
    this.buildLanterns();
    this.buildPlayer();
    this.buildAmbientSkyAndFireflies();
    this.buildDayLightingOverlay();
    this.buildInteractionGraphics();
    this.setupInputs();

    this.cameras.main.startFollow(this.player, true, 0.14, 0.14);
    this.applyCameraZoom();

    this.scale.on('resize', this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanupListeners, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanupListeners, this);

    this.sceneReady = true;
    this.syncState(this.bridge.getState());
  }

  public syncState(state: SaveState): void {
    this.currentState = state;
    if (!this.sceneReady) return;

    this.refreshFarmTiles();
    this.refreshPlayerTexture();
    this.refreshClinicAlert();
    this.updateNearbyPrompt();
  }

  public setModalOpen(open: boolean): void {
    this.modalOpen = open;
    if (open) {
      this.keyState = {};
      this.walkPath = [];
      this.pendingAction = null;
    }
  }

  public setIntegerZoom(zoom: 1 | 2 | 'auto'): void {
    this.preferredZoom = zoom;
    if (this.cameras?.main) {
      this.applyCameraZoom();
    }
  }

  public triggerNearbyAction(): void {
    if (this.modalOpen || !this.player) return;
    const nearLandmark = this.findNearestLandmarkInRange();
    if (nearLandmark) {
      this.executeLandmark(nearLandmark.id);
      return;
    }
    const targetTileId = this.findFacingOrUnderFarmTile();
    if (targetTileId !== null) {
      this.executeFarmTile(targetTileId);
    }
  }

  public spawnWorldEffect(
    fx: WorldFxKind,
    worldX?: number,
    worldY?: number,
    label?: string,
  ): void {
    if (!this.sceneReady) return;
    const x = worldX ?? this.player?.x ?? WORLD_WIDTH / 2;
    const y = worldY ?? (this.player ? this.player.y - 16 : WORLD_HEIGHT / 2);

    this.spawnBurstParticles(fx, x, y);
    if (label) {
      this.spawnFloatingText(x, y - 10, label, fx);
    }
  }

  // ==================== WORLD CONSTRUCTION ====================

  private buildGroundAndPond(): void {
    this.pondTiles = [];

    for (let row = 0; row < MAP_ROWS; row += 1) {
      for (let col = 0; col < MAP_COLS; col += 1) {
        const cx = col * TILE_SIZE + TILE_SIZE / 2;
        const cy = row * TILE_SIZE + TILE_SIZE / 2;
        const kind = getGroundKind(col, row);
        const h = tileHash(col, row);

        if (kind === 'water') {
          const waterImg = this.add
            .image(cx, cy, h % 2 === 0 ? 'tile_water_0' : 'tile_water_1')
            .setDepth(0);
          waterImg.setData('phase', h % 2);
          this.pondTiles.push(waterImg);
          continue;
        }

        if (kind === 'path') {
          const pathKey = h % 3 === 0 ? 'tile_path_1' : 'tile_path_0';
          this.add.image(cx, cy, pathKey).setDepth(0);
          continue;
        }

        const grassVariant = h % 5 === 0 ? 1 : h % 7 === 0 ? 2 : 0;
        this.add.image(cx, cy, `tile_grass_${grassVariant}`).setDepth(0);
      }
    }

    // Soft sandy bank trim around the pond (cols 2..4, rows 10..12)
    const bank = this.add.graphics().setDepth(1);
    bank.lineStyle(2, 0xc9ab72, 0.85);
    bank.strokeRoundedRect(2 * TILE_SIZE - 1, 10 * TILE_SIZE - 1, 3 * TILE_SIZE + 2, 3 * TILE_SIZE + 2, 4);

    // Subtle oak diorama border around the 24×16 homestead world (visible in 1x overview on wide screens)
    const frame = this.add.graphics().setDepth(1450);
    frame.lineStyle(4, 0x3b2116, 1);
    frame.strokeRect(-2, -2, WORLD_WIDTH + 4, WORLD_HEIGHT + 4);
    frame.lineStyle(2, 0x9b5d2b, 0.9);
    frame.strokeRect(-1, -1, WORLD_WIDTH + 2, WORLD_HEIGHT + 2);
  }

  private buildFarmGrid(): void {
    this.farmSlots = [];

    for (let id = 0; id < 12; id += 1) {
      const { col, row } = farmTileToGrid(id);
      const cx = col * TILE_SIZE + TILE_SIZE / 2;
      const cy = row * TILE_SIZE + TILE_SIZE / 2;

      const soil = this.add.image(cx, cy, 'tile_soil_untilled').setDepth(2);
      const fertilizerOverlay = this.add
        .image(cx, cy, 'tile_fertilized')
        .setDepth(3)
        .setVisible(false);
      const crop = this.add
        .image(cx, cy + 12, getCropTextureKey('radish', 0))
        .setOrigin(0.5, 0.92)
        .setDepth(cy + 8)
        .setVisible(false);
      const readyIcon = this.add
        .image(cx, cy - 16, 'icon_harvest_ready')
        .setDepth(1180)
        .setVisible(false);

      this.farmSlots.push({
        tileId: id,
        col,
        row,
        cx,
        cy,
        soil,
        fertilizerOverlay,
        crop,
        readyIcon,
      });
    }
  }

  private buildArchitectureAndProps(): void {
    // 1. Cozy Oak Cottage (128×112 -> cols 2..5, bottom at row 5)
    const cottageX = 2 * TILE_SIZE;
    const cottageBottomY = 5 * TILE_SIZE;
    this.add
      .image(cottageX, cottageBottomY, 'prop_cottage')
      .setOrigin(0, 1)
      .setDepth(cottageBottomY - 4);

    this.createWorldSign(4 * TILE_SIZE, 2 * TILE_SIZE - 6, '橡木小屋 · 厨房');

    // 2. Village Grocery Stall (96×80 -> cols 15..17, bottom at row 5) + Shopkeeper NPC
    const stallX = 15 * TILE_SIZE;
    const stallBottomY = 5 * TILE_SIZE;
    this.add
      .image(stallX, stallBottomY, 'prop_stall')
      .setOrigin(0, 1)
      .setDepth(stallBottomY - 4);

    this.shopkeeperNpc = this.add
      .image(18 * TILE_SIZE + 14, stallBottomY - 2, 'prop_npc_shopkeeper')
      .setOrigin(0.5, 1)
      .setDepth(stallBottomY - 1);

    this.createWorldSign(16.8 * TILE_SIZE, 2 * TILE_SIZE + 8, '村庄杂货铺');

    // 3. Stone Well (48×56 -> col 6, row 10)
    const wellX = 6 * TILE_SIZE + TILE_SIZE / 2;
    const wellBottomY = 11 * TILE_SIZE - 4;
    this.add
      .image(wellX, wellBottomY, 'prop_well')
      .setOrigin(0.5, 1)
      .setDepth(wellBottomY - 2);

    // 4. Town Clinic Doctor & Notice Board Signpost (bottom-right plaza)
    const clinicBottomY = 11 * TILE_SIZE - 2;
    this.doctorNpc = this.add
      .image(15 * TILE_SIZE + 16, clinicBottomY, 'prop_npc_doctor')
      .setOrigin(0.5, 1)
      .setDepth(clinicBottomY - 1);

    this.add
      .image(17 * TILE_SIZE + 16, clinicBottomY, 'prop_signpost')
      .setOrigin(0.5, 1)
      .setDepth(clinicBottomY - 1);

    this.createWorldSign(16.5 * TILE_SIZE, 9 * TILE_SIZE + 4, '诊所与布告栏');

    this.clinicAlertIcon = this.add
      .text(15 * TILE_SIZE + 16, clinicBottomY - 46, '!', {
        fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#fffef5',
        backgroundColor: '#d9483b',
        padding: { x: 4, y: 1 },
      })
      .setOrigin(0.5)
      .setDepth(1210)
      .setVisible(false);

    // 5. Garden Wooden Fences
    for (const fence of GARDEN_FENCES) {
      const cx = fence.col * TILE_SIZE + TILE_SIZE / 2;
      const bottomY = (fence.row + 1) * TILE_SIZE;
      this.add
        .image(cx, bottomY, fence.key)
        .setOrigin(0.5, 1)
        .setDepth(bottomY - 3);
    }

    // 6. Wildflowers (flat ground decor)
    for (const flower of FLOWER_PLACEMENTS) {
      const cx = flower.col * TILE_SIZE + TILE_SIZE / 2;
      const cy = flower.row * TILE_SIZE + TILE_SIZE / 2;
      this.add.image(cx, cy, `prop_flower_${flower.variant}`).setDepth(1.5);
    }

    // 7. Bushes
    for (const bush of BUSH_PLACEMENTS) {
      const cx = bush.col * TILE_SIZE + TILE_SIZE / 2;
      const bottomY = (bush.row + 1) * TILE_SIZE - 2;
      this.add
        .image(cx, bottomY, 'prop_bush')
        .setOrigin(0.5, 1)
        .setDepth(bottomY);
    }

    // 8. Oak Trees framing the pastoral homestead
    for (const tree of OAK_TREES) {
      const cx = tree.col * TILE_SIZE + TILE_SIZE / 2;
      const bottomY = (tree.row + 1) * TILE_SIZE;
      this.add
        .image(cx, bottomY, 'prop_tree_oak')
        .setOrigin(0.5, 1)
        .setDepth(bottomY + 2);
    }
  }

  private createWorldSign(x: number, y: number, text: string): void {
    this.add
      .text(x, y, text, {
        fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#fff6de',
        backgroundColor: 'rgba(59, 33, 22, 0.78)',
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(1150);
  }

  private buildLanterns(): void {
    this.lanternHalos = [];
    for (const pos of LANTERN_POSTS) {
      const x = pos.col * TILE_SIZE + TILE_SIZE / 2;
      const bottomY = (pos.row + 1) * TILE_SIZE - 4;
      const post = this.add.graphics().setDepth(bottomY);
      // Warm oak post
      post.fillStyle(0x3b2116, 1);
      post.fillRect(x - 3, bottomY - 22, 6, 22);
      post.fillStyle(0x8e5224, 1);
      post.fillRect(x - 2, bottomY - 21, 4, 20);
      // Brass lantern cap + glowing glass
      post.fillStyle(0x3b2116, 1);
      post.fillRect(x - 5, bottomY - 27, 10, 6);
      post.fillStyle(0xffdc7a, 1);
      post.fillRect(x - 3, bottomY - 25, 6, 4);

      const halo = this.add
        .circle(x, bottomY - 23, 30, 0xffc85c, 0.22)
        .setDepth(1420)
        .setVisible(false);
      this.lanternHalos.push(halo);
    }
  }

  private buildPlayer(): void {
    const start = tileCenterPx(SPAWN_TILE.col, SPAWN_TILE.row);

    this.playerShadow = this.add
      .ellipse(start.x, start.y + 1, 18, 8, 0x26170c, 0.34)
      .setDepth(start.y - 2);

    const initialKey = getPetTextureKey(
      this.currentState.gender,
      this.currentState.stage,
      'down',
      0,
    );

    this.player = this.add
      .image(start.x, start.y, initialKey)
      .setOrigin(0.5, 0.88)
      .setDepth(start.y + 4);

    this.playerSleepTag = this.add
      .text(start.x + 12, start.y - 22, 'Zzz', {
        fontFamily: 'ui-monospace, Menlo, monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#e8f1ff',
        stroke: '#243054',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(1220)
      .setVisible(false);

    this.playerSickDot = this.add
      .circle(start.x + 11, start.y - 18, 4, 0xf25c4e, 0.95)
      .setStrokeStyle(1.5, 0x3b2116)
      .setDepth(1220)
      .setVisible(false);
  }

  private buildAmbientSkyAndFireflies(): void {
    // Drifting clouds
    this.clouds = [];
    const cloudCoords = [
      { x: 110, y: 58, scale: 1.1 },
      { x: 390, y: 92, scale: 0.95 },
      { x: 640, y: 46, scale: 1.15 },
    ];
    for (const c of cloudCoords) {
      const cloud = this.add
        .image(c.x, c.y, 'prop_cloud')
        .setAlpha(0.24)
        .setScale(c.scale)
        .setDepth(1340);
      this.clouds.push(cloud);
    }

    // Fireflies / sun motes
    this.fireflies = [];
    const spots = [
      { x: 110, y: 340 },
      { x: 155, y: 375 },
      { x: 250, y: 225 },
      { x: 325, y: 260 },
      { x: 380, y: 195 },
      { x: 460, y: 245 },
      { x: 520, y: 345 },
      { x: 590, y: 295 },
      { x: 210, y: 165 },
      { x: 420, y: 370 },
      { x: 635, y: 200 },
      { x: 140, y: 240 },
    ];
    spots.forEach((s, i) => {
      const glow = this.add
        .circle(s.x, s.y, 7, 0xffe478, 0.25)
        .setDepth(1430);
      const obj = this.add
        .rectangle(s.x, s.y, 2, 2, 0xfff8bf, 0.9)
        .setDepth(1431);
      this.fireflies.push({
        obj,
        glow,
        baseX: s.x,
        baseY: s.y,
        ampX: 12 + (i % 4) * 5,
        ampY: 8 + (i % 3) * 4,
        speed: 0.7 + (i % 5) * 0.16,
        phase: i * 1.1,
      });
    });
  }

  private buildDayLightingOverlay(): void {
    this.dayTintOverlay = this.add
      .rectangle(0, 0, WORLD_WIDTH, WORLD_HEIGHT, 0xfff5d6, 0.02)
      .setOrigin(0, 0)
      .setDepth(1400);
    this.refreshDayLighting();
  }

  private buildInteractionGraphics(): void {
    this.hoverOutline = this.add.graphics().setDepth(1160);
    this.moveMarker = this.add.graphics().setDepth(1155);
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
        // Manual keyboard movement cancels click-to-walk smoothly
        this.walkPath = [];
        this.pendingAction = null;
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
    this.applyCameraZoom();
  }

  private applyCameraZoom(): void {
    const cam = this.cameras.main;
    const vw = this.scale.width;
    const vh = this.scale.height;

    let zoom: 1 | 2;
    if (this.preferredZoom === 'auto') {
      zoom = vw >= 620 && vh >= 340 ? 2 : 1;
    } else {
      zoom = this.preferredZoom;
    }

    cam.setZoom(zoom);

    // Center symmetrically on any axis where the viewport exceeds the zoomed world size
    const visibleW = vw / zoom;
    const visibleH = vh / zoom;
    const padX = Math.max(0, (visibleW - WORLD_WIDTH) / 2);
    const padY = Math.max(0, (visibleH - WORLD_HEIGHT) / 2);
    cam.setBounds(-padX, -padY, WORLD_WIDTH + padX * 2, WORLD_HEIGHT + padY * 2);

    const targetX =
      visibleW >= WORLD_WIDTH
        ? WORLD_WIDTH / 2
        : (this.player?.x ?? WORLD_WIDTH / 2);
    const targetY =
      visibleH >= WORLD_HEIGHT
        ? WORLD_HEIGHT / 2
        : (this.player?.y ?? WORLD_HEIGHT / 2);
    cam.centerOn(targetX, targetY);
  }

  // ==================== POINTER INTERACTION ====================

  private handlePointerHover(worldX: number, worldY: number): void {
    if (worldX < 0 || worldX >= WORLD_WIDTH || worldY < 0 || worldY >= WORLD_HEIGHT) {
      this.clearHover();
      return;
    }
    const { col, row } = pxToTile(worldX, worldY);
    const tileId = farmTileIdAt(col, row);
    const landmark = this.landmarkAtTile(col, row);

    this.hoveredFarmTileId = tileId;
    this.hoveredLandmarkId = landmark?.id ?? null;

    this.hoverOutline.clear();

    if (tileId !== null) {
      const slot = this.farmSlots[tileId];
      if (slot) {
        const x = slot.col * TILE_SIZE;
        const y = slot.row * TILE_SIZE;
        this.hoverOutline.lineStyle(2, 0xfff5c2, 0.95);
        this.hoverOutline.strokeRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
      }
      this.input.setDefaultCursor('pointer');
    } else if (landmark) {
      const x = landmark.clickMinCol * TILE_SIZE;
      const y = landmark.clickMinRow * TILE_SIZE;
      const w = (landmark.clickMaxCol - landmark.clickMinCol + 1) * TILE_SIZE;
      const h = (landmark.clickMaxRow - landmark.clickMinRow + 1) * TILE_SIZE;
      this.hoverOutline.lineStyle(2, 0xffe49e, 0.72);
      this.hoverOutline.strokeRoundedRect(x + 2, y + 2, w - 4, h - 4, 4);
      this.input.setDefaultCursor('pointer');
    } else {
      this.input.setDefaultCursor('default');
    }
  }

  private clearHover(): void {
    this.hoveredFarmTileId = null;
    this.hoveredLandmarkId = null;
    this.hoverOutline?.clear();
    this.input?.setDefaultCursor('default');
  }

  private handleWorldClick(worldX: number, worldY: number): void {
    if (worldX < 0 || worldX >= WORLD_WIDTH || worldY < 0 || worldY >= WORLD_HEIGHT) {
      return;
    }
    // 1. Direct click on the Acorn Sprite -> Pet / Warm Egg!
    const distToPlayer = Phaser.Math.Distance.Between(
      worldX,
      worldY,
      this.player.x,
      this.player.y - 10,
    );
    if (distToPlayer <= 20) {
      const result = this.bridge.onPetSelfClick();
      this.playPlayerHop();
      this.spawnWorldEffect(
        result.fx ?? 'heart',
        this.player.x,
        this.player.y - 22,
        result.floatingText,
      );
      return;
    }

    const { col, row } = pxToTile(worldX, worldY);

    // 2. Clicked a Farm Tile (0..11)
    const tileId = farmTileIdAt(col, row);
    if (tileId !== null) {
      const center = tileCenterPx(col, row);
      const dist = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        center.x,
        center.y,
      );

      if (dist <= 58) {
        this.faceTowards(center.x, center.y);
        this.executeFarmTile(tileId);
      } else {
        this.walkToTile({ col, row }, {
          kind: 'farm',
          tileId,
          targetX: center.x,
          targetY: center.y,
        });
      }
      return;
    }

    // 3. Clicked a Landmark (Cottage, Stall/Shopkeeper, Clinic/Board, Well)
    const landmark = this.landmarkAtTile(col, row);
    if (landmark) {
      const anchorX = landmark.anchorCol * TILE_SIZE + TILE_SIZE / 2;
      const anchorY = landmark.anchorRow * TILE_SIZE + TILE_SIZE / 2;
      const dist = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        anchorX,
        anchorY,
      );

      if (dist <= landmark.interactRadiusPx + 12) {
        this.faceTowards(anchorX, anchorY);
        this.executeLandmark(landmark.id);
      } else {
        const stand = { col: landmark.standCol, row: landmark.standRow };
        const standPx = tileCenterPx(stand.col, stand.row);
        this.walkToTile(stand, {
          kind: 'landmark',
          landmarkId: landmark.id,
          targetX: standPx.x,
          targetY: standPx.y,
        });
      }
      return;
    }

    // 4. Clicked normal walkable ground -> smooth BFS click-to-walk!
    this.walkToTile({ col, row }, null);
    this.showClickRipple(worldX, worldY);
  }

  private walkToTile(goal: GridPoint, arrival: PendingArrivalAction | null): void {
    const start = pxToTile(this.player.x, this.player.y);
    if (start.col === goal.col && start.row === goal.row) {
      this.walkPath = [];
      this.pendingAction = null;
      if (arrival) {
        this.completePendingAction(arrival);
      }
      return;
    }

    const path = findGridPath(this.collisionGrid, start, goal);
    if (path.length === 0) {
      if (arrival) {
        // Fallback if already adjacent
        this.completePendingAction(arrival);
      }
      return;
    }
    this.walkPath = path;
    this.pendingAction = arrival;
  }

  private showClickRipple(x: number, y: number): void {
    this.moveMarkerTimer = 0.45;
    this.moveMarker.clear();
    this.moveMarker.lineStyle(2, 0xfff3be, 0.9);
    this.moveMarker.strokeCircle(x, y, 7);
    this.moveMarker.setData('x', x);
    this.moveMarker.setData('y', y);
  }

  private completePendingAction(action: PendingArrivalAction): void {
    if (action.kind === 'farm' && action.tileId !== undefined) {
      this.faceTowards(action.targetX, action.targetY);
      this.executeFarmTile(action.tileId);
    } else if (action.kind === 'landmark' && action.landmarkId) {
      this.executeLandmark(action.landmarkId);
    }
  }

  private executeFarmTile(tileId: number): void {
    const slot = this.farmSlots[tileId];
    const feedback = this.bridge.onFarmInteract(tileId);
    this.playPlayerHop();

    if (slot) {
      if (feedback.fx) {
        this.spawnBurstParticles(feedback.fx, slot.cx, slot.cy - 4);
      }
      if (feedback.floatingText) {
        this.spawnFloatingText(
          slot.cx,
          slot.cy - 18,
          feedback.floatingText,
          feedback.ok ? feedback.fx ?? 'sparkle' : 'till',
        );
      }
    }
  }

  private executeLandmark(landmarkId: LandmarkId): void {
    if (landmarkId === 'well') {
      const wellX = 6 * TILE_SIZE + TILE_SIZE / 2;
      const wellY = 10 * TILE_SIZE + 8;
      this.spawnBurstParticles('water', wellX, wellY);
      this.spawnFloatingText(wellX, wellY - 16, '打满清甜井水!', 'water');
    }
    this.bridge.onLandmarkInteract(landmarkId);
  }

  // ==================== UPDATE LOOP (60fps) ====================

  update(_time: number, delta: number): void {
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
      vx = (vx / len) * this.moveSpeed;
      vy = (vy / len) * this.moveSpeed;
      this.updateFacingFromVector(vx, vy);
      this.moveWithCollision(vx * dt, vy * dt);
      this.isMoving = true;
      return;
    }

    // Click-to-walk BFS path follower
    if (this.walkPath.length > 0) {
      // Stop slightly early if approaching a farm tile target and already comfortably in reach
      if (this.pendingAction?.kind === 'farm') {
        const distToFarm = Phaser.Math.Distance.Between(
          this.player.x,
          this.player.y,
          this.pendingAction.targetX,
          this.pendingAction.targetY,
        );
        if (distToFarm <= 44) {
          const action = this.pendingAction;
          this.walkPath = [];
          this.pendingAction = null;
          this.isMoving = false;
          this.completePendingAction(action);
          return;
        }
      }

      const nextNode = this.walkPath[0]!;
      const target = tileCenterPx(nextNode.col, nextNode.row);
      const dx = target.x - this.player.x;
      const dy = target.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      const step = this.moveSpeed * dt;

      if (dist <= step + 2) {
        this.player.setPosition(target.x, target.y);
        this.walkPath.shift();
        if (this.walkPath.length === 0 && this.pendingAction) {
          const action = this.pendingAction;
          this.pendingAction = null;
          this.completePendingAction(action);
        }
      } else {
        const mx = (dx / dist) * step;
        const my = (dy / dist) * step;
        this.updateFacingFromVector(dx, dy);
        this.player.setPosition(this.player.x + mx, this.player.y + my);
      }

      this.syncPlayerAccessories();
      this.isMoving = true;
      return;
    }

    this.isMoving = false;
  }

  private moveWithCollision(dx: number, dy: number): void {
    const radius = 8;

    if (dx !== 0) {
      const nextX = Phaser.Math.Clamp(
        this.player.x + dx,
        TILE_SIZE + radius,
        WORLD_WIDTH - TILE_SIZE - radius,
      );
      if (!this.collidesAt(nextX, this.player.y, radius)) {
        this.player.x = nextX;
      }
    }

    if (dy !== 0) {
      const nextY = Phaser.Math.Clamp(
        this.player.y + dy,
        TILE_SIZE + radius,
        WORLD_HEIGHT - TILE_SIZE - radius,
      );
      if (!this.collidesAt(this.player.x, nextY, radius)) {
        this.player.y = nextY;
      }
    }

    this.syncPlayerAccessories();
  }

  private collidesAt(x: number, y: number, radius: number): boolean {
    const samplePoints = [
      { x: x - radius, y: y - 4 },
      { x: x + radius, y: y - 4 },
      { x: x - radius, y: y + 5 },
      { x: x + radius, y: y + 5 },
    ];
    for (const pt of samplePoints) {
      const { col, row } = pxToTile(pt.x, pt.y);
      if (this.collisionGrid[row]?.[col]) {
        return true;
      }
    }
    return false;
  }

  private syncPlayerAccessories(): void {
    this.player.setDepth(this.player.y + 4);
    this.playerShadow.setPosition(this.player.x, this.player.y + 1);
    this.playerShadow.setDepth(this.player.y - 2);
    this.playerSleepTag.setPosition(
      this.player.x + 12,
      this.player.y - 24 + Math.sin(this.elapsedSec * 2.5) * 2,
    );
    this.playerSickDot.setPosition(this.player.x + 11, this.player.y - 20);
  }

  private updateFacingFromVector(vx: number, vy: number): void {
    if (Math.abs(vx) > Math.abs(vy)) {
      this.playerDir = vx < 0 ? 'left' : 'right';
    } else if (vy !== 0) {
      this.playerDir = vy < 0 ? 'up' : 'down';
    }
  }

  private faceTowards(targetX: number, targetY: number): void {
    this.updateFacingFromVector(targetX - this.player.x, targetY - this.player.y);
    this.refreshPlayerTexture();
  }

  private playPlayerHop(): void {
    this.tweens.killTweensOf(this.player);
    this.player.setScale(1, 1);
    this.tweens.add({
      targets: this.player,
      scaleX: 1.08,
      scaleY: 0.92,
      duration: 75,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  // ==================== VISUAL SYNC & AMBIENT ====================

  private updateAnimations(dt: number): void {
    // Player walk frame stepping
    if (this.isMoving) {
      this.walkAnimTimer += dt;
      if (this.walkAnimTimer >= 0.14) {
        this.walkAnimTimer = 0;
        this.walkFrame = this.walkFrame === 1 ? 2 : 1;
        this.refreshPlayerTexture();
      }
    } else if (this.walkFrame !== 0) {
      this.walkFrame = 0;
      this.walkAnimTimer = 0;
      this.refreshPlayerTexture();
    }

    // Pond water shimmer
    this.pondAnimTimer += dt;
    if (this.pondAnimTimer >= 0.65) {
      this.pondAnimTimer = 0;
      this.pondFrame = this.pondFrame === 0 ? 1 : 0;
      for (const tile of this.pondTiles) {
        const phase = (tile.getData('phase') as number) ?? 0;
        const frame = (this.pondFrame + phase) % 2;
        tile.setTexture(frame === 0 ? 'tile_water_0' : 'tile_water_1');
      }
    }

    // Ready-to-harvest bobbing icons & fertilizer sparkle
    const bob = Math.sin(this.elapsedSec * 4.2) * 3;
    const sparkleAlpha = 0.55 + Math.sin(this.elapsedSec * 3.4) * 0.35;
    for (const slot of this.farmSlots) {
      if (slot.readyIcon.visible) {
        slot.readyIcon.setY(slot.cy - 17 + bob);
      }
      if (slot.fertilizerOverlay.visible) {
        slot.fertilizerOverlay.setAlpha(sparkleAlpha);
      }
    }

    // Friendly NPC idle breathing bob
    const npcBob = Math.sin(this.elapsedSec * 2.2) * 1.2;
    this.shopkeeperNpc.setY(5 * TILE_SIZE - 2 + npcBob);
    this.doctorNpc.setY(11 * TILE_SIZE - 2 - npcBob);

    if (this.clinicAlertIcon.visible) {
      this.clinicAlertIcon.setY(11 * TILE_SIZE - 46 + Math.sin(this.elapsedSec * 5) * 3);
    }

    // Click destination ring fade
    if (this.moveMarkerTimer > 0) {
      this.moveMarkerTimer = Math.max(0, this.moveMarkerTimer - dt);
      const t = 1 - this.moveMarkerTimer / 0.45;
      const mx = (this.moveMarker.getData('x') as number) ?? 0;
      const my = (this.moveMarker.getData('y') as number) ?? 0;
      this.moveMarker.clear();
      if (this.moveMarkerTimer > 0) {
        this.moveMarker.lineStyle(2, 0xfff3be, 1 - t);
        this.moveMarker.strokeCircle(mx, my, 5 + t * 8);
      }
    }

    // Sleep Zzz & Sick pulse
    this.playerSleepTag.setVisible(this.currentState.activity === 'sleep');
    this.playerSickDot.setVisible(this.currentState.activity === 'sick');
    if (this.currentState.activity === 'sleep') {
      this.sleepZTimer += dt;
      if (this.sleepZTimer >= 1.8) {
        this.sleepZTimer = 0;
        this.spawnFloatingText(this.player.x + 10, this.player.y - 24, 'Zzz', 'water');
      }
    }

    this.syncPlayerAccessories();
  }

  private updateAmbientEffects(dt: number): void {
    // Drifting clouds
    for (let i = 0; i < this.clouds.length; i += 1) {
      const cloud = this.clouds[i]!;
      cloud.x += (6 + i * 2.2) * dt;
      if (cloud.x > WORLD_WIDTH + 64) {
        cloud.x = -64;
      }
    }

    // Cottage chimney warm smoke puffs
    this.chimneyTimer += dt;
    if (this.chimneyTimer >= 1.35) {
      this.chimneyTimer = 0;
      const smokeX = 2 * TILE_SIZE + 98;
      const smokeY = 5 * TILE_SIZE - 102;
      const puff = this.add
        .rectangle(smokeX, smokeY, 5, 5, 0xfff8eb, 0.55)
        .setDepth(1320);
      this.tweens.add({
        targets: puff,
        x: smokeX + Phaser.Math.Between(6, 16),
        y: smokeY - Phaser.Math.Between(22, 34),
        scaleX: 1.8,
        scaleY: 1.8,
        alpha: 0,
        duration: 1900,
        ease: 'Sine.easeOut',
        onComplete: () => puff.destroy(),
      });
    }

    // Fireflies (glowing at dusk/night) or subtle sunlit pollen motes (day)
    const phase = getDayPhaseVisual();
    for (const f of this.fireflies) {
      const t = this.elapsedSec * f.speed + f.phase;
      const x = f.baseX + Math.sin(t) * f.ampX;
      const y = f.baseY + Math.cos(t * 0.85) * f.ampY;
      const pulse = 0.35 + (Math.sin(t * 2.4) + 1) * 0.32;
      f.obj.setPosition(x, y);
      f.glow.setPosition(x, y);
      if (phase.firefliesActive) {
        f.obj.setFillStyle(0xfff6a8, pulse);
        f.glow.setVisible(true);
        f.glow.setAlpha(pulse * 0.35);
      } else {
        f.obj.setFillStyle(0xfffdf0, pulse * 0.35);
        f.glow.setVisible(false);
      }
    }
  }

  private refreshDayLighting(): void {
    const visual = getDayPhaseVisual();
    this.dayTintOverlay.setFillStyle(visual.overlayColor, visual.overlayAlpha);
    for (const halo of this.lanternHalos) {
      halo.setVisible(visual.lanternsLit);
    }
  }

  private refreshFarmTiles(): void {
    const tiles = this.currentState.farm;
    for (const slot of this.farmSlots) {
      const tile = tiles[slot.tileId];
      if (!tile) continue;

      if (!tile.tilled) {
        slot.soil.setTexture('tile_soil_untilled');
      } else if (tile.watered) {
        slot.soil.setTexture('tile_soil_watered');
      } else {
        slot.soil.setTexture('tile_soil_tilled');
      }

      slot.fertilizerOverlay.setVisible(tile.tilled && tile.fertilized);

      if (tile.cropId) {
        const cropStage = getCropVisualStage(tile);
        slot.crop.setTexture(getCropTextureKey(tile.cropId, cropStage));
        slot.crop.setVisible(true);
        slot.readyIcon.setVisible(tile.ready);
      } else {
        slot.crop.setVisible(false);
        slot.readyIcon.setVisible(false);
      }
    }
  }

  private refreshPlayerTexture(): void {
    if (!this.player) return;
    const key = getPetTextureKey(
      this.currentState.gender,
      this.currentState.stage,
      this.playerDir,
      this.walkFrame,
    );
    if (this.textures.exists(key)) {
      this.player.setTexture(key);
    }
  }

  private refreshClinicAlert(): void {
    const urgent =
      this.currentState.activity === 'sick' ||
      this.currentState.activity === 'clinic' ||
      this.currentState.activity === 'runaway';
    this.clinicAlertIcon.setVisible(urgent);
  }

  // ==================== PROXIMITY & PROMPTS ====================

  private landmarkAtTile(col: number, row: number): LandmarkZone | null {
    for (const lm of LANDMARKS) {
      if (
        col >= lm.clickMinCol &&
        col <= lm.clickMaxCol &&
        row >= lm.clickMinRow &&
        row <= lm.clickMaxRow
      ) {
        return lm;
      }
    }
    return null;
  }

  private findNearestLandmarkInRange(): LandmarkZone | null {
    let closest: LandmarkZone | null = null;
    let closestDist = Infinity;

    for (const lm of LANDMARKS) {
      const ax = lm.anchorCol * TILE_SIZE + TILE_SIZE / 2;
      const ay = lm.anchorRow * TILE_SIZE + TILE_SIZE / 2;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, ax, ay);
      if (d <= lm.interactRadiusPx && d < closestDist) {
        closestDist = d;
        closest = lm;
      }
    }
    return closest;
  }

  private findFacingOrUnderFarmTile(): number | null {
    const here = pxToTile(this.player.x, this.player.y);
    const under = farmTileIdAt(here.col, here.row);
    if (under !== null) return under;

    const offsets: Record<Direction, [number, number]> = {
      down: [0, 1],
      up: [0, -1],
      left: [-1, 0],
      right: [1, 0],
    };
    const [dc, dr] = offsets[this.playerDir];
    return farmTileIdAt(here.col + dc, here.row + dr);
  }

  private updateNearbyPrompt(): void {
    if (!this.player) return;

    let prompt: NearbyPrompt | null = null;

    // Prioritize hovered farm tile tooltip when hovering directly
    if (this.hoveredFarmTileId !== null) {
      const tile = this.currentState.farm[this.hoveredFarmTileId];
      if (tile) {
        prompt = this.buildFarmPrompt(tile);
      }
    } else if (this.hoveredLandmarkId !== null) {
      const lm = LANDMARKS.find((l) => l.id === this.hoveredLandmarkId);
      if (lm) {
        prompt = {
          kind: 'landmark',
          label: lm.label,
          sublabel: `点击前往并${lm.actionHint}`,
          landmarkId: lm.id,
        };
      }
    } else {
      const near = this.findNearestLandmarkInRange();
      if (near) {
        prompt = {
          kind: 'landmark',
          label: near.label,
          sublabel: `按 E 或点击 ${near.actionHint}`,
          landmarkId: near.id,
        };
      } else {
        const farmId = this.findFacingOrUnderFarmTile();
        if (farmId !== null) {
          const tile = this.currentState.farm[farmId];
          if (tile) {
            prompt = this.buildFarmPrompt(tile);
          }
        }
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
        label: `${crop.name} · 已成熟！`,
        sublabel: '点击或按 E 立刻收获',
      };
    }
    const pct = Math.floor(tile.growthProgress * 100);
    const flags = [
      tile.watered ? '已浇水' : '需浇水',
      tile.fertilized ? '已施肥' : '',
    ]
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
    const textureMap: Partial<Record<WorldFxKind, string>> = {
      water: 'icon_water_drop',
      fertilize: 'icon_sparkle',
      harvest: 'icon_sparkle',
      heart: 'icon_heart',
      sparkle: 'icon_sparkle',
    };
    const texKey = textureMap[fx];
    const count = fx === 'harvest' || fx === 'sparkle' ? 8 : 6;

    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Phaser.Math.FloatBetween(-0.3, 0.3);
      const dist = Phaser.Math.Between(12, 24);
      const targetX = x + Math.cos(angle) * dist;
      const targetY = y + Math.sin(angle) * dist - Phaser.Math.Between(6, 14);

      if (texKey && this.textures.exists(texKey)) {
        const sprite = this.add
          .image(x, y, texKey)
          .setScale(0.75)
          .setDepth(1300);
        this.tweens.add({
          targets: sprite,
          x: targetX,
          y: targetY,
          alpha: 0,
          scale: 0.45,
          duration: 520,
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
        const px = this.add
          .rectangle(x, y, 4, 4, color, 1)
          .setDepth(1300);
        this.tweens.add({
          targets: px,
          x: targetX,
          y: targetY,
          alpha: 0,
          duration: 460,
          ease: 'Quad.easeOut',
          onComplete: () => px.destroy(),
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
      till: '#ffe9b8',
      plant: '#c8f7a6',
      water: '#aee8ff',
      fertilize: '#ffe77a',
      harvest: '#ffdf6b',
      heart: '#ffb3c1',
      sparkle: '#fff3ba',
    };

    const label = this.add
      .text(x, y, text, {
        fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: colorMap[fx] ?? '#fff6e0',
        stroke: '#3b2116',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(1360);

    this.tweens.add({
      targets: label,
      y: y - 24,
      alpha: 0,
      duration: 1150,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }
}
