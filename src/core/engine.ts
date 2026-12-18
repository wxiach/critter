import {
  ALL_ITEM_IDS,
  APOLOGIES_REQUIRED,
  CLINIC_RESCUE_FEE,
  CROPS,
  DAILY_ALLOWANCE_GOLD,
  EGG_WARMTH_STEP,
  FARM_COLS,
  FARM_ROWS,
  FERTILIZED_SPEED_MULTIPLIER,
  HOUR_MS,
  ITEMS,
  LOW_MOOD_THRESHOLD,
  LOW_MOOD_TO_RUNAWAY_MS,
  MINUTE_MS,
  RECIPES,
  RUNAWAY_RESCUE_FEE,
  SICK_STAT_THRESHOLD,
  SICK_TO_CLINIC_MS,
  STAGE_THRESHOLDS_MS,
  STAGE_XP_THRESHOLDS,
  STARTER_GOLD,
  WATERED_SPEED_MULTIPLIER,
} from './catalog';
import type {
  ActionResult,
  CropId,
  FarmTile,
  GameEvent,
  Gender,
  GrowthStage,
  ItemId,
  PetActivity,
  PetStats,
  RecipeId,
  RescueMode,
  SaveState,
  StatDeltas,
} from './types';

const SIM_STEP_MS = 10 * MINUTE_MS;
const TRANSIENT_HAPPY_MS = 6_000;
const TRANSIENT_EATING_MS = 5_000;
const TRANSIENT_BATH_MS = 6_000;

const AWAKE_DECAY_PER_HOUR = {
  hunger: 4.5,
  cleanliness: 2.8,
  mood: 2.5,
  energy: 3.0,
};

const SLEEP_RATE_PER_HOUR = {
  hunger: -2.2,
  cleanliness: -1.2,
  mood: -0.8,
  energy: 16.0,
};

const SICK_DECAY_PER_HOUR = {
  hunger: 4.0,
  cleanliness: 2.5,
  mood: 5.5,
  energy: 4.5,
};

function clampStat(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 100) return 100;
  return Math.round(value * 10000) / 10000;
}

function clampProgress(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 1;
  return Math.round(value * 100000) / 100000;
}

function createEmptyInventory(): Record<ItemId, number> {
  return {
    seed_radish: 0,
    seed_lettuce: 0,
    seed_strawberry: 0,
    seed_pumpkin: 0,
    crop_radish: 0,
    crop_lettuce: 0,
    crop_strawberry: 0,
    crop_pumpkin: 0,
    bread: 0,
    milk: 0,
    strawberry_pie: 0,
    veggie_soup: 0,
    berry_milk: 0,
    soap: 0,
    herbal_tea: 0,
    fertilizer: 0,
    gift_ribbon: 0,
  };
}

function createInitialFarm(): FarmTile[] {
  const tiles: FarmTile[] = [];
  for (let row = 0; row < FARM_ROWS; row += 1) {
    for (let col = 0; col < FARM_COLS; col += 1) {
      const id = row * FARM_COLS + col;
      tiles.push({
        id,
        row,
        col,
        tilled: row === 0,
        cropId: null,
        plantedAt: null,
        watered: false,
        fertilized: false,
        growthProgress: 0,
        ready: false,
      });
    }
  }
  return tiles;
}

function cloneState(state: SaveState): SaveState {
  return {
    ...state,
    stats: { ...state.stats },
    inventory: { ...state.inventory },
    farm: state.farm.map((tile) => ({ ...tile })),
  };
}

function applyStatDeltas(stats: PetStats, deltas: StatDeltas): PetStats {
  return {
    hunger: clampStat(stats.hunger + (deltas.hunger ?? 0)),
    cleanliness: clampStat(stats.cleanliness + (deltas.cleanliness ?? 0)),
    mood: clampStat(stats.mood + (deltas.mood ?? 0)),
    energy: clampStat(stats.energy + (deltas.energy ?? 0)),
  };
}

function isTransientActivity(activity: PetActivity): boolean {
  return (
    activity === 'happy' ||
    activity === 'eating' ||
    activity === 'bath' ||
    activity === 'study'
  );
}

function computeCropSpeedMultiplier(tile: FarmTile): number {
  let mult = 1;
  if (tile.watered) mult *= WATERED_SPEED_MULTIPLIER;
  if (tile.fertilized) mult *= FERTILIZED_SPEED_MULTIPLIER;
  return mult;
}

function resolveStageFromProgress(
  currentStage: GrowthStage,
  hatchedAt: number | null,
  xp: number,
  now: number,
): GrowthStage {
  if (currentStage === 'egg' || hatchedAt === null) {
    return currentStage;
  }
  const ageMs = Math.max(0, now - hatchedAt);
  if (
    ageMs >= STAGE_THRESHOLDS_MS.adult ||
    xp >= STAGE_XP_THRESHOLDS.adult
  ) {
    return 'adult';
  }
  if (
    ageMs >= STAGE_THRESHOLDS_MS.baby ||
    xp >= STAGE_XP_THRESHOLDS.youth
  ) {
    return currentStage === 'adult' ? 'adult' : 'youth';
  }
  return currentStage;
}

function pickQuietAlertBubble(state: SaveState): string | null {
  if (state.activity === 'clinic') {
    return '在小镇诊所休养中…快来接我回家吧';
  }
  if (state.activity === 'runaway') {
    return '气呼呼地离家出走了…需要好好哄一哄';
  }
  if (state.activity === 'sick') {
    return '头晕发烧啦…想喝点热草药茶';
  }
  if (state.stage === 'egg') {
    return null;
  }
  if (state.stats.hunger <= 25) {
    return '肚子咕咕叫啦，想吃好吃的…';
  }
  if (state.stats.cleanliness <= 25) {
    return '身上有点脏兮兮的，想泡木桶澡~';
  }
  if (state.stats.mood <= 25) {
    return '有点孤单呀，摸摸我的橡果帽吧~';
  }
  if (state.stats.energy <= 20 && state.activity !== 'sleep') {
    return '眼皮打架啦，想在油灯下睡一会儿…';
  }
  return null;
}

function syncIfNeeded(state: SaveState, now: number): { state: SaveState; events: GameEvent[] } {
  if (now > state.lastTickAt) {
    return tickState(state, now);
  }
  return { state: cloneState(state), events: [] };
}

