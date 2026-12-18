import type {
  CropDefinition,
  CropId,
  Gender,
  GrowthStage,
  ItemDefinition,
  ItemId,
  PetActivity,
  RecipeDefinition,
  RecipeId,
} from './types';

export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

export const FARM_ROWS = 3;
export const FARM_COLS = 4;
export const FARM_TILE_COUNT = FARM_ROWS * FARM_COLS;

export const STARTER_GOLD = 120;
export const DAILY_ALLOWANCE_GOLD = 35;
export const CLINIC_RESCUE_FEE = 60;
export const RUNAWAY_RESCUE_FEE = 50;
export const APOLOGIES_REQUIRED = 3;
export const EGG_WARMTH_STEP = 25;

export const SICK_STAT_THRESHOLD = 10;
export const SICK_TO_CLINIC_MS = 24 * HOUR_MS;
export const LOW_MOOD_THRESHOLD = 5;
export const LOW_MOOD_TO_RUNAWAY_MS = 12 * HOUR_MS;

export const WATERED_SPEED_MULTIPLIER = 1.5;
export const FERTILIZED_SPEED_MULTIPLIER = 1.5;

export const STAGE_THRESHOLDS_MS: Record<GrowthStage, number> = {
  egg: 1 * DAY_MS,
  baby: 14 * DAY_MS,
  youth: 21 * DAY_MS,
  adult: 35 * DAY_MS,
};

export const STAGE_XP_THRESHOLDS: Record<GrowthStage, number> = {
  egg: 0,
  baby: 0,
  youth: 500,
  adult: 1500,
};

export const STAGE_LABELS: Record<GrowthStage, string> = {
  egg: '蛋',
  baby: '幼年期',
  youth: '成长期',
  adult: '成年期',
};

export const GENDER_LABELS: Record<Gender, string> = {
  boy: '男宝',
  girl: '女宝',
};

export const ACTIVITY_LABELS: Record<PetActivity, string> = {
  idle: '悠闲发呆',
  happy: '开心雀跃',
  eating: '大快朵颐',
  bath: '木桶泡澡',
  sick: '生病发烧',
  sleep: '油灯安睡',
  study: '认真学习',
  clinic: '诊所休养',
  runaway: '离家出走',
};

export const ALL_CROP_IDS: readonly CropId[] = [
  'radish',
  'lettuce',
  'strawberry',
  'pumpkin',
] as const;

export const ALL_RECIPE_IDS: readonly RecipeId[] = [
  'veggie_soup',
  'strawberry_pie',
  'berry_milk',
] as const;

export const ALL_ITEM_IDS: readonly ItemId[] = [
  'seed_radish',
  'seed_lettuce',
  'seed_strawberry',
  'seed_pumpkin',
  'crop_radish',
  'crop_lettuce',
  'crop_strawberry',
  'crop_pumpkin',
  'bread',
  'milk',
  'strawberry_pie',
  'veggie_soup',
  'berry_milk',
  'soap',
  'herbal_tea',
  'fertilizer',
  'gift_ribbon',
] as const;

