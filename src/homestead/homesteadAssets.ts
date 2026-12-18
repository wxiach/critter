import type { CropId, Gender, GrowthStage, ItemId, PetActivity } from '../core';

export const WORLD_BASE_WIDTH = 1280;
export const WORLD_BASE_HEIGHT = 720;

export type UiIconKey =
  | 'stat-hunger'
  | 'stat-clean'
  | 'stat-mood'
  | 'stat-energy'
  | 'coin'
  | 'tool-auto'
  | 'tool-hoe'
  | 'tool-water'
  | 'tool-fertilizer'
  | 'tool-basket'
  | 'nav-backpack'
  | 'nav-kitchen'
  | 'nav-shop'
  | 'nav-clinic'
  | 'btn-save'
  | 'btn-gear'
  | 'btn-fastforward'
  | 'care-bath'
  | 'care-tea'
  | 'care-lamp';

export interface NormPoint {
  x: number;
  y: number;
}

export interface NormRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface NormalizedPlotBox {
  id: number;
  row: number;
  col: number;
  /** Exact center X in 0..1 normalized map coordinates */
  cx: number;
  /** Exact center Y in 0..1 normalized map coordinates */
  cy: number;
  /** Bounding width in 0..1 normalized map coordinates */
  w: number;
  /** Bounding height in 0..1 normalized map coordinates */
  h: number;
  /** Exact 4-corner isometric polygon [top, right, bottom, left] in 0..1 normalized coordinates */
  polygon: NormPoint[];
}

export interface NormalizedAnchor {
  x: number;
  y: number;
  standX: number;
  standY: number;
  radius: number;
  bounds?: NormRect;
}

