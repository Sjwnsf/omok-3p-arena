'use strict';

/**
 * Pure Node.js (fs, zlib, path) brand icon & social preview generator
 * for "3인 아이템 오목 아레나" (Omok 3P Arena).
 * Generates 6 binary assets in ../public/ with zero external packages.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// =========================================================================
// PNG & ICO Binary Encoders (Pure Node built-ins)
// =========================================================================
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // Filter type 0 (None)
    const srcStart = y * stride;
    for (let i = 0; i < stride; i++) {
      raw[rowStart + 1 + i] = rgba[srcStart + i];
    }
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0))
  ]);
}

function encodeICOFromPNG(pngBuf, width, height) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type: 1 = ICO
  header.writeUInt16LE(1, 4); // Image count: 1

  const entry = Buffer.alloc(16);
  entry[0] = width >= 256 ? 0 : width;
  entry[1] = height >= 256 ? 0 : height;
  entry[2] = 0; // Color palette count
  entry[3] = 0; // Reserved
  entry.writeUInt16LE(1, 4); // Color planes
  entry.writeUInt16LE(32, 6); // Bits per pixel
  entry.writeUInt32LE(pngBuf.length, 8); // Image size in bytes
  entry.writeUInt32LE(22, 12); // Offset to image data (6 + 16)

  return Buffer.concat([header, entry, pngBuf]);
}

// =========================================================================
// Software RGBA Surface & Anti-Aliased Geometry Helpers
// =========================================================================
function createSurface(width, height) {
  return {
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4)
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function blendPixel(surf, x, y, r, g, b, a) {
  if (a <= 0 || x < 0 || y < 0 || x >= surf.width || y >= surf.height) return;
  const idx = (y * surf.width + x) * 4;
  const d = surf.data;
  const sa = clamp(a, 0, 1);
  const da = d[idx + 3] / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) return;
  const inv = 1 / outA;
  d[idx] = Math.round((r * sa + d[idx] * da * (1 - sa)) * inv);
  d[idx + 1] = Math.round((g * sa + d[idx + 1] * da * (1 - sa)) * inv);
  d[idx + 2] = Math.round((b * sa + d[idx + 2] * da * (1 - sa)) * inv);
  d[idx + 3] = Math.round(outA * 255);
}

function downsampleSurface(src, targetW, targetH) {
  const dst = createSurface(targetW, targetH);
  const scaleX = src.width / targetW;
  const scaleY = src.height / targetH;
  for (let y = 0; y < targetH; y++) {
    const sy0 = Math.floor(y * scaleY);
    const sy1 = Math.max(sy0 + 1, Math.floor((y + 1) * scaleY));
    for (let x = 0; x < targetW; x++) {
      const sx0 = Math.floor(x * scaleX);
      const sx1 = Math.max(sx0 + 1, Math.floor((x + 1) * scaleX));
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;
      let count = 0;
      for (let sy = sy0; sy < sy1; sy++) {
        for (let sx = sx0; sx < sx1; sx++) {
          const i = (sy * src.width + sx) * 4;
          const a = src.data[i + 3] / 255;
          rSum += src.data[i] * a;
          gSum += src.data[i + 1] * a;
          bSum += src.data[i + 2] * a;
          aSum += a;
          count++;
        }
      }
      const di = (y * targetW + x) * 4;
      const outA = aSum / count;
      if (outA > 0) {
        dst.data[di] = Math.round(rSum / aSum);
        dst.data[di + 1] = Math.round(gSum / aSum);
        dst.data[di + 2] = Math.round(bSum / aSum);
        dst.data[di + 3] = Math.round(outA * 255);
      }
    }
  }
  return dst;
}

function sdRoundedRect(px, py, cx, cy, hw, hh, rad) {
  const r = Math.min(rad, hw, hh);
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  const mx = Math.max(qx, 0);
  const my = Math.max(qy, 0);
  return Math.hypot(mx, my) + Math.min(Math.max(qx, qy), 0) - r;
}

function fillRoundedRect(surf, x, y, w, h, rad, colorFn) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const hw = w / 2;
  const hh = h / 2;
  const x0 = Math.max(0, Math.floor(x - 2));
  const y0 = Math.max(0, Math.floor(y - 2));
  const x1 = Math.min(surf.width - 1, Math.ceil(x + w + 2));
  const y1 = Math.min(surf.height - 1, Math.ceil(y + h + 2));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dist = sdRoundedRect(px + 0.5, py + 0.5, cx, cy, hw, hh, rad);
      if (dist <= 1) {
        const cov = 1 - smoothstep(-0.6, 0.8, dist);
        const c = colorFn(px + 0.5, py + 0.5);
        blendPixel(surf, px, py, c[0], c[1], c[2], c[3] * cov);
      }
    }
  }
}

function strokeRoundedRect(surf, x, y, w, h, rad, thickness, rgba) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const hw = w / 2;
  const hh = h / 2;
  const half = thickness / 2;
  const pad = Math.ceil(thickness + 2);
  const x0 = Math.max(0, Math.floor(x - pad));
  const y0 = Math.max(0, Math.floor(y - pad));
  const x1 = Math.min(surf.width - 1, Math.ceil(x + w + pad));
  const y1 = Math.min(surf.height - 1, Math.ceil(y + h + pad));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dist = Math.abs(sdRoundedRect(px + 0.5, py + 0.5, cx, cy, hw, hh, rad)) - half;
      if (dist <= 1) {
        const cov = 1 - smoothstep(-0.55, 0.75, dist);
        blendPixel(surf, px, py, rgba[0], rgba[1], rgba[2], rgba[3] * cov);
      }
    }
  }
}

function fillCircleAA(surf, cx, cy, radius, rgba) {
  const x0 = Math.max(0, Math.floor(cx - radius - 2));
  const y0 = Math.max(0, Math.floor(cy - radius - 2));
  const x1 = Math.min(surf.width - 1, Math.ceil(cx + radius + 2));
  const y1 = Math.min(surf.height - 1, Math.ceil(cy + radius + 2));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dist = Math.hypot(px + 0.5 - cx, py + 0.5 - cy) - radius;
      if (dist <= 1) {
        const cov = 1 - smoothstep(-0.55, 0.75, dist);
        blendPixel(surf, px, py, rgba[0], rgba[1], rgba[2], rgba[3] * cov);
      }
    }
  }
}

function fillRadialGlow(surf, cx, cy, radius, rgb, maxAlpha) {
  const x0 = Math.max(0, Math.floor(cx - radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const x1 = Math.min(surf.width - 1, Math.ceil(cx + radius));
  const y1 = Math.min(surf.height - 1, Math.ceil(cy + radius));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const t = Math.hypot(px + 0.5 - cx, py + 0.5 - cy) / radius;
      if (t < 1) {
        const falloff = Math.pow(1 - t, 2.2);
        blendPixel(surf, px, py, rgb[0], rgb[1], rgb[2], maxAlpha * falloff);
      }
    }
  }
}

function strokeCircleAA(surf, cx, cy, radius, thickness, rgba) {
  const half = thickness / 2;
  const pad = Math.ceil(thickness + 2);
  const x0 = Math.max(0, Math.floor(cx - radius - pad));
  const y0 = Math.max(0, Math.floor(cy - radius - pad));
  const x1 = Math.min(surf.width - 1, Math.ceil(cx + radius + pad));
  const y1 = Math.min(surf.height - 1, Math.ceil(cy + radius + pad));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dist = Math.abs(Math.hypot(px + 0.5 - cx, py + 0.5 - cy) - radius) - half;
      if (dist <= 1) {
        const cov = 1 - smoothstep(-0.55, 0.75, dist);
        blendPixel(surf, px, py, rgba[0], rgba[1], rgba[2], rgba[3] * cov);
      }
    }
  }
}

function drawCapsuleAA(surf, ax, ay, bx, by, radius, rgba) {
  const minX = Math.max(0, Math.floor(Math.min(ax, bx) - radius - 2));
  const minY = Math.max(0, Math.floor(Math.min(ay, by) - radius - 2));
  const maxX = Math.min(surf.width - 1, Math.ceil(Math.max(ax, bx) + radius + 2));
  const maxY = Math.min(surf.height - 1, Math.ceil(Math.max(ay, by) + radius + 2));
  const abx = bx - ax;
  const aby = by - ay;
  const abLenSq = abx * abx + aby * aby;
  for (let py = minY; py <= maxY; py++) {
    for (let px = minX; px <= maxX; px++) {
      const apx = px + 0.5 - ax;
      const apy = py + 0.5 - ay;
      const t = abLenSq > 0 ? clamp((apx * abx + apy * aby) / abLenSq, 0, 1) : 0;
      const dx = apx - abx * t;
      const dy = apy - aby * t;
      const dist = Math.hypot(dx, dy) - radius;
      if (dist <= 1) {
        const cov = 1 - smoothstep(-0.55, 0.75, dist);
        blendPixel(surf, px, py, rgba[0], rgba[1], rgba[2], rgba[3] * cov);
      }
    }
  }
}

function drawDashedRect(surf, x, y, w, h, thickness, dashLen, gapLen, rgba) {
  const drawEdge = (x0, y0, x1, y1) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const ux = (x1 - x0) / len;
    const uy = (y1 - y0) / len;
    for (let d = 0; d < len; d += dashLen + gapLen) {
      const segEnd = Math.min(len, d + dashLen);
      drawCapsuleAA(surf, x0 + ux * d, y0 + uy * d, x0 + ux * segEnd, y0 + uy * segEnd, thickness / 2, rgba);
    }
  };
  drawEdge(x, y, x + w, y);
  drawEdge(x + w, y, x + w, y + h);
  drawEdge(x + w, y + h, x, y + h);
  drawEdge(x, y + h, x, y);
}

function drawStar5(surf, cx, cy, outerR, innerR, rgba) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (Math.PI / 5) * i;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
  }
  const x0 = Math.max(0, Math.floor(cx - outerR - 2));
  const y0 = Math.max(0, Math.floor(cy - outerR - 2));
  const x1 = Math.min(surf.width - 1, Math.ceil(cx + outerR + 2));
  const y1 = Math.min(surf.height - 1, Math.ceil(cy + outerR + 2));

  const pointInPoly = (px, py) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0];
      const yi = pts[i][1];
      const xj = pts[j][0];
      const yj = pts[j][1];
      const intersect = ((yi > py) !== (yj > py)) &&
        (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  };

  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      // 2x2 subpixel AA sampling
      let hits = 0;
      if (pointInPoly(px + 0.25, py + 0.25)) hits++;
      if (pointInPoly(px + 0.75, py + 0.25)) hits++;
      if (pointInPoly(px + 0.25, py + 0.75)) hits++;
      if (pointInPoly(px + 0.75, py + 0.75)) hits++;
      if (hits > 0) {
        blendPixel(surf, px, py, rgba[0], rgba[1], rgba[2], rgba[3] * (hits / 4));
      }
    }
  }
}

// =========================================================================
// Game Motifs: 3D Stones, Golden Star Stone, "?" Item Box, 15x15 Board
// =========================================================================
function drawStone3D(surf, cx, cy, radius, kind) {
  // 2-layer ground contact offset discs
  fillCircleAA(surf, cx + radius * 0.12, cy + radius * 0.16, radius * 1.03, [8, 12, 22, 0.28]);
  fillCircleAA(surf, cx + radius * 0.05, cy + radius * 0.08, radius * 0.97, [6, 10, 18, 0.34]);

  const lx = cx - radius * 0.32;
  const ly = cy - radius * 0.34;
  const x0 = Math.max(0, Math.floor(cx - radius - 2));
  const y0 = Math.max(0, Math.floor(cy - radius - 2));
  const x1 = Math.min(surf.width - 1, Math.ceil(cx + radius + 2));
  const y1 = Math.min(surf.height - 1, Math.ceil(cy + radius + 2));

  let stops;
  let rimColor;
  let specColor;
  if (kind === 'black') {
    stops = [
      [0.0, [118, 127, 148]],
      [0.28, [56, 62, 76]],
      [0.72, [28, 31, 40]],
      [1.0, [13, 15, 21]]
    ];
    rimColor = [226, 232, 240, 0.34];
    specColor = [255, 255, 255, 0.34];
  } else if (kind === 'white') {
    stops = [
      [0.0, [255, 255, 255]],
      [0.54, [246, 249, 253]],
      [0.84, [219, 226, 236]],
      [1.0, [182, 193, 209]]
    ];
    rimColor = [148, 163, 184, 0.72];
    specColor = [255, 255, 255, 0.92];
  } else if (kind === 'blue') {
    stops = [
      [0.0, [184, 222, 255]],
      [0.34, [82, 154, 238]],
      [0.76, [48, 114, 196]],
      [1.0, [28, 72, 138]]
    ];
    rimColor = [191, 219, 254, 0.52];
    specColor = [239, 246, 255, 0.56];
  } else {
    // Golden Prism Star Stone
    stops = [
      [0.0, [255, 251, 214]],
      [0.35, [251, 191, 36]],
      [0.75, [217, 119, 6]],
      [1.0, [146, 64, 14]]
    ];
    rimColor = [254, 243, 199, 0.85];
    specColor = [255, 255, 255, 0.72];
  }

  const sampleStops = (t) => {
    const ct = clamp(t, 0, 1);
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i];
      const b = stops[i + 1];
      if (ct <= b[0]) {
        const f = (ct - a[0]) / Math.max(1e-6, b[0] - a[0]);
        return [
          lerp(a[1][0], b[1][0], f),
          lerp(a[1][1], b[1][1], f),
          lerp(a[1][2], b[1][2], f)
        ];
      }
    }
    return stops[stops.length - 1][1];
  };

  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const d = Math.hypot(px + 0.5 - cx, py + 0.5 - cy) - radius;
      if (d <= 1) {
        const cov = 1 - smoothstep(-0.55, 0.75, d);
        const gt = Math.hypot(px + 0.5 - lx, py + 0.5 - ly) / (radius * 1.38);
        const rgb = sampleStops(gt);
        blendPixel(surf, px, py, rgb[0], rgb[1], rgb[2], cov);
      }
    }
  }

  // Crisp outer rim
  strokeCircleAA(surf, cx, cy, radius - Math.max(0.6, radius * 0.03), Math.max(1.0, radius * 0.065), rimColor);

  // Upper-left specular highlight
  fillCircleAA(surf, cx - radius * 0.30, cy - radius * 0.32, Math.max(1.2, radius * 0.18), specColor);

  if (kind === 'star') {
    strokeCircleAA(surf, cx, cy, radius * 1.24, Math.max(1.2, radius * 0.08), [253, 224, 71, 0.55]);
    drawStar5(surf, cx, cy + radius * 0.02, radius * 0.62, radius * 0.27, [120, 53, 15, 0.85]);
    drawStar5(surf, cx, cy, radius * 0.56, radius * 0.24, [255, 255, 255, 0.98]);
  }
}

function drawQuestionBox(surf, cx, cy, size) {
  const x = cx - size / 2;
  const y = cy - size / 2;
  const rad = size * 0.24;

  // Offset contact disc/box
  fillRoundedRect(surf, x + size * 0.06, y + size * 0.09, size, size, rad, () => [15, 23, 42, 0.34]);

  // Amber-gold tile body
  fillRoundedRect(surf, x, y, size, size, rad, (px, py) => {
    const t = clamp(((px - x) + (py - y)) / (size * 2), 0, 1);
    return [
      lerp(251, 217, t),
      lerp(191, 119, t),
      lerp(36, 6, t),
      1
    ];
  });
  strokeRoundedRect(surf, x + 1, y + 1, size - 2, size - 2, rad * 0.9, Math.max(1.5, size * 0.07), [254, 243, 199, 0.92]);

  // Crisp vector "?" glyph
  const sw = Math.max(1.6, size * 0.075);
  const wCol = [255, 255, 255, 0.98];
  const r = size * 0.16;
  const arcCx = cx;
  const arcCy = cy - size * 0.12;
  const steps = 16;
  let prevX = null;
  let prevY = null;
  for (let i = 0; i <= steps; i++) {
    const ang = Math.PI * 1.05 + (Math.PI * 1.48 * i) / steps;
    const px = arcCx + Math.cos(ang) * r;
    const py = arcCy + Math.sin(ang) * r;
    if (prevX !== null) {
      drawCapsuleAA(surf, prevX, prevY, px, py, sw, wCol);
    }
    prevX = px;
    prevY = py;
  }
  drawCapsuleAA(surf, prevX, prevY, cx, cy + size * 0.08, sw, wCol);
  drawCapsuleAA(surf, cx, cy + size * 0.08, cx, cy + size * 0.14, sw, wCol);
  fillCircleAA(surf, cx, cy + size * 0.28, sw * 1.15, wCol);
}

function drawOmokBoard(surf, bx, by, bSize) {
  const pad = bSize * 0.072;
  const cell = (bSize - pad * 2) / 14;
  const gridPt = (r, c) => [bx + pad + c * cell, by + pad + r * cell];

  // Outer dark bevel + golden arena glow
  fillRoundedRect(surf, bx - 8, by - 8, bSize + 16, bSize + 16, 22, () => [15, 23, 42, 0.72]);
  strokeRoundedRect(surf, bx - 7, by - 7, bSize + 14, bSize + 14, 21, 3, [245, 176, 65, 0.65]);

  // Warm wood board surface with subtle grain modulation
  fillRoundedRect(surf, bx, by, bSize, bSize, 15, (px, py) => {
    const u = (px - bx) / bSize;
    const v = (py - by) / bSize;
    const grad = 0.55 * v + 0.45 * u;
    const grain = Math.sin(py * 0.19 + Math.sin(px * 0.03) * 2.2) * 3.5;
    return [
      clamp(lerp(238, 206, grad) + grain, 0, 255),
      clamp(lerp(207, 162, grad) + grain * 0.8, 0, 255),
      clamp(lerp(150, 96, grad) + grain * 0.5, 0, 255),
      1
    ];
  });
  strokeRoundedRect(surf, bx + 1.5, by + 1.5, bSize - 3, bSize - 3, 14, 2, [255, 243, 214, 0.55]);

  // 15x15 Grid lines
  const lineCol = [92, 62, 28, 0.72];
  const lineHalf = Math.max(0.65, bSize * 0.0016);
  for (let i = 0; i < 15; i++) {
    const [x0, y0] = gridPt(i, 0);
    const [x1, y1] = gridPt(i, 14);
    drawCapsuleAA(surf, x0, y0, x1, y1, lineHalf, lineCol);
    const [vx0, vy0] = gridPt(0, i);
    const [vx1, vy1] = gridPt(14, i);
    drawCapsuleAA(surf, vx0, vy0, vx1, vy1, lineHalf, lineCol);
  }

  // Outer perimeter bold border
  const [gLeft, gTop] = gridPt(0, 0);
  const [gRight, gBot] = gridPt(14, 14);
  strokeRoundedRect(surf, gLeft, gTop, gRight - gLeft, gBot - gTop, 0, Math.max(1.8, bSize * 0.004), [78, 50, 20, 0.85]);

  // Star points (Hoshi)
  const hoshi = [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]];
  for (const [r, c] of hoshi) {
    const [hx, hy] = gridPt(r, c);
    fillCircleAA(surf, hx, hy, Math.max(2.6, cell * 0.12), [74, 48, 18, 0.88]);
  }

  // Central 3x3 rotation zone dashed accent
  const [zLeft, zTop] = gridPt(6, 6);
  const [zRight, zBot] = gridPt(8, 8);
  const zMargin = cell * 0.48;
  fillRoundedRect(
    surf,
    zLeft - zMargin,
    zTop - zMargin,
    (zRight - zLeft) + zMargin * 2,
    (zBot - zTop) + zMargin * 2,
    8,
    () => [245, 158, 11, 0.11]
  );
  drawDashedRect(
    surf,
    zLeft - zMargin,
    zTop - zMargin,
    (zRight - zLeft) + zMargin * 2,
    (zBot - zTop) + zMargin * 2,
    Math.max(2, bSize * 0.0045),
    cell * 0.34,
    cell * 0.22,
    [217, 119, 6, 0.78]
  );

  // Subtle golden aura around center Star Stone
  const [cx, cy] = gridPt(7, 7);
  fillRadialGlow(surf, cx, cy, cell * 2.2, [251, 191, 36], 0.34);

  // "?" Item Boxes
  const boxCoords = [
    [3, 10],
    [11, 4],
    [5, 3]
  ];
  for (const [r, c] of boxCoords) {
    const [ix, iy] = gridPt(r, c);
    drawQuestionBox(surf, ix, iy, cell * 0.88);
  }

  // 3-Player Tactical Confrontation Stones (Black / White / Blue) + Central Star Stone
  const stoneR = cell * 0.44;
  const placements = [
    // Black stones (diagonal/vertical pressure)
    [6, 7, 'black'],
    [5, 8, 'black'],
    [8, 6, 'black'],
    [9, 5, 'black'],
    [6, 5, 'black'],
    [10, 8, 'black'],
    // White stones (counter-line)
    [7, 6, 'white'],
    [7, 8, 'white'],
    [6, 8, 'white'],
    [8, 8, 'white'],
    [5, 6, 'white'],
    [9, 9, 'white'],
    // Blue stones (asymmetric 3rd-player flank)
    [8, 7, 'blue'],
    [9, 7, 'blue'],
    [8, 5, 'blue'],
    [6, 9, 'blue'],
    [5, 10, 'blue'],
    [10, 6, 'blue'],
    // Central Golden Star Stone (★)
    [7, 7, 'star']
  ];
  for (const [r, c, kind] of placements) {
    const [sx, sy] = gridPt(r, c);
    drawStone3D(surf, sx, sy, kind === 'star' ? stoneR * 1.08 : stoneR, kind);
  }

  // Pulsing double concentric ring highlight on a key blue move (5, 10)
  const [lx, ly] = gridPt(5, 10);
  strokeCircleAA(surf, lx, ly, stoneR * 1.24, Math.max(1.8, cell * 0.065), [251, 191, 36, 0.72]);
  strokeCircleAA(surf, lx, ly, stoneR * 0.90, Math.max(1.8, cell * 0.07), [253, 224, 71, 0.95]);
}

// =========================================================================
// Clean Vector-Stroke Geometric Font (Uppercase ASCII + Digits + Symbols)
// =========================================================================
const GLYPHS = {
  '3': [[0.14, 0.16, 0.30, 0.05], [0.30, 0.05, 0.72, 0.05], [0.72, 0.05, 0.88, 0.20], [0.88, 0.20, 0.88, 0.35], [0.88, 0.35, 0.68, 0.48], [0.38, 0.48, 0.68, 0.48], [0.68, 0.48, 0.90, 0.62], [0.90, 0.62, 0.90, 0.80], [0.90, 0.80, 0.72, 0.95], [0.72, 0.95, 0.28, 0.95], [0.28, 0.95, 0.12, 0.84]],
  '5': [[0.86, 0.05, 0.16, 0.05], [0.16, 0.05, 0.14, 0.46], [0.14, 0.46, 0.72, 0.46], [0.72, 0.46, 0.90, 0.60], [0.90, 0.60, 0.90, 0.80], [0.90, 0.80, 0.72, 0.95], [0.72, 0.95, 0.26, 0.95], [0.26, 0.95, 0.12, 0.84]],
  '6': [[0.84, 0.12, 0.68, 0.05], [0.68, 0.05, 0.32, 0.05], [0.32, 0.05, 0.12, 0.24], [0.12, 0.24, 0.12, 0.78], [0.12, 0.78, 0.28, 0.95], [0.28, 0.95, 0.74, 0.95], [0.74, 0.95, 0.90, 0.78], [0.90, 0.78, 0.90, 0.62], [0.90, 0.62, 0.74, 0.48], [0.74, 0.48, 0.14, 0.48]],
  'A': [[0.08, 0.95, 0.5, 0.05], [0.5, 0.05, 0.92, 0.95], [0.24, 0.64, 0.76, 0.64]],
  'B': [[0.12, 0.05, 0.12, 0.95], [0.12, 0.05, 0.78, 0.05], [0.78, 0.05, 0.88, 0.25], [0.88, 0.25, 0.75, 0.48], [0.12, 0.48, 0.78, 0.48], [0.78, 0.48, 0.92, 0.72], [0.92, 0.72, 0.78, 0.95], [0.12, 0.95, 0.78, 0.95]],
  'C': [[0.9, 0.14, 0.72, 0.05], [0.72, 0.05, 0.28, 0.05], [0.28, 0.05, 0.1, 0.22], [0.1, 0.22, 0.1, 0.78], [0.1, 0.78, 0.28, 0.95], [0.28, 0.95, 0.72, 0.95], [0.72, 0.95, 0.9, 0.86]],
  'D': [[0.12, 0.05, 0.12, 0.95], [0.12, 0.05, 0.65, 0.05], [0.65, 0.05, 0.9, 0.26], [0.9, 0.26, 0.9, 0.74], [0.9, 0.74, 0.65, 0.95], [0.65, 0.95, 0.12, 0.95]],
  'E': [[0.14, 0.05, 0.14, 0.95], [0.14, 0.05, 0.9, 0.05], [0.14, 0.49, 0.76, 0.49], [0.14, 0.95, 0.9, 0.95]],
  'G': [[0.9, 0.14, 0.72, 0.05], [0.72, 0.05, 0.26, 0.05], [0.26, 0.05, 0.1, 0.22], [0.1, 0.22, 0.1, 0.78], [0.1, 0.78, 0.26, 0.95], [0.26, 0.95, 0.76, 0.95], [0.76, 0.95, 0.9, 0.80], [0.9, 0.80, 0.9, 0.54], [0.54, 0.54, 0.9, 0.54]],
  'H': [[0.14, 0.05, 0.14, 0.95], [0.86, 0.05, 0.86, 0.95], [0.14, 0.49, 0.86, 0.49]],
  'I': [[0.24, 0.05, 0.76, 0.05], [0.5, 0.05, 0.5, 0.95], [0.24, 0.95, 0.76, 0.95]],
  'K': [[0.14, 0.05, 0.14, 0.95], [0.88, 0.05, 0.18, 0.52], [0.36, 0.42, 0.9, 0.95]],
  'L': [[0.16, 0.05, 0.16, 0.95], [0.16, 0.95, 0.88, 0.95]],
  'M': [[0.1, 0.95, 0.1, 0.05], [0.1, 0.05, 0.5, 0.58], [0.5, 0.58, 0.9, 0.05], [0.9, 0.05, 0.9, 0.95]],
  'N': [[0.14, 0.95, 0.14, 0.05], [0.14, 0.05, 0.86, 0.95], [0.86, 0.95, 0.86, 0.05]],
  'O': [[0.28, 0.05, 0.72, 0.05], [0.72, 0.05, 0.9, 0.24], [0.9, 0.24, 0.9, 0.76], [0.9, 0.76, 0.72, 0.95], [0.72, 0.95, 0.28, 0.95], [0.28, 0.95, 0.1, 0.76], [0.1, 0.76, 0.1, 0.24], [0.1, 0.24, 0.28, 0.05]],
  'P': [[0.14, 0.95, 0.14, 0.05], [0.14, 0.05, 0.74, 0.05], [0.74, 0.05, 0.9, 0.20], [0.9, 0.20, 0.9, 0.38], [0.9, 0.38, 0.74, 0.53], [0.74, 0.53, 0.14, 0.53]],
  'R': [[0.14, 0.95, 0.14, 0.05], [0.14, 0.05, 0.74, 0.05], [0.74, 0.05, 0.9, 0.20], [0.9, 0.20, 0.9, 0.38], [0.9, 0.38, 0.74, 0.52], [0.74, 0.52, 0.14, 0.52], [0.56, 0.52, 0.9, 0.95]],
  'S': [[0.88, 0.16, 0.72, 0.05], [0.72, 0.05, 0.26, 0.05], [0.26, 0.05, 0.12, 0.18], [0.12, 0.18, 0.12, 0.36], [0.12, 0.36, 0.28, 0.48], [0.28, 0.48, 0.74, 0.52], [0.74, 0.52, 0.9, 0.65], [0.9, 0.65, 0.9, 0.82], [0.9, 0.82, 0.74, 0.95], [0.74, 0.95, 0.26, 0.95], [0.26, 0.95, 0.1, 0.84]],
  'T': [[0.08, 0.05, 0.92, 0.05], [0.5, 0.05, 0.5, 0.95]],
  'U': [[0.14, 0.05, 0.14, 0.78], [0.14, 0.78, 0.30, 0.95], [0.30, 0.95, 0.70, 0.95], [0.70, 0.95, 0.86, 0.78], [0.86, 0.78, 0.86, 0.05]],
  'V': [[0.1, 0.05, 0.5, 0.95], [0.5, 0.95, 0.9, 0.05]],
  'W': [[0.08, 0.05, 0.28, 0.95], [0.28, 0.95, 0.50, 0.42], [0.50, 0.42, 0.72, 0.95], [0.72, 0.95, 0.92, 0.05]],
  'Y': [[0.1, 0.05, 0.5, 0.50], [0.9, 0.05, 0.5, 0.50], [0.5, 0.50, 0.5, 0.95]],
  'Z': [[0.1, 0.05, 0.9, 0.05], [0.9, 0.05, 0.1, 0.95], [0.1, 0.95, 0.9, 0.95]],
  '+': [[0.5, 0.2, 0.5, 0.8], [0.2, 0.5, 0.8, 0.5]],
  '-': [[0.2, 0.5, 0.8, 0.5]],
  '.': [[0.46, 0.88, 0.54, 0.88]]
};

function drawVectorText(surf, text, x, y, charW, charH, gap, strokeR, rgba) {
  let cursor = x;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i].toUpperCase();
    if (ch === ' ') {
      cursor += charW * 0.58;
      continue;
    }
    const segs = GLYPHS[ch];
    if (segs) {
      for (const s of segs) {
        drawCapsuleAA(
          surf,
          cursor + s[0] * charW,
          y + s[1] * charH,
          cursor + s[2] * charW,
          y + s[3] * charH,
          strokeR,
          rgba
        );
      }
    }
    cursor += (ch === '.' || ch === 'I' ? charW * 0.55 : charW) + gap;
  }
}

// =========================================================================
// Asset Renderers
// =========================================================================
function renderBrandIcon(size, { roundedBg }) {
  // Supersample 2x (4x for 48px) for crisp anti-aliased edges
  const ss = size <= 64 ? 4 : 2;
  const S = size * ss;
  const surf = createSurface(S, S);
  const pad = roundedBg ? S * 0.035 : 0;
  const bgRad = roundedBg ? S * 0.22 : 0;

  // 1. Deep navy slate outer icon tile
  fillRoundedRect(surf, pad, pad, S - pad * 2, S - pad * 2, bgRad, (px, py) => {
    const d = Math.hypot(px - S * 0.35, py - S * 0.28) / S;
    return [
      lerp(30, 12, clamp(d, 0, 1)),
      lerp(46, 20, clamp(d, 0, 1)),
      lerp(78, 38, clamp(d, 0, 1)),
      1
    ];
  });

  // 2. Warm wood tactical board inlay square in center
  const inlayMargin = S * (roundedBg ? 0.13 : 0.14);
  const inlaySize = S - inlayMargin * 2;
  fillRoundedRect(surf, inlayMargin, inlayMargin, inlaySize, inlaySize, S * 0.13, (px, py) => {
    const t = clamp(((px - inlayMargin) + (py - inlayMargin)) / (inlaySize * 2), 0, 1);
    return [
      lerp(222, 178, t),
      lerp(184, 130, t),
      lerp(122, 72, t),
      1
    ];
  });

  // Subtle 3x3 board grid lines inside inlay
  const gCol = [86, 56, 24, 0.45];
  const gStep = inlaySize / 4;
  for (let i = 1; i <= 3; i++) {
    const p = inlayMargin + gStep * i;
    drawCapsuleAA(surf, inlayMargin + S * 0.04, p, inlayMargin + inlaySize - S * 0.04, p, S * 0.008, gCol);
    drawCapsuleAA(surf, p, inlayMargin + S * 0.04, p, inlayMargin + inlaySize - S * 0.04, S * 0.008, gCol);
  }

  // Gold bezel trim around inlay + subtle outer gold accent
  strokeRoundedRect(surf, inlayMargin, inlayMargin, inlaySize, inlaySize, S * 0.13, S * 0.022, [245, 176, 65, 0.92]);
  if (roundedBg) {
    strokeRoundedRect(surf, pad + S * 0.015, pad + S * 0.015, S - (pad + S * 0.015) * 2, S - (pad + S * 0.015) * 2, bgRad * 0.95, S * 0.018, [245, 176, 65, 0.45]);
  }

  // 3. High-contrast 3-stone triangular emblem (Black top, Blue bottom-left, White bottom-right)
  const stoneR = S * 0.185;
  const cx = S * 0.5;
  const topY = S * 0.335;
  const botY = S * 0.665;
  const spreadX = S * 0.215;

  // Subtle glowing triangle link + central golden star heart
  drawCapsuleAA(surf, cx, topY, cx - spreadX, botY, S * 0.014, [254, 243, 199, 0.48]);
  drawCapsuleAA(surf, cx - spreadX, botY, cx + spreadX, botY, S * 0.014, [254, 243, 199, 0.48]);
  drawCapsuleAA(surf, cx + spreadX, botY, cx, topY, S * 0.014, [254, 243, 199, 0.48]);

  drawStone3D(surf, cx, topY, stoneR, 'black');
  drawStone3D(surf, cx - spreadX, botY, stoneR, 'blue');
  drawStone3D(surf, cx + spreadX, botY, stoneR, 'white');

  // Center golden star badge linking the 3 stones
  const starCy = S * 0.545;
  fillCircleAA(surf, cx, starCy, S * 0.095, [217, 119, 6, 0.96]);
  strokeCircleAA(surf, cx, starCy, S * 0.095, S * 0.014, [254, 243, 199, 0.95]);
  drawStar5(surf, cx, starCy, S * 0.068, S * 0.030, [255, 255, 255, 0.98]);

  return downsampleSurface(surf, size, size);
}

function renderOgPreview() {
  const W = 1200;
  const H = 630;
  const surf = createSurface(W, H);

  // Dark tactical arena backdrop
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const v = y / H;
      const diag = 0.6 * u + 0.4 * v;
      const idx = (y * W + x) * 4;
      surf.data[idx] = Math.round(lerp(11, 22, diag));
      surf.data[idx + 1] = Math.round(lerp(17, 34, diag));
      surf.data[idx + 2] = Math.round(lerp(33, 58, diag));
      surf.data[idx + 3] = 255;
    }
  }

  // Ambient arena glows (cobalt & warm gold)
  fillRadialGlow(surf, 315, 315, 420, [59, 130, 246], 0.24);
  fillRadialGlow(surf, 960, 150, 380, [245, 158, 11], 0.18);
  fillRadialGlow(surf, 880, 520, 320, [99, 102, 241], 0.14);

  // Subtle decorative outer arena frame
  strokeRoundedRect(surf, 18, 18, W - 36, H - 36, 22, 2, [148, 163, 184, 0.22]);

  // Left: Full 15x15 Tactical Omok Board (510x510)
  drawOmokBoard(surf, 60, 60, 510);

  // Right: Brand Showcase Column (x: 625..1145)
  const rx = 628;

  // Top 3-stone triad crest + golden star pill
  fillRoundedRect(surf, rx, 72, 188, 52, 26, () => [30, 41, 59, 0.88]);
  strokeRoundedRect(surf, rx, 72, 188, 52, 26, 2, [245, 176, 65, 0.55]);
  drawStone3D(surf, rx + 34, 98, 14, 'black');
  drawStone3D(surf, rx + 70, 98, 14, 'white');
  drawStone3D(surf, rx + 106, 98, 14, 'blue');
  drawStone3D(surf, rx + 150, 98, 15, 'star');

  // Bold geometric vector title: "3P OMOK" + "ARENA"
  drawVectorText(surf, '3P OMOK', rx, 158, 48, 66, 15, 5.2, [248, 250, 252, 0.98]);
  drawVectorText(surf, 'ARENA', rx, 246, 56, 72, 18, 5.8, [251, 191, 36, 0.98]);

  // Accent divider gradient bar
  fillRoundedRect(surf, rx, 342, 496, 5, 2.5, (px) => {
    const t = clamp((px - rx) / 496, 0, 1);
    return [lerp(59, 245, t), lerp(130, 176, t), lerp(246, 65, t), 0.92];
  });

  // Feature Pill 1: 3-Player Battle
  const drawFeaturePill = (py, iconDrawer, label) => {
    fillRoundedRect(surf, rx, py, 502, 54, 14, () => [30, 41, 59, 0.78]);
    strokeRoundedRect(surf, rx, py, 502, 54, 14, 1.5, [148, 163, 184, 0.28]);
    iconDrawer(rx + 32, py + 27);
    drawVectorText(surf, label, rx + 66, py + 17, 16, 20, 6, 2.0, [226, 232, 240, 0.95]);
  };

  drawFeaturePill(
    368,
    (ix, iy) => {
      drawStone3D(surf, ix - 8, iy - 6, 8, 'black');
      drawStone3D(surf, ix + 8, iy - 6, 8, 'white');
      drawStone3D(surf, ix, iy + 8, 8, 'blue');
    },
    '3P ASYMMETRIC BATTLE'
  );

  drawFeaturePill(
    434,
    (ix, iy) => {
      drawQuestionBox(surf, ix, iy, 30);
    },
    '56 ITEMS + OVERCLOCK'
  );

  drawFeaturePill(
    500,
    (ix, iy) => {
      drawStone3D(surf, ix, iy, 14, 'star');
    },
    'SHRINK ZONE + 5 MAPS'
  );

  // Subtle domain footer tag
  drawVectorText(surf, 'SSAMGOO.P-E.KR', rx + 116, 574, 13, 16, 5, 1.5, [148, 163, 184, 0.82]);

  return surf;
}

function renderThumbSquare() {
  const S = 800;
  const surf = createSurface(S, S);

  // Deep radial arena backdrop
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const d = Math.hypot(x - S * 0.5, y - S * 0.5) / (S * 0.72);
      const idx = (y * S + x) * 4;
      surf.data[idx] = Math.round(lerp(24, 10, clamp(d, 0, 1)));
      surf.data[idx + 1] = Math.round(lerp(38, 16, clamp(d, 0, 1)));
      surf.data[idx + 2] = Math.round(lerp(66, 30, clamp(d, 0, 1)));
      surf.data[idx + 3] = 255;
    }
  }

  fillRadialGlow(surf, 400, 400, 430, [245, 158, 11], 0.22);
  fillRadialGlow(surf, 200, 620, 320, [59, 130, 246], 0.20);

  strokeRoundedRect(surf, 20, 20, S - 40, S - 40, 30, 3, [245, 176, 65, 0.42]);

  // Centered high-impact 15x15 tactical Omok board (656x656)
  drawOmokBoard(surf, 72, 72, 656);

  return surf;
}

// =========================================================================
// Main Execution
// =========================================================================
function main() {
  if (!fs.existsSync(PUBLIC_DIR)) {
    fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  }

  const icon48 = renderBrandIcon(48, { roundedBg: true });
  const png48 = encodePNG(48, 48, icon48.data);

  const icon192 = renderBrandIcon(192, { roundedBg: true });
  const png192 = encodePNG(192, 192, icon192.data);

  const apple180 = renderBrandIcon(180, { roundedBg: false });
  const png180 = encodePNG(180, 180, apple180.data);

  const ico48 = encodeICOFromPNG(png48, 48, 48);

  const ogSurf = renderOgPreview();
  const pngOg = encodePNG(ogSurf.width, ogSurf.height, ogSurf.data);

  const thumbSurf = renderThumbSquare();
  const pngThumb = encodePNG(thumbSurf.width, thumbSurf.height, thumbSurf.data);

  const outputs = [
    ['favicon-48x48.png', png48],
    ['favicon-192x192.png', png192],
    ['apple-touch-icon.png', png180],
    ['favicon.ico', ico48],
    ['og-preview.png', pngOg],
    ['thumb-square.png', pngThumb]
  ];

  for (const [name, buf] of outputs) {
    const outPath = path.join(PUBLIC_DIR, name);
    fs.writeFileSync(outPath, buf);
    console.log(`Generated ${name} (${buf.length} bytes)`);
  }
}

main();
