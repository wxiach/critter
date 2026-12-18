import type { SaveState } from '../core/types';

const STORAGE_KEY = 'critter.save.v1';
const CHANNEL_NAME = 'critter-save-sync-v1';

export const BRIDGE_EVENTS = {
  OPEN_HOMESTEAD: 'critter:open-homestead',
  HIDE_PET: 'critter:hide-pet',
  START_PET_DRAG: 'critter:start-pet-drag',
  CLICK_THROUGH: 'critter:click-through',
} as const;

type SaveListener = (state: SaveState) => void;

const localListeners = new Set<SaveListener>();
let lastSerializedSave: string | null = null;
let sharedBroadcastChannel: BroadcastChannel | null = null;
let isNotifyingLocal = false;

function safeStringify(value: unknown): string | null {
  try {
    return JSON.stringify(value);
  } catch {
    return null;
  }
}

function safeParseSave(raw: string | null): SaveState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SaveState | null;
    if (parsed && typeof parsed === 'object' && 'version' in parsed) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!sharedBroadcastChannel) {
    sharedBroadcastChannel = new BroadcastChannel(CHANNEL_NAME);
    sharedBroadcastChannel.onmessage = (event: MessageEvent<SaveState>) => {
      const incoming = event.data;
      if (!incoming || typeof incoming !== 'object') return;
      const serialized = safeStringify(incoming);
      if (serialized && serialized === lastSerializedSave) return;
      lastSerializedSave = serialized;
      notifyLocalListeners(incoming);
    };
  }
  return sharedBroadcastChannel;
}

function notifyLocalListeners(state: SaveState): void {
  if (isNotifyingLocal) return;
  isNotifyingLocal = true;
  try {
    for (const listener of localListeners) {
      try {
        listener(state);
      } catch (err) {
        console.error('[critter bridge] save subscriber threw:', err);
      }
    }
  } finally {
    isNotifyingLocal = false;
  }
}

/**
 * Returns true when running inside a Tauri v2 WebviewWindow.
 */
export function isTauriRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as Record<string, unknown>;
  return Boolean(win.__TAURI_INTERNALS__ || win.__TAURI__);
}

/**
 * Loads the persisted SaveState from Tauri app data dir (or browser localStorage).
 */
export async function loadSave(): Promise<SaveState | null> {
  if (isTauriRuntime()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const loaded = await invoke<SaveState | null>('load_save');
      if (loaded && typeof loaded === 'object') {
        lastSerializedSave = safeStringify(loaded);
        return loaded;
      }
      return null;
    } catch (err) {
      console.error('[critter bridge] load_save failed:', err);
      return null;
    }
  }

  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return null;
  }
  const raw = localStorage.getItem(STORAGE_KEY);
  const parsed = safeParseSave(raw);
  if (parsed) {
    lastSerializedSave = raw;
  }
  return parsed;
}

/**
 * Persists SaveState and broadcasts updates across windows / browser views.
 */
export async function persistSave(state: SaveState): Promise<void> {
  const serialized = safeStringify(state);
  if (serialized !== null && serialized === lastSerializedSave) {
    return;
  }
  lastSerializedSave = serialized;

  if (isTauriRuntime()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('persist_save', { state });
    } catch (err) {
      console.error('[critter bridge] persist_save failed:', err);
    }
    notifyLocalListeners(state);
    return;
  }

  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined' && serialized !== null) {
    try {
      localStorage.setItem(STORAGE_KEY, serialized);
    } catch (err) {
      console.error('[critter bridge] localStorage write failed:', err);
    }
  }

  const channel = getBroadcastChannel();
  if (channel) {
    try {
      channel.postMessage(state);
    } catch {
      // Ignore postMessage failures if channel closed during unload
    }
  }

  notifyLocalListeners(state);
}

/**
 * Subscribes to cross-window and cross-view SaveState updates.
 * Returns an unsubscribe cleanup function.
 */
export function subscribeSaveUpdates(cb: (state: SaveState) => void): () => void {
  localListeners.add(cb);

  if (isTauriRuntime()) {
    let disposed = false;
    let unlistenFn: (() => void) | null = null;

    void import('@tauri-apps/api/event')
      .then(({ listen }) =>
        listen<SaveState>('save-updated', (event) => {
          if (disposed || !event.payload) return;
          const serialized = safeStringify(event.payload);
          if (serialized && serialized === lastSerializedSave) return;
          lastSerializedSave = serialized;
          cb(event.payload);
        }),
      )
      .then((unlisten) => {
        if (disposed) {
          unlisten();
        } else {
          unlistenFn = unlisten;
        }
      })
      .catch((err) => {
        console.error('[critter bridge] listen save-updated failed:', err);
      });

    return () => {
      disposed = true;
      localListeners.delete(cb);
      if (unlistenFn) {
        unlistenFn();
        unlistenFn = null;
      }
    };
  }

  // Ensure BroadcastChannel is active in browser mode
  getBroadcastChannel();

  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    if (event.newValue === lastSerializedSave) return;
    const parsed = safeParseSave(event.newValue);
    if (!parsed) return;
    lastSerializedSave = event.newValue;
    cb(parsed);
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }

  return () => {
    localListeners.delete(cb);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

/**
 * Opens or focuses the independent Walkable Homestead window.
 */
export async function openHomesteadWindow(): Promise<void> {
  if (isTauriRuntime()) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('open_homestead_window');
    return;
  }

  if (typeof window !== 'undefined') {
    const ev = new CustomEvent(BRIDGE_EVENTS.OPEN_HOMESTEAD, { cancelable: true });
    const notHandled = window.dispatchEvent(ev);
    if (notHandled) {
      // Standalone ?window=pet tab without launcher shell — open homestead in new tab/window
      const url = new URL(window.location.href);
      url.searchParams.set('window', 'homestead');
      const opened = window.open(url.toString(), 'critter-homestead', 'width=1040,height=720');
      if (!opened) {
        window.location.href = url.toString();
      }
    }
  }
}

/**
 * Hides the Desktop Pet window (Do-Not-Disturb mode; restorable via tray).
 */
export async function hidePetWindow(): Promise<void> {
  if (isTauriRuntime()) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('hide_pet_window');
    return;
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BRIDGE_EVENTS.HIDE_PET, { cancelable: true }));
  }
}

/**
 * Initiates native OS window dragging for the transparent Desktop Pet window.
 */
export async function startPetDrag(): Promise<void> {
  if (isTauriRuntime()) {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await getCurrentWindow().startDragging();
    return;
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BRIDGE_EVENTS.START_PET_DRAG));
  }
}

/**
 * Toggles OS click-through (ignore cursor events) on the Desktop Pet window.
 */
export async function setPetClickThrough(ignore: boolean): Promise<void> {
  if (isTauriRuntime()) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('set_pet_click_through', { ignore });
    return;
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(BRIDGE_EVENTS.CLICK_THROUGH, {
        detail: { ignore },
      }),
    );
  }
}
