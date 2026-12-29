import { createBoard, type BeadSize, type BoardConfig, type BoardSpec, type Pin } from '../boards';
import type { BeadMap } from '../drawing';

export interface StarterTemplate {
  readonly id: string;
  readonly name: string;
  readonly category: 'Fácil' | 'Pixel Art' | 'Clásico';
  readonly boardConfig: BoardConfig;
  readonly beadSize: BeadSize;
  readonly paletteId: string;
  readonly beads: BeadMap;
}

/**
 * Convierte un diagrama ASCII centrado sobre una placa rectangular en un `BeadMap`.
 * Los códigos corresponden al catálogo Hama Midi (compatibles con el maletín de 19 colores).
 */
function parseAsciiTemplate(
  cols: number,
  rows: number,
  legend: Readonly<Record<string, string>>,
  art: readonly string[],
): Record<string, string> {
  const beads: Record<string, string> = {};
  const artH = art.length;
  const artW = Math.max(...art.map((r) => r.length));
  const offsetX = Math.floor((cols - artW) / 2);
  const offsetY = Math.floor((rows - artH) / 2);

  for (let r = 0; r < artH; r++) {
    const row = art[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      const colorId = legend[ch];
      if (!colorId) continue;
      const col = offsetX + c;
      const boardRow = offsetY + r;
      if (col >= 0 && col < cols && boardRow >= 0 && boardRow < rows) {
        beads[`${col},${boardRow}`] = colorId;
      }
    }
  }
  return beads;
}

/**
 * Pinta una placa no rectangular (circular, hexagonal, estrella o silueta calcada)
 * evaluando una función por cada pivote real de la placa.
 */
function paintBoardPins(
  config: BoardConfig,
  painter: (pin: Pin, board: BoardSpec) => string | null,
): Record<string, string> {
  const board = createBoard(config);
  const beads: Record<string, string> = {};
  for (const pin of board.pins) {
    const colorId = painter(pin, board);
    if (colorId) {
      beads[pin.id] = colorId;
    }
  }
  return beads;
}

/**
 * Pinta un punto (y opcionalmente un pequeño radio) sobre el pivote más cercano a `(x, y)`.
 */
function paintSpot(
  beads: Record<string, string>,
  board: BoardSpec,
  x: number,
  y: number,
  colorId: string,
  radius = 0.65,
): void {
  const rSq = radius * radius;
  let bestPin: Pin | null = null;
  let bestDistSq = Infinity;
  for (const pin of board.pins) {
    const dx = pin.x - x;
    const dy = pin.y - y;
    const dSq = dx * dx + dy * dy;
    if (dSq <= rSq) {
      beads[pin.id] = colorId;
    }
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestPin = pin;
    }
  }
  if (bestPin && bestDistSq <= 1.2) {
    beads[bestPin.id] = colorId;
  }
}

// Paleta común basada en los 19 colores reales del maletín Hama Midi:
// 01 Blanco · 18 Negro · 70 Gris claro · 08 Azul · 83 Azul marino · 09 Azul claro
// 45 Lavanda pastel · 10 Verde · 37 Verde lima · 07 Morado · 31 Turquesa
// 48 Rosa pastel · 32 Rosa fucsia · 20 Marrón rojizo · 26 Carne · 05 Rojo
// 04 Naranja · 43 Amarillo pastel · 60 Amarillo miel
const C = {
  white: '01',
  black: '18',
  gray: '70',
  blue: '08',
  navy: '83',
  sky: '09',
  lavender: '45',
  green: '10',
  lime: '37',
  purple: '07',
  turquoise: '31',
  pinkPastel: '48',
  fuchsia: '32',
  brown: '20',
  peach: '26',
  red: '05',
  orange: '04',
  yellowPastel: '43',
  honey: '60',
} as const;

const COMMON_LEGEND: Readonly<Record<string, string>> = {
  W: C.white,
  K: C.black,
  R: C.red,
  O: C.orange,
  Y: C.honey,
  E: C.yellowPastel,
  G: C.green,
  L: C.lime,
  C: C.sky,
  Q: C.turquoise,
  B: C.blue,
  N: C.navy,
  P: C.purple,
  V: C.lavender,
  M: C.pinkPastel,
  F: C.fuchsia,
  S: C.peach,
  T: C.brown,
  A: C.gray,
};

function buildHeartKawaii(): Record<string, string> {
  const board = createBoard({ kind: 'heart-small' });
  const beads: Record<string, string> = {};
  for (const pin of board.pins) {
    const isBorder = pin.neighbors.length <= 3;
    beads[pin.id] = isBorder ? C.red : C.fuchsia;
  }
  // Brillo blanco en el lóbulo superior izquierdo
  paintSpot(beads, board, -4.5, -3.2, C.white, 0.9);
  paintSpot(beads, board, -5.6, -2.0, C.white, 0.65);
  // Ojitos negros
  paintSpot(beads, board, -2.5, -0.4, C.black, 0.85);
  paintSpot(beads, board, 2.5, -0.4, C.black, 0.85);
  // Mejillas rosa pastel
  paintSpot(beads, board, -4.0, 0.9, C.pinkPastel, 0.75);
  paintSpot(beads, board, 4.0, 0.9, C.pinkPastel, 0.75);
  // Sonrisita
  paintSpot(beads, board, -0.7, 1.4, C.black, 0.6);
  paintSpot(beads, board, 0.7, 1.4, C.black, 0.6);
  paintSpot(beads, board, 0, 1.9, C.black, 0.6);
  return beads;
}

