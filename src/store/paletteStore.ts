import { create } from 'zustand';
import {
  BUILTIN_PALETTES,
  DEFAULT_INVENTORY_PRESET_ID,
  DEFAULT_PALETTE_ID,
  INVENTORY_PRESETS,
  isValidHexColor,
  type BeadColor,
  type ColorPalette,
} from '../domain/color';

const STORAGE_KEY = 'perla-pixel:palettes:v1';

interface PersistedPaletteData {
  activePaletteId: string;
  customPalettes: ColorPalette[];
  availableColorsByPalette: Record<string, string[]>;
  onlyAvailableFilter: boolean;
}

function getDefaultAvailableByPalette(): Record<string, string[]> {
  const preset = INVENTORY_PRESETS.find((p) => p.id === DEFAULT_INVENTORY_PRESET_ID);
  if (!preset) return {};
  return { [preset.paletteId]: [...preset.colorIds] };
}

function loadPersistedData(): Partial<PersistedPaletteData> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<PersistedPaletteData>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function savePersistedData(data: PersistedPaletteData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export interface PaletteState {
  activePaletteId: string;
  customPalettes: ColorPalette[];
  availableColorsByPalette: Record<string, string[]>;
  onlyAvailableFilter: boolean;
  hoveredHighlightColorId: string | null;
  pinnedHighlightColorId: string | null;
  completedAssemblyColorIds: string[];

  setActivePalette: (paletteId: string) => void;
  setOnlyAvailableFilter: (onlyAvailable: boolean) => void;
  toggleColorAvailable: (paletteId: string, colorId: string) => void;
  applyInventoryPreset: (paletteId: string, colorIds: readonly string[]) => void;
  enableAllColors: (paletteId: string) => void;
  clearAvailableColors: (paletteId: string) => void;

  createCustomPalette: (name: string, colors: readonly BeadColor[]) => ColorPalette;
  importCustomPalette: (palette: ColorPalette) => void;
  updateCustomPalette: (paletteId: string, name: string, colors: readonly BeadColor[]) => void;
  deleteCustomPalette: (paletteId: string) => void;

  setHoveredHighlightColor: (colorId: string | null) => void;
  setPinnedHighlightColor: (colorId: string | null) => void;
  togglePinnedHighlightColor: (colorId: string) => void;
  toggleAssemblyColorCompleted: (colorId: string) => void;
  completeAndAdvanceAssembly: (
    currentColorId: string,
    orderedColorIds: readonly string[],
  ) => string | null;
  resetAssemblyProgress: () => void;
  clearHighlight: () => void;

  resetPalettes: () => void;
}

export function getAllPalettes(
  state: Pick<PaletteState, 'customPalettes'>,
): readonly ColorPalette[] {
  return [...BUILTIN_PALETTES, ...state.customPalettes];
}

export function getActivePalette(
  state: Pick<PaletteState, 'activePaletteId' | 'customPalettes'>,
): ColorPalette {
  const all = getAllPalettes(state);
  return all.find((p) => p.id === state.activePaletteId) ?? BUILTIN_PALETTES[0];
}

export function getAvailableColorIdSet(
  state: Pick<PaletteState, 'availableColorsByPalette'>,
  palette: ColorPalette,
): Set<string> {
  const stored = state.availableColorsByPalette[palette.id];
  if (!stored) {
    return new Set(palette.colors.map((c) => c.id));
  }
  const validIds = new Set(palette.colors.map((c) => c.id));
  return new Set(stored.filter((id) => validIds.has(id)));
}

export function getActiveColorMap(
  state: Pick<PaletteState, 'activePaletteId' | 'customPalettes'>,
): Map<string, BeadColor> {
  const map = new Map<string, BeadColor>();
  // Populate fallback from all palettes first so legacy/unmapped beads still have colors
  for (const palette of getAllPalettes(state)) {
    for (const color of palette.colors) {
      if (!map.has(color.id)) {
        map.set(color.id, color);
      }
    }
  }
  // Active palette takes priority
  const active = getActivePalette(state);
  for (const color of active.colors) {
    map.set(color.id, color);
  }
  return map;
}

export function getEffectiveHighlightColorId(
  state: Pick<PaletteState, 'hoveredHighlightColorId' | 'pinnedHighlightColorId'>,
): string | null {
  return state.hoveredHighlightColorId ?? state.pinnedHighlightColorId;
}

function createInitialState(useStorage: boolean) {
  const persisted = useStorage ? loadPersistedData() : {};
  const customPalettes = Array.isArray(persisted.customPalettes)
    ? persisted.customPalettes.filter(
        (p) => p && typeof p.id === 'string' && Array.isArray(p.colors),
      )
    : [];
  const availableColorsByPalette =
    persisted.availableColorsByPalette && typeof persisted.availableColorsByPalette === 'object'
      ? persisted.availableColorsByPalette
      : getDefaultAvailableByPalette();

  return {
    activePaletteId:
      typeof persisted.activePaletteId === 'string'
        ? persisted.activePaletteId
        : DEFAULT_PALETTE_ID,
    customPalettes,
    availableColorsByPalette,
    onlyAvailableFilter:
      typeof persisted.onlyAvailableFilter === 'boolean' ? persisted.onlyAvailableFilter : true,
    hoveredHighlightColorId: null as string | null,
    pinnedHighlightColorId: null as string | null,
    completedAssemblyColorIds: [] as string[],
  };
}

function persistFromState(state: PaletteState) {
  savePersistedData({
    activePaletteId: state.activePaletteId,
    customPalettes: state.customPalettes,
    availableColorsByPalette: state.availableColorsByPalette,
    onlyAvailableFilter: state.onlyAvailableFilter,
  });
}

export const usePaletteStore = create<PaletteState>((set, get) => ({
  ...createInitialState(true),

  setActivePalette: (paletteId) => {
    set({
      activePaletteId: paletteId,
      hoveredHighlightColorId: null,
      pinnedHighlightColorId: null,
      completedAssemblyColorIds: [],
    });
    persistFromState(get());
  },

  setOnlyAvailableFilter: (onlyAvailableFilter) => {
    set({ onlyAvailableFilter });
    persistFromState(get());
  },

  toggleColorAvailable: (paletteId, colorId) => {
    const state = get();
    const palette = getAllPalettes(state).find((p) => p.id === paletteId);
    if (!palette) return;

    const currentSet = getAvailableColorIdSet(state, palette);
    if (currentSet.has(colorId)) {
      currentSet.delete(colorId);
    } else {
      currentSet.add(colorId);
    }

    set({
      availableColorsByPalette: {
        ...state.availableColorsByPalette,
        [paletteId]: Array.from(currentSet),
      },
    });
    persistFromState(get());
  },

  applyInventoryPreset: (paletteId, colorIds) => {
    const state = get();
    set({
      availableColorsByPalette: {
        ...state.availableColorsByPalette,
        [paletteId]: Array.from(new Set(colorIds)),
      },
      onlyAvailableFilter: true,
    });
    persistFromState(get());
  },

  enableAllColors: (paletteId) => {
    const state = get();
    const palette = getAllPalettes(state).find((p) => p.id === paletteId);
    if (!palette) return;

    set({
      availableColorsByPalette: {
        ...state.availableColorsByPalette,
        [paletteId]: palette.colors.map((c) => c.id),
      },
    });
    persistFromState(get());
  },

  clearAvailableColors: (paletteId) => {
    const state = get();
    set({
      availableColorsByPalette: {
        ...state.availableColorsByPalette,
        [paletteId]: [],
      },
    });
    persistFromState(get());
  },

  createCustomPalette: (name, colors) => {
    const cleanName = name.trim() || 'Mi paleta';
    const validColors = colors.filter((c) => isValidHexColor(c.hex));
    const id = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const palette: ColorPalette = {
      id,
      name: cleanName,
      brand: 'custom',
      description: `Paleta personalizada (${validColors.length} colores).`,
      colors: validColors,
      isCustom: true,
    };

    const state = get();
    set({
      customPalettes: [...state.customPalettes, palette],
      availableColorsByPalette: {
        ...state.availableColorsByPalette,
        [id]: validColors.map((c) => c.id),
      },
    });
    persistFromState(get());
    return palette;
  },

  importCustomPalette: (palette) => {
    const state = get();
    const exists = state.customPalettes.some((p) => p.id === palette.id);
    const nextCustom = exists
      ? state.customPalettes.map((p) => (p.id === palette.id ? palette : p))
      : [...state.customPalettes, palette];
    set({
      customPalettes: nextCustom,
      activePaletteId: palette.id,
      availableColorsByPalette: {
        ...state.availableColorsByPalette,
        [palette.id]: palette.colors.map((c) => c.id),
      },
      hoveredHighlightColorId: null,
      pinnedHighlightColorId: null,
    });
    persistFromState(get());
  },

  updateCustomPalette: (paletteId, name, colors) => {
    const cleanName = name.trim() || 'Mi paleta';
    const validColors = colors.filter((c) => isValidHexColor(c.hex));
    const state = get();
    set({
      customPalettes: state.customPalettes.map((p) =>
        p.id === paletteId
          ? {
              ...p,
              name: cleanName,
              description: `Paleta personalizada (${validColors.length} colores).`,
              colors: validColors,
            }
          : p,
      ),
      availableColorsByPalette: {
        ...state.availableColorsByPalette,
        [paletteId]: validColors.map((c) => c.id),
      },
    });
    persistFromState(get());
  },

  deleteCustomPalette: (paletteId) => {
    const state = get();
    const nextCustom = state.customPalettes.filter((p) => p.id !== paletteId);
    const nextAvailable = { ...state.availableColorsByPalette };
    delete nextAvailable[paletteId];

    set({
      customPalettes: nextCustom,
      availableColorsByPalette: nextAvailable,
      activePaletteId:
        state.activePaletteId === paletteId ? DEFAULT_PALETTE_ID : state.activePaletteId,
    });
    persistFromState(get());
  },

  setHoveredHighlightColor: (hoveredHighlightColorId) => set({ hoveredHighlightColorId }),

  setPinnedHighlightColor: (pinnedHighlightColorId) =>
    set({ pinnedHighlightColorId, hoveredHighlightColorId: null }),

  togglePinnedHighlightColor: (colorId) =>
    set((state) => ({
      pinnedHighlightColorId: state.pinnedHighlightColorId === colorId ? null : colorId,
    })),

  toggleAssemblyColorCompleted: (colorId) =>
    set((state) => {
      const exists = state.completedAssemblyColorIds.includes(colorId);
      return {
        completedAssemblyColorIds: exists
          ? state.completedAssemblyColorIds.filter((id) => id !== colorId)
          : [...state.completedAssemblyColorIds, colorId],
      };
    }),

  completeAndAdvanceAssembly: (currentColorId, orderedColorIds) => {
    const state = get();
    const completedSet = new Set(state.completedAssemblyColorIds);
    completedSet.add(currentColorId);
    const nextCompleted = Array.from(completedSet);

    const currentIdx = orderedColorIds.indexOf(currentColorId);
    let nextPending: string | null = null;

    if (orderedColorIds.length > 0) {
      for (let offset = 1; offset <= orderedColorIds.length; offset++) {
        const candidate =
          orderedColorIds[(Math.max(0, currentIdx) + offset) % orderedColorIds.length];
        if (!completedSet.has(candidate)) {
          nextPending = candidate;
          break;
        }
      }
    }

    set({
      completedAssemblyColorIds: nextCompleted,
      pinnedHighlightColorId: nextPending,
      hoveredHighlightColorId: null,
    });
    return nextPending;
  },

  resetAssemblyProgress: () => set({ completedAssemblyColorIds: [] }),

  clearHighlight: () => set({ hoveredHighlightColorId: null, pinnedHighlightColorId: null }),

  resetPalettes: () => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore
      }
    }
    set(createInitialState(false));
  },
}));
