// Pure map geometry, collision grid, BFS pathfinding, and day-phase helpers for Critter Homestead.

export const MAP_COLS = 24;
export const MAP_ROWS = 16;
export const TILE_SIZE = 32;
export const WORLD_WIDTH = MAP_COLS * TILE_SIZE; // 768
export const WORLD_HEIGHT = MAP_ROWS * TILE_SIZE; // 512

// 12-plot Starter Garden (3 rows × 4 cols, matches core FarmTile ids 0..11)
export const GARDEN_ORIGIN_COL = 8;
export const GARDEN_ORIGIN_ROW = 6;
export const GARDEN_COLS = 4;
export const GARDEN_ROWS = 3;

export type GroundKind = 'grass' | 'path' | 'water' | 'farm';

export type LandmarkId = 'kitchen' | 'shop' | 'clinic' | 'well';

export interface GridPoint {
  col: number;
  row: number;
}

export interface LandmarkZone {
  id: LandmarkId;
  label: string;
  actionHint: string;
  /** Center tile for proximity & label placement */
  anchorCol: number;
  anchorRow: number;
  /** Clickable world bounding box (in tiles, inclusive) */
  clickMinCol: number;
  clickMaxCol: number;
  clickMinRow: number;
  clickMaxRow: number;
  /** Best walkable tile to stand when interacting */
  standCol: number;
  standRow: number;
  /** Distance in pixels to show keyboard E prompt */
  interactRadiusPx: number;
}

export const LANDMARKS: LandmarkZone[] = [
  {
    id: 'kitchen',
    label: '橡木小屋 · 厨房',
    actionHint: '打开自宅厨房与休整',
    anchorCol: 3.5,
    anchorRow: 4.9,
    clickMinCol: 2,
    clickMaxCol: 5,
    clickMinRow: 2,
    clickMaxRow: 5,
    standCol: 4,
    standRow: 5,
    interactRadiusPx: 66,
  },
  {
    id: 'shop',
    label: '村庄杂货铺',
    actionHint: '与杂货店老板交易',
    anchorCol: 16.5,
    anchorRow: 4.9,
    clickMinCol: 15,
    clickMaxCol: 18,
    clickMinRow: 2,
    clickMaxRow: 5,
    standCol: 16,
    standRow: 5,
    interactRadiusPx: 72,
  },
  {
    id: 'clinic',
    label: '小镇诊所与布告栏',
    actionHint: '查看诊所照料与小镇布告',
    anchorCol: 16,
    anchorRow: 10.2,
    clickMinCol: 15,
    clickMaxCol: 17,
    clickMinRow: 9,
    clickMaxRow: 10,
    standCol: 16,
    standRow: 11,
    interactRadiusPx: 68,
  },
  {
    id: 'well',
    label: '清泉石井',
    actionHint: '打一桶清甜井水',
    anchorCol: 6,
    anchorRow: 10,
    clickMinCol: 6,
    clickMaxCol: 6,
    clickMinRow: 9,
    clickMaxRow: 10,
    standCol: 7,
    standRow: 10,
    interactRadiusPx: 54,
  },
];

export interface FencePiece {
  col: number;
  row: number;
  key: 'prop_fence_h' | 'prop_fence_v' | 'prop_fence_post';
}

export const GARDEN_FENCES: FencePiece[] = [
  // Top fence (row 5, cols 7..12)
  { col: 7, row: 5, key: 'prop_fence_post' },
  { col: 8, row: 5, key: 'prop_fence_h' },
  { col: 9, row: 5, key: 'prop_fence_h' },
  { col: 10, row: 5, key: 'prop_fence_h' },
  { col: 11, row: 5, key: 'prop_fence_h' },
  { col: 12, row: 5, key: 'prop_fence_post' },
  // Left fence (col 7, rows 6, 8; row 7 is open west gate)
  { col: 7, row: 6, key: 'prop_fence_v' },
  { col: 7, row: 8, key: 'prop_fence_v' },
  { col: 7, row: 9, key: 'prop_fence_post' },
  // Right fence (col 12, rows 6, 8; row 7 is open east gate)
  { col: 12, row: 6, key: 'prop_fence_v' },
  { col: 12, row: 8, key: 'prop_fence_v' },
  { col: 12, row: 9, key: 'prop_fence_post' },
  // Bottom fence (row 9, cols 8 & 11; cols 9..10 are wide south gate)
  { col: 8, row: 9, key: 'prop_fence_h' },
  { col: 11, row: 9, key: 'prop_fence_h' },
];

