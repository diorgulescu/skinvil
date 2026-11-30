// SPDX-License-Identifier: GPL-3.0-only
/**
 * Cross-platform zero-dependency Microsoft Store MSIX PNG asset generator for Skinvil.
 *
 * Reads the canonical high-resolution RGBA app icon (`src-tauri/icons/icon.png`, 512x512)
 * using Node.js built-in `node:zlib` and generates all required 100% + `@2x` (`scale-200`)
 * and taskbar `targetsize` PNG assets in `packaging/msix/Assets/` using premultiplied-alpha
 * box/area-integrated resampling (preventing edge halos and aspect-ratio distortion).
 *
 * Usage:
 *   node packaging/msix/generate-assets.mjs [--source <path/to/icon.png>] [--out <dir>]
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const DEFAULT_SOURCE = path.join(REPO_ROOT, 'src-tauri', 'icons', 'icon.png');
const DEFAULT_OUT_DIR = path.join(__dirname, 'Assets');

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

// Precomputed IEEE 802.3 CRC-32 table for PNG chunk integrity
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

/**
 * Decodes an 8-bit non-interlaced RGB or RGBA PNG buffer into `{ width, height, rgba }`.
 */
function decodePngRgba(buffer) {
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Source file does not have a valid PNG signature.');
  }

  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatChunks = [];

  let offset = 8;
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buffer.length) {
      throw new Error(`Truncated PNG chunk: ${type}`);
    }
    const chunkData = buffer.subarray(dataStart, dataEnd);

    if (type === 'IHDR') {
      width = chunkData.readUInt32BE(0);
      height = chunkData.readUInt32BE(4);
      bitDepth = chunkData[8];
      colorType = chunkData[9];
      interlace = chunkData[12];
    } else if (type === 'IDAT') {
      idatChunks.push(chunkData);
    } else if (type === 'IEND') {
      break;
    }

    offset = dataEnd + 4;
  }

  if (width <= 0 || height <= 0) {
    throw new Error('Invalid PNG dimensions.');
  }
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2) || interlace !== 0) {
    throw new Error(
      `Unsupported PNG format (bitDepth=${bitDepth}, colorType=${colorType}, interlace=${interlace}). Expected 8-bit non-interlaced RGB/RGBA.`
    );
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const expectedLength = height * (1 + stride);
  if (raw.length < expectedLength) {
    throw new Error(`Unexpected inflated PNG size: got ${raw.length}, expected ${expectedLength}`);
  }

  const unfiltering = new Uint8Array(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filterType = raw[y * (1 + stride)];
    const rowInOffset = y * (1 + stride) + 1;
    const rowOutOffset = y * stride;
    const prevRowOffset = (y - 1) * stride;

    for (let i = 0; i < stride; i += 1) {
      const xByte = raw[rowInOffset + i];
      const left = i >= bpp ? unfiltering[rowOutOffset + i - bpp] : 0;
      const up = y > 0 ? unfiltering[prevRowOffset + i] : 0;
      const upLeft = y > 0 && i >= bpp ? unfiltering[prevRowOffset + i - bpp] : 0;

      let recon = 0;
      switch (filterType) {
        case 0:
          recon = xByte;
          break;
        case 1:
          recon = (xByte + left) & 0xff;
          break;
        case 2:
          recon = (xByte + up) & 0xff;
          break;
        case 3:
          recon = (xByte + ((left + up) >> 1)) & 0xff;
          break;
        case 4:
          recon = (xByte + paethPredictor(left, up, upLeft)) & 0xff;
          break;
        default:
          throw new Error(`Unsupported PNG scanline filter type ${filterType} at row ${y}`);
      }
      unfiltering[rowOutOffset + i] = recon;
    }
  }

  if (bpp === 4) {
    return { width, height, rgba: unfiltering };
  }

  const rgba = new Uint8Array(width * height * 4);
  for (let p = 0; p < width * height; p += 1) {
    rgba[p * 4] = unfiltering[p * 3];
    rgba[p * 4 + 1] = unfiltering[p * 3 + 1];
    rgba[p * 4 + 2] = unfiltering[p * 3 + 2];
    rgba[p * 4 + 3] = 255;
  }
  return { width, height, rgba };
}

