import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PORT = Number(process.env.TRACER_PORT || 4175);
const BASE_DIR = import.meta.dirname;
const PHOTOS_DIR = path.join(BASE_DIR, 'photos');
const DATA_PATH = path.join(BASE_DIR, 'boards.json');
const UI_PATH = path.join(BASE_DIR, 'ui.html');

fs.mkdirSync(PHOTOS_DIR, { recursive: true });

function expandByCol(spec) {
  const pts = [];
  for (const [colStr, rows] of Object.entries(spec)) {
    const c = Number(colStr);
    for (const r of rows) pts.push([c, r]);
  }
  return pts;
}

function expandByRow(spec) {
  const pts = [];
  for (const [rowStr, cols] of Object.entries(spec)) {
    const r = Number(rowStr);
    for (const c of cols) pts.push([c, r]);
  }
  return pts;
}

function range(a, b) {
  const out = [];
  for (let i = a; i <= b; i++) out.push(i);
  return out;
}

function buildInitialHeartPins() {
  const half = {
    0: range(0, 8),
    1: range(0, 8),
    2: range(0, 8),
    3: range(0, 8),
    4: range(0, 8),
    5: range(0, 7),
    6: range(0, 7),
    7: range(0, 6),
    8: range(0, 6),
    9: range(0, 5),
    10: range(0, 4),
    11: range(0, 3),
    12: range(0, 2),
  };
  const pts = [];
  for (const [dStr, vs] of Object.entries(half)) {
    const d = Number(dStr);
    for (const v of vs) {
      const u = v + d;
      pts.push([u, v]);
      if (d > 0) pts.push([v, u]);
    }
  }
  return pts;
}

const DEFAULT_BOARDS = {
  corazon: {
    id: 'corazon',
    name: 'Corazón',
    photo: 'corazon.jpg',
    mode: 'rot45',
    ox: 198,
    oy: 341,
    sx: 14.3,
    sy: 14.35,
    tiltDeg: 0.4,
    cMin: 0,
    cMax: 15,
    rMin: 0,
    rMax: 15,
    symmetric: true,
    confirmed: false,
    pins: buildInitialHeartPins(),
  },
  gato: {
    id: 'gato',
    name: 'Gato',
    photo: 'gato.jpg',
    mode: 'hex-v',
    ox: 19,
    oy: 64,
    sx: 21.1,
    sy: 24.3,
    tiltDeg: 0,
    cMin: 0,
    cMax: 17,
    rMin: 0,
    rMax: 19,
    symmetric: false,
    confirmed: false,
    pins: expandByCol({
      0: range(11, 14),
      1: range(8, 15),
      2: range(7, 16),
      3: range(7, 16),
      4: range(10, 17),
      5: range(10, 17),
      6: [...range(3, 6), ...range(9, 18)],
      7: range(0, 18),
      8: range(1, 18),
      9: range(1, 18),
      10: range(2, 18),
      11: range(2, 18),
      12: range(1, 18),
      13: range(1, 18),
      14: range(0, 18),
      15: [...range(1, 6), ...range(9, 18)],
      16: range(10, 17),
    }),
  },
  conejo: {
    id: 'conejo',
    name: 'Conejo',
    photo: 'conejo.jpg',
    mode: 'hex-h',
    ox: 50,
    oy: 49,
    sx: 23.9,
    sy: 20.7,
    tiltDeg: -0.8,
    cMin: 0,
    cMax: 15,
    rMin: 0,
    rMax: 25,
    symmetric: false,
    confirmed: false,
    pins: expandByRow({
      0: [7],
      1: range(6, 7),
      2: range(5, 7),
      3: range(4, 6),
      4: range(4, 6),
      5: [...range(3, 6), ...range(8, 11)],
      6: range(2, 10),
      7: range(1, 9),
      8: range(0, 8),
      9: range(0, 6),
      10: range(1, 6),
      11: range(2, 7),
      12: range(3, 8),
      13: range(2, 9),
      14: range(1, 10),
      15: range(0, 11),
      16: range(2, 11),
      17: range(2, 12),
      18: range(5, 12),
      19: range(5, 13),
      20: range(5, 14),
      21: range(6, 13),
      22: range(5, 10),
      23: range(3, 10),
      24: range(3, 11),
    }),
  },
  flor: {
    id: 'flor',
    name: 'Flor (7 pétalos)',
    photo: 'flor.jpg',
    mode: 'hex-v',
    ox: 41,
    oy: 49,
    sx: 21.6,
    sy: 24.8,
    tiltDeg: 0.8,
    cMin: 0,
    cMax: 17,
    rMin: 0,
    rMax: 14,
    symmetric: false,
    confirmed: false,
    pins: expandByCol({
      0: [9],
      1: [...range(3, 4), ...range(7, 10)],
      2: [...range(3, 5), ...range(7, 10)],
      3: range(3, 9),
      4: range(3, 10),
      5: range(1, 12),
      6: range(0, 13),
      7: range(0, 12),
      8: range(1, 11),
      9: range(2, 10),
      10: range(1, 11),
      11: range(1, 11),
      12: range(1, 12),
      13: range(1, 12),
      14: range(5, 7),
      15: range(5, 7),
      16: [6],
    }),
  },
  caballo: {
    id: 'caballo',
    name: 'Caballo / Poni',
    photo: 'caballo.jpg',
    mode: 'hex-h',
    ox: 30,
    oy: 45,
    sx: 22.8,
    sy: 19.65,
    tiltDeg: 0.1,
    cMin: 0,
    cMax: 20,
    rMin: 0,
    rMax: 23,
    symmetric: false,
    confirmed: false,
    pins: expandByRow({
      0: [15],
      1: range(13, 16),
      2: range(11, 16),
      3: range(10, 16),
      4: range(9, 18),
      5: range(9, 19),
      6: range(9, 18),
      7: range(5, 18),
      8: [...range(1, 15), 17],
      9: range(1, 15),
      10: [...range(1, 2), ...range(4, 15)],
      11: [...range(0, 1), ...range(3, 14)],
      12: [...range(1, 2), ...range(4, 15)],
      13: [...range(0, 1), ...range(3, 14)],
      14: [...range(0, 2), ...range(4, 14)],
      15: [...range(0, 1), ...range(3, 15)],
      16: [...range(3, 6), ...range(12, 15)],
      17: [...range(2, 6), ...range(12, 15)],
      18: [...range(2, 3), ...range(6, 7), ...range(11, 15)],
      19: [...range(1, 2), ...range(6, 7), ...range(11, 13), ...range(15, 16)],
      20: [...range(0, 2), ...range(7, 8), ...range(12, 13), ...range(16, 17)],
      21: [...range(0, 1), ...range(7, 9), ...range(16, 17)],
      22: [...range(9, 10), ...range(16, 17)],
    }),
  },
};