function buildHeartRainbow(): Record<string, string> {
  const bands = [C.red, C.orange, C.honey, C.lime, C.turquoise, C.sky, C.purple, C.fuchsia];
  return paintBoardPins({ kind: 'heart-small' }, (pin, board) => {
    if (pin.neighbors.length <= 3) return C.black;
    const t = (pin.y - board.bounds.minY) / Math.max(0.01, board.bounds.height);
    const idx = Math.min(bands.length - 1, Math.max(0, Math.floor(t * bands.length)));
    return bands[idx];
  });
}

function buildFlowerRainbow(): Record<string, string> {
  const petalColors = [C.red, C.orange, C.honey, C.lime, C.turquoise, C.sky, C.fuchsia];
  return paintBoardPins({ kind: 'flower' }, (pin) => {
    const r = Math.hypot(pin.x, pin.y);
    if (r < 2.25) return C.honey;
    if (r < 3.15) return C.white;
    const deg = (Math.atan2(pin.y, pin.x) * 180) / Math.PI;
    const shifted = (((deg + 88 + 360 / 14) % 360) + 360) % 360;
    const petal = Math.floor(shifted / (360 / 7)) % 7;
    return petalColors[petal];
  });
}

function buildFlowerSunflower(): Record<string, string> {
  const board = createBoard({ kind: 'flower' });
  const beads: Record<string, string> = {};
  for (const pin of board.pins) {
    const r = Math.hypot(pin.x, pin.y);
    if (r < 2.35) {
      beads[pin.id] = C.brown;
    } else if (r < 3.25) {
      beads[pin.id] = C.orange;
    } else if (pin.neighbors.length <= 3) {
      beads[pin.id] = C.honey;
    } else {
      beads[pin.id] = C.yellowPastel;
    }
  }
  paintSpot(beads, board, -0.8, -0.4, C.black, 0.55);
  paintSpot(beads, board, 0.8, -0.4, C.black, 0.55);
  paintSpot(beads, board, 0, 0.8, C.honey, 0.65);
  return beads;
}

function buildCatTabby(): Record<string, string> {
  const board = createBoard({ kind: 'cat' });
  const beads: Record<string, string> = {};
  for (const pin of board.pins) {
    const { x, y } = pin;
    // Cola a la izquierda con rayas atigradas
    if (x <= -4.4 && y <= 4.2) {
      beads[pin.id] = Math.round(y) % 2 === 0 ? C.brown : C.orange;
      continue;
    }
    // Orejas en la parte superior
    if (y <= -8.1) {
      beads[pin.id] = pin.neighbors.length <= 3 ? C.orange : C.pinkPastel;
      continue;
    }
    // Collar rojo
    if (y >= -2.1 && y <= -1.1 && x >= -1.8 && x <= 5.6) {
      beads[pin.id] = x >= 1.0 && x <= 2.4 ? C.honey : C.red;
      continue;
    }
    // Barriga blanca en el pecho
    if (y >= -0.6 && y <= 5.6 && x >= 0.8 && x <= 4.4) {
      beads[pin.id] = C.white;
      continue;
    }
    // Patitas blancas abajo
    if (y >= 6.6) {
      beads[pin.id] = C.white;
      continue;
    }
    // Rayitas atigradas en el lomo
    if (y >= 0 && y <= 5.5 && x < 0.8 && Math.round(y) % 2 === 0) {
      beads[pin.id] = C.brown;
      continue;
    }
    // Cabeza y resto del cuerpo
    beads[pin.id] = y < -2.1 && x >= -0.5 && x <= 3.8 && y >= -5.2 ? C.peach : C.orange;
  }
  // Ojitos verdes/negros, naricita rosa y mejillas
  paintSpot(beads, board, -0.1, -6.1, C.black, 0.7);
  paintSpot(beads, board, 3.2, -6.1, C.black, 0.7);
  paintSpot(beads, board, 1.5, -4.5, C.fuchsia, 0.65);
  paintSpot(beads, board, -1.1, -4.6, C.pinkPastel, 0.6);
  paintSpot(beads, board, 4.2, -4.6, C.pinkPastel, 0.6);
  return beads;
}

function buildCatTuxedo(): Record<string, string> {
  const board = createBoard({ kind: 'cat' });
  const beads: Record<string, string> = {};
  for (const pin of board.pins) {
    const { x, y } = pin;
    // Punta blanca de la cola
    if (x <= -5.5 && y <= -1.2) {
      beads[pin.id] = C.white;
      continue;
    }
    // Orejas negras con interior rosa pastel
    if (y <= -8.1) {
      beads[pin.id] = pin.neighbors.length <= 3 ? C.black : C.pinkPastel;
      continue;
    }
    // Collar fucsia con cascabel amarillo
    if (y >= -2.1 && y <= -1.1 && x >= -1.8 && x <= 5.6) {
      beads[pin.id] = x >= 1.0 && x <= 2.4 ? C.honey : C.fuchsia;
      continue;
    }
    // Pecho y patitas blancas de esmoquin
    if ((y >= -0.8 && y <= 6.2 && x >= 0.4 && x <= 4.6) || y >= 6.6) {
      beads[pin.id] = C.white;
      continue;
    }
    // Mitad inferior de la carita blanca
    if (y >= -5.6 && y < -2.1 && x >= -1.2 && x <= 4.6) {
      beads[pin.id] = C.white;
      continue;
    }
    beads[pin.id] = C.black;
  }
  paintSpot(beads, board, -0.1, -6.1, C.turquoise, 0.72);
  paintSpot(beads, board, 3.2, -6.1, C.turquoise, 0.72);
  paintSpot(beads, board, 1.5, -4.5, C.pinkPastel, 0.65);
  return beads;
}