function makeChunk(typeAscii, dataBuffer) {
  const typeBuf = Buffer.from(typeAscii, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(dataBuffer.length, 0);
  const crcInput = Buffer.concat([typeBuf, dataBuffer]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, dataBuffer, crcBuf]);
}

/**
 * Encodes `{ width, height, rgba }` into a standard 8-bit RGBA PNG buffer.
 */
function encodePngRgba(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // deflate compression
  ihdr[11] = 0; // standard filter method
  ihdr[12] = 0; // non-interlaced

  const stride = width * 4;
  const raw = Buffer.alloc(height * (1 + stride));
  for (let y = 0; y < height; y += 1) {
    const rowOut = y * (1 + stride);
    raw[rowOut] = 1; // Sub filter yields compact compression for pixel/icon graphics
    const srcRow = y * stride;
    for (let i = 0; i < stride; i += 1) {
      const curr = rgba[srcRow + i];
      const left = i >= 4 ? rgba[srcRow + i - 4] : 0;
      raw[rowOut + 1 + i] = (curr - left) & 0xff;
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    PNG_SIGNATURE,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * High-quality premultiplied-alpha area-averaging resampler.
 * Integrates exact fractional source pixel coverage for crisp anti-aliased downscaling
 * with zero color bleed from transparent pixels.
 */
function resizeRgbaArea(src, dstWidth, dstHeight) {
  const { width: srcWidth, height: srcHeight, rgba: srcData } = src;
  const dst = new Uint8Array(dstWidth * dstHeight * 4);
  const scaleX = srcWidth / dstWidth;
  const scaleY = srcHeight / dstHeight;

  for (let dy = 0; dy < dstHeight; dy += 1) {
    const sy0 = dy * scaleY;
    const sy1 = (dy + 1) * scaleY;
    const iy0 = Math.floor(sy0);
    const iy1 = Math.min(srcHeight - 1, Math.ceil(sy1) - 1);

    for (let dx = 0; dx < dstWidth; dx += 1) {
      const sx0 = dx * scaleX;
      const sx1 = (dx + 1) * scaleX;
      const ix0 = Math.floor(sx0);
      const ix1 = Math.min(srcWidth - 1, Math.ceil(sx1) - 1);

      let sumPremulR = 0;
      let sumPremulG = 0;
      let sumPremulB = 0;
      let sumAlpha = 0;
      let totalWeight = 0;

      for (let sy = iy0; sy <= iy1; sy += 1) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        if (wy <= 0) continue;

        for (let sx = ix0; sx <= ix1; sx += 1) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          if (wx <= 0) continue;

          const weight = wx * wy;
          const idx = (sy * srcWidth + sx) * 4;
          const a = srcData[idx + 3] / 255;

          sumPremulR += srcData[idx] * a * weight;
          sumPremulG += srcData[idx + 1] * a * weight;
          sumPremulB += srcData[idx + 2] * a * weight;
          sumAlpha += a * weight;
          totalWeight += weight;
        }
      }

      const outIdx = (dy * dstWidth + dx) * 4;
      if (totalWeight > 0 && sumAlpha > 1e-6) {
        const outAlpha = Math.min(1, sumAlpha / totalWeight);
        dst[outIdx] = Math.min(255, Math.round(sumPremulR / sumAlpha));
        dst[outIdx + 1] = Math.min(255, Math.round(sumPremulG / sumAlpha));
        dst[outIdx + 2] = Math.min(255, Math.round(sumPremulB / sumAlpha));
        dst[outIdx + 3] = Math.min(255, Math.round(outAlpha * 255));
      }
    }
  }

  return { width: dstWidth, height: dstHeight, rgba: dst };
}

/**
 * Centers a square resized icon inside a wider/taller transparent canvas (e.g. Wide310x150Logo)
 * without stretching the character/anvil artwork.
 */
function composeCenteredLogo(src, canvasWidth, canvasHeight) {
  if (canvasWidth === canvasHeight) {
    return resizeRgbaArea(src, canvasWidth, canvasHeight);
  }
  const iconSide = Math.min(canvasWidth, canvasHeight);
  const iconImg = resizeRgbaArea(src, iconSide, iconSide);
  const canvas = new Uint8Array(canvasWidth * canvasHeight * 4);
  const offsetX = Math.floor((canvasWidth - iconSide) / 2);
  const offsetY = Math.floor((canvasHeight - iconSide) / 2);

  for (let y = 0; y < iconSide; y += 1) {
    const srcRowStart = y * iconSide * 4;
    const dstRowStart = ((offsetY + y) * canvasWidth + offsetX) * 4;
    canvas.set(iconImg.rgba.subarray(srcRowStart, srcRowStart + iconSide * 4), dstRowStart);
  }

  return { width: canvasWidth, height: canvasHeight, rgba: canvas };
}

function parseCliArgs(argv) {
  let sourcePath = DEFAULT_SOURCE;
  let outDir = DEFAULT_OUT_DIR;

  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--source' && argv[i + 1]) {
      sourcePath = path.resolve(argv[i + 1]);
      i += 1;
    } else if (argv[i] === '--out' && argv[i + 1]) {
      outDir = path.resolve(argv[i + 1]);
      i += 1;
    }
  }
  return { sourcePath, outDir };
}