export type NormalizedObstacle =
  | { id?: string; shape: 'rect'; x: number; y: number; w: number; h: number }
  | { id?: string; shape: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { id?: string; shape: 'circle'; cx: number; cy: number; r: number };

export interface NormalizedHomesteadLayout {
  mapWidth: number;
  mapHeight: number;
  mapBaseUrl: string;
  plots: NormalizedPlotBox[];
  landmarks: {
    kitchen: NormalizedAnchor;
    shop: NormalizedAnchor;
    clinic: NormalizedAnchor;
    well: NormalizedAnchor;
  };
  gardenCenter: NormPoint;
  chimneyTip: NormPoint;
  pondCenter: { x: number; y: number; rx: number; ry: number };
  spawn: NormPoint;
  walkBounds: { minX: number; maxX: number; minY: number; maxY: number };
  obstacles: NormalizedObstacle[];
}

export function getUiIconUrl(key: UiIconKey): string {
  return `/assets/icons/${key}.png`;
}

export function getCropAssetUrl(cropId: CropId, stage: 0 | 1 | 2 | 3): string {
  return `/assets/crops/${cropId}-${stage}.png`;
}

export function getPetStageAssetUrl(gender: Gender, stage: GrowthStage): string {
  if (stage === 'egg') return '/assets/pet/egg.png';
  return `/assets/pet/${gender}-${stage}.png`;
}

export function getPetStateAssetUrl(activity: PetActivity): string | null {
  switch (activity) {
    case 'happy':
      return '/assets/pet/state-happy.png';
    case 'eating':
      return '/assets/pet/state-eating.png';
    case 'bath':
      return '/assets/pet/state-bath.png';
    case 'sick':
      return '/assets/pet/state-sick.png';
    case 'sleep':
      return '/assets/pet/state-sleep.png';
    case 'study':
      return '/assets/pet/state-study.png';
    default:
      return null;
  }
}

export function getPetPortraitUrl(
  gender: Gender,
  stage: GrowthStage,
  variant: 'closeup' | 'full' = 'full',
): string {
  if (stage === 'egg') return '/assets/pet/egg.png';
  if (variant === 'closeup') {
    return `/assets/pet/portrait-${gender}.png`;
  }
  return `/assets/pet/${gender}-${stage}.png`;
}

export function getHdItemIconUrl(itemId: ItemId): string | null {
  switch (itemId) {
    case 'seed_radish':
    case 'crop_radish':
      return getCropAssetUrl('radish', 3);
    case 'seed_lettuce':
    case 'crop_lettuce':
      return getCropAssetUrl('lettuce', 3);
    case 'seed_strawberry':
    case 'crop_strawberry':
      return getCropAssetUrl('strawberry', 3);
    case 'seed_pumpkin':
    case 'crop_pumpkin':
      return getCropAssetUrl('pumpkin', 3);
    case 'strawberry_pie':
      return getUiIconUrl('stat-hunger');
    case 'soap':
      return getUiIconUrl('care-bath');
    case 'herbal_tea':
      return getUiIconUrl('care-tea');
    case 'fertilizer':
      return getUiIconUrl('tool-fertilizer');
    case 'gift_ribbon':
      return getUiIconUrl('stat-mood');
    default:
      return null;
  }
}

function makeFallbackDiamond(cx: number, cy: number, w: number, h: number): NormPoint[] {
  return [
    { x: cx, y: cy - h * 0.5 },
    { x: cx + w * 0.5, y: cy },
    { x: cx, y: cy + h * 0.5 },
    { x: cx - w * 0.5, y: cy },
  ];
}

/**
 * Exact measured defaults matching `public/assets/manifest.json` so frame 1 is already aligned
 * before the async manifest fetch completes.
 */
export function createDefaultHomesteadLayout(): NormalizedHomesteadLayout {
  const plots: NormalizedPlotBox[] = [
    {
      id: 0,
      row: 0,
      col: 0,
      cx: 0.4081,
      cy: 0.6043,
      w: 0.0852,
      h: 0.0861,
      polygon: [
        { x: 0.3981, y: 0.5636 },
        { x: 0.4504, y: 0.616 },
        { x: 0.4173, y: 0.6504 },
        { x: 0.3645, y: 0.5953 },
      ],
    },
    {
      id: 1,
      row: 0,
      col: 1,
      cx: 0.4522,
      cy: 0.5647,
      w: 0.0867,
      h: 0.0819,
      polygon: [
        { x: 0.4427, y: 0.5233 },
        { x: 0.4957, y: 0.5727 },
        { x: 0.4577, y: 0.6061 },
        { x: 0.4082, y: 0.5564 },
      ],
    },
    {
      id: 2,
      row: 0,
      col: 2,
      cx: 0.5119,
      cy: 0.5053,
      w: 0.0852,
      h: 0.0806,
      polygon: [
        { x: 0.4969, y: 0.4668 },
        { x: 0.5543, y: 0.516 },
        { x: 0.5222, y: 0.5475 },
        { x: 0.4684, y: 0.4908 },
      ],
    },
    {
      id: 3,
      row: 0,
      col: 3,
      cx: 0.5552,
      cy: 0.467,
      w: 0.0844,
      h: 0.0806,
      polygon: [
        { x: 0.5441, y: 0.4276 },
        { x: 0.598, y: 0.4755 },
        { x: 0.5643, y: 0.5087 },
        { x: 0.5129, y: 0.4563 },
      ],
    },
    {
      id: 4,
      row: 1,
      col: 0,
      cx: 0.4818,
      cy: 0.6703,
      w: 0.0813,
      h: 0.0792,
      polygon: [
        { x: 0.4673, y: 0.6306 },
        { x: 0.523, y: 0.6783 },
        { x: 0.49, y: 0.7101 },
        { x: 0.441, y: 0.6619 },
      ],
    },
    {
      id: 5,
      row: 1,
      col: 1,
      cx: 0.524,
      cy: 0.6296,
      w: 0.082,
      h: 0.0806,
      polygon: [
        { x: 0.5198, y: 0.5897 },
        { x: 0.5644, y: 0.6396 },
        { x: 0.533, y: 0.6712 },
        { x: 0.4817, y: 0.6217 },
      ],
    },
    {
      id: 6,
      row: 1,
      col: 2,
      cx: 0.5811,
      cy: 0.574,
      w: 0.0836,
      h: 0.0819,
      polygon: [
        { x: 0.5734, y: 0.5329 },
        { x: 0.6238, y: 0.5825 },
        { x: 0.5918, y: 0.6155 },
        { x: 0.5395, y: 0.5662 },
      ],
    },
    {
      id: 7,
      row: 1,
      col: 3,
      cx: 0.6258,
      cy: 0.5339,
      w: 0.0836,
      h: 0.0819,
      polygon: [
        { x: 0.6161, y: 0.4927 },
        { x: 0.6676, y: 0.5422 },
        { x: 0.6363, y: 0.5753 },
        { x: 0.5832, y: 0.5259 },
      ],
    },
    {
      id: 8,
      row: 2,
      col: 0,
      cx: 0.5494,
      cy: 0.7381,
      w: 0.0828,
      h: 0.0806,
      polygon: [
        { x: 0.5378, y: 0.697 },
        { x: 0.591, y: 0.7464 },
        { x: 0.5545, y: 0.7784 },
        { x: 0.5074, y: 0.7286 },
      ],
    },
    {
      id: 9,
      row: 2,
      col: 1,
      cx: 0.5917,
      cy: 0.696,
      w: 0.0844,
      h: 0.0833,
      polygon: [
        { x: 0.5843, y: 0.6551 },
        { x: 0.6347, y: 0.7062 },
        { x: 0.601, y: 0.7393 },
        { x: 0.5496, y: 0.6884 },
      ],
    },
    {
      id: 10,
      row: 2,
      col: 2,
      cx: 0.6515,
      cy: 0.6405,
      w: 0.0836,
      h: 0.0833,
      polygon: [
        { x: 0.6394, y: 0.5985 },
        { x: 0.6925, y: 0.6551 },
        { x: 0.6638, y: 0.6821 },
        { x: 0.6082, y: 0.6314 },
      ],
    },
    {
      id: 11,
      row: 2,
      col: 3,
      cx: 0.6943,
      cy: 0.5981,
      w: 0.0852,
      h: 0.0819,
      polygon: [
        { x: 0.6832, y: 0.5581 },
        { x: 0.7379, y: 0.6061 },
        { x: 0.7042, y: 0.6406 },
        { x: 0.652, y: 0.5897 },
      ],
    },
  ];

  return {
    mapWidth: WORLD_BASE_WIDTH,
    mapHeight: WORLD_BASE_HEIGHT,
    mapBaseUrl: '/assets/homestead/map-base.png',
    plots,
    landmarks: {
      kitchen: {
        x: 0.295,
        y: 0.425,
        standX: 0.325,
        standY: 0.465,
        radius: 0.085,
        bounds: { x: 0.105, y: 0.08, w: 0.265, h: 0.385 },
      },
      shop: {
        x: 0.775,
        y: 0.325,
        standX: 0.72,
        standY: 0.415,
        radius: 0.095,
        bounds: { x: 0.64, y: 0.055, w: 0.275, h: 0.39 },
      },
      clinic: {
        x: 0.895,
        y: 0.73,
        standX: 0.81,
        standY: 0.775,
        radius: 0.08,
        bounds: { x: 0.835, y: 0.62, w: 0.14, h: 0.22 },
      },
      well: {
        x: 0.115,
        y: 0.665,
        standX: 0.225,
        standY: 0.625,
        radius: 0.075,
        bounds: { x: 0.065, y: 0.575, w: 0.265, h: 0.365 },
      },
    },
    gardenCenter: { x: 0.5523, y: 0.6018 },
    chimneyTip: { x: 0.298, y: 0.068 },
    pondCenter: { x: 0.195, y: 0.825, rx: 0.13, ry: 0.105 },
    spawn: { x: 0.44, y: 0.445 },
    walkBounds: { minX: 0.08, maxX: 0.92, minY: 0.22, maxY: 0.93 },
    obstacles: [
      { id: 'cottage', shape: 'rect', x: 0.095, y: 0.06, w: 0.275, h: 0.385 },
      { id: 'shop', shape: 'rect', x: 0.64, y: 0.05, w: 0.285, h: 0.38 },
      { id: 'pond', shape: 'ellipse', cx: 0.195, cy: 0.825, rx: 0.14, ry: 0.115 },
      { id: 'well', shape: 'circle', cx: 0.112, cy: 0.665, r: 0.048 },
      { id: 'clinicBoard', shape: 'rect', x: 0.88, y: 0.625, w: 0.095, h: 0.205 },
      { id: 'doctorNpc', shape: 'circle', cx: 0.865, cy: 0.775, r: 0.028 },
    ],
  };
}

export async function loadHomesteadLayout(): Promise<NormalizedHomesteadLayout> {
  const fallback = createDefaultHomesteadLayout();
  try {
    const res = await fetch('/assets/manifest.json', { cache: 'no-cache' });
    if (!res.ok) return fallback;
    const raw = (await res.json()) as Record<string, unknown>;
    return parseManifestLayout(raw, fallback);
  } catch {
    return fallback;
  }
}

function asNum(v: unknown, def: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : def;
}

function parseRect(raw: unknown): NormRect | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.x === 'number' &&
    typeof r.y === 'number' &&
    typeof r.w === 'number' &&
    typeof r.h === 'number'
  ) {
    return { x: r.x, y: r.y, w: r.w, h: r.h };
  }
  return undefined;
}

