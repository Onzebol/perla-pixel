import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import zlib from 'node:zlib';
import { createServer } from 'vite';

const ROOT = path.resolve(import.meta.dirname, '../..');
const DEFAULT_SAMPLES_DIR = path.join(import.meta.dirname, 'samples');
const OUTPUT_DIR = path.join(import.meta.dirname, 'output');

// ── Minimal zero-dependency PNG encoder ─────────────────────────────────────

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ── Image decoder via Windows System.Drawing (supports PNG, JPG, GIF, BMP) ──

function decodeImageFile(filePath, maxSide = 512) {
  const tempBin = path.join(OUTPUT_DIR, `.__decode_${process.pid}_${Date.now()}.rgba`);
  const psScript = `
Add-Type -AssemblyName System.Drawing
$img = [System.Drawing.Image]::FromFile($env:EVAL_SRC)
$scale = [Math]::Min(1.0, [double]$env:EVAL_MAX / [Math]::Max($img.Width, $img.Height))
$w = [Math]::Max(1, [int][Math]::Round($img.Width * $scale))
$h = [Math]::Max(1, [int][Math]::Round($img.Height * $scale))
$bmp = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.DrawImage($img, 0, 0, $w, $h)
$g.Dispose()
$img.Dispose()
$rect = New-Object System.Drawing.Rectangle(0, 0, $w, $h)
$bd = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$bytes = New-Object byte[] ($w * $h * 4)
[System.Runtime.InteropServices.Marshal]::Copy($bd.Scan0, $bytes, 0, $bytes.Length)
$bmp.UnlockBits($bd)
$bmp.Dispose()
for ($i = 0; $i -lt $bytes.Length; $i += 4) {
  $b = $bytes[$i]
  $r = $bytes[$i + 2]
  $bytes[$i] = $r
  $bytes[$i + 2] = $b
}
[System.IO.File]::WriteAllBytes($env:EVAL_OUT, $bytes)
Write-Output "$w,$h"
`;
  const dims = execFileSync('powershell', ['-NoProfile', '-Command', psScript], {
    encoding: 'utf8',
    env: {
      ...process.env,
      EVAL_SRC: filePath,
      EVAL_OUT: tempBin,
      EVAL_MAX: String(maxSide),
    },
  }).trim();

  const [width, height] = dims.split(',').map(Number);
  const raw = fs.readFileSync(tempBin);
  fs.unlinkSync(tempBin);
  return {
    width,
    height,
    data: new Uint8ClampedArray(raw.buffer, raw.byteOffset, raw.byteLength),
  };
}

// ── Synthetic transparent PNG sample generator ──────────────────────────────

function ensureSyntheticAlphaSample(samplesDir) {
  const outPath = path.join(samplesDir, '06-corazon-transparente.png');
  if (fs.existsSync(outPath)) return;

  const size = 128;
  const rgba = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Normalized heart curve in [-1.35, 1.35]
      const nx = ((x + 0.5) / size - 0.5) * 2.6;
      const ny = -(((y + 0.5) / size - 0.52) * 2.6);
      const v = Math.pow(nx * nx + ny * ny - 1, 3) - nx * nx * ny * ny * ny;
      const idx = (y * size + x) * 4;
      if (v <= 0) {
        // Glossy red heart with white highlight and dark outline
        const isBorder = v > -0.18;
        const isHighlight = Math.hypot(nx + 0.42, ny - 0.42) < 0.22;
        if (isBorder) {
          rgba[idx] = 139;
          rgba[idx + 1] = 29;
          rgba[idx + 2] = 51;
          rgba[idx + 3] = 255;
        } else if (isHighlight) {
          rgba[idx] = 255;
          rgba[idx + 1] = 245;
          rgba[idx + 2] = 245;
          rgba[idx + 3] = 255;
        } else {
          rgba[idx] = 224;
          rgba[idx + 1] = 36;
          rgba[idx + 2] = 46;
          rgba[idx + 3] = 255;
        }
      }
    }
  }
  fs.writeFileSync(outPath, encodePng(size, size, rgba));
}

// ── Software realistic bead renderer (for visual PNG verification) ──────────

