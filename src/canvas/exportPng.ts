import {
  formatDimensionsCm,
  getPhysicalDimensions,
  type BeadSize,
  type BoardSpec,
} from '../domain/boards';
import type { BeadColor } from '../domain/color';
import type { BeadMap, ViewMode } from '../domain/drawing';
import { fitBoardToViewport } from './camera';
import { renderBoard } from './renderer';

export interface ExportPngOptions {
  readonly board: BoardSpec;
  readonly beads: BeadMap;
  readonly colorMap: ReadonlyMap<string, BeadColor>;
  readonly beadSize: BeadSize;
  readonly projectName: string;
  readonly viewMode: ViewMode;
  readonly showSymbols: boolean;
  readonly includeLegend: boolean;
}

/**
 * Renderiza el patrón en alta resolución sobre un Canvas fuera de pantalla
 * y devuelve un Data URL `image/png` listo para descargar o previsualizar.
 */
export function renderBoardToPngDataUrl(options: ExportPngOptions): string | null {
  const { board, beads, colorMap, beadSize, projectName, viewMode, showSymbols, includeLegend } =
    options;

  const maxSpan = Math.max(1, board.bounds.width, board.bounds.height);
  const beadPx = Math.max(14, Math.min(36, Math.floor(2000 / maxSpan)));
  const boardPad = 36;
  const boardCanvasW = Math.ceil(board.bounds.width * beadPx + boardPad * 2);
  const boardCanvasH = Math.ceil(board.bounds.height * beadPx + boardPad * 2);

  // Build color counts for legend
  const counts = new Map<string, number>();
  for (const colorId of Object.values(beads)) {
    counts.set(colorId, (counts.get(colorId) ?? 0) + 1);
  }
  const legendEntries = Array.from(counts.entries())
    .map(([id, count]) => ({ color: colorMap.get(id), count }))
    .filter((entry): entry is { color: NonNullable<typeof entry.color>; count: number } =>
      Boolean(entry.color),
    )
    .sort((a, b) => b.count - a.count);

  const legendCols = Math.max(2, Math.min(4, Math.floor(boardCanvasW / 210)));
  const legendRows = includeLegend ? Math.ceil(Math.max(1, legendEntries.length) / legendCols) : 0;
  const headerH = includeLegend ? 68 : 0;
  const legendH = includeLegend ? headerH + legendRows * 32 + 28 : 0;

  const totalW = Math.max(boardCanvasW, includeLegend ? 560 : boardCanvasW);
  const totalH = boardCanvasH + legendH;

  const canvas = document.createElement('canvas');
  canvas.width = totalW;
  canvas.height = totalH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Crisp light workbench background
  ctx.fillStyle = '#EEF2F6';
  ctx.fillRect(0, 0, totalW, totalH);

  // Render board centered in top area
  const camera = fitBoardToViewport(board, totalW, boardCanvasH, boardPad);
  renderBoard(ctx, {
    board,
    beads,
    palette: colorMap,
    camera,
    viewportWidth: totalW,
    viewportHeight: boardCanvasH,
    viewMode,
    showSymbols,
    symmetry: 'none',
  });

  if (includeLegend) {
    const ly = boardCanvasH;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, ly, totalW, legendH);
    ctx.strokeStyle = '#D8E1EB';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, ly);
    ctx.lineTo(totalW, ly);
    ctx.stroke();

    const totalBeads = Object.keys(beads).length;
    const dims = formatDimensionsCm(getPhysicalDimensions(board, beadSize));

    ctx.fillStyle = '#182230';
    ctx.font = '700 20px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(projectName || 'Perla Pixel', 24, ly + 16);

    ctx.fillStyle = '#5B6B7F';
    ctx.font = '500 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `${board.name} · ${dims} · ${totalBeads} cuentas (${legendEntries.length} colores)`,
      24,
      ly + 44,
    );

    const colW = (totalW - 48) / legendCols;
    for (let i = 0; i < legendEntries.length; i++) {
      const { color, count } = legendEntries[i];
      const col = i % legendCols;
      const row = Math.floor(i / legendCols);
      const x = 24 + col * colW;
      const y = ly + headerH + row * 32 + 12;

      // Bead circle with hole
      ctx.beginPath();
      ctx.arc(x + 9, y, 8, 0, Math.PI * 2);
      ctx.fillStyle = color.hex;
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x + 9, y, 2.7, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      ctx.fillStyle = '#182230';
      ctx.font = '600 13px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${color.code} ${color.name}`, x + 24, y);

      ctx.fillStyle = '#0F766E';
      ctx.font = '700 13px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(String(count), x + colW - 14, y);
      ctx.textAlign = 'left';
    }
  }

  return canvas.toDataURL('image/png');
}

export function triggerFileDownload(href: string, filename: string): void {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