function parseAnchor(raw: unknown, fallback: NormalizedAnchor): NormalizedAnchor {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  return {
    x: asNum(obj.x ?? obj.cx, fallback.x),
    y: asNum(obj.y ?? obj.cy, fallback.y),
    standX: asNum(obj.standX ?? obj.walkX, fallback.standX),
    standY: asNum(obj.standY ?? obj.walkY, fallback.standY),
    radius: asNum(obj.r ?? obj.radius, fallback.radius),
    bounds: parseRect(obj.bounds) ?? fallback.bounds,
  };
}

function parseObstacles(raw: unknown, fallback: NormalizedObstacle[]): NormalizedObstacle[] {
  if (!Array.isArray(raw) || raw.length === 0) return fallback;
  const parsed: NormalizedObstacle[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const id = typeof o.id === 'string' ? o.id : undefined;
    if (
      o.shape === 'rect' &&
      typeof o.x === 'number' &&
      typeof o.y === 'number' &&
      typeof o.w === 'number' &&
      typeof o.h === 'number'
    ) {
      parsed.push({ id, shape: 'rect', x: o.x, y: o.y, w: o.w, h: o.h });
    } else if (
      o.shape === 'ellipse' &&
      typeof o.cx === 'number' &&
      typeof o.cy === 'number' &&
      typeof o.rx === 'number' &&
      typeof o.ry === 'number'
    ) {
      parsed.push({ id, shape: 'ellipse', cx: o.cx, cy: o.cy, rx: o.rx, ry: o.ry });
    } else if (
      o.shape === 'circle' &&
      typeof o.cx === 'number' &&
      typeof o.cy === 'number' &&
      typeof o.r === 'number'
    ) {
      parsed.push({ id, shape: 'circle', cx: o.cx, cy: o.cy, r: o.r });
    }
  }
  return parsed.length > 0 ? parsed : fallback;
}

