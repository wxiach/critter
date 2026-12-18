import React, { useEffect, useMemo, useState } from 'react';
import {
  ALL_ITEM_IDS,
  ALL_RECIPE_IDS,
  APOLOGIES_REQUIRED,
  CLINIC_RESCUE_FEE,
  DAILY_ALLOWANCE_GOLD,
  ITEMS,
  RECIPES,
  RUNAWAY_RESCUE_FEE,
  STAGE_LABELS,
  canCookRecipe,
  getLocalDateKey,
} from '../core';
import type {
  Gender,
  GrowthStage,
  ItemId,
  RecipeId,
  RescueMode,
  SaveState,
} from '../core';
import { getItemIconDataUrl, getPortraitDataUrl } from '../art/sprites';
import {
  getHdItemIconUrl,
  getPetPortraitUrl,
  getUiIconUrl,
  type UiIconKey,
} from './homesteadAssets';

export type HomesteadModalId = 'shop' | 'kitchen' | 'backpack' | 'clinic' | 'adopt' | null;

export function UiIcon({
  icon,
  size = 18,
  alt = '',
}: {
  icon: UiIconKey;
  size?: number;
  alt?: string;
}): React.JSX.Element {
  return (
    <img
      src={getUiIconUrl(icon)}
      alt={alt}
      width={size}
      height={size}
      className="hs-icon-img"
      style={{ width: size, height: size }}
    />
  );
}

export function HdPortrait({
  gender,
  stage,
  size = 48,
  variant = 'full',
}: {
  gender: Gender;
  stage: GrowthStage;
  size?: number;
  variant?: 'closeup' | 'full';
}): React.JSX.Element {
  const hdUrl = getPetPortraitUrl(gender, stage, variant);
  const fallbackUrl = useMemo(() => getPortraitDataUrl(gender, stage), [gender, stage]);
  const [src, setSrc] = useState(hdUrl);

  useEffect(() => {
    setSrc(hdUrl);
  }, [hdUrl]);

  return (
    <img
      src={src}
      alt="橡果小精灵"
      width={size}
      height={size}
      onError={() => {
        if (src !== fallbackUrl) setSrc(fallbackUrl);
      }}
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        display: 'block',
        flexShrink: 0,
      }}
    />
  );
}

export function HdItemIcon({
  itemId,
  size = 22,
}: {
  itemId: ItemId;
  size?: number;
}): React.JSX.Element {
  const hdUrl = getHdItemIconUrl(itemId);
  const fallbackUrl = useMemo(() => getItemIconDataUrl(itemId), [itemId]);
  const [src, setSrc] = useState(hdUrl ?? fallbackUrl);

  useEffect(() => {
    setSrc(hdUrl ?? fallbackUrl);
  }, [hdUrl, fallbackUrl]);

  return (
    <img
      src={src}
      alt={ITEMS[itemId].name}
      width={size}
      height={size}
      onError={() => {
        if (src !== fallbackUrl) setSrc(fallbackUrl);
      }}
      className="hs-icon-img"
      style={{
        width: size,
        height: size,
        imageRendering: src === fallbackUrl ? 'pixelated' : 'auto',
      }}
    />
  );
}

