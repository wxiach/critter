import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  HD_PET_BUFFER_HEIGHT,
  HD_PET_BUFFER_WIDTH,
  getItemIconDataUrl,
  getPetPortraitAssetUrl,
  getPortraitDataUrl,
  getPreferredItemIconUrl,
  getUiIconUrl,
  preloadPetAssets,
  renderDesktopPetHd,
  subscribeAssetLoads,
  type UiIconId,
} from '../art/sprites';
import {
  ACTIVITY_LABELS,
  ALL_ITEM_IDS,
  APOLOGIES_REQUIRED,
  CLINIC_RESCUE_FEE,
  DAY_MS,
  GENDER_LABELS,
  HOUR_MS,
  ITEMS,
  MINUTE_MS,
  RUNAWAY_RESCUE_FEE,
  STAGE_LABELS,
  batheCritter,
  claimDailyAllowance,
  createInitialState,
  debugAdvanceTime,
  feedCritter,
  getLocalDateKey,
  normalizeSaveState,
  petCritter,
  repayClinicDebt,
  rescueFromClinicOrRunaway,
  tickState,
  toggleSleep,
  treatSickness,
  updateCritterProfile,
  warmEgg,
} from '../core';
import type { ActionResult, ItemId, PetActivity, SaveState } from '../core/types';
import {
  hidePetWindow,
  loadSave,
  openHomesteadWindow,
  persistSave,
  startPetDrag,
  subscribeSaveUpdates,
} from '../platform/bridge';
import './pet.css';

const DRAG_THRESHOLD_PX = 5;

const PREVIEW_ACTIVITIES: ReadonlyArray<{ id: PetActivity | null; label: string }> = [
  { id: null, label: '实时' },
  { id: 'idle', label: '待机' },
  { id: 'happy', label: '开心' },
  { id: 'eating', label: '吃派' },
  { id: 'bath', label: '泡澡' },
  { id: 'sick', label: '生病' },
  { id: 'sleep', label: '睡觉' },
  { id: 'study', label: '读书' },
];

const CUTE_IDLE_CHATTER = [
  '今天也是暖洋洋的一天呢~',
  '橡果帽戴得稳稳当当！',
  '去田园农庄看看小萝卜吧？',
  '摸摸我的头会更开心哦~',
];

function isUrgentActivity(activity: PetActivity): boolean {
  return activity === 'sick' || activity === 'clinic' || activity === 'runaway';
}

interface ArtIconProps {
  iconId: UiIconId;
  size?: 'sm' | 'default' | 'md';
  fallbackItemId?: ItemId;
}

/**
 * Renders handcrafted transparent PNG UI icons from `/assets/icons/*.png`
 * with automatic fallback to procedural pixel art (ZERO OS emojis!).
 */
function ArtIcon({ iconId, size = 'default', fallbackItemId }: ArtIconProps): JSX.Element | null {
  const [failed, setFailed] = useState(false);
  const src = getUiIconUrl(iconId);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed) {
    if (fallbackItemId) {
      return (
        <img
          src={getItemIconDataUrl(fallbackItemId)}
          alt=""
          className={`pet-ui-icon${size !== 'default' ? ` ${size}` : ''}`}
          draggable={false}
        />
      );
    }
    return null;
  }

  return (
    <img
      src={src}
      alt=""
      className={`pet-ui-icon${size !== 'default' ? ` ${size}` : ''}`}
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}

interface FoodItemIconProps {
  itemId: ItemId;
}

function FoodItemIcon({ itemId }: FoodItemIconProps): JSX.Element {
  const preferred = getPreferredItemIconUrl(itemId);
  const fallback = useMemo(() => getItemIconDataUrl(itemId), [itemId]);
  const [useFallback, setUseFallback] = useState(!preferred);

  useEffect(() => {
    setUseFallback(!preferred);
  }, [preferred]);

  return (
    <img
      src={useFallback || !preferred ? fallback : preferred}
      alt=""
      className="pet-item-icon"
      draggable={false}
      onError={() => setUseFallback(true)}
    />
  );
}

