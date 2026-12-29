import { create } from 'zustand';
import type { BoundingBox } from '../domain/boards';

export const MIN_TRACING_SCALE = 0.1;
export const MAX_TRACING_SCALE = 20.0;
export const MIN_TRACING_OPACITY = 0.1;
export const MAX_TRACING_OPACITY = 1.0;

const TRACING_STORAGE_KEY = 'perla-pixel:tracing:v1';

function loadPersistedTracingImage(): TracingImage | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TRACING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TracingImage>;
    if (
      !parsed ||
      typeof parsed.src !== 'string' ||
      typeof parsed.label !== 'string' ||
      typeof parsed.naturalWidth !== 'number' ||
      typeof parsed.naturalHeight !== 'number' ||
      typeof parsed.centerX !== 'number' ||
      typeof parsed.centerY !== 'number' ||
      typeof parsed.baseWorldWidth !== 'number' ||
      typeof parsed.baseWorldHeight !== 'number'
    ) {
      return null;
    }
    return {
      src: parsed.src,
      label: parsed.label,
      naturalWidth: parsed.naturalWidth,
      naturalHeight: parsed.naturalHeight,
      centerX: parsed.centerX,
      centerY: parsed.centerY,
      baseWorldWidth: parsed.baseWorldWidth,
      baseWorldHeight: parsed.baseWorldHeight,
      scale: clamp(Number(parsed.scale) || 1, MIN_TRACING_SCALE, MAX_TRACING_SCALE),
      rotationDeg: normalizeRotationDeg(Number(parsed.rotationDeg) || 0),
      flipX: Boolean(parsed.flipX),
      opacity: clamp(Number(parsed.opacity) || 0.55, MIN_TRACING_OPACITY, MAX_TRACING_OPACITY),
      visible: parsed.visible !== false,
    };
  } catch {
    return null;
  }
}

