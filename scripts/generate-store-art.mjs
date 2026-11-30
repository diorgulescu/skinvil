// SPDX-License-Identifier: GPL-3.0-only
/**
 * Cross-platform Microsoft Store Listing Art Generator for Skinvil.
 *
 * Generates 6 high-resolution, 100% opaque 24-bit RGB PNG files (no alpha channel)
 * in `packaging/msix/store-art/` from the canonical `app-icon.svg` and Skinvil's
 * Tactile Voxel Studio visual identity:
 *   1. poster-720x1080.png       (720 x 1080 px   — 2:3 Poster Art)
 *   2. poster-1440x2160.png      (1440 x 2160 px  — 2:3 Poster Art @2x)
 *   3. boxart-1080x1080.png      (1080 x 1080 px  — 1:1 Box Art)
 *   4. boxart-2160x2160.png      (2160 x 2160 px  — 1:1 Box Art @2x)
 *   5. superhero-1920x1080.png   (1920 x 1080 px  — 16:9 Super Hero Art)
 *   6. superhero-3840x2160.png   (3840 x 2160 px  — 16:9 Super Hero Art 4K)
 *
 * Usage:
 *   node scripts/generate-store-art.mjs [--out <dir>] [--browser <executable-path>]
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const APP_ICON_SVG_PATH = path.join(REPO_ROOT, 'app-icon.svg');
const DEFAULT_OUT_DIR = path.join(REPO_ROOT, 'packaging', 'msix', 'store-art');

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const STORE_ART_TARGETS = [
  { filename: 'poster-720x1080.png', layout: 'poster', width: 720, height: 1080 },
  { filename: 'poster-1440x2160.png', layout: 'poster', width: 1440, height: 2160 },
  { filename: 'boxart-1080x1080.png', layout: 'boxart', width: 1080, height: 1080 },
  { filename: 'boxart-2160x2160.png', layout: 'boxart', width: 2160, height: 2160 },
  { filename: 'superhero-1920x1080.png', layout: 'superhero', width: 1920, height: 1080 },
  { filename: 'superhero-3840x2160.png', layout: 'superhero', width: 3840, height: 2160 },
];

// Precomputed IEEE 802.3 CRC-32 table for PNG verification & RGB encoding
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function makePngChunk(typeAscii, dataBuffer) {
  const typeBuf = Buffer.from(typeAscii, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(dataBuffer.length, 0);
  const crcInput = Buffer.concat([typeBuf, dataBuffer]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, dataBuffer, crcBuf]);
}

/**
 * Ensures the PNG buffer has exact target dimensions and is encoded as pure 24-bit RGB
 * (`colorType = 2`, 8-bit/color, non-interlaced, zero alpha channel / zero `tRNS` chunk).
 */
