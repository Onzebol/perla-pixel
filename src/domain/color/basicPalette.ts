import type { BeadColor } from './types';

export type { BeadColor } from './types';

/**
 * Paleta inicial de 16 colores clásicos (compatibles con los códigos oficiales de Hama Midi).
 */
export const BASIC_PALETTE: readonly BeadColor[] = [
  { id: '01', code: '01', name: 'Blanco', hex: '#F7F7F5', symbol: '1', finish: 'solid' },
  { id: '18', code: '18', name: 'Negro', hex: '#1E2024', symbol: 'N', finish: 'solid' },
  { id: '17', code: '17', name: 'Gris', hex: '#88929E', symbol: 'G', finish: 'solid' },
  { id: '05', code: '05', name: 'Rojo', hex: '#D6242E', symbol: 'R', finish: 'solid' },
  { id: '22', code: '22', name: 'Rojo oscuro', hex: '#8B1D33', symbol: 'D', finish: 'solid' },
  { id: '04', code: '04', name: 'Naranja', hex: '#FF6B10', symbol: 'O', finish: 'solid' },
  { id: '03', code: '03', name: 'Amarillo', hex: '#F7CC1B', symbol: 'A', finish: 'solid' },
  { id: '10', code: '10', name: 'Verde', hex: '#13A552', symbol: 'V', finish: 'solid' },
  { id: '47', code: '47', name: 'Verde pastel', hex: '#8CE0A0', symbol: 'P', finish: 'solid' },
  { id: '09', code: '09', name: 'Azul claro', hex: '#199FE8', symbol: 'C', finish: 'solid' },
  { id: '08', code: '08', name: 'Azul', hex: '#1D6BC2', symbol: 'B', finish: 'solid' },
  { id: '07', code: '07', name: 'Morado', hex: '#8652C2', symbol: 'M', finish: 'solid' },
  { id: '06', code: '06', name: 'Rosa', hex: '#EE6FA7', symbol: 'S', finish: 'solid' },
  { id: '26', code: '26', name: 'Carne', hex: '#F6D0B1', symbol: 'K', finish: 'solid' },
  { id: '21', code: '21', name: 'Marrón claro', hex: '#B8743B', symbol: 'L', finish: 'solid' },
  { id: '12', code: '12', name: 'Marrón', hex: '#5C3422', symbol: 'T', finish: 'solid' },
] as const;

export const BASIC_PALETTE_MAP: ReadonlyMap<string, BeadColor> = new Map(
  BASIC_PALETTE.map((color) => [color.id, color]),
);

export const DEFAULT_COLOR_ID = '05';

export function isValidHexColor(hex: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(hex);
}

export function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const value = Number.parseInt(clean, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/**
 * Devuelve blanco o negro según la luminancia relativa WCAG del color de fondo
 * para garantizar contraste legible al mostrar símbolos o códigos sobre las cuentas.
 */
export function getContrastInk(hex: string): '#111827' | '#FFFFFF' {
  const [r, g, b] = parseHexRgb(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.36 ? '#111827' : '#FFFFFF';
}
