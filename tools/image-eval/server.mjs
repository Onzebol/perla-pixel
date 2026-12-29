import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import zlib from 'node:zlib';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.EVAL_PORT || 4174);
const ROOT = path.resolve(import.meta.dirname, '../..');
const SAMPLES_DIR = path.join(import.meta.dirname, 'samples');
const OUTPUT_DIR = path.join(import.meta.dirname, 'output');
const REVIEWS_PATH = path.join(import.meta.dirname, 'reviews.json');
const UI_HTML_PATH = path.join(import.meta.dirname, 'ui.html');

fs.mkdirSync(SAMPLES_DIR, { recursive: true });
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

// ── PNG encoder ─────────────────────────────────────────────────────────────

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

function hexToRgb(hex) {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// ── Image decoder via Windows System.Drawing ────────────────────────────────

const decodeCache = new Map();

function decodeImageFile(filePath, maxSide = 512) {
  const stat = fs.statSync(filePath);
  const cacheKey = `${filePath}:${stat.mtimeMs}:${maxSide}`;
  if (decodeCache.has(cacheKey)) return decodeCache.get(cacheKey);

  const tempBin = path.join(
    OUTPUT_DIR,
    `.__dec_${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2)}.rgba`,
  );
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

  const decoded = {
    width,
    height,
    data: new Uint8ClampedArray(raw.buffer, raw.byteOffset, raw.byteLength),
  };
  decodeCache.set(cacheKey, decoded);
  return decoded;
}

function renderBeadPatternPng(board, beads, colorMap, size = 280) {
  const rgba = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    rgba[i * 4] = 238;
    rgba[i * 4 + 1] = 242;
    rgba[i * 4 + 2] = 246;
    rgba[i * 4 + 3] = 255;
  }

  const pad = 14;
  const usable = size - pad * 2;
  const scale = Math.min(
    usable / Math.max(1, board.bounds.width),
    usable / Math.max(1, board.bounds.height),
  );
  const offsetX = size / 2 - board.bounds.centerX * scale;
  const offsetY = size / 2 - board.bounds.centerY * scale;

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

  return encodePng(size, size, rgba);
}

// ── Reviews persistence ─────────────────────────────────────────────────────