function buildBunnyWhite(): Record<string, string> {
  const board = createBoard({ kind: 'bunny' });
  const beads: Record<string, string> = {};
  for (const pin of board.pins) {
    const { x, y } = pin;
    const isBorder = pin.neighbors.length <= 4;
    // Interior rosa pastel en ambas orejas largas
    if (!isBorder && y <= -6.8 && x >= -2.6 && x <= 4.5) {
      beads[pin.id] = C.pinkPastel;
      continue;
    }
    // Lazo fucsia en el cuello
    if (y >= -2.1 && y <= -0.9 && x >= -3.8 && x <= 2.2) {
      beads[pin.id] = C.fuchsia;
      continue;
    }
    // Colita pomposa blanca
    if (x >= 5.1 && y >= 4.2 && y <= 7.8) {
      beads[pin.id] = C.white;
      continue;
    }
    beads[pin.id] = isBorder ? C.gray : C.white;
  }
  // Nariz fucsia a la izquierda, ojo negro y mejilla rosa
  paintSpot(beads, board, -6.5, -4.6, C.fuchsia, 0.8);
  paintSpot(beads, board, -3.7, -5.3, C.black, 0.75);
  paintSpot(beads, board, -4.7, -3.7, C.pinkPastel, 0.72);
  return beads;
}

function buildBunnyCinnamon(): Record<string, string> {
  const board = createBoard({ kind: 'bunny' });
  const beads: Record<string, string> = {};
  for (const pin of board.pins) {
    const { x, y } = pin;
    const isBorder = pin.neighbors.length <= 4;
    if (!isBorder && y <= -6.8 && x >= -2.6 && x <= 4.5) {
      beads[pin.id] = C.pinkPastel;
      continue;
    }
    // Collar turquesa
    if (y >= -2.1 && y <= -0.9 && x >= -3.8 && x <= 2.2) {
      beads[pin.id] = C.turquoise;
      continue;
    }
    // Colita blanca
    if (x >= 5.0 && y >= 4.2 && y <= 7.8) {
      beads[pin.id] = C.white;
      continue;
    }
    // Barriga y patita delantera clara
    if (y >= 0.2 && y <= 6.2 && x <= 1.2) {
      beads[pin.id] = C.white;
      continue;
    }
    beads[pin.id] = isBorder ? C.brown : C.peach;
  }
  paintSpot(beads, board, -6.5, -4.6, C.fuchsia, 0.8);
  paintSpot(beads, board, -3.7, -5.3, C.black, 0.75);
  paintSpot(beads, board, -4.7, -3.7, C.pinkPastel, 0.72);
  return beads;
}

function buildPonyRainbow(): Record<string, string> {
  const board = createBoard({ kind: 'pony' });
  const beads: Record<string, string> = {};
  const rainbow = [C.fuchsia, C.purple, C.sky, C.turquoise, C.lime, C.honey];

  for (const pin of board.pins) {
    const { x, y } = pin;
    const isBorder = pin.neighbors.length <= 4;
    // Cola arcoíris a la izquierda
    if (x <= -10.3 && y >= -4.5 && y <= 5.8) {
      const band = Math.min(rainbow.length - 1, Math.max(0, Math.floor((y + 4.5) / 1.7)));
      beads[pin.id] = rainbow[band];
      continue;
    }
    // Crin arcoíris detrás del cuello y flequillo
    if (x >= -1.2 && x <= 4.6 && y >= -12.5 && y <= -3.6) {
      const band = Math.min(rainbow.length - 1, Math.max(0, Math.floor((y + 12.5) / 1.5)));
      beads[pin.id] = rainbow[band];
      continue;
    }
    // Pezuñas lavanda en las 4 patas
    if (y >= 11.6 || (x >= 3.2 && x <= 5.6 && y >= 9.2 && y <= 11.5) || (x <= -10.5 && y >= 11.2)) {
      beads[pin.id] = C.lavender;
      continue;
    }
    // Oreja con puntita rosa pastel
    if (y <= -12.5) {
      beads[pin.id] = C.pinkPastel;
      continue;
    }
    beads[pin.id] = isBorder ? C.gray : C.white;
  }
  // Ojo azul brillante y estrellita fucsia en el flanco
  paintSpot(beads, board, 7.6, -9.8, C.blue, 0.85);
  paintSpot(beads, board, 11.6, -6.8, C.pinkPastel, 0.8);
  paintSpot(beads, board, -5.2, 0.5, C.fuchsia, 1.3);
  paintSpot(beads, board, -5.2, 0.5, C.honey, 0.65);
  return beads;
}