function ensureStrictRgbPng(buffer, expectedWidth, expectedHeight) {
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Rendered output is not a valid PNG file.');
  }

  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let hasTrns = false;
  const idatChunks = [];

  let offset = 8;
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const chunkData = buffer.subarray(dataStart, dataEnd);

    if (type === 'IHDR') {
      width = chunkData.readUInt32BE(0);
      height = chunkData.readUInt32BE(4);
      bitDepth = chunkData[8];
      colorType = chunkData[9];
      interlace = chunkData[12];
    } else if (type === 'tRNS') {
      hasTrns = true;
    } else if (type === 'IDAT') {
      idatChunks.push(chunkData);
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (width !== expectedWidth || height !== expectedHeight) {
    throw new Error(
      `PNG dimension mismatch: got ${width}x${height}, expected ${expectedWidth}x${expectedHeight}.`
    );
  }

  // Already strict 8-bit/color RGB without tRNS transparency chunk
  if (bitDepth === 8 && colorType === 2 && interlace === 0 && !hasTrns) {
    return buffer;
  }

  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2) || interlace !== 0) {
    throw new Error(
      `Unsupported PNG color format (bitDepth=${bitDepth}, colorType=${colorType}, interlace=${interlace}).`
    );
  }

  // Decode scanlines and re-encode as pure 24-bit RGB (composited over #0B1020)
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const unfiltering = new Uint8Array(height * stride);

  for (let y = 0; y < height; y += 1) {
    const filterType = raw[y * (1 + stride)];
    const rowIn = y * (1 + stride) + 1;
    const rowOut = y * stride;
    const prevRow = (y - 1) * stride;

    for (let i = 0; i < stride; i += 1) {
      const xByte = raw[rowIn + i];
      const left = i >= bpp ? unfiltering[rowOut + i - bpp] : 0;
      const up = y > 0 ? unfiltering[prevRow + i] : 0;
      const upLeft = y > 0 && i >= bpp ? unfiltering[prevRow + i - bpp] : 0;

      let recon = 0;
      if (filterType === 0) recon = xByte;
      else if (filterType === 1) recon = (xByte + left) & 0xff;
      else if (filterType === 2) recon = (xByte + up) & 0xff;
      else if (filterType === 3) recon = (xByte + ((left + up) >> 1)) & 0xff;
      else if (filterType === 4) recon = (xByte + paethPredictor(left, up, upLeft)) & 0xff;
      else throw new Error(`Unsupported PNG scanline filter ${filterType}`);

      unfiltering[rowOut + i] = recon;
    }
  }

  const rgbPixels = new Uint8Array(width * height * 3);
  const bgR = 0x0b;
  const bgG = 0x10;
  const bgB = 0x20;

  for (let p = 0; p < width * height; p += 1) {
    if (bpp === 4) {
      const a = unfiltering[p * 4 + 3] / 255;
      rgbPixels[p * 3] = Math.round(unfiltering[p * 4] * a + bgR * (1 - a));
      rgbPixels[p * 3 + 1] = Math.round(unfiltering[p * 4 + 1] * a + bgG * (1 - a));
      rgbPixels[p * 3 + 2] = Math.round(unfiltering[p * 4 + 2] * a + bgB * (1 - a));
    } else {
      rgbPixels[p * 3] = unfiltering[p * 3];
      rgbPixels[p * 3 + 1] = unfiltering[p * 3 + 1];
      rgbPixels[p * 3 + 2] = unfiltering[p * 3 + 2];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit
  ihdr[9] = 2; // RGB (no alpha channel)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const outStride = width * 3;
  const outRaw = Buffer.alloc(height * (1 + outStride));
  for (let y = 0; y < height; y += 1) {
    const rOut = y * (1 + outStride);
    const rSrc = y * outStride;
    outRaw[rOut] = 1; // Sub filter
    for (let i = 0; i < outStride; i += 1) {
      const curr = rgbPixels[rSrc + i];
      const left = i >= 3 ? rgbPixels[rSrc + i - 3] : 0;
      outRaw[rOut + 1 + i] = (curr - left) & 0xff;
    }
  }

  const compressed = zlib.deflateSync(outRaw, { level: 9 });
  return Buffer.concat([
    PNG_SIGNATURE,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function detectHeadlessBrowser(explicitBrowser) {
  if (explicitBrowser) {
    if (!fs.existsSync(explicitBrowser)) {
      throw new Error(`Specified browser binary not found: ${explicitBrowser}`);
    }
    return explicitBrowser;
  }

  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }

  const candidates = [
    // macOS
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    // Windows
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    // Linux
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    'Could not locate a Chromium-based browser (Chrome, Edge, Chromium, or Brave) for vector rendering. Pass --browser <path> or set CHROME_PATH.'
  );
}

/**
 * Generates an isometric 3-face SVG voxel cube centered at `(cx, cy)` with radius `r`.
 */
function renderIsoVoxelCube({ cx, cy, r, topColor, leftColor, rightColor, strokeColor, opacity = 1 }) {
  const dx = +(r * 0.8660254).toFixed(2);
  const dy = +(r * 0.5).toFixed(2);

  const topFace = `M ${cx} ${cy - r} L ${cx + dx} ${cy - dy} L ${cx} ${cy} L ${cx - dx} ${cy - dy} Z`;
  const leftFace = `M ${cx - dx} ${cy - dy} L ${cx} ${cy} L ${cx} ${cy + r} L ${cx - dx} ${cy + dy} Z`;
  const rightFace = `M ${cx} ${cy} L ${cx + dx} ${cy - dy} L ${cx + dx} ${cy + dy} L ${cx} ${cy + r} Z`;
  const outerHex = `M ${cx} ${cy - r} L ${cx + dx} ${cy - dy} L ${cx + dx} ${cy + dy} L ${cx} ${cy + r} L ${cx - dx} ${cy + dy} L ${cx - dx} ${cy - dy} Z`;

  return `
    <g opacity="${opacity}">
      <path d="${topFace}" fill="${topColor}" />
      <path d="${leftFace}" fill="${leftColor}" />
      <path d="${rightFace}" fill="${rightColor}" />
      <path d="${outerHex}" fill="none" stroke="${strokeColor}" stroke-width="${Math.max(2, Math.round(r * 0.08))}" stroke-linejoin="round" />
    </g>`;
}

/**
 * Extracts inner SVG markup from `app-icon.svg` and namespaces gradient IDs
 * so it embeds cleanly inside the larger Store Art SVG scene at arbitrary resolution.
 */
function loadInlineAppIconGroup() {
  const rawSvg = fs.readFileSync(APP_ICON_SVG_PATH, 'utf8');
  const inner = rawSvg
    .replace(/^[\s\S]*?<svg[^>]*>/i, '')
    .replace(/<\/svg>\s*$/i, '')
    .replace(/id="bgGrad"/g, 'id="skinvilIconBgGrad"')
    .replace(/url\(#bgGrad\)/g, 'url(#skinvilIconBgGrad)');
  return inner;
}

/**
 * Builds stepped voxel terrain silhouettes along the bottom edge (outside safe zones)
 * to evoke a rich atmospheric 3D voxel world horizon.
 */
function renderSteppedVoxelHorizon(designW, designH) {
  let cols = 24;
  let backHeights;
  let frontHeights;
  let unitH = 64;

  if (designW === 1440) {
    cols = 18;
    unitH = 58;
    backHeights = [3.4, 4.1, 3.6, 2.8, 2.1, 1.6, 1.3, 1.1, 1.0, 1.0, 1.2, 1.5, 1.9, 2.5, 3.2, 3.9, 4.3, 3.6];
    frontHeights = [2.1, 2.5, 1.9, 1.4, 1.0, 0.7, 0.5, 0.45, 0.45, 0.45, 0.55, 0.75, 1.1, 1.5, 2.0, 2.4, 2.7, 2.2];
  } else if (designW === 2160) {
    cols = 24;
    unitH = 64;
    backHeights = [4.0, 4.5, 3.9, 3.3, 2.7, 2.2, 1.7, 1.4, 1.2, 1.0, 0.9, 0.9, 0.9, 1.0, 1.2, 1.5, 1.9, 2.4, 3.0, 3.5, 4.1, 4.6, 4.2, 3.7];
    frontHeights = [2.5, 2.8, 2.3, 1.8, 1.4, 1.0, 0.75, 0.6, 0.5, 0.45, 0.4, 0.4, 0.4, 0.45, 0.55, 0.7, 0.95, 1.3, 1.7, 2.1, 2.6, 2.9, 2.6, 2.2];
  } else {
    // 3840x2160 16:9 panoramic low-profile atmospheric voxel horizon (stays soft & unobtrusive in bottom third)
    cols = 32;
    unitH = 54;
    backHeights = [
      2.6, 3.1, 2.8, 2.3, 1.9, 1.6, 1.4, 1.2, 1.1, 1.0, 1.1, 1.3, 1.5, 1.7, 1.9, 2.1,
      2.3, 2.0, 1.8, 1.7, 1.9, 2.2, 2.6, 3.0, 3.3, 2.9, 2.6, 2.8, 3.2, 3.6, 3.9, 3.4,
    ];
    frontHeights = [
      1.4, 1.7, 1.5, 1.2, 0.95, 0.8, 0.7, 0.6, 0.55, 0.5, 0.55, 0.65, 0.75, 0.85, 0.95, 1.05,
      1.15, 1.0, 0.9, 0.85, 0.95, 1.15, 1.35, 1.6, 1.8, 1.55, 1.4, 1.55, 1.85, 2.15, 2.35, 2.0,
    ];
  }

  const blockW = designW / cols;
  const parts = [];

  // Distant indigo mountain voxel ridge
  for (let i = 0; i < cols; i += 1) {
    const h = Math.round(backHeights[i] * unitH);
    const x = Math.round(i * blockW);
    const y = designH - h;
    const w = Math.ceil(blockW) + 1;
    parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#121C38" />`);
    parts.push(`<rect x="${x}" y="${y}" width="${w}" height="8" fill="#1E315C" opacity="0.78" />`);
  }

  // Foreground dark slate + emerald/cyan/amber rim voxel blocks
  for (let i = 0; i < cols; i += 1) {
    const h = Math.round(frontHeights[i] * unitH);
    const x = Math.round(i * blockW);
    const y = designH - h;
    const w = Math.ceil(blockW) + 1;
    const rimColor = i % 3 === 0 ? '#10B981' : i % 3 === 1 ? '#38BDF8' : '#F59E0B';
    parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#0C1326" />`);
    parts.push(`<rect x="${x}" y="${y}" width="${w}" height="9" fill="${rimColor}" opacity="0.52" />`);
    if (h > 95 && i % 5 === 2) {
      const lx = x + Math.round(blockW * 0.38);
      const ly = y + 32;
      parts.push(`<rect x="${lx}" y="${ly}" width="14" height="14" fill="#FBBF24" opacity="0.48" />`);
    }
  }

  return parts.join('\n');
}

/**
 * Renders a 3D three-quarter axonometric voxel cuboid with pixel-mapped front, side, and top faces.
 * Used on the 16:9 Super Hero Art right-side Studio Showcase for crisp 4K vector voxel characters.
 */
function createAxonProjector(originX, originY, voxelPx, facing = 'left') {
  // facing='left': character looks slightly left toward the SKINVIL brand lockup (front + right side + top visible)
  const rx = facing === 'left' ? 0.9 : 0.88;
  const ry = facing === 'left' ? 0.16 : -0.16;
  const dx = facing === 'left' ? 0.44 : -0.44;
  const dy = -0.22;

  function project(vx, vy, vz) {
    const sx = originX + (vx * rx + vz * dx) * voxelPx;
    const sy = originY + (vx * ry + vz * dy - vy) * voxelPx;
    return [sx, sy];
  }

  function poly(pts, fill, extra = '') {
    const d = pts.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
    return `<polygon points="${d}" fill="${fill}" ${extra}/>`;
  }

  /**
   * Renders a solid or pixel-textured 3D voxel cuboid spanning `[x..x+w] x [y..y+h] x [z..z+d]`.
   * `frontGrid` is an optional `h` rows x `w` cols array of hex colors (top row first).
   */
  function renderBox({
    x,
    y,
    z,
    w,
    h,
    d,
    topColor,
    frontColor,
    sideColor,
    frontGrid = null,
    outlineColor = '#090E1C',
    outlineWidth = 2.5,
  }) {
    const out = [];

    // 1. Top face (y + h)
    const t0 = project(x, y + h, z);
    const t1 = project(x + w, y + h, z);
    const t2 = project(x + w, y + h, z + d);
    const t3 = project(x, y + h, z + d);
    out.push(poly([t0, t1, t2, t3], topColor, `stroke="${topColor}" stroke-width="0.6"`));

    // 2. Side face (x + w when facing='left')
    const sxEdge = x + w;
    const s0 = project(sxEdge, y, z);
    const s1 = project(sxEdge, y, z + d);
    const s2 = project(sxEdge, y + h, z + d);
    const s3 = project(sxEdge, y + h, z);
    out.push(poly([s0, s1, s2, s3], sideColor, `stroke="${sideColor}" stroke-width="0.6"`));

    // 3. Front face (z = 0) — either solid or crisp per-texel pixel grid
    if (frontGrid && frontGrid.length === h) {
      for (let row = 0; row < h; row += 1) {
        const vy = y + (h - 1 - row);
        const rowColors = frontGrid[row];
        for (let col = 0; col < w; col += 1) {
          const hex = rowColors[col] || frontColor;
          const p0 = project(x + col, vy, z);
          const p1 = project(x + col + 1, vy, z);
          const p2 = project(x + col + 1, vy + 1, z);
          const p3 = project(x + col, vy + 1, z);
          out.push(poly([p0, p1, p2, p3], hex, `stroke="${hex}" stroke-width="0.55"`));
        }
      }
    } else {
      const f0 = project(x, y, z);
      const f1 = project(x + w, y, z);
      const f2 = project(x + w, y + h, z);
      const f3 = project(x, y + h, z);
      out.push(poly([f0, f1, f2, f3], frontColor, `stroke="${frontColor}" stroke-width="0.6"`));
    }

    // Crisp outer silhouette stroke around the 6-vertex hexagon of the cuboid
    const b0 = project(x, y, z);
    const b1 = project(x + w, y, z);
    const b2 = project(x + w, y, z + d);
    const b3 = project(x + w, y + h, z + d);
    const b4 = project(x, y + h, z + d);
    const b5 = project(x, y + h, z);
    out.push(
      poly(
        [b0, b1, b2, b3, b4, b5],
        'none',
        `stroke="${outlineColor}" stroke-width="${outlineWidth}" stroke-linejoin="round"`
      )
    );

    return out.join('\n');
  }

  return { project, renderBox };
}

/**
 * Renders the Royal Knight 3D voxel hero (centerpiece inside the 16:9 Studio Stage)
 * with pixel-accurate helmet, gold visor band, royal tabard crest, pauldrons, and hover paint cursor.
 */
function renderRoyalKnight3D(originX, originY, voxelPx) {
  const { project, renderBox } = createAxonProjector(originX, originY, voxelPx, 'left');

  const S = '#94A3B8'; // bright steel
  const M = '#64748B'; // mid steel
  const D = '#475569'; // dark steel
  const G = '#FBBF24'; // royal gold
  const A = '#D97706'; // amber gold shadow
  const F = '#E6AC82'; // warm skin tone
  const E = '#C98A63'; // skin shadow
  const W = '#F8FAFC'; // eye sclera
  const K = '#0F172A'; // eye pupil
  const R = '#EF4444'; // crimson tabard
  const B = '#78350F'; // leather belt

  const headGrid = [
    [S, S, S, S, S, S, S, S],
    [S, M, S, S, S, S, M, S],
    [G, G, G, G, G, G, G, A],
    [M, F, F, F, F, F, F, M],
    [M, W, K, F, F, K, W, M],
    [M, F, F, E, E, F, F, M],
    [D, E, F, F, F, F, E, D],
    [D, D, M, M, M, M, D, D],
  ];

  const torsoGrid = [
    [M, S, S, M, M, S, S, M],
    [M, S, R, R, R, R, S, M],
    [M, M, R, G, G, R, M, M],
    [D, M, R, G, G, R, M, D],
    [M, M, R, G, G, R, M, M],
    [M, S, R, R, R, R, S, M],
    [D, M, M, M, M, M, M, D],
    [B, B, B, G, G, B, B, B],
    [B, B, B, A, A, B, B, B],
    [D, M, S, D, D, S, M, D],
    [D, D, M, D, D, M, D, D],
    [D, D, D, D, D, D, D, D],
  ];

  const armGrid = [
    [G, G, G, A],
    [G, G, A, A],
    [A, A, A, A],
    [S, S, M, M],
    [M, S, M, D],
    [M, M, D, D],
    [S, M, M, D],
    [M, M, D, D],
    [D, D, D, D],
    [F, F, E, E],
    [F, E, E, E],
    [E, E, E, E],
  ];

  const legGrid = [
    [D, M, M, D],
    [M, S, M, D],
    [M, S, M, D],
    [D, M, M, D],
    [M, S, S, M],
    [M, M, M, D],
    [D, M, M, D],
    [D, D, M, D],
    [D, D, D, D],
    [K, D, D, K],
    [K, K, K, K],
    [K, K, K, K],
  ];

  // Painter's order (back-to-front along depth & left-to-right):
  // Left Arm (x = -4..0) -> Left Leg (x = 0..4) -> Right Leg (x = 4..8) -> Torso (x = 0..8) -> Head (x = 0..8) -> Right Arm (x = 8..12)
  const parts = [
    // Left arm (viewer's left)
    renderBox({
      x: -4,
      y: 12,
      z: 0,
      w: 4,
      h: 12,
      d: 4,
      topColor: '#FDE68A',
      frontColor: M,
      sideColor: D,
      frontGrid: armGrid,
    }),
    // Left leg
    renderBox({
      x: 0,
      y: 0,
      z: 0,
      w: 4,
      h: 12,
      d: 4,
      topColor: D,
      frontColor: M,
      sideColor: '#334155',
      frontGrid: legGrid,
    }),
    // Right leg
    renderBox({
      x: 4,
      y: 0,
      z: 0,
      w: 4,
      h: 12,
      d: 4,
      topColor: D,
      frontColor: M,
      sideColor: '#334155',
      frontGrid: legGrid,
    }),
    // Torso
    renderBox({
      x: 0,
      y: 12,
      z: 0,
      w: 8,
      h: 12,
      d: 4,
      topColor: '#CBD5E1',
      frontColor: M,
      sideColor: '#475569',
      frontGrid: torsoGrid,
    }),
    // Right arm (viewer's right, slightly raised forward)
    renderBox({
      x: 8,
      y: 12,
      z: 0,
      w: 4,
      h: 12,
      d: 4,
      topColor: '#FDE68A',
      frontColor: M,
      sideColor: '#92400E',
      frontGrid: armGrid,
    }),
    // Head + Outer Helmet Crown
    renderBox({
      x: 0,
      y: 24,
      z: -1,
      w: 8,
      h: 8,
      d: 8,
      topColor: '#CBD5E1',
      frontColor: S,
      sideColor: '#64748B',
      frontGrid: headGrid,
    }),
  ];

  // Live cyan hover-pixel highlight on the knight's shoulder/chest to illustrate interactive 3D painting!
  const hp0 = project(8, 22, 0);
  const hp1 = project(10, 22, 0);
  const hp2 = project(10, 24, 0);
  const hp3 = project(8, 24, 0);
  const hoverPts = [hp0, hp1, hp2, hp3].map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
  parts.push(
    `<polygon points="${hoverPts}" fill="rgba(56,189,248,0.35)" stroke="#38BDF8" stroke-width="4" />`
  );

  return parts.join('\n');
}

/**
 * Renders a compact 3D Voxel Head/Bust Avatar ("Space Astronaut" & "Cyber Robot")
 * for the studio character cards inside the 16:9 showcase.
 */
function renderMiniHeroBust3D(kind, originX, originY, voxelPx) {
  const { renderBox } = createAxonProjector(originX, originY, voxelPx, 'left');

  if (kind === 'astronaut') {
    const W = '#F8FAFC';
    const L = '#E2E8F0';
    const G = '#FBBF24';
    const O = '#EA580C';
    const Y = '#FEF08A';
    const B = '#2563EB';
    const R = '#EF4444';
    const E = '#10B981';

    const head = [
      [W, W, W, W, W, W, W, L],
      [W, G, G, G, G, G, O, L],
      [W, Y, Y, G, G, O, O, L],
      [W, Y, G, G, O, O, O, L],
      [W, G, G, O, O, O, O, L],
      [W, O, O, O, O, O, O, L],
      [L, W, W, W, W, W, L, L],
      [L, L, B, B, B, B, L, L],
    ];
    const chest = [
      [W, W, L, L, L, L, W, L],
      [B, W, R, L, B, E, W, B],
      [W, W, L, L, L, L, W, L],
      [L, L, B, B, B, B, L, L],
    ];
    return [
      renderBox({ x: -2, y: 0, z: 0, w: 2, h: 4, d: 4, topColor: W, frontColor: L, sideColor: '#94A3B8' }),
      renderBox({ x: 0, y: 0, z: 0, w: 8, h: 4, d: 4, topColor: W, frontColor: W, sideColor: '#CBD5E1', frontGrid: chest }),
      renderBox({ x: 8, y: 0, z: 0, w: 2, h: 4, d: 4, topColor: W, frontColor: L, sideColor: '#94A3B8' }),
      renderBox({ x: 0, y: 4, z: -1, w: 8, h: 8, d: 6, topColor: '#FFFFFF', frontColor: W, sideColor: '#CBD5E1', frontGrid: head }),
    ].join('\n');
  }

  if (kind === 'slime') {
    const L = '#A3E635';
    const G = '#65A30D';
    const E = '#34D399';
    const D = '#15803D';
    const W = '#F8FAFC';
    const C = '#38BDF8';
    const K = '#0F172A';

    const head = [
      [E, L, L, L, L, L, L, G],
      [L, E, L, L, L, L, G, G],
      [K, W, C, K, K, W, C, K],
      [K, C, C, K, K, C, C, K],
      [L, L, G, G, G, G, L, G],
      [L, G, K, K, K, K, G, D],
      [G, G, G, L, L, G, G, D],
      [D, G, G, G, G, G, D, D],
    ];
    const chest = [
      [W, W, G, L, L, G, W, L],
      [W, W, L, E, E, L, W, W],
      [W, L, W, G, G, W, L, W],
      [L, W, W, D, D, W, W, L],
    ];
    return [
      renderBox({ x: -2, y: 0, z: 0, w: 2, h: 4, d: 4, topColor: W, frontColor: W, sideColor: '#CBD5E1' }),
      renderBox({ x: 0, y: 0, z: 0, w: 8, h: 4, d: 4, topColor: L, frontColor: W, sideColor: '#CBD5E1', frontGrid: chest }),
      renderBox({ x: 8, y: 0, z: 0, w: 2, h: 4, d: 4, topColor: W, frontColor: W, sideColor: '#CBD5E1' }),
      renderBox({ x: 0, y: 4, z: -1, w: 8, h: 8, d: 6, topColor: '#BEF264', frontColor: L, sideColor: '#16A34A', frontGrid: head }),
    ].join('\n');
  }

  // Cyber Robot
  const D = '#1E293B';
  const M = '#334155';
  const S = '#475569';
  const C = '#22D3EE';
  const B = '#67E8F9';
  const O = '#F97316';

  const head = [
    [M, S, C, C, C, C, S, M],
    [M, D, D, D, D, D, D, M],
    [S, D, B, C, D, B, C, S],
    [S, D, C, C, D, C, C, S],
    [M, D, D, D, D, D, D, M],
    [M, S, C, M, M, C, S, M],
    [D, M, M, M, M, M, M, D],
    [D, O, D, D, D, D, O, D],
  ];
  const chest = [
    [M, S, D, C, C, D, S, M],
    [O, M, C, B, B, C, M, O],
    [M, S, D, C, C, D, S, M],
    [D, D, O, O, O, O, D, D],
  ];
  return [
    renderBox({ x: -2, y: 0, z: 0, w: 2, h: 4, d: 4, topColor: S, frontColor: O, sideColor: D }),
    renderBox({ x: 0, y: 0, z: 0, w: 8, h: 4, d: 4, topColor: S, frontColor: M, sideColor: D, frontGrid: chest }),
    renderBox({ x: 8, y: 0, z: 0, w: 2, h: 4, d: 4, topColor: S, frontColor: O, sideColor: D }),
    renderBox({ x: 0, y: 4, z: -1, w: 8, h: 8, d: 6, topColor: '#64748B', frontColor: M, sideColor: '#1E293B', frontGrid: head }),
  ].join('\n');
}

/**
 * Builds the 16:9 Panoramic Super Hero Art (`3840x2160` design space, scaled cleanly for `1920x1080`).
 *
 * Microsoft Store Safe-Zone Architecture:
 *   - Bottom third (`Y > 1380`) & Bottom-Left (`X < 1800, Y > 1060`) contain ZERO text, icons, or UI
 *     so Microsoft Store's title, rating, and "Get / Install" overlay never collides with artwork.
 *   - Upper-Left (`X = 280..1760, Y = 195..1045`) holds the crisp `app-icon.svg` + `SKINVIL` lockup.
 *   - Upper/Center-Right (`X = 1860..3590, Y = 165..1330`) showcases the 3D Voxel Studio Stage,
 *     Royal Knight 3D character, Space Astronaut & Cyber Robot cards, and Color Workshop swatches.
 */
function buildSuperHeroArtHtml({ width, height, inlineIconMarkup }) {
  const designW = 3840;
  const designH = 2160;
  const scaleCss = (width / designW).toFixed(8);

  // Left-upper brand cluster (strictly in Y = 215..1040 -> top 48% of height!)
  const iconSize = 370;
  const iconX = 310;
  const iconY = 235;
  const iconScale = (iconSize / 1024).toFixed(6);

  const brandGlowCx = 980;
  const brandGlowCy = 560;

  // Right-upper/center-right 3D Studio Showcase Window (X = 1880..3580, Y = 175..1320)
  const studioX = 1880;
  const studioY = 175;
  const studioW = 1700;
  const studioH = 1145;
  const stageGlowCx = studioX + 680;
  const stageGlowCy = studioY + 610;

  // Subtle sunburst rays behind the 3D Studio Showcase
  const rayPolygons = [];
  const rayCount = 18;
  const rayOuterR = 1080;
  for (let i = 0; i < rayCount; i += 1) {
    const baseAngle = (i * Math.PI * 2) / rayCount;
    const halfSpread = 0.08;
    const x1 = (stageGlowCx + Math.cos(baseAngle - halfSpread) * rayOuterR).toFixed(1);
    const y1 = (stageGlowCy + Math.sin(baseAngle - halfSpread) * rayOuterR).toFixed(1);
    const x2 = (stageGlowCx + Math.cos(baseAngle + halfSpread) * rayOuterR).toFixed(1);
    const y2 = (stageGlowCy + Math.sin(baseAngle + halfSpread) * rayOuterR).toFixed(1);
    rayPolygons.push(
      `<polygon points="${stageGlowCx},${stageGlowCy} ${x1},${y1} ${x2},${y2}" fill="url(#sunburstRayGrad)" />`
    );
  }

  // Ambient isometric 3D voxel cubes placed in upper/right atmospheric areas
  const floatingCubes = [
    { cx: 215, cy: 230, r: 46, topColor: '#67E8F9', leftColor: '#22D3EE', rightColor: '#0284C7', strokeColor: '#0B1324', opacity: 0.9 },
    { cx: 1690, cy: 245, r: 52, topColor: '#FDE68A', leftColor: '#FBBF24', rightColor: '#D97706', strokeColor: '#0B1324', opacity: 0.9 },
    { cx: 1755, cy: 840, r: 44, topColor: '#6EE7B7', leftColor: '#10B981', rightColor: '#047857', strokeColor: '#0B1324', opacity: 0.86 },
    { cx: 3690, cy: 300, r: 56, topColor: '#67E8F9', leftColor: '#38BDF8', rightColor: '#0284C7', strokeColor: '#0B1324', opacity: 0.9 },
    { cx: 3675, cy: 980, r: 50, topColor: '#FDA4AF', leftColor: '#FB7185', rightColor: '#E11D48', strokeColor: '#0B1324', opacity: 0.86 },
    { cx: 3490, cy: 1465, r: 40, topColor: '#FDE68A', leftColor: '#F59E0B', rightColor: '#B45309', strokeColor: '#0B1324', opacity: 0.68 },
    { cx: 2120, cy: 1490, r: 36, topColor: '#6EE7B7', leftColor: '#34D399', rightColor: '#059669', strokeColor: '#0B1324', opacity: 0.62 },
  ];

  const pixelStars = [
    [160, 130, 14, '#38BDF8', 0.5],
    [540, 135, 12, '#F8FAFC', 0.45],
    [980, 150, 14, '#FBBF24', 0.5],
    [1420, 140, 12, '#34D399', 0.48],
    [1840, 115, 14, '#38BDF8', 0.5],
    [2440, 105, 12, '#F8FAFC', 0.45],
    [3120, 110, 14, '#FBBF24', 0.5],
    [3680, 145, 14, '#34D399', 0.5],
    [3720, 640, 14, '#FBBF24', 0.48],
    [3710, 1260, 12, '#38BDF8', 0.45],
    [2820, 1520, 12, '#38BDF8', 0.38],
    [1540, 1260, 12, '#34D399', 0.35],
  ];

  // Swatch palette inside right dock of the Studio Showcase (matches studio-3d.png)
  const paletteSwatches = [
    ['#38BDF8', true],
    ['#FB7185', false],
    ['#FBBF24', false],
    ['#34D399', false],
    ['#A855F7', false],
    ['#F97316', false],
    ['#F3C39C', false],
    ['#78350F', false],
    ['#CBD5E1', false],
    ['#475569', false],
    ['#2563EB', false],
    ['#10B981', false],
  ];

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background: #0B1020;
      font-family: ui-rounded, 'SF Pro Rounded', 'Segoe UI', system-ui, -apple-system, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .canvas-root {
      position: relative;
      width: ${designW}px;
      height: ${designH}px;
      transform: scale(${scaleCss});
      transform-origin: top left;
      background: #0B1020;
      overflow: hidden;
    }
    .brand-lockup {
      position: absolute;
      left: 310px;
      top: 660px;
      width: 1420px;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 28px;
      pointer-events: none;
    }
    .subtitle-pill {
      height: 102px;
      padding: 0 42px;
      display: inline-flex;
      align-items: center;
      gap: 20px;
      background: linear-gradient(180deg, rgba(32, 42, 68, 0.95) 0%, rgba(20, 27, 45, 0.96) 100%);
      border: 3px solid #3B5284;
      border-bottom: 8px solid #090E1B;
      border-radius: 24px;
      box-shadow:
        0 18px 40px rgba(5, 9, 20, 0.62),
        inset 0 2px 0 rgba(255, 255, 255, 0.14);
    }
    .subtitle-dot {
      width: 16px;
      height: 16px;
      border-radius: 4px;
      flex-shrink: 0;
    }
    .subtitle-dot.cyan {
      background: #38BDF8;
      box-shadow: 0 0 14px rgba(56, 189, 248, 0.75);
    }
    .subtitle-dot.emerald {
      background: #34D399;
      box-shadow: 0 0 14px rgba(52, 211, 153, 0.75);
    }
    .subtitle-text {
      font-size: 44px;
      font-weight: 800;
      letter-spacing: 1.5px;
      color: #F1F5F9;
      text-shadow: 0 3px 0 #090E1B;
      white-space: nowrap;
    }
    .subtitle-accent {
      color: #38BDF8;
    }
    .chips-row {
      display: flex;
      align-items: center;
      gap: 20px;
    }
    .chip {
      height: 70px;
      padding: 0 28px;
      display: inline-flex;
      align-items: center;
      gap: 13px;
      border-radius: 16px;
      background: rgba(17, 24, 42, 0.92);
      border: 2.5px solid rgba(76, 99, 148, 0.68);
      border-bottom: 6px solid #080C18;
      font-size: 27px;
      font-weight: 800;
      letter-spacing: 1.4px;
      text-transform: uppercase;
      color: #CBD5E1;
      box-shadow: 0 10px 24px rgba(5, 8, 18, 0.5);
    }
    .chip-pixel {
      width: 14px;
      height: 14px;
      border-radius: 3px;
    }

    /* Right-side 3D Studio Showcase Window (Upper & Center-Right focal zone) */
    .studio-card {
      position: absolute;
      left: ${studioX}px;
      top: ${studioY}px;
      width: ${studioW}px;
      height: ${studioH}px;
      background: linear-gradient(180deg, rgba(30, 38, 60, 0.96) 0%, rgba(19, 24, 39, 0.97) 100%);
      border: 3.5px solid #415A91;
      border-bottom: 12px solid #080C18;
      border-radius: 34px;
      box-shadow:
        0 38px 90px rgba(4, 7, 16, 0.78),
        0 0 0 1px rgba(103, 232, 249, 0.14),
        inset 0 2px 0 rgba(255, 255, 255, 0.14);
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .studio-topbar {
      height: 92px;
      padding: 0 34px;
      background: linear-gradient(180deg, #26304B 0%, #1B2236 100%);
      border-bottom: 3px solid #0B0F1B;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .topbar-left, .topbar-right {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .win-dot {
      width: 16px;
      height: 16px;
      border-radius: 50%;
    }
    .tool-pill {
      height: 50px;
      padding: 0 22px;
      border-radius: 13px;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-size: 22px;
      font-weight: 800;
      letter-spacing: 0.6px;
      color: #E2E8F0;
      background: #27324F;
      border: 2px solid #3F517D;
      border-bottom: 5px solid #0B0F1B;
    }
    .tool-pill.active-cyan {
      background: linear-gradient(180deg, #38BDF8 0%, #0284C7 100%);
      border-color: #7DD3FC;
      border-bottom-color: #075985;
      color: #082F49;
    }
    .tool-pill.active-amber {
      background: linear-gradient(180deg, #FBBF24 0%, #D97706 100%);
      border-color: #FDE68A;
      border-bottom-color: #92400E;
      color: #1E1303;
    }
    .tool-pill.active-emerald {
      background: linear-gradient(180deg, #34D399 0%, #059669 100%);
      border-color: #6EE7B7;
      border-bottom-color: #065F46;
      color: #042F2E;
    }
    .studio-body {
      flex: 1;
      display: grid;
      grid-template-columns: 340px 1fr 380px;
      gap: 24px;
      padding: 26px;
      background:
        radial-gradient(circle at 52% 45%, rgba(56, 189, 248, 0.16), transparent 58%),
        #131827;
    }
    .side-col {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .panel-box {
      background: rgba(26, 33, 52, 0.94);
      border: 2.5px solid #324166;
      border-bottom: 6px solid #0A0E1A;
      border-radius: 22px;
      padding: 20px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .panel-label {
      font-size: 19px;
      font-weight: 900;
      letter-spacing: 1.5px;
      text-transform: uppercase;
      color: #FBBF24;
    }
    .hero-mini-card {
      flex: 1;
      background: linear-gradient(180deg, #161E33 0%, #101626 100%);
      border: 2px solid #384B78;
      border-radius: 18px;
      padding: 10px 14px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
    }
    .hero-mini-card.selected {
      border-color: #38BDF8;
      box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.28);
    }
    .hero-mini-name {
      font-size: 19px;
      font-weight: 800;
      color: #F1F5F9;
    }
    .viewport-center {
      position: relative;
      border-radius: 24px;
      background:
        radial-gradient(circle at 50% 44%, rgba(56, 189, 248, 0.22) 0%, rgba(20, 28, 48, 0.4) 55%, #0E1322 100%);
      border: 2.5px solid #2E3D61;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .pose-bar {
      position: absolute;
      bottom: 22px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 12px;
      background: rgba(13, 18, 32, 0.92);
      border: 2px solid #33446B;
      border-radius: 16px;
    }
    .pose-chip {
      padding: 8px 18px;
      border-radius: 10px;
      font-size: 19px;
      font-weight: 800;
      color: #94A3B8;
    }
    .pose-chip.active {
      background: #38BDF8;
      color: #082F49;
    }
    .swatch-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
    }
    .swatch {
      height: 54px;
      border-radius: 12px;
      border: 2.5px solid rgba(10, 14, 26, 0.75);
      box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.25);
    }
    .swatch.active {
      border: 4px solid #FFFFFF;
      box-shadow: 0 0 0 3px #38BDF8;
    }
    .hue-strip {
      height: 24px;
      border-radius: 10px;
      background: linear-gradient(90deg, #EF4444 0%, #FBBF24 18%, #22C55E 36%, #06B6D4 54%, #3B82F6 72%, #A855F7 88%, #EC4899 100%);
      border: 2px solid #0A0E1A;
      position: relative;
    }
    .hue-thumb {
      position: absolute;
      left: 53%;
      top: -4px;
      width: 12px;
      height: 28px;
      border-radius: 5px;
      background: #FFFFFF;
      border: 2px solid #090E1B;
    }
    .active-hex-row {
      display: flex;
      align-items: center;
      gap: 12px;
      background: #0F1526;
      border: 2px solid #2E3D61;
      border-radius: 14px;
      padding: 8px 14px;
    }
    .active-hex-swatch {
      width: 36px;
      height: 36px;
      border-radius: 9px;
      background: #38BDF8;
      border: 2px solid #FFFFFF;
    }
    .active-hex-code {
      font-family: ui-monospace, 'SF Mono', Consolas, monospace;
      font-size: 21px;
      font-weight: 800;
      color: #F8FAFC;
      letter-spacing: 1px;
    }
    .uv-preview-box {
      flex: 1;
      border-radius: 16px;
      background: #0F1526;
      border: 2px solid #2E3D61;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }
  </style>
</head>
<body>
  <div class="canvas-root">
    <!-- Background Atmospheric 4K Vector Layer -->
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 ${designW} ${designH}"
      width="${designW}"
      height="${designH}"
      style="display:block;width:100%;height:100%;"
    >
      <defs>
        <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0B1020" />
          <stop offset="38%" stop-color="#131E3A" />
          <stop offset="72%" stop-color="#1A2A4F" />
          <stop offset="90%" stop-color="#121E3A" />
          <stop offset="100%" stop-color="#0A1020" />
        </linearGradient>

        <radialGradient id="leftBrandAura" cx="${((brandGlowCx / designW) * 100).toFixed(1)}%" cy="${((brandGlowCy / designH) * 100).toFixed(1)}%" r="36%">
          <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.30" />
          <stop offset="52%" stop-color="#FBBF24" stop-opacity="0.11" />
          <stop offset="100%" stop-color="#0B1020" stop-opacity="0" />
        </radialGradient>

        <radialGradient id="rightStudioAura" cx="${((stageGlowCx / designW) * 100).toFixed(1)}%" cy="${((stageGlowCy / designH) * 100).toFixed(1)}%" r="42%">
          <stop offset="0%" stop-color="#34D399" stop-opacity="0.30" />
          <stop offset="48%" stop-color="#38BDF8" stop-opacity="0.16" />
          <stop offset="100%" stop-color="#0B1020" stop-opacity="0" />
        </radialGradient>

        <radialGradient id="sunburstRayGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#67E8F9" stop-opacity="0.14" />
          <stop offset="65%" stop-color="#38BDF8" stop-opacity="0.04" />
          <stop offset="100%" stop-color="#38BDF8" stop-opacity="0" />
        </radialGradient>

        <!-- Bottom Scrim Gradient so Microsoft Store's Bottom-Third & Bottom-Left UI is Effortlessly Legible -->
        <linearGradient id="storeBottomScrim" x1="0" y1="0.56" x2="0" y2="1">
          <stop offset="0%" stop-color="#090E1D" stop-opacity="0" />
          <stop offset="65%" stop-color="#090E1D" stop-opacity="0.38" />
          <stop offset="100%" stop-color="#070B17" stop-opacity="0.68" />
        </linearGradient>

        <pattern id="voxelGrid" width="72" height="72" patternUnits="userSpaceOnUse">
          <path d="M 72 0 L 0 0 0 72" fill="none" stroke="#475E94" stroke-width="1.5" stroke-opacity="0.15" />
          <path d="M 36 0 L 36 72 M 0 36 L 72 36" fill="none" stroke="#475E94" stroke-width="1" stroke-opacity="0.07" />
        </pattern>

        <filter id="iconElevation" x="-20%" y="-20%" width="140%" height="145%">
          <feDropShadow dx="0" dy="22" stdDeviation="20" flood-color="#050812" flood-opacity="0.78" />
          <feDropShadow dx="0" dy="7" stdDeviation="4" flood-color="#070B17" flood-opacity="0.85" />
        </filter>

        <linearGradient id="titleGoldGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FFFDF7" />
          <stop offset="42%" stop-color="#FDE68A" />
          <stop offset="80%" stop-color="#FBBF24" />
          <stop offset="100%" stop-color="#F59E0B" />
        </linearGradient>

        <filter id="titleDropShadow" x="-15%" y="-20%" width="130%" height="155%">
          <feDropShadow dx="0" dy="15" stdDeviation="15" flood-color="#040711" flood-opacity="0.78" />
        </filter>
      </defs>

      <!-- 1. Sky + Voxel Blueprint Grid + Dual Studio Keylights -->
      <rect x="0" y="0" width="${designW}" height="${designH}" fill="url(#skyGrad)" />
      <rect x="0" y="0" width="${designW}" height="${designH}" fill="url(#voxelGrid)" />
      <rect x="0" y="0" width="${designW}" height="${designH}" fill="url(#leftBrandAura)" />
      <rect x="0" y="0" width="${designW}" height="${designH}" fill="url(#rightStudioAura)" />

      <!-- 2. Soft Sunburst Rays Behind Right Studio Showcase -->
      <g>${rayPolygons.join('\n')}</g>

      <!-- 3. Pixel Star Sparks -->
      <g shape-rendering="crispEdges">
        ${pixelStars
          .map(
            ([sx, sy, sz, col, op]) =>
              `<rect x="${sx}" y="${sy}" width="${sz}" height="${sz}" fill="${col}" opacity="${op}" />`
          )
          .join('\n        ')}
      </g>

      <!-- 4. Low-Profile Stepped Voxel Horizon Along Very Bottom Edge -->
      <g shape-rendering="crispEdges">
        ${renderSteppedVoxelHorizon(designW, designH)}
      </g>

      <!-- 5. Perspective Horizon Grid Lines in Lower Third -->
      <g stroke="#38BDF8" stroke-opacity="0.12" stroke-width="2">
        <line x1="0" y1="1680" x2="${designW}" y2="1680" />
        <line x1="0" y1="1810" x2="${designW}" y2="1810" />
        <line x1="0" y1="1950" x2="${designW}" y2="1950" />
      </g>

      <!-- 6. Gentle Bottom Atmospheric Scrim (Keeps Bottom Third Calm & Airy for Store UI) -->
      <rect x="0" y="0" width="${designW}" height="${designH}" fill="url(#storeBottomScrim)" />

      <!-- 7. Floating Isometric 3D Voxel Cubes -->
      <g>
        ${floatingCubes.map(renderIsoVoxelCube).join('\n')}
      </g>

      <!-- 8. Upper-Left Hero Brand Emblem (app-icon.svg) + SKINVIL Wordmark -->
      <rect
        x="${iconX + Math.round(iconSize * 0.055)}"
        y="${iconY + Math.round(iconSize * 0.055)}"
        width="${Math.round(iconSize * 0.89)}"
        height="${Math.round(iconSize * 0.89)}"
        rx="${Math.round(iconSize * 0.2)}"
        ry="${Math.round(iconSize * 0.2)}"
        fill="none"
        stroke="#38BDF8"
        stroke-opacity="0.34"
        stroke-width="9"
      />
      <g
        transform="translate(${iconX}, ${iconY}) scale(${iconScale})"
        filter="url(#iconElevation)"
        shape-rendering="crispEdges"
      >
        ${inlineIconMarkup}
      </g>

      <!-- Bold 4K SKINVIL Wordmark Right Next to App Icon in Upper-Left Safe Zone -->
      <g
        filter="url(#titleDropShadow)"
        font-family="ui-rounded, 'SF Pro Rounded', 'Segoe UI', system-ui, -apple-system, sans-serif"
        font-size="208"
        font-weight="900"
        letter-spacing="14"
        text-anchor="start"
      >
        <text
          x="735"
          y="504"
          fill="#060A15"
          stroke="#060A15"
          stroke-width="30"
          stroke-linejoin="round"
          stroke-linecap="round"
          paint-order="stroke fill"
        >SKINVIL</text>
        <text
          x="735"
          y="488"
          fill="url(#titleGoldGrad)"
          stroke="#0B1120"
          stroke-width="26"
          stroke-linejoin="round"
          stroke-linecap="round"
          paint-order="stroke fill"
        >SKINVIL</text>
      </g>
    </svg>

    <!-- Upper-Left Subtitle & Feature Chips (Completes at Y = 950 -> >55% bottom clearance on left!) -->
    <div class="brand-lockup">
      <div class="subtitle-pill">
        <span class="subtitle-dot cyan"></span>
        <span class="subtitle-text">
          3D Voxel Skin &amp; <span class="subtitle-accent">.mcpack</span> Studio
        </span>
        <span class="subtitle-dot emerald"></span>
      </div>

      <div class="chips-row">
        <div class="chip">
          <span class="chip-pixel" style="background:#34D399"></span>
          <span>100% Offline</span>
        </div>
        <div class="chip">
          <span class="chip-pixel" style="background:#FBBF24"></span>
          <span>3D + 2D Paint</span>
        </div>
        <div class="chip">
          <span class="chip-pixel" style="background:#38BDF8"></span>
          <span>Avatar Studio</span>
        </div>
      </div>
    </div>

    <!-- Upper/Center-Right 4K Vector 3D Voxel Studio Showcase -->
    <div class="studio-card">
      <div class="studio-topbar">
        <div class="topbar-left">
          <span class="win-dot" style="background:#FB7185"></span>
          <span class="win-dot" style="background:#FBBF24"></span>
          <span class="win-dot" style="background:#34D399"></span>
          <span class="tool-pill active-cyan" style="margin-left:12px">Pencil 1px</span>
          <span class="tool-pill">Mirror X</span>
          <span class="tool-pill active-amber">3D Outer</span>
        </div>
        <div class="topbar-right">
          <span class="tool-pill">Wardrobe</span>
          <span class="tool-pill active-amber">.mcpack</span>
          <span class="tool-pill active-emerald">PNG</span>
        </div>
      </div>

      <div class="studio-body">
        <!-- Left Column: Starter Templates / Wardrobe Character Cards -->
        <div class="side-col">
          <div class="panel-box" style="flex:1">
            <div class="panel-label">Starter Heroes</div>
            <div class="hero-mini-card selected">
              <svg viewBox="0 0 240 215" width="182" height="162">
                ${renderMiniHeroBust3D('astronaut', 86, 194, 13.2)}
              </svg>
              <div class="hero-mini-name">Space Astronaut</div>
            </div>
            <div class="hero-mini-card">
              <svg viewBox="0 0 240 215" width="182" height="162">
                ${renderMiniHeroBust3D('robot', 86, 194, 13.2)}
              </svg>
              <div class="hero-mini-name">Cyber Robot</div>
            </div>
            <div class="hero-mini-card">
              <svg viewBox="0 0 240 215" width="182" height="162">
                ${renderMiniHeroBust3D('slime', 86, 194, 13.2)}
              </svg>
              <div class="hero-mini-name">Slime Scientist</div>
            </div>
          </div>
        </div>

        <!-- Center 3D Voxel Character Viewport -->
        <div class="viewport-center">
          <svg viewBox="0 0 860 940" width="860" height="940" style="display:block;width:100%;height:100%">
            <!-- Perspective 3D Turntable Floor Grid -->
            <g stroke="#38BDF8" stroke-opacity="0.24" stroke-width="2">
              <polygon points="430,685 735,775 430,875 125,775" fill="rgba(56,189,248,0.06)" stroke="#38BDF8" stroke-opacity="0.38" stroke-width="2.5" />
              <line x1="227" y1="745" x2="532" y2="842" />
              <line x1="328" y1="715" x2="633" y2="808" />
              <line x1="532" y1="715" x2="227" y2="808" />
              <line x1="633" y1="745" x2="328" y2="842" />
            </g>

            <!-- Royal Knight 3D Voxel Character on Turntable -->
            <g>
              ${renderRoyalKnight3D(335, 760, 19.5)}
            </g>
          </svg>

          <div class="pose-bar">
            <span class="pose-chip">Stand</span>
            <span class="pose-chip active">Walk</span>
            <span class="pose-chip">Action</span>
            <span class="pose-chip">T-Pose</span>
          </div>
        </div>

        <!-- Right Column: Color Workshop & Synced 64x64 UV Map -->
        <div class="side-col">
          <div class="panel-box">
            <div class="panel-label">Color Workshop</div>
            <div class="active-hex-row">
              <span class="active-hex-swatch"></span>
              <span class="active-hex-code">#38BDF8</span>
            </div>
            <div class="hue-strip"><span class="hue-thumb"></span></div>
            <div class="swatch-grid">
              ${paletteSwatches
                .map(
                  ([hex, isActive]) =>
                    `<div class="swatch${isActive ? ' active' : ''}" style="background:${hex}"></div>`
                )
                .join('\n              ')}
            </div>
          </div>

          <div class="panel-box" style="flex:1">
            <div class="panel-label">2D UV Texture (64x64)</div>
            <div class="uv-preview-box">
              <!-- Crisp Vector 64x64 UV Unwrap Schematic Matching Royal Knight -->
              <svg viewBox="0 0 256 256" width="296" height="296" shape-rendering="crispEdges">
                <rect x="0" y="0" width="256" height="256" fill="#131A2C" />
                <!-- Subtle 16x16 UV Guide Grid -->
                <g stroke="#293656" stroke-width="1">
                  <line x1="64" y1="0" x2="64" y2="256" />
                  <line x1="128" y1="0" x2="128" y2="256" />
                  <line x1="192" y1="0" x2="192" y2="256" />
                  <line x1="0" y1="64" x2="256" y2="64" />
                  <line x1="0" y1="128" x2="256" y2="128" />
                  <line x1="0" y1="192" x2="256" y2="192" />
                </g>
                <!-- Head Base UV (0..128, 0..64) -->
                <rect x="32" y="0" width="32" height="32" fill="#94A3B8" stroke="#38BDF8" stroke-width="2" />
                <rect x="64" y="0" width="32" height="32" fill="#475569" stroke="#38BDF8" stroke-width="2" />
                <rect x="0" y="32" width="32" height="32" fill="#64748B" stroke="#38BDF8" stroke-width="2" />
                <rect x="32" y="32" width="32" height="32" fill="#E6AC82" stroke="#38BDF8" stroke-width="2" />
                <rect x="32" y="36" width="32" height="6" fill="#FBBF24" />
                <rect x="38" y="46" width="6" height="6" fill="#0F172A" />
                <rect x="52" y="46" width="6" height="6" fill="#0F172A" />
                <rect x="64" y="32" width="32" height="32" fill="#64748B" stroke="#38BDF8" stroke-width="2" />
                <rect x="96" y="32" width="32" height="32" fill="#475569" stroke="#38BDF8" stroke-width="2" />

                <!-- Helmet Outer UV (128..256, 0..64) -->
                <rect x="160" y="0" width="32" height="32" fill="#CBD5E1" stroke="#FBBF24" stroke-width="2" stroke-dasharray="4 2" />
                <rect x="160" y="32" width="32" height="32" fill="#94A3B8" stroke="#FBBF24" stroke-width="2" stroke-dasharray="4 2" />
                <rect x="160" y="40" width="32" height="8" fill="#FBBF24" />

                <!-- Torso & Right Arm/Leg UV (0..224, 64..128) -->
                <rect x="16" y="80" width="16" height="48" fill="#64748B" stroke="#34D399" stroke-width="2" />
                <rect x="80" y="80" width="32" height="48" fill="#64748B" stroke="#38BDF8" stroke-width="2" />
                <rect x="88" y="86" width="16" height="24" fill="#EF4444" />
                <rect x="92" y="90" width="8" height="16" fill="#FBBF24" />
                <rect x="80" y="112" width="32" height="8" fill="#78350F" />
                <rect x="176" y="80" width="16" height="48" fill="#64748B" stroke="#FBBF24" stroke-width="2" />
                <rect x="176" y="80" width="16" height="14" fill="#FBBF24" />

                <!-- Left Leg & Left Arm UV (64..192, 192..256) -->
                <rect x="64" y="204" width="16" height="48" fill="#64748B" stroke="#34D399" stroke-width="2" />
                <rect x="144" y="204" width="16" height="48" fill="#64748B" stroke="#FBBF24" stroke-width="2" />
                <rect x="144" y="204" width="16" height="14" fill="#FBBF24" />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Builds the complete HTML+SVG vector scene for `poster` (1440x2160), `boxart` (2160x2160),
 * or `superhero` (3840x2160), scaled cleanly to `(targetWidth, targetHeight)`.
 */
function buildStoreArtHtml({ layout, width, height, inlineIconMarkup }) {
  if (layout === 'superhero') {
    return buildSuperHeroArtHtml({ width, height, inlineIconMarkup });
  }

  const isPoster = layout === 'poster';
  const designW = isPoster ? 1440 : 2160;
  const designH = 2160;
  const centerX = designW / 2;

  // Layout geometry strictly inside the central safe zone (>= 16.5% margin on all 4 sides):
  //   Poster (1440x2160): 15% margins -> X in [216..1224], Y in [324..1836]
  //   BoxArt (2160x2160): 15% margins -> X in [324..1836], Y in [324..1836]
  const iconSize = isPoster ? 560 : 660;
  const iconX = Math.round(centerX - iconSize / 2);
  const iconY = isPoster ? 430 : 390;
  const iconScale = (iconSize / 1024).toFixed(6);

  const glowCenterY = Math.round(iconY + iconSize * 0.52);

  // Floating ambient isometric 3D voxel cubes (tastefully framing the composition)
  const floatingCubes = isPoster
    ? [
        // Cyan diamond cube (upper-left)
        { cx: 250, cy: 470, r: 58, topColor: '#67E8F9', leftColor: '#22D3EE', rightColor: '#0284C7', strokeColor: '#0B1324', opacity: 0.92 },
        // Warm gold cube (upper-right)
        { cx: 1190, cy: 500, r: 54, topColor: '#FDE68A', leftColor: '#FBBF24', rightColor: '#D97706', strokeColor: '#0B1324', opacity: 0.92 },
        // Emerald cube (mid-left)
        { cx: 195, cy: 980, r: 46, topColor: '#6EE7B7', leftColor: '#10B981', rightColor: '#047857', strokeColor: '#0B1324', opacity: 0.82 },
        // Coral spark cube (mid-right)
        { cx: 1245, cy: 960, r: 44, topColor: '#FDA4AF', leftColor: '#FB7185', rightColor: '#E11D48', strokeColor: '#0B1324', opacity: 0.82 },
        // Subtle deep-background mini cubes
        { cx: 345, cy: 335, r: 28, topColor: '#FDE68A', leftColor: '#F59E0B', rightColor: '#B45309', strokeColor: '#0B1324', opacity: 0.65 },
        { cx: 1095, cy: 350, r: 30, topColor: '#6EE7B7', leftColor: '#34D399', rightColor: '#059669', strokeColor: '#0B1324', opacity: 0.65 },
      ]
    : [
        // Cyan diamond cube (upper-left)
        { cx: 430, cy: 520, r: 74, topColor: '#67E8F9', leftColor: '#22D3EE', rightColor: '#0284C7', strokeColor: '#0B1324', opacity: 0.92 },
        // Warm gold cube (upper-right)
        { cx: 1730, cy: 545, r: 70, topColor: '#FDE68A', leftColor: '#FBBF24', rightColor: '#D97706', strokeColor: '#0B1324', opacity: 0.92 },
        // Emerald cube (lower-mid-left)
        { cx: 365, cy: 1060, r: 58, topColor: '#6EE7B7', leftColor: '#10B981', rightColor: '#047857', strokeColor: '#0B1324', opacity: 0.85 },
        // Coral cube (lower-mid-right)
        { cx: 1795, cy: 1040, r: 56, topColor: '#FDA4AF', leftColor: '#FB7185', rightColor: '#E11D48', strokeColor: '#0B1324', opacity: 0.85 },
        // Accent upper mini cubes
        { cx: 600, cy: 360, r: 36, topColor: '#FDE68A', leftColor: '#F59E0B', rightColor: '#B45309', strokeColor: '#0B1324', opacity: 0.68 },
        { cx: 1560, cy: 375, r: 38, topColor: '#6EE7B7', leftColor: '#34D399', rightColor: '#059669', strokeColor: '#0B1324', opacity: 0.68 },
      ];

  // Crisp pixel starfield in the upper twilight sky
  const pixelStars = isPoster
    ? [
        [150, 180, 14, '#38BDF8', 0.55],
        [310, 140, 10, '#F8FAFC', 0.45],
        [520, 210, 12, '#FBBF24', 0.5],
        [720, 150, 10, '#34D399', 0.45],
        [930, 195, 12, '#38BDF8', 0.5],
        [1140, 145, 10, '#F8FAFC', 0.45],
        [1280, 215, 14, '#FBBF24', 0.55],
        [165, 720, 12, '#34D399', 0.45],
        [1275, 735, 12, '#38BDF8', 0.45],
        [265, 1260, 12, '#FBBF24', 0.4],
        [1175, 1250, 12, '#34D399', 0.4],
      ]
    : [
        [220, 195, 16, '#38BDF8', 0.55],
        [460, 155, 12, '#F8FAFC', 0.45],
        [760, 210, 14, '#FBBF24', 0.5],
        [1080, 150, 12, '#34D399', 0.45],
        [1400, 205, 14, '#38BDF8', 0.5],
        [1700, 160, 12, '#F8FAFC', 0.45],
        [1940, 215, 16, '#FBBF24', 0.55],
        [240, 790, 14, '#34D399', 0.45],
        [1920, 800, 14, '#38BDF8', 0.45],
        [420, 1340, 14, '#FBBF24', 0.42],
        [1740, 1330, 14, '#34D399', 0.42],
      ];

  // Subtle sunburst rays behind the emblem
  const rayCount = 16;
  const rayPolygons = [];
  const rayOuterR = isPoster ? 760 : 920;
  for (let i = 0; i < rayCount; i += 1) {
    const baseAngle = (i * Math.PI * 2) / rayCount;
    const halfSpread = 0.085;
    const x1 = (centerX + Math.cos(baseAngle - halfSpread) * rayOuterR).toFixed(1);
    const y1 = (glowCenterY + Math.sin(baseAngle - halfSpread) * rayOuterR).toFixed(1);
    const x2 = (centerX + Math.cos(baseAngle + halfSpread) * rayOuterR).toFixed(1);
    const y2 = (glowCenterY + Math.sin(baseAngle + halfSpread) * rayOuterR).toFixed(1);
    rayPolygons.push(
      `<polygon points="${centerX},${glowCenterY} ${x1},${y1} ${x2},${y2}" fill="url(#sunburstRayGrad)" />`
    );
  }

  // Typography & subtitle panel coordinates (all cleanly above y = 1710 -> >= 20.8% bottom safe margin!)
  const titleY = isPoster ? 1235 : 1285;
  const titleFontSize = isPoster ? 168 : 214;
  const subtitleBoxY = isPoster ? 1325 : 1385;
  const subtitleBoxW = isPoster ? 860 : 1060;
  const subtitleBoxH = isPoster ? 104 : 118;
  const subtitleBoxX = Math.round(centerX - subtitleBoxW / 2);
  const subtitleFontSize = isPoster ? 41 : 50;

  // Feature chips row (well inside central safe zone: bottom at y = 1558 on Poster, y = 1632 on BoxArt -> >24% bottom safe margin!)
  const chipsY = isPoster ? 1490 : 1558;
  const chipH = isPoster ? 68 : 74;
  const chipFontSize = isPoster ? 26 : 30;

  const scaleCss = (width / designW).toFixed(8);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background: #0B1020;
      font-family: ui-rounded, 'SF Pro Rounded', 'Segoe UI', system-ui, -apple-system, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .canvas-root {
      position: relative;
      width: ${designW}px;
      height: ${designH}px;
      transform: scale(${scaleCss});
      transform-origin: top left;
      background: #0B1020;
      overflow: hidden;
    }
    .lockup-layer {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      pointer-events: none;
    }
    .subtitle-pill {
      position: absolute;
      top: ${subtitleBoxY}px;
      left: ${subtitleBoxX}px;
      width: ${subtitleBoxW}px;
      height: ${subtitleBoxH}px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 20px;
      background: linear-gradient(180deg, rgba(32, 42, 68, 0.95) 0%, rgba(20, 27, 45, 0.96) 100%);
      border: 3px solid #3B5284;
      border-bottom: 8px solid #090E1B;
      border-radius: 24px;
      box-shadow:
        0 18px 40px rgba(5, 9, 20, 0.62),
        inset 0 2px 0 rgba(255, 255, 255, 0.14);
    }
    .subtitle-dot {
      width: 16px;
      height: 16px;
      border-radius: 4px;
      flex-shrink: 0;
    }
    .subtitle-dot.cyan {
      background: #38BDF8;
      box-shadow: 0 0 14px rgba(56, 189, 248, 0.75);
    }
    .subtitle-dot.emerald {
      background: #34D399;
      box-shadow: 0 0 14px rgba(52, 211, 153, 0.75);
    }
    .subtitle-text {
      font-size: ${subtitleFontSize}px;
      font-weight: 800;
      letter-spacing: 1.6px;
      color: #F1F5F9;
      text-shadow: 0 3px 0 #090E1B;
      white-space: nowrap;
    }
    .subtitle-accent {
      color: #38BDF8;
    }
    .chips-row {
      position: absolute;
      top: ${chipsY}px;
      left: 0;
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 22px;
    }
    .chip {
      height: ${chipH}px;
      padding: 0 28px;
      display: inline-flex;
      align-items: center;
      gap: 13px;
      border-radius: 16px;
      background: rgba(17, 24, 42, 0.9);
      border: 2.5px solid rgba(76, 99, 148, 0.65);
      border-bottom: 6px solid #080C18;
      font-size: ${chipFontSize}px;
      font-weight: 800;
      letter-spacing: 1.4px;
      text-transform: uppercase;
      color: #CBD5E1;
      box-shadow: 0 10px 24px rgba(5, 8, 18, 0.5);
    }
    .chip-pixel {
      width: 14px;
      height: 14px;
      border-radius: 3px;
    }
  </style>
</head>
<body>
  <div class="canvas-root">
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 ${designW} ${designH}"
      width="${designW}"
      height="${designH}"
      style="display:block;width:100%;height:100%;"
    >
      <defs>
        <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0B1020" />
          <stop offset="34%" stop-color="#131E3A" />
          <stop offset="68%" stop-color="#1B2C52" />
          <stop offset="88%" stop-color="#152341" />
          <stop offset="100%" stop-color="#0C1324" />
        </linearGradient>

        <radialGradient id="cyanAura" cx="38%" cy="34%" r="44%">
          <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.34" />
          <stop offset="55%" stop-color="#0284C7" stop-opacity="0.11" />
          <stop offset="100%" stop-color="#0284C7" stop-opacity="0" />
        </radialGradient>

        <radialGradient id="amberAura" cx="62%" cy="38%" r="44%">
          <stop offset="0%" stop-color="#FBBF24" stop-opacity="0.28" />
          <stop offset="55%" stop-color="#D97706" stop-opacity="0.09" />
          <stop offset="100%" stop-color="#D97706" stop-opacity="0" />
        </radialGradient>

        <radialGradient id="emeraldCenterGlow" cx="50%" cy="${((glowCenterY / designH) * 100).toFixed(1)}%" r="36%">
          <stop offset="0%" stop-color="#34D399" stop-opacity="0.30" />
          <stop offset="52%" stop-color="#38BDF8" stop-opacity="0.12" />
          <stop offset="100%" stop-color="#0B1020" stop-opacity="0" />
        </radialGradient>

        <radialGradient id="sunburstRayGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#67E8F9" stop-opacity="0.14" />
          <stop offset="65%" stop-color="#38BDF8" stop-opacity="0.04" />
          <stop offset="100%" stop-color="#38BDF8" stop-opacity="0" />
        </radialGradient>

        <radialGradient id="vignetteGrad" cx="50%" cy="48%" r="68%">
          <stop offset="58%" stop-color="#080C18" stop-opacity="0" />
          <stop offset="100%" stop-color="#070A14" stop-opacity="0.58" />
        </radialGradient>

        <pattern id="voxelGrid" width="72" height="72" patternUnits="userSpaceOnUse">
          <path d="M 72 0 L 0 0 0 72" fill="none" stroke="#475E94" stroke-width="1.5" stroke-opacity="0.16" />
          <path d="M 36 0 L 36 72 M 0 36 L 72 36" fill="none" stroke="#475E94" stroke-width="1" stroke-opacity="0.07" />
        </pattern>

        <filter id="iconElevation" x="-20%" y="-20%" width="140%" height="145%">
          <feDropShadow dx="0" dy="26" stdDeviation="24" flood-color="#050812" flood-opacity="0.78" />
          <feDropShadow dx="0" dy="8" stdDeviation="4" flood-color="#070B17" flood-opacity="0.85" />
        </filter>

        <linearGradient id="titleGoldGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FFFDF7" />
          <stop offset="42%" stop-color="#FDE68A" />
          <stop offset="80%" stop-color="#FBBF24" />
          <stop offset="100%" stop-color="#F59E0B" />
        </linearGradient>

        <filter id="titleDropShadow" x="-15%" y="-20%" width="130%" height="155%">
          <feDropShadow dx="0" dy="16" stdDeviation="16" flood-color="#040711" flood-opacity="0.75" />
        </filter>
      </defs>

      <rect x="0" y="0" width="${designW}" height="${designH}" fill="url(#skyGrad)" />
      <rect x="0" y="0" width="${designW}" height="${designH}" fill="url(#voxelGrid)" />
      <rect x="0" y="0" width="${designW}" height="${designH}" fill="url(#cyanAura)" />
      <rect x="0" y="0" width="${designW}" height="${designH}" fill="url(#amberAura)" />
      <rect x="0" y="0" width="${designW}" height="${designH}" fill="url(#emeraldCenterGlow)" />

      <g>${rayPolygons.join('\n')}</g>

      <g shape-rendering="crispEdges">
        ${pixelStars
          .map(
            ([sx, sy, sz, col, op]) =>
              `<rect x="${sx}" y="${sy}" width="${sz}" height="${sz}" fill="${col}" opacity="${op}" />`
          )
          .join('\n        ')}
      </g>

      <g shape-rendering="crispEdges">
        ${renderSteppedVoxelHorizon(designW, designH)}
      </g>

      <g stroke="#38BDF8" stroke-opacity="0.14" stroke-width="2">
        <line x1="0" y1="${designH - 290}" x2="${designW}" y2="${designH - 290}" />
        <line x1="0" y1="${designH - 210}" x2="${designW}" y2="${designH - 210}" />
      </g>

      <g>
        ${floatingCubes.map(renderIsoVoxelCube).join('\n')}
      </g>

      <rect
        x="${iconX + Math.round(iconSize * 0.055)}"
        y="${iconY + Math.round(iconSize * 0.055)}"
        width="${Math.round(iconSize * 0.89)}"
        height="${Math.round(iconSize * 0.89)}"
        rx="${Math.round(iconSize * 0.2)}"
        ry="${Math.round(iconSize * 0.2)}"
        fill="none"
        stroke="#38BDF8"
        stroke-opacity="0.32"
        stroke-width="10"
      />

      <g
        transform="translate(${iconX}, ${iconY}) scale(${iconScale})"
        filter="url(#iconElevation)"
        shape-rendering="crispEdges"
      >
        ${inlineIconMarkup}
      </g>

      <rect x="0" y="0" width="${designW}" height="${designH}" fill="url(#vignetteGrad)" />

      <g
        filter="url(#titleDropShadow)"
        font-family="ui-rounded, 'SF Pro Rounded', 'Segoe UI', system-ui, -apple-system, sans-serif"
        font-size="${titleFontSize}"
        font-weight="900"
        letter-spacing="${isPoster ? 12 : 16}"
        text-anchor="middle"
      >
        <text
          x="${centerX + (isPoster ? 6 : 8)}"
          y="${titleY + (isPoster ? 13 : 16)}"
          fill="#060A15"
          stroke="#060A15"
          stroke-width="${isPoster ? 26 : 32}"
          stroke-linejoin="round"
          stroke-linecap="round"
          paint-order="stroke fill"
        >SKINVIL</text>
        <text
          x="${centerX + (isPoster ? 6 : 8)}"
          y="${titleY}"
          fill="url(#titleGoldGrad)"
          stroke="#0B1120"
          stroke-width="${isPoster ? 22 : 28}"
          stroke-linejoin="round"
          stroke-linecap="round"
          paint-order="stroke fill"
        >SKINVIL</text>
      </g>
    </svg>

    <div class="lockup-layer">
      <div class="subtitle-pill">
        <span class="subtitle-dot cyan"></span>
        <span class="subtitle-text">
          3D Voxel Skin &amp; <span class="subtitle-accent">.mcpack</span> Studio
        </span>
        <span class="subtitle-dot emerald"></span>
      </div>

      <div class="chips-row">
        <div class="chip">
          <span class="chip-pixel" style="background:#34D399"></span>
          <span>100% Offline</span>
        </div>
        <div class="chip">
          <span class="chip-pixel" style="background:#FBBF24"></span>
          <span>3D + 2D Paint</span>
        </div>
        <div class="chip">
          <span class="chip-pixel" style="background:#38BDF8"></span>
          <span>Avatar Studio</span>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function parseCliArgs(argv) {
  let outDir = DEFAULT_OUT_DIR;
  let browserPath = '';

  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--out' && argv[i + 1]) {
      outDir = path.resolve(argv[++i]);
    } else if (argv[i] === '--browser' && argv[i + 1]) {
      browserPath = path.resolve(argv[++i]);
    } else {
      throw new Error(`Unknown or incomplete argument: ${argv[i]}`);
    }
  }

  return { outDir, browserPath };
}

function main() {
  const { outDir, browserPath } = parseCliArgs(process.argv.slice(2));
  const browserBin = detectHeadlessBrowser(browserPath);
  const inlineIconMarkup = loadInlineAppIconGroup();

  fs.mkdirSync(outDir, { recursive: true });
  const tmpWorkDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skinvil-store-art-'));
  const chromeProfileDir = path.join(tmpWorkDir, 'chrome-profile');
  fs.mkdirSync(chromeProfileDir, { recursive: true });

  console.log(`Rendering ${STORE_ART_TARGETS.length} Microsoft Store Listing PNGs using: ${browserBin}`);

  try {
    for (const target of STORE_ART_TARGETS) {
      const htmlContent = buildStoreArtHtml({
        layout: target.layout,
        width: target.width,
        height: target.height,
        inlineIconMarkup,
      });

      const tmpHtmlPath = path.join(tmpWorkDir, `${target.filename}.html`);
      const tmpRawPngPath = path.join(tmpWorkDir, `${target.filename}.raw.png`);
      fs.writeFileSync(tmpHtmlPath, htmlContent, 'utf8');

      execFileSync(
        browserBin,
        [
          '--headless=new',
          '--disable-gpu',
          '--no-sandbox',
          '--hide-scrollbars',
          '--force-device-scale-factor=1',
          '--default-background-color=0b1020',
          `--user-data-dir=${chromeProfileDir}`,
          `--window-size=${target.width},${target.height}`,
          `--screenshot=${tmpRawPngPath}`,
          pathToFileURL(tmpHtmlPath).href,
        ],
        { stdio: 'pipe' }
      );

      if (!fs.existsSync(tmpRawPngPath)) {
        throw new Error(`Headless browser did not produce ${tmpRawPngPath}`);
      }

      const rawPng = fs.readFileSync(tmpRawPngPath);
      const strictRgbPng = ensureStrictRgbPng(rawPng, target.width, target.height);
      const finalOutPath = path.join(outDir, target.filename);
      fs.writeFileSync(finalOutPath, strictRgbPng);

      console.log(
        `  [ok] ${target.filename.padEnd(26)} ${String(target.width).padStart(4)}x${String(target.height).padEnd(4)} 24-bit RGB (${strictRgbPng.length} bytes)`
      );
    }
  } finally {
    fs.rmSync(tmpWorkDir, { recursive: true, force: true });
  }

  console.log(`All Microsoft Store listing images written to ${path.relative(REPO_ROOT, outDir)}/`);
}

main();
