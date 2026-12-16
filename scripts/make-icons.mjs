// Draws the app icon as PNGs with no image tooling: a marble on a night sky.
// Run with `node scripts/make-icons.mjs` if the icon ever needs to change.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const sum = Buffer.alloc(4);
  sum.writeUInt32BE(crc(body));
  return Buffer.concat([len, body, sum]);
}

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v) => Math.max(0, Math.min(1, v));

function shade(u, v) {
  // u, v in 0..1
  const sky = mix([27, 42, 85], [7, 10, 23], clamp(Math.hypot(u - 0.5, v - 0.2) / 0.9));
  const dx = u - 0.5;
  const dy = v - 0.5;
  const d = Math.hypot(dx, dy);
  const R = 0.3;
  let col = sky;
  const halo = clamp(1 - (d - R) / 0.08) * 0.22;
  if (d > R) return mix(col, [77, 255, 160], halo * clamp(1 - (d - R) / 0.08));
  const g = clamp(Math.hypot(u - 0.42, v - 0.38) / 0.42);
  col = g < 0.32 ? mix([201, 255, 220], [31, 196, 111], g / 0.32) : mix([31, 196, 111], [4, 43, 28], (g - 0.32) / 0.68);
  // swirl band
  const band = Math.abs(dy - 0.06 + 0.5 * dx * dx - 0.04 * Math.sin(dx * 9));
  col = mix(col, [228, 255, 143], clamp(1 - band / 0.022) * 0.5);
  // specular
  const s = Math.hypot((u - 0.4) * 1.1, (v - 0.37) * 1.5);
  col = mix(col, [255, 255, 255], clamp(1 - s / 0.085) ** 1.6);
  // soft edge
  return mix(col, sky, clamp((d - (R - 0.004)) / 0.004));
}

function png(size) {
  const ss = 3;
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const c = shade((x + (sx + 0.5) / ss) / size, (y + (sy + 0.5) / ss) / size);
          acc[0] += c[0];
          acc[1] += c[1];
          acc[2] += c[2];
        }
      }
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = Math.round(acc[0] / (ss * ss));
      raw[o + 1] = Math.round(acc[1] / (ss * ss));
      raw[o + 2] = Math.round(acc[2] / (ss * ss));
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head[8] = 8;
  head[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [180, 192, 512]) {
  writeFileSync(new URL(`../public/icon-${size}.png`, import.meta.url), png(size));
  console.log(`icon-${size}.png`);
}