function hexToRgb(hex) {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function renderBeadPatternPng(board, beads, colorMap, size = 320) {
  const rgba = Buffer.alloc(size * size * 4);
  // Fill soft workbench background (#EEF2F6)
  for (let i = 0; i < size * size; i++) {
    rgba[i * 4] = 238;
    rgba[i * 4 + 1] = 242;
    rgba[i * 4 + 2] = 246;
    rgba[i * 4 + 3] = 255;
  }

  const pad = 16;
  const usable = size - pad * 2;
  const scale = Math.min(
    usable / Math.max(1, board.bounds.width),
    usable / Math.max(1, board.bounds.height),
  );
  const offsetX = size / 2 - board.bounds.centerX * scale;
  const offsetY = size / 2 - board.bounds.centerY * scale;

  // Draw crisp white pegboard backing rectangle
  const bMinX = Math.max(0, Math.floor(offsetX + (board.bounds.minX - 0.65) * scale));
  const bMaxX = Math.min(size - 1, Math.ceil(offsetX + (board.bounds.maxX + 0.65) * scale));
  const bMinY = Math.max(0, Math.floor(offsetY + (board.bounds.minY - 0.65) * scale));
  const bMaxY = Math.min(size - 1, Math.ceil(offsetY + (board.bounds.maxY + 0.65) * scale));
  for (let y = bMinY; y <= bMaxY; y++) {
    for (let x = bMinX; x <= bMaxX; x++) {
      const idx = (y * size + x) * 4;
      const isEdge = x === bMinX || x === bMaxX || y === bMinY || y === bMaxY;
      rgba[idx] = isEdge ? 203 : 251;
      rgba[idx + 1] = isEdge ? 213 : 253;
      rgba[idx + 2] = isEdge ? 225 : 254;
      rgba[idx + 3] = 255;
    }
  }

  const outerR = Math.max(1.5, scale * 0.465);
  const holeR = Math.max(0.6, scale * 0.17);
  const pegR = Math.max(0.9, scale * 0.14);

  for (const pin of board.pins) {
    const cx = offsetX + pin.x * scale;
    const cy = offsetY + pin.y * scale;
    const colorId = beads[pin.id];
    const color = colorId ? colorMap.get(colorId) : null;

    if (!color) {
      const rInt = Math.ceil(pegR + 1);
      for (let py = Math.floor(cy - rInt); py <= Math.ceil(cy + rInt); py++) {
        if (py < 0 || py >= size) continue;
        for (let px = Math.floor(cx - rInt); px <= Math.ceil(cx + rInt); px++) {
          if (px < 0 || px >= size) continue;
          if (Math.hypot(px - cx, py - cy) <= pegR) {
            const idx = (py * size + px) * 4;
            rgba[idx] = 216;
            rgba[idx + 1] = 224;
            rgba[idx + 2] = 234;
            rgba[idx + 3] = 255;
          }
        }
      }
      continue;
    }

    const [cr, cg, cb] = hexToRgb(color.hex);
    const rInt = Math.ceil(outerR + 1);
    for (let py = Math.floor(cy - rInt); py <= Math.ceil(cy + rInt); py++) {
      if (py < 0 || py >= size) continue;
      for (let px = Math.floor(cx - rInt); px <= Math.ceil(cx + rInt); px++) {
        if (px < 0 || px >= size) continue;
        const dx = px - cx;
        const dy = py - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > outerR) continue;

        const idx = (py * size + px) * 4;
        if (dist <= holeR && scale >= 5) {
          rgba[idx] = 248;
          rgba[idx + 1] = 251;
          rgba[idx + 2] = 253;
          rgba[idx + 3] = 255;
        } else {
          // Subtle plastic highlight + depth
          const shade = (dx + dy) / (outerR * 2);
          let r = cr;
          let g = cg;
          let b = cb;
          if (shade < 0) {
            const k = Math.min(1, -shade) * 0.18;
            r += (255 - r) * k;
            g += (255 - g) * k;
            b += (255 - b) * k;
          } else {
            const k = Math.min(1, shade) * 0.16;
            r *= 1 - k;
            g *= 1 - k;
            b *= 1 - k;
          }
          if (dist > outerR - 0.85) {
            r *= 0.85;
            g *= 0.85;
            b *= 0.85;
          }
          rgba[idx] = Math.round(r);
          rgba[idx + 1] = Math.round(g);
          rgba[idx + 2] = Math.round(b);
          rgba[idx + 3] = 255;
        }
      }
    }
  }

  return rgba;
}

