import type { CropId, Gender, GrowthStage, ItemId, PetActivity } from '../core/types';

export type UiIconId =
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

export const UI_ICON_URLS: Record<UiIconId, string> = {
  'stat-hunger': '/assets/icons/stat-hunger.png',
  'stat-clean': '/assets/icons/stat-clean.png',
  'stat-mood': '/assets/icons/stat-mood.png',
  'stat-energy': '/assets/icons/stat-energy.png',
  coin: '/assets/icons/coin.png',
  'tool-auto': '/assets/icons/tool-auto.png',
  'tool-hoe': '/assets/icons/tool-hoe.png',
  'tool-water': '/assets/icons/tool-water.png',
  'tool-fertilizer': '/assets/icons/tool-fertilizer.png',
  'tool-basket': '/assets/icons/tool-basket.png',
  'nav-backpack': '/assets/icons/nav-backpack.png',
  'nav-kitchen': '/assets/icons/nav-kitchen.png',
  'nav-shop': '/assets/icons/nav-shop.png',
  'nav-clinic': '/assets/icons/nav-clinic.png',
  'btn-save': '/assets/icons/btn-save.png',
  'btn-gear': '/assets/icons/btn-gear.png',
  'btn-fastforward': '/assets/icons/btn-fastforward.png',
  'care-bath': '/assets/icons/care-bath.png',
  'care-tea': '/assets/icons/care-tea.png',
  'care-lamp': '/assets/icons/care-lamp.png',
};

export interface ManifestPoint {
  x: number;
  y: number;
}

export interface ManifestPlot {
  id: number;
  row: number;
  col: number;
  x: number;
  y: number;
  w: number;
  h: number;
  polygon?: ManifestPoint[];
}

export interface ManifestLandmark {
  x: number;
  y: number;
  r?: number;
  standX?: number;
  standY?: number;
  bounds?: { x: number; y: number; w: number; h: number };
  smokeOrigin?: ManifestPoint;
  pondCenter?: { x: number; y: number; rx: number; ry: number };
}

export interface AssetManifest {
  version?: number;
  homestead?: {
    mapBase?: string;
    width?: number;
    height?: number;
    layout?: string;
    spawnPoint?: ManifestPoint;
    walkBounds?: { minX: number; maxX: number; minY: number; maxY: number };
    gardenGates?: Array<{ id: string; x: number; y: number }>;
    obstacles?: Array<Record<string, unknown>>;
    plots?: ManifestPlot[];
    landmarks?: Record<string, ManifestLandmark>;
  };
  pet?: Record<string, string>;
  crops?: Record<string, string>;
  icons?: Record<string, string>;
}

const PET_STATE_URLS: Partial<Record<PetActivity, string>> = {
  happy: '/assets/pet/state-happy.png',
  eating: '/assets/pet/state-eating.png',
  bath: '/assets/pet/state-bath.png',
  sick: '/assets/pet/state-sick.png',
  sleep: '/assets/pet/state-sleep.png',
  study: '/assets/pet/state-study.png',
};

const ITEM_HD_ICON_MAP: Partial<Record<ItemId, string>> = {
  crop_radish: '/assets/crops/radish-3.png',
  crop_lettuce: '/assets/crops/lettuce-3.png',
  crop_strawberry: '/assets/crops/strawberry-3.png',
  crop_pumpkin: '/assets/crops/pumpkin-3.png',
  strawberry_pie: '/assets/icons/stat-hunger.png',
  soap: '/assets/icons/care-bath.png',
  herbal_tea: '/assets/icons/care-tea.png',
  fertilizer: '/assets/icons/tool-fertilizer.png',
};

export function getUiIconUrl(id: UiIconId): string {
  return UI_ICON_URLS[id];
}

export function getPetStageAssetUrl(gender: Gender, stage: GrowthStage): string {
  if (stage === 'egg') return '/assets/pet/egg.png';
  return `/assets/pet/${gender}-${stage}.png`;
}

export function getPetStateAssetUrl(activity: PetActivity): string | null {
  return PET_STATE_URLS[activity] ?? null;
}

export function getPetPortraitAssetUrl(gender: Gender, stage: GrowthStage): string {
  if (stage === 'egg') return '/assets/pet/egg.png';
  return `/assets/pet/portrait-${gender}.png`;
}

