export type Gender = 'boy' | 'girl';

export type GrowthStage = 'egg' | 'baby' | 'youth' | 'adult';

export type PetActivity =
  | 'idle'
  | 'happy'
  | 'eating'
  | 'bath'
  | 'sick'
  | 'sleep'
  | 'study'
  | 'clinic'
  | 'runaway';

export type CropId = 'radish' | 'lettuce' | 'strawberry' | 'pumpkin';

export type RecipeId = 'veggie_soup' | 'strawberry_pie' | 'berry_milk';

export type ItemId =
  | 'seed_radish'
  | 'seed_lettuce'
  | 'seed_strawberry'
  | 'seed_pumpkin'
  | 'crop_radish'
  | 'crop_lettuce'
  | 'crop_strawberry'
  | 'crop_pumpkin'
  | 'bread'
  | 'milk'
  | 'strawberry_pie'
  | 'veggie_soup'
  | 'berry_milk'
  | 'soap'
  | 'herbal_tea'
  | 'fertilizer'
  | 'gift_ribbon';

export type ItemCategory = 'seed' | 'crop' | 'food' | 'care';

export type RescueMode = 'pay' | 'iou' | 'apologize';

export interface PetStats {
  hunger: number;
  cleanliness: number;
  mood: number;
  energy: number;
}

export interface StatDeltas {
  hunger?: number;
  cleanliness?: number;
  mood?: number;
  energy?: number;
  xp?: number;
}

export interface FarmTile {
  id: number;
  row: number;
  col: number;
  tilled: boolean;
  cropId: CropId | null;
  plantedAt: number | null;
  watered: boolean;
  fertilized: boolean;
  growthProgress: number;
  ready: boolean;
}

export interface SaveState {
  version: 1;
  name: string;
  gender: Gender;
  stage: GrowthStage;
  createdAt: number;
  lastTickAt: number;
  hatchedAt: number | null;
  eggWarmth: number;
  stats: PetStats;
  gold: number;
  xp: number;
  activity: PetActivity;
  activityEndsAt: number | null;
  sickSince: number | null;
  lowMoodSince?: number | null;
  clinicDebt: number;
  apologyCount: number;
  allowanceClaimedDate: string | null;
  inventory: Record<ItemId, number>;
  farm: FarmTile[];
  bubbleText: string | null;
}

export interface GameEvent {
  type: string;
  message: string;
}

export interface ActionResult {
  ok: boolean;
  state: SaveState;
  message: string;
  events?: GameEvent[];
}

export interface CropDefinition {
  id: CropId;
  name: string;
  description: string;
  growthMs: number;
  seedItemId: ItemId;
  cropItemId: ItemId;
  harvestYield: number;
  sellPrice: number;
  xpReward: number;
  colors: {
    primary: string;
    secondary: string;
    leaf: string;
  };
}

export interface ItemDefinition {
  id: ItemId;
  name: string;
  description: string;
  category: ItemCategory;
  buyPrice: number | null;
  sellPrice: number;
  stats: StatDeltas;
  cropId?: CropId;
}

export interface RecipeIngredient {
  itemId: ItemId;
  qty: number;
}

export interface RecipeDefinition {
  id: RecipeId;
  name: string;
  description: string;
  outputItemId: ItemId;
  outputQty: number;
  ingredients: readonly RecipeIngredient[];
  energyCost: number;
  xpReward: number;
}