// Required Microsoft Store MSIX Visual Assets (100% base + @2x / scale-200 + taskbar target sizes)
const MSIX_ASSET_SPECS = [
  // Square44x44Logo (App list, Start menu, taskbar) + @2x (scale-200)
  { filename: 'Square44x44Logo.png', width: 44, height: 44 },
  { filename: 'Square44x44Logo.scale-200.png', width: 88, height: 88 },

  // Square150x150Logo (Medium Start tile) + @2x (scale-200)
  { filename: 'Square150x150Logo.png', width: 150, height: 150 },
  { filename: 'Square150x150Logo.scale-200.png', width: 300, height: 300 },

  // Wide310x150Logo (Wide Start tile) + @2x (scale-200)
  { filename: 'Wide310x150Logo.png', width: 310, height: 150 },
  { filename: 'Wide310x150Logo.scale-200.png', width: 620, height: 300 },

  // StoreLogo (Partner Center / Microsoft Store listing badge) + @2x (scale-200)
  { filename: 'StoreLogo.png', width: 50, height: 50 },
  { filename: 'StoreLogo.scale-200.png', width: 100, height: 100 },

  // Windows 10/11 Taskbar, Alt-Tab & File Explorer crisp targetsize + unplated variants
  { filename: 'Square44x44Logo.targetsize-16.png', width: 16, height: 16 },
  { filename: 'Square44x44Logo.targetsize-16_altform-unplated.png', width: 16, height: 16 },
  { filename: 'Square44x44Logo.targetsize-24.png', width: 24, height: 24 },
  { filename: 'Square44x44Logo.targetsize-24_altform-unplated.png', width: 24, height: 24 },
  { filename: 'Square44x44Logo.targetsize-32.png', width: 32, height: 32 },
  { filename: 'Square44x44Logo.targetsize-32_altform-unplated.png', width: 32, height: 32 },
  { filename: 'Square44x44Logo.targetsize-48.png', width: 48, height: 48 },
  { filename: 'Square44x44Logo.targetsize-48_altform-unplated.png', width: 48, height: 48 },
  { filename: 'Square44x44Logo.targetsize-256.png', width: 256, height: 256 },
  { filename: 'Square44x44Logo.targetsize-256_altform-unplated.png', width: 256, height: 256 },
];

function main() {
  const { sourcePath, outDir } = parseCliArgs(process.argv.slice(2));
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Source icon PNG not found: ${sourcePath}`);
  }

  const srcBuffer = fs.readFileSync(sourcePath);
  const srcImage = decodePngRgba(srcBuffer);
  fs.mkdirSync(outDir, { recursive: true });

  console.log(
    `Generating ${MSIX_ASSET_SPECS.length} Microsoft Store MSIX assets from ${path.relative(REPO_ROOT, sourcePath)} (${srcImage.width}x${srcImage.height})...`
  );

  for (const spec of MSIX_ASSET_SPECS) {
    const rendered = composeCenteredLogo(srcImage, spec.width, spec.height);
    const pngBytes = encodePngRgba(rendered.width, rendered.height, rendered.rgba);
    const destPath = path.join(outDir, spec.filename);
    fs.writeFileSync(destPath, pngBytes);
    console.log(
      `  [ok] ${spec.filename.padEnd(46)} ${String(spec.width).padStart(3)}x${String(spec.height).padEnd(3)} (${pngBytes.length} bytes)`
    );
  }

  console.log(`All MSIX assets written to ${path.relative(REPO_ROOT, outDir)}/`);
}

main();
