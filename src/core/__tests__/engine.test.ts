import { describe, expect, it } from 'vitest';
import {
  ALL_ITEM_IDS,
  APOLOGIES_REQUIRED,
  CLINIC_RESCUE_FEE,
  CROPS,
  DAILY_ALLOWANCE_GOLD,
  DAY_MS,
  HOUR_MS,
  ITEMS,
  MINUTE_MS,
  RECIPES,
  RUNAWAY_RESCUE_FEE,
  STAGE_THRESHOLDS_MS,
  STARTER_GOLD,
  batheCritter,
  buyItem,
  canCookRecipe,
  claimDailyAllowance,
  cookRecipe,
  createInitialState,
  debugAdvanceTime,
  deserializeSaveState,
  feedCritter,
  fertilizeTile,
  getLocalDateKey,
  giftCritter,
  harvestTile,
  normalizeSaveState,
  petCritter,
  plantTile,
  repayClinicDebt,
  rescueFromClinicOrRunaway,
  sellItem,
  serializeSaveState,
  tickState,
  tillTile,
  toggleSleep,
  treatSickness,
  updateCritterProfile,
  warmEgg,
  waterTile,
} from '../index';
import type { SaveState } from '../types';

const BASE_TIME = Date.UTC(2026, 5, 1, 10, 0, 0);

function createHatchedBaby(now: number = BASE_TIME): SaveState {
  let state = createInitialState({ name: '栗子', gender: 'boy', now });
  for (let i = 0; i < 4; i += 1) {
    const res = warmEgg(state, now);
    expect(res.ok).toBe(true);
    state = res.state;
  }
  expect(state.stage).toBe('baby');
  return state;
}

