import { BEAD_SIZE_MM, type BeadSize, type BoardSpec, type Pin } from '../boards';
import { getContrastInk, type BeadColor } from '../color';
import type { BeadMap } from '../drawing';

export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;
export const PRINT_MARGIN_MM = 12;
export const HEADER_RESERVE_MM = 26;
export const CALIBRATION_RULER_MM = 50;
export const MM_TO_PDF_POINTS = 72 / 25.4;

export type PageOrientation = 'portrait' | 'landscape';

export interface PhysicalPinMm {
  readonly pin: Pin;
  /** Physical X coordinate in millimeters from board left outer edge. */
  readonly xMm: number;
  /** Physical Y coordinate in millimeters from board top outer edge. */
  readonly yMm: number;
}

export interface PrintPageTile {
  readonly pageNumber: number;
  readonly totalPages: number;
  readonly tileCol: number;
  readonly tileRow: number;
  readonly tilesX: number;
  readonly tilesY: number;
  /** Physical origin of this tile within the full board (mm). */
  readonly originXMm: number;
  readonly originYMm: number;
  /** Usable drawing area on this A4 sheet (mm). */
  readonly areaWidthMm: number;
  readonly areaHeightMm: number;
  /** Pins falling inside this tile, with local coordinates (localXMm, localYMm) ready for 1:1 rendering. */
  readonly pins: ReadonlyArray<{
    readonly pin: Pin;
    readonly localXMm: number;
    readonly localYMm: number;
  }>;
}

export interface PrintLayoutPlan {
  readonly orientation: PageOrientation;
  readonly pageWidthMm: number;
  readonly pageHeightMm: number;
  readonly areaWidthMm: number;
  readonly areaHeightMm: number;
  readonly beadDiameterMm: number;
  readonly boardWidthMm: number;
  readonly boardHeightMm: number;
  readonly tilesX: number;
  readonly tilesY: number;
  readonly tiles: readonly PrintPageTile[];
}

export interface PrintTemplateOptions {
  readonly colorMode: 'color' | 'bw';
  readonly showSymbols: boolean;
  readonly showEmptyPins: boolean;
  readonly includeSummarySheet: boolean;
}

export function mmToPdfPoints(mm: number): number {
  return mm * MM_TO_PDF_POINTS;
}

export function computePhysicalPinsMm(board: BoardSpec, beadSize: BeadSize): PhysicalPinMm[] {
  const beadMm = BEAD_SIZE_MM[beadSize];
  return board.pins.map((pin) => ({
    pin,
    xMm: (pin.x - board.bounds.minX + 0.5) * beadMm,
    yMm: (pin.y - board.bounds.minY + 0.5) * beadMm,
  }));
}

/**
 * Calcula la distribución exacta en hojas A4 a escala física 1:1 en milímetros,
 * eligiendo automáticamente orientación vertical u horizontal para minimizar páginas.
 */
