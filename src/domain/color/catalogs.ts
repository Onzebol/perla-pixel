import type { BeadColor, ColorPalette, InventoryPreset } from './types';

/**
 * Catálogo calibrado Hama Midi (60 colores oficiales).
 * Los IDs coinciden con el código oficial de Hama para mantener compatibilidad directa
 * con la paleta básica de Fase 1 y con patrones impresos.
 */
export const HAMA_MIDI_COLORS: readonly BeadColor[] = [
  { id: '01', code: '01', name: 'Blanco', hex: '#F7F7F5', symbol: '1', finish: 'solid' },
  { id: '77', code: '77', name: 'Blanco nube', hex: '#ECEAE4', symbol: 'W', finish: 'solid' },
  { id: '02', code: '02', name: 'Crema', hex: '#F3E5AB', symbol: 'E', finish: 'solid' },
  { id: '43', code: '43', name: 'Amarillo pastel', hex: '#F3EE7E', symbol: 'Y', finish: 'solid' },
  { id: '03', code: '03', name: 'Amarillo', hex: '#F7CC1B', symbol: 'A', finish: 'solid' },
  { id: '60', code: '60', name: 'Amarillo miel', hex: '#FFA515', symbol: 'H', finish: 'solid' },
  { id: '04', code: '04', name: 'Naranja', hex: '#FF6B10', symbol: 'O', finish: 'solid' },
  { id: '44', code: '44', name: 'Salmón pastel', hex: '#F48C8C', symbol: 'X', finish: 'solid' },
  { id: '05', code: '05', name: 'Rojo', hex: '#D6242E', symbol: 'R', finish: 'solid' },
  { id: '33', code: '33', name: 'Rojo cereza', hex: '#E12D4F', symbol: 'Q', finish: 'solid' },
  { id: '29', code: '29', name: 'Burdeos', hex: '#A62447', symbol: 'U', finish: 'solid' },
  { id: '22', code: '22', name: 'Rojo oscuro', hex: '#8B1D33', symbol: 'D', finish: 'solid' },
  { id: '30', code: '30', name: 'Granate oscuro', hex: '#66172C', symbol: 'J', finish: 'solid' },
  { id: '48', code: '48', name: 'Rosa pastel', hex: '#FBCDE6', symbol: 'p', finish: 'solid' },
  { id: '95', code: '95', name: 'Rosa palo', hex: '#F3A8C1', symbol: 's', finish: 'solid' },
  { id: '06', code: '06', name: 'Rosa', hex: '#EE6FA7', symbol: 'S', finish: 'solid' },
  { id: '32', code: '32', name: 'Rosa fucsia neón', hex: '#FF3B9A', symbol: 'F', finish: 'neon' },
  { id: '45', code: '45', name: 'Lavanda pastel', hex: '#9B8CE0', symbol: 'v', finish: 'solid' },
  { id: '07', code: '07', name: 'Morado', hex: '#8652C2', symbol: 'M', finish: 'solid' },
  { id: '82', code: '82', name: 'Ciruela', hex: '#5E2750', symbol: 'm', finish: 'solid' },
  { id: '83', code: '83', name: 'Azul marino', hex: '#272066', symbol: 'Z', finish: 'solid' },
  { id: '08', code: '08', name: 'Azul', hex: '#1D6BC2', symbol: 'B', finish: 'solid' },
  { id: '09', code: '09', name: 'Azul claro', hex: '#199FE8', symbol: 'C', finish: 'solid' },
  { id: '49', code: '49', name: 'Azul cielo', hex: '#4DB8E8', symbol: 'c', finish: 'solid' },
  { id: '46', code: '46', name: 'Azul pastel', hex: '#89C4F4', symbol: 'b', finish: 'solid' },
  { id: '31', code: '31', name: 'Turquesa', hex: '#1AB4D4', symbol: 'I', finish: 'solid' },
  { id: '98', code: '98', name: 'Menta', hex: '#5CC8B0', symbol: 'i', finish: 'solid' },
  { id: '47', code: '47', name: 'Verde pastel', hex: '#8CE0A0', symbol: 'P', finish: 'solid' },
  { id: '37', code: '37', name: 'Verde lima neón', hex: '#36D63A', symbol: 'f', finish: 'neon' },
  { id: '11', code: '11', name: 'Verde claro', hex: '#4AC767', symbol: 'g', finish: 'solid' },
  { id: '10', code: '10', name: 'Verde', hex: '#13A552', symbol: 'V', finish: 'solid' },
  { id: '28', code: '28', name: 'Verde oscuro', hex: '#165B33', symbol: 'w', finish: 'solid' },
  { id: '84', code: '84', name: 'Verde oliva', hex: '#6B7B3C', symbol: 'o', finish: 'solid' },
  { id: '26', code: '26', name: 'Carne', hex: '#F6D0B1', symbol: 'K', finish: 'solid' },
  { id: '27', code: '27', name: 'Beige', hex: '#DEC29B', symbol: 'k', finish: 'solid' },
  { id: '75', code: '75', name: 'Caramelo', hex: '#C87D32', symbol: 'a', finish: 'solid' },
  { id: '21', code: '21', name: 'Marrón claro', hex: '#B8743B', symbol: 'L', finish: 'solid' },
  { id: '20', code: '20', name: 'Marrón rojizo', hex: '#A33D18', symbol: 'r', finish: 'solid' },
  { id: '76', code: '76', name: 'Marrón nuez', hex: '#7A4928', symbol: 't', finish: 'solid' },
  { id: '12', code: '12', name: 'Marrón', hex: '#5C3422', symbol: 'T', finish: 'solid' },
  { id: '70', code: '70', name: 'Gris claro', hex: '#9AAEB0', symbol: '2', finish: 'solid' },
  { id: '17', code: '17', name: 'Gris', hex: '#88929E', symbol: 'G', finish: 'solid' },
  { id: '71', code: '71', name: 'Gris oscuro', hex: '#4B5563', symbol: '3', finish: 'solid' },
  { id: '18', code: '18', name: 'Negro', hex: '#1E2024', symbol: 'N', finish: 'solid' },
  // Neón adicionales
  { id: '34', code: '34', name: 'Amarillo neón', hex: '#F3F24A', symbol: '4', finish: 'neon' },
  { id: '38', code: '38', name: 'Naranja neón', hex: '#FF7F1F', symbol: '5', finish: 'neon' },
  { id: '35', code: '35', name: 'Rojo neón', hex: '#FF4A3D', symbol: '6', finish: 'neon' },
  { id: '36', code: '36', name: 'Azul neón', hex: '#26A9FF', symbol: '7', finish: 'neon' },
  // Translúcidos
  {
    id: '19',
    code: '19',
    name: 'Transparente',
    hex: '#E2E8F0',
    symbol: '0',
    finish: 'translucent',
  },
  {
    id: '14',
    code: '14',
    name: 'Amarillo translúcido',
    hex: '#FACC15',
    symbol: '8',
    finish: 'translucent',
  },
  {
    id: '13',
    code: '13',
    name: 'Rojo translúcido',
    hex: '#DC2626',
    symbol: '9',
    finish: 'translucent',
  },
  {
    id: '24',
    code: '24',
    name: 'Morado translúcido',
    hex: '#7C3AED',
    symbol: '+',
    finish: 'translucent',
  },
  {
    id: '15',
    code: '15',
    name: 'Azul translúcido',
    hex: '#2563EB',
    symbol: '=',
    finish: 'translucent',
  },
  {
    id: '16',
    code: '16',
    name: 'Verde translúcido',
    hex: '#16A34A',
    symbol: '*',
    finish: 'translucent',
  },
  // Perlados / metálicos
  { id: '61', code: '61', name: 'Oro perlado', hex: '#C99A3B', symbol: 'd', finish: 'pearl' },
  { id: '62', code: '62', name: 'Plata perlada', hex: '#B4BEC7', symbol: 'e', finish: 'pearl' },
  { id: '63', code: '63', name: 'Bronce perlado', hex: '#9C6644', symbol: 'h', finish: 'pearl' },
  // Brilla en la oscuridad
  { id: '55', code: '55', name: 'Brilla blanco', hex: '#E7F5D4', symbol: 'u', finish: 'glow' },
  { id: '56', code: '56', name: 'Brilla rojo', hex: '#F3A8A8', symbol: 'x', finish: 'glow' },
  { id: '57', code: '57', name: 'Brilla azul', hex: '#A5D6F7', symbol: 'z', finish: 'glow' },
];

