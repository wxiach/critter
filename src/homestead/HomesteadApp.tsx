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
  HomesteadModals,
  PixelItemIcon,
  PixelPortrait,
  type HomesteadModalId,
} from './HomesteadModals';
import { getDayPhaseVisual, type LandmarkId } from './mapLayout';
import './homestead.css';

interface ToastEntry {
  id: number;
  text: string;
}

const TOOL_BUTTONS: ReadonlyArray<{
  id: FarmTool;
  keyNum: string;
  icon: string;
  label: string;
}> = [
  { id: 'auto', keyNum: '1', icon: '✨', label: '智能' },
  { id: 'till', keyNum: '2', icon: '⛏️', label: '锄地' },
  { id: 'plant', keyNum: '3', icon: '🌱', label: '播种' },
  { id: 'water', keyNum: '4', icon: '💧', label: '浇水' },
  { id: 'fertilize', keyNum: '5', icon: '⭐', label: '施肥' },
  { id: 'harvest', keyNum: '6', icon: '🧺', label: '收获' },
];

function formatClock(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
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
  const [zoomMode, setZoomMode] = useState<1 | 2>(2);
  const [clockNow, setClockNow] = useState(() => new Date());

  // Refs for synchronous Phaser <-> React reads without stale closures
  const stateRef = useRef<SaveState>(state);
  const loadedRef = useRef<boolean>(loaded);
  const isFirstAdoptionRef = useRef<boolean>(isFirstAdoption);
  const toolRef = useRef<FarmTool>(selectedTool);
  const seedRef = useRef<CropId>(selectedSeed);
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
        if (latest.type === 'crop_ready' || latest.type === 'hatched' || latest.type === 'stage_evolved') {
          sceneRef.current?.spawnWorldEffect('sparkle', undefined, undefined, latest.type === 'crop_ready' ? '作物成熟!' : '成长进化!');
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

  // Local clock label refresh
  useEffect(() => {
    const id = window.setInterval(() => setClockNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  // Tool number hotkeys 1..6 when no modal open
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
      const match = TOOL_BUTTONS.find((b) => b.keyNum === ev.key);
      if (match) {
        setSelectedTool(match.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modal]);

  // Sync modal-open flag to Phaser so WASD never interferes with text inputs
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

      // harvest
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
        pushToast('从清泉石井打了一桶清甜井水，水壶装满啦~');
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
        floatingText: res.state.stage !== 'egg' ? '破壳出生啦!' : `孵化 ${Math.round(res.state.eggWarmth)}%`,
        fx: res.state.stage !== 'egg' ? 'sparkle' : 'heart',
      };
    }
    const res = petCritter(curr, now);
    applyAction(res);
    return {
      ok: res.ok,
      floatingText: res.ok ? '♥ 心情+12' : res.message,
      fx: res.ok ? 'heart' : undefined,
    };
  }, [applyAction]);

  // 4. Mount Phaser 3 Game (React 18 StrictMode safe)
  useEffect(() => {
    const host = phaserHostRef.current;
    if (!host) return;

    const scene = new HomesteadScene({
      getState: () => stateRef.current,
      getSelectedTool: () => toolRef.current,
      getSelectedSeed: () => seedRef.current,
      onFarmInteract: handleFarmInteract,
      onLandmarkInteract: handleLandmarkInteract,
      onPetSelfClick: handlePetSelfClick,
      onNearbyPromptChange: setNearbyPrompt,
    });
    sceneRef.current = scene;

    const width = Math.max(320, host.clientWidth || 960);
    const height = Math.max(220, host.clientHeight || 500);

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host,
      width,
      height,
      backgroundColor: '#2a4421',
      pixelArt: true,
      antialias: false,
      roundPixels: true,
      render: {
        pixelArt: true,
        antialias: false,
        roundPixels: true,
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

  // Apply explicit zoom button changes
  useEffect(() => {
    sceneRef.current?.setIntegerZoom(zoomMode);
  }, [zoomMode]);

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
      pushToast(`领养成功！欢迎「${fresh.name}」来到橡果田园~`);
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
        floatingText: `+${totalGold}G`,
      });
      pushToast(`一键售出 ${totalSold} 件农作物，收入 +${totalGold}G！`);
    }
  }, [commitState, pushToast]);

  // Derived HUD indicators
  const dayVisual = getDayPhaseVisual(clockNow);
  const ripeCount = state.farm.filter((t) => t.ready).length;
  const todayKey = getLocalDateKey(clockNow.getTime());
  const hasUnclaimedAllowance =
    (state.stage === 'egg' || state.stage === 'baby') &&
    state.allowanceClaimedDate !== todayKey;
  const clinicUrgent =
    state.activity === 'sick' ||
    state.activity === 'clinic' ||
    state.activity === 'runaway';

  const statMeters = [
    { key: 'hunger', label: '饱食', val: Math.round(state.stats.hunger), color: '#e68c3a' },
    { key: 'clean', label: '清洁', val: Math.round(state.stats.cleanliness), color: '#4da9d6' },
    { key: 'mood', label: '心情', val: Math.round(state.stats.mood), color: '#e66c88' },
    { key: 'energy', label: '体力', val: Math.round(state.stats.energy), color: '#6cb84d' },
  ];

  return (
    <div className="hs-root">
      {/* ==================== TOP OAK HUD BAR ==================== */}
      <header className="hs-topbar hs-wood-bar">
        <div className="hs-top-left">
          <div className="hs-parchment-chip hs-identity-pill">
            <PixelPortrait gender={state.gender} stage={state.stage} size={28} />
            <span className="hs-pet-name" title={state.name}>
              {state.name}
            </span>
            <span className="hs-stage-badge">{STAGE_LABELS[state.stage]}</span>
            <button
              type="button"
              className={`hs-gender-btn ${state.gender === 'boy' ? 'hs-gender-boy' : 'hs-gender-girl'}`}
              onClick={handleToggleGender}
              title="点击切换男宝 / 女宝造型"
            >
              {GENDER_LABELS[state.gender]}
            </button>
          </div>

          <div className="hs-gold-pill" title="当前金币">
            🪙 {state.gold}G
          </div>
        </div>

        <div className="hs-top-center">
          <div className="hs-parchment-chip hs-stats-row">
            {statMeters.map((m) => (
              <div
                key={m.key}
                className="hs-stat-item"
                title={`${m.label}：${m.val}/100`}
              >
                <span>{m.label}</span>
                <div className="hs-stat-bar">
                  <div
                    className={`hs-stat-fill ${m.val <= 25 ? 'low' : ''}`}
                    style={{
                      width: `${Math.max(0, Math.min(100, m.val))}%`,
                      background: m.val <= 20 ? '#d9483b' : m.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          {state.activity !== 'idle' && (
            <span
              className={`hs-status-pill ${
                clinicUrgent
                  ? 'hs-status-warn'
                  : state.activity === 'sleep'
                    ? 'hs-status-sleep'
                    : 'hs-parchment-chip'
              }`}
            >
              {ACTIVITY_LABELS[state.activity]}
            </span>
          )}
        </div>

        <div className="hs-top-right">
          <span className="hs-clock-pill" title="本地真实时间与昼夜光照">
            {dayVisual.icon} {formatClock(clockNow)} {dayVisual.label}
          </span>

          <button
            type="button"
            className="hs-btn hs-btn-ghost"
            title="立即保存进度"
            onClick={() => {
              void persistSave(stateRef.current);
              pushToast('💾 田园存档已保存！');
            }}
          >
            💾
          </button>

          <button
            type="button"
            className="hs-btn hs-btn-ghost"
            title="重新领养 / 更换小精灵档案"
            onClick={() => {
              setFfOpen(false);
              setIsFirstAdoption(false);
              setModal('adopt');
            }}
          >
            🌱 领养
          </button>

          <div className="hs-ff-wrap">
            <button
              type="button"
              className={`hs-btn ${ffOpen ? 'hs-btn-active' : 'hs-btn-ghost'}`}
              title="时间快进测试工具（立刻体验作物成熟与成长阶段）"
              onClick={() => setFfOpen((v) => !v)}
            >
              ⏩ 测试
            </button>
            {ffOpen && (
              <div className="hs-ff-menu">
                <div className="hs-ff-title">⏩ 时间快进测试</div>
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
                    🥚 温暖蛋壳 (+25%)
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ==================== PHASER 3 WALKABLE STAGE ==================== */}
      <div
        className="hs-stage-wrap"
        onMouseDown={() => {
          if (ffOpen) setFfOpen(false);
        }}
      >
        <div ref={phaserHostRef} className="hs-phaser-host" />

        {/* Top-left actionable alerts */}
        <div className="hs-overlay-top-left">
          {loaded && state.stage === 'egg' && (
            <div className="hs-alert-banner">
              <span>🥚 橡果蛋保温进度 {Math.round(state.eggWarmth)}%</span>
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
              <span>
                {state.activity === 'sick'
                  ? `🤒 ${state.name}正在发烧！`
                  : state.activity === 'clinic'
                    ? `🏥 ${state.name}在小镇诊所等你接回家！`
                    : `💔 ${state.name}离家出走了，快去哄回吧！`}
              </span>
              <button
                type="button"
                className="hs-btn hs-btn-red"
                style={{ padding: '2px 8px', fontSize: 11 }}
                onClick={() => setModal('clinic')}
              >
                前往诊所
              </button>
            </div>
          )}

          {ripeCount > 0 && (
            <div className="hs-alert-banner">
              <span>✨ 菜地有 {ripeCount} 块作物已成熟，点击即可收获！</span>
            </div>
          )}
        </div>

        {/* Top-right live toasts */}
        <div className="hs-overlay-top-right">
          {toasts.map((t) => (
            <div key={t.id} className="hs-toast">
              {t.text}
            </div>
          ))}
        </div>

        {/* Bottom-left subtle controls hint + crisp integer zoom toggle */}
        <div className="hs-overlay-bottom-left">
          <button
            type="button"
            className="hs-btn hs-btn-ghost"
            style={{ fontSize: 11, padding: '2px 7px' }}
            title="切换整数像素镜头倍率 (1x 全景 / 2x 近景)"
            onClick={() => setZoomMode((z) => (z === 2 ? 1 : 2))}
          >
            🔍 {zoomMode}x
          </button>
          <span className="hs-help-chip">
            WASD/方向键 漫游 · 点击自动走动与耕作 · E 互动
          </span>
        </div>

        {/* Bottom-center interactive proximity / hover prompt */}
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
      </div>

      {/* ==================== BOTTOM HOTBAR ==================== */}
      <footer className="hs-bottombar hs-wood-bar">
        <div className="hs-tool-strip">
          {TOOL_BUTTONS.map((tool) => (
            <button
              key={tool.id}
              type="button"
              className={`hs-tool-btn ${selectedTool === tool.id ? 'active' : ''}`}
              onClick={() => setSelectedTool(tool.id)}
              title={`快捷键 ${tool.keyNum}`}
            >
              <span className="hs-key-cap">{tool.keyNum}</span>
              <span>
                {tool.icon} {tool.label}
              </span>
              {tool.id === 'fertilize' && (
                <span style={{ fontSize: 10, opacity: 0.85 }}>
                  ×{state.inventory.fertilizer ?? 0}
                </span>
              )}
            </button>
          ))}

          {/* Inline seed selector */}
          <div className="hs-seed-picker" title="选择要播种的作物种子">
            {ALL_CROP_IDS.map((cropId) => {
              const crop = CROPS[cropId];
              const count = state.inventory[crop.seedItemId] ?? 0;
              return (
                <button
                  key={cropId}
                  type="button"
                  className={`hs-seed-pill ${selectedSeed === cropId ? 'active' : ''} ${
                    count === 0 ? 'empty' : ''
                  }`}
                  onClick={() => {
                    setSelectedSeed(cropId);
                    if (selectedTool !== 'auto') {
                      setSelectedTool('plant');
                    }
                  }}
                >
                  <PixelItemIcon itemId={crop.seedItemId} size={15} />
                  <span>{crop.name.slice(-2)}</span>
                  <span>×{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="hs-action-strip">
          <button
            type="button"
            className={`hs-btn ${modal === 'backpack' ? 'hs-btn-active' : ''}`}
            onClick={() => {
              setFfOpen(false);
              setModal('backpack');
            }}
            title="背包与喂食照料"
          >
            🎒 背包
          </button>
          <button
            type="button"
            className={`hs-btn ${modal === 'kitchen' ? 'hs-btn-active' : ''}`}
            onClick={() => {
              setFfOpen(false);
              setModal('kitchen');
            }}
            title="橡木小屋厨房料理与休整"
          >
            🍳 厨房
          </button>
          <button
            type="button"
            className={`hs-btn ${modal === 'shop' ? 'hs-btn-active' : ''}`}
            onClick={() => {
              setFfOpen(false);
              setModal('shop');
            }}
            title="村庄杂货铺（买种子/食物/出售作物）"
          >
            🏪 杂货铺
          </button>
          <button
            type="button"
            className={`hs-btn ${modal === 'clinic' ? 'hs-btn-active' : ''}`}
            onClick={() => {
              setFfOpen(false);
              setModal('clinic');
            }}
            title="小镇诊所、每日津贴与布告栏"
          >
            🏥 诊所
            {(clinicUrgent || hasUnclaimedAllowance) && <span className="hs-badge-dot" />}
          </button>
        </div>
      </footer>

      {/* ==================== OAK-PARCHMENT MODALS ==================== */}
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
            floatingText: res.ok ? `-${(ITEMS[itemId].buyPrice ?? 0) * qty}G` : undefined,
          });
        }}
        onSell={(itemId, qty) => {
          const res = sellItem(stateRef.current, itemId, qty);
          applyAction(res, {
            fx: 'sparkle',
            floatingText: res.ok ? `+${ITEMS[itemId].sellPrice * qty}G` : undefined,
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
          applyAction(res, { fx: 'heart', floatingText: '♥ 心情+12' });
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
          applyAction(res, { fx: 'heart', floatingText: '♥ 超开心!' });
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
          applyAction(res, { fx: 'sparkle', floatingText: '+35G 津贴' });
        }}
      />
    </div>
  );
}
