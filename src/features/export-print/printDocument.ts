import {
  BEAD_SIZE_LABELS,
  formatDimensionsCm,
  getPhysicalDimensions,
  type BeadSize,
  type BoardSpec,
} from '../../domain/boards';
import type { BeadColor } from '../../domain/color';
import type { BeadMap } from '../../domain/drawing';
import {
  buildCalibrationRulerSvgMm,
  buildPrintTileSvgMm,
  computePrintLayout,
  PRINT_MARGIN_MM,
  type PrintTemplateOptions,
} from '../../domain/project';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildPrintableHtmlDocument(params: {
  readonly projectName: string;
  readonly board: BoardSpec;
  readonly beadSize: BeadSize;
  readonly beads: BeadMap;
  readonly colorMap: ReadonlyMap<string, BeadColor>;
  readonly options: PrintTemplateOptions;
}): string {
  const { projectName, board, beadSize, beads, colorMap, options } = params;
  const layout = computePrintLayout(board, beadSize);
  const rulerSvg = buildCalibrationRulerSvgMm();
  const dimsLabel = formatDimensionsCm(getPhysicalDimensions(board, beadSize));
  const totalBeads = Object.keys(beads).length;

  const counts = new Map<string, number>();
  for (const colorId of Object.values(beads)) {
    counts.set(colorId, (counts.get(colorId) ?? 0) + 1);
  }
  const summaryRows = Array.from(counts.entries())
    .map(([id, count]) => ({ color: colorMap.get(id), count }))
    .filter((entry): entry is { color: NonNullable<typeof entry.color>; count: number } =>
      Boolean(entry.color),
    )
    .sort((a, b) => b.count - a.count);

  const tilePagesHtml = layout.tiles
    .map((tile) => {
      const svg = buildPrintTileSvgMm(layout, tile, board, beads, colorMap, options);
      const joinHints: string[] = [];
      if (tile.tileCol + 1 < tile.tilesX) {
        joinHints.push(`Unir derecha → Pág. ${tile.pageNumber + 1}`);
      }
      if (tile.tileRow + 1 < tile.tilesY) {
        joinHints.push(`Unir abajo ↓ Pág. ${tile.pageNumber + tile.tilesX}`);
      }
      return `
      <section class="print-page">
        <header class="page-head">
          <div class="page-meta">
            <strong>${escapeHtml(projectName || 'Perla Pixel')}</strong>
            <span>${escapeHtml(board.name)} · ${BEAD_SIZE_LABELS[beadSize].name} (${layout.beadDiameterMm.toString().replace('.', ',')} mm) · ${dimsLabel}</span>
            <span>Hoja ${tile.pageNumber}/${tile.totalPages}${tile.totalPages > 1 ? ` (Col ${tile.tileCol + 1}, Fila ${tile.tileRow + 1})` : ''}${joinHints.length ? ` · ${joinHints.join(' · ')}` : ''}</span>
          </div>
          <div class="ruler-box">
            <span class="ruler-caption">Regla 1:1 (comprobar 5 cm reales)</span>
            ${rulerSvg}
          </div>
        </header>
        <div class="tile-svg-wrap">${svg}</div>
      </section>`;
    })
    .join('\n');

  const summaryHtml = options.includeSummarySheet
    ? `
    <section class="print-page summary-page">
      <header class="page-head">
        <div class="page-meta">
          <strong>${escapeHtml(projectName || 'Perla Pixel')} — Resumen de abalorios</strong>
          <span>${escapeHtml(board.name)} · ${BEAD_SIZE_LABELS[beadSize].name} · ${dimsLabel} · Total: ${totalBeads} cuentas (${summaryRows.length} colores)</span>
        </div>
      </header>
      <table class="summary-table">
        <thead>
          <tr>
            <th>Muestra</th>
            <th>Código</th>
            <th>Nombre</th>
            <th class="num">Cantidad</th>
          </tr>
        </thead>
        <tbody>
          ${summaryRows
            .map(
              ({ color, count }) => `
            <tr>
              <td><span class="swatch-dot" style="background:${color.hex}"></span></td>
              <td><strong>${escapeHtml(color.code)}</strong></td>
              <td>${escapeHtml(color.name)}</td>
              <td class="num"><strong>${count}</strong></td>
            </tr>`,
            )
            .join('')}
        </tbody>
      </table>
      <p class="print-tip">Consejo: imprime al <strong>100 % (escala real / sin ajustar a página)</strong> y comprueba que la regla superior mide exactamente 5 cm antes de colocar la placa transparente encima.</p>
    </section>`
    : '';

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(projectName || 'Perla Pixel')} — Plantilla 1:1</title>
  <style>
    @page {
      size: A4 ${layout.orientation};
      margin: 0;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
      color: #182230;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .print-page {
      width: ${layout.pageWidthMm}mm;
      height: ${layout.pageHeightMm}mm;
      padding: ${PRINT_MARGIN_MM}mm;
      page-break-after: always;
      break-after: page;
      display: flex;
      flex-direction: column;
      gap: 4mm;
      overflow: hidden;
    }
    .print-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .page-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 6mm;
      border-bottom: 0.35mm solid #cbd5e1;
      padding-bottom: 2.5mm;
      min-height: 18mm;
    }
    .page-meta {
      display: flex;
      flex-direction: column;
      gap: 0.8mm;
      font-size: 9pt;
    }
    .page-meta strong { font-size: 11.5pt; }
    .page-meta span { color: #475569; }
    .ruler-box {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 1mm;
      flex-shrink: 0;
    }
    .ruler-caption {
      font-size: 7.5pt;
      color: #475569;
    }
    .tile-svg-wrap {
      display: flex;
      align-items: flex-start;
      justify-content: flex-start;
    }
    .summary-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10pt;
      margin-top: 2mm;
    }
    .summary-table th, .summary-table td {
      border-bottom: 0.25mm solid #e2e8f0;
      padding: 2mm 3mm;
      text-align: left;
    }
    .summary-table th.num, .summary-table td.num {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .swatch-dot {
      display: inline-block;
      width: 4.5mm;
      height: 4.5mm;
      border-radius: 50%;
      border: 0.3mm solid rgba(15,23,42,0.35);
      vertical-align: middle;
    }
    .print-tip {
      margin-top: 6mm;
      padding: 3mm 4mm;
      background: #f1f5f9;
      border-radius: 2mm;
      font-size: 9pt;
      color: #334155;
    }
  </style>
</head>
<body>
  ${tilePagesHtml}
  ${summaryHtml}
</body>
</html>`;
}

export function openPrintTemplateWindow(html: string): boolean {
  const popup = window.open('', '_blank', 'width=900,height=740');
  if (!popup) return false;
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  popup.focus();
  window.setTimeout(() => {
    popup.print();
  }, 250);
  return true;
}