export interface TreePlacement {
  col: number;
  row: number;
}

// Oak trees framing the pastoral homestead perimeter (trunk sits at col, row)
export const OAK_TREES: TreePlacement[] = [
  // North forest edge
  { col: 1, row: 1 },
  { col: 7, row: 1 },
  { col: 10, row: 1 },
  { col: 13, row: 1 },
  { col: 19, row: 1 },
  { col: 22, row: 1 },
  // West meadow woods
  { col: 0, row: 4 },
  { col: 0, row: 8 },
  { col: 0, row: 12 },
  // East orchard woods
  { col: 21, row: 4 },
  { col: 22, row: 7 },
  { col: 20, row: 10 },
  { col: 22, row: 13 },
  // South forest edge
  { col: 1, row: 14 },
  { col: 5, row: 14 },
  { col: 9, row: 14 },
  { col: 13, row: 14 },
  { col: 17, row: 14 },
  { col: 20, row: 14 },
];

export const BUSH_PLACEMENTS: GridPoint[] = [
  { col: 1, row: 6 },
  { col: 6, row: 3 },
  { col: 14, row: 3 },
  { col: 19, row: 5 },
  { col: 19, row: 9 },
  { col: 2, row: 13 },
  { col: 7, row: 13 },
  { col: 12, row: 13 },
  { col: 18, row: 12 },
];

export interface FlowerPlacement {
  col: number;
  row: number;
  variant: 0 | 1 | 2;
}

export const FLOWER_PLACEMENTS: FlowerPlacement[] = [
  { col: 2, row: 6, variant: 0 },
  { col: 5, row: 8, variant: 1 },
  { col: 6, row: 5, variant: 2 },
  { col: 8, row: 3, variant: 0 },
  { col: 11, row: 3, variant: 2 },
  { col: 13, row: 4, variant: 1 },
  { col: 14, row: 8, variant: 0 },
  { col: 18, row: 7, variant: 2 },
  { col: 19, row: 7, variant: 1 },
  { col: 5, row: 12, variant: 0 },
  { col: 8, row: 12, variant: 2 },
  { col: 13, row: 12, variant: 1 },
  { col: 18, row: 11, variant: 0 },
  { col: 11, row: 4, variant: 1 },
];

export const LANTERN_POSTS: GridPoint[] = [
  { col: 5, row: 5 },
  { col: 13, row: 6 },
  { col: 14, row: 10 },
  { col: 5, row: 12 },
];

export const SPAWN_TILE: GridPoint = { col: 10, row: 9 };

export function farmTileIdAt(col: number, row: number): number | null {
  const c = col - GARDEN_ORIGIN_COL;
  const r = row - GARDEN_ORIGIN_ROW;
  if (c >= 0 && c < GARDEN_COLS && r >= 0 && r < GARDEN_ROWS) {
    return r * GARDEN_COLS + c;
  }
  return null;
}

export function farmTileToGrid(tileId: number): GridPoint {
  const r = Math.floor(tileId / GARDEN_COLS);
  const c = tileId % GARDEN_COLS;
  return {
    col: GARDEN_ORIGIN_COL + c,
    row: GARDEN_ORIGIN_ROW + r,
  };
}

export function isPondTile(col: number, row: number): boolean {
  return col >= 2 && col <= 4 && row >= 10 && row <= 12;
}

