import type { BeadSize, BoardConfig } from '../boards';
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
 * Los códigos corresponden al catálogo Hama Midi (todos presentes en el maletín de 19 colores).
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

// Códigos Hama Midi incluidos en el maletín de 19 colores:
// 01 Blanco · 18 Negro · 05 Rojo · 04 Naranja · 03 Amarillo · 10 Verde · 47 Verde pastel
// 09 Azul claro · 08 Azul · 83 Azul marino · 07 Morado · 06 Rosa · 26 Carne · 12 Marrón · 70 Gris claro
const COMMON_LEGEND: Readonly<Record<string, string>> = {
  W: '01', // Blanco
  K: '18', // Negro
  R: '05', // Rojo
  O: '04', // Naranja
  Y: '03', // Amarillo
  G: '10', // Verde
  L: '47', // Verde lima/claro
  C: '09', // Azul claro / celeste
  B: '08', // Azul
  N: '83', // Azul marino
  P: '07', // Morado
  M: '06', // Rosa
  S: '26', // Carne / crema
  T: '12', // Marrón
  A: '70', // Gris claro
};

export const STARTER_TEMPLATES: readonly StarterTemplate[] = [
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
      '....KMMMK....',
      '.....KMK.....',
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
];