export function getLocalDateKey(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createInitialState(options?: {
  name?: string;
  gender?: Gender;
  now?: number;
}): SaveState {
  const now = options?.now ?? Date.now();
  const trimmedName = options?.name?.trim();
  const name = trimmedName && trimmedName.length > 0 ? trimmedName : '小橡果';
  const gender: Gender = options?.gender === 'girl' ? 'girl' : 'boy';

  const inventory = createEmptyInventory();
  inventory.seed_radish = 4;
  inventory.seed_lettuce = 2;
  inventory.bread = 2;
  inventory.soap = 2;
  inventory.herbal_tea = 1;
  inventory.fertilizer = 2;

  return {
    version: 1,
    name,
    gender,
    stage: 'egg',
    createdAt: now,
    lastTickAt: now,
    hatchedAt: null,
    eggWarmth: 0,
    stats: {
      hunger: 85,
      cleanliness: 90,
      mood: 85,
      energy: 90,
    },
    gold: STARTER_GOLD,
    xp: 0,
    activity: 'idle',
    activityEndsAt: null,
    sickSince: null,
    lowMoodSince: null,
    clinicDebt: 0,
    apologyCount: 0,
    allowanceClaimedDate: null,
    inventory,
    farm: createInitialFarm(),
    bubbleText: '一颗暖烘烘的橡果蛋，轻轻点我保温吧~',
  };
}

export function tickState(
  state: SaveState,
  now: number,
): { state: SaveState; events: GameEvent[] } {
  if (!Number.isFinite(now) || now <= state.lastTickAt) {
    return { state: cloneState(state), events: [] };
  }

  const next = cloneState(state);
  const events: GameEvent[] = [];
  const totalElapsedMs = now - next.lastTickAt;
  let newBubble: string | null = null;

  // 1. Advance all planted crops over totalElapsedMs
  const newlyRipeNames: string[] = [];
  for (const tile of next.farm) {
    if (tile.cropId === null || tile.ready) continue;
    const crop = CROPS[tile.cropId];
    const mult = computeCropSpeedMultiplier(tile);
    const deltaProgress = (totalElapsedMs * mult) / crop.growthMs;
    const updatedProgress = clampProgress(tile.growthProgress + deltaProgress);
    tile.growthProgress = updatedProgress;
    if (updatedProgress >= 1) {
      tile.growthProgress = 1;
      tile.ready = true;
      newlyRipeNames.push(crop.name);
    }
  }

  if (newlyRipeNames.length > 0) {
    const uniqueNames = Array.from(new Set(newlyRipeNames));
    const msg = `田里的${uniqueNames.join('、')}成熟啦，快去农庄收获吧！`;
    events.push({ type: 'crop_ready', message: msg });
    newBubble = msg;
  }

  // 2. Egg auto-hatch after STAGE_THRESHOLDS_MS.egg (1 day) or eggWarmth >= 100
  let cursor = next.lastTickAt;
  if (next.stage === 'egg') {
    const autoHatchAt = next.createdAt + STAGE_THRESHOLDS_MS.egg;
    if (next.eggWarmth >= 100 || now >= autoHatchAt) {
      const hatchAt =
        next.eggWarmth >= 100 ? cursor : Math.max(cursor, autoHatchAt);
      next.stage = 'baby';
      next.hatchedAt = hatchAt;
      next.eggWarmth = 100;
      next.activity = 'happy';
      next.activityEndsAt = hatchAt + TRANSIENT_HAPPY_MS;
      next.sickSince = null;
      next.lowMoodSince = null;
      const msg = `咔嚓！${next.name}破壳而出，正式进入幼年期啦！`;
      events.push({ type: 'hatched', message: msg });
      newBubble = msg;
      cursor = hatchAt;
    } else {
      cursor = now;
    }
  }

  // 3. Simulate hatched critter stats, sickness -> clinic, low mood -> runaway
  if (next.stage !== 'egg' && cursor < now) {
    if (next.activity === 'sick' && next.sickSince === null) {
      next.sickSince = cursor;
    }
    if (
      next.activity !== 'clinic' &&
      next.activity !== 'runaway' &&
      next.stats.mood <= LOW_MOOD_THRESHOLD &&
      (next.lowMoodSince === null || next.lowMoodSince === undefined)
    ) {
      next.lowMoodSince = cursor;
    }

    while (cursor < now) {
      if (next.activity === 'clinic' || next.activity === 'runaway') {
        cursor = now;
        break;
      }

      let stepEnd = Math.min(now, cursor + SIM_STEP_MS);
      if (
        next.activityEndsAt !== null &&
        next.activityEndsAt > cursor &&
        next.activityEndsAt < stepEnd &&
        isTransientActivity(next.activity)
      ) {
        stepEnd = next.activityEndsAt;
      }

      const stepMs = stepEnd - cursor;
      const stepHours = stepMs / HOUR_MS;

      if (next.activity === 'sleep') {
        const extraMoodPenalty =
          next.stats.hunger <= 25 || next.stats.cleanliness <= 25 ? -1.5 : 0;
        next.stats = {
          hunger: clampStat(
            next.stats.hunger + SLEEP_RATE_PER_HOUR.hunger * stepHours,
          ),
          cleanliness: clampStat(
            next.stats.cleanliness +
              SLEEP_RATE_PER_HOUR.cleanliness * stepHours,
          ),
          mood: clampStat(
            next.stats.mood +
              (SLEEP_RATE_PER_HOUR.mood + extraMoodPenalty) * stepHours,
          ),
          energy: clampStat(
            next.stats.energy + SLEEP_RATE_PER_HOUR.energy * stepHours,
          ),
        };
      } else if (next.activity === 'sick') {
        next.stats = {
          hunger: clampStat(
            next.stats.hunger - SICK_DECAY_PER_HOUR.hunger * stepHours,
          ),
          cleanliness: clampStat(
            next.stats.cleanliness -
              SICK_DECAY_PER_HOUR.cleanliness * stepHours,
          ),
          mood: clampStat(
            next.stats.mood - SICK_DECAY_PER_HOUR.mood * stepHours,
          ),
          energy: clampStat(
            next.stats.energy - SICK_DECAY_PER_HOUR.energy * stepHours,
          ),
        };
      } else {
        const extraMoodPenalty =
          next.stats.hunger <= 25 || next.stats.cleanliness <= 25 ? 3.0 : 0;
        next.stats = {
          hunger: clampStat(
            next.stats.hunger - AWAKE_DECAY_PER_HOUR.hunger * stepHours,
          ),
          cleanliness: clampStat(
            next.stats.cleanliness -
              AWAKE_DECAY_PER_HOUR.cleanliness * stepHours,
          ),
          mood: clampStat(
            next.stats.mood -
              (AWAKE_DECAY_PER_HOUR.mood + extraMoodPenalty) * stepHours,
          ),
          energy: clampStat(
            next.stats.energy - AWAKE_DECAY_PER_HOUR.energy * stepHours,
          ),
        };
      }

      cursor = stepEnd;

      // Transient animation completes back to idle
      if (
        next.activityEndsAt !== null &&
        cursor >= next.activityEndsAt &&
        isTransientActivity(next.activity)
      ) {
        next.activity = 'idle';
        next.activityEndsAt = null;
      }

      // Check sickness trigger (hunger <= 10 OR cleanliness <= 10)
      if (
        next.activity !== 'sick' &&
        (next.stats.hunger <= SICK_STAT_THRESHOLD ||
          next.stats.cleanliness <= SICK_STAT_THRESHOLD)
      ) {
        next.activity = 'sick';
        next.activityEndsAt = null;
        next.sickSince = cursor;
        const msg = `${next.name}因为疏于照料生病发烧了，快喝草药茶吧！`;
        events.push({ type: 'sick', message: msg });
        newBubble = msg;
      }

      // Track low mood timer (when not already sick; sick escalates to clinic)
      if (next.stats.mood <= LOW_MOOD_THRESHOLD) {
        if (next.lowMoodSince === null || next.lowMoodSince === undefined) {
          next.lowMoodSince = cursor;
        }
      } else {
        next.lowMoodSince = null;
      }

      // Sick > 24h -> clinic
      if (
        next.activity === 'sick' &&
        next.sickSince !== null &&
        cursor - next.sickSince >= SICK_TO_CLINIC_MS
      ) {
        next.activity = 'clinic';
        next.activityEndsAt = null;
        next.apologyCount = 0;
        const msg = `${next.name}重病超过 24 小时晕倒了，已被小镇诊所收治！`;
        events.push({ type: 'clinic', message: msg });
        newBubble = msg;
        continue;
      }

      // Mood <= 5 for > 12h (when not sick) -> runaway
      if (
        next.activity !== 'sick' &&
        next.lowMoodSince !== null &&
        next.lowMoodSince !== undefined &&
        cursor - next.lowMoodSince >= LOW_MOOD_TO_RUNAWAY_MS
      ) {
        next.activity = 'runaway';
        next.activityEndsAt = null;
        next.apologyCount = 0;
        const msg = `${next.name}难过太久，偷偷离家出走了！快去哄回来吧！`;
        events.push({ type: 'runaway', message: msg });
        newBubble = msg;
        continue;
      }
    }
  }

  // 4. Growth stage evolution (baby -> youth -> adult)
  if (next.stage !== 'egg') {
    const targetStage = resolveStageFromProgress(
      next.stage,
      next.hatchedAt,
      next.xp,
      now,
    );
    if (targetStage !== next.stage) {
      next.stage = targetStage;
      const stageMsg =
        targetStage === 'youth'
          ? `${next.name}长大啦！顺利进入成长期！`
          : `${next.name}进化为完全体成年橡果精灵啦！`;
      events.push({ type: 'stage_evolved', message: stageMsg });
      if (
        next.activity !== 'clinic' &&
        next.activity !== 'runaway' &&
        next.activity !== 'sick'
      ) {
        next.activity = 'happy';
        next.activityEndsAt = now + TRANSIENT_HAPPY_MS;
        newBubble = stageMsg;
      }
    }
  }

  next.lastTickAt = now;

  // 5. Quiet Chinese bubble hints
  const alertBubble = pickQuietAlertBubble(next);
  if (
    next.activity === 'clinic' ||
    next.activity === 'runaway' ||
    next.activity === 'sick'
  ) {
    next.bubbleText = alertBubble;
  } else if (newBubble !== null) {
    next.bubbleText = newBubble;
  } else if (alertBubble !== null) {
    next.bubbleText = alertBubble;
  }

  return { state: next, events };
}

export function warmEgg(state: SaveState, now: number = Date.now()): ActionResult {
  const { state: synced, events } = syncIfNeeded(state, now);
  if (synced.stage !== 'egg') {
    return {
      ok: false,
      state: synced,
      message: `${synced.name}已经破壳出生啦，不需要再孵蛋咯~`,
      events,
    };
  }

  const next = cloneState(synced);
  next.eggWarmth = clampStat(next.eggWarmth + EGG_WARMTH_STEP);
  next.xp += 5;

  if (next.eggWarmth >= 100) {
    next.stage = 'baby';
    next.hatchedAt = now;
    next.activity = 'happy';
    next.activityEndsAt = now + TRANSIENT_HAPPY_MS;
    next.sickSince = null;
    next.lowMoodSince = null;
    const msg = `咔嚓！${next.name}破壳而出，你好呀小橡果！`;
    next.bubbleText = msg;
    const allEvents = [...events, { type: 'hatched', message: msg }];
    return { ok: true, state: next, message: msg, events: allEvents };
  }

  const msg = `轻轻温暖了橡果蛋（孵化进度 ${Math.round(next.eggWarmth)}%）`;
  next.bubbleText = `蛋壳暖暖的，轻轻晃了一下~ (${Math.round(next.eggWarmth)}%)`;
  return {
    ok: true,
    state: next,
    message: msg,
    events: [...events, { type: 'egg_warmed', message: msg }],
  };
}

export function petCritter(
  state: SaveState,
  now: number = Date.now(),
): ActionResult {
  const { state: synced, events } = syncIfNeeded(state, now);
  if (synced.stage === 'egg') {
    return warmEgg(synced, now);
  }
  if (synced.activity === 'clinic') {
    return {
      ok: false,
      state: synced,
      message: `${synced.name}还在小镇诊所，快去诊所接它回家吧！`,
      events,
    };
  }
  if (synced.activity === 'runaway') {
    return {
      ok: false,
      state: synced,
      message: `${synced.name}离家出走了，快去诚恳认错把它哄回来吧！`,
      events,
    };
  }

  const next = cloneState(synced);
  if (next.activity === 'sleep') {
    next.stats = applyStatDeltas(next.stats, { mood: 6 });
    next.xp += 2;
    next.bubbleText = '在睡梦里甜甜地笑了一下~';
    if (next.stats.mood > LOW_MOOD_THRESHOLD) next.lowMoodSince = null;
    const msg = `轻手轻脚摸了摸熟睡的${next.name}（心情 +6）`;
    return {
      ok: true,
      state: next,
      message: msg,
      events: [...events, { type: 'petted', message: msg }],
    };
  }

  if (next.activity === 'sick') {
    next.stats = applyStatDeltas(next.stats, { mood: 5 });
    next.xp += 1;
    next.bubbleText = '谢谢安慰…不过发烧了，想喝草药茶';
    if (next.stats.mood > LOW_MOOD_THRESHOLD) next.lowMoodSince = null;
    const msg = `安慰了生病的${next.name}（心情 +5）`;
    return {
      ok: true,
      state: next,
      message: msg,
      events: [...events, { type: 'petted', message: msg }],
    };
  }

  next.stats = applyStatDeltas(next.stats, { mood: 12 });
  next.xp += 3;
  next.activity = 'happy';
  next.activityEndsAt = now + TRANSIENT_HAPPY_MS;
  if (next.stats.mood > LOW_MOOD_THRESHOLD) next.lowMoodSince = null;
  next.bubbleText = '被摸摸橡果帽好开心呀~';

  const msg = `摸了摸${next.name}的小脑袋（心情 +12）`;
  return {
    ok: true,
    state: next,
    message: msg,
    events: [...events, { type: 'petted', message: msg }],
  };
}

export function feedCritter(
  state: SaveState,
  itemId: ItemId,
  now: number = Date.now(),
): ActionResult {
  const { state: synced, events } = syncIfNeeded(state, now);
  if (synced.stage === 'egg') {
    return {
      ok: false,
      state: synced,
      message: '橡果蛋还不能吃东西，先帮它保温孵化吧~',
      events,
    };
  }
  if (synced.activity === 'clinic' || synced.activity === 'runaway') {
    return {
      ok: false,
      state: synced,
      message: `${synced.name}目前不在家，先把它接回来再喂食吧！`,
      events,
    };
  }

  const item = ITEMS[itemId];
  if (!item || (item.category !== 'food' && item.category !== 'crop')) {
    return {
      ok: false,
      state: synced,
      message: '这个物品不能当作食物喂给小橡果哦！',
      events,
    };
  }
  if ((synced.inventory[itemId] ?? 0) < 1) {
    return {
      ok: false,
      state: synced,
      message: `背包里没有${item.name}了，去杂货铺或厨房准备一些吧！`,
      events,
    };
  }

  const next = cloneState(synced);
  next.inventory[itemId] -= 1;
  next.stats = applyStatDeltas(next.stats, item.stats);
  next.xp += item.stats.xp ?? 0;
  if (next.stats.mood > LOW_MOOD_THRESHOLD) next.lowMoodSince = null;

  if (next.activity !== 'sick') {
    next.activity = 'eating';
    next.activityEndsAt = now + TRANSIENT_EATING_MS;
    next.bubbleText = `真好吃！最喜欢${item.name}啦~`;
  } else {
    next.bubbleText = `吃了点${item.name}恢复了一点力气，不过还在发烧…`;
  }

  const msg = `给${next.name}喂了${item.name}`;
  return {
    ok: true,
    state: next,
    message: msg,
    events: [...events, { type: 'fed', message: msg }],
  };
}

export function batheCritter(
  state: SaveState,
  now: number = Date.now(),
): ActionResult {
  const { state: synced, events } = syncIfNeeded(state, now);
  if (synced.stage === 'egg') {
    return {
      ok: false,
      state: synced,
      message: '蛋壳还不能泡澡哦，等小橡果破壳后再洗吧~',
      events,
    };
  }
  if (synced.activity === 'clinic' || synced.activity === 'runaway') {
    return {
      ok: false,
      state: synced,
      message: `${synced.name}不在家，先接回家再泡木桶澡吧！`,
      events,
    };
  }
  if ((synced.inventory.soap ?? 0) < 1) {
    return {
      ok: false,
      state: synced,
      message: '橡木香皂用完了，去杂货铺买一块吧！',
      events,
    };
  }

  const next = cloneState(synced);
  next.inventory.soap -= 1;
  next.stats = applyStatDeltas(next.stats, ITEMS.soap.stats);
  next.xp += ITEMS.soap.stats.xp ?? 0;
  if (next.stats.mood > LOW_MOOD_THRESHOLD) next.lowMoodSince = null;

  if (next.activity !== 'sick') {
    next.activity = 'bath';
    next.activityEndsAt = now + TRANSIENT_BATH_MS;
    next.bubbleText = '泡在热乎乎的橡木桶里好舒服呀~';
  } else {
    next.bubbleText = '擦干净舒服多了，但还是需要喝草药茶…';
  }

  const msg = `用橡木香皂给${next.name}洗了木桶澡`;
  return {
    ok: true,
    state: next,
    message: msg,
    events: [...events, { type: 'bathed', message: msg }],
  };
}

export function toggleSleep(
  state: SaveState,
  now: number = Date.now(),
): ActionResult {
  const { state: synced, events } = syncIfNeeded(state, now);
  if (synced.stage === 'egg') {
    return {
      ok: false,
      state: synced,
      message: '蛋宝宝正在壳里沉睡呢~',
      events,
    };
  }
  if (synced.activity === 'clinic' || synced.activity === 'runaway') {
    return {
      ok: false,
      state: synced,
      message: `${synced.name}现在不在家哦！`,
      events,
    };
  }
  if (synced.activity === 'sick') {
    return {
      ok: false,
      state: synced,
      message: `${synced.name}正在生病发烧，先喝草药茶退烧再安心睡觉吧！`,
      events,
    };
  }

  const next = cloneState(synced);
  if (next.activity === 'sleep') {
    next.activity = 'idle';
    next.activityEndsAt = null;
    next.bubbleText = '伸个大懒腰，精神满满！';
    const msg = `轻轻叫醒了${next.name}`;
    return {
      ok: true,
      state: next,
      message: msg,
      events: [...events, { type: 'woke_up', message: msg }],
    };
  }

  next.activity = 'sleep';
  next.activityEndsAt = null;
  next.bubbleText = '点起小油灯，盖好被子睡觉啦… Zzz';
  const msg = `${next.name}在温暖油灯下安稳入睡了`;
  return {
    ok: true,
    state: next,
    message: msg,
    events: [...events, { type: 'sleeping', message: msg }],
  };
}

export function treatSickness(
  state: SaveState,
  now: number = Date.now(),
): ActionResult {
  const { state: synced, events } = syncIfNeeded(state, now);
  if (synced.stage === 'egg') {
    return {
      ok: false,
      state: synced,
      message: '橡果蛋很健康，不需要吃药哦~',
      events,
    };
  }
  if (synced.activity === 'clinic' || synced.activity === 'runaway') {
    return {
      ok: false,
      state: synced,
      message: `${synced.name}目前不在家，请先从诊所接回或哄回家！`,
      events,
    };
  }
  if (synced.activity !== 'sick') {
    return {
      ok: false,
      state: synced,
      message: `${synced.name}活蹦乱跳的，没有生病哦~`,
      events,
    };
  }
  if ((synced.inventory.herbal_tea ?? 0) < 1) {
    return {
      ok: false,
      state: synced,
      message: '没有草药茶了，快去杂货铺买一包吧！',
      events,
    };
  }

  const next = cloneState(synced);
  next.inventory.herbal_tea -= 1;
  next.stats = applyStatDeltas(next.stats, ITEMS.herbal_tea.stats);
  next.stats.hunger = Math.max(next.stats.hunger, 25);
  next.stats.cleanliness = Math.max(next.stats.cleanliness, 25);
  next.xp += ITEMS.herbal_tea.stats.xp ?? 0;
  next.activity = 'happy';
  next.activityEndsAt = now + TRANSIENT_HAPPY_MS;
  next.sickSince = null;
  if (next.stats.mood > LOW_MOOD_THRESHOLD) next.lowMoodSince = null;
  next.bubbleText = '喝完热腾腾的草药茶，退烧舒服多啦！';

  const msg = `${next.name}喝下草药茶，顺利康复了！`;
  return {
    ok: true,
    state: next,
    message: msg,
    events: [...events, { type: 'cured', message: msg }],
  };
}

export function giftCritter(
  state: SaveState,
  now: number = Date.now(),
): ActionResult {
  const { state: synced, events } = syncIfNeeded(state, now);
  if (synced.stage === 'egg') {
    return {
      ok: false,
      state: synced,
      message: '等橡果破壳后再送它红丝带礼盒吧~',
      events,
    };
  }
  if (synced.activity === 'clinic') {
    return {
      ok: false,
      state: synced,
      message: `${synced.name}在诊所休养中，先去把它接回家吧！`,
      events,
    };
  }
  if ((synced.inventory.gift_ribbon ?? 0) < 1) {
    return {
      ok: false,
      state: synced,
      message: '没有红丝带礼盒了，可以在杂货铺买一个~',
      events,
    };
  }

  const next = cloneState(synced);
  next.inventory.gift_ribbon -= 1;

  if (next.activity === 'runaway') {
    next.activity = 'happy';
    next.activityEndsAt = now + TRANSIENT_HAPPY_MS;
    next.sickSince = null;
    next.lowMoodSince = null;
    next.apologyCount = 0;
    next.stats = applyStatDeltas(next.stats, ITEMS.gift_ribbon.stats);
    next.stats.hunger = Math.max(next.stats.hunger, 45);
    next.stats.cleanliness = Math.max(next.stats.cleanliness, 45);
    next.stats.mood = Math.max(next.stats.mood, 60);
    next.stats.energy = Math.max(next.stats.energy, 45);
    next.xp += ITEMS.gift_ribbon.stats.xp ?? 0;
    next.bubbleText = '收到了红丝带礼盒，气消啦，我们回家吧！';
    const msg = `送出红丝带礼盒，把${next.name}开心地哄回家了！`;
    return {
      ok: true,
      state: next,
      message: msg,
      events: [...events, { type: 'rescued', message: msg }],
    };
  }

  next.stats = applyStatDeltas(next.stats, ITEMS.gift_ribbon.stats);
  next.xp += ITEMS.gift_ribbon.stats.xp ?? 0;
  if (next.stats.mood > LOW_MOOD_THRESHOLD) next.lowMoodSince = null;
  if (next.activity !== 'sick') {
    next.activity = 'happy';
    next.activityEndsAt = now + TRANSIENT_HAPPY_MS;
  }
  next.bubbleText = '哇，红丝带礼盒好漂亮！谢谢你~';
  const msg = `送给${next.name}一个红丝带礼盒（心情 +35）`;
  return {
    ok: true,
    state: next,
    message: msg,
    events: [...events, { type: 'gifted', message: msg }],
  };
}

export function rescueFromClinicOrRunaway(
  state: SaveState,
  mode: RescueMode,
  now: number = Date.now(),
): ActionResult {
  const { state: synced, events } = syncIfNeeded(state, now);
  if (synced.activity !== 'clinic' && synced.activity !== 'runaway') {
    return {
      ok: false,
      state: synced,
      message: `${synced.name}正乖乖待在身边呢，不需要接回哦~`,
      events,
    };
  }

  const isClinic = synced.activity === 'clinic';
  const fee = isClinic ? CLINIC_RESCUE_FEE : RUNAWAY_RESCUE_FEE;
  const next = cloneState(synced);

  const restoreHome = () => {
    next.activity = 'happy';
    next.activityEndsAt = now + TRANSIENT_HAPPY_MS;
    next.sickSince = null;
    next.lowMoodSince = null;
    next.apologyCount = 0;
    next.stats = {
      hunger: Math.max(next.stats.hunger, 45),
      cleanliness: Math.max(next.stats.cleanliness, 45),
      mood: Math.max(next.stats.mood, 45),
      energy: Math.max(next.stats.energy, 45),
    };
    next.bubbleText = '终于回到温暖的家啦，以后要多陪陪我哦！';
  };

  if (mode === 'pay') {
    if (next.gold < fee) {
      return {
        ok: false,
        state: synced,
        message: `金币不足（需要 ${fee}G），可以打义诊欠条或连续温柔道歉 3 次把${synced.name}接回家！`,
        events,
      };
    }
    next.gold -= fee;
    restoreHome();
    const msg = isClinic
      ? `支付了 ${fee}G 医药费，把${next.name}从诊所接回家啦！`
      : `买了 ${fee}G 赔礼零食，把${next.name}哄回家啦！`;
    return {
      ok: true,
      state: next,
      message: msg,
      events: [...events, { type: 'rescued', message: msg }],
    };
  }

  if (mode === 'iou') {
    next.clinicDebt += fee;
    restoreHome();
    const msg = isClinic
      ? `小镇医生开了 ${fee}G 义诊欠条（当前欠条 ${next.clinicDebt}G），先把${next.name}接回家好好照料吧！`
      : `向小镇借了 ${fee}G 暖心欠条（当前欠条 ${next.clinicDebt}G），顺利把${next.name}哄回家啦！`;
    return {
      ok: true,
      state: next,
      message: msg,
      events: [...events, { type: 'rescued_iou', message: msg }],
    };
  }

  // mode === 'apologize'
  next.apologyCount += 1;
  if (next.apologyCount < APOLOGIES_REQUIRED) {
    const remaining = APOLOGIES_REQUIRED - next.apologyCount;
    next.bubbleText = `哼…再温柔地哄哄我嘛 (${next.apologyCount}/${APOLOGIES_REQUIRED})`;
    const msg = `温柔地向${next.name}认错并保证好好照顾它（进度 ${next.apologyCount}/${APOLOGIES_REQUIRED}，还需 ${remaining} 次）`;
    return {
      ok: true,
      state: next,
      message: msg,
      events: [...events, { type: 'apologized', message: msg }],
    };
  }

  restoreHome();
  const msg = `连续 3 次真诚道歉，${next.name}原谅了你并开心地回家啦！`;
  return {
    ok: true,
    state: next,
    message: msg,
    events: [...events, { type: 'rescued_apology', message: msg }],
  };
}

export function repayClinicDebt(
  state: SaveState,
  amount?: number,
): ActionResult {
  if (state.clinicDebt <= 0) {
    return {
      ok: false,
      state: cloneState(state),
      message: '目前没有未清偿的诊所欠条哦~',
    };
  }
  const target = amount === undefined ? state.clinicDebt : Math.floor(amount);
  if (!Number.isFinite(target) || target <= 0) {
    return {
      ok: false,
      state: cloneState(state),
      message: '还款金额必须大于 0。',
    };
  }
  const payable = Math.min(target, state.clinicDebt);
  if (state.gold < payable) {
    return {
      ok: false,
      state: cloneState(state),
      message: `金币不足，还差 ${payable - state.gold}G。`,
    };
  }

  const next = cloneState(state);
  next.gold -= payable;
  next.clinicDebt -= payable;
  const msg =
    next.clinicDebt === 0
      ? `清偿了全部 ${payable}G 诊所欠条，无债一身轻！`
      : `偿还了 ${payable}G 欠条，剩余 ${next.clinicDebt}G。`;
  return {
    ok: true,
    state: next,
    message: msg,
    events: [{ type: 'debt_repaid', message: msg }],
  };
}

export function claimDailyAllowance(
  state: SaveState,
  now: number = Date.now(),
): ActionResult {
  const { state: synced, events } = syncIfNeeded(state, now);
  if (synced.stage !== 'egg' && synced.stage !== 'baby') {
    return {
      ok: false,
      state: synced,
      message: '成长期及以后不再发放新手津贴，去农庄经营赚金币吧！',
      events,
    };
  }

  const todayKey = getLocalDateKey(now);
  if (synced.allowanceClaimedDate === todayKey) {
    return {
      ok: false,
      state: synced,
      message: '今天的新手津贴已经领过啦，明天再来吧！',
      events,
    };
  }

  const next = cloneState(synced);
  next.gold += DAILY_ALLOWANCE_GOLD;
  next.allowanceClaimedDate = todayKey;
  next.bubbleText = `领到了今日新手津贴 +${DAILY_ALLOWANCE_GOLD}G！`;

  const msg = `领取每日新手津贴成功（+${DAILY_ALLOWANCE_GOLD}G）`;
  return {
    ok: true,
    state: next,
    message: msg,
    events: [...events, { type: 'allowance_claimed', message: msg }],
  };
}

export function buyItem(
  state: SaveState,
  itemId: ItemId,
  qty: number = 1,
): ActionResult {
  if (!Number.isInteger(qty) || qty <= 0) {
    return {
      ok: false,
      state: cloneState(state),
      message: '购买数量必须是正整数。',
    };
  }

  const item = ITEMS[itemId];
  if (!item || item.buyPrice === null) {
    return {
      ok: false,
      state: cloneState(state),
      message: '杂货铺不出售这件物品哦。',
    };
  }

  const totalCost = item.buyPrice * qty;
  if (state.gold < totalCost) {
    return {
      ok: false,
      state: cloneState(state),
      message: `金币不足！需要 ${totalCost}G，当前仅有 ${state.gold}G。`,
    };
  }

  const next = cloneState(state);
  next.gold -= totalCost;
  next.inventory[itemId] = (next.inventory[itemId] ?? 0) + qty;

  const msg = `购买了 ${qty} 个${item.name}（-${totalCost}G）`;
  return {
    ok: true,
    state: next,
    message: msg,
    events: [{ type: 'bought', message: msg }],
  };
}

export function sellItem(
  state: SaveState,
  itemId: ItemId,
  qty: number = 1,
): ActionResult {
  if (!Number.isInteger(qty) || qty <= 0) {
    return {
      ok: false,
      state: cloneState(state),
      message: '出售数量必须是正整数。',
    };
  }

  const item = ITEMS[itemId];
  if (!item) {
    return {
      ok: false,
      state: cloneState(state),
      message: '未知物品，无法出售。',
    };
  }

  const owned = state.inventory[itemId] ?? 0;
  if (owned < qty) {
    return {
      ok: false,
      state: cloneState(state),
      message: `${item.name}数量不足（当前仅有 ${owned} 个）。`,
    };
  }

  const totalGain = item.sellPrice * qty;
  const next = cloneState(state);
  next.inventory[itemId] -= qty;
  next.gold += totalGain;

  const msg = `出售了 ${qty} 个${item.name}（+${totalGain}G）`;
  return {
    ok: true,
    state: next,
    message: msg,
    events: [{ type: 'sold', message: msg }],
  };
}

export function canCookRecipe(state: SaveState, recipeId: RecipeId): boolean {
  const recipe = RECIPES[recipeId];
  if (!recipe) return false;
  return recipe.ingredients.every(
    ({ itemId, qty }) => (state.inventory[itemId] ?? 0) >= qty,
  );
}

export function cookRecipe(state: SaveState, recipeId: RecipeId): ActionResult {
  const recipe = RECIPES[recipeId];
  if (!recipe) {
    return {
      ok: false,
      state: cloneState(state),
      message: '未知食谱，无法料理。',
    };
  }

  const missing: string[] = [];
  for (const { itemId, qty } of recipe.ingredients) {
    const owned = state.inventory[itemId] ?? 0;
    if (owned < qty) {
      missing.push(`${ITEMS[itemId].name}×${qty - owned}`);
    }
  }
  if (missing.length > 0) {
    return {
      ok: false,
      state: cloneState(state),
      message: `食材不足，还缺少：${missing.join('、')}`,
    };
  }

  const next = cloneState(state);
  for (const { itemId, qty } of recipe.ingredients) {
    next.inventory[itemId] -= qty;
  }
  next.inventory[recipe.outputItemId] =
    (next.inventory[recipe.outputItemId] ?? 0) + recipe.outputQty;
  next.xp += recipe.xpReward;
  if (
    next.stage !== 'egg' &&
    next.activity !== 'clinic' &&
    next.activity !== 'runaway'
  ) {
    next.stats.energy = clampStat(next.stats.energy - recipe.energyCost);
  }
  next.bubbleText = `香喷喷的${recipe.name}出锅啦！`;

  const msg = `成功料理出 ${recipe.outputQty} 份${recipe.name}！`;
  return {
    ok: true,
    state: next,
    message: msg,
    events: [{ type: 'cooked', message: msg }],
  };
}

export function tillTile(state: SaveState, tileId: number): ActionResult {
  const tileIndex = state.farm.findIndex((t) => t.id === tileId);
  if (tileIndex === -1) {
    return {
      ok: false,
      state: cloneState(state),
      message: '找不到这块农田地皮。',
    };
  }
  const tile = state.farm[tileIndex]!;
  if (tile.tilled) {
    return {
      ok: false,
      state: cloneState(state),
      message: '这块地已经翻好土啦！',
    };
  }

  const next = cloneState(state);
  next.farm[tileIndex]!.tilled = true;
  next.xp += 1;
  if (
    next.stage !== 'egg' &&
    next.activity !== 'clinic' &&
    next.activity !== 'runaway'
  ) {
    next.stats.energy = clampStat(next.stats.energy - 2);
  }

  const msg = '翻土成功！可以播种啦~';
  return {
    ok: true,
    state: next,
    message: msg,
    events: [{ type: 'tilled', message: msg }],
  };
}

export function plantTile(
  state: SaveState,
  tileId: number,
  cropId: CropId,
  now: number = Date.now(),
): ActionResult {
  const { state: synced, events } = syncIfNeeded(state, now);
  const tileIndex = synced.farm.findIndex((t) => t.id === tileId);
  if (tileIndex === -1) {
    return {
      ok: false,
      state: synced,
      message: '找不到这块农田地皮。',
      events,
    };
  }
  const tile = synced.farm[tileIndex]!;
  if (!tile.tilled) {
    return {
      ok: false,
      state: synced,
      message: '请先用锄头翻土再播种哦！',
      events,
    };
  }
  if (tile.cropId !== null) {
    return {
      ok: false,
      state: synced,
      message: '这块地里已经种着作物啦！',
      events,
    };
  }

  const crop = CROPS[cropId];
  if (!crop) {
    return {
      ok: false,
      state: synced,
      message: '未知的作物种类。',
      events,
    };
  }
  if ((synced.inventory[crop.seedItemId] ?? 0) < 1) {
    return {
      ok: false,
      state: synced,
      message: `没有${ITEMS[crop.seedItemId].name}啦，去杂货铺买一些吧！`,
      events,
    };
  }

  const next = cloneState(synced);
  next.inventory[crop.seedItemId] -= 1;
  const target = next.farm[tileIndex]!;
  target.cropId = cropId;
  target.plantedAt = now;
  target.growthProgress = 0;
  target.ready = false;
  next.xp += 2;
  if (
    next.stage !== 'egg' &&
    next.activity !== 'clinic' &&
    next.activity !== 'runaway'
  ) {
    next.stats.energy = clampStat(next.stats.energy - 1);
  }

  const msg = `种下了${crop.name}种子！`;
  return {
    ok: true,
    state: next,
    message: msg,
    events: [...events, { type: 'planted', message: msg }],
  };
}

export function waterTile(state: SaveState, tileId: number): ActionResult {
  const tileIndex = state.farm.findIndex((t) => t.id === tileId);
  if (tileIndex === -1) {
    return {
      ok: false,
      state: cloneState(state),
      message: '找不到这块农田地皮。',
    };
  }
  const tile = state.farm[tileIndex]!;
  if (!tile.tilled) {
    return {
      ok: false,
      state: cloneState(state),
      message: '需要先翻土才能浇水哦！',
    };
  }
  if (tile.watered) {
    return {
      ok: false,
      state: cloneState(state),
      message: '这块地已经湿润啦，不用重复浇水~',
    };
  }

  const next = cloneState(state);
  next.farm[tileIndex]!.watered = true;
  next.xp += 1;
  if (
    next.stage !== 'egg' &&
    next.activity !== 'clinic' &&
    next.activity !== 'runaway'
  ) {
    next.stats.energy = clampStat(next.stats.energy - 1);
  }

  const msg = '浇水成功！作物生长速度提升 50%';
  return {
    ok: true,
    state: next,
    message: msg,
    events: [{ type: 'watered', message: msg }],
  };
}

export function fertilizeTile(state: SaveState, tileId: number): ActionResult {
  const tileIndex = state.farm.findIndex((t) => t.id === tileId);
  if (tileIndex === -1) {
    return {
      ok: false,
      state: cloneState(state),
      message: '找不到这块农田地皮。',
    };
  }
  const tile = state.farm[tileIndex]!;
  if (!tile.tilled) {
    return {
      ok: false,
      state: cloneState(state),
      message: '需要先翻土才能施肥哦！',
    };
  }
  if (tile.fertilized) {
    return {
      ok: false,
      state: cloneState(state),
      message: '这块地已经施过有机肥啦！',
    };
  }
  if ((state.inventory.fertilizer ?? 0) < 1) {
    return {
      ok: false,
      state: cloneState(state),
      message: '没有有机肥啦，去杂货铺买一点吧！',
    };
  }

  const next = cloneState(state);
  next.inventory.fertilizer -= 1;
  next.farm[tileIndex]!.fertilized = true;
  next.xp += 2;

  const msg = '施肥成功！作物生长速度再提升 50%';
  return {
    ok: true,
    state: next,
    message: msg,
    events: [{ type: 'fertilized', message: msg }],
  };
}

export function harvestTile(
  state: SaveState,
  tileId: number,
  now: number = Date.now(),
): ActionResult {
  const { state: synced, events } = syncIfNeeded(state, now);
  const tileIndex = synced.farm.findIndex((t) => t.id === tileId);
  if (tileIndex === -1) {
    return {
      ok: false,
      state: synced,
      message: '找不到这块农田地皮。',
      events,
    };
  }
  const tile = synced.farm[tileIndex]!;
  if (tile.cropId === null) {
    return {
      ok: false,
      state: synced,
      message: '这块地上还没有种作物哦！',
      events,
    };
  }
  if (!tile.ready) {
    const pct = Math.floor(tile.growthProgress * 100);
    return {
      ok: false,
      state: synced,
      message: `${CROPS[tile.cropId].name}还在努力生长中（${pct}%），再等等吧~`,
      events,
    };
  }

  const crop = CROPS[tile.cropId];
  const next = cloneState(synced);
  next.inventory[crop.cropItemId] =
    (next.inventory[crop.cropItemId] ?? 0) + crop.harvestYield;
  next.xp += crop.xpReward;
  next.farm[tileIndex] = {
    ...tile,
    cropId: null,
    plantedAt: null,
    watered: false,
    fertilized: false,
    growthProgress: 0,
    ready: false,
  };
  if (
    next.stage !== 'egg' &&
    next.activity !== 'clinic' &&
    next.activity !== 'runaway'
  ) {
    next.stats.energy = clampStat(next.stats.energy - 1);
  }
  next.bubbleText = `收获了新鲜的${crop.name}！`;

  const msg = `收获了 +${crop.harvestYield} ${crop.name}！`;
  return {
    ok: true,
    state: next,
    message: msg,
    events: [...events, { type: 'harvested', message: msg }],
  };
}

export function updateCritterProfile(
  state: SaveState,
  patch: { name?: string; gender?: Gender },
): ActionResult {
  const next = cloneState(state);
  if (patch.name !== undefined) {
    const trimmed = patch.name.trim();
    if (trimmed.length === 0) {
      return {
        ok: false,
        state: cloneState(state),
        message: '名字不能为空哦！',
      };
    }
    next.name = trimmed.slice(0, 16);
  }
  if (patch.gender === 'boy' || patch.gender === 'girl') {
    next.gender = patch.gender;
  }
  return {
    ok: true,
    state: next,
    message: `已更新档案：${next.name}（${next.gender === 'boy' ? '男宝' : '女宝'}）`,
  };
}

/**
 * Fast-forward simulation by `ms` without pushing `lastTickAt` into the future,
 * so live wall-clock `tickState(state, Date.now())` loops continue ticking smoothly.
 */
export function debugAdvanceTime(state: SaveState, ms: number): ActionResult {
  if (!Number.isFinite(ms) || ms <= 0) {
    return {
      ok: false,
      state: cloneState(state),
      message: '快进时间必须大于 0。',
      events: [],
    };
  }

  const anchor = state.lastTickAt;
  const shifted = cloneState(state);
  shifted.createdAt -= ms;
  shifted.lastTickAt -= ms;
  if (shifted.hatchedAt !== null) shifted.hatchedAt -= ms;
  if (shifted.activityEndsAt !== null) shifted.activityEndsAt -= ms;
  if (shifted.sickSince !== null) shifted.sickSince -= ms;
  if (shifted.lowMoodSince !== null && shifted.lowMoodSince !== undefined) {
    shifted.lowMoodSince -= ms;
  }
  for (const tile of shifted.farm) {
    if (tile.plantedAt !== null) tile.plantedAt -= ms;
  }
  if (shifted.allowanceClaimedDate !== null && ms >= 24 * HOUR_MS) {
    shifted.allowanceClaimedDate = getLocalDateKey(anchor - ms);
  }

  const { state: advanced, events } = tickState(shifted, anchor);
  const mins = Math.round(ms / MINUTE_MS);
  const label =
    ms >= 24 * HOUR_MS
      ? `${Math.round((ms / (24 * HOUR_MS)) * 10) / 10} 天`
      : ms >= HOUR_MS
        ? `${Math.round((ms / HOUR_MS) * 10) / 10} 小时`
        : `${mins} 分钟`;

  return {
    ok: true,
    state: advanced,
    message: `时间已快进 ${label}`,
    events,
  };
}

export function normalizeSaveState(
  raw: unknown,
  now: number = Date.now(),
): SaveState {
  const base = createInitialState({ now });
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Partial<SaveState>;

  const inventory = createEmptyInventory();
  if (data.inventory && typeof data.inventory === 'object') {
    for (const id of ALL_ITEM_IDS) {
      const val = (data.inventory as Record<string, unknown>)[id];
      inventory[id] =
        typeof val === 'number' && Number.isFinite(val) && val > 0
          ? Math.floor(val)
          : 0;
    }
  } else {
    Object.assign(inventory, base.inventory);
  }

  const farm = createInitialFarm();
  if (Array.isArray(data.farm)) {
    for (let i = 0; i < farm.length; i += 1) {
      const candidate = data.farm[i] as Partial<FarmTile> | undefined;
      if (!candidate || typeof candidate !== 'object') continue;
      const cropId =
        typeof candidate.cropId === 'string' && candidate.cropId in CROPS
          ? (candidate.cropId as CropId)
          : null;
      farm[i] = {
        id: i,
        row: Math.floor(i / FARM_COLS),
        col: i % FARM_COLS,
        tilled: Boolean(candidate.tilled),
        cropId,
        plantedAt:
          typeof candidate.plantedAt === 'number' &&
          Number.isFinite(candidate.plantedAt)
            ? candidate.plantedAt
            : null,
        watered: Boolean(candidate.watered),
        fertilized: Boolean(candidate.fertilized),
        growthProgress:
          typeof candidate.growthProgress === 'number'
            ? clampProgress(candidate.growthProgress)
            : 0,
        ready: Boolean(candidate.ready),
      };
    }
  }

  const rawStats = (data.stats ?? {}) as Partial<PetStats>;
  const stage: GrowthStage =
    data.stage === 'egg' ||
    data.stage === 'baby' ||
    data.stage === 'youth' ||
    data.stage === 'adult'
      ? data.stage
      : base.stage;

  const activity: PetActivity =
    data.activity === 'idle' ||
    data.activity === 'happy' ||
    data.activity === 'eating' ||
    data.activity === 'bath' ||
    data.activity === 'sick' ||
    data.activity === 'sleep' ||
    data.activity === 'study' ||
    data.activity === 'clinic' ||
    data.activity === 'runaway'
      ? data.activity
      : 'idle';

  return {
    version: 1,
    name:
      typeof data.name === 'string' && data.name.trim().length > 0
        ? data.name.trim()
        : base.name,
    gender: data.gender === 'girl' ? 'girl' : 'boy',
    stage,
    createdAt:
      typeof data.createdAt === 'number' && Number.isFinite(data.createdAt)
        ? data.createdAt
        : base.createdAt,
    lastTickAt:
      typeof data.lastTickAt === 'number' && Number.isFinite(data.lastTickAt)
        ? data.lastTickAt
        : base.lastTickAt,
    hatchedAt:
      typeof data.hatchedAt === 'number' && Number.isFinite(data.hatchedAt)
        ? data.hatchedAt
        : null,
    eggWarmth:
      typeof data.eggWarmth === 'number' ? clampStat(data.eggWarmth) : 0,
    stats: {
      hunger:
        typeof rawStats.hunger === 'number'
          ? clampStat(rawStats.hunger)
          : base.stats.hunger,
      cleanliness:
        typeof rawStats.cleanliness === 'number'
          ? clampStat(rawStats.cleanliness)
          : base.stats.cleanliness,
      mood:
        typeof rawStats.mood === 'number'
          ? clampStat(rawStats.mood)
          : base.stats.mood,
      energy:
        typeof rawStats.energy === 'number'
          ? clampStat(rawStats.energy)
          : base.stats.energy,
    },
    gold:
      typeof data.gold === 'number' && Number.isFinite(data.gold)
        ? Math.max(0, Math.floor(data.gold))
        : base.gold,
    xp:
      typeof data.xp === 'number' && Number.isFinite(data.xp)
        ? Math.max(0, Math.floor(data.xp))
        : 0,
    activity,
    activityEndsAt:
      typeof data.activityEndsAt === 'number' &&
      Number.isFinite(data.activityEndsAt)
        ? data.activityEndsAt
        : null,
    sickSince:
      typeof data.sickSince === 'number' && Number.isFinite(data.sickSince)
        ? data.sickSince
        : null,
    lowMoodSince:
      typeof data.lowMoodSince === 'number' &&
      Number.isFinite(data.lowMoodSince)
        ? data.lowMoodSince
        : null,
    clinicDebt:
      typeof data.clinicDebt === 'number' && Number.isFinite(data.clinicDebt)
        ? Math.max(0, Math.floor(data.clinicDebt))
        : 0,
    apologyCount:
      typeof data.apologyCount === 'number' &&
      Number.isFinite(data.apologyCount)
        ? Math.max(0, Math.floor(data.apologyCount))
        : 0,
    allowanceClaimedDate:
      typeof data.allowanceClaimedDate === 'string'
        ? data.allowanceClaimedDate
        : null,
    inventory,
    farm,
    bubbleText: typeof data.bubbleText === 'string' ? data.bubbleText : null,
  };
}

export function serializeSaveState(state: SaveState): string {
  return JSON.stringify(state);
}

export function deserializeSaveState(
  json: string,
  now: number = Date.now(),
): SaveState | null {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object') return null;
    if ((parsed as { version?: unknown }).version !== 1) return null;
    return normalizeSaveState(parsed, now);
  } catch {
    return null;
  }
}