export function computePrintLayout(board: BoardSpec, beadSize: BeadSize): PrintLayoutPlan {
  const beadDiameterMm = BEAD_SIZE_MM[beadSize];
  const boardWidthMm = board.bounds.width * beadDiameterMm;
  const boardHeightMm = board.bounds.height * beadDiameterMm;

  const portraitAreaW = A4_WIDTH_MM - PRINT_MARGIN_MM * 2; // 186 mm
  const portraitAreaH = A4_HEIGHT_MM - PRINT_MARGIN_MM * 2 - HEADER_RESERVE_MM; // 247 mm
  const portraitTilesX = Math.max(1, Math.ceil(boardWidthMm / portraitAreaW));
  const portraitTilesY = Math.max(1, Math.ceil(boardHeightMm / portraitAreaH));
  const portraitCount = portraitTilesX * portraitTilesY;

  const landscapeAreaW = A4_HEIGHT_MM - PRINT_MARGIN_MM * 2; // 273 mm
  const landscapeAreaH = A4_WIDTH_MM - PRINT_MARGIN_MM * 2 - HEADER_RESERVE_MM; // 160 mm
  const landscapeTilesX = Math.max(1, Math.ceil(boardWidthMm / landscapeAreaW));
  const landscapeTilesY = Math.max(1, Math.ceil(boardHeightMm / landscapeAreaH));
  const landscapeCount = landscapeTilesX * landscapeTilesY;

  const useLandscape =
    landscapeCount < portraitCount ||
    (landscapeCount === portraitCount && boardWidthMm > boardHeightMm * 1.15);

  const orientation: PageOrientation = useLandscape ? 'landscape' : 'portrait';
  const pageWidthMm = useLandscape ? A4_HEIGHT_MM : A4_WIDTH_MM;
  const pageHeightMm = useLandscape ? A4_WIDTH_MM : A4_HEIGHT_MM;
  const areaWidthMm = useLandscape ? landscapeAreaW : portraitAreaW;
  const areaHeightMm = useLandscape ? landscapeAreaH : portraitAreaH;
  const tilesX = useLandscape ? landscapeTilesX : portraitTilesX;
  const tilesY = useLandscape ? landscapeTilesY : portraitTilesY;

  const physicalPins = computePhysicalPinsMm(board, beadSize);
  const totalPages = tilesX * tilesY;

  // Center single-page boards nicely inside the printable area while preserving exact 1:1 mm spacing
  const singlePageOffsetX = tilesX === 1 ? Math.max(0, (areaWidthMm - boardWidthMm) / 2) : 0;
  const singlePageOffsetY = tilesY === 1 ? Math.max(0, (areaHeightMm - boardHeightMm) / 2) : 0;

  const tiles: PrintPageTile[] = [];
  let pageNumber = 1;

  for (let tileRow = 0; tileRow < tilesY; tileRow++) {
    for (let tileCol = 0; tileCol < tilesX; tileCol++) {
      const originXMm = tileCol * areaWidthMm;
      const originYMm = tileRow * areaHeightMm;
      const maxXMm = originXMm + areaWidthMm;
      const maxYMm = originYMm + areaHeightMm;

      const tilePins: Array<{ pin: Pin; localXMm: number; localYMm: number }> = [];
      for (const item of physicalPins) {
        const inX =
          item.xMm >= originXMm - 0.001 &&
          (tileCol === tilesX - 1 ? item.xMm <= maxXMm + 0.001 : item.xMm < maxXMm - 0.001);
        const inY =
          item.yMm >= originYMm - 0.001 &&
          (tileRow === tilesY - 1 ? item.yMm <= maxYMm + 0.001 : item.yMm < maxYMm - 0.001);
        if (inX && inY) {
          tilePins.push({
            pin: item.pin,
            localXMm: item.xMm - originXMm + singlePageOffsetX,
            localYMm: item.yMm - originYMm + singlePageOffsetY,
          });
        }
      }

      tiles.push({
        pageNumber,
        totalPages,
        tileCol,
        tileRow,
        tilesX,
        tilesY,
        originXMm,
        originYMm,
        areaWidthMm,
        areaHeightMm,
        pins: tilePins,
      });
      pageNumber++;
    }
  }

  return {
    orientation,
    pageWidthMm,
    pageHeightMm,
    areaWidthMm,
    areaHeightMm,
    beadDiameterMm,
    boardWidthMm,
    boardHeightMm,
    tilesX,
    tilesY,
    tiles,
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Genera el SVG vectorial exacto en milímetros (1:1) de una hoja de la plantilla,
 * incluyendo los pivotes, las cuentas, marcas de unión multi-hoja y guías multi-placa.
 */
export function buildPrintTileSvgMm(
  layout: PrintLayoutPlan,
  tile: PrintPageTile,
  board: BoardSpec,
  beads: BeadMap,
  colorMap: ReadonlyMap<string, BeadColor>,
  options: PrintTemplateOptions,
): string {
  const r = layout.beadDiameterMm * 0.46;
  const holeR = layout.beadDiameterMm * 0.14;
  const emptyR = layout.beadDiameterMm * 0.14;
  const fontSize = Math.max(1.3, layout.beadDiameterMm * 0.36);

  const elements: string[] = [];

  // Subtle tile boundary + alignment crosshairs when splitting across multiple A4 sheets
  if (tile.tilesX > 1 || tile.tilesY > 1) {
    elements.push(
      `<rect x="0.2" y="0.2" width="${(tile.areaWidthMm - 0.4).toFixed(2)}" height="${(tile.areaHeightMm - 0.4).toFixed(2)}" fill="none" stroke="#94A3B8" stroke-width="0.25" stroke-dasharray="2 2" />`,
    );
    const cross = 4;
    const corners: Array<[number, number]> = [
      [0, 0],
      [tile.areaWidthMm, 0],
      [0, tile.areaHeightMm],
      [tile.areaWidthMm, tile.areaHeightMm],
    ];
    for (const [cx, cy] of corners) {
      elements.push(
        `<path d="M ${(cx - cross).toFixed(2)} ${cy.toFixed(2)} H ${(cx + cross).toFixed(2)} M ${cx.toFixed(2)} ${(cy - cross).toFixed(2)} V ${(cy + cross).toFixed(2)}" stroke="#0F766E" stroke-width="0.35" />`,
      );
    }
  }

  // Multi-plate 29x29 join guide lines in exact mm
  if (
    board.plateSize &&
    board.platesX &&
    board.platesY &&
    (board.platesX > 1 || board.platesY > 1)
  ) {
    const singleOffsetX =
      tile.tilesX === 1 ? Math.max(0, (tile.areaWidthMm - layout.boardWidthMm) / 2) : 0;
    const singleOffsetY =
      tile.tilesY === 1 ? Math.max(0, (tile.areaHeightMm - layout.boardHeightMm) / 2) : 0;

    for (let px = 1; px < board.platesX; px++) {
      const lineX = px * board.plateSize * layout.beadDiameterMm - tile.originXMm + singleOffsetX;
      if (lineX >= 0 && lineX <= tile.areaWidthMm) {
        elements.push(
          `<line x1="${lineX.toFixed(3)}" y1="0" x2="${lineX.toFixed(3)}" y2="${tile.areaHeightMm.toFixed(2)}" stroke="#0F766E" stroke-width="0.4" stroke-dasharray="2 1.5" />`,
        );
      }
    }
    for (let py = 1; py < board.platesY; py++) {
      const lineY = py * board.plateSize * layout.beadDiameterMm - tile.originYMm + singleOffsetY;
      if (lineY >= 0 && lineY <= tile.areaHeightMm) {
        elements.push(
          `<line x1="0" y1="${lineY.toFixed(3)}" x2="${tile.areaWidthMm.toFixed(2)}" y2="${lineY.toFixed(3)}" stroke="#0F766E" stroke-width="0.4" stroke-dasharray="2 1.5" />`,
        );
      }
    }
  }

  // Pins & beads at exact 1:1 mm coordinates
  for (const { pin, localXMm, localYMm } of tile.pins) {
    const x = localXMm.toFixed(3);
    const y = localYMm.toFixed(3);
    const colorId = beads[pin.id];
    const color = colorId ? colorMap.get(colorId) : undefined;

    if (!color) {
      if (options.showEmptyPins) {
        elements.push(
          `<circle cx="${x}" cy="${y}" r="${emptyR.toFixed(3)}" fill="none" stroke="#CBD5E1" stroke-width="0.22" />`,
        );
      }
      continue;
    }

    const fill = options.colorMode === 'color' ? color.hex : '#FFFFFF';
    const stroke = options.colorMode === 'color' ? 'rgba(15,23,42,0.35)' : '#1E293B';
    elements.push(
      `<circle cx="${x}" cy="${y}" r="${r.toFixed(3)}" fill="${fill}" stroke="${stroke}" stroke-width="0.25" />`,
    );

    if (!options.showSymbols) {
      elements.push(
        `<circle cx="${x}" cy="${y}" r="${holeR.toFixed(3)}" fill="#FFFFFF" stroke="${stroke}" stroke-width="0.18" />`,
      );
    } else {
      const ink = options.colorMode === 'color' ? getContrastInk(color.hex) : '#111827';
      const label = layout.beadDiameterMm >= 4.5 ? color.code : color.symbol;
      elements.push(
        `<text x="${x}" y="${(localYMm + fontSize * 0.34).toFixed(3)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="${fontSize.toFixed(2)}" font-weight="700" fill="${ink}">${escapeXml(label)}</text>`,
      );
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${tile.areaWidthMm}mm" height="${tile.areaHeightMm}mm" viewBox="0 0 ${tile.areaWidthMm} ${tile.areaHeightMm}">${elements.join('')}</svg>`;
}

/**
 * Regla vectorial de calibración de exactamente 50 mm (5 cm) para verificar
 * que la impresora imprimió al 100 % sin escalado.
 */
export function buildCalibrationRulerSvgMm(): string {
  const ticks: string[] = [];
  for (let mm = 0; mm <= CALIBRATION_RULER_MM; mm++) {
    const isCm = mm % 10 === 0;
    const isHalf = mm % 5 === 0;
    const h = isCm ? 4.2 : isHalf ? 2.8 : 1.7;
    ticks.push(
      `<line x1="${mm + 2}" y1="0" x2="${mm + 2}" y2="${h}" stroke="#182230" stroke-width="${isCm ? 0.35 : 0.2}" />`,
    );
    if (isCm) {
      ticks.push(
        `<text x="${mm + 2}" y="7.4" text-anchor="middle" font-family="system-ui, sans-serif" font-size="2.5" font-weight="600" fill="#182230">${mm / 10}${mm === 50 ? ' cm' : ''}</text>`,
      );
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="56mm" height="9mm" viewBox="0 0 56 9"><line x1="2" y1="0.18" x2="52" y2="0.18" stroke="#182230" stroke-width="0.35" />${ticks.join('')}</svg>`;
}