function buildPonyChestnut(): Record<string, string> {
  const board = createBoard({ kind: 'pony' });
  const beads: Record<string, string> = {};

  for (const pin of board.pins) {
    const { x, y } = pin;
    // Cola negra
    if (x <= -10.3 && y >= -4.5 && y <= 5.8) {
      beads[pin.id] = C.black;
      continue;
    }
    // Crin negra
    if (x >= -1.2 && x <= 4.6 && y >= -12.5 && y <= -3.6) {
      beads[pin.id] = C.black;
      continue;
    }
    // Pezuñas negras
    if (y >= 11.6 || (x >= 3.2 && x <= 5.6 && y >= 9.2 && y <= 11.5) || (x <= -10.5 && y >= 11.2)) {
      beads[pin.id] = C.black;
      continue;
    }
    // Silla de montar turquesa con borde rojo
    if (x >= -4.8 && x <= 1.2 && y >= -3.8 && y <= 1.6) {
      const isTrim = x <= -3.8 || x >= 0.3 || y >= 0.6;
      beads[pin.id] = isTrim ? C.red : C.turquoise;
      continue;
    }
    // Hocico y barriga en tono carne
    if ((x >= 9.8 && y >= -8.8 && y <= -4.2) || (x >= -4.5 && x <= 2.5 && y >= 2.8 && y <= 5.4)) {
      beads[pin.id] = C.peach;
      continue;
    }
    beads[pin.id] = C.brown;
  }
  // Ojo negro y lucero blanco en la frente
  paintSpot(beads, board, 7.6, -9.8, C.black, 0.85);
  paintSpot(beads, board, 9.5, -10.4, C.white, 0.78);
  return beads;
}

