import { create } from 'zustand';
import { CropMode, InstaxFormatId } from '../constants/instaxFormats';
import { chekiDb } from '../db/chekiDb';
import { Quad, getDefaultQuad } from '../engine/homography';
import { DEFAULT_ENHANCE_PARAMS, EnhanceParams } from '../engine/webglRenderer';
import type { DetectorEngineMode } from '../workers/detector.worker';

export type AppScreen =
  | 'onboarding'
  | 'gallery'
  | 'events'
  | 'scan'
  | 'camera'
  | 'corners'
  | 'enhance'
  | 'queue'
  | 'memories'
  | 'me';

export interface ScannedItem {
  id: string;
  createdAt: number;
  sourceUrl: string;
  sourceBlob?: Blob;
  sourceWidth: number;
  sourceHeight: number;
  quad: Quad;
  formatId: InstaxFormatId;
  cropMode: CropMode;
  enhance: EnhanceParams;
  detectDebug?: string;
  outputBlob?: Blob;
  outputUrl?: string;
}

interface ScanStoreState {
  screen: AppScreen;
  engineReady: boolean;
  engineMode: DetectorEngineMode;
  engineMessage: string;
  offlineReady: boolean;
  queueHydrated: boolean;

  items: ScannedItem[];
  activeItemId: string | null;
  /** When set, scanning/adding a photo fills this exact pending_photo record instead of creating a new one */
  fillPendingId: string | null;
  /** When set, EnhancePanel/CornerOverlay is re-editing an existing saved Cheki photo in Collection */
  editingGalleryTarget: { recordId: string; side: 'front' | 'back' } | null;
  /** Where CornerOverlay's back button should return ('camera', 'queue', or 'enhance') */
  cornerBackScreen: 'camera' | 'queue' | 'enhance';
  /** Optional target YYYY-MM when jumping from Gallery -> Events Calendar */
  calendarJumpMonth: { year: number; month: number } | null;

