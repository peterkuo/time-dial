// Custom geometric clock dial artwork for Time Dial (Muji-inspired tactile look).
// Zero external dependencies; 2x supersampled RGB PNG output.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const wx = px - x1;
  const wy = py - y1;
  const lenSq = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  const dx = px - (x1 + t * vx);
  const dy = py - (y1 + t * vy);
  return Math.hypot(dx, dy);
}

const palette = {
  bg: [0x2d, 0x5a, 0x4c],       // Deep pine green outer body
  face: [0xff, 0xfd, 0xf8],     // Warm ivory dial face
  ring: [0xe3, 0xde, 0xd1],     // Soft linen bezel line
  tick: [0x8c, 0x8a, 0x7e],     // Muted tick marks
  arc: [0xe8, 0xb2, 0x8b],      // Soft amber elapsed sector
  arcEdge: [0xc8, 0x64, 0x28],  // Crisp terracotta arc edge
  hour: [0x24, 0x29, 0x26],     // Charcoal ink hour hand
  minute: [0x2d, 0x5a, 0x4c],   // Pine green minute hand
  pin: [0xc8, 0x88, 0x3b]       // Brass center rivet
};

function samplePixel(nx, ny) {
  // Normalized coords centered at (0, 0), radius 1 at half-width.
  const r = Math.hypot(nx, ny);
  if (r > 0.80) return palette.bg;
  if (r > 0.74) return palette.ring;

  // Elapsed sector between 10:00 (-60deg from top -> 300deg) and 12:00 (0deg) or 12:00 to 10:10 (60deg).
  // Angle clockwise from 12 o'clock in [0, 2*PI)
  let angle = Math.atan2(nx, -ny);
  if (angle < 0) angle += Math.PI * 2;
  const arcStart = 0; // 12 o'clock
  const arcEnd = Math.PI / 3; // 2 o'clock (10 minutes)

  let col = palette.face;
  if (r <= 0.64 && angle >= arcStart && angle <= arcEnd) {
    col = palette.arc;
  }
  if (r >= 0.60 && r <= 0.65 && angle >= arcStart && angle <= arcEnd) {
    col = palette.arcEdge;
  }

  // 12 hour tick marks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const isMajor = i % 3 === 0;
    const inner = isMajor ? 0.54 : 0.60;
    const outer = 0.68;
    const w = isMajor ? 0.036 : 0.022;
    const d = distToSegment(
      nx, ny,
      Math.sin(a) * inner, -Math.cos(a) * inner,
      Math.sin(a) * outer, -Math.cos(a) * outer
    );
    if (d <= w) col = isMajor ? palette.hour : palette.tick;
  }

  // Hour hand at 10:10 (305 degrees clockwise from 12)
  const hAng = (305 * Math.PI) / 180;
  const hd = distToSegment(nx, ny, 0, 0, Math.sin(hAng) * 0.36, -Math.cos(hAng) * 0.36);
  if (hd <= 0.052) col = palette.hour;

  // Minute hand at 2 (60 degrees clockwise from 12)
  const mAng = (60 * Math.PI) / 180;
  const md = distToSegment(nx, ny, -Math.sin(mAng) * 0.08, Math.cos(mAng) * 0.08, Math.sin(mAng) * 0.56, -Math.cos(mAng) * 0.56);
  if (md <= 0.034) col = palette.minute;

  // Center brass pin
  if (r <= 0.075) col = palette.pin;
  if (r <= 0.030) col = palette.face;

  return col;
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const sub = 2; // 2x2 supersampling for crisp edges
  for (let y = 0; y < n; y++) {
    const rowStart = y * (n * 3 + 1);
    data[rowStart] = 0; // filter none
    for (let x = 0; x < n; x++) {
      let rr = 0, gg = 0, bb = 0;
      for (let sy = 0; sy < sub; sy++) {
        for (let sx = 0; sx < sub; sx++) {
          const px = ((x + (sx + 0.5) / sub) / n) * 2 - 1;
          const py = ((y + (sy + 0.5) / sub) / n) * 2 - 1;
          const [cR, cG, cB] = samplePixel(px, py);
          rr += cR; gg += cG; bb += cB;
        }
      }
      const inv = 1 / (sub * sub);
      const off = rowStart + 1 + x * 3;
      data[off] = Math.round(rr * inv);
      data[off + 1] = Math.round(gg * inv);
      data[off + 2] = Math.round(bb * inv);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
  console.log('Generated icons/app-' + n + '.png (' + png.length + ' bytes)');
}
