// Generates the PWA PNG icons (192, 512, maskable 512) without any image library:
// rasterises the same shapes as public/icon.svg and writes PNGs with node:zlib.
// Usage: node scripts/gen-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../public/', import.meta.url));

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function render(size, { maskable = false } = {}) {
  const bg = [0x0f, 0x10, 0x12], green = [0x3e, 0xcf, 0x8e], light = [0xe6, 0xe6, 0xe6];
  const s = size / 64;
  const inset = maskable ? 0.8 : 1; // maskable icons keep content inside the safe zone
  const off = (64 - 64 * inset) / 2;
  const P = (v) => (off + v * inset) * s;
  const radius = maskable ? 0 : 14 * s;
  const stroke = 2.5 * inset * s;
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4);
    for (let x = 0; x < size; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      // rounded-rect alpha with 1px antialiasing
      const qx = Math.max(radius - cx, cx - (size - radius), 0);
      const qy = Math.max(radius - cy, cy - (size - radius), 0);
      const outside = radius ? Math.hypot(qx, qy) - radius : -1;
      const a = Math.max(0, Math.min(1, 0.5 - outside));
      let col = bg;
      const d1 = Math.min(distToSegment(cx, cy, P(18), P(22), P(28), P(32)), distToSegment(cx, cy, P(28), P(32), P(18), P(42)));
      const d2 = distToSegment(cx, cy, P(32), P(44), P(46), P(44));
      const mix = (c, d) => { const k = Math.max(0, Math.min(1, stroke + 0.5 - d)); return col.map((v, i) => Math.round(v * (1 - k) + c[i] * k)); };
      col = mix(green, d1);
      col = mix(light, d2);
      const o = 1 + x * 4;
      row[o] = col[0]; row[o + 1] = col[1]; row[o + 2] = col[2]; row[o + 3] = Math.round(a * 255);
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0)),
  ]);
}

writeFileSync(OUT + 'icon-192.png', render(192));
writeFileSync(OUT + 'icon-512.png', render(512));
writeFileSync(OUT + 'icon-maskable-512.png', render(512, { maskable: true }));
writeFileSync(OUT + 'apple-touch-icon.png', render(180, { maskable: true }));
console.log('icons written to', OUT);