function parseManifestLayout(
  raw: Record<string, unknown>,
  fallback: NormalizedHomesteadLayout,
): NormalizedHomesteadLayout {
  const hs = (raw.homestead ?? raw.map ?? raw) as Record<string, unknown>;
  const mapBaseUrl =
    typeof hs.mapBase === 'string'
      ? hs.mapBase
      : typeof hs.image === 'string'
        ? hs.image
        : fallback.mapBaseUrl;

  const mapWidth = asNum(hs.width ?? hs.mapWidth, fallback.mapWidth);
  const mapHeight = asNum(hs.height ?? hs.mapHeight, fallback.mapHeight);

  let plots = fallback.plots;
  const rawPlots = hs.plots as unknown;
  if (Array.isArray(rawPlots) && rawPlots.length >= 12) {
    plots = rawPlots.slice(0, 12).map((item, index) => {
      const p = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const def = fallback.plots[index]!;
      const cx = asNum(p.cx ?? p.x, def.cx);
      const cy = asNum(p.cy ?? p.y, def.cy);
      const w = asNum(p.w ?? p.width, def.w);
      const h = asNum(p.h ?? p.height, def.h);
      let polygon = def.polygon;
      if (Array.isArray(p.polygon) && p.polygon.length >= 4) {
        const pts = p.polygon
          .filter(
            (pt): pt is Record<string, unknown> =>
              Boolean(pt && typeof pt === 'object' && typeof (pt as { x?: unknown }).x === 'number'),
          )
          .map((pt) => ({ x: pt.x as number, y: pt.y as number }));
        if (pts.length >= 4) polygon = pts;
      } else if (polygon.length < 4) {
        polygon = makeFallbackDiamond(cx, cy, w, h);
      }
      return {
        id: typeof p.id === 'number' ? p.id : index,
        row: typeof p.row === 'number' ? p.row : Math.floor(index / 4),
        col: typeof p.col === 'number' ? p.col : index % 4,
        cx,
        cy,
        w,
        h,
        polygon,
      };
    });
  }

  const rawLm = (hs.landmarks ?? {}) as Record<string, unknown>;
  const cottageObj = (rawLm.cottageDoor ?? rawLm.kitchen) as Record<string, unknown> | undefined;
  const wellObj = (rawLm.pondWell ?? rawLm.well) as Record<string, unknown> | undefined;

  const kitchen = parseAnchor(cottageObj, fallback.landmarks.kitchen);
  const shop = parseAnchor(rawLm.shopStall ?? rawLm.shop, fallback.landmarks.shop);
  const clinic = parseAnchor(rawLm.clinicBoard ?? rawLm.clinic, fallback.landmarks.clinic);
  const well = parseAnchor(wellObj, fallback.landmarks.well);

  const smokeRaw = (cottageObj?.smokeOrigin ?? hs.chimneyTip) as
    | Record<string, unknown>
    | undefined;
  const chimneyTip = smokeRaw
    ? { x: asNum(smokeRaw.x, fallback.chimneyTip.x), y: asNum(smokeRaw.y, fallback.chimneyTip.y) }
    : fallback.chimneyTip;

  const pondRaw = (wellObj?.pondCenter ?? hs.pondCenter) as Record<string, unknown> | undefined;
  const pondCenter = pondRaw
    ? {
        x: asNum(pondRaw.x, fallback.pondCenter.x),
        y: asNum(pondRaw.y, fallback.pondCenter.y),
        rx: asNum(pondRaw.rx, fallback.pondCenter.rx),
        ry: asNum(pondRaw.ry, fallback.pondCenter.ry),
      }
    : fallback.pondCenter;

  const gcRaw = rawLm.gardenCenter as Record<string, unknown> | undefined;
  const gardenCenter = gcRaw
    ? { x: asNum(gcRaw.x, fallback.gardenCenter.x), y: asNum(gcRaw.y, fallback.gardenCenter.y) }
    : fallback.gardenCenter;

  const spawnRaw = hs.spawnPoint as Record<string, unknown> | undefined;
  const spawn = spawnRaw
    ? { x: asNum(spawnRaw.x, fallback.spawn.x), y: asNum(spawnRaw.y, fallback.spawn.y) }
    : fallback.spawn;

  const wbRaw = hs.walkBounds as Record<string, unknown> | undefined;
  const walkBounds = wbRaw
    ? {
        minX: asNum(wbRaw.minX, fallback.walkBounds.minX),
        maxX: asNum(wbRaw.maxX, fallback.walkBounds.maxX),
        minY: asNum(wbRaw.minY, fallback.walkBounds.minY),
        maxY: asNum(wbRaw.maxY, fallback.walkBounds.maxY),
      }
    : fallback.walkBounds;

  const obstacles = parseObstacles(hs.obstacles, fallback.obstacles);

  return {
    mapWidth,
    mapHeight,
    mapBaseUrl,
    plots,
    landmarks: { kitchen, shop, clinic, well },
    gardenCenter,
    chimneyTip,
    pondCenter,
    spawn,
    walkBounds,
    obstacles,
  };
}
