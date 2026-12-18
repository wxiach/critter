import React, { useCallback, useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import {
  ACTIVITY_LABELS,
  ALL_CROP_IDS,
  ALL_ITEM_IDS,
  CROPS,
  DAY_MS,
  GENDER_LABELS,
  HOUR_MS,
  ITEMS,
  MINUTE_MS,
  STAGE_LABELS,
  batheCritter,
  buyItem,
  claimDailyAllowance,
  cookRecipe,
  createInitialState,
  debugAdvanceTime,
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
  tickState,
  tillTile,
  toggleSleep,
  treatSickness,
  updateCritterProfile,
  warmEgg,
  waterTile,
} from '../core';
import type {
  ActionResult,
  CropId,
  Gender,
  ItemId,
  RecipeId,
  RescueMode,
  SaveState,
} from '../core';
import { loadSave, persistSave, subscribeSaveUpdates } from '../platform/bridge';
import {
  HomesteadScene,
  type FarmActionFeedback,
  type FarmTool,
  type NearbyPrompt,
  type WorldFxKind,
} from './HomesteadScene';
import {
  HdItemIcon,
  HdPortrait,
  HomesteadModals,
  UiIcon,
  type HomesteadModalId,
} from './HomesteadModals';
import {
  WORLD_BASE_HEIGHT,
  WORLD_BASE_WIDTH,
  createDefaultHomesteadLayout,
  loadHomesteadLayout,
  type NormalizedHomesteadLayout,
  type UiIconKey,
} from './homesteadAssets';
import { getDayPhaseVisual, type LandmarkId } from './mapLayout';
import './homestead.css';

interface ToastEntry {
  id: number;
  text: string;
}

const TOOL_SLOTS: ReadonlyArray<{
  id: Exclude<FarmTool, 'plant'>;
  keyNum: string;
  icon: UiIconKey;
  label: string;
}> = [
  { id: 'auto', keyNum: '1', icon: 'tool-auto', label: '智能耕作（自动翻土/播种/浇水/收获）' },
  { id: 'till', keyNum: '2', icon: 'tool-hoe', label: '锄头（翻土）' },
  { id: 'water', keyNum: '3', icon: 'tool-water', label: '水壶（浇水加速）' },
  { id: 'fertilize', keyNum: '4', icon: 'tool-fertilizer', label: '有机肥（施肥加速）' },
  { id: 'harvest', keyNum: '5', icon: 'tool-basket', label: '收获篮（采收作物）' },
];

function formatClock(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function getShortWeatherChar(phase: 'morning' | 'day' | 'evening' | 'night'): string {
  switch (phase) {
    case 'morning':
      return '晨';
    case 'day':
      return '晴';
    case 'evening':
      return '暮';
    case 'night':
      return '夜';
  }
}

function PocketWatchDial({ now }: { now: Date }): React.JSX.Element {
  const visual = getDayPhaseVisual(now);
  const shortChar = getShortWeatherChar(visual.phase);
  const hours = now.getHours() % 12;
  const mins = now.getMinutes();
  // Map 12h clock onto a cozy top-arc sweep (-65deg .. +65deg)
  const handAngle = ((hours + mins / 60) / 12) * 130 - 65;

  const skyTop =
    visual.phase === 'night'
      ? '#1f3361'
      : visual.phase === 'evening'
        ? '#e5884a'
        : visual.phase === 'morning'
          ? '#8ec8eb'
          : '#7bc3ed';
  const skyBottom =
    visual.phase === 'night'
      ? '#496394'
      : visual.phase === 'evening'
        ? '#fad089'
        : visual.phase === 'morning'
          ? '#fde4ae'
          : '#dff2fb';

  return (
    <div className="hs-pocket-watch" title={`本地真实时间 ${formatClock(now)} (${visual.label})`}>
      <svg className="hs-watch-crown" viewBox="0 0 24 12" aria-hidden="true">
        <circle
          cx="12"
          cy="6"
          r="4.5"
          fill="#ecc160"
          stroke="#3b2116"
          strokeWidth="2"
        />
        <circle cx="12" cy="6" r="1.8" fill="#8b5518" />
        <rect x="9" y="8.5" width="6" height="3.5" rx="1" fill="#d39635" stroke="#3b2116" strokeWidth="1.4" />
      </svg>

      <div className="hs-watch-dial">
        <svg className="hs-watch-sky" viewBox="0 0 80 40" aria-hidden="true">
          <defs>
            <linearGradient id="hsWatchSkyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={skyTop} />
              <stop offset="100%" stopColor={skyBottom} />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="80" height="40" fill="url(#hsWatchSkyGrad)" />

          {visual.phase === 'night' ? (
            <>
              <circle cx="20" cy="14" r="1.4" fill="#fff8d1" />
              <circle cx="34" cy="9" r="1.1" fill="#fff8d1" />
              <circle cx="48" cy="12" r="1.3" fill="#fff8d1" />
              <path
                d="M61 11 A7 7 0 1 0 67 21 A5.4 5.4 0 1 1 61 11 Z"
                fill="#ffe98a"
                stroke="#3b2116"
                strokeWidth="1"
              />
            </>
          ) : (
            <>
              {/* Puffy left cloud */}
              <g fill="#fffdf6" opacity="0.9">
                <circle cx="17" cy="24" r="6" />
                <circle cx="24" cy="22" r="7" />
                <circle cx="31" cy="25" r="5" />
                <rect x="13" y="24" width="22" height="6" rx="3" />
              </g>
              {/* Golden sun */}
              <g transform="translate(59, 17)">
                <circle cx="0" cy="0" r="6.2" fill="#ffd84d" stroke="#8a4c14" strokeWidth="1.2" />
                <g stroke="#f0a828" strokeWidth="1.3" strokeLinecap="round">
                  <line x1="0" y1="-9.5" x2="0" y2="-7.8" />
                  <line x1="0" y1="7.8" x2="0" y2="9.5" />
                  <line x1="-9.5" y1="0" x2="-7.8" y2="0" />
                  <line x1="7.8" y1="0" x2="9.5" y2="0" />
                  <line x1="-6.8" y1="-6.8" x2="-5.4" y2="-5.4" />
                  <line x1="5.4" y1="5.4" x2="6.8" y2="6.8" />
                  <line x1="-6.8" y1="6.8" x2="-5.4" y2="5.4" />
                  <line x1="5.4" y1="-5.4" x2="6.8" y2="-6.8" />
                </g>
              </g>
            </>
          )}

          {/* Horizon grass strip */}
          <path d="M0 35 Q20 31 40 35 T80 35 L80 40 L0 40 Z" fill="#85ba59" opacity="0.82" />

          {/* Subtle vintage brass dial ticks */}
          <g stroke="#5c3314" strokeWidth="1.2" strokeLinecap="round" opacity="0.7">
            <line x1="40" y1="2" x2="40" y2="6" />
            <line x1="15" y1="12" x2="18" y2="15" />
            <line x1="65" y1="12" x2="62" y2="15" />
          </g>

          {/* Live brass clock hand */}
          <g transform={`translate(40, 38) rotate(${handAngle})`}>
            <path
              d="M-2.2 0 L0 -23 L2.2 0 Z"
              fill="#e3a845"
              stroke="#3b2116"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </g>
          <circle cx="40" cy="38" r="3.6" fill="#f1c562" stroke="#3b2116" strokeWidth="1.3" />
        </svg>
      </div>

      <div className="hs-oak-panel hs-watch-readout">
        <div className="hs-parchment-inset hs-watch-readout-inner">
          {formatClock(now)} {shortChar}
        </div>
      </div>
    </div>
  );
}

export function HomesteadApp(): JSX.Element {
  const [state, setState] = useState<SaveState>(() => createInitialState());
  const [loaded, setLoaded] = useState(false);
  const [isFirstAdoption, setIsFirstAdoption] = useState(false);
  const [modal, setModal] = useState<HomesteadModalId>(null);
  const [selectedTool, setSelectedTool] = useState<FarmTool>('auto');
  const [selectedSeed, setSelectedSeed] = useState<CropId>('radish');
  const [nearbyPrompt, setNearbyPrompt] = useState<NearbyPrompt | null>(null);
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const [ffOpen, setFfOpen] = useState(false);
  const [clockNow, setClockNow] = useState(() => new Date());

  // Synchronous refs for Phaser <-> React bridge without stale closures
  const stateRef = useRef<SaveState>(state);
  const loadedRef = useRef<boolean>(loaded);
  const isFirstAdoptionRef = useRef<boolean>(isFirstAdoption);
  const toolRef = useRef<FarmTool>(selectedTool);
  const seedRef = useRef<CropId>(selectedSeed);
  const layoutRef = useRef<NormalizedHomesteadLayout>(createDefaultHomesteadLayout());
  const phaserHostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<HomesteadScene | null>(null);
  const toastCounterRef = useRef(1);
  const tickCounterRef = useRef(0);

  stateRef.current = state;
  loadedRef.current = loaded;
  isFirstAdoptionRef.current = isFirstAdoption;
  toolRef.current = selectedTool;
  seedRef.current = selectedSeed;

  const pushToast = useCallback((text: string) => {
    const id = toastCounterRef.current++;
    setToasts((prev) => [...prev.slice(-2), { id, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3200);
  }, []);

  const commitState = useCallback(
    (next: SaveState, options?: { persist?: boolean; fx?: WorldFxKind; floatingText?: string }) => {
      stateRef.current = next;
      setState(next);
      sceneRef.current?.syncState(next);
      if (options?.fx || options?.floatingText) {
        sceneRef.current?.spawnWorldEffect(
          options.fx ?? 'sparkle',
          undefined,
          undefined,
          options.floatingText,
        );
      }
      if (options?.persist !== false) {
        void persistSave(next);
      }
    },
    [],
  );

  const applyAction = useCallback(
    (
      result: ActionResult,
      options?: { fx?: WorldFxKind; floatingText?: string; silentToast?: boolean },
    ): boolean => {
      commitState(result.state, {
        persist: true,
        fx: result.ok ? options?.fx : undefined,
        floatingText: result.ok ? options?.floatingText : undefined,
      });
      if (!options?.silentToast && result.message) {
        pushToast(result.message);
      }
      return result.ok;
    },
    [commitState, pushToast],
  );

  // 0. Load measured manifest coordinates from /assets/manifest.json
  useEffect(() => {
    let active = true;
    void loadHomesteadLayout().then((resolved) => {
      if (!active) return;
      layoutRef.current = resolved;
      sceneRef.current?.applyLayout(resolved);
    });
    return () => {
      active = false;
    };
  }, []);

  // 1. Initial load & cross-window save sync
  useEffect(() => {
    let active = true;

    void loadSave().then((saved) => {
      if (!active) return;
      const now = Date.now();
      if (saved) {
        const normalized = normalizeSaveState(saved, now);
        const { state: caughtUp, events } = tickState(normalized, now);
        stateRef.current = caughtUp;
        setState(caughtUp);
        sceneRef.current?.syncState(caughtUp);
        if (events.length > 0) {
          pushToast(events[events.length - 1]!.message);
          void persistSave(caughtUp);
        }
        setIsFirstAdoption(false);
        isFirstAdoptionRef.current = false;
      } else {
        const fresh = createInitialState({ now });
        stateRef.current = fresh;
        setState(fresh);
        sceneRef.current?.syncState(fresh);
        setIsFirstAdoption(true);
        isFirstAdoptionRef.current = true;
        setModal('adopt');
      }
      loadedRef.current = true;
      setLoaded(true);
    });

    const unsub = subscribeSaveUpdates((incoming) => {
      if (!active) return;
      const normalized = normalizeSaveState(incoming, Date.now());
      stateRef.current = normalized;
      setState(normalized);
      sceneRef.current?.syncState(normalized);
      if (isFirstAdoptionRef.current) {
        isFirstAdoptionRef.current = false;
        setIsFirstAdoption(false);
        setModal((prev) => (prev === 'adopt' ? null : prev));
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [pushToast]);

  // 2. Live real-time 1-second tick loop (crop growth, offline catch-up, stat decay)
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      const { state: ticked, events } = tickState(stateRef.current, now);
      tickCounterRef.current += 1;

      stateRef.current = ticked;
      setState(ticked);
      sceneRef.current?.syncState(ticked);

      if (events.length > 0) {
        const latest = events[events.length - 1]!;
        pushToast(latest.message);
        if (
          latest.type === 'crop_ready' ||
          latest.type === 'hatched' ||
          latest.type === 'stage_evolved'
        ) {
          sceneRef.current?.spawnWorldEffect(
            'sparkle',
            undefined,
            undefined,
            latest.type === 'crop_ready' ? '作物成熟!' : '成长进化!',
          );
        }
        if (loadedRef.current && !isFirstAdoptionRef.current) {
          void persistSave(ticked);
        }
      } else if (
        tickCounterRef.current % 10 === 0 &&
        loadedRef.current &&
        !isFirstAdoptionRef.current
      ) {
        void persistSave(ticked);
      }
    }, 1000);

    return () => window.clearInterval(id);
  }, [pushToast]);

  // Flush save cleanly on page unload (never persist unadopted first-launch state)
  useEffect(() => {
    const onBeforeUnload = () => {
      if (!loadedRef.current || isFirstAdoptionRef.current) return;
      void persistSave(stateRef.current);
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // Local clock refresh
  useEffect(() => {
    const id = window.setInterval(() => setClockNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  // Tool hotkeys 1..6 when no modal open
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (modal !== null) return;
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const toolSlot = TOOL_SLOTS.find((b) => b.keyNum === ev.key);
      if (toolSlot) {
        setSelectedTool(toolSlot.id);
        return;
      }
      if (ev.key === '6') {
        if (toolRef.current === 'plant') {
          const idx = ALL_CROP_IDS.indexOf(seedRef.current);
          const next = ALL_CROP_IDS[(idx + 1) % ALL_CROP_IDS.length]!;
          setSelectedSeed(next);
        } else {
          setSelectedTool('plant');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modal]);

  // Pause Phaser keyboard controls while modals are open
  useEffect(() => {
    sceneRef.current?.setModalOpen(modal !== null);
  }, [modal]);

  // 3. Direct Farming Handler (Smart Auto + Manual Tools)
  const handleFarmInteract = useCallback(
    (tileId: number): FarmActionFeedback => {
      const curr = stateRef.current;
      const tile = curr.farm[tileId];
      if (!tile) return { ok: false };

      const now = Date.now();
      const tool = toolRef.current;
      let effectiveTool: Exclude<FarmTool, 'auto'>;

      if (tool === 'auto') {
        if (tile.ready) {
          effectiveTool = 'harvest';
        } else if (!tile.tilled) {
          effectiveTool = 'till';
        } else if (tile.cropId === null) {
          effectiveTool = 'plant';
        } else if (!tile.watered) {
          effectiveTool = 'water';
        } else if (!tile.fertilized && (curr.inventory.fertilizer ?? 0) > 0) {
          effectiveTool = 'fertilize';
        } else {
          const crop = CROPS[tile.cropId];
          const pct = Math.floor(tile.growthProgress * 100);
          return {
            ok: false,
            floatingText: `${crop.name} ${pct}%`,
          };
        }
      } else {
        effectiveTool = tool;
      }

      if (effectiveTool === 'till') {
        const res = tillTile(curr, tileId);
        applyAction(res, { silentToast: res.ok });
        return {
          ok: res.ok,
          floatingText: res.ok ? '翻土成功!' : res.message,
          fx: res.ok ? 'till' : undefined,
        };
      }

      if (effectiveTool === 'plant') {
        let seedCrop = seedRef.current;
        if ((curr.inventory[CROPS[seedCrop].seedItemId] ?? 0) < 1 && tool === 'auto') {
          const fallback = ALL_CROP_IDS.find(
            (cid) => (curr.inventory[CROPS[cid].seedItemId] ?? 0) > 0,
          );
          if (fallback) {
            seedCrop = fallback;
            setSelectedSeed(fallback);
          }
        }
        const res = plantTile(curr, tileId, seedCrop, now);
        applyAction(res, { silentToast: res.ok });
        return {
          ok: res.ok,
          floatingText: res.ok ? `种下${CROPS[seedCrop].name}` : res.message,
          fx: res.ok ? 'plant' : undefined,
        };
      }

      if (effectiveTool === 'water') {
        const res = waterTile(curr, tileId);
        applyAction(res, { silentToast: res.ok });
        return {
          ok: res.ok,
          floatingText: res.ok ? '浇水成功!' : res.message,
          fx: res.ok ? 'water' : undefined,
        };
      }

      if (effectiveTool === 'fertilize') {
        const res = fertilizeTile(curr, tileId);
        applyAction(res, { silentToast: res.ok });
        return {
          ok: res.ok,
          floatingText: res.ok ? '施肥加速!' : res.message,
          fx: res.ok ? 'fertilize' : undefined,
        };
      }

      const cropName = tile.cropId ? CROPS[tile.cropId].name : '作物';
      const res = harvestTile(curr, tileId, now);
      applyAction(res, { silentToast: false });
      return {
        ok: res.ok,
        floatingText: res.ok ? `+1 ${cropName}` : res.message,
        fx: res.ok ? 'harvest' : undefined,
      };
    },
    [applyAction],
  );

  const handleLandmarkInteract = useCallback(
    (landmarkId: LandmarkId) => {
      if (landmarkId === 'well') {
        pushToast('从清泉石井打了一桶清甜井水，水壶装满啦。');
        return;
      }
      setFfOpen(false);
      setModal(landmarkId);
    },
    [pushToast],
  );

  const handlePetSelfClick = useCallback((): FarmActionFeedback => {
    const curr = stateRef.current;
    const now = Date.now();
    if (curr.stage === 'egg') {
      const res = warmEgg(curr, now);
      applyAction(res);
      return {
        ok: res.ok,
        floatingText:
          res.state.stage !== 'egg'
            ? '破壳出生啦!'
            : `孵化 ${Math.round(res.state.eggWarmth)}%`,
        fx: res.state.stage !== 'egg' ? 'sparkle' : 'heart',
      };
    }
    const res = petCritter(curr, now);
    applyAction(res);
    return {
      ok: res.ok,
      floatingText: res.ok ? '心情 +12' : res.message,
      fx: res.ok ? 'heart' : undefined,
    };
  }, [applyAction]);

  // 4. Mount 60fps Phaser 3 Game (HD illustrated antialias: true, StrictMode safe)
  useEffect(() => {
    const host = phaserHostRef.current;
    if (!host) return;

    const scene = new HomesteadScene({
      getState: () => stateRef.current,
      getSelectedTool: () => toolRef.current,
      getSelectedSeed: () => seedRef.current,
      getLayout: () => layoutRef.current,
      onFarmInteract: handleFarmInteract,
      onLandmarkInteract: handleLandmarkInteract,
      onPetSelfClick: handlePetSelfClick,
      onNearbyPromptChange: setNearbyPrompt,
    });
    sceneRef.current = scene;

    const width = Math.max(320, host.clientWidth || WORLD_BASE_WIDTH);
    const height = Math.max(220, host.clientHeight || WORLD_BASE_HEIGHT);

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host,
      width,
      height,
      backgroundColor: '#2f4b24',
      pixelArt: false,
      antialias: true,
      roundPixels: false,
      render: {
        pixelArt: false,
        antialias: true,
        roundPixels: false,
      },
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.NO_CENTER,
      },
      scene: [scene],
    });

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        const h = Math.floor(entry.contentRect.height);
        if (w > 40 && h > 40) {
          game.scale.resize(w, h);
        }
      }
    });
    ro.observe(host);

    return () => {
      ro.disconnect();
      if (sceneRef.current === scene) {
        sceneRef.current = null;
      }
      game.destroy(true);
    };
  }, [handleFarmInteract, handleLandmarkInteract, handlePetSelfClick]);

  // ==================== MODAL & HUD ACTIONS ====================

  const handleCloseModal = useCallback(() => {
    if (isFirstAdoptionRef.current) {
      isFirstAdoptionRef.current = false;
      setIsFirstAdoption(false);
      void persistSave(stateRef.current);
    }
    setModal(null);
  }, []);

  const handleAdopt = useCallback(
    (name: string, gender: Gender) => {
      const fresh = createInitialState({ name, gender, now: Date.now() });
      isFirstAdoptionRef.current = false;
      setIsFirstAdoption(false);
      setModal(null);
      commitState(fresh, {
        persist: true,
        fx: 'sparkle',
        floatingText: `欢迎 ${fresh.name}!`,
      });
      pushToast(`领养成功！欢迎「${fresh.name}」来到橡果田园。`);
    },
    [commitState, pushToast],
  );

  const handleToggleGender = useCallback(() => {
    const nextGender: Gender = stateRef.current.gender === 'boy' ? 'girl' : 'boy';
    const res = updateCritterProfile(stateRef.current, { gender: nextGender });
    applyAction(res, { fx: 'sparkle', floatingText: GENDER_LABELS[nextGender] });
  }, [applyAction]);

  const handleFastForward = useCallback(
    (ms: number) => {
      const res = debugAdvanceTime(stateRef.current, ms);
      applyAction(res, { fx: 'sparkle', floatingText: res.message });
      if (res.events && res.events.length > 0) {
        pushToast(res.events[res.events.length - 1]!.message);
      }
    },
    [applyAction, pushToast],
  );

  const handleSellAllCrops = useCallback(() => {
    let curr = stateRef.current;
    let totalGold = 0;
    let totalSold = 0;
    for (const id of ALL_ITEM_IDS) {
      if (ITEMS[id].category !== 'crop') continue;
      const qty = curr.inventory[id] ?? 0;
      if (qty <= 0) continue;
      const res = sellItem(curr, id, qty);
      if (res.ok) {
        curr = res.state;
        totalGold += ITEMS[id].sellPrice * qty;
        totalSold += qty;
      }
    }
    if (totalSold > 0) {
      commitState(curr, {
        persist: true,
        fx: 'sparkle',
        floatingText: `+${totalGold} G`,
      });
      pushToast(`一键售出 ${totalSold} 件农作物，收入 +${totalGold} G！`);
    }
  }, [commitState, pushToast]);

  // Derived HUD state
  const ripeCount = state.farm.filter((t) => t.ready).length;
  const todayKey = getLocalDateKey(clockNow.getTime());
  const hasUnclaimedAllowance =
    (state.stage === 'egg' || state.stage === 'baby') &&
    state.allowanceClaimedDate !== todayKey;
  const clinicUrgent =
    state.activity === 'sick' ||
    state.activity === 'clinic' ||
    state.activity === 'runaway';

  const statItems: ReadonlyArray<{
    key: 'hunger' | 'clean' | 'mood' | 'energy';
    label: string;
    icon: UiIconKey;
    val: number;
  }> = [
    { key: 'hunger', label: '饱食', icon: 'stat-hunger', val: Math.round(state.stats.hunger) },
    { key: 'clean', label: '清洁', icon: 'stat-clean', val: Math.round(state.stats.cleanliness) },
    { key: 'mood', label: '心情', icon: 'stat-mood', val: Math.round(state.stats.mood) },
    { key: 'energy', label: '体力', icon: 'stat-energy', val: Math.round(state.stats.energy) },
  ];

  return (
    <div className="hs-root">
      {/* ==================== FULL-BLEED PHASER 3 WORLD ==================== */}
      <div
        className="hs-stage-wrap"
        onMouseDown={() => {
          if (ffOpen) setFfOpen(false);
        }}
      >
        <div ref={phaserHostRef} className="hs-phaser-host" />
      </div>

      {/* ==================== FLOATING CARVED-OAK HUD (1:1 MOCKUP) ==================== */}
      <div className="hs-hud-layer">
        {/* 1. Top-Left Character Plaque */}
        <section className="hs-plaque-tl" aria-label="小精灵档案">
          <div className="hs-plaque-top">
            <div className="hs-oak-panel hs-portrait-frame">
              <div className="hs-parchment-inset hs-portrait-inner">
                <HdPortrait gender={state.gender} stage={state.stage} variant="closeup" size={48} />
              </div>
            </div>

            <div className="hs-name-stack">
              <div className="hs-oak-panel hs-name-plate">
                <div className="hs-parchment-inset hs-name-plate-inner" title={state.name}>
                  {state.name}
                </div>
                <svg className="hs-leaf-sprig" viewBox="0 0 22 16" aria-hidden="true">
                  <path
                    d="M3 12 C4 5, 11 2, 18 3 C16 10, 10 13, 3 12 Z"
                    fill="#78b849"
                    stroke="#3b2116"
                    strokeWidth="1.6"
                  />
                  <path
                    d="M11 12 C13 8, 17 7, 21 9 C19 13, 15 15, 11 12 Z"
                    fill="#9ad15e"
                    stroke="#3b2116"
                    strokeWidth="1.4"
                  />
                </svg>
              </div>

              <div className="hs-stage-ribbon">
                <span className="hs-stage-leaf" aria-hidden="true" />
                <span>{STAGE_LABELS[state.stage]}</span>
                <button
                  type="button"
                  className={`hs-gender-chip ${
                    state.gender === 'boy' ? 'hs-gender-boy' : 'hs-gender-girl'
                  }`}
                  onClick={handleToggleGender}
                  title="点击切换男宝 / 女宝造型"
                >
                  {GENDER_LABELS[state.gender]}
                </button>
              </div>
            </div>
          </div>

          <div className="hs-oak-panel hs-coin-plaque" title="当前金币">
            <div className="hs-parchment-inset hs-coin-inner">
              <UiIcon icon="coin" size={16} />
              <span>{state.gold} G</span>
            </div>
          </div>
        </section>

        {/* 2. Top-Center 4-Stat Ribbon */}
        <section className="hs-stat-ribbon-wrap" aria-label="四维状态">
          <div className="hs-oak-panel hs-stat-ribbon">
            {statItems.map((s) => (
              <div
                key={s.key}
                className="hs-stat-cell"
                title={`${s.label}：${s.val}/100`}
              >
                <UiIcon icon={s.icon} size={20} alt={s.label} />
                <div className="hs-stat-trough">
                  <div
                    className={`hs-stat-fill ${s.key} ${s.val <= 20 ? 'low' : ''}`}
                    style={{ width: `${Math.max(0, Math.min(100, s.val))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {state.activity !== 'idle' && (
            <span
              className={`hs-activity-tag ${
                clinicUrgent
                  ? 'hs-activity-warn'
                  : state.activity === 'sleep'
                    ? 'hs-activity-sleep'
                    : 'hs-activity-calm'
              }`}
            >
              {ACTIVITY_LABELS[state.activity]}
            </span>
          )}
        </section>

        {/* 3. Top-Right Vintage Brass Pocket Watch & 3 Carved Wood Buttons */}
        <section className="hs-watch-tr" aria-label="时间与系统控制">
          <PocketWatchDial now={clockNow} />

          <div className="hs-watch-controls">
            <button
              type="button"
              className="hs-oak-panel hs-wood-sq-btn"
              title="立即保存进度"
              aria-label="保存进度"
              onClick={() => {
                void persistSave(stateRef.current);
                pushToast('田园存档已保存！');
              }}
            >
              <span className="hs-parchment-inset hs-wood-sq-face">
                <UiIcon icon="btn-save" size={17} />
              </span>
            </button>

            <button
              type="button"
              className={`hs-oak-panel hs-wood-sq-btn ${modal === 'adopt' ? 'active' : ''}`}
              title="领养与档案设置"
              aria-label="领养与档案设置"
              onClick={() => {
                setFfOpen(false);
                setIsFirstAdoption(false);
                setModal('adopt');
              }}
            >
              <span className="hs-parchment-inset hs-wood-sq-face">
                <UiIcon icon="btn-gear" size={17} />
              </span>
            </button>

            <div className="hs-ff-wrap">
              <button
                type="button"
                className={`hs-oak-panel hs-wood-sq-btn ${ffOpen ? 'active' : ''}`}
                title="时间快进测试（体验作物成熟与成长阶段）"
                aria-label="时间快进测试"
                onClick={() => setFfOpen((v) => !v)}
              >
                <span className="hs-parchment-inset hs-wood-sq-face">
                  <UiIcon icon="btn-fastforward" size={17} />
                </span>
              </button>

              {ffOpen && (
                <div className="hs-ff-menu">
                  <div className="hs-ff-title">
                    <UiIcon icon="btn-fastforward" size={14} />
                    <span>时间快进测试</span>
                  </div>
                  <div className="hs-ff-grid">
                    <button
                      type="button"
                      className="hs-btn"
                      onClick={() => handleFastForward(10 * MINUTE_MS)}
                    >
                      +10 分钟
                    </button>
                    <button
                      type="button"
                      className="hs-btn"
                      onClick={() => handleFastForward(2 * HOUR_MS)}
                    >
                      +2 小时
                    </button>
                    <button
                      type="button"
                      className="hs-btn"
                      onClick={() => handleFastForward(DAY_MS)}
                    >
                      +1 天
                    </button>
                    <button
                      type="button"
                      className="hs-btn"
                      onClick={() => handleFastForward(14 * DAY_MS)}
                    >
                      +14 天
                    </button>
                  </div>
                  {state.stage === 'egg' && (
                    <button
                      type="button"
                      className="hs-btn hs-btn-green"
                      onClick={() => {
                        const res = warmEgg(stateRef.current, Date.now());
                        applyAction(res, {
                          fx: res.state.stage !== 'egg' ? 'sparkle' : 'heart',
                          floatingText:
                            res.state.stage !== 'egg'
                              ? '破壳出生啦!'
                              : `孵化 ${Math.round(res.state.eggWarmth)}%`,
                        });
                      }}
                    >
                      <UiIcon icon="stat-mood" size={14} />
                      <span>温暖蛋壳 (+25%)</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Actionable Status Alerts (left side below plaque) */}
        <div className="hs-alerts-col">
          {loaded && state.stage === 'egg' && (
            <div className="hs-alert-banner">
              <HdPortrait gender={state.gender} stage="egg" size={20} />
              <span>孵化进度 {Math.round(state.eggWarmth)}%</span>
              <button
                type="button"
                className="hs-btn hs-btn-green"
                style={{ padding: '2px 8px', fontSize: 11 }}
                onClick={() => {
                  const res = warmEgg(stateRef.current, Date.now());
                  applyAction(res, {
                    fx: res.state.stage !== 'egg' ? 'sparkle' : 'heart',
                    floatingText:
                      res.state.stage !== 'egg'
                        ? '破壳出生啦!'
                        : `孵化 ${Math.round(res.state.eggWarmth)}%`,
                  });
                }}
              >
                温暖孵蛋
              </button>
            </div>
          )}

          {clinicUrgent && (
            <div className="hs-alert-banner urgent">
              <UiIcon icon="nav-clinic" size={18} />
              <span>
                {state.activity === 'sick'
                  ? `${state.name}发烧啦！`
                  : state.activity === 'clinic'
                    ? `${state.name}在诊所等你！`
                    : `${state.name}离家出走了！`}
              </span>
              <button
                type="button"
                className="hs-btn hs-btn-red"
                style={{ padding: '2px 8px', fontSize: 11 }}
                onClick={() => setModal('clinic')}
              >
                去诊所
              </button>
            </div>
          )}

          {ripeCount > 0 && (
            <div className="hs-alert-banner">
              <UiIcon icon="tool-basket" size={17} />
              <span>{ripeCount} 块作物成熟可收获</span>
            </div>
          )}
        </div>

        {/* Live Toast Notifications */}
        <div className="hs-toasts-col">
          {toasts.map((t) => (
            <div key={t.id} className="hs-toast">
              {t.text}
            </div>
          ))}
        </div>

        {/* Proximity / Hover Interaction Pill */}
        {nearbyPrompt && !modal && (
          <button
            type="button"
            className="hs-interact-hint"
            onClick={() => {
              if (nearbyPrompt.kind === 'landmark' && nearbyPrompt.landmarkId) {
                handleLandmarkInteract(nearbyPrompt.landmarkId);
              } else if (nearbyPrompt.kind === 'farm' && nearbyPrompt.tileId !== undefined) {
                const fb = handleFarmInteract(nearbyPrompt.tileId);
                if (fb.fx || fb.floatingText) {
                  sceneRef.current?.spawnWorldEffect(
                    fb.fx ?? 'sparkle',
                    undefined,
                    undefined,
                    fb.floatingText,
                  );
                }
              } else {
                sceneRef.current?.triggerNearbyAction();
              }
            }}
          >
            <strong>{nearbyPrompt.label}</strong>
            <span style={{ color: '#7a451c', fontWeight: 700 }}>{nearbyPrompt.sublabel}</span>
          </button>
        )}

        {/* 4. Bottom-Center Recessed Wooden Tool Hotbar (1:1 Mockup) */}
        <nav className="hs-oak-panel hs-hotbar-bc" aria-label="农具与种子快捷栏">
          {TOOL_SLOTS.map((slot) => (
            <button
              key={slot.id}
              type="button"
              className={`hs-slot ${selectedTool === slot.id ? 'active' : ''}`}
              onClick={() => setSelectedTool(slot.id)}
              title={`${slot.label} [快捷键 ${slot.keyNum}]`}
              aria-label={slot.label}
            >
              <UiIcon icon={slot.icon} size={26} />
              {slot.id === 'fertilize' && (
                <span className="hs-slot-qty">{state.inventory.fertilizer ?? 0}</span>
              )}
              <span className="hs-slot-num">{slot.keyNum}</span>
            </button>
          ))}

          <span className="hs-slot-divider" aria-hidden="true" />

          {ALL_CROP_IDS.map((cropId) => {
            const crop = CROPS[cropId];
            const count = state.inventory[crop.seedItemId] ?? 0;
            const isSelected = selectedSeed === cropId;
            const isPlantActive = selectedTool === 'plant' && isSelected;

            return (
              <button
                key={cropId}
                type="button"
                className={`hs-slot seed-slot ${isPlantActive ? 'active' : ''} ${
                  count === 0 ? 'empty' : ''
                }`}
                style={
                  isSelected && !isPlantActive
                    ? { borderColor: '#548e2f', boxShadow: 'inset 0 0 0 1.5px #9fd669' }
                    : undefined
                }
                title={`播种 ${crop.name}（剩余 ${count} 袋）[快捷键 6]`}
                aria-label={`选择${crop.name}种子`}
                onClick={() => {
                  setSelectedSeed(cropId);
                  if (selectedTool !== 'auto') {
                    setSelectedTool('plant');
                  }
                }}
              >
                <HdItemIcon itemId={crop.seedItemId} size={24} />
                <span className="hs-slot-qty">{count}</span>
                {isSelected && <span className="hs-slot-num">6</span>}
              </button>
            );
          })}
        </nav>

        {/* 5. Bottom-Right 4 Carved-Oak Corner Nav Buttons (1:1 Mockup) */}
        <nav className="hs-nav-br" aria-label="功能菜单">
          <button
            type="button"
            className={`hs-oak-panel hs-nav-btn ${modal === 'backpack' ? 'active' : ''}`}
            title="背包与喂食照料"
            aria-label="背包与喂食照料"
            onClick={() => {
              setFfOpen(false);
              setModal('backpack');
            }}
          >
            <span className="hs-parchment-inset hs-nav-face">
              <UiIcon icon="nav-backpack" size={26} />
            </span>
          </button>

          <button
            type="button"
            className={`hs-oak-panel hs-nav-btn ${modal === 'kitchen' ? 'active' : ''}`}
            title="橡木小屋 · 厨房料理与休整"
            aria-label="厨房料理"
            onClick={() => {
              setFfOpen(false);
              setModal('kitchen');
            }}
          >
            <span className="hs-parchment-inset hs-nav-face">
              <UiIcon icon="nav-kitchen" size={26} />
            </span>
          </button>

          <button
            type="button"
            className={`hs-oak-panel hs-nav-btn ${modal === 'shop' ? 'active' : ''}`}
            title="村庄杂货铺（买种子/食物/出售作物）"
            aria-label="村庄杂货铺"
            onClick={() => {
              setFfOpen(false);
              setModal('shop');
            }}
          >
            <span className="hs-parchment-inset hs-nav-face">
              <UiIcon icon="nav-shop" size={26} />
            </span>
          </button>

          <button
            type="button"
            className={`hs-oak-panel hs-nav-btn ${modal === 'clinic' ? 'active' : ''}`}
            title="小镇诊所、每日津贴与布告栏"
            aria-label="小镇诊所与布告栏"
            onClick={() => {
              setFfOpen(false);
              setModal('clinic');
            }}
          >
            <span className="hs-parchment-inset hs-nav-face">
              <UiIcon icon="nav-clinic" size={26} />
            </span>
            {(clinicUrgent || hasUnclaimedAllowance) && <span className="hs-badge-dot" />}
          </button>
        </nav>
      </div>

      {/* ==================== CARVED-OAK MODALS ==================== */}
      <HomesteadModals
        modal={modal}
        state={state}
        isFirstAdoption={isFirstAdoption}
        onClose={handleCloseModal}
        onOpenModal={(next) => setModal(next)}
        onAdopt={handleAdopt}
        onBuy={(itemId, qty) => {
          const res = buyItem(stateRef.current, itemId, qty);
          applyAction(res, {
            fx: 'sparkle',
            floatingText: res.ok ? `-${(ITEMS[itemId].buyPrice ?? 0) * qty} G` : undefined,
          });
        }}
        onSell={(itemId, qty) => {
          const res = sellItem(stateRef.current, itemId, qty);
          applyAction(res, {
            fx: 'sparkle',
            floatingText: res.ok ? `+${ITEMS[itemId].sellPrice * qty} G` : undefined,
          });
        }}
        onSellAllCrops={handleSellAllCrops}
        onCook={(recipeId: RecipeId) => {
          const res = cookRecipe(stateRef.current, recipeId);
          applyAction(res, { fx: 'sparkle', floatingText: res.ok ? '料理完成!' : undefined });
        }}
        onFeed={(itemId: ItemId) => {
          const res = feedCritter(stateRef.current, itemId, Date.now());
          applyAction(res, { fx: 'heart', floatingText: res.ok ? '真好吃!' : undefined });
        }}
        onWarmEgg={() => {
          const res = warmEgg(stateRef.current, Date.now());
          applyAction(res, {
            fx: res.state.stage !== 'egg' ? 'sparkle' : 'heart',
            floatingText:
              res.state.stage !== 'egg'
                ? '破壳出生啦!'
                : `孵化 ${Math.round(res.state.eggWarmth)}%`,
          });
        }}
        onPet={() => {
          const res = petCritter(stateRef.current, Date.now());
          applyAction(res, { fx: 'heart', floatingText: '心情 +12' });
        }}
        onBathe={() => {
          const res = batheCritter(stateRef.current, Date.now());
          applyAction(res, { fx: 'water', floatingText: '香喷喷!' });
        }}
        onTreat={() => {
          const res = treatSickness(stateRef.current, Date.now());
          applyAction(res, { fx: 'sparkle', floatingText: '退烧康复!' });
        }}
        onGift={() => {
          const res = giftCritter(stateRef.current, Date.now());
          applyAction(res, { fx: 'heart', floatingText: '超开心!' });
        }}
        onToggleSleep={() => {
          const res = toggleSleep(stateRef.current, Date.now());
          applyAction(res, {
            fx: 'water',
            floatingText: res.state.activity === 'sleep' ? 'Zzz 入睡' : '早安醒来!',
          });
        }}
        onRescue={(mode: RescueMode) => {
          const res = rescueFromClinicOrRunaway(stateRef.current, mode, Date.now());
          applyAction(res, { fx: 'heart', floatingText: res.ok ? '欢迎回家!' : undefined });
        }}
        onRepayDebt={() => {
          const res = repayClinicDebt(stateRef.current);
          applyAction(res, { fx: 'sparkle', floatingText: '欠条清偿!' });
        }}
        onClaimAllowance={() => {
          const res = claimDailyAllowance(stateRef.current, Date.now());
          applyAction(res, { fx: 'sparkle', floatingText: '+35 G 津贴' });
        }}
      />
    </div>
  );
}
