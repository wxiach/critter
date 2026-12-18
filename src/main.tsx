import React, { Component, useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom/client';
import './styles/global.css';
import { PetApp } from './pet/PetApp';
import { HomesteadApp } from './homestead/HomesteadApp';
import { BRIDGE_EVENTS } from './platform/bridge';

type WindowMode = 'pet' | 'homestead' | 'launcher';
type LauncherView = 'pet' | 'homestead' | 'split';
type WallpaperTheme = 'meadow' | 'warm' | 'night' | 'checker';

function getWindowMode(): WindowMode {
  const param = new URLSearchParams(window.location.search).get('window');
  if (param === 'pet') return 'pet';
  if (param === 'homestead') return 'homestead';
  return 'launcher';
}

interface ErrorBoundaryProps {
  label: string;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

class ViewErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="error-card">
          <h2>{this.props.label} 渲染遇到问题</h2>
          <p>请刷新页面或检查控制台日志：</p>
          <pre>{this.state.error.message}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

function useClockLabel(): { time: string; date: string } {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const month = now.getMonth() + 1;
  const day = now.getDate();
  return {
    time: `${hh}:${mm}`,
    date: `${month}/${day}`,
  };
}

interface MockDesktopPreviewProps {
  compact?: boolean;
  petHidden: boolean;
  clickThrough: boolean;
  onRestorePet: () => void;
  onToggleClickThrough: () => void;
  onOpenHomestead: () => void;
}

function MockDesktopPreview({
  compact = false,
  petHidden,
  clickThrough,
  onRestorePet,
  onToggleClickThrough,
  onOpenHomestead,
}: MockDesktopPreviewProps) {
  const [wallpaper, setWallpaper] = useState<WallpaperTheme>('meadow');
  const [showBounds, setShowBounds] = useState(false);
  const [petOffset, setPetOffset] = useState({ x: 0, y: 0 });
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null,
  );
  const clock = useClockLabel();

  useEffect(() => {
    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      const dx = ev.clientX - dragRef.current.startX;
      const dy = ev.clientY - dragRef.current.startY;
      setPetOffset({
        x: dragRef.current.origX + dx,
        y: dragRef.current.origY + dy,
      });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  // Support PetApp calling startPetDrag() in browser preview
  useEffect(() => {
    const onStartDrag = () => {
      const last = lastPointerRef.current;
      dragRef.current = {
        startX: last.x,
        startY: last.y,
        origX: petOffset.x,
        origY: petOffset.y,
      };
    };
    window.addEventListener(BRIDGE_EVENTS.START_PET_DRAG, onStartDrag);
    return () => window.removeEventListener(BRIDGE_EVENTS.START_PET_DRAG, onStartDrag);
  }, [petOffset.x, petOffset.y]);

  const lastPointerRef = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const track = (ev: PointerEvent) => {
      lastPointerRef.current = { x: ev.clientX, y: ev.clientY };
    };
    window.addEventListener('pointerdown', track, { capture: true });
    return () => window.removeEventListener('pointerdown', track, { capture: true });
  }, []);

  const floatingStyle: React.CSSProperties = compact
    ? {
        left: '50%',
        bottom: 66,
        width: 260,
        height: 280,
        transform: `translate(calc(-50% + ${petOffset.x}px), ${petOffset.y}px)`,
      }
    : {
        right: 96,
        bottom: 68,
        width: 260,
        height: 280,
        transform: `translate(${petOffset.x}px, ${petOffset.y}px)`,
      };

  return (
    <div ref={stageRef} className={`mock-desktop wp-${wallpaper}`}>
      {!compact && (
        <div className="mock-desktop-icons" aria-hidden="true">
          <div className="mock-icon">
            <div className="mock-icon-glyph">💻</div>
            <span>此电脑</span>
          </div>
          <div className="mock-icon">
            <div className="mock-icon-glyph">📁</div>
            <span>工作文档</span>
          </div>
          <div className="mock-icon">
            <div className="mock-icon-glyph">🌿</div>
            <span>Critter</span>
          </div>
        </div>
      )}

      {!compact && (
        <div className="mock-desktop-note">
          <strong>透明桌面宠预览（模拟 Windows 桌面）</strong>
          橡果小精灵直接悬浮在透明图层上，无背景框。左键摸头/孵蛋、拖拽移动、右键或点击菜单按钮可喂食、泡澡、进入田园农庄。
        </div>
      )}

      <div className="mock-wallpaper-bar">
        <button
          type="button"
          className={`mock-wp-btn ${wallpaper === 'meadow' ? 'active' : ''}`}
          onClick={() => setWallpaper('meadow')}
        >
          晴空
        </button>
        <button
          type="button"
          className={`mock-wp-btn ${wallpaper === 'warm' ? 'active' : ''}`}
          onClick={() => setWallpaper('warm')}
        >
          晚霞
        </button>
        <button
          type="button"
          className={`mock-wp-btn ${wallpaper === 'night' ? 'active' : ''}`}
          onClick={() => setWallpaper('night')}
        >
          夜间
        </button>
        <button
          type="button"
          className={`mock-wp-btn ${wallpaper === 'checker' ? 'active' : ''}`}
          onClick={() => setWallpaper('checker')}
          title="透明棋盘格底纹，验证像素抠图边缘"
        >
          透明格
        </button>
        <button
          type="button"
          className={`mock-wp-btn ${showBounds ? 'active' : ''}`}
          onClick={() => setShowBounds((v) => !v)}
          title="显示 260×280 Tauri 透明小窗边界"
        >
          窗框
        </button>
        {(petOffset.x !== 0 || petOffset.y !== 0) && (
          <button
            type="button"
            className="mock-wp-btn"
            onClick={() => setPetOffset({ x: 0, y: 0 })}
          >
            归位
          </button>
        )}
      </div>

      {petHidden ? (
        <div className="mock-pet-hidden-banner">
          <span>橡果小精灵已进入勿扰隐藏模式</span>
          <button type="button" onClick={onRestorePet}>
            呼唤回来
          </button>
        </div>
      ) : (
        <div
          className={`mock-pet-floating${clickThrough ? ' click-through' : ''}${
            showBounds ? ' show-bounds' : ''
          }`}
          style={floatingStyle}
        >
          <ViewErrorBoundary label="桌面宠物窗口">
            <PetApp />
          </ViewErrorBoundary>
        </div>
      )}

      <div className="mock-taskbar">
        <div className="mock-taskbar-center">
          <div className="mock-taskbar-pill" title="开始菜单">
            ⊞
          </div>
          {!compact && (
            <>
              <div className="mock-taskbar-pill" title="文件资源管理器">
                📂
              </div>
              <div className="mock-taskbar-pill" title="浏览器">
                🌐
              </div>
            </>
          )}
        </div>

        <div className="mock-tray">
          <button
            type="button"
            className={`mock-tray-btn ${petHidden ? 'active' : ''}`}
            onClick={onRestorePet}
            title="系统托盘：显示/恢复橡果小精灵"
          >
            🌰 {petHidden ? '显示桌宠' : '桌宠中'}
          </button>
          <button
            type="button"
            className={`mock-tray-btn ${clickThrough ? 'active' : ''}`}
            onClick={onToggleClickThrough}
            title="切换点击穿透（勿扰模式）"
          >
            {clickThrough ? '穿透:开' : '穿透:关'}
          </button>
          {!compact && (
            <button
              type="button"
              className="mock-tray-btn"
              onClick={onOpenHomestead}
              title="打开独立田园农庄大窗"
            >
              🏡 田园
            </button>
          )}
          <div className="mock-clock">
            <div>{clock.time}</div>
            <div>{clock.date}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function BrowserLauncher() {
  const [view, setView] = useState<LauncherView>('pet');
  const [petHidden, setPetHidden] = useState(false);
  const [clickThrough, setClickThrough] = useState(false);

  useEffect(() => {
    const onOpenHomestead = (ev: Event) => {
      ev.preventDefault();
      setView((curr) => (curr === 'split' ? 'split' : 'homestead'));
    };
    const onHidePet = (ev: Event) => {
      ev.preventDefault();
      setPetHidden(true);
    };
    const onClickThrough = (ev: Event) => {
      const custom = ev as CustomEvent<{ ignore?: boolean }>;
      if (typeof custom.detail?.ignore === 'boolean') {
        setClickThrough(custom.detail.ignore);
      }
    };

    window.addEventListener(BRIDGE_EVENTS.OPEN_HOMESTEAD, onOpenHomestead);
    window.addEventListener(BRIDGE_EVENTS.HIDE_PET, onHidePet);
    window.addEventListener(BRIDGE_EVENTS.CLICK_THROUGH, onClickThrough);
    return () => {
      window.removeEventListener(BRIDGE_EVENTS.OPEN_HOMESTEAD, onOpenHomestead);
      window.removeEventListener(BRIDGE_EVENTS.HIDE_PET, onHidePet);
      window.removeEventListener(BRIDGE_EVENTS.CLICK_THROUGH, onClickThrough);
    };
  }, []);

  return (
    <div className="launcher-shell">
      <header className="launcher-topbar">
        <div className="launcher-brand">
          <div className="launcher-badge" aria-hidden="true">
            🌰
          </div>
          <div>
            <div className="launcher-title">Critter · 橡果小精灵</div>
            <div className="launcher-subtitle">16-bit 田园像素桌面宠 &amp; 漫游农庄</div>
          </div>
        </div>

        <nav className="launcher-tabs" aria-label="视图模式切换">
          <button
            type="button"
            className={`launcher-tab ${view === 'pet' ? 'active' : ''}`}
            onClick={() => setView('pet')}
          >
            🪟 桌面宠预览
          </button>
          <button
            type="button"
            className={`launcher-tab ${view === 'homestead' ? 'active' : ''}`}
            onClick={() => setView('homestead')}
          >
            🏡 田园农庄
          </button>
          <button
            type="button"
            className={`launcher-tab ${view === 'split' ? 'active' : ''}`}
            onClick={() => setView('split')}
          >
            ◫ 双窗同屏
          </button>
        </nav>

        <div className="launcher-actions">
          <a className="launcher-chip-btn" href="?window=pet" target="_blank" rel="noreferrer">
            独立小窗
          </a>
          <a
            className="launcher-chip-btn"
            href="?window=homestead"
            target="_blank"
            rel="noreferrer"
          >
            独立大窗
          </a>
        </div>
      </header>

      <main className="launcher-stage">
        {view === 'pet' && (
          <MockDesktopPreview
            petHidden={petHidden}
            clickThrough={clickThrough}
            onRestorePet={() => setPetHidden(false)}
            onToggleClickThrough={() => setClickThrough((v) => !v)}
            onOpenHomestead={() => setView('homestead')}
          />
        )}

        {view === 'homestead' && (
          <div className="homestead-pane">
            <ViewErrorBoundary label="田园农庄窗口">
              <HomesteadApp />
            </ViewErrorBoundary>
          </div>
        )}

        {view === 'split' && (
          <>
            <div className="homestead-pane">
              <ViewErrorBoundary label="田园农庄窗口">
                <HomesteadApp />
              </ViewErrorBoundary>
            </div>
            <aside className="split-pet-pane">
              <MockDesktopPreview
                compact
                petHidden={petHidden}
                clickThrough={clickThrough}
                onRestorePet={() => setPetHidden(false)}
                onToggleClickThrough={() => setClickThrough((v) => !v)}
                onOpenHomestead={() => setView('homestead')}
              />
            </aside>
          </>
        )}
      </main>
    </div>
  );
}

function RootApp() {
  const mode = getWindowMode();

  if (mode === 'pet') {
    return (
      <ViewErrorBoundary label="桌面宠物窗口">
        <PetApp />
      </ViewErrorBoundary>
    );
  }

  if (mode === 'homestead') {
    return (
      <ViewErrorBoundary label="田园农庄窗口">
        <HomesteadApp />
      </ViewErrorBoundary>
    );
  }

  return <BrowserLauncher />;
}

const rootEl = document.getElementById('root');
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <RootApp />
    </React.StrictMode>,
  );
}
