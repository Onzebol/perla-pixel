import { describe, expect, it } from 'vitest';
import {
  BEAD_SIZE_MM,
  createBoard,
  formatDimensionsCm,
  getPhysicalDimensions,
  getShapedBoardOutline,
  hitTest,
  normalizeBoardConfig,
  type BoardConfig,
  type BoardSpec,
  type RoundedPolygonVertex,
} from './index';

function isPointInsidePolygon(
  x: number,
  y: number,
  polygon: readonly RoundedPolygonVertex[],
): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function minDistanceToPolygonEdges(
  x: number,
  y: number,
  polygon: readonly RoundedPolygonVertex[],
): number {
  let minDist = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const lenSq = abx * abx + aby * aby;
    const t = lenSq > 0 ? Math.max(0, Math.min(1, ((x - a.x) * abx + (y - a.y) * aby) / lenSq)) : 0;
    const px = a.x + t * abx;
    const py = a.y + t * aby;
    const dist = Math.hypot(x - px, y - py);
    if (dist < minDist) minDist = dist;
  }
  return minDist;
}

function polygonArea(polygon: readonly RoundedPolygonVertex[]): number {
  let sum = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

function assertGraphConsistency(board: BoardSpec) {
  expect(board.pins.length).toBe(board.pinById.size);
  expect(board.pins.length).toBeGreaterThan(0);

  for (const pin of board.pins) {
    // No self-loops and no duplicate neighbors
    const unique = new Set(pin.neighbors);
    expect(unique.size).toBe(pin.neighbors.length);
    expect(unique.has(pin.id)).toBe(false);

    // Every neighbor exists and is symmetric
    for (const neighborId of pin.neighbors) {
      const neighbor = board.pinById.get(neighborId);
      expect(neighbor, `Missing neighbor ${neighborId} of ${pin.id}`).toBeDefined();
      expect(
        neighbor!.neighbors.includes(pin.id),
        `Asymmetric edge ${pin.id} -> ${neighborId}`,
      ).toBe(true);
    }
  }

  // Entire board is a single connected component
  const visited = new Set<string>();
  const queue = [board.pins[0].id];
  visited.add(board.pins[0].id);

  while (queue.length > 0) {
    const current = queue.shift()!;
    const pin = board.pinById.get(current)!;
    for (const nextId of pin.neighbors) {
      if (!visited.has(nextId)) {
        visited.add(nextId);
        queue.push(nextId);
      }
    }
  }

  expect(visited.size).toBe(board.pins.length);
}

describe('domain/boards — generadores de bases', () => {
  it('genera bases cuadradas pequeña, estándar, multi-placa y personalizada con conteos exactos', () => {
    const small = createBoard({ kind: 'square-small' });
    expect(small.pins).toHaveLength(196);
    expect(small.cols).toBe(14);
    expect(small.rows).toBe(14);
    expect(small.bounds).toEqual({
      minX: 0,
      maxX: 13,
      minY: 0,
      maxY: 13,
      width: 14,
      height: 14,
      centerX: 6.5,
      centerY: 6.5,
    });
    assertGraphConsistency(small);

    const large = createBoard({ kind: 'square-large' });
    expect(large.pins).toHaveLength(841);
    expect(large.pinById.get('0,0')?.neighbors).toHaveLength(2);
    expect(large.pinById.get('14,14')?.neighbors).toHaveLength(4);
    assertGraphConsistency(large);

    const multi = createBoard({ kind: 'square-multi', platesX: 2, platesY: 3 });
    expect(multi.cols).toBe(58);
    expect(multi.rows).toBe(87);
    expect(multi.pins).toHaveLength(58 * 87);
    expect(multi.plateSize).toBe(29);
    expect(multi.pinById.get('28,28')?.plateX).toBe(0);
    expect(multi.pinById.get('29,29')?.plateX).toBe(1);
    expect(multi.pinById.get('29,58')?.plateY).toBe(2);
    assertGraphConsistency(multi);

    const custom = createBoard({ kind: 'square-custom', width: 20, height: 12 });
    expect(custom.pins).toHaveLength(240);
    expect(custom.bounds.width).toBe(20);
    expect(custom.bounds.height).toBe(12);
    assertGraphConsistency(custom);
  });

  it('normaliza límites de configuraciones personalizadas y multi-placa', () => {
    expect(normalizeBoardConfig({ kind: 'square-custom', width: 2, height: 999 })).toEqual({
      kind: 'square-custom',
      width: 5,
      height: 150,
    });
    expect(normalizeBoardConfig({ kind: 'square-multi', platesX: 0, platesY: 10 })).toEqual({
      kind: 'square-multi',
      platesX: 1,
      platesY: 6,
    });
  });

  it('genera bases hexagonales con la fórmula exacta 1 + 3·R·(R-1) y paso √3/2', () => {
    const hexSmall = createBoard({ kind: 'hex-small' });
    const hexMed = createBoard({ kind: 'hex-medium' });
    const hexLarge = createBoard({ kind: 'hex-large' });

    expect(hexSmall.pins).toHaveLength(169); // R=8: 1 + 3*8*7
    expect(hexMed.pins).toHaveLength(469); // R=13: 1 + 3*13*12
    expect(hexLarge.pins).toHaveLength(721); // R=16: 1 + 3*16*15

    const center = hexSmall.pinById.get('0,0')!;
    expect(center.neighbors).toHaveLength(6);
    for (const nId of center.neighbors) {
      const n = hexSmall.pinById.get(nId)!;
      expect(Math.hypot(n.x - center.x, n.y - center.y)).toBeCloseTo(1.0, 10);
    }

    // Fila desplazada media cuenta y paso vertical √3/2
    const row1 = hexSmall.pinById.get('0,1')!;
    expect(row1.x).toBeCloseTo(0.5, 10);
    expect(row1.y).toBeCloseTo(Math.sqrt(3) / 2, 10);

    assertGraphConsistency(hexSmall);
    assertGraphConsistency(hexMed);
    assertGraphConsistency(hexLarge);
  });

  it('genera bases circulares concéntricas con 169 y 631 pivotes', () => {
    const circleSmall = createBoard({ kind: 'circle-small' });
    const circleLarge = createBoard({ kind: 'circle-large' });

    expect(circleSmall.pins).toHaveLength(169); // 1 + 6*(1..7)
    expect(circleLarge.pins).toHaveLength(631); // 1 + 6*(1..14)

    const center = circleSmall.pinById.get('0,0')!;
    expect(center.neighbors).toHaveLength(6);

    // Every pin in ring 1 sits at radius 1.0
    for (let i = 0; i < 6; i++) {
      const p = circleSmall.pinById.get(`1,${i}`)!;
      expect(Math.hypot(p.x, p.y)).toBeCloseTo(1.0, 10);
    }

    assertGraphConsistency(circleSmall);
    assertGraphConsistency(circleLarge);
  });

  it('genera siluetas temáticas simétricas y conexas (corazón y estrella)', () => {
    const heartSmall = createBoard({ kind: 'heart-small' });
    const heartLarge = createBoard({ kind: 'heart-large' });
    const starSmall = createBoard({ kind: 'star-small' });
    const starLarge = createBoard({ kind: 'star-large' });

    expect(heartSmall.pins).toHaveLength(169);
    expect(heartLarge.pins.length).toBeGreaterThanOrEqual(280);
    expect(starSmall.pins).toHaveLength(181);
    expect(starLarge.pins).toHaveLength(253);

    for (const board of [heartSmall, heartLarge, starSmall, starLarge]) {
      assertGraphConsistency(board);
      // Left-right mirror symmetry around centerX
      for (const pin of board.pins) {
        const mirroredX = 2 * board.bounds.centerX - pin.x;
        const mirrored = hitTest(board, mirroredX, pin.y, 0.05);
        expect(mirrored, `Missing mirrored pin for ${pin.id} on ${board.id}`).not.toBeNull();
      }
    }
  });

  it('resuelve hitTest correctamente en cualquier geometría y respeta maxDistance', () => {
    const configs: BoardConfig[] = [
      { kind: 'square-large' },
      { kind: 'hex-medium' },
      { kind: 'circle-large' },
      { kind: 'heart-small' },
      { kind: 'star-small' },
    ];

    for (const config of configs) {
      const board = createBoard(config);
      const sample = board.pins[Math.floor(board.pins.length / 2)];

      expect(hitTest(board, sample.x, sample.y)?.id).toBe(sample.id);
      expect(hitTest(board, sample.x + 0.2, sample.y - 0.15)?.id).toBe(sample.id);
      expect(hitTest(board, board.bounds.maxX + 5, board.bounds.maxY + 5)).toBeNull();
    }
  });

  it('calcula dimensiones físicas reales en mm y cm según el tamaño de cuenta', () => {
    const standard = createBoard({ kind: 'square-large' });
    expect(BEAD_SIZE_MM.midi).toBe(5);
    expect(BEAD_SIZE_MM.mini).toBe(2.5);
    expect(BEAD_SIZE_MM.maxi).toBe(10);

    const midiDims = getPhysicalDimensions(standard, 'midi');
    expect(midiDims).toEqual({
      widthMm: 145,
      heightMm: 145,
      widthCm: 14.5,
      heightCm: 14.5,
    });
    expect(formatDimensionsCm(midiDims)).toBe('14,5 × 14,5 cm');

    const miniDims = getPhysicalDimensions(standard, 'mini');
    expect(miniDims.widthCm).toBeCloseTo(7.25, 5);

    const maxiDims = getPhysicalDimensions(standard, 'maxi');
    expect(maxiDims.widthCm).toBeCloseTo(29, 5);
  });

  it('genera las placas reales calcadas (cuadrada 21×21, flor de 7 pétalos, gato, conejo y poni) conexas y válidas', () => {
    const sqMed = createBoard({ kind: 'square-medium' });
    expect(sqMed.pins).toHaveLength(441);
    expect(sqMed.cols).toBe(21);
    expect(sqMed.rows).toBe(21);
    assertGraphConsistency(sqMed);

    const flower = createBoard({ kind: 'flower' });
    expect(flower.pins).toHaveLength(130);
    assertGraphConsistency(flower);

    const cat = createBoard({ kind: 'cat' });
    expect(cat.pins).toHaveLength(189);
    assertGraphConsistency(cat);

    const bunny = createBoard({ kind: 'bunny' });
    expect(bunny.pins).toHaveLength(173);
    assertGraphConsistency(bunny);

    const pony = createBoard({ kind: 'pony' });
    expect(pony.pins).toHaveLength(355);
    assertGraphConsistency(pony);
  });

  it('calcula contornos poligonales con forma real para corazón grande y estrella (las siluetas calcadas usan base orgánica)', () => {
    expect(getShapedBoardOutline(createBoard({ kind: 'square-large' }))).toBeNull();
    expect(getShapedBoardOutline(createBoard({ kind: 'hex-small' }))).toBeNull();
    expect(getShapedBoardOutline(createBoard({ kind: 'circle-small' }))).toBeNull();
    expect(getShapedBoardOutline(createBoard({ kind: 'heart-small' }))).toBeNull();
    expect(getShapedBoardOutline(createBoard({ kind: 'cat' }))).toBeNull();

    const cases: Array<{
      config: BoardConfig;
      expectedVertices: number;
      maxFillRatio: number;
    }> = [
      { config: { kind: 'heart-large' }, expectedVertices: 10, maxFillRatio: 0.82 },
      { config: { kind: 'star-small' }, expectedVertices: 12, maxFillRatio: 0.65 },
      { config: { kind: 'star-large' }, expectedVertices: 12, maxFillRatio: 0.65 },
    ];

    for (const { config, expectedVertices, maxFillRatio } of cases) {
      const board = createBoard(config);
      const outline = getShapedBoardOutline(board);
      expect(outline, `Expected outline for ${config.kind}`).not.toBeNull();
      expect(outline!).toHaveLength(expectedVertices);

      for (const pin of board.pins) {
        expect(
          isPointInsidePolygon(pin.x, pin.y, outline!),
          `Pin ${pin.id} on ${config.kind} should lie inside shaped outline`,
        ).toBe(true);
        const edgeDist = minDistanceToPolygonEdges(pin.x, pin.y, outline!);
        expect(
          edgeDist,
          `Pin ${pin.id} on ${config.kind} too close to outline edge`,
        ).toBeGreaterThanOrEqual(0.68);
      }

      // El contorno sigue la silueta real y no el rectángulo envolvente
      const boxArea = (board.bounds.width + 1.44) * (board.bounds.height + 1.44);
      expect(polygonArea(outline!) / boxArea).toBeLessThan(maxFillRatio);
    }
  });
});