export function getCropAssetUrl(cropId: CropId, stage: 0 | 1 | 2 | 3): string {
  return `/assets/crops/${cropId}-${stage}.png`;
}

export function getPreferredItemIconUrl(itemId: ItemId): string | null {
  return ITEM_HD_ICON_MAP[itemId] ?? null;
}

/**
 * Resolves which HD transparent PNG URL represents the current Desktop Pet visual.
 * Returns null for activities without a dedicated PNG (falls back cleanly to procedural pixel art).
 */
export function resolveDesktopPetAssetUrl(
  gender: Gender,
  stage: GrowthStage,
  activity: PetActivity,
): string | null {
  if (stage === 'egg') {
    return '/assets/pet/egg.png';
  }
  if (activity === 'clinic') {
    return '/assets/pet/state-sick.png';
  }
  if (activity === 'runaway') {
    return null; // Procedural cutout signpost + goodbye note
  }
  const stateUrl = getPetStateAssetUrl(activity);
  if (stateUrl) return stateUrl;
  return getPetStageAssetUrl(gender, stage);
}

type ImageStatus = 'loading' | 'ready' | 'error';

interface CachedImageEntry {
  img: HTMLImageElement;
  status: ImageStatus;
}

const imageCache = new Map<string, CachedImageEntry>();
const assetListeners = new Set<() => void>();

function notifyAssetListeners(): void {
  for (const listener of assetListeners) {
    try {
      listener();
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function subscribeAssetLoads(listener: () => void): () => void {
  assetListeners.add(listener);
  return () => {
    assetListeners.delete(listener);
  };
}

/**
 * Loads (or returns cached) an HTMLImageElement for a public PNG asset.
 * Returns the HTMLImageElement immediately ONLY when fully decoded & ready,
 * so Canvas renderers can fall back seamlessly with zero blank frames.
 */
export function getLoadedAssetImage(url: string | null): HTMLImageElement | null {
  if (!url || typeof Image === 'undefined') return null;

  let entry = imageCache.get(url);
  if (!entry) {
    const img = new Image();
    img.decoding = 'async';
    entry = { img, status: 'loading' };
    imageCache.set(url, entry);

    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        entry!.status = 'ready';
      } else {
        entry!.status = 'error';
      }
      notifyAssetListeners();
    };
    img.onerror = () => {
      entry!.status = 'error';
      notifyAssetListeners();
    };
    img.src = url;
  }

  return entry.status === 'ready' ? entry.img : null;
}

export function getAssetImageStatus(url: string): ImageStatus {
  const entry = imageCache.get(url);
  if (!entry) {
    getLoadedAssetImage(url);
    return 'loading';
  }
  return entry.status;
}

/**
 * Preloads all Desktop Pet stage PNGs, 6 cutout state PNGs, portraits, and UI icons
 * so switching states or opening the quick-care menu is 100% instantaneous.
 */
export function preloadPetAssets(): void {
  if (typeof Image === 'undefined') return;
  const urls: string[] = [
    '/assets/pet/egg.png',
    '/assets/pet/boy-baby.png',
    '/assets/pet/boy-youth.png',
    '/assets/pet/boy-adult.png',
    '/assets/pet/girl-baby.png',
    '/assets/pet/girl-youth.png',
    '/assets/pet/girl-adult.png',
    '/assets/pet/portrait-boy.png',
    '/assets/pet/portrait-girl.png',
    '/assets/pet/state-happy.png',
    '/assets/pet/state-eating.png',
    '/assets/pet/state-bath.png',
    '/assets/pet/state-sick.png',
    '/assets/pet/state-sleep.png',
    '/assets/pet/state-study.png',
    ...Object.values(UI_ICON_URLS),
  ];

  for (const url of urls) {
    getLoadedAssetImage(url);
  }
}

let manifestPromise: Promise<AssetManifest | null> | null = null;

export function loadAssetManifest(): Promise<AssetManifest | null> {
  if (typeof fetch === 'undefined') return Promise.resolve(null);
  if (!manifestPromise) {
    manifestPromise = fetch('/assets/manifest.json')
      .then((res) => (res.ok ? (res.json() as Promise<AssetManifest>) : null))
      .catch(() => null);
  }
  return manifestPromise;
}