export const CROPS: Record<CropId, CropDefinition> = {
  radish: {
    id: 'radish',
    name: '小萝卜',
    description: '3 分钟即可成熟的速生小萝卜，清脆爽口。',
    growthMs: 3 * MINUTE_MS,
    seedItemId: 'seed_radish',
    cropItemId: 'crop_radish',
    harvestYield: 1,
    sellPrice: 14,
    xpReward: 4,
    colors: {
      primary: '#e85d6b',
      secondary: '#fff1e6',
      leaf: '#5b9e47',
    },
  },
  lettuce: {
    id: 'lettuce',
    name: '脆生菜',
    description: '10 分钟成熟的翠绿生菜，是田园蔬菜汤的灵魂。',
    growthMs: 10 * MINUTE_MS,
    seedItemId: 'seed_lettuce',
    cropItemId: 'crop_lettuce',
    harvestYield: 1,
    sellPrice: 26,
    xpReward: 7,
    colors: {
      primary: '#7bc950',
      secondary: '#b9e786',
      leaf: '#458237',
    },
  },
  strawberry: {
    id: 'strawberry',
    name: '甜草莓',
    description: '2 小时成熟的红润浆果，香气四溢，烘焙首选。',
    growthMs: 2 * HOUR_MS,
    seedItemId: 'seed_strawberry',
    cropItemId: 'crop_strawberry',
    harvestYield: 1,
    sellPrice: 58,
    xpReward: 14,
    colors: {
      primary: '#df3b4d',
      secondary: '#ff9aa2',
      leaf: '#4c9141',
    },
  },
  pumpkin: {
    id: 'pumpkin',
    name: '金南瓜',
    description: '8 小时成熟的过夜大南瓜，金黄饱满、售价可观。',
    growthMs: 8 * HOUR_MS,
    seedItemId: 'seed_pumpkin',
    cropItemId: 'crop_pumpkin',
    harvestYield: 1,
    sellPrice: 115,
    xpReward: 24,
    colors: {
      primary: '#ea8529',
      secondary: '#f6b34b',
      leaf: '#4f7d34',
    },
  },
};

export const ITEMS: Record<ItemId, ItemDefinition> = {
  seed_radish: {
    id: 'seed_radish',
    name: '小萝卜种子',
    description: '种下后约 3 分钟可收获小萝卜。',
    category: 'seed',
    buyPrice: 8,
    sellPrice: 4,
    stats: {},
    cropId: 'radish',
  },
  seed_lettuce: {
    id: 'seed_lettuce',
    name: '脆生菜种子',
    description: '种下后约 10 分钟可收获脆生菜。',
    category: 'seed',
    buyPrice: 15,
    sellPrice: 7,
    stats: {},
    cropId: 'lettuce',
  },
  seed_strawberry: {
    id: 'seed_strawberry',
    name: '甜草莓种子',
    description: '种下后约 2 小时可收获甜草莓。',
    category: 'seed',
    buyPrice: 30,
    sellPrice: 15,
    stats: {},
    cropId: 'strawberry',
  },
  seed_pumpkin: {
    id: 'seed_pumpkin',
    name: '金南瓜种子',
    description: '种下后约 8 小时可收获金南瓜。',
    category: 'seed',
    buyPrice: 55,
    sellPrice: 27,
    stats: {},
    cropId: 'pumpkin',
  },
  crop_radish: {
    id: 'crop_radish',
    name: '小萝卜',
    description: '刚从菜地拔出的水灵小萝卜，可做菜也可直接啃。',
    category: 'crop',
    buyPrice: null,
    sellPrice: 14,
    stats: { hunger: 12, mood: 2, xp: 2 },
    cropId: 'radish',
  },
  crop_lettuce: {
    id: 'crop_lettuce',
    name: '脆生菜',
    description: '清甜多汁的新鲜生菜，适合炖汤或直接加餐。',
    category: 'crop',
    buyPrice: null,
    sellPrice: 26,
    stats: { hunger: 16, mood: 4, xp: 3 },
    cropId: 'lettuce',
  },
  crop_strawberry: {
    id: 'crop_strawberry',
    name: '甜草莓',
    description: '酸甜可口的田园草莓，做甜点风味绝佳。',
    category: 'crop',
    buyPrice: null,
    sellPrice: 58,
    stats: { hunger: 18, mood: 12, xp: 5 },
    cropId: 'strawberry',
  },
  crop_pumpkin: {
    id: 'crop_pumpkin',
    name: '金南瓜',
    description: '沉甸甸的金黄南瓜，卖给杂货铺很划算。',
    category: 'crop',
    buyPrice: null,
    sellPrice: 115,
    stats: { hunger: 28, mood: 8, xp: 6 },
    cropId: 'pumpkin',
  },
  bread: {
    id: 'bread',
    name: '全麦面包',
    description: '杂货铺每日现烤的松软面包，扎实顶饱。',
    category: 'food',
    buyPrice: 18,
    sellPrice: 9,
    stats: { hunger: 26, mood: 4, xp: 4 },
  },
  milk: {
    id: 'milk',
    name: '鲜牛奶',
    description: '温润香醇的牧场鲜奶，可饮用也可作烘焙原料。',
    category: 'food',
    buyPrice: 22,
    sellPrice: 11,
    stats: { hunger: 18, mood: 10, energy: 10, xp: 5 },
  },
  veggie_soup: {
    id: 'veggie_soup',
    name: '田园蔬菜汤',
    description: '小萝卜与脆生菜慢火熬煮的暖胃浓汤，饱腹又舒心。',
    category: 'food',
    buyPrice: null,
    sellPrice: 62,
    stats: { hunger: 48, mood: 22, energy: 12, xp: 18 },
  },
  strawberry_pie: {
    id: 'strawberry_pie',
    name: '手作草莓派',
    description: '酥脆派皮裹着满满甜草莓与鲜奶，大幅提升饱食、心情与成长。',
    category: 'food',
    buyPrice: null,
    sellPrice: 160,
    stats: { hunger: 65, mood: 38, energy: 20, xp: 35 },
  },
  berry_milk: {
    id: 'berry_milk',
    name: '草莓热牛奶',
    description: '草莓果香融进热牛奶，特别抚慰心情并恢复体力。',
    category: 'food',
    buyPrice: null,
    sellPrice: 95,
    stats: { hunger: 28, mood: 34, energy: 32, xp: 22 },
  },
  soap: {
    id: 'soap',
    name: '橡木香皂',
    description: '带着森林清香的手工香皂，木桶泡澡必备。',
    category: 'care',
    buyPrice: 15,
    sellPrice: 7,
    stats: { cleanliness: 45, mood: 8, xp: 4 },
  },
  herbal_tea: {
    id: 'herbal_tea',
    name: '草药茶',
    description: '小镇诊所秘方草药茶，专治着凉发烧与生病不适。',
    category: 'care',
    buyPrice: 28,
    sellPrice: 14,
    stats: { hunger: 5, mood: 12, energy: 15, xp: 8 },
  },
  fertilizer: {
    id: 'fertilizer',
    name: '有机肥',
    description: '撒在翻好的菜地上，可使作物生长速度提升 50%。',
    category: 'care',
    buyPrice: 16,
    sellPrice: 8,
    stats: {},
  },
  gift_ribbon: {
    id: 'gift_ribbon',
    name: '红丝带礼盒',
    description: '系着红丝带的小礼物，送给橡果小精灵能让它开心很久。',
    category: 'care',
    buyPrice: 35,
    sellPrice: 17,
    stats: { mood: 35, xp: 10 },
  },
};

