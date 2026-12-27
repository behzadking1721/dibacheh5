// Generates PWA PNG icons at build time (no binary assets in git, no image deps).
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const crcTable = Array.from({ length: 256 }, (_, n) => {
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
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
const inPoly = (x, y, poly) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
function render(size) {
  const s = size / 512;
  const rows = [];
  const left = [[128,160],[256,176],[256,360],[128,344]].map(([x,y]) => [x*s,y*s]);
  const right = [[384,160],[256,176],[256,360],[384,344]].map(([x,y]) => [x*s,y*s]);
  const ribbon = [[320,160],[368,160],[368,240],[344,224],[320,240]].map(([x,y]) => [x*s,y*s]);
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4);
    for (let x = 0; x < size; x++) {
      const r = 110 * s;
      const dx = Math.max(r - x, x - (size - r), 0), dy = Math.max(r - y, y - (size - r), 0);
      let rgba = dx * dx + dy * dy > r * r && (x < r || x > size - r) && (y < r || y > size - r)
        ? [0,0,0,0] : [37,99,235,255];
      if (inPoly(x, y, left)) rgba = [255,255,255,255];
      if (inPoly(x, y, right)) rgba = [241,245,249,255];
      if (inPoly(x, y, ribbon)) rgba = [245,158,11,255];
      if ((x-256*s)**2 + (y-120*s)**2 < (16*s)**2) rgba = [251,191,36,255];
      row.set(rgba, 1 + x * 4);
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
mkdirSync('public', { recursive: true });
writeFileSync('public/icon-512.png', render(512));
writeFileSync('public/icon-192.png', render(192));
writeFileSync('public/apple-touch-icon.png', render(180));
console.log('PWA icons generated');