  setScreen: (screen: AppScreen) => void;
  setFillPendingId: (id: string | null) => void;
  setEditingGalleryTarget: (target: { recordId: string; side: 'front' | 'back' } | null) => void;
  setCornerBackScreen: (s: 'camera' | 'queue' | 'enhance') => void;
  setCalendarJumpMonth: (m: { year: number; month: number } | null) => void;
  setEngineStatus: (ready: boolean, mode: DetectorEngineMode, message: string) => void;
  setOfflineReady: (ready: boolean) => void;
  hydrateQueue: () => Promise<void>;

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

function persistDraft(item: ScannedItem) {
  if (!item.sourceBlob) return;
  void chekiDb.queueDrafts
    .put({
      id: item.id,
      createdAt: item.createdAt,
      sourceWidth: item.sourceWidth,
      sourceHeight: item.sourceHeight,
      formatId: item.formatId,
      cropMode: item.cropMode,
      quadJson: JSON.stringify(item.quad),
      enhanceJson: JSON.stringify(item.enhance),
      sourceBlob: item.sourceBlob,
      outputBlob: item.outputBlob,
    })
    .catch(() => {
      // ignore IndexedDB quota errors on draft
    });
}

export const useScanStore = create<ScanStoreState>((set, get) => ({
  screen: 'gallery',
  engineReady: false,
  engineMode: 'fallback',
  engineMessage: '',
  offlineReady: false,
  queueHydrated: false,

  items: [],
  activeItemId: null,
  fillPendingId: null,
  editingGalleryTarget: null,
  cornerBackScreen: 'camera',
  calendarJumpMonth: null,

  setScreen: (screen) => set({ screen }),
  setFillPendingId: (fillPendingId) => set({ fillPendingId }),
  setEditingGalleryTarget: (editingGalleryTarget) => set({ editingGalleryTarget }),
  setCornerBackScreen: (cornerBackScreen) => set({ cornerBackScreen }),
  setCalendarJumpMonth: (calendarJumpMonth) => set({ calendarJumpMonth }),
  setEngineStatus: (engineReady, engineMode, engineMessage) =>
    set({ engineReady, engineMode, engineMessage }),
  setOfflineReady: (offlineReady) => set({ offlineReady }),

  hydrateQueue: async () => {
    if (get().queueHydrated) return;
    try {
      const rows = await chekiDb.queueDrafts.orderBy('createdAt').toArray();
      const restored: ScannedItem[] = rows.map((r) => ({
        id: r.id,
        createdAt: r.createdAt,
        sourceBlob: r.sourceBlob,
        sourceUrl: URL.createObjectURL(r.sourceBlob),
        sourceWidth: r.sourceWidth,
        sourceHeight: r.sourceHeight,
        formatId: r.formatId,
        cropMode: r.cropMode,
        quad: JSON.parse(r.quadJson) as Quad,
        enhance: JSON.parse(r.enhanceJson) as EnhanceParams,
        outputBlob: r.outputBlob,
        outputUrl: r.outputBlob ? URL.createObjectURL(r.outputBlob) : undefined,
      }));
      set((state) => ({
        queueHydrated: true,
        items: state.items.length > 0 ? state.items : restored,
        activeItemId: state.activeItemId ?? restored[0]?.id ?? null,
      }));
    } catch {
      set({ queueHydrated: true });
    }
  },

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
    persistDraft(newItem);
    return id;
  },

  selectItem: (id, targetScreen) =>
    set((state) => ({
      activeItemId: id,
      screen: targetScreen ?? state.screen,
      // When jumping from Queue -> Corners, remember to return to Queue (not Camera!)
      cornerBackScreen:
        state.screen === 'queue' && targetScreen === 'corners'
          ? 'queue'
          : state.cornerBackScreen,
    })),

  updateActiveQuad: (quad) =>
    set((state) => {
      const items = state.items.map((it) => {
        if (it.id !== state.activeItemId) return it;
        const next = { ...it, quad };
        persistDraft(next);
        return next;
      });
      return { items };
    }),

  updateActiveFormat: (formatId) =>
    set((state) => {
      const items = state.items.map((it) => {
        if (it.id !== state.activeItemId) return it;
        const next = { ...it, formatId };
        persistDraft(next);
        return next;
      });
      return { items };
    }),

  updateActiveCropMode: (cropMode) =>
    set((state) => {
      const items = state.items.map((it) => {
        if (it.id !== state.activeItemId) return it;
        const next = { ...it, cropMode };
        persistDraft(next);
        return next;
      });
      return { items };
    }),

  updateActiveEnhance: (patch) =>
    set((state) => {
      const items = state.items.map((it) => {
        if (it.id !== state.activeItemId) return it;
        const next = { ...it, enhance: { ...it.enhance, ...patch } };
        persistDraft(next);
        return next;
      });
      return { items };
    }),

  setItemOutput: (id, blob) => {
    const prev = get().items.find((it) => it.id === id);
    if (prev?.outputUrl) URL.revokeObjectURL(prev.outputUrl);
    const outputUrl = URL.createObjectURL(blob);
    set((state) => {
      const items = state.items.map((it) => {
        if (it.id !== id) return it;
        const next = { ...it, outputBlob: blob, outputUrl };
        persistDraft(next);
        return next;
      });
      return { items };
    });
  },

  removeItem: (id) => {
    const items = get().items;
    const target = items.find((it) => it.id === id);
    if (target) {
      const sharedSource = items.some((it) => it.id !== id && it.sourceUrl === target.sourceUrl);
      if (!sharedSource) {
        URL.revokeObjectURL(target.sourceUrl);
      }
      if (target.outputUrl) URL.revokeObjectURL(target.outputUrl);
    }
    void chekiDb.queueDrafts.delete(id).catch(() => {});
    set((state) => {
      const remaining = state.items.filter((it) => it.id !== id);
      const nextActive =
        state.activeItemId === id ? (remaining[0]?.id ?? null) : state.activeItemId;
      return {
        items: remaining,
        activeItemId: nextActive,
        screen: remaining.length === 0 ? 'scan' : state.screen,
      };
    });
  },

  clearQueue: () => {
    for (const item of get().items) {
      URL.revokeObjectURL(item.sourceUrl);
      if (item.outputUrl) URL.revokeObjectURL(item.outputUrl);
    }
    void chekiDb.queueDrafts.clear().catch(() => {});
    set({ items: [], activeItemId: null });
  },
}));
