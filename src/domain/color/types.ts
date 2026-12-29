export type BeadFinish = 'solid' | 'translucent' | 'neon' | 'pearl' | 'glow';

export const BEAD_FINISH_LABELS: Record<BeadFinish, string> = {
  solid: 'Sólido',
  translucent: 'Translúcido',
  neon: 'Fluorescente',
  pearl: 'Perlado',
  glow: 'Brilla en la oscuridad',
};

export interface BeadColor {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly hex: string;
  readonly symbol: string;
  readonly finish: BeadFinish;
}

export type BrandId = 'hama-midi' | 'ikea-pyssla' | 'perler' | 'custom';

export interface ColorPalette {
  readonly id: string;
  readonly name: string;
  readonly brand: BrandId;
  readonly description: string;
  readonly colors: readonly BeadColor[];
  readonly isCustom?: boolean;
}

export interface InventoryPreset {
  readonly id: string;
  readonly paletteId: string;
  readonly name: string;
  readonly description: string;
  readonly colorIds: readonly string[];
}