function resizeRgbaNearestToBox(src, boxSize) {
  const out = Buffer.alloc(boxSize * boxSize * 4);
  for (let i = 0; i < boxSize * boxSize; i++) {
    out[i * 4] = 238;
    out[i * 4 + 1] = 242;
    out[i * 4 + 2] = 246;
    out[i * 4 + 3] = 255;
  }
  const pad = 12;
  const avail = boxSize - pad * 2;
  const scale = Math.min(avail / src.width, avail / src.height);
  const drawW = Math.max(1, Math.round(src.width * scale));
  const drawH = Math.max(1, Math.round(src.height * scale));
  const ox = Math.floor((boxSize - drawW) / 2);
  const oy = Math.floor((boxSize - drawH) / 2);

  for (let y = 0; y < drawH; y++) {
    const sy = Math.min(src.height - 1, Math.floor((y / drawH) * src.height));
    for (let x = 0; x < drawW; x++) {
      const sx = Math.min(src.width - 1, Math.floor((x / drawW) * src.width));
      const sIdx = (sy * src.width + sx) * 4;
      const dIdx = ((oy + y) * boxSize + (ox + x)) * 4;
      const a = src.data[sIdx + 3] / 255;
      out[dIdx] = Math.round(src.data[sIdx] * a + 238 * (1 - a));
      out[dIdx + 1] = Math.round(src.data[sIdx + 1] * a + 242 * (1 - a));
      out[dIdx + 2] = Math.round(src.data[sIdx + 2] * a + 246 * (1 - a));
      out[dIdx + 3] = 255;
    }
  }
  return out;
}

function buildContactSheet(rows, cellSize = 240) {
  const cols = rows[0].cells.length;
  const gap = 8;
  const width = cols * cellSize + (cols + 1) * gap;
  const height = rows.length * cellSize + (rows.length + 1) * gap;
  const rgba = Buffer.alloc(width * height * 4);

  // Clean slate border background
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = 203;
    rgba[i * 4 + 1] = 213;
    rgba[i * 4 + 2] = 225;
    rgba[i * 4 + 3] = 255;
  }

  for (let r = 0; r < rows.length; r++) {
    const oy = gap + r * (cellSize + gap);
    for (let c = 0; c < cols; c++) {
      const ox = gap + c * (cellSize + gap);
      const cell = rows[r].cells[c];
      for (let y = 0; y < cellSize; y++) {
        const srcStart = y * cellSize * 4;
        const dstStart = ((oy + y) * width + ox) * 4;
        cell.copy(rgba, dstStart, srcStart, srcStart + cellSize * 4);
      }
    }
  }

  return encodePng(width, height, rgba);
}

// ── Perceptual quality metric (mean Delta E 2000 on painted pins) ───────────

function computeMeanDeltaE(image, board, beads, colorMap, options, rgbToLab, hexToLab, deltaE2000) {
  const entries = Object.entries(beads);
  if (entries.length === 0) return 0;

  const maxW = Math.min(options.targetWidth ?? board.bounds.width, board.bounds.width);
  const maxH = Math.min(options.targetHeight ?? board.bounds.height, board.bounds.height);
  const imgAspect = image.width / image.height;
  let regionW = maxW;
  let regionH = maxH;
  if (imgAspect > maxW / maxH) {
    regionH = Math.max(1, maxW / imgAspect);
  } else {
    regionW = Math.max(1, maxH * imgAspect);
  }
  const minX = board.bounds.centerX - regionW / 2;
  const minY = board.bounds.centerY - regionH / 2;

  let sum = 0;
  let count = 0;
  for (const [pinId, colorId] of entries) {
    const pin = board.pinById.get(pinId);
    const beadColor = colorMap.get(colorId);
    if (!pin || !beadColor) continue;
    const nx = Math.max(0, Math.min(1, (pin.x - minX) / regionW));
    const ny = Math.max(0, Math.min(1, (pin.y - minY) / regionH));
    const px = Math.min(image.width - 1, Math.floor(nx * image.width));
    const py = Math.min(image.height - 1, Math.floor(ny * image.height));
    const idx = (py * image.width + px) * 4;
    if (image.data[idx + 3] < 128) continue;
    const srcLab = rgbToLab(image.data[idx], image.data[idx + 1], image.data[idx + 2]);
    const beadLab = hexToLab(beadColor.hex);
    sum += deltaE2000(srcLab, beadLab);
    count++;
  }
  return count > 0 ? sum / count : 0;
}

// ── Main runner ─────────────────────────────────────────────────────────────

