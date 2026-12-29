import { create } from 'zustand';
import { createBoard, type BeadSize, type BoardConfig, type BoardSpec } from '../domain/boards';
import { DEFAULT_COLOR_ID } from '../domain/color';
import {
  adaptDrawingToBoard,
  centerBeadsOnBoard,
  expandPinIdsWithSymmetry,
  flipBeadsOnBoard,
  floodFillPinIds,
  getShapePinIds,
  getSymmetryPins,
  rotateBeadsOnBoard,
  shiftBeadsOnBoard,
  type BeadMap,
  type BoardBaseTheme,
  type DrawingTool,
  type SymmetryMode,
  type ViewMode,
} from '../domain/drawing';

const MAX_HISTORY_STEPS = 100;
const BOARD_THEME_STORAGE_KEY = 'perla-pixel:board-theme';

function loadPersistedBoardTheme(): BoardBaseTheme {
  try {
    const raw = window.localStorage.getItem(BOARD_THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'neutral' || raw === 'dark' || raw === 'wood') {
      return raw;
    }
  } catch {
    // Ignore storage errors (SSR/tests/private mode)
  }
  return 'light';
}

function savePersistedBoardTheme(theme: BoardBaseTheme): void {
  try {
    window.localStorage.setItem(BOARD_THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

function beadMapsEqual(a: BeadMap, b: BeadMap): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

function applyPinChanges(
  beads: BeadMap,
  pinIds: readonly string[],
  colorId: string | null,
): BeadMap {
  let changed = false;
  const next: Record<string, string> = { ...beads };

  for (const id of pinIds) {
    if (colorId === null) {
      if (id in next) {
        delete next[id];
        changed = true;
      }
    } else if (next[id] !== colorId) {
      next[id] = colorId;
      changed = true;
    }
  }

  return changed ? next : beads;
}

function pushPast(past: readonly BeadMap[], snapshot: BeadMap): BeadMap[] {
  const next = [...past, snapshot];
  if (next.length > MAX_HISTORY_STEPS) {
    return next.slice(next.length - MAX_HISTORY_STEPS);
  }
  return next;
}

export interface EditorState {
  boardConfig: BoardConfig;
  board: BoardSpec;
  beadSize: BeadSize;
  beads: BeadMap;
  tool: DrawingTool;
  shapeFilled: boolean;
  symmetry: SymmetryMode;
  viewMode: ViewMode;
  boardTheme: BoardBaseTheme;
  showSymbols: boolean;
  showGuides: boolean;
  highlightDisconnected: boolean;
  activeColorId: string;
  past: BeadMap[];
  future: BeadMap[];
  _strokeBase: BeadMap | null;

  setTool: (tool: DrawingTool) => void;
  setShapeFilled: (filled: boolean) => void;
  setSymmetry: (symmetry: SymmetryMode) => void;
  setViewMode: (viewMode: ViewMode) => void;
  setBoardTheme: (boardTheme: BoardBaseTheme) => void;
  setShowSymbols: (show: boolean) => void;
  setShowGuides: (show: boolean) => void;
  setHighlightDisconnected: (highlight: boolean) => void;
  setActiveColor: (colorId: string) => void;
  setBeadSize: (beadSize: BeadSize) => void;

  beginStroke: () => void;
  paintPins: (pinIds: readonly string[], colorId: string | null) => void;
  previewMoveDesign: (dx: number, dy: number) => void;
  endStroke: () => void;
  cancelStroke: () => void;
  nudgeDesign: (dx: number, dy: number) => void;
  centerDesign: () => void;
  flipDesign: (axis: 'horizontal' | 'vertical') => void;
  rotateDesign90: () => void;
  replaceColor: (fromColorId: string, toColorId: string) => void;
  stampBeads: (newBeads: BeadMap, mode?: 'merge' | 'replace') => void;

  applyFill: (startPinId: string) => void;
  applyShape: (
    startPinId: string,
    endPinId: string,
    shape: 'line' | 'rectangle' | 'circle',
  ) => void;
  pickColor: (pinId: string) => boolean;

  undo: () => void;
  redo: () => void;
  clearBoard: () => void;
  loadBeads: (nextBeads: BeadMap) => void;
  loadProject: (params: { boardConfig: BoardConfig; beadSize: BeadSize; beads: BeadMap }) => void;
  remapBeads: (nextBeads: BeadMap) => void;
  changeBoard: (config: BoardConfig, mode?: 'clear' | 'adapt') => void;
  resetEditor: () => void;
}

const DEFAULT_BOARD_CONFIG: BoardConfig = { kind: 'square-large' };

function createInitialState() {
  const board = createBoard(DEFAULT_BOARD_CONFIG);
  return {
    boardConfig: board.config,
    board,
    beadSize: 'midi' as BeadSize,
    beads: {} as BeadMap,
    tool: 'pencil' as DrawingTool,
    shapeFilled: false,
    symmetry: 'none' as SymmetryMode,
    viewMode: 'realistic' as ViewMode,
    boardTheme: loadPersistedBoardTheme(),
    showSymbols: false,
    showGuides: false,
    highlightDisconnected: false,
    activeColorId: DEFAULT_COLOR_ID,
    past: [] as BeadMap[],
    future: [] as BeadMap[],
    _strokeBase: null as BeadMap | null,
  };
}

export const useEditorStore = create<EditorState>((set, get) => ({
  ...createInitialState(),

  setTool: (tool) => set({ tool }),
  setShapeFilled: (shapeFilled) => set({ shapeFilled }),
  setSymmetry: (symmetry) => set({ symmetry }),
  setViewMode: (viewMode) => set({ viewMode }),
  setBoardTheme: (boardTheme) => {
    savePersistedBoardTheme(boardTheme);
    set({ boardTheme });
  },
  setShowSymbols: (showSymbols) => set({ showSymbols }),
  setShowGuides: (showGuides) => set({ showGuides }),
  setHighlightDisconnected: (highlightDisconnected) => set({ highlightDisconnected }),
  setActiveColor: (activeColorId) => set({ activeColorId }),
  setBeadSize: (beadSize) => set({ beadSize }),

  beginStroke: () => {
    const state = get();
    if (state._strokeBase === null) {
      set({ _strokeBase: state.beads });
    }
  },

  paintPins: (pinIds, colorId) => {
    const state = get();
    const targets = expandPinIdsWithSymmetry(state.board, pinIds, state.symmetry);
    if (targets.length === 0) return;

    const nextBeads = applyPinChanges(state.beads, targets, colorId);
    if (nextBeads === state.beads) return;

    if (state._strokeBase !== null) {
      set({ beads: nextBeads });
    } else {
      set({
        beads: nextBeads,
        past: pushPast(state.past, state.beads),
        future: [],
      });
    }
  },

  endStroke: () => {
    const state = get();
    if (state._strokeBase === null) return;
    if (beadMapsEqual(state._strokeBase, state.beads)) {
      set({ _strokeBase: null });
      return;
    }
    set({
      past: pushPast(state.past, state._strokeBase),
      future: [],
      _strokeBase: null,
    });
  },

  cancelStroke: () => {
    const state = get();
    if (state._strokeBase === null) return;
    set({
      beads: state._strokeBase,
      _strokeBase: null,
    });
  },

  previewMoveDesign: (dx, dy) => {
    const state = get();
    const base = state._strokeBase ?? state.beads;
    const shifted = shiftBeadsOnBoard(state.board, base, dx, dy);
    if (!beadMapsEqual(state.beads, shifted)) {
      set({ beads: shifted });
    }
  },

  nudgeDesign: (dx, dy) => {
    const state = get();
    if (Object.keys(state.beads).length === 0) return;
    const shifted = shiftBeadsOnBoard(state.board, state.beads, dx, dy);
    if (beadMapsEqual(state.beads, shifted)) return;
    set({
      beads: shifted,
      past: pushPast(state.past, state.beads),
      future: [],
      _strokeBase: null,
    });
  },

  centerDesign: () => {
    const state = get();
    if (Object.keys(state.beads).length === 0) return;
    const centered = centerBeadsOnBoard(state.board, state.beads);
    if (beadMapsEqual(state.beads, centered)) return;
    set({
      beads: centered,
      past: pushPast(state.past, state.beads),
      future: [],
      _strokeBase: null,
    });
  },

  flipDesign: (axis) => {
    const state = get();
    if (Object.keys(state.beads).length === 0) return;
    const flipped = flipBeadsOnBoard(state.board, state.beads, axis);
    if (beadMapsEqual(state.beads, flipped)) return;
    set({
      beads: flipped,
      past: pushPast(state.past, state.beads),
      future: [],
      _strokeBase: null,
    });
  },

  rotateDesign90: () => {
    const state = get();
    if (Object.keys(state.beads).length === 0) return;
    const rotated = rotateBeadsOnBoard(state.board, state.beads, 'cw');
    if (beadMapsEqual(state.beads, rotated)) return;
    set({
      beads: rotated,
      past: pushPast(state.past, state.beads),
      future: [],
      _strokeBase: null,
    });
  },

  replaceColor: (fromColorId, toColorId) => {
    if (fromColorId === toColorId) return;
    const state = get();
    let changed = false;
    const next: Record<string, string> = {};
    for (const [pinId, colorId] of Object.entries(state.beads)) {
      if (colorId === fromColorId) {
        next[pinId] = toColorId;
        changed = true;
      } else {
        next[pinId] = colorId;
      }
    }
    if (!changed) return;
    set({
      beads: next,
      past: pushPast(state.past, state.beads),
      future: [],
      _strokeBase: null,
    });
  },

  stampBeads: (newBeads, mode = 'merge') => {
    const state = get();
    const next = mode === 'replace' ? { ...newBeads } : { ...state.beads, ...newBeads };
    if (beadMapsEqual(state.beads, next)) return;
    set({
      beads: next,
      past: pushPast(state.past, state.beads),
      future: [],
      _strokeBase: null,
    });
  },

  applyFill: (startPinId) => {
    const state = get();
    const startPin = state.board.pinById.get(startPinId);
    if (!startPin) return;

    const seedPins = getSymmetryPins(state.board, startPin, state.symmetry);
    let workingBeads = state.beads;
    for (const seed of seedPins) {
      const fillIds = floodFillPinIds(state.board, workingBeads, seed.id, state.activeColorId);
      if (fillIds.length > 0) {
        workingBeads = applyPinChanges(workingBeads, fillIds, state.activeColorId);
      }
    }

    if (workingBeads === state.beads) return;

    set({
      beads: workingBeads,
      past: pushPast(state.past, state.beads),
      future: [],
      _strokeBase: null,
    });
  },

  applyShape: (startPinId, endPinId, shape) => {
    const state = get();
    const startPin = state.board.pinById.get(startPinId);
    const endPin = state.board.pinById.get(endPinId);
    if (!startPin || !endPin) return;

    const rawIds = getShapePinIds(state.board, startPin, endPin, shape, state.shapeFilled);
    const targets = expandPinIdsWithSymmetry(state.board, rawIds, state.symmetry);
    const nextBeads = applyPinChanges(state.beads, targets, state.activeColorId);
    if (nextBeads === state.beads) return;

    set({
      beads: nextBeads,
      past: pushPast(state.past, state.beads),
      future: [],
      _strokeBase: null,
    });
  },

  pickColor: (pinId) => {
    const colorId = get().beads[pinId];
    if (!colorId) return false;
    set({ activeColorId: colorId });
    return true;
  },

  undo: () => {
    const state = get();
    if (state.past.length === 0) return;
    const previous = state.past[state.past.length - 1];
    set({
      beads: previous,
      past: state.past.slice(0, -1),
      future: [state.beads, ...state.future],
      _strokeBase: null,
    });
  },

  redo: () => {
    const state = get();
    if (state.future.length === 0) return;
    const [next, ...rest] = state.future;
    set({
      beads: next,
      past: pushPast(state.past, state.beads),
      future: rest,
      _strokeBase: null,
    });
  },

  clearBoard: () => {
    const state = get();
    if (Object.keys(state.beads).length === 0) return;
    set({
      beads: {},
      past: pushPast(state.past, state.beads),
      future: [],
      highlightDisconnected: false,
      _strokeBase: null,
    });
  },

  loadBeads: (nextBeads) => {
    const state = get();
    if (beadMapsEqual(state.beads, nextBeads)) return;
    set({
      beads: nextBeads,
      past: pushPast(state.past, state.beads),
      future: [],
      _strokeBase: null,
    });
  },

  loadProject: ({ boardConfig, beadSize, beads }) => {
    const nextBoard = createBoard(boardConfig);
    set({
      boardConfig: nextBoard.config,
      board: nextBoard,
      beadSize,
      beads,
      past: [],
      future: [],
      _strokeBase: null,
    });
  },

  remapBeads: (nextBeads) => {
    const state = get();
    if (beadMapsEqual(state.beads, nextBeads)) return;
    set({
      beads: nextBeads,
      past: pushPast(state.past, state.beads),
      future: [],
      _strokeBase: null,
    });
  },

  changeBoard: (config, mode = 'clear') => {
    const state = get();
    const nextBoard = createBoard(config);
    const nextBeads =
      mode === 'adapt' ? adaptDrawingToBoard(state.board, state.beads, nextBoard) : {};
    set({
      boardConfig: nextBoard.config,
      board: nextBoard,
      beads: nextBeads,
      past: [],
      future: [],
      _strokeBase: null,
    });
  },

  resetEditor: () => set(createInitialState()),
}));