function persistTracingImage(image: TracingImage | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!image) {
      window.localStorage.removeItem(TRACING_STORAGE_KEY);
    } else {
      window.localStorage.setItem(TRACING_STORAGE_KEY, JSON.stringify(image));
    }
  } catch {
    // Ignore storage quota errors for very large data URLs
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function roundTenth(value: number): number {
  const rounded = Math.round(value * 10) / 10;
  return rounded === 0 ? 0 : rounded;
}

/** Normalizes any angle in degrees into (-180, 180] with 0.1° precision. */
export function normalizeRotationDeg(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  let wrapped = ((((deg + 180) % 360) + 360) % 360) - 180;
  if (wrapped <= -180) wrapped += 360;
  return roundTenth(wrapped);
}

export interface TracingImage {
  readonly src: string;
  readonly label: string;
  readonly naturalWidth: number;
  readonly naturalHeight: number;
  /** Center X in normalized board world units (1.0 = 1 bead diameter). */
  readonly centerX: number;
  /** Center Y in normalized board world units (1.0 = 1 bead diameter). */
  readonly centerY: number;
  /** Base fitted width in bead diameters at scale = 1.0. */
  readonly baseWorldWidth: number;
  /** Base fitted height in bead diameters at scale = 1.0. */
  readonly baseWorldHeight: number;
  readonly scale: number;
  readonly rotationDeg: number;
  readonly flipX: boolean;
  readonly opacity: number;
  readonly visible: boolean;
}

export interface LoadTracingImageParams {
  readonly src: string;
  readonly label: string;
  readonly naturalWidth: number;
  readonly naturalHeight: number;
}

export function computeFittedTracingSize(
  naturalWidth: number,
  naturalHeight: number,
  bounds: BoundingBox,
): { baseWorldWidth: number; baseWorldHeight: number } {
  const safeW = Math.max(1, naturalWidth);
  const safeH = Math.max(1, naturalHeight);
  const boardW = Math.max(1, bounds.width);
  const boardH = Math.max(1, bounds.height);

  const imgAspect = safeW / safeH;
  const boardAspect = boardW / boardH;

  if (imgAspect > boardAspect) {
    return {
      baseWorldWidth: boardW,
      baseWorldHeight: boardW / imgAspect,
    };
  }
  return {
    baseWorldWidth: boardH * imgAspect,
    baseWorldHeight: boardH,
  };
}

export interface TracingState {
  image: TracingImage | null;
  isAdjusting: boolean;

  setImage: (params: LoadTracingImageParams, boardBounds: BoundingBox) => void;
  setAdjusting: (adjusting: boolean) => void;
  moveImage: (dxWorld: number, dyWorld: number) => void;
  zoomImage: (factor: number, anchorWorldX?: number, anchorWorldY?: number) => void;
  setScale: (scale: number, anchorWorldX?: number, anchorWorldY?: number) => void;
  setOpacity: (opacity: number) => void;
  setVisible: (visible: boolean) => void;
  toggleVisible: () => void;
  setRotationDeg: (deg: number, anchorWorldX?: number, anchorWorldY?: number) => void;
  rotateImage: (deltaDeg: number, anchorWorldX?: number, anchorWorldY?: number) => void;
  toggleFlipX: () => void;
  resetTransform: (boardBounds: BoundingBox) => void;
  clearImage: () => void;
}

export const useTracingStore = create<TracingState>((set, get) => ({
  image: loadPersistedTracingImage(),
  isAdjusting: false,

  setImage: (params, boardBounds) => {
    const { baseWorldWidth, baseWorldHeight } = computeFittedTracingSize(
      params.naturalWidth,
      params.naturalHeight,
      boardBounds,
    );
    const next: TracingImage = {
      src: params.src,
      label: params.label,
      naturalWidth: params.naturalWidth,
      naturalHeight: params.naturalHeight,
      centerX: boardBounds.centerX,
      centerY: boardBounds.centerY,
      baseWorldWidth,
      baseWorldHeight,
      scale: 1,
      rotationDeg: 0,
      flipX: false,
      opacity: 0.55,
      visible: true,
    };
    persistTracingImage(next);
    set({
      image: next,
      isAdjusting: true,
    });
  },

  setAdjusting: (isAdjusting) => {
    if (!get().image) {
      set({ isAdjusting: false });
      return;
    }
    set({ isAdjusting });
  },

  moveImage: (dxWorld, dyWorld) => {
    const current = get().image;
    if (!current) return;
    const next: TracingImage = {
      ...current,
      centerX: current.centerX + dxWorld,
      centerY: current.centerY + dyWorld,
    };
    persistTracingImage(next);
    set({ image: next });
  },

  zoomImage: (factor, anchorWorldX, anchorWorldY) => {
    const current = get().image;
    if (!current || !Number.isFinite(factor) || factor <= 0) return;

    const nextScale = clamp(current.scale * factor, MIN_TRACING_SCALE, MAX_TRACING_SCALE);
    if (nextScale === current.scale) return;

    let nextCenterX = current.centerX;
    let nextCenterY = current.centerY;

    if (anchorWorldX !== undefined && anchorWorldY !== undefined) {
      const ratio = nextScale / current.scale;
      nextCenterX = anchorWorldX + (current.centerX - anchorWorldX) * ratio;
      nextCenterY = anchorWorldY + (current.centerY - anchorWorldY) * ratio;
    }

    const next: TracingImage = {
      ...current,
      scale: nextScale,
      centerX: nextCenterX,
      centerY: nextCenterY,
    };
    persistTracingImage(next);
    set({ image: next });
  },

  setScale: (scale, anchorWorldX, anchorWorldY) => {
    const current = get().image;
    if (!current || !Number.isFinite(scale)) return;
    const nextScale = clamp(scale, MIN_TRACING_SCALE, MAX_TRACING_SCALE);
    if (nextScale === current.scale) return;

    let nextCenterX = current.centerX;
    let nextCenterY = current.centerY;

    if (anchorWorldX !== undefined && anchorWorldY !== undefined) {
      const ratio = nextScale / current.scale;
      nextCenterX = anchorWorldX + (current.centerX - anchorWorldX) * ratio;
      nextCenterY = anchorWorldY + (current.centerY - anchorWorldY) * ratio;
    }

    const next: TracingImage = {
      ...current,
      scale: nextScale,
      centerX: nextCenterX,
      centerY: nextCenterY,
    };
    persistTracingImage(next);
    set({ image: next });
  },

  setOpacity: (opacity) => {
    const current = get().image;
    if (!current) return;
    const next: TracingImage = {
      ...current,
      opacity: clamp(opacity, MIN_TRACING_OPACITY, MAX_TRACING_OPACITY),
    };
    persistTracingImage(next);
    set({ image: next });
  },

  setVisible: (visible) => {
    const current = get().image;
    if (!current) return;
    const next: TracingImage = { ...current, visible };
    persistTracingImage(next);
    set({ image: next });
  },

  toggleVisible: () => {
    const current = get().image;
    if (!current) return;
    const next: TracingImage = { ...current, visible: !current.visible };
    persistTracingImage(next);
    set({ image: next });
  },

  setRotationDeg: (deg, anchorWorldX, anchorWorldY) => {
    const current = get().image;
    if (!current || !Number.isFinite(deg)) return;
    const nextRotationDeg = roundTenth(clamp(deg, -180, 180));
    const deltaDeg = nextRotationDeg - current.rotationDeg;

    let nextCenterX = current.centerX;
    let nextCenterY = current.centerY;

    if (anchorWorldX !== undefined && anchorWorldY !== undefined && deltaDeg !== 0) {
      const rad = (deltaDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const dx = current.centerX - anchorWorldX;
      const dy = current.centerY - anchorWorldY;
      nextCenterX = anchorWorldX + dx * cos - dy * sin;
      nextCenterY = anchorWorldY + dx * sin + dy * cos;
    }

    const next: TracingImage = {
      ...current,
      rotationDeg: nextRotationDeg,
      centerX: nextCenterX,
      centerY: nextCenterY,
    };
    persistTracingImage(next);
    set({ image: next });
  },

  rotateImage: (deltaDeg, anchorWorldX, anchorWorldY) => {
    const current = get().image;
    if (!current || !Number.isFinite(deltaDeg) || deltaDeg === 0) return;

    const nextRotationDeg = normalizeRotationDeg(current.rotationDeg + deltaDeg);
    let nextCenterX = current.centerX;
    let nextCenterY = current.centerY;

    if (anchorWorldX !== undefined && anchorWorldY !== undefined) {
      const rad = (deltaDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const dx = current.centerX - anchorWorldX;
      const dy = current.centerY - anchorWorldY;
      nextCenterX = anchorWorldX + dx * cos - dy * sin;
      nextCenterY = anchorWorldY + dx * sin + dy * cos;
    }

    const next: TracingImage = {
      ...current,
      rotationDeg: nextRotationDeg,
      centerX: nextCenterX,
      centerY: nextCenterY,
    };
    persistTracingImage(next);
    set({ image: next });
  },

  toggleFlipX: () => {
    const current = get().image;
    if (!current) return;
    const next: TracingImage = { ...current, flipX: !current.flipX };
    persistTracingImage(next);
    set({ image: next });
  },

  resetTransform: (boardBounds) => {
    const current = get().image;
    if (!current) return;
    const { baseWorldWidth, baseWorldHeight } = computeFittedTracingSize(
      current.naturalWidth,
      current.naturalHeight,
      boardBounds,
    );
    const next: TracingImage = {
      ...current,
      centerX: boardBounds.centerX,
      centerY: boardBounds.centerY,
      baseWorldWidth,
      baseWorldHeight,
      scale: 1,
      rotationDeg: 0,
      flipX: false,
    };
    persistTracingImage(next);
    set({ image: next });
  },

  clearImage: () => {
    persistTracingImage(null);
    set({ image: null, isAdjusting: false });
  },
}));