async function main() {
  const samplesDir = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_SAMPLES_DIR;
  fs.mkdirSync(samplesDir, { recursive: true });
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  ensureSyntheticAlphaSample(samplesDir);

  const files = fs
    .readdirSync(samplesDir)
    .filter((f) => /\.(png|jpe?g|gif|bmp)$/i.test(f))
    .sort();

  if (files.length === 0) {
    console.error(`No se encontraron imágenes en ${samplesDir}`);
    process.exit(1);
  }

  const vite = await createServer({
    root: ROOT,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const boardsMod = await vite.ssrLoadModule('/src/domain/boards/index.ts');
    const colorMod = await vite.ssrLoadModule('/src/domain/color/index.ts');
    const imageMod = await vite.ssrLoadModule('/src/domain/image/index.ts');

    const { createBoard } = boardsMod;
    const { HAMA_MIDI_COLORS, INVENTORY_PRESETS, rgbToLab, hexToLab, deltaE2000 } = colorMod;
    const { convertImageToBeads } = imageMod;

    const maletinPreset = INVENTORY_PRESETS.find((p) => p.id === 'hama-maletin-19');
    const maletinSet = new Set(maletinPreset.colorIds);
    const maletinColors = HAMA_MIDI_COLORS.filter((c) => maletinSet.has(c.id));
    const hamaMap = new Map(HAMA_MIDI_COLORS.map((c) => [c.id, c]));

    const board29 = createBoard({ kind: 'square-large' });
    const boardMulti = createBoard({ kind: 'square-multi', platesX: 2, platesY: 2 });
    const boardHex = createBoard({ kind: 'hex-large' });

    const scenarios = [
      {
        id: 'maletin-29',
        label: 'Maletín 19 · 29×29 (Smart + AutoTrim)',
        board: board29,
        palette: maletinColors,
        options: { samplingMode: 'smart', autoTrim: true },
      },
      {
        id: 'maletin-14',
        label: 'Maletín 19 · 14×14 (Smart + AutoTrim)',
        board: board29,
        palette: maletinColors,
        options: { targetWidth: 14, targetHeight: 14, samplingMode: 'smart', autoTrim: true },
      },
      {
        id: 'maletin-29-nobg',
        label: 'Maletín 19 · Sin fondo auto (Smart)',
        board: board29,
        palette: maletinColors,
        options: {
          samplingMode: 'smart',
          autoTrim: true,
          backgroundMode: 'auto-corners',
          backgroundTolerance: 18,
        },
      },
      {
        id: 'hama60-dither',
        label: 'Hama 60 · 29×29 + Dither 40% + Limpieza',
        board: board29,
        palette: HAMA_MIDI_COLORS,
        options: { samplingMode: 'area', ditheringStrength: 0.4, cleanupIsolated: true },
      },
      {
        id: 'maletin-58',
        label: 'Maletín 19 · Multi 2×2 (58×58 Smart)',
        board: boardMulti,
        palette: maletinColors,
        options: { samplingMode: 'smart', autoTrim: true },
      },
      {
        id: 'maletin-hex',
        label: 'Maletín 19 · Hexágono G (Smart)',
        board: boardHex,
        palette: maletinColors,
        options: { samplingMode: 'smart', autoTrim: true },
      },
    ];

    const reportItems = [];
    const contactRows = [];

    console.log(`\nEvaluando ${files.length} imágenes × ${scenarios.length} escenarios...\n`);

    for (const fileName of files) {
      const fullPath = path.join(samplesDir, fileName);
      const baseName = path.parse(fileName).name;
      const rgba = decodeImageFile(fullPath, 512);

      // Save resized original thumbnail for report & contact sheet
      const origThumbRgba = resizeRgbaNearestToBox(rgba, 240);
      const origOutName = `${baseName}__00-original.png`;
      fs.writeFileSync(path.join(OUTPUT_DIR, origOutName), encodePng(240, 240, origThumbRgba));

      const rowCells = [origThumbRgba];
      const scenarioResults = [];

      console.log(`▶ ${fileName} (${rgba.width}×${rgba.height})`);

      for (const sc of scenarios) {
        const t0 = performance.now();
        const result = convertImageToBeads(rgba, sc.board, sc.palette, sc.options);
        const elapsedMs = performance.now() - t0;
        const meanDeltaE = computeMeanDeltaE(
          rgba,
          sc.board,
          result.beads,
          hamaMap,
          sc.options,
          rgbToLab,
          hexToLab,
          deltaE2000,
        );

        const cellRgba = renderBeadPatternPng(sc.board, result.beads, hamaMap, 240);
        const pngFileName = `${baseName}__${sc.id}.png`;
        fs.writeFileSync(path.join(OUTPUT_DIR, pngFileName), encodePng(240, 240, cellRgba));
        rowCells.push(cellRgba);

        const occupancy = Math.round((result.totalBeads / sc.board.pins.length) * 100);
        console.log(
          `   - ${sc.label.padEnd(32)} | ${String(result.totalBeads).padStart(4)} cuentas (${String(occupancy).padStart(3)}%) | ${String(result.usedColorIds.length).padStart(2)} col. | ΔE medio ${meanDeltaE.toFixed(1).padStart(4)} | ${elapsedMs.toFixed(1)} ms`,
        );

        scenarioResults.push({
          ...sc,
          pngFileName,
          totalBeads: result.totalBeads,
          boardPins: sc.board.pins.length,
          occupancy,
          colorCount: result.usedColorIds.length,
          meanDeltaE: Number(meanDeltaE.toFixed(1)),
          elapsedMs: Number(elapsedMs.toFixed(1)),
          detectedBackgroundHex: result.detectedBackgroundHex,
        });
      }

      contactRows.push({ baseName, cells: rowCells });
      reportItems.push({
        fileName,
        origOutName,
        width: rgba.width,
        height: rgba.height,
        scenarioResults,
      });
    }

    // Write visual contact sheet PNG
    const sheetPath = path.join(OUTPUT_DIR, 'contact-sheet.png');
    fs.writeFileSync(sheetPath, buildContactSheet(contactRows, 240));

    // Write interactive standalone HTML report
    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Evaluación del conversor de imágenes — Perla Pixel</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 24px; background: #eef2f6; color: #182230; }
    h1 { margin: 0 0 6px; font-size: 1.5rem; }
    .subtitle { margin: 0 0 24px; color: #5b6b7f; }
    .image-block { background: #fff; border: 1px solid #d8e1eb; border-radius: 14px; padding: 18px; margin-bottom: 22px; }
    .image-block h2 { margin: 0 0 12px; font-size: 1.05rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 14px; }
    .card { background: #f6f8fa; border: 1px solid #d8e1eb; border-radius: 10px; padding: 10px; display: flex; flex-direction: column; gap: 6px; }
    .card img { width: 100%; aspect-ratio: 1; object-fit: contain; border-radius: 6px; background: #eef2f6; }
    .card strong { font-size: 0.85rem; }
    .meta { font-size: 0.76rem; color: #5b6b7f; font-variant-numeric: tabular-nums; line-height: 1.4; }
    .badge { display: inline-block; padding: 1px 6px; border-radius: 99px; font-weight: 600; font-size: 0.72rem; }
    .good { background: #dcfce7; color: #166534; }
    .mid { background: #fef9c3; color: #854d0e; }
    .warn { background: #fee2e2; color: #991b1b; }
  </style>
</head>
<body>
  <h1>Batería de evaluación — Conversor de imágenes Perla Pixel</h1>
  <p class="subtitle">Herramienta local independiente (fuera de la web). ΔE medio &lt; 10 = muy fiel · 10–18 = bueno · &gt; 18 = paleta limitada o contraste alto.</p>
  ${reportItems
    .map(
      (item) => `
    <section class="image-block">
      <h2>${item.fileName} (${item.width}×${item.height} px)</h2>
      <div class="grid">
        <div class="card">
          <img src="./${item.origOutName}" alt="Original ${item.fileName}" />
          <strong>Original</strong>
          <div class="meta">Imagen de entrada</div>
        </div>
        ${item.scenarioResults
          .map((sc) => {
            const cls = sc.meanDeltaE < 10 ? 'good' : sc.meanDeltaE <= 18 ? 'mid' : 'warn';
            return `
          <div class="card">
            <img src="./${sc.pngFileName}" alt="${sc.label}" />
            <strong>${sc.label}</strong>
            <div class="meta">
              ${sc.totalBeads} / ${sc.boardPins} cuentas (${sc.occupancy}%)<br />
              ${sc.colorCount} colores · ${sc.elapsedMs} ms<br />
              <span class="badge ${cls}">ΔE medio: ${sc.meanDeltaE}</span>
              ${sc.detectedBackgroundHex ? `<br />Fondo detectado: ${sc.detectedBackgroundHex}` : ''}
            </div>
          </div>`;
          })
          .join('')}
      </div>
    </section>`,
    )
    .join('')}
</body>
</html>`;

    const reportPath = path.join(OUTPUT_DIR, 'report.html');
    fs.writeFileSync(reportPath, html, 'utf8');

    console.log(`\n✓ Informe visual HTML: ${reportPath}`);
    console.log(`✓ Hoja de contacto PNG: ${sheetPath}`);
  } finally {
    await vite.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