export function isPathTile(col: number, row: number): boolean {
  // Cottage porch & west link to garden gate
  if (row === 5 && (col === 3 || col === 4)) return true;
  if (col === 4 && row >= 5 && row <= 7) return true;
  if (row === 7 && col >= 4 && col <= 7) return true;
  // East garden gate -> crossroads -> shop & clinic
  if (row === 7 && col >= 12 && col <= 15) return true;
  if (col === 15 && row >= 6 && row <= 7) return true;
  if (row === 6 && col >= 15 && col <= 17) return true;
  if (row === 5 && (col === 16 || col === 17)) return true;
  // Crossroads south down to clinic plaza
  if (col === 13 && row >= 7 && row <= 11) return true;
  // Garden south gate down to main south boulevard
  if ((col === 9 || col === 10) && row >= 9 && row <= 11) return true;
  // Main south boulevard linking well, garden, and clinic
  if (row === 11 && col >= 6 && col <= 17) return true;
  if (col === 6 && row >= 8 && row <= 9) return true;
  if (row === 9 && col >= 5 && col <= 6) return true;
  return false;
}

export function getGroundKind(col: number, row: number): GroundKind {
  if (farmTileIdAt(col, row) !== null) return 'farm';
  if (isPondTile(col, row)) return 'water';
  if (isPathTile(col, row)) return 'path';
  return 'grass';
}

/**
 * Builds the 24×16 static walkability grid (true = blocked / solid).
 */
export function createCollisionGrid(): boolean[][] {
  const blocked: boolean[][] = Array.from({ length: MAP_ROWS }, () =>
    Array<boolean>(MAP_COLS).fill(false),
  );

  const mark = (col: number, row: number) => {
    if (col >= 0 && col < MAP_COLS && row >= 0 && row < MAP_ROWS) {
      blocked[row][col] = true;
    }
  };

  // Perimeter borders
  for (let c = 0; c < MAP_COLS; c++) {
    mark(c, 0);
    mark(c, MAP_ROWS - 1);
  }
  for (let r = 0; r < MAP_ROWS; r++) {
    mark(0, r);
    mark(MAP_COLS - 1, r);
  }

  // Oak Cottage footprint (cols 2..5, rows 2..4)
  for (let r = 2; r <= 4; r++) {
    for (let c = 2; c <= 5; c++) {
      mark(c, r);
    }
  }

  // Village Grocery Stall + Shopkeeper footprint (cols 15..18, rows 3..4)
  for (let r = 3; r <= 4; r++) {
    for (let c = 15; c <= 18; c++) {
      mark(c, r);
    }
  }

  // Pond water tiles (cols 2..4, rows 10..12)
  for (let r = 10; r <= 12; r++) {
    for (let c = 2; c <= 4; c++) {
      mark(c, r);
    }
  }

  // Stone well
  mark(6, 10);

  // Clinic Doctor & Town Notice Board
  mark(15, 10);
  mark(17, 10);

  // Garden fences
  for (const fence of GARDEN_FENCES) {
    mark(fence.col, fence.row);
  }

  // Oak tree trunks
  for (const tree of OAK_TREES) {
    mark(tree.col, tree.row);
  }

  // Bushes
  for (const bush of BUSH_PLACEMENTS) {
    mark(bush.col, bush.row);
  }

  return blocked;
}

export function tileCenterPx(col: number, row: number): { x: number; y: number } {
  return {
    x: col * TILE_SIZE + TILE_SIZE / 2,
    y: row * TILE_SIZE + TILE_SIZE / 2,
  };
}

export function pxToTile(x: number, y: number): GridPoint {
  return {
    col: Math.max(0, Math.min(MAP_COLS - 1, Math.floor(x / TILE_SIZE))),
    row: Math.max(0, Math.min(MAP_ROWS - 1, Math.floor(y / TILE_SIZE))),
  };
}

/**
 * Finds the nearest walkable tile to `target` (useful when clicking a solid building/well).
 */
