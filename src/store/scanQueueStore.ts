import { create } from 'zustand';
import { CropMode, InstaxFormatId } from '../constants/instaxFormats';
import { Quad, getDefaultQuad } from '../engine/homography';
import { DEFAULT_ENHANCE_PARAMS, EnhanceParams } from '../engine/webglRenderer';
import type { DetectorEngineMode } from '../workers/detector.worker';

export type AppScreen = 'camera' | 'corners' | 'enhance' | 'queue' | 'gallery' | 'stats';

export interface ScannedItem {
  id: string;
  createdAt: number;
  sourceUrl: string;
  sourceWidth: number;
  sourceHeight: number;
  quad: Quad;
  formatId: InstaxFormatId;
  cropMode: CropMode;
  enhance: EnhanceParams;
  detectDebug?: string;
  /** Final rendered JPEG blob URL for session queue & batch export */
  outputBlob?: Blob;
  outputUrl?: string;
}

interface ScanStoreState {
  screen: AppScreen;
  engineReady: boolean;
  engineMode: DetectorEngineMode;
  engineMessage: string;
  offlineReady: boolean;

  /** Items currently being processed or completed in this session */
  items: ScannedItem[];
  activeItemId: string | null;

  setScreen: (screen: AppScreen) => void;
  setEngineStatus: (ready: boolean, mode: DetectorEngineMode, message: string) => void;
  setOfflineReady: (ready: boolean) => void;

  addItem: (item: Omit<ScannedItem, 'id' | 'createdAt'>, activate?: boolean) => string;
  selectItem: (id: string, targetScreen?: AppScreen) => void;
  updateActiveQuad: (quad: Quad) => void;
  updateActiveFormat: (formatId: InstaxFormatId) => void;
  updateActiveCropMode: (cropMode: CropMode) => void;
  updateActiveEnhance: (patch: Partial<EnhanceParams>) => void;
  setItemOutput: (id: string, blob: Blob) => void;
  removeItem: (id: string) => void;
  clearQueue: () => void;
}

export const useScanStore = create<ScanStoreState>((set, get) => ({
  screen: 'camera',
  engineReady: false,
  engineMode: 'fallback',
  engineMessage: '正在載入偵測引擎...',
  offlineReady: false,

  items: [],
  activeItemId: null,

  setScreen: (screen) => set({ screen }),
  setEngineStatus: (engineReady, engineMode, engineMessage) =>
    set({ engineReady, engineMode, engineMessage }),
  setOfflineReady: (offlineReady) => set({ offlineReady }),

  addItem: (partial, activate = true) => {
    const id = `cheki-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newItem: ScannedItem = {
      ...partial,
      id,
      createdAt: Date.now(),
      quad: partial.quad ?? getDefaultQuad(),
      enhance: partial.enhance ?? { ...DEFAULT_ENHANCE_PARAMS },
    };
    set((state) => ({
      items: [...state.items, newItem],
      activeItemId: activate ? id : state.activeItemId,
    }));
    return id;
  },

  selectItem: (id, targetScreen) =>
    set((state) => ({
      activeItemId: id,
      screen: targetScreen ?? state.screen,
    })),

  updateActiveQuad: (quad) =>
    set((state) => ({
      items: state.items.map((it) =>
        it.id === state.activeItemId ? { ...it, quad } : it
      ),
    })),

  updateActiveFormat: (formatId) =>
    set((state) => ({
      items: state.items.map((it) =>
        it.id === state.activeItemId ? { ...it, formatId } : it
      ),
    })),

  updateActiveCropMode: (cropMode) =>
    set((state) => ({
      items: state.items.map((it) =>
        it.id === state.activeItemId ? { ...it, cropMode } : it
      ),
    })),

  updateActiveEnhance: (patch) =>
    set((state) => ({
      items: state.items.map((it) =>
        it.id === state.activeItemId
          ? { ...it, enhance: { ...it.enhance, ...patch } }
          : it
      ),
    })),

  setItemOutput: (id, blob) => {
    const prev = get().items.find((it) => it.id === id);
    if (prev?.outputUrl) URL.revokeObjectURL(prev.outputUrl);
    const outputUrl = URL.createObjectURL(blob);
    set((state) => ({
      items: state.items.map((it) =>
        it.id === id ? { ...it, outputBlob: blob, outputUrl } : it
      ),
    }));
  },

  removeItem: (id) => {
    const items = get().items;
    const target = items.find((it) => it.id === id);
    if (target) {
      // Only revoke sourceUrl if no other sibling Cheki from the same multi-card photo shares it
      const sharedSource = items.some((it) => it.id !== id && it.sourceUrl === target.sourceUrl);
      if (!sharedSource) {
        URL.revokeObjectURL(target.sourceUrl);
      }
      if (target.outputUrl) URL.revokeObjectURL(target.outputUrl);
    }
    set((state) => {
      const remaining = state.items.filter((it) => it.id !== id);
      const nextActive =
        state.activeItemId === id ? (remaining[0]?.id ?? null) : state.activeItemId;
      return {
        items: remaining,
        activeItemId: nextActive,
        screen: remaining.length === 0 ? 'camera' : state.screen,
      };
    });
  },

  clearQueue: () => {
    for (const item of get().items) {
      URL.revokeObjectURL(item.sourceUrl);
      if (item.outputUrl) URL.revokeObjectURL(item.outputUrl);
    }
    set({ items: [], activeItemId: null, screen: 'camera' });
  },
}));
