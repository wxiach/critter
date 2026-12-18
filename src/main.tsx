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

/* ==========================================================================
   Handcrafted Carved-Oak / Pastoral Inline SVG Icons (Zero OS Emojis!)
   ========================================================================== */
function AcornEmblemIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      className="launcher-svg-icon"
      width={size}
      height={size}
      viewBox="0 0 20 20"
      aria-hidden="true"
    >
      <path d="M9.5 2.5C10.8 2.2 12 2.8 12.2 4H8.6C8.6 3.1 9 2.7 9.5 2.5Z" fill="#6b3e1f" stroke="#3b2116" strokeWidth="1.2" />
      <path d="M3.5 8.5C3.8 5.2 6.5 3.8 10 3.8C13.5 3.8 16.2 5.2 16.5 8.5C16.5 9.2 15.8 9.6 15 9.6H5C4.2 9.6 3.5 9.2 3.5 8.5Z" fill="#9c5c30" stroke="#3b2116" strokeWidth="1.3" />
      <path d="M5.5 6.4L7.4 8.2M9.2 5.4L11.4 8.2M13.2 5.8L14.8 7.8" stroke="#6b3b1e" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M5.2 9.6H14.8V12.5C14.8 15.5 12.8 17.5 10 17.5C7.2 17.5 5.2 15.5 5.2 12.5V9.6Z" fill="#fff8eb" stroke="#3b2116" strokeWidth="1.3" />
      <circle cx="8" cy="12.6" r="1.15" fill="#3b2116" />
      <circle cx="12" cy="12.6" r="1.15" fill="#3b2116" />
      <circle cx="7.65" cy="12.2" r="0.4" fill="#ffffff" />
      <circle cx="11.65" cy="12.2" r="0.4" fill="#ffffff" />
      <ellipse cx="6.7" cy="14" rx="0.9" ry="0.55" fill="#f29b9b" />
      <ellipse cx="13.3" cy="14" rx="0.9" ry="0.55" fill="#f29b9b" />
    </svg>
  );
}

function PetWindowIcon({ size = 15 }: { size?: number }) {
  return (
    <svg className="launcher-svg-icon" width={size} height={size} viewBox="0 0 18 18" aria-hidden="true">
      <rect x="2" y="3" width="14" height="12" rx="2.5" fill="#fdf4df" stroke="#3b2116" strokeWidth="1.4" />
      <path d="M2 6.5H16" stroke="#3b2116" strokeWidth="1.3" />
      <circle cx="4.8" cy="4.8" r="0.8" fill="#d45d5d" />
      <circle cx="7.4" cy="4.8" r="0.8" fill="#e6ba62" />
      <circle cx="9" cy="11.2" r="2.6" fill="#9c5c30" stroke="#3b2116" strokeWidth="1.1" />
      <circle cx="9" cy="12.2" r="1.7" fill="#fff8eb" />
    </svg>
  );
}

function CottageIcon({ size = 15 }: { size?: number }) {
  return (
    <svg className="launcher-svg-icon" width={size} height={size} viewBox="0 0 18 18" aria-hidden="true">
      <path d="M2.2 9.2L9 3.2L15.8 9.2H14.2V15.2H3.8V9.2H2.2Z" fill="#fdf4df" stroke="#3b2116" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M1.8 9.4L9 3L16.2 9.4H13.8L9 5.2L4.2 9.4H1.8Z" fill="#c7643e" stroke="#3b2116" strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="7.3" y="10.4" width="3.4" height="4.8" rx="1" fill="#9c5c30" stroke="#3b2116" strokeWidth="1.1" />
    </svg>
  );
}