describe('Critter core engine', () => {
  describe('initial state & immutability', () => {
    it('initializes egg stage, starter gold, starter inventory, and 12 farm tiles with 4 pre-tilled', () => {
      const state = createInitialState({
        name: '团子',
        gender: 'girl',
        now: BASE_TIME,
      });

      expect(state.version).toBe(1);
      expect(state.name).toBe('团子');
      expect(state.gender).toBe('girl');
      expect(state.stage).toBe('egg');
      expect(state.createdAt).toBe(BASE_TIME);
      expect(state.lastTickAt).toBe(BASE_TIME);
      expect(state.hatchedAt).toBeNull();
      expect(state.eggWarmth).toBe(0);
      expect(state.gold).toBe(STARTER_GOLD);
      expect(state.gold).toBe(120);

      expect(state.inventory.seed_radish).toBe(4);
      expect(state.inventory.seed_lettuce).toBe(2);
      expect(state.inventory.bread).toBe(2);
      expect(state.inventory.soap).toBe(2);
      expect(state.inventory.herbal_tea).toBe(1);
      expect(state.inventory.fertilizer).toBe(2);
      for (const id of ALL_ITEM_IDS) {
        expect(typeof state.inventory[id]).toBe('number');
      }

      expect(state.farm).toHaveLength(12);
      expect(state.farm.filter((t) => t.tilled)).toHaveLength(4);
      expect(state.farm[0]).toMatchObject({ id: 0, row: 0, col: 0, tilled: true });
      expect(state.farm[11]).toMatchObject({ id: 11, row: 2, col: 3, tilled: false });
    });

    it('never mutates input state during tick or actions', () => {
      const original = createHatchedBaby(BASE_TIME);
      const snapshot = JSON.stringify(original);

      tickState(original, BASE_TIME + 4 * HOUR_MS);
      feedCritter(original, 'bread', BASE_TIME);
      batheCritter(original, BASE_TIME);
      plantTile(original, 0, 'radish', BASE_TIME);
      buyItem(original, 'milk', 1);

      expect(JSON.stringify(original)).toBe(snapshot);
    });
  });

  describe('egg hatching & 4-stage evolution', () => {
    it('hatches immediately once eggWarmth reaches 100', () => {
      let state = createInitialState({ now: BASE_TIME });
      for (let step = 1; step <= 3; step += 1) {
        const res = warmEgg(state, BASE_TIME + step * 1000);
        expect(res.ok).toBe(true);
        expect(res.state.stage).toBe('egg');
        expect(res.state.eggWarmth).toBe(step * 25);
        state = res.state;
      }

      const hatchRes = warmEgg(state, BASE_TIME + 4000);
      expect(hatchRes.ok).toBe(true);
      expect(hatchRes.state.stage).toBe('baby');
      expect(hatchRes.state.eggWarmth).toBe(100);
      expect(hatchRes.state.hatchedAt).toBe(BASE_TIME + 4000);
      expect(hatchRes.events?.some((e) => e.type === 'hatched')).toBe(true);

      const secondWarm = warmEgg(hatchRes.state, BASE_TIME + 5000);
      expect(secondWarm.ok).toBe(false);
    });

    it('auto-hatches after 1 real day via tickState', () => {
      const egg = createInitialState({ now: BASE_TIME });
      const beforeDay = tickState(egg, BASE_TIME + 12 * HOUR_MS);
      expect(beforeDay.state.stage).toBe('egg');

      const afterDay = tickState(beforeDay.state, BASE_TIME + STAGE_THRESHOLDS_MS.egg);
      expect(afterDay.state.stage).toBe('baby');
      expect(afterDay.state.hatchedAt).toBe(BASE_TIME + DAY_MS);
      expect(afterDay.events.some((e) => e.type === 'hatched')).toBe(true);
    });

    it('evolves baby -> youth at 14 days and youth -> adult at 35 days from hatch', () => {
      let state = createHatchedBaby(BASE_TIME);

      const day13 = debugAdvanceTime(state, 13 * DAY_MS);
      expect(day13.ok).toBe(true);
      expect(day13.state.stage).toBe('baby');

      const day14 = debugAdvanceTime(day13.state, 1 * DAY_MS);
      expect(day14.state.stage).toBe('youth');
      expect(day14.events?.some((e) => e.type === 'stage_evolved')).toBe(true);

      const day34 = debugAdvanceTime(day14.state, 20 * DAY_MS);
      expect(day34.state.stage).toBe('youth');

      const day35 = debugAdvanceTime(day34.state, 1 * DAY_MS);
      expect(day35.state.stage).toBe('adult');
      expect(day35.events?.some((e) => e.type === 'stage_evolved')).toBe(true);

      // debugAdvanceTime keeps lastTickAt anchored so subsequent real-time ticks still run
      expect(day35.state.lastTickAt).toBe(BASE_TIME);
    });
  });

  describe('real-time offline decay, sleep recovery & care actions', () => {
    it('decays hunger, cleanliness, mood, and energy over real elapsed time', () => {
      const baby = createHatchedBaby(BASE_TIME);
      const { state: after4h } = tickState(baby, BASE_TIME + 4 * HOUR_MS);

      expect(after4h.stats.hunger).toBeLessThan(baby.stats.hunger);
      expect(after4h.stats.cleanliness).toBeLessThan(baby.stats.cleanliness);
      expect(after4h.stats.mood).toBeLessThan(baby.stats.mood);
      expect(after4h.stats.energy).toBeLessThan(baby.stats.energy);
      expect(after4h.activity).toBe('idle');
    });

    it('ignores backward clock timestamps safely', () => {
      const baby = createHatchedBaby(BASE_TIME);
      const { state: unchanged, events } = tickState(baby, BASE_TIME - HOUR_MS);
      expect(unchanged).toEqual(baby);
      expect(events).toHaveLength(0);
    });

    it('recovers energy quickly while sleeping and slows hunger/cleanliness decay', () => {
      const baby = createHatchedBaby(BASE_TIME);
      const tired: SaveState = {
        ...baby,
        stats: { ...baby.stats, energy: 20 },
      };

      const asleepRes = toggleSleep(tired, BASE_TIME);
      expect(asleepRes.ok).toBe(true);
      expect(asleepRes.state.activity).toBe('sleep');

      const { state: wokeCheck } = tickState(asleepRes.state, BASE_TIME + 3 * HOUR_MS);
      expect(wokeCheck.stats.energy).toBeGreaterThan(60);

      const { state: awakeCheck } = tickState(tired, BASE_TIME + 3 * HOUR_MS);
      expect(wokeCheck.stats.hunger).toBeGreaterThan(awakeCheck.stats.hunger);
      expect(wokeCheck.stats.cleanliness).toBeGreaterThan(awakeCheck.stats.cleanliness);

      const wakeRes = toggleSleep(wokeCheck, BASE_TIME + 3 * HOUR_MS);
      expect(wakeRes.ok).toBe(true);
      expect(wakeRes.state.activity).toBe('idle');
    });

    it('supports petting, feeding, bathing, gifting, and profile updates', () => {
      const baby = createHatchedBaby(BASE_TIME);
      const hungryDirty: SaveState = {
        ...baby,
        stats: { hunger: 40, cleanliness: 35, mood: 50, energy: 70 },
        inventory: { ...baby.inventory, gift_ribbon: 1 },
      };

      const petRes = petCritter(hungryDirty, BASE_TIME);
      expect(petRes.ok).toBe(true);
      expect(petRes.state.stats.mood).toBe(62);
      expect(petRes.state.activity).toBe('happy');

      const feedRes = feedCritter(petRes.state, 'bread', BASE_TIME + 1000);
      expect(feedRes.ok).toBe(true);
      expect(feedRes.state.inventory.bread).toBe(baby.inventory.bread - 1);
      expect(feedRes.state.stats.hunger).toBeGreaterThan(60);
      expect(feedRes.state.activity).toBe('eating');

      const bathRes = batheCritter(feedRes.state, BASE_TIME + 2000);
      expect(bathRes.ok).toBe(true);
      expect(bathRes.state.inventory.soap).toBe(baby.inventory.soap - 1);
      expect(bathRes.state.stats.cleanliness).toBeGreaterThan(75);
      expect(bathRes.state.activity).toBe('bath');

      const giftRes = giftCritter(bathRes.state, BASE_TIME + 3000);
      expect(giftRes.ok).toBe(true);
      expect(giftRes.state.inventory.gift_ribbon).toBe(0);
      expect(giftRes.state.stats.mood).toBe(100);

      const profileRes = updateCritterProfile(giftRes.state, {
        name: '小豆丁',
        gender: 'girl',
      });
      expect(profileRes.ok).toBe(true);
      expect(profileRes.state.name).toBe('小豆丁');
      expect(profileRes.state.gender).toBe('girl');
    });
  });

  describe('sickness -> clinic, low mood -> runaway & anti-bankruptcy safeguards', () => {
    it('triggers sickness when hunger <= 10 and cures cleanly with herbal tea without instant relapse', () => {
      const baby = createHatchedBaby(BASE_TIME);
      const starving: SaveState = {
        ...baby,
        stats: { hunger: 11, cleanliness: 80, mood: 70, energy: 70 },
      };

      const { state: sickState, events } = tickState(starving, BASE_TIME + 30 * MINUTE_MS);
      expect(sickState.activity).toBe('sick');
      expect(sickState.sickSince).not.toBeNull();
      expect(events.some((e) => e.type === 'sick')).toBe(true);
      expect(sickState.bubbleText).toContain('草药茶');

      const cureRes = treatSickness(sickState, BASE_TIME + 35 * MINUTE_MS);
      expect(cureRes.ok).toBe(true);
      expect(cureRes.state.activity).toBe('happy');
      expect(cureRes.state.sickSince).toBeNull();
      expect(cureRes.state.inventory.herbal_tea).toBe(0);
      expect(cureRes.state.stats.hunger).toBeGreaterThanOrEqual(25);

      // Should remain healthy on subsequent short tick
      const { state: afterCureTick } = tickState(
        cureRes.state,
        BASE_TIME + 45 * MINUTE_MS,
      );
      expect(afterCureTick.activity).not.toBe('sick');
    });

    it('escalates untreated sickness (> 24h) to clinic and supports pay, 0-gold IOU, debt repay, and 3x apologize', () => {
      const baby = createHatchedBaby(BASE_TIME);
      const sickStart: SaveState = {
        ...baby,
        stats: { hunger: 5, cleanliness: 50, mood: 60, energy: 50 },
        activity: 'sick',
        sickSince: BASE_TIME,
      };

      const { state: clinicState, events } = tickState(
        sickStart,
        BASE_TIME + 24 * HOUR_MS,
      );
      expect(clinicState.activity).toBe('clinic');
      expect(events.some((e) => e.type === 'clinic')).toBe(true);

      // Regular care actions blocked while in clinic
      expect(feedCritter(clinicState, 'bread', BASE_TIME + 24 * HOUR_MS).ok).toBe(false);

      // Mode 1: pay with enough gold
      const payRes = rescueFromClinicOrRunaway(
        clinicState,
        'pay',
        BASE_TIME + 24 * HOUR_MS,
      );
      expect(payRes.ok).toBe(true);
      expect(payRes.state.gold).toBe(clinicState.gold - CLINIC_RESCUE_FEE);
      expect(payRes.state.activity).toBe('happy');
      expect(payRes.state.stats.hunger).toBeGreaterThanOrEqual(45);

      // Mode 2: IOU anti-bankruptcy works at 0 gold
      const brokeClinic: SaveState = { ...clinicState, gold: 0 };
      const payFail = rescueFromClinicOrRunaway(
        brokeClinic,
        'pay',
        BASE_TIME + 24 * HOUR_MS,
      );
      expect(payFail.ok).toBe(false);

      const iouRes = rescueFromClinicOrRunaway(
        brokeClinic,
        'iou',
        BASE_TIME + 24 * HOUR_MS,
      );
      expect(iouRes.ok).toBe(true);
      expect(iouRes.state.gold).toBe(0);
      expect(iouRes.state.clinicDebt).toBe(CLINIC_RESCUE_FEE);
      expect(iouRes.state.activity).toBe('happy');

      // Can repay debt later once gold is earned
      const repaid = repayClinicDebt({ ...iouRes.state, gold: 100 });
      expect(repaid.ok).toBe(true);
      expect(repaid.state.clinicDebt).toBe(0);
      expect(repaid.state.gold).toBe(100 - CLINIC_RESCUE_FEE);

      // Mode 3: Apologize 3 times works at 0 gold with 0 debt
      let apolState = brokeClinic;
      for (let i = 1; i < APOLOGIES_REQUIRED; i += 1) {
        const step = rescueFromClinicOrRunaway(
          apolState,
          'apologize',
          BASE_TIME + 24 * HOUR_MS + i * 1000,
        );
        expect(step.ok).toBe(true);
        expect(step.state.activity).toBe('clinic');
        expect(step.state.apologyCount).toBe(i);
        apolState = step.state;
      }
      const finalApol = rescueFromClinicOrRunaway(
        apolState,
        'apologize',
        BASE_TIME + 24 * HOUR_MS + 5000,
      );
      expect(finalApol.ok).toBe(true);
      expect(finalApol.state.activity).toBe('happy');
      expect(finalApol.state.apologyCount).toBe(0);
      expect(finalApol.state.clinicDebt).toBe(0);
    });

    it('triggers runaway if mood <= 5 persists for > 12h and rescues cleanly', () => {
      const baby = createHatchedBaby(BASE_TIME);
      const sadHealthy: SaveState = {
        ...baby,
        stats: { hunger: 90, cleanliness: 90, mood: 4, energy: 90 },
      };

      const { state: stillHome } = tickState(sadHealthy, BASE_TIME + 11 * HOUR_MS);
      expect(stillHome.activity).not.toBe('runaway');

      const { state: runawayState, events } = tickState(
        stillHome,
        BASE_TIME + 12 * HOUR_MS + MINUTE_MS,
      );
      expect(runawayState.activity).toBe('runaway');
      expect(events.some((e) => e.type === 'runaway')).toBe(true);

      const paidBack = rescueFromClinicOrRunaway(
        runawayState,
        'pay',
        BASE_TIME + 13 * HOUR_MS,
      );
      expect(paidBack.ok).toBe(true);
      expect(paidBack.state.gold).toBe(runawayState.gold - RUNAWAY_RESCUE_FEE);
      expect(paidBack.state.activity).toBe('happy');

      // Gift ribbon also coaxes a runaway critter back home
      const withRibbon: SaveState = {
        ...runawayState,
        inventory: { ...runawayState.inventory, gift_ribbon: 1 },
      };
      const coaxed = giftCritter(withRibbon, BASE_TIME + 13 * HOUR_MS);
      expect(coaxed.ok).toBe(true);
      expect(coaxed.state.activity).toBe('happy');
      expect(coaxed.state.inventory.gift_ribbon).toBe(0);
    });

    it('handles single 48h offline jump (healthy -> sick -> clinic) and cleanliness <= 10 sickness', () => {
      const baby = createHatchedBaby(BASE_TIME);
      const { state: after48h, events } = tickState(baby, BASE_TIME + 48 * HOUR_MS);
      expect(after48h.activity).toBe('clinic');
      expect(events.some((e) => e.type === 'sick')).toBe(true);
      expect(events.some((e) => e.type === 'clinic')).toBe(true);

      const dirtyBaby: SaveState = {
        ...baby,
        stats: { hunger: 90, cleanliness: 10.5, mood: 80, energy: 80 },
      };
      const { state: sickFromDirt } = tickState(dirtyBaby, BASE_TIME + 30 * MINUTE_MS);
      expect(sickFromDirt.activity).toBe('sick');
    });

    it('expires transient activities back to idle and rejects missing care items cleanly', () => {
      const baby = createHatchedBaby(BASE_TIME);
      const petted = petCritter(baby, BASE_TIME);
      expect(petted.state.activity).toBe('happy');
      expect(petted.state.activityEndsAt).not.toBeNull();

      const { state: backToIdle } = tickState(petted.state, BASE_TIME + 10_000);
      expect(backToIdle.activity).toBe('idle');
      expect(backToIdle.activityEndsAt).toBeNull();

      const emptyInv: SaveState = {
        ...backToIdle,
        inventory: {
          ...backToIdle.inventory,
          bread: 0,
          soap: 0,
          herbal_tea: 0,
          fertilizer: 0,
        },
        activity: 'sick',
        sickSince: BASE_TIME + 10_000,
      };
      expect(feedCritter(emptyInv, 'bread', BASE_TIME + 10_000).ok).toBe(false);
      expect(batheCritter(emptyInv, BASE_TIME + 10_000).ok).toBe(false);
      expect(treatSickness(emptyInv, BASE_TIME + 10_000).ok).toBe(false);
      expect(fertilizeTile(emptyInv, 0).ok).toBe(false);
    });

    it('keeps incremental 1-minute ticks consistent with a single 2-hour tick', () => {
      const baby = createHatchedBaby(BASE_TIME);
      const { state: singleJump } = tickState(baby, BASE_TIME + 2 * HOUR_MS);

      let stepped = baby;
      for (let m = 1; m <= 120; m += 1) {
        stepped = tickState(stepped, BASE_TIME + m * MINUTE_MS).state;
      }

      expect(stepped.stats.hunger).toBeCloseTo(singleJump.stats.hunger, 2);
      expect(stepped.stats.cleanliness).toBeCloseTo(singleJump.stats.cleanliness, 2);
      expect(stepped.stats.mood).toBeCloseTo(singleJump.stats.mood, 2);
      expect(stepped.stats.energy).toBeCloseTo(singleJump.stats.energy, 2);
    });
  });

  describe('farming lifecycle', () => {
    it('completes till -> plant -> water -> fertilize -> grow -> harvest and respects speed multipliers', () => {
      let state = createHatchedBaby(BASE_TIME);

      // Untilled tile #4 cannot be planted before tilling
      expect(plantTile(state, 4, 'radish', BASE_TIME).ok).toBe(false);

      const tilled = tillTile(state, 4);
      expect(tilled.ok).toBe(true);
      expect(tilled.state.farm[4]!.tilled).toBe(true);
      state = tilled.state;

      // Plant radish on tile 0 (dry), tile 1 (watered), tile 4 (watered + fertilized)
      state = plantTile(state, 0, 'radish', BASE_TIME).state;
      state = plantTile(state, 1, 'radish', BASE_TIME).state;
      state = plantTile(state, 4, 'radish', BASE_TIME).state;

      state = waterTile(state, 1).state;
      state = waterTile(state, 4).state;
      state = fertilizeTile(state, 4).state;

      expect(state.inventory.seed_radish).toBe(1);
      expect(state.inventory.fertilizer).toBe(1);

      // After 85 seconds: watered+fertilized (2.25x -> 80s needed) is ready; watered (120s) and dry (180s) are not
      const after85s = tickState(state, BASE_TIME + 85_000);
      expect(after85s.state.farm[4]!.ready).toBe(true);
      expect(after85s.state.farm[1]!.ready).toBe(false);
      expect(after85s.state.farm[0]!.ready).toBe(false);
      expect(after85s.state.farm[1]!.growthProgress).toBeGreaterThan(
        after85s.state.farm[0]!.growthProgress,
      );
      expect(after85s.events.some((e) => e.type === 'crop_ready')).toBe(true);
      expect(after85s.state.bubbleText).toContain('小萝卜');

      // Cannot harvest unripe tile 0 yet
      expect(harvestTile(after85s.state, 0, BASE_TIME + 85_000).ok).toBe(false);

      // Harvest ready tile 4
      const harvested = harvestTile(after85s.state, 4, BASE_TIME + 85_000);
      expect(harvested.ok).toBe(true);
      expect(harvested.state.inventory.crop_radish).toBe(1);
      expect(harvested.state.farm[4]!.cropId).toBeNull();
      expect(harvested.state.farm[4]!.tilled).toBe(true);
      expect(harvested.state.farm[4]!.watered).toBe(false);
      expect(harvested.state.farm[4]!.fertilized).toBe(false);

      // After full radish growthMs (3 min), dry tile 0 is also ready
      const after3m = tickState(harvested.state, BASE_TIME + CROPS.radish.growthMs);
      expect(after3m.state.farm[0]!.ready).toBe(true);
      expect(after3m.state.farm[1]!.ready).toBe(true);
    });
  });

  describe('cooking recipes & shop economy', () => {
    it('cooks veggie_soup, strawberry_pie, and berry_milk from ingredients and blocks when missing', () => {
      let state = createHatchedBaby(BASE_TIME);
      expect(canCookRecipe(state, 'veggie_soup')).toBe(false);
      expect(cookRecipe(state, 'veggie_soup').ok).toBe(false);

      state = {
        ...state,
        inventory: {
          ...state.inventory,
          crop_radish: 2,
          crop_lettuce: 1,
          crop_strawberry: 3,
          milk: 2,
        },
      };

      const soupRes = cookRecipe(state, 'veggie_soup');
      expect(soupRes.ok).toBe(true);
      expect(soupRes.state.inventory.veggie_soup).toBe(1);
      expect(soupRes.state.inventory.crop_radish).toBe(0);
      expect(soupRes.state.inventory.crop_lettuce).toBe(0);

      const pieRes = cookRecipe(soupRes.state, 'strawberry_pie');
      expect(pieRes.ok).toBe(true);
      expect(pieRes.state.inventory.strawberry_pie).toBe(1);
      expect(pieRes.state.inventory.crop_strawberry).toBe(1);
      expect(pieRes.state.inventory.milk).toBe(1);

      const berryMilkRes = cookRecipe(pieRes.state, 'berry_milk');
      expect(berryMilkRes.ok).toBe(true);
      expect(berryMilkRes.state.inventory.berry_milk).toBe(1);
      expect(berryMilkRes.state.inventory.crop_strawberry).toBe(0);
      expect(berryMilkRes.state.inventory.milk).toBe(0);

      // Feeding strawberry_pie gives huge hunger + mood + xp
      const hungryState: SaveState = {
        ...berryMilkRes.state,
        stats: { hunger: 20, cleanliness: 80, mood: 30, energy: 40 },
      };
      const beforeXp = hungryState.xp;
      const fedPie = feedCritter(hungryState, 'strawberry_pie', BASE_TIME);
      expect(fedPie.ok).toBe(true);
      expect(fedPie.state.stats.hunger).toBe(20 + (ITEMS.strawberry_pie.stats.hunger ?? 0));
      expect(fedPie.state.stats.mood).toBe(30 + (ITEMS.strawberry_pie.stats.mood ?? 0));
      expect(fedPie.state.xp).toBe(beforeXp + (ITEMS.strawberry_pie.stats.xp ?? 0));
      expect(RECIPES.strawberry_pie.outputItemId).toBe('strawberry_pie');
    });

    it('buys and sells items accurately and guards invalid transactions', () => {
      let state = createHatchedBaby(BASE_TIME);

      const buyRes = buyItem(state, 'seed_strawberry', 2);
      expect(buyRes.ok).toBe(true);
      expect(buyRes.state.gold).toBe(STARTER_GOLD - 2 * ITEMS.seed_strawberry.buyPrice!);
      expect(buyRes.state.inventory.seed_strawberry).toBe(2);
      state = buyRes.state;

      // Cannot buy unbuyable farm crops or over budget
      expect(buyItem(state, 'crop_pumpkin', 1).ok).toBe(false);
      expect(buyItem(state, 'seed_pumpkin', 99).ok).toBe(false);
      expect(buyItem(state, 'bread', 0).ok).toBe(false);

      // Sell harvested pumpkin
      const withPumpkin: SaveState = {
        ...state,
        inventory: { ...state.inventory, crop_pumpkin: 2 },
      };
      const sellRes = sellItem(withPumpkin, 'crop_pumpkin', 2);
      expect(sellRes.ok).toBe(true);
      expect(sellRes.state.inventory.crop_pumpkin).toBe(0);
      expect(sellRes.state.gold).toBe(
        withPumpkin.gold + 2 * ITEMS.crop_pumpkin.sellPrice,
      );

      // Cannot sell more than owned
      expect(sellItem(sellRes.state, 'crop_pumpkin', 1).ok).toBe(false);
    });
  });

  describe('daily allowance', () => {
    it('grants +35G once per local day in egg/baby stages and disables in youth/adult', () => {
      const egg = createInitialState({ now: BASE_TIME });
      const first = claimDailyAllowance(egg, BASE_TIME);
      expect(first.ok).toBe(true);
      expect(first.state.gold).toBe(STARTER_GOLD + DAILY_ALLOWANCE_GOLD);
      expect(first.state.allowanceClaimedDate).toBe(getLocalDateKey(BASE_TIME));

      // Duplicate same day rejected
      const dup = claimDailyAllowance(first.state, BASE_TIME + 2 * HOUR_MS);
      expect(dup.ok).toBe(false);

      // Next calendar day allowed (even after hatching into baby)
      const nextDayTime = BASE_TIME + DAY_MS;
      const second = claimDailyAllowance(first.state, nextDayTime);
      expect(second.ok).toBe(true);
      expect(second.state.stage).toBe('baby');
      expect(second.state.gold).toBe(STARTER_GOLD + 2 * DAILY_ALLOWANCE_GOLD);

      // Youth stage no longer receives starter allowance
      const youthState = debugAdvanceTime(second.state, 15 * DAY_MS).state;
      expect(youthState.stage).toBe('youth');
      const blocked = claimDailyAllowance(youthState, nextDayTime + 1000);
      expect(blocked.ok).toBe(false);
    });
  });

  describe('save serialization roundtrip', () => {
    it('serializes and deserializes full state cleanly and recovers from partial/corrupt saves', () => {
      let state = createHatchedBaby(BASE_TIME);
      state = plantTile(state, 0, 'strawberry', BASE_TIME).state;
      state = waterTile(state, 0).state;
      state = tickState(state, BASE_TIME + HOUR_MS).state;

      const json = serializeSaveState(state);
      const restored = deserializeSaveState(json, BASE_TIME + HOUR_MS);
      expect(restored).toEqual(state);

      // Corrupt or mismatched version returns null
      expect(deserializeSaveState('not-json')).toBeNull();
      expect(deserializeSaveState(JSON.stringify({ version: 2 }))).toBeNull();

      // Partial save normalizes safely with all inventory items and 12 farm tiles
      const normalized = normalizeSaveState(
        { version: 1, name: '小核桃', gold: 77, inventory: { bread: 5 } },
        BASE_TIME,
      );
      expect(normalized.name).toBe('小核桃');
      expect(normalized.gold).toBe(77);
      expect(normalized.inventory.bread).toBe(5);
      expect(normalized.inventory.seed_radish).toBe(0);
      expect(normalized.farm).toHaveLength(12);
    });
  });
});
