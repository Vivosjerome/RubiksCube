// Génère les icônes PNG (192/512) et SVG sans dépendance.  Usage : node tools/icons.js
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const out = path.join(__dirname, '../icons');
fs.mkdirSync(out, { recursive: true });
const COLS = [[255, 213, 0], [0, 166, 81], [212, 18, 43], [255, 106, 0], [13, 91, 215], [255, 255, 255]];
const GRID = [[0, 2, 1], [3, 0, 4], [1, 5, 0]];

function crcTable() { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; }
const CT = crcTable();
const crc = b => { let c = 0xffffffff; for (const x of b) c = CT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
}
function png(N) {
  const raw = Buffer.alloc((N * 4 + 1) * N);
  const pad = N * 0.17, cell = (N - 2 * pad) / 3, gap = cell * 0.08, r = cell * 0.18;
  for (let y = 0; y < N; y++) {
    raw[y * (N * 4 + 1)] = 0;
    for (let x = 0; x < N; x++) {
      // fond dégradé violet -> nuit
      const t = (x + y) / (2 * N);
      let col = [Math.round(28 + 30 * (1 - t)), Math.round(20 + 10 * (1 - t)), Math.round(48 + 50 * (1 - t))];
      const gx = Math.floor((x - pad) / cell), gy = Math.floor((y - pad) / cell);
      if (gx >= 0 && gx < 3 && gy >= 0 && gy < 3) {
        const lx = x - pad - gx * cell, ly = y - pad - gy * cell;
        const inX = lx > gap && lx < cell - gap, inY = ly > gap && ly < cell - gap;
        if (inX && inY) {
          // coins arrondis
          const cx = Math.min(lx - gap, cell - gap - lx), cy = Math.min(ly - gap, cell - gap - ly);
          const inside = !(cx < r && cy < r) || Math.hypot(r - cx, r - cy) <= r;
          if (inside) col = COLS[GRID[gy][gx]];
          else col = [10, 11, 16];
        } else col = [10, 11, 16];
      }
      const o = y * (N * 4 + 1) + 1 + x * 4;
      raw[o] = col[0]; raw[o + 1] = col[1]; raw[o + 2] = col[2]; raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(N, 0); ihdr.writeUInt32BE(N, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
for (const n of [192, 512]) fs.writeFileSync(path.join(out, `icon-${n}.png`), png(n));
const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
let svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a1e62"/><stop offset="1" stop-color="#1c1430"/></linearGradient></defs><rect width="100" height="100" rx="22" fill="url(#g)"/><rect x="15" y="15" width="70" height="70" rx="9" fill="#0a0b10"/>';
GRID.forEach((row, y) => row.forEach((c, x) => { svg += `<rect x="${18 + x * 22.3}" y="${18 + y * 22.3}" width="19.5" height="19.5" rx="4" fill="${hex(COLS[c])}"/>`; }));
fs.writeFileSync(path.join(out, 'icon.svg'), svg + '</svg>');
console.log('icônes générées');
