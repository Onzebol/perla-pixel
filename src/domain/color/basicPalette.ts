export interface BeadColor {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly hex: string;
  readonly symbol: string;
}

/**
 * Paleta inicial de 16 colores clásicos (códigos compatibles con Hama Midi)
 * para poder dibujar desde el primer día antes de añadir los catálogos completos en Fase 2.
 */
export const BASIC_PALETTE: readonly BeadColor[] = [
  { id: '01', code: '01', name: 'Blanco', hex: '#F7F7F5', symbol: '1' },
  { id: '18', code: '18', name: 'Negro', hex: '#1E2024', symbol: 'N' },
  { id: '17', code: '17', name: 'Gris', hex: '#8D99AE', symbol: 'G' },
  { id: '05', code: '05', name: 'Rojo', hex: '#D92D20', symbol: 'R' },
  { id: '22', code: '22', name: 'Rojo oscuro', hex: '#8B1E3F', symbol: 'D' },
  { id: '04', code: '04', name: 'Naranja', hex: '#F97316', symbol: 'O' },
  { id: '03', code: '03', name: 'Amarillo', hex: '#FACC15', symbol: 'A' },
  { id: '10', code: '10', name: 'Verde', hex: '#16A34A', symbol: 'V' },
  { id: '47', code: '47', name: 'Verde pastel', hex: '#86EFAC', symbol: 'P' },
  { id: '09', code: '09', name: 'Azul claro', hex: '#38BDF8', symbol: 'C' },
  { id: '08', code: '08', name: 'Azul', hex: '#2563EB', symbol: 'B' },
  { id: '07', code: '07', name: 'Morado', hex: '#7C3AED', symbol: 'M' },
  { id: '06', code: '06', name: 'Rosa', hex: '#F472B6', symbol: 'S' },
  { id: '26', code: '26', name: 'Carne', hex: '#F6C8A8', symbol: 'K' },
  { id: '21', code: '21', name: 'Marrón claro', hex: '#B87333', symbol: 'L' },
  { id: '12', code: '12', name: 'Marrón', hex: '#6B3E26', symbol: 'T' },
] as const;

export const BASIC_PALETTE_MAP: ReadonlyMap<string, BeadColor> = new Map(
  BASIC_PALETTE.map((color) => [color.id, color]),
);

export const DEFAULT_COLOR_ID = '05';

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