function loadReviews() {
  if (!fs.existsSync(REVIEWS_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(REVIEWS_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function saveReviews(reviews) {
  fs.writeFileSync(REVIEWS_PATH, JSON.stringify(reviews, null, 2), 'utf8');
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) {
        reject(new Error('Payload demasiado grande'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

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
    sum += deltaE2000(
      rgbToLab(image.data[idx], image.data[idx + 1], image.data[idx + 2]),
      hexToLab(beadColor.hex),
    );
    count++;
  }
  return count > 0 ? Number((sum / count).toFixed(1)) : 0;
}

function buildMarkdownReport(reviews) {
  const lines = [
    '# Informe de evaluación del conversor de imágenes — Perla Pixel',
    '',
    `Generado: ${new Date().toLocaleString('es-ES')}`,
    '',
  ];
  const entries = Object.entries(reviews);
  if (entries.length === 0) {
    lines.push('Todavía no hay puntuaciones guardadas.');
    return lines.join('\n');
  }

  const counts = { good: 0, 'needs-work': 0, bad: 0 };
  const tagCounts = new Map();
  for (const [, r] of entries) {
    if (r.verdict && r.verdict in counts) counts[r.verdict]++;
    for (const tag of r.tags || []) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }

  lines.push(
    `## Resumen (${entries.length} evaluadas)`,
    `- ✅ Bien: **${counts.good}**`,
    `- ⚠️ Mejorable: **${counts['needs-work']}**`,
    `- ❌ Mal: **${counts.bad}**`,
    '',
  );

  if (tagCounts.size > 0) {
    lines.push('## Problemas más frecuentes');
    for (const [tag, count] of Array.from(tagCounts.entries()).sort((a, b) => b[1] - a[1])) {
      lines.push(`- **${tag}**: ${count}`);
    }
    lines.push('');
  }

  lines.push('## Detalle por imagen');
  for (const [fileName, r] of entries.sort((a, b) => a[0].localeCompare(b[0]))) {
    const icon =
      r.verdict === 'good'
        ? '✅'
        : r.verdict === 'needs-work'
          ? '⚠️'
          : r.verdict === 'bad'
            ? '❌'
            : '•';
    lines.push(`### ${icon} ${fileName}`);
    if (r.stars)
      lines.push(`- Puntuación: ${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)} (${r.stars}/5)`);
    if (r.tags?.length) lines.push(`- Etiquetas: ${r.tags.join(', ')}`);
    if (r.notes?.trim()) lines.push(`- Sugerencia de arreglo: ${r.notes.trim()}`);
    lines.push('');
  }

  return lines.join('\n');
}

async function start() {
  const vite = await createViteServer({
    root: ROOT,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });

  const boardsMod = await vite.ssrLoadModule('/src/domain/boards/index.ts');
  const colorMod = await vite.ssrLoadModule('/src/domain/color/index.ts');
  const imageMod = await vite.ssrLoadModule('/src/domain/image/index.ts');

  const { createBoard } = boardsMod;
  const {
    HAMA_MIDI_COLORS,
    IKEA_PYSSLA_COLORS,
    PERLER_COLORS,
    INVENTORY_PRESETS,
    rgbToLab,
    hexToLab,
    deltaE2000,
  } = colorMod;
  const { convertImageToBeads } = imageMod;

  const maletinSet = new Set(INVENTORY_PRESETS.find((p) => p.id === 'hama-maletin-19').colorIds);
  const maletinColors = HAMA_MIDI_COLORS.filter((c) => maletinSet.has(c.id));

  const paletteLookup = {
    'maletin-19': maletinColors,
    'hama-60': HAMA_MIDI_COLORS,
    'ikea-pyssla': IKEA_PYSSLA_COLORS,
    perler: PERLER_COLORS,
  };

  const allColorMap = new Map();
  for (const list of Object.values(paletteLookup)) {
    for (const c of list) allColorMap.set(c.id, c);
  }

  const boardLookup = {
    'square-small': createBoard({ kind: 'square-small' }),
    'square-large': createBoard({ kind: 'square-large' }),
    'square-multi-2x2': createBoard({ kind: 'square-multi', platesX: 2, platesY: 2 }),
    'hex-large': createBoard({ kind: 'hex-large' }),
    'circle-large': createBoard({ kind: 'circle-large' }),
    'heart-large': createBoard({ kind: 'heart-large' }),
  };

  const defaultScenarios = [
    {
      id: 'maletin-29',
      label: 'Maletín 19 · 29×29',
      boardKey: 'square-large',
      paletteKey: 'maletin-19',
      options: { samplingMode: 'area' },
    },
    {
      id: 'maletin-14',
      label: 'Maletín 19 · 14×14 (ahorro)',
      boardKey: 'square-large',
      paletteKey: 'maletin-19',
      options: { targetWidth: 14, targetHeight: 14, samplingMode: 'area' },
    },
    {
      id: 'maletin-nobg',
      label: 'Maletín 19 · Auto sin fondo',
      boardKey: 'square-large',
      paletteKey: 'maletin-19',
      options: { samplingMode: 'area', backgroundMode: 'auto-corners', backgroundTolerance: 18 },
    },
    {
      id: 'hama60-dither',
      label: 'Hama 60 · 29×29 + Dither',
      boardKey: 'square-large',
      paletteKey: 'hama-60',
      options: { samplingMode: 'area', ditheringStrength: 0.45 },
    },
    {
      id: 'maletin-58',
      label: 'Maletín 19 · Multi 2×2',
      boardKey: 'square-multi-2x2',
      paletteKey: 'maletin-19',
      options: { samplingMode: 'area' },
    },
    {
      id: 'maletin-hex',
      label: 'Maletín 19 · Hexágono G',
      boardKey: 'hex-large',
      paletteKey: 'maletin-19',
      options: { samplingMode: 'area' },
    },
  ];

  function evaluateAll(forceRebuild = false) {
    const files = fs
      .readdirSync(SAMPLES_DIR)
      .filter((f) => /\.(png|jpe?g|gif|bmp)$/i.test(f))
      .sort();

    const items = [];
    for (const fileName of files) {
      const fullPath = path.join(SAMPLES_DIR, fileName);
      const baseName = path.parse(fileName).name;
      const source = fileName.includes('-web-') ? 'internet' : 'local';
      const rgba = decodeImageFile(fullPath, 512);
      const scenarios = [];

      for (const sc of defaultScenarios) {
        const board = boardLookup[sc.boardKey];
        const palette = paletteLookup[sc.paletteKey];
        const pngName = `${baseName}__${sc.id}.png`;
        const pngPath = path.join(OUTPUT_DIR, pngName);

        const t0 = performance.now();
        const result = convertImageToBeads(rgba, board, palette, sc.options);
        const elapsedMs = Number((performance.now() - t0).toFixed(1));
        const meanDeltaE = computeMeanDeltaE(
          rgba,
          board,
          result.beads,
          allColorMap,
          sc.options,
          rgbToLab,
          hexToLab,
          deltaE2000,
        );

        if (forceRebuild || !fs.existsSync(pngPath)) {
          fs.writeFileSync(pngPath, renderBeadPatternPng(board, result.beads, allColorMap, 260));
        }

        scenarios.push({
          id: sc.id,
          label: sc.label,
          boardKey: sc.boardKey,
          paletteKey: sc.paletteKey,
          options: sc.options,
          imageUrl: `/output/${encodeURIComponent(pngName)}?t=${Date.now()}`,
          totalBeads: result.totalBeads,
          boardPins: board.pins.length,
          occupancy: Math.round((result.totalBeads / board.pins.length) * 100),
          colorCount: result.usedColorIds.length,
          meanDeltaE,
          elapsedMs,
        });
      }

      items.push({
        fileName,
        source,
        width: rgba.width,
        height: rgba.height,
        originalUrl: `/samples/${encodeURIComponent(fileName)}`,
        scenarios,
      });
    }

    return items;
  }

  let cachedItems = evaluateAll(true);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://localhost:${PORT}`);

      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(fs.readFileSync(UI_HTML_PATH, 'utf8'));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/data') {
        if (url.searchParams.get('refresh') === '1') {
          cachedItems = evaluateAll(true);
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(
          JSON.stringify({
            items: cachedItems,
            reviews: loadReviews(),
          }),
        );
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/review') {
        const body = await readJsonBody(req);
        if (!body.fileName) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'fileName requerido' }));
          return;
        }
        const reviews = loadReviews();
        reviews[body.fileName] = {
          verdict: body.verdict ?? null,
          stars: body.stars ?? 0,
          tags: Array.isArray(body.tags) ? body.tags : [],
          notes: typeof body.notes === 'string' ? body.notes : '',
          updatedAt: new Date().toISOString(),
        };
        saveReviews(reviews);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, review: reviews[body.fileName] }));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/convert') {
        const body = await readJsonBody(req);
        const safeName = path.basename(String(body.fileName || ''));
        const fullPath = path.join(SAMPLES_DIR, safeName);
        if (!fs.existsSync(fullPath)) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Imagen no encontrada' }));
          return;
        }

        const board = boardLookup[body.boardKey] || boardLookup['square-large'];
        const palette = paletteLookup[body.paletteKey] || maletinColors;
        const options = body.options || {};
        const rgba = decodeImageFile(fullPath, 512);

        const t0 = performance.now();
        const result = convertImageToBeads(rgba, board, palette, options);
        const elapsedMs = Number((performance.now() - t0).toFixed(1));
        const meanDeltaE = computeMeanDeltaE(
          rgba,
          board,
          result.beads,
          allColorMap,
          options,
          rgbToLab,
          hexToLab,
          deltaE2000,
        );
        const pngBuf = renderBeadPatternPng(board, result.beads, allColorMap, 340);

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(
          JSON.stringify({
            dataUrl: `data:image/png;base64,${pngBuf.toString('base64')}`,
            totalBeads: result.totalBeads,
            boardPins: board.pins.length,
            occupancy: Math.round((result.totalBeads / board.pins.length) * 100),
            colorCount: result.usedColorIds.length,
            meanDeltaE,
            elapsedMs,
            detectedBackgroundHex: result.detectedBackgroundHex,
          }),
        );
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/add-url') {
        const body = await readJsonBody(req);
        const targetUrl = String(body.url || '').trim();
        if (!/^https?:\/\//i.test(targetUrl)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'URL http(s) no válida' }));
          return;
        }

        const resp = await fetch(targetUrl, {
          headers: { 'User-Agent': 'PerlaPixelEval/1.0' },
        });
        if (!resp.ok) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: `Error HTTP ${resp.status} al descargar la imagen` }));
          return;
        }

        const contentType = resp.headers.get('content-type') || '';
        const ext = contentType.includes('png')
          ? '.png'
          : contentType.includes('gif')
            ? '.gif'
            : '.jpg';
        const slug =
          String(body.name || 'custom')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 32) || 'imagen';
        const prefix = String(fs.readdirSync(SAMPLES_DIR).length + 1).padStart(2, '0');
        const fileName = `${prefix}-web-${slug}${ext}`;
        const buf = Buffer.from(await resp.arrayBuffer());
        fs.writeFileSync(path.join(SAMPLES_DIR, fileName), buf);

        cachedItems = evaluateAll(true);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, fileName, items: cachedItems }));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/export-markdown') {
        res.writeHead(200, { 'Content-Type': 'text/markdown; charset=utf-8' });
        res.end(buildMarkdownReport(loadReviews()));
        return;
      }

      if (req.method === 'GET' && url.pathname.startsWith('/samples/')) {
        const name = path.basename(decodeURIComponent(url.pathname.slice('/samples/'.length)));
        const full = path.join(SAMPLES_DIR, name);
        if (fs.existsSync(full)) {
          const ext = path.extname(name).toLowerCase();
          const mime = ext === '.png' ? 'image/png' : ext === '.gif' ? 'image/gif' : 'image/jpeg';
          res.writeHead(200, { 'Content-Type': mime });
          res.end(fs.readFileSync(full));
          return;
        }
      }

      if (req.method === 'GET' && url.pathname.startsWith('/output/')) {
        const name = path.basename(decodeURIComponent(url.pathname.slice('/output/'.length)));
        const full = path.join(OUTPUT_DIR, name);
        if (fs.existsSync(full)) {
          res.writeHead(200, { 'Content-Type': 'image/png' });
          res.end(fs.readFileSync(full));
          return;
        }
      }

      res.writeHead(404);
      res.end('Not found');
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
    }
  });

  server.listen(PORT, '127.0.0.1', () => {
    console.log(`\nLaboratorio de evaluación de imágenes Perla Pixel listo en:`);
    console.log(`  ➜  http://localhost:${PORT}/`);
    console.log(`  ➜  Puntuaciones guardadas en: ${REVIEWS_PATH}\n`);
  });

  process.on('SIGINT', async () => {
    server.close();
    await vite.close();
    process.exit(0);
  });
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
