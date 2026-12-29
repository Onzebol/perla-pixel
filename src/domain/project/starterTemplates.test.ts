import { describe, expect, it } from 'vitest';
import { createBoard, OWNED_BOARD_KINDS, type BoardConfig } from '../boards';
import { BUILTIN_PALETTES_MAP, INVENTORY_PRESETS } from '../color';
import { STARTER_TEMPLATES } from './starterTemplates';

const ALL_FIXED_BOARD_KINDS: readonly BoardConfig['kind'][] = [
  'square-small',
  'square-medium',
  'square-large',
  'hex-small',
  'hex-medium',
  'hex-large',
  'circle-small',
  'circle-large',
  'heart-small',
  'heart-large',
  'star-small',
  'star-large',
  'flower',
  'cat',
  'bunny',
  'pony',
];

describe('domain/project/starterTemplates — plantillas de ejemplo para cada placa', () => {
  it('cubre todas las bases estándar de la app y ofrece al menos 2 ejemplos para cada placa propia', () => {
    const countsByKind = new Map<BoardConfig['kind'], number>();
    const ids = new Set<string>();

    for (const tpl of STARTER_TEMPLATES) {
      expect(ids.has(tpl.id), `ID duplicado: ${tpl.id}`).toBe(false);
      ids.add(tpl.id);
      countsByKind.set(tpl.boardConfig.kind, (countsByKind.get(tpl.boardConfig.kind) ?? 0) + 1);
    }

    for (const kind of ALL_FIXED_BOARD_KINDS) {
      expect(
        countsByKind.get(kind) ?? 0,
        `Falta al menos una plantilla para la placa ${kind}`,
      ).toBeGreaterThanOrEqual(1);
    }

    for (const ownedKind of OWNED_BOARD_KINDS) {
      expect(
        countsByKind.get(ownedKind) ?? 0,
        `La placa propia ${ownedKind} debería tener al menos 2 plantillas`,
      ).toBeGreaterThanOrEqual(2);
    }
  });

  it('usa únicamente pivotes válidos de cada placa y colores presentes en el maletín de 19 colores', () => {
    const hama = BUILTIN_PALETTES_MAP.get('hama-midi')!;
    const validCatalogColors = new Set(hama.colors.map((c) => c.id));
    const maletin = INVENTORY_PRESETS.find((p) => p.id === 'hama-maletin-19')!;
    const maletinColors = new Set(maletin.colorIds);

    for (const tpl of STARTER_TEMPLATES) {
      const board = createBoard(tpl.boardConfig);
      const entries = Object.entries(tpl.beads);
      expect(entries.length, `Plantilla ${tpl.id} tiene muy pocas cuentas`).toBeGreaterThanOrEqual(
        30,
      );

      const usedColors = new Set<string>();
      for (const [pinId, colorId] of entries) {
        expect(board.pinById.has(pinId), `Pivote inválido ${pinId} en ${tpl.id}`).toBe(true);
        expect(validCatalogColors.has(colorId), `Color inexistente ${colorId} en ${tpl.id}`).toBe(
          true,
        );
        expect(maletinColors.has(colorId), `Color ${colorId} fuera del maletín en ${tpl.id}`).toBe(
          true,
        );
        usedColors.add(colorId);
      }

      expect(
        usedColors.size,
        `Plantilla ${tpl.id} debería usar al menos 3 colores`,
      ).toBeGreaterThanOrEqual(3);
    }
  });
});