function loadBoards() {
  if (!fs.existsSync(DATA_PATH)) {
    fs.writeFileSync(DATA_PATH, JSON.stringify(DEFAULT_BOARDS, null, 2), 'utf8');
    return structuredClone(DEFAULT_BOARDS);
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
    return { ...DEFAULT_BOARDS, ...parsed };
  } catch {
    return structuredClone(DEFAULT_BOARDS);
  }
}

function saveBoards(boards) {
  fs.writeFileSync(DATA_PATH, JSON.stringify(boards, null, 2), 'utf8');
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 20 * 1024 * 1024) {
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

// Initialize data file immediately on startup
loadBoards();

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://localhost:${PORT}`);

    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(UI_PATH, 'utf8'));
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/boards') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(loadBoards()));
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/save-board') {
      const body = await readJsonBody(req);
      if (
        !body ||
        typeof body.id !== 'string' ||
        (!Array.isArray(body.pins) && !Array.isArray(body.freePins))
      ) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Datos de placa no válidos' }));
        return;
      }
      const boards = loadBoards();
      boards[body.id] = {
        ...boards[body.id],
        ...body,
        updatedAt: new Date().toISOString(),
      };
      saveBoards(boards);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, board: boards[body.id] }));
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/upload-photo') {
      const body = await readJsonBody(req);
      const { name, dataUrl, mode = 'hex-h' } = body || {};
      const match = String(dataUrl || '').match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
      if (!match) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Imagen no válida' }));
        return;
      }
      const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
      const slug =
        String(name || 'placa')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || `placa-${Date.now()}`;
      const photoFile = `${slug}.${ext}`;
      fs.writeFileSync(path.join(PHOTOS_DIR, photoFile), Buffer.from(match[2], 'base64'));

      const boards = loadBoards();
      boards[slug] = {
        id: slug,
        name: String(name || slug).trim(),
        photo: photoFile,
        mode,
        ox: 40,
        oy: 40,
        sx: 22,
        sy: 22,
        tiltDeg: 0,
        cMin: 0,
        cMax: 22,
        rMin: 0,
        rMax: 22,
        symmetric: false,
        confirmed: false,
        pins: [],
      };
      saveBoards(boards);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, board: boards[slug] }));
      return;
    }

    if (req.method === 'GET' && url.pathname.startsWith('/photos/')) {
      const file = path.basename(decodeURIComponent(url.pathname.slice('/photos/'.length)));
      const full = path.join(PHOTOS_DIR, file);
      if (fs.existsSync(full)) {
        const ext = path.extname(file).toLowerCase();
        const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
        res.writeHead(200, { 'Content-Type': mime });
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
  console.log(`\nHerramienta de calco de placas reales lista en:`);
  console.log(`  ➜  http://localhost:${PORT}/`);
  console.log(`  ➜  Archivo guardado: ${DATA_PATH}\n`);
});