/**
 * Catálogo calibrado IKEA Pyssla (bote clásico de 10 colores + tonos pastel y surtidos).
 */
export const IKEA_PYSSLA_COLORS: readonly BeadColor[] = [
  { id: 'PY01', code: 'PY01', name: 'Blanco', hex: '#F7F7F5', symbol: '1', finish: 'solid' },
  { id: 'PY02', code: 'PY02', name: 'Amarillo', hex: '#F8D127', symbol: 'A', finish: 'solid' },
  { id: 'PY03', code: 'PY03', name: 'Naranja', hex: '#F56E18', symbol: 'O', finish: 'solid' },
  { id: 'PY04', code: 'PY04', name: 'Rojo', hex: '#D62828', symbol: 'R', finish: 'solid' },
  { id: 'PY05', code: 'PY05', name: 'Rosa', hex: '#EC63A4', symbol: 'S', finish: 'solid' },
  { id: 'PY06', code: 'PY06', name: 'Morado', hex: '#7F4BB8', symbol: 'M', finish: 'solid' },
  { id: 'PY07', code: 'PY07', name: 'Azul', hex: '#1E64BE', symbol: 'B', finish: 'solid' },
  { id: 'PY08', code: 'PY08', name: 'Verde', hex: '#1B9A53', symbol: 'V', finish: 'solid' },
  { id: 'PY09', code: 'PY09', name: 'Marrón', hex: '#6D3F27', symbol: 'T', finish: 'solid' },
  { id: 'PY10', code: 'PY10', name: 'Negro', hex: '#1F2126', symbol: 'N', finish: 'solid' },
  // Surtido pastel y complementarios Pyssla
  {
    id: 'PY11',
    code: 'PY11',
    name: 'Amarillo pastel',
    hex: '#F5EE90',
    symbol: 'Y',
    finish: 'solid',
  },
  {
    id: 'PY12',
    code: 'PY12',
    name: 'Melocotón pastel',
    hex: '#F6C7A8',
    symbol: 'K',
    finish: 'solid',
  },
  { id: 'PY13', code: 'PY13', name: 'Rosa pastel', hex: '#F9C6DF', symbol: 'p', finish: 'solid' },
  { id: 'PY14', code: 'PY14', name: 'Lila pastel', hex: '#B49FE6', symbol: 'v', finish: 'solid' },
  { id: 'PY15', code: 'PY15', name: 'Azul cielo', hex: '#6EC5F2', symbol: 'C', finish: 'solid' },
  { id: 'PY16', code: 'PY16', name: 'Turquesa', hex: '#28B8C7', symbol: 'I', finish: 'solid' },
  { id: 'PY17', code: 'PY17', name: 'Verde menta', hex: '#7FD9A8', symbol: 'P', finish: 'solid' },
  { id: 'PY18', code: 'PY18', name: 'Gris claro', hex: '#A5B0BC', symbol: 'G', finish: 'solid' },
];