export function findNearestWalkable(
  blocked: boolean[][],
  target: GridPoint,
  from: GridPoint,
): GridPoint | null {
  if (
    target.col >= 0 &&
    target.col < MAP_COLS &&
    target.row >= 0 &&
    target.row < MAP_ROWS &&
    !blocked[target.row][target.col]
  ) {
    return target;
  }

  let best: GridPoint | null = null;
  let bestScore = Infinity;

  for (let radius = 1; radius <= 3; radius++) {
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        const c = target.col + dc;
        const r = target.row + dr;
        if (c < 0 || c >= MAP_COLS || r < 0 || r >= MAP_ROWS) continue;
        if (blocked[r][c]) continue;
        const distToTarget = Math.abs(dc) + Math.abs(dr);
        const distToFrom = Math.hypot(c - from.col, r - from.row);
        const score = distToTarget * 10 + distToFrom;
        if (score < bestScore) {
          bestScore = score;
          best = { col: c, row: r };
        }
      }
    }
    if (best) return best;
  }

  return null;
}

/**
 * Fast 4-directional BFS pathfinder on the 24×16 grid.
 * Returns a sequence of GridPoints (excluding start, including goal).
 */
export function findGridPath(
  blocked: boolean[][],
  start: GridPoint,
  rawGoal: GridPoint,
): GridPoint[] {
  const goal = findNearestWalkable(blocked, rawGoal, start);
  if (!goal) return [];
  if (start.col === goal.col && start.row === goal.row) return [];

  const visited: boolean[][] = Array.from({ length: MAP_ROWS }, () =>
    Array<boolean>(MAP_COLS).fill(false),
  );
  const parent = new Map<number, number>();
  const encode = (c: number, r: number) => r * MAP_COLS + c;
  const decode = (k: number): GridPoint => ({
    col: k % MAP_COLS,
    row: Math.floor(k / MAP_COLS),
  });

  const queue: GridPoint[] = [start];
  visited[start.row][start.col] = true;

  const dirs: ReadonlyArray<readonly [number, number]> = [
    [0, 1],
    [0, -1],
    [-1, 0],
    [1, 0],
  ];

  let found = false;
  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr.col === goal.col && curr.row === goal.row) {
      found = true;
      break;
    }
    for (const [dc, dr] of dirs) {
      const nc = curr.col + dc;
      const nr = curr.row + dr;
      if (nc < 0 || nc >= MAP_COLS || nr < 0 || nr >= MAP_ROWS) continue;
      if (visited[nr][nc] || blocked[nr][nc]) continue;
      visited[nr][nc] = true;
      parent.set(encode(nc, nr), encode(curr.col, curr.row));
      queue.push({ col: nc, row: nr });
    }
  }

  if (!found) return [];

  const path: GridPoint[] = [];
  let cursor = encode(goal.col, goal.row);
  const startKey = encode(start.col, start.row);
  while (cursor !== startKey) {
    path.push(decode(cursor));
    const prev = parent.get(cursor);
    if (prev === undefined) break;
    cursor = prev;
  }
  path.reverse();
  return path;
}

export interface DayPhaseVisual {
  phase: 'morning' | 'day' | 'evening' | 'night';
  label: string;
  icon: string;
  overlayColor: number;
  overlayAlpha: number;
  firefliesActive: boolean;
  lanternsLit: boolean;
}

export function getDayPhaseVisual(date: Date = new Date()): DayPhaseVisual {
  const hour = date.getHours();
  if (hour >= 5 && hour < 9) {
    return {
      phase: 'morning',
      label: '晨光',
      icon: 'morning',
      overlayColor: 0xffd28a,
      overlayAlpha: 0.1,
      firefliesActive: false,
      lanternsLit: false,
    };
  }
  if (hour >= 9 && hour < 17) {
    return {
      phase: 'day',
      label: '晴昼',
      icon: 'day',
      overlayColor: 0xfff5d6,
      overlayAlpha: 0.02,
      firefliesActive: false,
      lanternsLit: false,
    };
  }
  if (hour >= 17 && hour < 20) {
    return {
      phase: 'evening',
      label: '黄昏',
      icon: 'evening',
      overlayColor: 0xe87b35,
      overlayAlpha: 0.18,
      firefliesActive: true,
      lanternsLit: true,
    };
  }
  return {
    phase: 'night',
    label: '星夜',
    icon: 'night',
    overlayColor: 0x1b2b52,
    overlayAlpha: 0.28,
    firefliesActive: true,
    lanternsLit: true,
  };
}