function SplitViewIcon({ size = 15 }: { size?: number }) {
  return (
    <svg className="launcher-svg-icon" width={size} height={size} viewBox="0 0 18 18" aria-hidden="true">
      <rect x="2" y="3" width="14" height="12" rx="2.2" fill="#fdf4df" stroke="#3b2116" strokeWidth="1.4" />
      <rect x="10.8" y="3" width="5.2" height="12" rx="1.2" fill="#e8cda0" stroke="#3b2116" strokeWidth="1.4" />
      <path d="M4.5 7.2H8.5M4.5 10.5H8.5" stroke="#6ea352" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function PopOutIcon({ size = 12 }: { size?: number }) {
  return (
    <svg className="launcher-svg-icon" width={size} height={size} viewBox="0 0 14 14" aria-hidden="true">
      <path d="M5.5 2.5H2.8C2.1 2.5 1.8 2.9 1.8 3.5V11.2C1.8 11.8 2.1 12.2 2.8 12.2H10.5C11.1 12.2 11.5 11.8 11.5 11.2V8.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M8.2 2H12V5.8M11.8 2.2L6.6 7.4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MonitorIcon({ size = 20 }: { size?: number }) {
  return (
    <svg className="launcher-svg-icon" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <rect x="2.5" y="3" width="15" height="10.5" rx="1.8" fill="#89c4eb" stroke="#3b2116" strokeWidth="1.4" />
      <path d="M7.5 16.5H12.5M10 13.5V16.5" stroke="#3b2116" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function FolderIcon({ size = 20 }: { size?: number }) {
  return (
    <svg className="launcher-svg-icon" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <path d="M2.5 5.5C2.5 4.7 3.1 4 3.9 4H7.6L9.2 5.8H16.1C16.9 5.8 17.5 6.4 17.5 7.2V14.8C17.5 15.6 16.9 16.2 16.1 16.2H3.9C3.1 16.2 2.5 15.6 2.5 14.8V5.5Z" fill="#e6ba62" stroke="#3b2116" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

function StartGridIcon({ size = 14 }: { size?: number }) {
  return (
    <svg className="launcher-svg-icon" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <rect x="2" y="2" width="5.2" height="5.2" rx="1" fill="#7fc4ed" />
      <rect x="8.8" y="2" width="5.2" height="5.2" rx="1" fill="#7fc4ed" />
      <rect x="2" y="8.8" width="5.2" height="5.2" rx="1" fill="#5aa8de" />
      <rect x="8.8" y="8.8" width="5.2" height="5.2" rx="1" fill="#5aa8de" />
    </svg>
  );
}

function GlobeIcon({ size = 15 }: { size?: number }) {
  return (
    <svg className="launcher-svg-icon" width={size} height={size} viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="6.5" fill="#6fb4e6" stroke="#3b2116" strokeWidth="1.3" />
      <ellipse cx="9" cy="9" rx="3.2" ry="6.5" fill="none" stroke="#fdf4df" strokeWidth="1.1" />
      <path d="M3 9H15" stroke="#fdf4df" strokeWidth="1.1" />
    </svg>
  );
}

function ClickThroughIcon({ active, size = 13 }: { active: boolean; size?: number }) {
  return (
    <svg className="launcher-svg-icon" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <circle
        cx="8"
        cy="8"
        r="5.5"
        fill={active ? '#e6ba62' : 'none'}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray={active ? '2.2 1.8' : undefined}
      />
      <circle cx="8" cy="8" r="2" fill={active ? '#3b2116' : 'currentColor'} />
    </svg>
  );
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
        width: 250,
        height: 270,
        transform: `translate(calc(-50% + ${petOffset.x}px), ${petOffset.y}px)`,
      }
    : {
        right: 96,
        bottom: 68,
        width: 250,
        height: 270,
        transform: `translate(${petOffset.x}px, ${petOffset.y}px)`,
      };

  return (
    <div ref={stageRef} className={`mock-desktop wp-${wallpaper}`}>
      {!compact && (
        <div className="mock-desktop-icons" aria-hidden="true">
          <div className="mock-icon">
            <div className="mock-icon-glyph">
              <MonitorIcon />
            </div>
            <span>此电脑</span>
          </div>
          <div className="mock-icon">
            <div className="mock-icon-glyph">
              <FolderIcon />
            </div>
            <span>工作文档</span>
          </div>
          <div className="mock-icon">
            <div className="mock-icon-glyph">
              <img
                src="/assets/pet/portrait-boy.png"
                alt=""
                className="launcher-svg-icon"
                width={26}
                height={26}
              />
            </div>
            <span>Critter</span>
          </div>
        </div>
      )}

      {!compact && (
        <div className="mock-desktop-note">
          <strong>
            <AcornEmblemIcon size={16} />
            <span>透明桌面宠预览（模拟 Windows 桌面）</span>
          </strong>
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
          title="透明棋盘格底纹，验证抠图边缘"
        >
          透明格
        </button>
        <button
          type="button"
          className={`mock-wp-btn ${showBounds ? 'active' : ''}`}
          onClick={() => setShowBounds((v) => !v)}
          title="显示 250×270 Tauri 透明小窗边界"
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
            <StartGridIcon />
          </div>
          {!compact && (
            <>
              <div className="mock-taskbar-pill" title="文件资源管理器">
                <FolderIcon size={16} />
              </div>
              <div className="mock-taskbar-pill" title="浏览器">
                <GlobeIcon size={16} />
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
            <img
              src="/assets/pet/portrait-boy.png"
              alt=""
              className="launcher-svg-icon"
              width={16}
              height={16}
            />
            <span>{petHidden ? '显示桌宠' : '桌宠中'}</span>
          </button>
          <button
            type="button"
            className={`mock-tray-btn ${clickThrough ? 'active' : ''}`}
            onClick={onToggleClickThrough}
            title="切换点击穿透（勿扰模式）"
          >
            <ClickThroughIcon active={clickThrough} />
            <span>{clickThrough ? '穿透:开' : '穿透:关'}</span>
          </button>
          {!compact && (
            <button
              type="button"
              className="mock-tray-btn"
              onClick={onOpenHomestead}
              title="打开独立田园农庄大窗"
            >
              <CottageIcon size={14} />
              <span>田园</span>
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
            <img
              src="/assets/pet/portrait-boy.png"
              alt=""
              className="launcher-portrait-img"
            />
          </div>
          <div className="launcher-title-wrap">
            <div className="launcher-title">Critter · 橡果小精灵</div>
            <div className="launcher-subtitle">田园像素桌面宠 &amp; 漫游农庄</div>
          </div>
        </div>

        <nav className="launcher-tabs" aria-label="视图模式切换">
          <button
            type="button"
            className={`launcher-tab ${view === 'pet' ? 'active' : ''}`}
            onClick={() => setView('pet')}
          >
            <PetWindowIcon />
            <span>桌面宠预览</span>
          </button>
          <button
            type="button"
            className={`launcher-tab ${view === 'homestead' ? 'active' : ''}`}
            onClick={() => setView('homestead')}
          >
            <CottageIcon />
            <span>田园农庄</span>
          </button>
          <button
            type="button"
            className={`launcher-tab ${view === 'split' ? 'active' : ''}`}
            onClick={() => setView('split')}
          >
            <SplitViewIcon />
            <span>双窗同屏</span>
          </button>
        </nav>

        <div className="launcher-actions">
          <a className="launcher-chip-btn" href="?window=pet" target="_blank" rel="noreferrer">
            <PopOutIcon />
            <span>独立小窗</span>
          </a>
          <a
            className="launcher-chip-btn"
            href="?window=homestead"
            target="_blank"
            rel="noreferrer"
          >
            <PopOutIcon />
            <span>独立大窗</span>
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
