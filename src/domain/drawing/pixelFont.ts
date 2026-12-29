import { hitTest, type BoardSpec } from '../boards';

export type PixelFontStyle = 'compact' | 'standard';

/**
 * Tipografía pixelada compacta (3×5, algunos caracteres 5×5 como M/W/♥/★)
 * ideal para nombres en placas pequeñas (14×14) y llaveros.
 */
const COMPACT_GLYPHS: Readonly<Record<string, readonly string[]>> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.###', '#...', '#...', '#...', '.###'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  Ñ: ['####', '....', '#..#', '##.#', '#.##'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '#.#', '.##'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  Z: ['###', '..#', '.#.', '#..', '###'],
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '###', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '..#', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '###'],
  '!': ['#', '#', '#', '.', '#'],
  '?': ['###', '..#', '.##', '...', '.#.'],
  '.': ['.', '.', '.', '.', '#'],
  ':': ['.', '#', '.', '#', '.'],
  '-': ['...', '...', '###', '...', '...'],
  '+': ['...', '.#.', '###', '.#.', '...'],
  '♥': ['.#.#.', '#####', '#####', '.###.', '..#..'],
  '★': ['..#..', '#####', '.###.', '#.#.#', '#...#'],
  ' ': ['..', '..', '..', '..', '..'],
};

function normalizePixelTextChar(ch: string): string {
  const upper = ch.toUpperCase();
  if (upper === 'Ñ') return 'Ñ';
  if (upper === '♥' || upper === '❤') return '♥';
  if (upper === '★' || upper === '⭐') return '★';
  // Strip diacritics (Á -> A, É -> E, Ü -> U, etc.)
  const stripped = upper.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return stripped in COMPACT_GLYPHS ? stripped : ' ';
}

export interface PixelTextLayout {
  readonly width: number;
  readonly height: number;
  readonly pixels: ReadonlyArray<{ readonly col: number; readonly row: number }>;
}

/**
 * Convierte un texto (1 o varias líneas separadas por salto de línea) en una lista
 * de coordenadas `(col, row)` listas para estampar sobre cualquier placa.
 */
export function layoutPixelText(
  rawText: string,
  options?: { readonly letterSpacing?: number; readonly lineSpacing?: number },
): PixelTextLayout {
  const letterSpacing = options?.letterSpacing ?? 1;
  const lineSpacing = options?.lineSpacing ?? 1;

  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd());

  const lineLayouts: Array<{
    width: number;
    height: number;
    pixels: Array<{ col: number; row: number }>;
  }> = [];

  for (const line of lines) {
    const pixels: Array<{ col: number; row: number }> = [];
    let cursorX = 0;
    let lineH = 5;

    const chars = Array.from(line);
    for (let i = 0; i < chars.length; i++) {
      const key = normalizePixelTextChar(chars[i]);
      const glyph = COMPACT_GLYPHS[key] ?? COMPACT_GLYPHS[' '];
      const glyphH = glyph.length;
      const glyphW = glyph[0]?.length ?? 0;
      if (glyphH > lineH) lineH = glyphH;

      for (let r = 0; r < glyphH; r++) {
        for (let c = 0; c < glyphW; c++) {
          if (glyph[r][c] === '#') {
            pixels.push({ col: cursorX + c, row: r });
          }
        }
      }

      cursorX += glyphW + (i < chars.length - 1 ? letterSpacing : 0);
    }

    lineLayouts.push({ width: cursorX, height: chars.length > 0 ? lineH : 5, pixels });
  }

  const maxWidth = lineLayouts.reduce((m, l) => Math.max(m, l.width), 0);
  const allPixels: Array<{ col: number; row: number }> = [];
  let cursorY = 0;

  for (let i = 0; i < lineLayouts.length; i++) {
    const line = lineLayouts[i];
    const offsetX = Math.floor((maxWidth - line.width) / 2);
    for (const px of line.pixels) {
      allPixels.push({ col: px.col + offsetX, row: px.row + cursorY });
    }
    cursorY += line.height + (i < lineLayouts.length - 1 ? lineSpacing : 0);
  }

  return {
    width: maxWidth,
    height: allPixels.length > 0 ? cursorY : 0,
    pixels: allPixels,
  };
}

/**
 * Estampa texto pixelado centrado sobre la placa activa y devuelve un mapa de cuentas.
 */
export function renderPixelTextToBoard(
  board: BoardSpec,
  rawText: string,
  colorId: string,
  options?: { readonly letterSpacing?: number; readonly lineSpacing?: number },
): {
  readonly beads: Record<string, string>;
  readonly width: number;
  readonly height: number;
  readonly placedCount: number;
  readonly totalPixels: number;
} {
  const layout = layoutPixelText(rawText, options);
  if (layout.pixels.length === 0) {
    return { beads: {}, width: 0, height: 0, placedCount: 0, totalPixels: 0 };
  }

  const isRectangular = board.cols !== undefined && board.rows !== undefined;
  const startX = isRectangular
    ? Math.round(board.bounds.centerX - (layout.width - 1) / 2)
    : board.bounds.centerX - (layout.width - 1) / 2;
  const startY = isRectangular
    ? Math.round(board.bounds.centerY - (layout.height - 1) / 2)
    : board.bounds.centerY - (layout.height - 1) / 2;

  const beads: Record<string, string> = {};
  for (const px of layout.pixels) {
    const wx = startX + px.col;
    const wy = startY + px.row;
    if (isRectangular) {
      const id = `${wx},${wy}`;
      if (board.pinById.has(id)) {
        beads[id] = colorId;
      }
    } else {
      const target = hitTest(board, wx, wy, 0.55);
      if (target) {
        beads[target.id] = colorId;
      }
    }
  }

  return {
    beads,
    width: layout.width,
    height: layout.height,
    placedCount: Object.keys(beads).length,
    totalPixels: layout.pixels.length,
  };
}