function CloseButton({ onClick }: { onClick: () => void }): React.JSX.Element {
  return (
    <button type="button" className="hs-btn" onClick={onClick} aria-label="关闭窗口">
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <path
          d="M2.5 2.5L9.5 9.5M9.5 2.5L2.5 9.5"
          stroke="#3b2116"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}

function formatStatBadges(itemId: ItemId): string {
  const s = ITEMS[itemId].stats;
  const parts: string[] = [];
  if (s.hunger) parts.push(`饱食+${s.hunger}`);
  if (s.cleanliness) parts.push(`清洁+${s.cleanliness}`);
  if (s.mood) parts.push(`心情+${s.mood}`);
  if (s.energy) parts.push(`体力+${s.energy}`);
  if (s.xp) parts.push(`成长+${s.xp}`);
  return parts.join(' · ');
}

export interface HomesteadModalsProps {
  modal: HomesteadModalId;
  state: SaveState;
  isFirstAdoption: boolean;
  onClose: () => void;
  onOpenModal: (next: HomesteadModalId) => void;
  onAdopt: (name: string, gender: Gender) => void;
  onBuy: (itemId: ItemId, qty: number) => void;
  onSell: (itemId: ItemId, qty: number) => void;
  onSellAllCrops: () => void;
  onCook: (recipeId: RecipeId) => void;
  onFeed: (itemId: ItemId) => void;
  onWarmEgg: () => void;
  onPet: () => void;
  onBathe: () => void;
  onTreat: () => void;
  onGift: () => void;
  onToggleSleep: () => void;
  onRescue: (mode: RescueMode) => void;
  onRepayDebt: () => void;
  onClaimAllowance: () => void;
}

const NAME_SUGGESTIONS = ['小橡果', '栗子团', '糖豆', '阿橡', '糯米', '果宝'];

export function HomesteadModals(props: HomesteadModalsProps): React.JSX.Element | null {
  const { modal, state, onClose } = props;
  const [shopTab, setShopTab] = useState<'buy' | 'sell'>('buy');
  const [adoptName, setAdoptName] = useState(state.name || '小橡果');
  const [adoptGender, setAdoptGender] = useState<Gender>(state.gender);

  useEffect(() => {
    if (modal === 'adopt') {
      setAdoptName(state.name || '小橡果');
      setAdoptGender(state.gender);
    }
  }, [modal, state.name, state.gender]);

  useEffect(() => {
    if (!modal) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, onClose]);

  if (!modal) return null;

  return (
    <div
      className="hs-modal-backdrop"
      role="dialog"
      aria-modal="true"
      onMouseDown={(ev) => {
        if (ev.target === ev.currentTarget) {
          onClose();
        }
      }}
    >
      {modal === 'adopt' && (
        <div className="hs-modal" style={{ maxWidth: 496 }}>
          <div className="hs-modal-header">
            <div className="hs-modal-title">
              <UiIcon icon="btn-gear" size={20} />
              <span>{props.isFirstAdoption ? '领养你的橡果小精灵' : '重新开启新田园存档'}</span>
            </div>
            <CloseButton onClick={onClose} />
          </div>
          <div className="hs-modal-body">
            <div className="hs-dialogue-box">
              <div className="hs-npc-avatar">
                <HdPortrait gender={adoptGender} stage="egg" size={34} />
              </div>
              <div>
                欢迎来到橡果田园！选择你想领养的<strong>男宝</strong>或<strong>女宝</strong>橡果小精灵，并为它起个温暖的名字吧。初始自带 <strong>120 G</strong>、菜地种子、面包、香皂与草药茶。
              </div>
            </div>

            <div className="hs-gender-cards">
              <button
                type="button"
                className={`hs-gender-card ${adoptGender === 'boy' ? 'selected' : ''}`}
                onClick={() => setAdoptGender('boy')}
              >
                <div className="hs-row-wrap" style={{ justifyContent: 'center' }}>
                  <HdPortrait gender="boy" stage="baby" size={48} />
                  <HdPortrait gender="boy" stage="adult" size={56} />
                </div>
                <strong style={{ fontSize: 13.5 }}>男宝 · 橡果探险家</strong>
                <span className="hs-item-desc">牛仔蓝背带短裤 · 复古黄铜护目镜 · 小皮靴</span>
              </button>

              <button
                type="button"
                className={`hs-gender-card ${adoptGender === 'girl' ? 'selected' : ''}`}
                onClick={() => setAdoptGender('girl')}
              >
                <div className="hs-row-wrap" style={{ justifyContent: 'center' }}>
                  <HdPortrait gender="girl" stage="baby" size={48} />
                  <HdPortrait gender="girl" stage="adult" size={56} />
                </div>
                <strong style={{ fontSize: 13.5 }}>女宝 · 田园小园丁</strong>
                <span className="hs-item-desc">鼠尾草绿小围裙 · 温柔方巾 · 侧边雏菊浆果</span>
              </button>
            </div>

            <div className="hs-section-box">
              <label className="hs-section-title" htmlFor="hs-adopt-name-input">
                <span>给小橡果起个名字</span>
                <span style={{ fontSize: 11, color: '#7d4a22' }}>最多 16 字</span>
              </label>
              <input
                id="hs-adopt-name-input"
                type="text"
                className="hs-input"
                maxLength={16}
                value={adoptName}
                onChange={(ev) => setAdoptName(ev.target.value)}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' && adoptName.trim()) {
                    props.onAdopt(adoptName.trim(), adoptGender);
                  }
                }}
                placeholder="输入小精灵名字..."
              />
              <div className="hs-row-wrap">
                {NAME_SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="hs-btn"
                    style={{ fontSize: 11, padding: '2px 8px' }}
                    onClick={() => setAdoptName(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="hs-row-wrap" style={{ justifyContent: 'flex-end' }}>
              {!props.isFirstAdoption && (
                <button type="button" className="hs-btn" onClick={onClose}>
                  取消
                </button>
              )}
              <button
                type="button"
                className="hs-btn hs-btn-green"
                style={{ padding: '7px 16px', fontSize: 13 }}
                disabled={adoptName.trim().length === 0}
                onClick={() => props.onAdopt(adoptName.trim(), adoptGender)}
              >
                <UiIcon icon="tool-auto" size={16} />
                <span>开始领养「{adoptName.trim() || '小橡果'}」</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {modal === 'shop' && (
        <ShopModalContent
          state={state}
          tab={shopTab}
          onTabChange={setShopTab}
          onClose={onClose}
          onBuy={props.onBuy}
          onSell={props.onSell}
          onSellAllCrops={props.onSellAllCrops}
        />
      )}

      {modal === 'kitchen' && (
        <KitchenModalContent
          state={state}
          onClose={onClose}
          onCook={props.onCook}
          onFeed={props.onFeed}
          onToggleSleep={props.onToggleSleep}
          onOpenShop={() => props.onOpenModal('shop')}
        />
      )}

      {modal === 'backpack' && (
        <BackpackModalContent
          state={state}
          onClose={onClose}
          onFeed={props.onFeed}
          onWarmEgg={props.onWarmEgg}
          onPet={props.onPet}
          onBathe={props.onBathe}
          onTreat={props.onTreat}
          onGift={props.onGift}
          onToggleSleep={props.onToggleSleep}
          onOpenShop={() => props.onOpenModal('shop')}
          onOpenKitchen={() => props.onOpenModal('kitchen')}
        />
      )}

      {modal === 'clinic' && (
        <ClinicModalContent
          state={state}
          onClose={onClose}
          onTreat={props.onTreat}
          onGift={props.onGift}
          onRescue={props.onRescue}
          onRepayDebt={props.onRepayDebt}
          onClaimAllowance={props.onClaimAllowance}
          onOpenShop={() => props.onOpenModal('shop')}
        />
      )}
    </div>
  );
}

// ==================== SHOP MODAL ====================

function ShopModalContent({
  state,
  tab,
  onTabChange,
  onClose,
  onBuy,
  onSell,
  onSellAllCrops,
}: {
  state: SaveState;
  tab: 'buy' | 'sell';
  onTabChange: (tab: 'buy' | 'sell') => void;
  onClose: () => void;
  onBuy: (itemId: ItemId, qty: number) => void;
  onSell: (itemId: ItemId, qty: number) => void;
  onSellAllCrops: () => void;
}): React.JSX.Element {
  const buyableSeeds = ALL_ITEM_IDS.filter(
    (id) => ITEMS[id].category === 'seed' && ITEMS[id].buyPrice !== null,
  );
  const buyableFoodAndCare = ALL_ITEM_IDS.filter(
    (id) =>
      (ITEMS[id].category === 'food' || ITEMS[id].category === 'care') &&
      ITEMS[id].buyPrice !== null,
  );
  const sellableOwned = ALL_ITEM_IDS.filter(
    (id) =>
      (ITEMS[id].category === 'crop' || ITEMS[id].category === 'food') &&
      (state.inventory[id] ?? 0) > 0,
  );
  const ownedCropsTotalValue = ALL_ITEM_IDS.reduce((sum, id) => {
    if (ITEMS[id].category !== 'crop') return sum;
    return sum + (state.inventory[id] ?? 0) * ITEMS[id].sellPrice;
  }, 0);

  const greeting =
    state.stage === 'egg'
      ? '欢迎光临杂货铺！听说你领养了橡果蛋，趁孵蛋期间多买些速生小萝卜种子练练手吧。'
      : ownedCropsTotalValue > 0
        ? `哇，${state.name}带着新鲜刚采的作物来啦！今天收购价很公道，快来看看要补什么货吧。`
        : '早安呀！店里有新鲜种子、松软面包、鲜牛奶，还有木桶香皂和草药茶，缺啥随时拿！';

  return (
    <div className="hs-modal">
      <div className="hs-modal-header">
        <div className="hs-modal-title">
          <UiIcon icon="nav-shop" size={22} />
          <span>村庄杂货铺</span>
        </div>
        <div className="hs-row-wrap">
          <span className="hs-gold-pill">
            <UiIcon icon="coin" size={16} />
            <span>{state.gold} G</span>
          </span>
          <CloseButton onClick={onClose} />
        </div>
      </div>
      <div className="hs-modal-body">
        <div className="hs-dialogue-box">
          <div className="hs-npc-avatar">
            <UiIcon icon="nav-shop" size={26} />
          </div>
          <div>
            <strong>杂货店老板：</strong>
            {greeting}
          </div>
        </div>

        <div className="hs-tab-row">
          <button
            type="button"
            className={`hs-btn ${tab === 'buy' ? 'hs-btn-active' : ''}`}
            onClick={() => onTabChange('buy')}
          >
            <UiIcon icon="coin" size={15} />
            <span>购买商品</span>
          </button>
          <button
            type="button"
            className={`hs-btn ${tab === 'sell' ? 'hs-btn-active' : ''}`}
            onClick={() => onTabChange('sell')}
          >
            <UiIcon icon="tool-basket" size={15} />
            <span>出售收获 ({sellableOwned.length})</span>
          </button>
          {tab === 'sell' && ownedCropsTotalValue > 0 && (
            <button
              type="button"
              className="hs-btn hs-btn-green"
              style={{ marginLeft: 'auto' }}
              onClick={onSellAllCrops}
            >
              一键售出全部作物 (+{ownedCropsTotalValue} G)
            </button>
          )}
        </div>

        {tab === 'buy' ? (
          <>
            <div className="hs-section-title">
              <span>农田种子</span>
            </div>
            <div className="hs-card-grid">
              {buyableSeeds.map((id) => {
                const item = ITEMS[id];
                const price = item.buyPrice ?? 0;
                const owned = state.inventory[id] ?? 0;
                return (
                  <div key={id} className="hs-item-card">
                    <div className="hs-item-top">
                      <span className="hs-item-name">
                        <HdItemIcon itemId={id} size={24} />
                        {item.name}
                      </span>
                      <span className="hs-item-qty">已有 {owned}</span>
                    </div>
                    <div className="hs-item-desc">{item.description}</div>
                    <div className="hs-item-footer">
                      <span className="hs-price-tag">
                        <UiIcon icon="coin" size={14} />
                        {price} G / 袋
                      </span>
                      <div className="hs-row-wrap" style={{ gap: 4 }}>
                        <button
                          type="button"
                          className="hs-btn"
                          disabled={state.gold < price}
                          onClick={() => onBuy(id, 1)}
                        >
                          买1
                        </button>
                        <button
                          type="button"
                          className="hs-btn hs-btn-green"
                          disabled={state.gold < price * 5}
                          onClick={() => onBuy(id, 5)}
                        >
                          买5
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hs-section-title" style={{ marginTop: 4 }}>
              <span>食物与照料用品</span>
            </div>
            <div className="hs-card-grid">
              {buyableFoodAndCare.map((id) => {
                const item = ITEMS[id];
                const price = item.buyPrice ?? 0;
                const owned = state.inventory[id] ?? 0;
                const statHint = formatStatBadges(id);
                return (
                  <div key={id} className="hs-item-card">
                    <div className="hs-item-top">
                      <span className="hs-item-name">
                        <HdItemIcon itemId={id} size={24} />
                        {item.name}
                      </span>
                      <span className="hs-item-qty">已有 {owned}</span>
                    </div>
                    <div className="hs-item-desc">
                      {item.description}
                      {statHint ? `（${statHint}）` : ''}
                    </div>
                    <div className="hs-item-footer">
                      <span className="hs-price-tag">
                        <UiIcon icon="coin" size={14} />
                        {price} G
                      </span>
                      <button
                        type="button"
                        className="hs-btn hs-btn-green"
                        disabled={state.gold < price}
                        onClick={() => onBuy(id, 1)}
                      >
                        购买
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : sellableOwned.length === 0 ? (
          <div className="hs-empty-note">
            背包里暂时没有可出售的农作物或料理，去菜地里种点小萝卜或甜草莓再来吧！
          </div>
        ) : (
          <div className="hs-card-grid">
            {sellableOwned.map((id) => {
              const item = ITEMS[id];
              const owned = state.inventory[id] ?? 0;
              return (
                <div key={id} className="hs-item-card">
                  <div className="hs-item-top">
                    <span className="hs-item-name">
                      <HdItemIcon itemId={id} size={24} />
                      {item.name}
                    </span>
                    <span className="hs-item-qty">× {owned}</span>
                  </div>
                  <div className="hs-item-desc">{item.description}</div>
                  <div className="hs-item-footer">
                    <span className="hs-price-tag">
                      <UiIcon icon="coin" size={14} />
                      收购 {item.sellPrice} G
                    </span>
                    <div className="hs-row-wrap" style={{ gap: 4 }}>
                      <button
                        type="button"
                        className="hs-btn"
                        onClick={() => onSell(id, 1)}
                      >
                        卖1
                      </button>
                      {owned > 1 && (
                        <button
                          type="button"
                          className="hs-btn hs-btn-green"
                          onClick={() => onSell(id, owned)}
                        >
                          全卖 (+{item.sellPrice * owned} G)
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ==================== KITCHEN MODAL ====================

function KitchenModalContent({
  state,
  onClose,
  onCook,
  onFeed,
  onToggleSleep,
  onOpenShop,
}: {
  state: SaveState;
  onClose: () => void;
  onCook: (recipeId: RecipeId) => void;
  onFeed: (itemId: ItemId) => void;
  onToggleSleep: () => void;
  onOpenShop: () => void;
}): React.JSX.Element {
  return (
    <div className="hs-modal">
      <div className="hs-modal-header">
        <div className="hs-modal-title">
          <UiIcon icon="nav-kitchen" size={22} />
          <span>橡木小屋 · 自宅厨房与休整</span>
        </div>
        <CloseButton onClick={onClose} />
      </div>
      <div className="hs-modal-body">
        <div className="hs-section-box">
          <div className="hs-section-title">
            <span className="hs-row-wrap">
              <UiIcon icon="care-lamp" size={18} />
              <span>温暖壁炉与油灯床铺</span>
            </span>
            <span style={{ fontSize: 12, color: '#7a451c' }}>
              当前体力：{Math.round(state.stats.energy)}/100
            </span>
          </div>
          <div className="hs-row-wrap" style={{ justifyContent: 'space-between' }}>
            <span className="hs-item-desc">
              {state.activity === 'sleep'
                ? `${state.name}正在油灯下香甜安睡，体力持续快速恢复中…`
                : '农活累了可以在小屋里点起小油灯小憩，加快体力恢复。'}
            </span>
            <button
              type="button"
              className={`hs-btn ${state.activity === 'sleep' ? 'hs-btn-active' : ''}`}
              disabled={
                state.stage === 'egg' ||
                state.activity === 'sick' ||
                state.activity === 'clinic' ||
                state.activity === 'runaway'
              }
              onClick={onToggleSleep}
            >
              <UiIcon icon="care-lamp" size={15} />
              <span>{state.activity === 'sleep' ? '轻轻唤醒' : '油灯安睡'}</span>
            </button>
          </div>
        </div>

        <div className="hs-section-title">
          <span>手作料理台（农田食材合成高性价比大餐）</span>
          <button
            type="button"
            className="hs-btn"
            style={{ fontSize: 11, padding: '2px 8px' }}
            onClick={onOpenShop}
          >
            <UiIcon icon="nav-shop" size={14} />
            <span>去杂货铺买牛奶/种子</span>
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {ALL_RECIPE_IDS.map((recipeId) => {
            const recipe = RECIPES[recipeId];
            const outItem = ITEMS[recipe.outputItemId];
            const cookable = canCookRecipe(state, recipeId);
            const ownedDish = state.inventory[recipe.outputItemId] ?? 0;

            return (
              <div key={recipeId} className="hs-item-card">
                <div className="hs-item-top">
                  <span className="hs-item-name">
                    <HdItemIcon itemId={recipe.outputItemId} size={26} />
                    {recipe.name}
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: '#547a2f',
                      }}
                    >
                      ({formatStatBadges(recipe.outputItemId)})
                    </span>
                  </span>
                  <span className="hs-item-qty">成品 {ownedDish}</span>
                </div>

                <div className="hs-item-desc">{recipe.description}</div>

                <div className="hs-item-footer" style={{ flexWrap: 'wrap' }}>
                  <div className="hs-row-wrap" style={{ gap: 5 }}>
                    {recipe.ingredients.map((ing) => {
                      const have = state.inventory[ing.itemId] ?? 0;
                      const enough = have >= ing.qty;
                      return (
                        <span
                          key={ing.itemId}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '2px 7px',
                            borderRadius: 4,
                            fontSize: 11,
                            fontWeight: 800,
                            background: enough ? '#e0f2d1' : '#fde2dd',
                            border: `1px solid ${enough ? '#5a8f38' : '#b84c3e'}`,
                            color: enough ? '#2d5318' : '#8a271c',
                          }}
                        >
                          <HdItemIcon itemId={ing.itemId} size={16} />
                          {ITEMS[ing.itemId].name} {have}/{ing.qty}
                        </span>
                      );
                    })}
                  </div>

                  <div className="hs-row-wrap" style={{ gap: 5 }}>
                    {ownedDish > 0 && state.stage !== 'egg' && (
                      <button
                        type="button"
                        className="hs-btn"
                        onClick={() => onFeed(outItem.id)}
                      >
                        <UiIcon icon="stat-hunger" size={14} />
                        <span>喂食</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="hs-btn hs-btn-green"
                      disabled={!cookable}
                      onClick={() => onCook(recipeId)}
                    >
                      <UiIcon icon="nav-kitchen" size={14} />
                      <span>烹饪 (-{recipe.energyCost}体力)</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ==================== BACKPACK & CARE MODAL ====================

function BackpackModalContent({
  state,
  onClose,
  onFeed,
  onWarmEgg,
  onPet,
  onBathe,
  onTreat,
  onGift,
  onToggleSleep,
  onOpenShop,
  onOpenKitchen,
}: {
  state: SaveState;
  onClose: () => void;
  onFeed: (itemId: ItemId) => void;
  onWarmEgg: () => void;
  onPet: () => void;
  onBathe: () => void;
  onTreat: () => void;
  onGift: () => void;
  onToggleSleep: () => void;
  onOpenShop: () => void;
  onOpenKitchen: () => void;
}): React.JSX.Element {
  const edibles = ALL_ITEM_IDS.filter(
    (id) =>
      (ITEMS[id].category === 'food' || ITEMS[id].category === 'crop') &&
      (state.inventory[id] ?? 0) > 0,
  ).sort((a, b) => {
    const score = (id: ItemId) =>
      ITEMS[id].buyPrice === null && ITEMS[id].category === 'food'
        ? 0
        : ITEMS[id].category === 'food'
          ? 1
          : 2;
    return score(a) - score(b);
  });

  const supplies = ALL_ITEM_IDS.filter(
    (id) =>
      (ITEMS[id].category === 'seed' || ITEMS[id].category === 'care') &&
      (state.inventory[id] ?? 0) > 0,
  );

  return (
    <div className="hs-modal">
      <div className="hs-modal-header">
        <div className="hs-modal-title">
          <UiIcon icon="nav-backpack" size={22} />
          <span>背包与日常照料</span>
        </div>
        <CloseButton onClick={onClose} />
      </div>
      <div className="hs-modal-body">
        {state.stage === 'egg' ? (
          <div className="hs-section-box">
            <div className="hs-section-title">
              <span className="hs-row-wrap">
                <HdPortrait gender={state.gender} stage="egg" size={22} />
                <span>橡果蛋孵化进度（{STAGE_LABELS[state.stage]}）</span>
              </span>
              <strong>{Math.round(state.eggWarmth)}%</strong>
            </div>
            <div className="hs-progress-track">
              <div
                className="hs-progress-fill"
                style={{ width: `${Math.min(100, Math.round(state.eggWarmth))}%` }}
              />
            </div>
            <div className="hs-row-wrap" style={{ justifyContent: 'space-between' }}>
              <span className="hs-item-desc">
                蛋壳将在 1 天后自然破壳，也可以轻轻抚摸保温立刻孵化！
              </span>
              <button
                type="button"
                className="hs-btn hs-btn-green"
                onClick={onWarmEgg}
              >
                <UiIcon icon="stat-mood" size={14} />
                <span>轻拍保温 (+25%)</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="hs-section-box">
            <div className="hs-section-title">
              <span>快捷照料「{state.name}」</span>
              <span style={{ fontSize: 11, color: '#7a451c' }}>成长值 XP: {state.xp}</span>
            </div>
            <div className="hs-row-wrap">
              <button type="button" className="hs-btn" onClick={onPet}>
                <UiIcon icon="stat-mood" size={15} />
                <span>摸摸头 (+心情)</span>
              </button>
              <button
                type="button"
                className="hs-btn"
                disabled={(state.inventory.soap ?? 0) < 1}
                onClick={onBathe}
              >
                <UiIcon icon="care-bath" size={15} />
                <span>木桶泡澡 (香皂×{state.inventory.soap ?? 0})</span>
              </button>
              <button
                type="button"
                className={`hs-btn ${state.activity === 'sick' ? 'hs-btn-red' : ''}`}
                disabled={
                  state.activity !== 'sick' || (state.inventory.herbal_tea ?? 0) < 1
                }
                onClick={onTreat}
              >
                <UiIcon icon="care-tea" size={15} />
                <span>喝草药茶 (×{state.inventory.herbal_tea ?? 0})</span>
              </button>
              {(state.inventory.gift_ribbon ?? 0) > 0 && (
                <button type="button" className="hs-btn" onClick={onGift}>
                  <UiIcon icon="stat-mood" size={15} />
                  <span>送礼盒 (×{state.inventory.gift_ribbon})</span>
                </button>
              )}
              <button type="button" className="hs-btn" onClick={onToggleSleep}>
                <UiIcon icon="care-lamp" size={15} />
                <span>{state.activity === 'sleep' ? '轻轻叫醒' : '油灯安睡'}</span>
              </button>
            </div>
          </div>
        )}

        <div className="hs-section-title">
          <span>食物与手作大餐（点击喂食）</span>
          <div className="hs-row-wrap" style={{ gap: 5 }}>
            <button
              type="button"
              className="hs-btn"
              style={{ fontSize: 11, padding: '2px 8px' }}
              onClick={onOpenKitchen}
            >
              <UiIcon icon="nav-kitchen" size={14} />
              <span>去烹饪</span>
            </button>
            <button
              type="button"
              className="hs-btn"
              style={{ fontSize: 11, padding: '2px 8px' }}
              onClick={onOpenShop}
            >
              <UiIcon icon="nav-shop" size={14} />
              <span>去商店</span>
            </button>
          </div>
        </div>

        {edibles.length === 0 ? (
          <div className="hs-empty-note">
            背包里没有食物啦！去厨房做份蔬菜汤/草莓派，或者去杂货铺买面包和牛奶吧。
          </div>
        ) : (
          <div className="hs-card-grid">
            {edibles.map((id) => {
              const item = ITEMS[id];
              const owned = state.inventory[id] ?? 0;
              return (
                <div key={id} className="hs-item-card">
                  <div className="hs-item-top">
                    <span className="hs-item-name">
                      <HdItemIcon itemId={id} size={24} />
                      {item.name}
                    </span>
                    <span className="hs-item-qty">× {owned}</span>
                  </div>
                  <div className="hs-item-desc">{formatStatBadges(id)}</div>
                  <div className="hs-item-footer">
                    <span className="hs-item-desc" style={{ fontSize: 11 }}>
                      {item.category === 'crop' ? '新鲜生食' : '美味熟食'}
                    </span>
                    <button
                      type="button"
                      className="hs-btn hs-btn-green"
                      disabled={
                        state.stage === 'egg' ||
                        state.activity === 'clinic' ||
                        state.activity === 'runaway'
                      }
                      onClick={() => onFeed(id)}
                    >
                      <UiIcon icon="stat-hunger" size={14} />
                      <span>喂食</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="hs-section-title" style={{ marginTop: 4 }}>
          <span>种子与农资存货</span>
        </div>
        {supplies.length === 0 ? (
          <div className="hs-empty-note">暂无种子或照料物资</div>
        ) : (
          <div className="hs-row-wrap">
            {supplies.map((id) => (
              <span
                key={id}
                className="hs-parchment-inset"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '3px 8px',
                  fontSize: 12,
                  fontWeight: 800,
                }}
              >
                <HdItemIcon itemId={id} size={18} />
                {ITEMS[id].name} ×{state.inventory[id]}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ==================== CLINIC & NOTICE BOARD MODAL ====================

function ClinicModalContent({
  state,
  onClose,
  onTreat,
  onGift,
  onRescue,
  onRepayDebt,
  onClaimAllowance,
  onOpenShop,
}: {
  state: SaveState;
  onClose: () => void;
  onTreat: () => void;
  onGift: () => void;
  onRescue: (mode: RescueMode) => void;
  onRepayDebt: () => void;
  onClaimAllowance: () => void;
  onOpenShop: () => void;
}): React.JSX.Element {
  const todayKey = getLocalDateKey(Date.now());
  const allowanceEligible = state.stage === 'egg' || state.stage === 'baby';
  const allowanceClaimedToday = state.allowanceClaimedDate === todayKey;
  const isClinic = state.activity === 'clinic';
  const isRunaway = state.activity === 'runaway';
  const rescueFee = isClinic ? CLINIC_RESCUE_FEE : RUNAWAY_RESCUE_FEE;

  const doctorSpeech = isClinic
    ? `${state.name}因为重病晕倒被送来小镇诊所了！别担心，如果金币不够，可以打义诊欠条或真诚认错接它回家。`
    : isRunaway
      ? `听说${state.name}心情太低落气呼呼离家出走了！买份赔礼零食、送红丝带礼盒，或者耐心哄 3 次就能接回来哦。`
      : state.activity === 'sick'
        ? `${state.name}正在发烧中！快给它喝热腾腾的草药茶，超过 24 小时不治就会晕倒送诊所哦。`
        : `${state.name}目前身体非常健康！记得按时喂食、泡澡和陪它玩耍，别忘了看看每日新手津贴与小镇新消息。`;

  return (
    <div className="hs-modal">
      <div className="hs-modal-header">
        <div className="hs-modal-title">
          <UiIcon icon="nav-clinic" size={22} />
          <span>小镇诊所与布告栏</span>
        </div>
        <CloseButton onClick={onClose} />
      </div>
      <div className="hs-modal-body">
        <div className="hs-dialogue-box">
          <div className="hs-npc-avatar">
            <UiIcon icon="nav-clinic" size={26} />
          </div>
          <div>
            <strong>诊所医生：</strong>
            {doctorSpeech}
          </div>
        </div>

        {/* Sick Treatment */}
        {state.activity === 'sick' && (
          <div
            className="hs-section-box"
            style={{ borderColor: '#b53a2e', background: '#fff1ed' }}
          >
            <div className="hs-section-title" style={{ color: '#8f2218' }}>
              <span>发烧急诊处理</span>
              <span>草药茶存货：{state.inventory.herbal_tea ?? 0}</span>
            </div>
            <div className="hs-row-wrap">
              <button
                type="button"
                className="hs-btn hs-btn-red"
                disabled={(state.inventory.herbal_tea ?? 0) < 1}
                onClick={onTreat}
              >
                <UiIcon icon="care-tea" size={15} />
                <span>立刻喝草药茶退烧</span>
              </button>
              {(state.inventory.herbal_tea ?? 0) < 1 && (
                <button type="button" className="hs-btn" onClick={onOpenShop}>
                  <UiIcon icon="nav-shop" size={15} />
                  <span>去杂货铺买草药茶 (28 G)</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Clinic / Runaway Rescue with Anti-bankruptcy Safeguard */}
        {(isClinic || isRunaway) && (
          <div
            className="hs-section-box"
            style={{ borderColor: '#b53a2e', background: '#fff2ec' }}
          >
            <div className="hs-section-title" style={{ color: '#8f2218' }}>
              <span>{isClinic ? '诊所接回通道' : '哄回离家出走的小橡果'}</span>
              <span>当前金币：{state.gold} G</span>
            </div>
            <div className="hs-item-desc">
              防破产兜底保障：金币不足时可选择<strong>0 金币义诊欠条</strong>或
              <strong>连续温柔认错 {APOLOGIES_REQUIRED} 次</strong>，绝不会锁死存档！
            </div>
            <div className="hs-row-wrap">
              <button
                type="button"
                className="hs-btn hs-btn-green"
                disabled={state.gold < rescueFee}
                onClick={() => onRescue('pay')}
              >
                <UiIcon icon="coin" size={14} />
                <span>支付 {rescueFee} G 立刻接回</span>
              </button>
              <button type="button" className="hs-btn" onClick={() => onRescue('iou')}>
                <span>打 {rescueFee} G 义诊欠条 (0 G可用)</span>
              </button>
              <button
                type="button"
                className="hs-btn"
                onClick={() => onRescue('apologize')}
              >
                <UiIcon icon="stat-mood" size={14} />
                <span>
                  温柔道歉认错 ({state.apologyCount}/{APOLOGIES_REQUIRED})
                </span>
              </button>
              {isRunaway && (state.inventory.gift_ribbon ?? 0) > 0 && (
                <button
                  type="button"
                  className="hs-btn hs-btn-active"
                  onClick={onGift}
                >
                  <UiIcon icon="stat-mood" size={14} />
                  <span>送红丝带礼盒立刻哄回</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Clinic Debt */}
        {state.clinicDebt > 0 && (
          <div className="hs-section-box">
            <div className="hs-section-title">
              <span>未清偿义诊欠条：{state.clinicDebt} G</span>
              <button
                type="button"
                className="hs-btn hs-btn-green"
                disabled={state.gold < state.clinicDebt}
                onClick={onRepayDebt}
              >
                全额还款 ({state.clinicDebt} G)
              </button>
            </div>
          </div>
        )}

        {/* Daily Starter Allowance */}
        <div className="hs-section-box">
          <div className="hs-section-title">
            <span className="hs-row-wrap">
              <UiIcon icon="coin" size={17} />
              <span>每日幼年新手津贴 (+{DAILY_ALLOWANCE_GOLD} G)</span>
            </span>
            <span style={{ fontSize: 11, color: '#6b4222' }}>蛋 / 幼年期专属</span>
          </div>
          <div className="hs-row-wrap" style={{ justifyContent: 'space-between' }}>
            <span className="hs-item-desc">
              {allowanceEligible
                ? allowanceClaimedToday
                  ? '今天的新手津贴已经领过啦，明天再来领取吧！'
                  : '小镇镇长每日资助幼年橡果小精灵的零花钱，放心买种子与口粮！'
                : '小橡果已成长独立，可以靠种田料理与未来打工自给自足啦。'}
            </span>
            <button
              type="button"
              className="hs-btn hs-btn-green"
              disabled={!allowanceEligible || allowanceClaimedToday}
              onClick={onClaimAllowance}
            >
              {allowanceClaimedToday ? '今日已领取' : `领取 +${DAILY_ALLOWANCE_GOLD} G`}
            </button>
          </div>
        </div>

        {/* Town Notice Board — v0.2 & v0.3 Roadmap Teaser */}
        <div className="hs-section-title">
          <span>小镇建设布告栏（即将开放）</span>
        </div>
        <div className="hs-roadmap-grid">
          <div className="hs-roadmap-card">
            <strong>v0.2 小镇学校与正式打工</strong>
            <div style={{ marginTop: 4 }}>
              成长期解锁小学、中学到大学现实时间修课，提升学历开启高薪打工岗位与毕业装扮。
            </div>
          </div>
          <div className="hs-roadmap-card">
            <strong>v0.3 星露谷式硬核牧场</strong>
            <div style={{ marginTop: 4 }}>
              成年期扩建鸡舍、牛棚与羊圈，每日喂草抚摸放牧，收获金星品质鲜奶、鸡蛋与羊毛。
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