export const RECIPES: Record<RecipeId, RecipeDefinition> = {
  veggie_soup: {
    id: 'veggie_soup',
    name: '田园蔬菜汤',
    description: '用 2 个小萝卜 + 1 棵脆生菜熬制的高饱腹暖汤。',
    outputItemId: 'veggie_soup',
    outputQty: 1,
    ingredients: [
      { itemId: 'crop_radish', qty: 2 },
      { itemId: 'crop_lettuce', qty: 1 },
    ],
    energyCost: 4,
    xpReward: 10,
  },
  strawberry_pie: {
    id: 'strawberry_pie',
    name: '手作草莓派',
    description: '用 2 颗甜草莓 + 1 瓶鲜牛奶烘焙的豪华手作大餐。',
    outputItemId: 'strawberry_pie',
    outputQty: 1,
    ingredients: [
      { itemId: 'crop_strawberry', qty: 2 },
      { itemId: 'milk', qty: 1 },
    ],
    energyCost: 6,
    xpReward: 16,
  },
  berry_milk: {
    id: 'berry_milk',
    name: '草莓热牛奶',
    description: '用 1 颗甜草莓 + 1 瓶鲜牛奶调制的元气暖饮。',
    outputItemId: 'berry_milk',
    outputQty: 1,
    ingredients: [
      { itemId: 'crop_strawberry', qty: 1 },
      { itemId: 'milk', qty: 1 },
    ],
    energyCost: 3,
    xpReward: 8,
  },
};