/**
 * Catálogo calibrado Perler Beads (36 colores principales estándar).
 */
export const PERLER_COLORS: readonly BeadColor[] = [
  { id: 'P01', code: 'P01', name: 'Blanco (White)', hex: '#F8F8F6', symbol: '1', finish: 'solid' },
  { id: 'P02', code: 'P02', name: 'Crema (Cream)', hex: '#F3E7B3', symbol: 'E', finish: 'solid' },
  {
    id: 'P03',
    code: 'P03',
    name: 'Amarillo (Yellow)',
    hex: '#F7D01E',
    symbol: 'A',
    finish: 'solid',
  },
  { id: 'P57', code: 'P57', name: 'Cheddar', hex: '#FFA71A', symbol: 'H', finish: 'solid' },
  {
    id: 'P04',
    code: 'P04',
    name: 'Naranja (Orange)',
    hex: '#F66617',
    symbol: 'O',
    finish: 'solid',
  },
  { id: 'P05', code: 'P05', name: 'Rojo (Red)', hex: '#C8222B', symbol: 'R', finish: 'solid' },
  { id: 'P59', code: 'P59', name: 'Cereza (Cherry)', hex: '#A31B32', symbol: 'D', finish: 'solid' },
  {
    id: 'P83',
    code: 'P83',
    name: 'Rosa bebé (Pink)',
    hex: '#F6B8D3',
    symbol: 'p',
    finish: 'solid',
  },
  {
    id: 'P06',
    code: 'P06',
    name: 'Chicle (Bubblegum)',
    hex: '#EE6EA8',
    symbol: 'S',
    finish: 'solid',
  },
  { id: 'P38', code: 'P38', name: 'Magenta', hex: '#E12D8A', symbol: 'F', finish: 'solid' },
  {
    id: 'P54',
    code: 'P54',
    name: 'Lavanda (Pastel Lavender)',
    hex: '#9D8AE0',
    symbol: 'v',
    finish: 'solid',
  },
  { id: 'P07', code: 'P07', name: 'Morado (Purple)', hex: '#6E42A8', symbol: 'M', finish: 'solid' },
  {
    id: 'P98',
    code: 'P98',
    name: 'Medianoche (Midnight)',
    hex: '#232058',
    symbol: 'Z',
    finish: 'solid',
  },
  {
    id: 'P08',
    code: 'P08',
    name: 'Azul oscuro (Dark Blue)',
    hex: '#1F4B9E',
    symbol: 'B',
    finish: 'solid',
  },
  {
    id: 'P09',
    code: 'P09',
    name: 'Azul claro (Light Blue)',
    hex: '#2A9CE0',
    symbol: 'C',
    finish: 'solid',
  },
  {
    id: 'P52',
    code: 'P52',
    name: 'Azul pastel (Pastel Blue)',
    hex: '#79BBE8',
    symbol: 'b',
    finish: 'solid',
  },
  {
    id: 'P92',
    code: 'P92',
    name: 'Turquesa (Turquoise)',
    hex: '#17A9C4',
    symbol: 'I',
    finish: 'solid',
  },
  { id: 'P91', code: 'P91', name: 'Menta (Mint)', hex: '#68CFAF', symbol: 'i', finish: 'solid' },
  {
    id: 'P53',
    code: 'P53',
    name: 'Verde pastel (Pastel Green)',
    hex: '#86D99A',
    symbol: 'P',
    finish: 'solid',
  },
  {
    id: 'P61',
    code: 'P61',
    name: 'Kiwi lima (Kiwi Lime)',
    hex: '#5BD136',
    symbol: 'f',
    finish: 'solid',
  },
  {
    id: 'P11',
    code: 'P11',
    name: 'Verde claro (Light Green)',
    hex: '#41B862',
    symbol: 'g',
    finish: 'solid',
  },
  {
    id: 'P10',
    code: 'P10',
    name: 'Verde oscuro (Dark Green)',
    hex: '#137A43',
    symbol: 'V',
    finish: 'solid',
  },
  {
    id: 'P80',
    code: 'P80',
    name: 'Verde bosque (Evergreen)',
    hex: '#184A30',
    symbol: 'w',
    finish: 'solid',
  },
  {
    id: 'P33',
    code: 'P33',
    name: 'Melocotón (Peach)',
    hex: '#F5C9A8',
    symbol: 'K',
    finish: 'solid',
  },
  { id: 'P90', code: 'P90', name: 'Arena (Sand)', hex: '#DDBE93', symbol: 'k', finish: 'solid' },
  { id: 'P35', code: 'P35', name: 'Tostado (Tan)', hex: '#C29263', symbol: 'a', finish: 'solid' },
  {
    id: 'P21',
    code: 'P21',
    name: 'Marrón claro (Light Brown)',
    hex: '#9D6538',
    symbol: 'L',
    finish: 'solid',
  },
  { id: 'P20', code: 'P20', name: 'Óxido (Rust)', hex: '#99391A', symbol: 'r', finish: 'solid' },
  { id: 'P12', code: 'P12', name: 'Marrón (Brown)', hex: '#583322', symbol: 'T', finish: 'solid' },
  { id: 'P17', code: 'P17', name: 'Gris (Grey)', hex: '#8B95A1', symbol: 'G', finish: 'solid' },
  {
    id: 'P93',
    code: 'P93',
    name: 'Gris claro (Light Grey)',
    hex: '#B3BDC4',
    symbol: '2',
    finish: 'solid',
  },
  {
    id: 'P92D',
    code: 'P92D',
    name: 'Gris oscuro (Dark Grey)',
    hex: '#4F5763',
    symbol: '3',
    finish: 'solid',
  },
  { id: 'P18', code: 'P18', name: 'Negro (Black)', hex: '#1D1F24', symbol: 'N', finish: 'solid' },
  {
    id: 'P19',
    code: 'P19',
    name: 'Transparente (Clear)',
    hex: '#E3E9F0',
    symbol: '0',
    finish: 'translucent',
  },
  { id: 'P85', code: 'P85', name: 'Oro (Gold)', hex: '#C69738', symbol: 'd', finish: 'pearl' },
  {
    id: 'P75',
    code: 'P75',
    name: 'Brilla verde (Glow Green)',
    hex: '#DCF5C6',
    symbol: 'u',
    finish: 'glow',
  },
];