export function PetApp(): JSX.Element {
  const [save, setSave] = useState<SaveState>(() => createInitialState());
  const [menuOpen, setMenuOpen] = useState(false);
  const [foodOpen, setFoodOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [previewActivity, setPreviewActivity] = useState<PetActivity | null>(null);
  const [bubbleMessage, setBubbleMessage] = useState<string | null>(null);
  const [bubbleUrgent, setBubbleUrgent] = useState(false);
  const [portraitFallback, setPortraitFallback] = useState(false);
  const [, setAssetVersion] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const saveRef = useRef<SaveState>(save);
  saveRef.current = save;

  const previewRef = useRef<PetActivity | null>(previewActivity);
  previewRef.current = previewActivity;

  const menuOpenRef = useRef<boolean>(menuOpen);
  menuOpenRef.current = menuOpen;

  const lastPersistedAtRef = useRef<number>(Date.now());
  const bubbleTimerRef = useRef<number | null>(null);

  // Autonomous lightweight animation state (ref-based for zero React re-renders per frame)
  const animRef = useRef({
    tick: 0,
    walkOffsetX: 0,
    walkTargetX: 0,
    facing: 'right' as 'left' | 'right',
    isWalking: false,
    nextPatrolAt: performance.now() + 2800,
    nextBlinkAt: performance.now() + 2600,
    blinkUntil: 0,
    petHeartBurst: 0,
    lastFrameAt: 0,
  });

  // Pointer drag vs click tracking
  const pointerRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    didDrag: boolean;
  } | null>(null);

  // Preload HD transparent PNG pet sprites & icons on mount
  useEffect(() => {
    preloadPetAssets();
    return subscribeAssetLoads(() => {
      setAssetVersion((v) => v + 1);
    });
  }, []);

  const portraitHdUrl = getPetPortraitAssetUrl(save.gender, save.stage);
  const portraitFallbackUrl = useMemo(
    () => getPortraitDataUrl(save.gender, save.stage),
    [save.gender, save.stage],
  );

  useEffect(() => {
    setPortraitFallback(false);
  }, [portraitHdUrl]);

  const showBubble = useCallback((text: string | null, urgent = false, persistMs = 5500) => {
    if (bubbleTimerRef.current !== null) {
      window.clearTimeout(bubbleTimerRef.current);
      bubbleTimerRef.current = null;
    }
    setBubbleMessage(text);
    setBubbleUrgent(urgent);
    if (text && !urgent && persistMs > 0) {
      bubbleTimerRef.current = window.setTimeout(() => {
        setBubbleMessage(null);
        bubbleTimerRef.current = null;
      }, persistMs);
    }
  }, []);

  // Load saved state + subscribe to cross-window Homestead updates
  useEffect(() => {
    let active = true;
    void loadSave().then((loaded) => {
      if (!active) return;
      const now = Date.now();
      const base = loaded ? normalizeSaveState(loaded, now) : createInitialState({ now });
      const { state: ticked } = tickState(base, now);
      setSave(ticked);
      lastPersistedAtRef.current = now;
      void persistSave(ticked);
      if (ticked.bubbleText) {
        showBubble(ticked.bubbleText, isUrgentActivity(ticked.activity), 6500);
      }
    });

    const unsub = subscribeSaveUpdates((incoming) => {
      const normalized = normalizeSaveState(incoming, Date.now());
      setSave(normalized);
      if (normalized.bubbleText) {
        showBubble(normalized.bubbleText, isUrgentActivity(normalized.activity), 5000);
      }
    });

    return () => {
      active = false;
      unsub();
      if (bubbleTimerRef.current !== null) {
        window.clearTimeout(bubbleTimerRef.current);
      }
    };
  }, [showBubble]);

  // Real-time 1-second simulation tick
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      const current = saveRef.current;
      const { state: next, events } = tickState(current, now);
      setSave(next);

      const stateChanged =
        events.length > 0 ||
        next.activity !== current.activity ||
        next.stage !== current.stage ||
        next.bubbleText !== current.bubbleText;

      if (events.length > 0 || next.bubbleText !== current.bubbleText) {
        if (next.bubbleText) {
          showBubble(next.bubbleText, isUrgentActivity(next.activity), 6000);
        }
      }

      if (stateChanged || now - lastPersistedAtRef.current >= 30_000) {
        lastPersistedAtRef.current = now;
        void persistSave(next);
      }
    }, 1000);

    return () => window.clearInterval(id);
  }, [showBubble]);

  const applyAction = useCallback(
    (result: ActionResult, clearPreview = true) => {
      if (clearPreview) {
        setPreviewActivity(null);
      }
      setSave(result.state);
      lastPersistedAtRef.current = Date.now();
      void persistSave(result.state);

      const text = result.state.bubbleText ?? result.message;
      showBubble(
        result.ok ? text : result.message,
        isUrgentActivity(result.state.activity),
        5200,
      );
    },
    [showBubble],
  );

  // Silky 15fps idle / 24fps interactive Canvas 2D HD PNG animation loop
  useEffect(() => {
    let rafId = 0;

    const frameLoop = (nowPerf: number) => {
      rafId = window.requestAnimationFrame(frameLoop);

      const current = saveRef.current;
      const effectiveActivity = previewRef.current ?? current.activity;
      const anim = animRef.current;

      const isInteractive =
        anim.petHeartBurst > 0 ||
        anim.isWalking ||
        effectiveActivity === 'happy' ||
        effectiveActivity === 'eating' ||
        effectiveActivity === 'bath' ||
        effectiveActivity === 'study' ||
        effectiveActivity === 'sick';

      const targetFps = isInteractive ? 24 : 15;
      const minDelta = 1000 / targetFps;
      if (nowPerf - anim.lastFrameAt < minDelta) {
        return;
      }
      const dt = Math.min(0.15, (nowPerf - anim.lastFrameAt) / 1000 || 1 / targetFps);
      anim.lastFrameAt = nowPerf;
      anim.tick += 1;

      if (anim.petHeartBurst > 0) {
        anim.petHeartBurst = Math.max(0, anim.petHeartBurst - dt * 0.85);
      }

      if (nowPerf >= anim.nextBlinkAt) {
        anim.blinkUntil = nowPerf + 145;
        anim.nextBlinkAt = nowPerf + 2900 + Math.random() * 2400;
      }
      const blinking = nowPerf < anim.blinkUntil;

      // Gentle bounded patrol walk inside transparent canvas when calm idle
      if (
        effectiveActivity === 'idle' &&
        current.stage !== 'egg' &&
        !menuOpenRef.current &&
        anim.petHeartBurst <= 0
      ) {
        if (!anim.isWalking && nowPerf >= anim.nextPatrolAt) {
          anim.walkTargetX = Math.round((Math.random() - 0.5) * 20);
          anim.isWalking = Math.abs(anim.walkTargetX - anim.walkOffsetX) >= 3;
          if (anim.isWalking) {
            anim.facing = anim.walkTargetX < anim.walkOffsetX ? 'left' : 'right';
          }
          anim.nextPatrolAt = nowPerf + 4400 + Math.random() * 4400;
        }
        if (anim.isWalking) {
          const diff = anim.walkTargetX - anim.walkOffsetX;
          if (Math.abs(diff) <= 0.6) {
            anim.walkOffsetX = anim.walkTargetX;
            anim.isWalking = false;
          } else {
            anim.walkOffsetX += Math.sign(diff) * Math.min(Math.abs(diff), dt * 10);
          }
        }
      } else {
        anim.isWalking = false;
        anim.walkOffsetX += (0 - anim.walkOffsetX) * 0.22;
      }

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      renderDesktopPetHd(ctx, {
        gender: current.gender,
        stage: current.stage,
        activity: effectiveActivity,
        tick: anim.tick,
        timeSec: nowPerf / 1000,
        eggWarmth: current.eggWarmth,
        facing: anim.facing,
        walkOffsetX: anim.walkOffsetX,
        isWalking: anim.isWalking,
        blinking,
        petHeartBurst: anim.petHeartBurst,
      });
    };

    rafId = window.requestAnimationFrame(frameLoop);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Pet click interaction: warm egg / pet with heart burst / prompt rescue
  const handlePetClick = useCallback(() => {
    const current = saveRef.current;
    const now = Date.now();
    if (current.stage === 'egg') {
      animRef.current.petHeartBurst = 1;
      applyAction(warmEgg(current, now));
      return;
    }
    if (current.activity === 'clinic' || current.activity === 'runaway') {
      setMenuOpen(true);
      showBubble(
        current.activity === 'clinic'
          ? '在小镇诊所休养中，在菜单里接我回家吧~'
          : '离家出走了，快在菜单里温柔道歉哄我回来~',
        true,
      );
      return;
    }
    animRef.current.petHeartBurst = 1;
    const res = petCritter(current, now);
    applyAction(res);
  }, [applyAction, showBubble]);

  const handleStagePointerDown = useCallback((ev: React.PointerEvent<HTMLDivElement>) => {
    if (ev.button !== 0) return;
    pointerRef.current = {
      active: true,
      pointerId: ev.pointerId,
      startX: ev.clientX,
      startY: ev.clientY,
      didDrag: false,
    };
  }, []);

  const handleStagePointerMove = useCallback((ev: React.PointerEvent<HTMLDivElement>) => {
    const p = pointerRef.current;
    if (!p || !p.active || p.didDrag) return;
    if ((ev.buttons & 1) === 0) {
      pointerRef.current = null;
      return;
    }
    const dist = Math.hypot(ev.clientX - p.startX, ev.clientY - p.startY);
    if (dist >= DRAG_THRESHOLD_PX) {
      p.didDrag = true;
      void startPetDrag();
    }
  }, []);

  const handleStagePointerUp = useCallback(
    (ev: React.PointerEvent<HTMLDivElement>) => {
      const p = pointerRef.current;
      pointerRef.current = null;
      if (!p || ev.button !== 0) return;
      if (!p.didDrag) {
        handlePetClick();
      }
    },
    [handlePetClick],
  );

  const handleContextMenu = useCallback((ev: React.MouseEvent) => {
    ev.preventDefault();
    setMenuOpen((v) => !v);
  }, []);

  // Owned edible items for quick-feed drawer
  const ownedFoods = useMemo(() => {
    return ALL_ITEM_IDS.filter((id) => {
      const def = ITEMS[id];
      return (def.category === 'food' || def.category === 'crop') && (save.inventory[id] ?? 0) > 0;
    });
  }, [save.inventory]);

  const todayKey = getLocalDateKey(Date.now());
  const canClaimAllowance =
    (save.stage === 'egg' || save.stage === 'baby') && save.allowanceClaimedDate !== todayKey;

  const isInTrouble = save.activity === 'clinic' || save.activity === 'runaway';
  const rescueFee = save.activity === 'clinic' ? CLINIC_RESCUE_FEE : RUNAWAY_RESCUE_FEE;

  const handleToggleGender = () => {
    const nextGender = save.gender === 'boy' ? 'girl' : 'boy';
    const res = updateCritterProfile(save, { gender: nextGender });
    applyAction(res, false);
  };

  const handleFeedItem = (itemId: ItemId) => {
    const res = feedCritter(save, itemId, Date.now());
    applyAction(res);
    if (res.ok) {
      setFoodOpen(false);
      setMenuOpen(false);
    }
  };

  const handleBathe = () => {
    const res = batheCritter(save, Date.now());
    applyAction(res);
    if (res.ok) {
      setMenuOpen(false);
    }
  };

  const handleTreat = () => {
    const res = treatSickness(save, Date.now());
    applyAction(res);
    if (res.ok) {
      setMenuOpen(false);
    }
  };

  const handleToggleSleep = () => {
    const res = toggleSleep(save, Date.now());
    applyAction(res);
    if (res.ok) {
      setMenuOpen(false);
    }
  };

  const handleClaimAllowance = () => {
    applyAction(claimDailyAllowance(save, Date.now()), false);
  };

  const handleFastForward = (ms: number) => {
    const res = debugAdvanceTime(save, ms);
    applyAction(res, false);
  };

  const handleOpenHomestead = () => {
    setMenuOpen(false);
    void openHomesteadWindow();
  };

  const handleHidePet = () => {
    setMenuOpen(false);
    void hidePetWindow();
  };

  const handleChatterPoke = () => {
    if (bubbleUrgent) {
      setMenuOpen(true);
      return;
    }
    setBubbleMessage(null);
  };

  return (
    <div
      className="pet-root"
      onContextMenu={handleContextMenu}
      aria-label="橡果小精灵桌面宠"
    >
      {/* Quiet carved-parchment speech bubble above pet */}
      {bubbleMessage && !menuOpen && (
        <div
          className={`pet-bubble${bubbleUrgent ? ' urgent' : ''}`}
          role="status"
          onClick={handleChatterPoke}
          title="点击关闭气泡"
        >
          {bubbleMessage}
        </div>
      )}

      {/* Transparent High-Craft Acorn Sprite Stage (ZERO background box) */}
      <div
        className="pet-canvas-stage"
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        title={
          save.stage === 'egg'
            ? '左键轻拍保温孵蛋 · 拖拽移动 · 右键打开快捷菜单'
            : '左键摸摸头 · 拖拽移动 · 右键打开快捷菜单'
        }
      >
        <canvas
          ref={canvasRef}
          width={HD_PET_BUFFER_WIDTH}
          height={HD_PET_BUFFER_HEIGHT}
          className="pet-sprite-canvas"
        />
      </div>

      {/* Preview indicator badge if user clicked a cutout state preview */}
      {previewActivity && !menuOpen && (
        <button
          type="button"
          className="pet-preview-pill"
          onClick={() => setPreviewActivity(null)}
          title="点击恢复实时状态"
        >
          预览: {ACTIVITY_LABELS[previewActivity]} ×
        </button>
      )}

      {/* Discreet hover-only carved-oak pill dock (invisible at rest and hidden while menu is open) */}
      <div className={`pet-hover-dock${menuOpen ? ' hidden' : ''}`} aria-hidden={menuOpen}>
        <button
          type="button"
          className="pet-dock-btn drag-grip"
          onPointerDown={(ev) => {
            if (ev.button === 0) {
              ev.stopPropagation();
              void startPetDrag();
            }
          }}
          title="按住拖动桌宠位置"
        >
          移动
        </button>
        <button
          type="button"
          className="pet-dock-btn"
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
        >
          <ArtIcon iconId="nav-backpack" size="sm" />
          <span>{menuOpen ? '收起' : '照料'}</span>
        </button>
        <button
          type="button"
          className="pet-dock-btn primary"
          onClick={handleOpenHomestead}
        >
          <ArtIcon iconId="tool-hoe" size="sm" />
          <span>农庄</span>
        </button>
      </div>

      {/* Carved-Oak Beveled Wood & Parchment Quick-Care Menu (fits inside 250×270!) */}
      {menuOpen && (
        <div
          className="pet-menu-backdrop"
          onClick={(ev) => {
            if (ev.target === ev.currentTarget) {
              setMenuOpen(false);
            }
          }}
        >
          <div className="pet-menu-frame" role="dialog" aria-label="快捷照料菜单">
            <span className="pet-rivet tl" aria-hidden="true" />
            <span className="pet-rivet tr" aria-hidden="true" />
            <span className="pet-rivet bl" aria-hidden="true" />
            <span className="pet-rivet br" aria-hidden="true" />

            <div className="pet-menu-card">
              {/* Top Character Plaque */}
              <div className="pet-menu-header">
                <div className="pet-portrait-frame">
                  <div className="pet-portrait-inner">
                    <img
                      src={portraitFallback ? portraitFallbackUrl : portraitHdUrl}
                      alt={save.name}
                      className="pet-portrait-img"
                      draggable={false}
                      onError={() => setPortraitFallback(true)}
                    />
                  </div>
                </div>
                <div className="pet-header-info">
                  <div className="pet-header-row">
                    <span className="pet-name">{save.name}</span>
                    <span className="pet-gold-tag">
                      <ArtIcon iconId="coin" size="sm" />
                      <span>{save.gold} G</span>
                    </span>
                  </div>
                  <div className="pet-badges-row">
                    <span className="pet-stage-badge">
                      <span className="pet-stage-dot" aria-hidden="true" />
                      <span>{STAGE_LABELS[save.stage]}</span>
                    </span>
                    <button
                      type="button"
                      className={`pet-gender-toggle ${save.gender}`}
                      onClick={handleToggleGender}
                      title="点击切换男宝 / 女宝外观"
                    >
                      {GENDER_LABELS[save.gender]}
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  className="pet-close-btn"
                  onClick={() => setMenuOpen(false)}
                  aria-label="关闭菜单"
                >
                  ×
                </button>
              </div>

              {/* Egg Warmth Progress OR Glossy Recessed Jewel-Toned Stat Ribbon */}
              {save.stage === 'egg' ? (
                <div className="pet-egg-bar-box">
                  <div className="pet-egg-row">
                    <span>橡果蛋孵化保温</span>
                    <span>{Math.round(save.eggWarmth)}%</span>
                  </div>
                  <div className="pet-stat-track">
                    <div
                      className="pet-stat-fill hunger"
                      style={{ width: `${Math.round(save.eggWarmth)}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    className="pet-action-btn"
                    onClick={() => {
                      animRef.current.petHeartBurst = 1;
                      applyAction(warmEgg(save, Date.now()));
                    }}
                  >
                    <ArtIcon iconId="tool-auto" size="sm" />
                    <span>轻拍保温 (+25%)</span>
                  </button>
                </div>
              ) : (
                <div className="pet-stats-grid">
                  <div className="pet-stat-item">
                    <ArtIcon iconId="stat-hunger" fallbackItemId="strawberry_pie" />
                    <div className="pet-stat-bar-col">
                      <div className={`pet-stat-label${save.stats.hunger <= 25 ? ' low' : ''}`}>
                        <span>饱食</span>
                        <span>{Math.round(save.stats.hunger)}</span>
                      </div>
                      <div className="pet-stat-track">
                        <div
                          className="pet-stat-fill hunger"
                          style={{ width: `${Math.round(save.stats.hunger)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pet-stat-item">
                    <ArtIcon iconId="stat-clean" fallbackItemId="soap" />
                    <div className="pet-stat-bar-col">
                      <div
                        className={`pet-stat-label${save.stats.cleanliness <= 25 ? ' low' : ''}`}
                      >
                        <span>清洁</span>
                        <span>{Math.round(save.stats.cleanliness)}</span>
                      </div>
                      <div className="pet-stat-track">
                        <div
                          className="pet-stat-fill clean"
                          style={{ width: `${Math.round(save.stats.cleanliness)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pet-stat-item">
                    <ArtIcon iconId="stat-mood" fallbackItemId="gift_ribbon" />
                    <div className="pet-stat-bar-col">
                      <div className={`pet-stat-label${save.stats.mood <= 25 ? ' low' : ''}`}>
                        <span>心情</span>
                        <span>{Math.round(save.stats.mood)}</span>
                      </div>
                      <div className="pet-stat-track">
                        <div
                          className="pet-stat-fill mood"
                          style={{ width: `${Math.round(save.stats.mood)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pet-stat-item">
                    <ArtIcon iconId="stat-energy" fallbackItemId="berry_milk" />
                    <div className="pet-stat-bar-col">
                      <div className={`pet-stat-label${save.stats.energy <= 20 ? ' low' : ''}`}>
                        <span>体力</span>
                        <span>{Math.round(save.stats.energy)}</span>
                      </div>
                      <div className="pet-stat-track">
                        <div
                          className="pet-stat-fill energy"
                          style={{ width: `${Math.round(save.stats.energy)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Urgent Clinic / Runaway Rescue Safeguard */}
              {isInTrouble && (
                <div className="pet-urgent-box">
                  <div className="pet-urgent-title">
                    <ArtIcon iconId="nav-clinic" size="sm" />
                    <span>
                      {save.activity === 'clinic'
                        ? '小橡果正在小镇诊所休养'
                        : '小橡果离家出走啦'}
                    </span>
                  </div>
                  <div className="pet-urgent-actions">
                    <button
                      type="button"
                      className="pet-chip"
                      onClick={() =>
                        applyAction(rescueFromClinicOrRunaway(save, 'pay', Date.now()))
                      }
                    >
                      支付 {rescueFee}G
                    </button>
                    <button
                      type="button"
                      className="pet-chip"
                      onClick={() =>
                        applyAction(rescueFromClinicOrRunaway(save, 'iou', Date.now()))
                      }
                    >
                      义诊欠条 (0G)
                    </button>
                    <button
                      type="button"
                      className="pet-chip"
                      onClick={() =>
                        applyAction(rescueFromClinicOrRunaway(save, 'apologize', Date.now()))
                      }
                    >
                      温柔道歉 ({save.apologyCount}/{APOLOGIES_REQUIRED})
                    </button>
                  </div>
                </div>
              )}

              {!isInTrouble && save.clinicDebt > 0 && (
                <div className="pet-urgent-box">
                  <div className="pet-urgent-title">
                    <ArtIcon iconId="nav-clinic" size="sm" />
                    <span>未还诊所欠条：{save.clinicDebt} G</span>
                  </div>
                  <button
                    type="button"
                    className="pet-chip"
                    disabled={save.gold < save.clinicDebt}
                    onClick={() => applyAction(repayClinicDebt(save), false)}
                  >
                    一次性还清 ({save.clinicDebt} G)
                  </button>
                </div>
              )}

              {/* Quick Care Carved-Oak Buttons (ZERO OS emojis!) */}
              <div className="pet-care-grid">
                <button
                  type="button"
                  className={`pet-action-btn${foodOpen ? ' active' : ''}`}
                  disabled={save.stage === 'egg' || isInTrouble}
                  onClick={() => setFoodOpen((v) => !v)}
                >
                  <ArtIcon iconId="stat-hunger" size="sm" fallbackItemId="strawberry_pie" />
                  <span>喂食</span>
                </button>
                <button
                  type="button"
                  className="pet-action-btn"
                  disabled={save.stage === 'egg' || isInTrouble}
                  onClick={handleBathe}
                  title={`消耗橡木香皂（当前 ${save.inventory.soap ?? 0}）`}
                >
                  <ArtIcon iconId="care-bath" size="sm" fallbackItemId="soap" />
                  <span>洗澡({save.inventory.soap ?? 0})</span>
                </button>
                <button
                  type="button"
                  className={`pet-action-btn${save.activity === 'sick' ? ' alert' : ''}`}
                  disabled={save.stage === 'egg' || isInTrouble}
                  onClick={handleTreat}
                  title={`消耗草药茶（当前 ${save.inventory.herbal_tea ?? 0}）`}
                >
                  <ArtIcon iconId="care-tea" size="sm" fallbackItemId="herbal_tea" />
                  <span>吃药({save.inventory.herbal_tea ?? 0})</span>
                </button>

                <button
                  type="button"
                  className={`pet-action-btn${save.activity === 'sleep' ? ' active' : ''}`}
                  disabled={save.stage === 'egg' || isInTrouble}
                  onClick={handleToggleSleep}
                >
                  <ArtIcon iconId="care-lamp" size="sm" />
                  <span>{save.activity === 'sleep' ? '唤醒' : '睡觉'}</span>
                </button>
                <button
                  type="button"
                  className="pet-action-btn"
                  disabled={!canClaimAllowance}
                  onClick={handleClaimAllowance}
                  title="蛋与幼年期每日可领 +35G 新手津贴"
                >
                  <ArtIcon iconId="coin" size="sm" />
                  <span>{canClaimAllowance ? '津贴' : '已领'}</span>
                </button>
                <button
                  type="button"
                  className="pet-action-btn"
                  onClick={() => {
                    const line =
                      CUTE_IDLE_CHATTER[Math.floor(Math.random() * CUTE_IDLE_CHATTER.length)];
                    setMenuOpen(false);
                    showBubble(line, false, 4500);
                  }}
                >
                  <ArtIcon iconId="stat-mood" size="sm" fallbackItemId="gift_ribbon" />
                  <span>逗逗</span>
                </button>

                <button
                  type="button"
                  className="pet-action-btn homestead-cta"
                  onClick={handleOpenHomestead}
                >
                  <ArtIcon iconId="nav-shop" size="sm" />
                  <span>进入田园农庄</span>
                </button>
                <button
                  type="button"
                  className="pet-action-btn muted"
                  onClick={handleHidePet}
                  title="隐藏桌面小宠，可随时从托盘呼出"
                >
                  <ArtIcon iconId="btn-gear" size="sm" />
                  <span>隐藏</span>
                </button>
              </div>

              {/* Inline Owned Food Picker */}
              {foodOpen && (
                <div className="pet-food-drawer">
                  {ownedFoods.length === 0 ? (
                    <div className="pet-empty-note">
                      背包里暂无食物，去农庄杂货铺买面包或做草莓派吧！
                    </div>
                  ) : (
                    <div className="pet-food-list">
                      {ownedFoods.map((itemId) => {
                        const def = ITEMS[itemId];
                        const count = save.inventory[itemId] ?? 0;
                        return (
                          <button
                            key={itemId}
                            type="button"
                            className="pet-food-row"
                            onClick={() => handleFeedItem(itemId)}
                          >
                            <span className="pet-food-left">
                              <FoodItemIcon itemId={itemId} />
                              <span>
                                {def.name} ×{count}
                              </span>
                            </span>
                            <span className="pet-food-meta">饱食+{def.stats.hunger ?? 0}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Discreet Demo Fast-Forward & 6-State Cutout Preview Drawer */}
              <button
                type="button"
                className="pet-dev-toggle"
                onClick={() => setDevOpen((v) => !v)}
              >
                <span className="pet-dev-toggle-left">
                  <ArtIcon iconId="btn-fastforward" size="sm" />
                  <span>演示快进 / 动作预览</span>
                </span>
                <span>{devOpen ? '收起' : '展开'}</span>
              </button>

              {devOpen && (
                <div className="pet-dev-drawer">
                  <div className="pet-dev-section-label">真实时间快进（测试孵化/作物/进化）</div>
                  <div className="pet-dev-chips">
                    <button
                      type="button"
                      className="pet-chip"
                      onClick={() => handleFastForward(10 * MINUTE_MS)}
                    >
                      +10分
                    </button>
                    <button
                      type="button"
                      className="pet-chip"
                      onClick={() => handleFastForward(2 * HOUR_MS)}
                    >
                      +2小时
                    </button>
                    <button
                      type="button"
                      className="pet-chip"
                      onClick={() => handleFastForward(1 * DAY_MS)}
                    >
                      +1天
                    </button>
                    <button
                      type="button"
                      className="pet-chip"
                      onClick={() => handleFastForward(14 * DAY_MS)}
                    >
                      +14天
                    </button>
                    <button
                      type="button"
                      className="pet-chip"
                      onClick={() => handleFastForward(21 * DAY_MS)}
                    >
                      +21天
                    </button>
                  </div>

                  <div className="pet-dev-section-label">透明抠图状态预览</div>
                  <div className="pet-dev-chips">
                    {PREVIEW_ACTIVITIES.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        className={`pet-chip${previewActivity === item.id ? ' active' : ''}`}
                        onClick={() => {
                          setPreviewActivity(item.id);
                          if (item.id !== null) {
                            setMenuOpen(false);
                          }
                        }}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