export const STARTER_TEMPLATES: readonly StarterTemplate[] = [
  // ── Cuadrada pequeña 14×14 (8 diseños) ──────────────────────────────────
  {
    id: 'tpl-rainbow-heart',
    name: 'Corazón arcoíris',
    category: 'Fácil',
    boardConfig: { kind: 'square-small' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: parseAsciiTemplate(14, 14, COMMON_LEGEND, [
      '..KKK...KKK..',
      '.KRRRK.KRRRK.',
      'KRWWROKOOOOOK',
      'KROOOOOOOOOOK',
      'KYYYYYYYYYYYK',
      'KGGGGGGGGGGGK',
      '.KCCCCCCCCCK.',
      '..KBBBBBBBK..',
      '...KPPPPPK...',
      '....KFFFK....',
      '.....KFK.....',
      '......K......',
    ]),
  },
  {
    id: 'tpl-mushroom',
    name: 'Seta pixel art',
    category: 'Pixel Art',
    boardConfig: { kind: 'square-small' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: parseAsciiTemplate(14, 14, COMMON_LEGEND, [
      '....KKKKKK....',
      '..KKRRWWRRKK..',
      '.KRRWWWWWWWRK.',
      '.KWWWRRRRWWWK.',
      'KWWWRRRRRRWWWK',
      'KRRRRRRRRRRRRK',
      'KRWWRRRRRRWWRK',
      '.KKKKKKKKKKKK.',
      '..KSSKSSKSSK..',
      '..KSSKSSKSSK..',
      '..KSSSSSSSSK..',
      '...KKKKKKKK...',
    ]),
  },
  {
    id: 'tpl-ghost',
    name: 'Fantasma retro',
    category: 'Pixel Art',
    boardConfig: { kind: 'square-small' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: parseAsciiTemplate(14, 14, COMMON_LEGEND, [
      '....KKKKKK....',
      '..KKCCCCCCKK..',
      '.KCCCCCCCCCCK.',
      '.KCWWKCCWWKCK.',
      'KCWWBKCCWWBKCK',
      'KCWWBKCCWWBKCK',
      'KCCCCCCCCCCCCK',
      'KCCCCCCCCCCCCK',
      'KCCCCCCCCCCCCK',
      'KCCCCCCCCCCCCK',
      'KCKKCCKKCCKKCK',
      '.K..KK..KK..K.',
    ]),
  },
  {
    id: 'tpl-smiling-star',
    name: 'Estrella sonriente',
    category: 'Fácil',
    boardConfig: { kind: 'square-small' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: parseAsciiTemplate(14, 14, COMMON_LEGEND, [
      '......KK......',
      '.....KYYK.....',
      '....KYYYYK....',
      '.KKKKYYYYKKKK.',
      'KYYYYYYYYYYYYK',
      '.KYYKYYYYKYYK.',
      '..KYKYYYYKYK..',
      '..KYYMYYMYYK..',
      '..KYYYYYYYYK..',
      '.KYYYYKKYYYYK.',
      '.KYYKK..KKYYK.',
      '..KK......KK..',
    ]),
  },
  {
    id: 'tpl-chick',
    name: 'Pollito adorable',
    category: 'Fácil',
    boardConfig: { kind: 'square-small' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: parseAsciiTemplate(14, 14, COMMON_LEGEND, [
      '.....KKKK.....',
      '...KKYYYYKK...',
      '..KYYYYYYYYK..',
      '.KYYKYYYYKYYK.',
      '.KYYMYYYYMYYK.',
      '.KYYYYOOYYYYK.',
      'KOOYYYYYYYYOOK',
      'KOOYYYYYYYYOOK',
      '.KYYYYYYYYYYK.',
      '..KYYYYYYYYK..',
      '...KKK..KKK...',
      '...O.O..O.O...',
    ]),
  },
  {
    id: 'tpl-kawaii-cat',
    name: 'Gato kawaii',
    category: 'Clásico',
    boardConfig: { kind: 'square-small' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: parseAsciiTemplate(14, 14, COMMON_LEGEND, [
      '.KK........KK.',
      'KAAK......KAAK',
      'KAMAKKKKKKAMAK',
      'KAAAAAAAAAAAAK',
      'KAAAWWWWWAAAAK',
      'KAAKWWWWWWKAAK',
      'KAMWWWMYYMWMAK',
      'KAAWWWWWWWWAAK',
      '.KAAWWWWWWAAK.',
      '..KKAAAAAAKK..',
      '....KKKKKK....',
    ]),
  },
  {
    id: 'tpl-rocket',
    name: 'Cohete espacial',
    category: 'Clásico',
    boardConfig: { kind: 'square-small' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: parseAsciiTemplate(14, 14, COMMON_LEGEND, [
      '......KK......',
      '.....KRRK.....',
      '....KRRRRK....',
      '...KWWWWWWK...',
      '...KWWCCWWK...',
      '...KWCCCCWK...',
      '..KKWWWWWWKK..',
      '.KRRKWWWWKRRK.',
      'KRRRKWWWWKRRRK',
      'KRR.KKKKKK.RRK',
      '....KOYYOK....',
      '.....KYYK.....',
      '......OK......',
    ]),
  },
  {
    id: 'tpl-ice-cream',
    name: 'Helado kawaii',
    category: 'Fácil',
    boardConfig: { kind: 'square-small' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: parseAsciiTemplate(14, 14, COMMON_LEGEND, [
      '.....KKKK.....',
      '...KKFFFFKK...',
      '..KFFWFFFFFK..',
      '.KFFFFFFFFFFK.',
      '.KFFKFFFFKFFK.',
      '.KFFMFFFFMFFK.',
      '..KQQQQQQQQK..',
      '..KSSSSSSSSK..',
      '...KSSYYSSK...',
      '....KSSSSK....',
      '.....KSSK.....',
      '......KK......',
    ]),
  },

  // ── ★ Cuadrada mediana 21×21 (4 diseños) ────────────────────────────────
  {
    id: 'tpl-fox-21',
    name: 'Zorro pixel art',
    category: 'Pixel Art',
    boardConfig: { kind: 'square-medium' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: parseAsciiTemplate(21, 21, COMMON_LEGEND, [
      '..KK.............KK..',
      '.KOOK...........KOOK.',
      '.KOMOK.........KOMOK.',
      'KOOOMOKKKKKKKKMO.OOOK'.replace('.', 'O'),
      'KOOOOOOOOOOOOOOOOOOOK',
      'KOOOOOOOTOOOTOOOOOOOK',
      'KOOOOOOOOOOOOOOOOOOOK',
      'KOOOKOOOOOOOOOOOKOOOK',
      'KOOOKOOOOOOOOOOOKOOOK',
      '.KOOWWOOOOOOOOOWWOOK.',
      '.KOWWWWOOTTTTOWWWWOK.',
      '..KWWWWWWKKKWWWWWWK..',
      '...KKWWWWKKKWWWWKK...',
      '.....KKWWWWWWWKK.....',
      '.....KOOOWWWOOOK.....',
      '....KOOOOWWWOOOOK....',
      '....KOOOOWWWOOOOK....',
      '.....KKOOWWWOOKK.....',
      '......KKK...KKK......',
    ]),
  },
  {
    id: 'tpl-penguin-21',
    name: 'Pingüino simpático',
    category: 'Fácil',
    boardConfig: { kind: 'square-medium' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: parseAsciiTemplate(21, 21, COMMON_LEGEND, [
      '......KKKKKKKKK......',
      '....KKNNNNNNNNNKK....',
      '...KNNNNNNNNNNNNNK...',
      '..KNNNNWWWWWWWNNNNK..',
      '..KNNNWWWWWWWWWNNNK..',
      '.KNNNWWKWWWWWKWWN.NK.'.replace('.', 'N'),
      '.KNNNWWKWWWWWKWWN.NK.'.replace('.', 'N'),
      '.KNNNWWMOOYOOMWWNNNK.',
      '.KNNNWWWOOOOOWWWNNNK.',
      'KNNNNWWWWWWWWWWWNNNNK',
      'KNNNKWWWWWWWWWWWKNNNK',
      'KNNNKWWWWWWWWWWWKNNNK',
      'KNNNKWWWWWWWWWWWKNNNK',
      '.KKNKWWWWWWWWWWWKNKK.',
      '..KKNWWWWWWWWWWWNKK..',
      '...KNNWWWWWWWWWNNK...',
      '....KKNNNNNNNNNKK....',
      '....KOOOK...KOOOK....',
      '...KOOOOOK.KOOOOOK...',
      '...KKKKKKK.KKKKKKK...',
    ]),
  },
  {
    id: 'tpl-butterfly-21',
    name: 'Mariposa tropical',
    category: 'Clásico',
    boardConfig: { kind: 'square-medium' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: parseAsciiTemplate(21, 21, COMMON_LEGEND, [
      '......K.......K......',
      '.......K.....K.......',
      '..KKKK..K...K..KKKK..',
      '.KFFFFKK.KKK.KKFFFFK.',
      'KFFYYFFFKKNKKFFFYYFFK',
      'KFFYYFFFFKNKFFFFYYFFK',
      'KFFFFFFFFKNKFFFFFFFFK',
      'KFFQQQFFFKNKFFFQQQFFK',
      '.KQQQQQFFKNKFFQQQQQK.',
      '..KKQQQQQKNKQQQQQKK..',
      '....KKQQQKNKQQQKK....',
      '...KCCCCCKNKCCCCCK...',
      '..KCCVVCCKNKCCVVCCK..',
      '..KCCVVCCKNKCCVVCCK..',
      '..KCCCCCCKNKCCCCCCK..',
      '...KCCCCCKNKCCCCCK...',
      '....KKKKK.K.KKKKK....',
    ]),
  },
  {
    id: 'tpl-watermelon-slice-21',
    name: 'Porción de sandía',
    category: 'Fácil',
    boardConfig: { kind: 'square-medium' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: parseAsciiTemplate(21, 21, COMMON_LEGEND, [
      '.........KKK.........',
      '........KRRRK........',
      '.......KRRRRRK.......',
      '......KRRRKRRRK......',
      '.....KRRRRRRRRRK.....',
      '....KRRKRRRRRKRRK....',
      '...KRRRRRRRRRRRRRK...',
      '..KRRRRRKRRRKRRRRRK..',
      '..KRRRRRRRRRRRRRRRK..',
      '.KRRKRRRRRRRRRRRKRRK.',
      '.KRRRRRRKRRRKRRRRRRK.',
      'KRRRRRRRRRRRRRRRRRRRK',
      'KWWWWWWWWWWWWWWWWWWWK',
      'KLLLLLLLLLLLLLLLLLLLK',
      '.KGGGGGGGGGGGGGGGGGK.',
      '..KKKKKKKKKKKKKKKKK..',
    ]),
  },

  // ── ★ Círculo pequeño 7 anillos (3 diseños) ─────────────────────────────
  {
    id: 'tpl-circle-watermelon',
    name: 'Posavasos sandía',
    category: 'Fácil',
    boardConfig: { kind: 'circle-small' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: paintBoardPins({ kind: 'circle-small' }, (pin) => {
      const ring = pin.ring ?? 0;
      const idx = pin.ringIndex ?? 0;
      if (ring === 7) return idx % 2 === 0 ? C.green : C.lime;
      if (ring === 6) return C.white;
      if (ring === 4 && idx % 4 === 0) return C.black;
      if (ring === 2 && idx % 4 === 2) return C.black;
      return C.red;
    }),
  },
  {
    id: 'tpl-circle-orange',
    name: 'Posavasos naranja',
    category: 'Fácil',
    boardConfig: { kind: 'circle-small' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: paintBoardPins({ kind: 'circle-small' }, (pin) => {
      const ring = pin.ring ?? 0;
      const idx = pin.ringIndex ?? 0;
      if (ring === 0) return C.white;
      if (ring === 7) return C.orange;
      if (ring === 6) return C.white;
      // 6 radios blancos separando los gajos
      if (idx % ring === 0) return C.white;
      return ring % 2 === 0 ? C.honey : C.yellowPastel;
    }),
  },
  {
    id: 'tpl-circle-mandala',
    name: 'Mandala turquesa y rosa',
    category: 'Clásico',
    boardConfig: { kind: 'circle-small' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: paintBoardPins({ kind: 'circle-small' }, (pin) => {
      const ring = pin.ring ?? 0;
      const idx = pin.ringIndex ?? 0;
      if (ring === 0) return C.honey;
      if (ring === 1) return C.fuchsia;
      if (ring === 2) return idx % 2 === 0 ? C.white : C.pinkPastel;
      if (ring === 3) return idx % 3 === 0 ? C.fuchsia : C.turquoise;
      if (ring === 4) return idx % 2 === 0 ? C.sky : C.lavender;
      if (ring === 5) return idx % 5 === 0 ? C.honey : C.turquoise;
      if (ring === 6) return idx % 2 === 0 ? C.white : C.lavender;
      return idx % 7 === 0 ? C.fuchsia : C.navy;
    }),
  },

  // ── ★ Estrella pequeña (2 diseños) ──────────────────────────────────────
  {
    id: 'tpl-star-rainbow',
    name: 'Estrella arcoíris',
    category: 'Fácil',
    boardConfig: { kind: 'star-small' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: paintBoardPins({ kind: 'star-small' }, (pin) => {
      const q = pin.q ?? 0;
      const r = pin.r ?? 0;
      const s = -q - r;
      const dist = Math.max(Math.abs(q), Math.abs(r), Math.abs(s));
      const palette = [
        C.white,
        C.yellowPastel,
        C.honey,
        C.orange,
        C.red,
        C.fuchsia,
        C.purple,
        C.sky,
        C.turquoise,
        C.blue,
        C.navy,
      ];
      return palette[Math.min(palette.length - 1, dist)];
    }),
  },
  {
    id: 'tpl-star-snowflake',
    name: 'Copo de nieve',
    category: 'Clásico',
    boardConfig: { kind: 'star-small' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: paintBoardPins({ kind: 'star-small' }, (pin) => {
      const q = pin.q ?? 0;
      const r = pin.r ?? 0;
      const s = -q - r;
      const dist = Math.max(Math.abs(q), Math.abs(r), Math.abs(s));
      // 6 brazos principales y ramitas del copo en blanco
      const onMainAxis = q === 0 || r === 0 || s === 0;
      const onBranch =
        (Math.abs(q) === 1 || Math.abs(r) === 1 || Math.abs(s) === 1) && (dist === 4 || dist === 7);
      if (dist <= 1 || onMainAxis || onBranch) return C.white;
      if (dist <= 3) return C.sky;
      if (dist <= 6) return C.blue;
      return C.navy;
    }),
  },

  // ── ★ Corazón pequeño calcado 169 (2 diseños) ───────────────────────────
  {
    id: 'tpl-heart-kawaii',
    name: 'Corazón kawaii',
    category: 'Fácil',
    boardConfig: { kind: 'heart-small' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: buildHeartKawaii(),
  },
  {
    id: 'tpl-heart-stripes',
    name: 'Corazón rayas arcoíris',
    category: 'Clásico',
    boardConfig: { kind: 'heart-small' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: buildHeartRainbow(),
  },

  // ── ★ Flor 7 pétalos calcada 130 (2 diseños) ────────────────────────────
  {
    id: 'tpl-flower-rainbow',
    name: 'Flor arcoíris de 7 pétalos',
    category: 'Fácil',
    boardConfig: { kind: 'flower' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: buildFlowerRainbow(),
  },
  {
    id: 'tpl-flower-sunflower',
    name: 'Girasol feliz',
    category: 'Fácil',
    boardConfig: { kind: 'flower' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: buildFlowerSunflower(),
  },

  // ── ★ Gato calcado 189 (2 diseños) ──────────────────────────────────────
  {
    id: 'tpl-cat-tabby',
    name: 'Gato atigrado naranja',
    category: 'Clásico',
    boardConfig: { kind: 'cat' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: buildCatTabby(),
  },
  {
    id: 'tpl-cat-tuxedo',
    name: 'Gato blanco y negro',
    category: 'Fácil',
    boardConfig: { kind: 'cat' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: buildCatTuxedo(),
  },

  // ── ★ Conejo calcado 173 (2 diseños) ────────────────────────────────────
  {
    id: 'tpl-bunny-white',
    name: 'Conejo blanco con lazo',
    category: 'Fácil',
    boardConfig: { kind: 'bunny' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: buildBunnyWhite(),
  },
  {
    id: 'tpl-bunny-cinnamon',
    name: 'Conejo canela de Pascua',
    category: 'Clásico',
    boardConfig: { kind: 'bunny' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: buildBunnyCinnamon(),
  },

  // ── ★ Poni / Caballo calcado 355 (2 diseños) ────────────────────────────
  {
    id: 'tpl-pony-rainbow',
    name: 'Poni arcoíris mágico',
    category: 'Clásico',
    boardConfig: { kind: 'pony' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: buildPonyRainbow(),
  },
  {
    id: 'tpl-pony-chestnut',
    name: 'Caballo castaño con silla',
    category: 'Clásico',
    boardConfig: { kind: 'pony' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: buildPonyChestnut(),
  },

  // ── Cuadrada estándar 29×29 (2 diseños) ─────────────────────────────────
  {
    id: 'tpl-rainbow-cloud',
    name: 'Arcoíris con nubes',
    category: 'Clásico',
    boardConfig: { kind: 'square-large' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: parseAsciiTemplate(29, 29, COMMON_LEGEND, [
      '.......KKKKKKKKK.......',
      '.....KKRRRRRRRRRKK.....',
      '....KRRROOOOOOORRRK....',
      '...KRROOOYYYYYYOOORK...',
      '..KROOYYGGGGGGGGYYORK..',
      '..KROYGGCCCCCCCCGGYORK.',
      '.KROYGCBBBBBBBBBBCGYORK',
      '.KRYGCBPPPPPPPPPPBCGYRK',
      'KRYGCBP...KKKK...PBCGYRK',
      'KRYGCB..KKWWWWKK..BCGYRK',
      'KRYGCB.KWWWWWWWWK.BCGYRK',
      '.KKWWKKWWWWWWWWWWKKWWKK.',
      'KWWWWWWWWWWWWWWWWWWWWWWK',
      'KWWKWWWWKWWWWWWKWWWWKWWK',
      'KWWWWWWWWWWWWWWWWWWWWWWK',
      '.KKKKKKKKKKKKKKKKKKKKKK.',
    ]),
  },
  {
    id: 'tpl-dino-29',
    name: 'Dinosaurio retro',
    category: 'Pixel Art',
    boardConfig: { kind: 'square-large' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: parseAsciiTemplate(29, 29, COMMON_LEGEND, [
      '...........KKKKKKKKKK....',
      '..........KGGGGGGGGGGK...',
      '.........KGGKWWWWGGGGGKK.',
      '.........KGGKWWKKGGGGGGGK',
      '.........KGGGGGGGGGGGGGGK',
      '.........KGGGGGGGGGGGGGGK',
      '........KOYGGGGGGGGGGGGK.',
      '........KOYGGGGKKKKKKKK..',
      '.......KOYGGGGGGK........',
      '......KOYGGGGGGGGKK......',
      'K.....KOYGGGGGGGGGKK.....',
      'KK...KOYGGGGGGGGGGGK.....',
      'KGK..KOYGGGGGGGGKKKK.....',
      'KGGKKOYGGGGGGGGGGK.......',
      '.KGGGGGGGGGGGGGGGK.......',
      '.KGGGGGGGLLLLLLGGK.......',
      '..KGGGGGGLLLLLLGK........',
      '...KGGGGGGLLLLGGK........',
      '....KKGGGGGGGGKK.........',
      '.....KGGGK..KGGGK........',
      '.....KGGK....KGGK........',
      '.....KGGGK...KGGGK.......',
      '.....KKKKK...KKKKK.......',
    ]),
  },

  // ── Hexágonos pequeño, mediano y grande ─────────────────────────────────
  {
    id: 'tpl-hex-honeycomb',
    name: 'Panal de abeja',
    category: 'Fácil',
    boardConfig: { kind: 'hex-small' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: paintBoardPins({ kind: 'hex-small' }, (pin) => {
      const q = pin.q ?? 0;
      const r = pin.r ?? 0;
      const s = -q - r;
      const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(s));
      if (ring === 7) return C.brown;
      if (ring === 0 || ring === 3 || ring === 6) return C.orange;
      if ((q - r) % 3 === 0) return C.yellowPastel;
      return C.honey;
    }),
  },
  {
    id: 'tpl-hex-med-mandala',
    name: 'Mandala estelar hexagonal',
    category: 'Clásico',
    boardConfig: { kind: 'hex-medium' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: paintBoardPins({ kind: 'hex-medium' }, (pin) => {
      const q = pin.q ?? 0;
      const r = pin.r ?? 0;
      const s = -q - r;
      const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(s));
      const onAxis = q === 0 || r === 0 || s === 0;
      if (ring === 0) return C.honey;
      if (ring === 12) return C.navy;
      if (onAxis) return ring % 2 === 0 ? C.white : C.honey;
      if (ring <= 3) return C.fuchsia;
      if (ring <= 6) return ring % 2 === 0 ? C.turquoise : C.sky;
      if (ring <= 9) return ring % 2 === 0 ? C.lavender : C.purple;
      return C.blue;
    }),
  },
  {
    id: 'tpl-hex-large-stained-glass',
    name: 'Vidriera hexagonal arcoíris',
    category: 'Clásico',
    boardConfig: { kind: 'hex-large' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: paintBoardPins({ kind: 'hex-large' }, (pin) => {
      const q = pin.q ?? 0;
      const r = pin.r ?? 0;
      const s = -q - r;
      const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(s));
      if (ring === 15 || ring === 10 || ring === 5 || q === 0 || r === 0 || s === 0) {
        return C.black;
      }
      const deg = (Math.atan2(pin.y, pin.x) * 180) / Math.PI;
      const sector = Math.floor((((deg + 360) % 360) / 60) % 6);
      const innerPalette = [C.yellowPastel, C.pinkPastel, C.lavender, C.sky, C.lime, C.peach];
      const midPalette = [C.honey, C.fuchsia, C.purple, C.turquoise, C.green, C.orange];
      const outerPalette = [C.orange, C.red, C.navy, C.blue, C.green, C.fuchsia];
      if (ring < 5) return innerPalette[sector];
      if (ring < 10) return midPalette[sector];
      return outerPalette[sector];
    }),
  },

  // ── Círculo grande (14 anillos) ─────────────────────────────────────────
  {
    id: 'tpl-circle-large-mandala',
    name: 'Mandala solar grande',
    category: 'Clásico',
    boardConfig: { kind: 'circle-large' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: paintBoardPins({ kind: 'circle-large' }, (pin) => {
      const ring = pin.ring ?? 0;
      const idx = pin.ringIndex ?? 0;
      if (ring === 0) return C.white;
      if (ring === 14) return C.navy;
      if (ring === 13) return idx % 2 === 0 ? C.turquoise : C.sky;
      if (ring === 12) return C.white;
      if (ring >= 9) {
        const spoke = idx % ring === 0;
        if (spoke) return C.honey;
        return ring % 2 === 0 ? C.blue : C.purple;
      }
      if (ring >= 5) {
        if (idx % 3 === 0) return C.white;
        return ring % 2 === 0 ? C.fuchsia : C.turquoise;
      }
      if (ring >= 2) {
        return ring % 2 === 0 ? C.orange : C.honey;
      }
      return C.yellowPastel;
    }),
  },

  // ── Corazón grande (332 pivotes) ────────────────────────────────────────
  {
    id: 'tpl-heart-large-mosaic',
    name: 'Corazón mosaico pastel',
    category: 'Clásico',
    boardConfig: { kind: 'heart-large' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: paintBoardPins({ kind: 'heart-large' }, (pin) => {
      if (pin.neighbors.length < 4) return C.red;
      const col = pin.col ?? 0;
      const row = pin.row ?? 0;
      const band = (Math.abs(col - 12) + row) % 6;
      const colors = [C.fuchsia, C.pinkPastel, C.white, C.lavender, C.turquoise, C.yellowPastel];
      return colors[band];
    }),
  },

  // ── Estrella grande (253 pivotes) ───────────────────────────────────────
  {
    id: 'tpl-star-large-galaxy',
    name: 'Estrella galaxia',
    category: 'Clásico',
    boardConfig: { kind: 'star-large' },
    beadSize: 'midi',
    paletteId: 'hama-midi',
    beads: paintBoardPins({ kind: 'star-large' }, (pin) => {
      const q = pin.q ?? 0;
      const r = pin.r ?? 0;
      const s = -q - r;
      const dist = Math.max(Math.abs(q), Math.abs(r), Math.abs(s));
      const onAxis = q === 0 || r === 0 || s === 0;
      if (dist <= 1) return C.white;
      if (dist === 2) return C.yellowPastel;
      if (onAxis && dist <= 9) return dist % 2 === 0 ? C.honey : C.turquoise;
      if (dist <= 5) return C.purple;
      if (dist <= 8) return C.blue;
      if (dist === 12) return C.honey;
      return C.navy;
    }),
  },
];