export const BUILTIN_PALETTES: readonly ColorPalette[] = [
  {
    id: 'hama-midi',
    name: 'Hama Midi',
    brand: 'hama-midi',
    description:
      'Catálogo completo de 60 colores oficiales (sólidos, pastel, neón, translúcidos y perlados).',
    colors: HAMA_MIDI_COLORS,
  },
  {
    id: 'ikea-pyssla',
    name: 'IKEA Pyssla',
    brand: 'ikea-pyssla',
    description: 'Bote clásico de 10 colores y gama pastel/surtida de IKEA Pyssla.',
    colors: IKEA_PYSSLA_COLORS,
  },
  {
    id: 'perler',
    name: 'Perler Beads',
    brand: 'perler',
    description: '36 colores estándar más populares de Perler Beads.',
    colors: PERLER_COLORS,
  },
];

export const BUILTIN_PALETTES_MAP: ReadonlyMap<string, ColorPalette> = new Map(
  BUILTIN_PALETTES.map((palette) => [palette.id, palette]),
);

/**
 * Presets comerciales y domésticos de "Mis colores disponibles".
 * Incluye el maletín de 3 pisos (19 colores) con la selección real de abalorios en casa.
 */
export const INVENTORY_PRESETS: readonly InventoryPreset[] = [
  {
    id: 'hama-maletin-19',
    paletteId: 'hama-midi',
    name: 'Maletín 3 pisos (19 colores)',
    description:
      'Set de 3 cajas: azules, marino, gris claro, lavanda, blanco, negro, verdes, turquesa, rosas, morado, marrón rojizo, carne, rojo, naranja y amarillos.',
    colorIds: [
      '01', // Blanco
      '18', // Negro
      '70', // Gris claro
      '08', // Azul
      '83', // Azul marino
      '09', // Azul claro
      '45', // Lavanda pastel
      '10', // Verde
      '37', // Verde lima neón
      '07', // Morado
      '31', // Turquesa
      '48', // Rosa pastel
      '32', // Rosa fucsia neón
      '20', // Marrón rojizo
      '26', // Carne
      '05', // Rojo
      '04', // Naranja
      '43', // Amarillo pastel
      '60', // Amarillo miel / cheddar
    ],
  },
  {
    id: 'hama-basic-10',
    paletteId: 'hama-midi',
    name: 'Bote básico (10 colores)',
    description: 'Los 10 colores clásicos imprescindibles para empezar.',
    colorIds: ['01', '18', '05', '04', '03', '10', '08', '07', '06', '12'],
  },
  {
    id: 'hama-tub-22',
    paletteId: 'hama-midi',
    name: 'Bote grande (22 colores)',
    description: 'Surtido amplio de bote grande (7000–10000 cuentas).',
    colorIds: [
      '01',
      '02',
      '03',
      '04',
      '05',
      '06',
      '07',
      '08',
      '09',
      '10',
      '11',
      '12',
      '17',
      '18',
      '20',
      '21',
      '22',
      '26',
      '28',
      '31',
      '45',
      '48',
    ],
  },
  {
    id: 'pyssla-classic-10',
    paletteId: 'ikea-pyssla',
    name: 'Bote Pyssla clásico (10 colores)',
    description: 'Los 10 colores del bote tradicional de IKEA.',
    colorIds: ['PY01', 'PY02', 'PY03', 'PY04', 'PY05', 'PY06', 'PY07', 'PY08', 'PY09', 'PY10'],
  },
  {
    id: 'perler-basic-16',
    paletteId: 'perler',
    name: 'Surtido básico Perler (16 colores)',
    description: 'Selección equilibrada para diseños clásicos.',
    colorIds: [
      'P01',
      'P18',
      'P17',
      'P05',
      'P04',
      'P03',
      'P57',
      'P10',
      'P11',
      'P09',
      'P08',
      'P07',
      'P06',
      'P33',
      'P21',
      'P12',
    ],
  },
];

export const DEFAULT_PALETTE_ID = 'hama-midi';
export const DEFAULT_INVENTORY_PRESET_ID = 'hama-maletin-19';
