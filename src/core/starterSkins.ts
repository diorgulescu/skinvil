// SPDX-License-Identifier: GPL-3.0-only
import { applyAutoNoiseLightness, hexToRgba } from './palettes';
import {
  BASE_PART_IDS,
  FACE_NAMES,
  getSkinPartsSpec,
  SKIN_TEX_SIZE,
  type CubeFacesUV,
  type ModelType,
  type PixelRect,
} from './uvMap';

export type StarterTemplateCategory = 'characters' | 'mobs';

export type StarterTemplateId =
  | 'explorer'
  | 'adventurer'
  | 'knight'
  | 'astronaut'
  | 'robot'
  | 'shark'
  | 'banana'
  | 'slime'
  | 'tvhead'
  | 'mushroom'
  | 'jester'
  | 'blank'
  | 'mossBoomer'
  | 'voidStalker'
  | 'boneRattler'
  | 'slimeCube'
  | 'deepWarden'
  | 'axolotlOnesie';

export interface StarterTemplateMeta {
  id: StarterTemplateId;
  category: StarterTemplateCategory;
  defaultModel: ModelType;
  /** Solid neutral Base Layer color (alpha = 255) used when erasing on Base parts */
  baseColorHex: string;
}

export const STARTER_TEMPLATES: readonly StarterTemplateMeta[] = [
  // Pack 1: Characters, Heroes & Wacky Outfits (12)
  { id: 'explorer', category: 'characters', defaultModel: 'classic', baseColorHex: '#F3C39C' },
  { id: 'adventurer', category: 'characters', defaultModel: 'slim', baseColorHex: '#FAD2B8' },
  { id: 'knight', category: 'characters', defaultModel: 'classic', baseColorHex: '#E6AC82' },
  { id: 'astronaut', category: 'characters', defaultModel: 'classic', baseColorHex: '#D69264' },
  { id: 'robot', category: 'characters', defaultModel: 'classic', baseColorHex: '#475569' },
  { id: 'shark', category: 'characters', defaultModel: 'classic', baseColorHex: '#F3C39C' },
  { id: 'banana', category: 'characters', defaultModel: 'classic', baseColorHex: '#FEF08A' },
  { id: 'slime', category: 'characters', defaultModel: 'classic', baseColorHex: '#84CC16' },
  { id: 'tvhead', category: 'characters', defaultModel: 'slim', baseColorHex: '#334155' },
  { id: 'mushroom', category: 'characters', defaultModel: 'slim', baseColorHex: '#1E1B4B' },
  { id: 'jester', category: 'characters', defaultModel: 'classic', baseColorHex: '#FEF3C7' },
  { id: 'blank', category: 'characters', defaultModel: 'classic', baseColorHex: '#F3C39C' },

  // Pack 2: Universal Mob-Inspired Starter Templates ("Creaturi / Mobs") (6)
  { id: 'mossBoomer', category: 'mobs', defaultModel: 'classic', baseColorHex: '#4D8B31' },
  { id: 'voidStalker', category: 'mobs', defaultModel: 'slim', baseColorHex: '#0D0B14' },
  { id: 'boneRattler', category: 'mobs', defaultModel: 'slim', baseColorHex: '#141619' },
  { id: 'slimeCube', category: 'mobs', defaultModel: 'classic', baseColorHex: '#15803D' },
  { id: 'deepWarden', category: 'mobs', defaultModel: 'classic', baseColorHex: '#0F2937' },
  { id: 'axolotlOnesie', category: 'mobs', defaultModel: 'classic', baseColorHex: '#FAD2B8' },
];

function pixelHash(x: number, y: number, seed: number): number {
  const h = Math.sin((x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453);
  return h - Math.floor(h);
}

function fillRect(
  data: Uint8ClampedArray,
  rect: PixelRect,
  hex: string,
  noiseSeedOffset = 0,
  useNoise = false
): void {
  const base = hexToRgba(hex, 255);
  const [rx, ry, rw, rh] = rect;
  for (let y = ry; y < ry + rh; y++) {
    for (let x = rx; x < rx + rw; x++) {
      const unit = pixelHash(x, y, noiseSeedOffset);
      const c = useNoise ? applyAutoNoiseLightness(base, unit) : base;
      const idx = (y * SKIN_TEX_SIZE + x) * 4;
      data[idx] = c.r;
      data[idx + 1] = c.g;
      data[idx + 2] = c.b;
      data[idx + 3] = 255;
    }
  }
}

function fillCubeFaces(
  data: Uint8ClampedArray,
  faces: CubeFacesUV,
  hex: string,
  useNoise = true
): void {
  for (const f of FACE_NAMES) {
    fillRect(data, faces[f], hex, 17, useNoise);
  }
}

function fillMottledCubeFaces(
  data: Uint8ClampedArray,
  faces: CubeFacesUV,
  paletteHexes: readonly string[],
  seed = 19
): void {
  const rgbs = paletteHexes.map((h) => hexToRgba(h, 255));
  for (const f of FACE_NAMES) {
    const [rx, ry, rw, rh] = faces[f];
    for (let y = ry; y < ry + rh; y++) {
      for (let x = rx; x < rx + rw; x++) {
        const pick = Math.min(
          rgbs.length - 1,
          Math.floor(pixelHash(x, y, seed) * rgbs.length)
        );
        const c = rgbs[pick];
        const idx = (y * SKIN_TEX_SIZE + x) * 4;
        data[idx] = c.r;
        data[idx + 1] = c.g;
        data[idx + 2] = c.b;
        data[idx + 3] = 255;
      }
    }
  }
}

function setPx(data: Uint8ClampedArray, x: number, y: number, hex: string): void {
  if (x < 0 || x >= SKIN_TEX_SIZE || y < 0 || y >= SKIN_TEX_SIZE) return;
  const c = hexToRgba(hex, 255);
  const idx = (y * SKIN_TEX_SIZE + x) * 4;
  data[idx] = c.r;
  data[idx + 1] = c.g;
  data[idx + 2] = c.b;
  data[idx + 3] = 255;
}

function clearPx(data: Uint8ClampedArray, x: number, y: number): void {
  if (x < 0 || x >= SKIN_TEX_SIZE || y < 0 || y >= SKIN_TEX_SIZE) return;
  const idx = (y * SKIN_TEX_SIZE + x) * 4;
  data[idx] = 0;
  data[idx + 1] = 0;
  data[idx + 2] = 0;
  data[idx + 3] = 0;
}

function fillBoxPx(
  data: Uint8ClampedArray,
  x: number,
  y: number,
  w: number,
  h: number,
  hex: string
): void {
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      setPx(data, px, py, hex);
    }
  }
}

function fillFaceBox(
  data: Uint8ClampedArray,
  rect: PixelRect,
  lx: number,
  ly: number,
  w: number,
  h: number,
  hex: string
): void {
  const [rx, ry, rw, rh] = rect;
  const x0 = Math.max(0, lx);
  const y0 = Math.max(0, ly);
  const x1 = Math.min(rw, lx + w);
  const y1 = Math.min(rh, ly + h);
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      setPx(data, rx + px, ry + py, hex);
    }
  }
}

function strokeFaceBorder(
  data: Uint8ClampedArray,
  rect: PixelRect,
  hex: string,
  accentHex?: string
): void {
  const [rx, ry, rw, rh] = rect;
  for (let lx = 0; lx < rw; lx++) {
    setPx(data, rx + lx, ry, accentHex && lx % 2 === 0 ? accentHex : hex);
    setPx(data, rx + lx, ry + rh - 1, hex);
  }
  for (let ly = 0; ly < rh; ly++) {
    setPx(data, rx, ry + ly, hex);
    setPx(data, rx + rw - 1, ry + ly, hex);
  }
}

/**
 * Extracts an 8x8 RGBA composite of Head Front [8..15, 8..15] + Hat Front [40..47, 8..15]
 * for crisp pixel-art avatars inside the Templates selector.
 */
export function extractTemplateFace8x8(
  template: StarterTemplateId,
  model: ModelType
): Uint8ClampedArray {
  const skin = generateStarterSkin(template, model);
  const src = skin.data;
  const out = new Uint8ClampedArray(8 * 8 * 4);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const baseIdx = ((8 + y) * SKIN_TEX_SIZE + (8 + x)) * 4;
      const hatIdx = ((8 + y) * SKIN_TEX_SIZE + (40 + x)) * 4;
      const dstIdx = (y * 8 + x) * 4;
      const useHat = src[hatIdx + 3] >= 128;
      const pickIdx = useHat ? hatIdx : baseIdx;
      out[dstIdx] = src[pickIdx];
      out[dstIdx + 1] = src[pickIdx + 1];
      out[dstIdx + 2] = src[pickIdx + 2];
      out[dstIdx + 3] = 255;
    }
  }
  return out;
}

/**
 * Generates 18 universal 64x64 offline starter skins (12 Characters/Wacky + 6 Mob-Inspired).
 *
 * STRICT CROSS-EDITION COMPATIBILITY GUARANTEE (Education, Bedrock & Java):
 * - Uses ONLY standard Classic (4px) and Slim (3px) 64x64 UV layouts (no custom geometry.json).
 * - Every pixel inside the 6 Base Layer parts has `alpha = 255` (100% opaque).
 * - 3D cutouts (`alpha = 0`) are used exclusively on the 6 Outer Layer parts.
 */
export function generateStarterSkin(
  template: StarterTemplateId,
  model: ModelType
): ImageData {
  const img = new ImageData(SKIN_TEX_SIZE, SKIN_TEX_SIZE);
  const d = img.data; // initialized to RGBA(0,0,0,0)
  const specs = getSkinPartsSpec(model);
  const armW = model === 'slim' ? 3 : 4;
  const armStripW = 4 + armW + 4 + armW;

  // 1. BLANK CANVAS
  if (template === 'blank') {
    for (const partId of BASE_PART_IDS) {
      fillCubeFaces(d, specs[partId].faces, '#F3C39C', false);
    }
    setPx(d, 9, 12, '#FFFFFF');
    setPx(d, 10, 12, '#1E293B');
    setPx(d, 13, 12, '#1E293B');
    setPx(d, 14, 12, '#FFFFFF');
    fillBoxPx(d, 11, 14, 2, 1, '#D96B6B');
    return img;
  }

  // 2. CLASSIC EXPLORER
  if (template === 'explorer') {
    fillCubeFaces(d, specs.head.faces, '#F3C39C', false);
    fillRect(d, specs.head.faces.top, '#5C3A21', 3, true);
    fillRect(d, [24, 8, 8, 7], '#5C3A21', 5, true);
    fillRect(d, [0, 8, 8, 3], '#5C3A21', 7, true);
    fillRect(d, [0, 11, 3, 3], '#5C3A21', 7, true);
    fillRect(d, [16, 8, 8, 3], '#5C3A21', 9, true);
    fillRect(d, [21, 11, 3, 3], '#5C3A21', 9, true);
    fillBoxPx(d, 8, 8, 8, 2, '#5C3A21');
    setPx(d, 8, 10, '#5C3A21');
    setPx(d, 9, 10, '#6E472B');
    setPx(d, 15, 10, '#5C3A21');

    setPx(d, 9, 12, '#FFFFFF');
    setPx(d, 10, 12, '#0284C7');
    setPx(d, 13, 12, '#0284C7');
    setPx(d, 14, 12, '#FFFFFF');
    setPx(d, 9, 13, '#F4978E');
    setPx(d, 14, 13, '#F4978E');
    fillBoxPx(d, 11, 14, 2, 1, '#C25959');

    fillCubeFaces(d, specs.torso.faces, '#0EA5E9', true);
    fillBoxPx(d, 22, 20, 4, 2, '#F8FAFC');
    fillBoxPx(d, 23, 23, 2, 2, '#FBBF24');

    fillCubeFaces(d, specs.rightArm.faces, '#0EA5E9', true);
    fillCubeFaces(d, specs.leftArm.faces, '#0EA5E9', true);
    fillBoxPx(d, 40, 29, armStripW, 3, '#F3C39C');
    fillRect(d, specs.rightArm.faces.bottom, '#E6AC82', 1, false);
    fillBoxPx(d, 32, 61, armStripW, 3, '#F3C39C');
    fillRect(d, specs.leftArm.faces.bottom, '#E6AC82', 1, false);

    fillCubeFaces(d, specs.rightLeg.faces, '#334155', true);
    fillCubeFaces(d, specs.leftLeg.faces, '#334155', true);
    fillBoxPx(d, 0, 29, 16, 2, '#F43F5E');
    fillBoxPx(d, 0, 31, 16, 1, '#F8FAFC');
    fillRect(d, specs.rightLeg.faces.bottom, '#1E293B', 1, false);
    fillBoxPx(d, 16, 61, 16, 2, '#F43F5E');
    fillBoxPx(d, 16, 63, 16, 1, '#F8FAFC');
    fillRect(d, specs.leftLeg.faces.bottom, '#1E293B', 1, false);

    fillBoxPx(d, 40, 3, 8, 2, '#FBBF24');
    fillBoxPx(d, 34, 10, 4, 4, '#FBBF24');
    fillBoxPx(d, 35, 11, 2, 2, '#34D399');
    fillBoxPx(d, 50, 10, 4, 4, '#FBBF24');
    fillBoxPx(d, 51, 11, 2, 2, '#34D399');

    fillBoxPx(d, 21, 36, 1, 4, '#F8FAFC');
    fillBoxPx(d, 26, 36, 1, 4, '#F8FAFC');
    fillBoxPx(d, 21, 43, 6, 4, '#0284C7');
    fillBoxPx(d, 16, 47, 24, 1, '#0369A1');
    fillBoxPx(d, 40, 44, armStripW, 1, '#FBBF24');
    fillBoxPx(d, 48, 60, armStripW, 1, '#FBBF24');
    fillBoxPx(d, 0, 44, 16, 1, '#64748B');
    fillBoxPx(d, 0, 60, 16, 1, '#64748B');
    return img;
  }

  // 3. SLIM ADVENTURER
  if (template === 'adventurer') {
    fillCubeFaces(d, specs.head.faces, '#FAD2B8', false);
    fillRect(d, specs.head.faces.top, '#C2410C', 4, true);
    fillRect(d, [24, 8, 8, 8], '#C2410C', 6, true);
    fillRect(d, [0, 8, 8, 4], '#C2410C', 8, true);
    fillRect(d, [16, 8, 8, 4], '#C2410C', 9, true);
    fillBoxPx(d, 8, 8, 8, 2, '#EA580C');
    setPx(d, 8, 10, '#C2410C');
    setPx(d, 9, 10, '#EA580C');
    setPx(d, 14, 10, '#EA580C');
    setPx(d, 15, 10, '#C2410C');

    setPx(d, 9, 12, '#FFFFFF');
    setPx(d, 10, 12, '#10B981');
    setPx(d, 13, 12, '#10B981');
    setPx(d, 14, 12, '#FFFFFF');
    setPx(d, 9, 13, '#F4978E');
    setPx(d, 14, 13, '#F4978E');
    fillBoxPx(d, 11, 14, 2, 1, '#D96B6B');

    fillCubeFaces(d, specs.torso.faces, '#15803D', true);
    fillBoxPx(d, 16, 29, 24, 2, '#78350F');
    fillBoxPx(d, 23, 29, 2, 2, '#FBBF24');

    fillCubeFaces(d, specs.rightArm.faces, '#FAD2B8', false);
    fillCubeFaces(d, specs.leftArm.faces, '#FAD2B8', false);
    fillBoxPx(d, 40, 20, armStripW, 4, '#16A34A');
    fillRect(d, specs.rightArm.faces.top, '#16A34A', 2, true);
    fillBoxPx(d, 32, 52, armStripW, 4, '#16A34A');
    fillRect(d, specs.leftArm.faces.top, '#16A34A', 2, true);
    fillBoxPx(d, 40, 28, armStripW, 2, '#92400E');
    fillBoxPx(d, 32, 60, armStripW, 2, '#92400E');

    fillCubeFaces(d, specs.rightLeg.faces, '#57534E', true);
    fillCubeFaces(d, specs.leftLeg.faces, '#57534E', true);
    fillBoxPx(d, 0, 26, 16, 6, '#78350F');
    fillBoxPx(d, 16, 58, 16, 6, '#78350F');

    fillBoxPx(d, 40, 9, 8, 2, '#78350F');
    fillBoxPx(d, 41, 9, 2, 2, '#38BDF8');
    fillBoxPx(d, 45, 9, 2, 2, '#38BDF8');
    fillBoxPx(d, 49, 12, 2, 4, '#EA580C');
    fillBoxPx(d, 20, 36, 8, 2, '#FACC15');
    for (let i = 0; i < 8; i++) {
      setPx(d, 20 + i, 38 + i, '#92400E');
    }
    return img;
  }

  // 4. KNIGHT
  if (template === 'knight') {
    fillCubeFaces(d, specs.head.faces, '#E6AC82', false);
    setPx(d, 9, 12, '#FFFFFF');
    setPx(d, 10, 12, '#1E293B');
    setPx(d, 13, 12, '#1E293B');
    setPx(d, 14, 12, '#FFFFFF');
    fillBoxPx(d, 8, 8, 8, 3, '#78350F');

    fillCubeFaces(d, specs.torso.faces, '#94A3B8', true);
    fillBoxPx(d, 22, 22, 4, 6, '#EF4444');
    fillBoxPx(d, 23, 23, 2, 4, '#FBBF24');
    fillRect(d, specs.torso.faces.back, '#DC2626', 11, true);

    fillCubeFaces(d, specs.rightArm.faces, '#94A3B8', true);
    fillCubeFaces(d, specs.leftArm.faces, '#94A3B8', true);
    fillCubeFaces(d, specs.rightLeg.faces, '#64748B', true);
    fillCubeFaces(d, specs.leftLeg.faces, '#64748B', true);

    fillCubeFaces(d, specs.hat.faces, '#CBD5E1', true);
    for (let y = 11; y <= 14; y++) {
      for (let x = 41; x <= 46; x++) {
        clearPx(d, x, y);
      }
    }
    fillBoxPx(d, 43, 0, 2, 8, '#EF4444');
    fillBoxPx(d, 40, 10, 8, 1, '#FBBF24');

    fillBoxPx(d, 40, 36, armStripW, 4, '#FBBF24');
    fillRect(d, specs.rightSleeve.faces.top, '#FBBF24', 2, true);
    fillBoxPx(d, 48, 52, armStripW, 4, '#FBBF24');
    fillRect(d, specs.leftSleeve.faces.top, '#FBBF24', 2, true);
    fillBoxPx(d, 16, 45, 24, 2, '#78350F');
    fillBoxPx(d, 23, 45, 2, 2, '#FBBF24');
    return img;
  }

  // 5. ASTRONAUT
  if (template === 'astronaut') {
    fillCubeFaces(d, specs.head.faces, '#D69264', false);
    fillBoxPx(d, 8, 8, 8, 2, '#1E293B');
    setPx(d, 9, 12, '#FFFFFF');
    setPx(d, 10, 12, '#0F172A');
    setPx(d, 13, 12, '#0F172A');
    setPx(d, 14, 12, '#FFFFFF');
    fillBoxPx(d, 11, 14, 2, 1, '#F8FAFC');

    fillCubeFaces(d, specs.torso.faces, '#F1F5F9', true);
    fillBoxPx(d, 21, 22, 6, 4, '#CBD5E1');
    setPx(d, 22, 23, '#EF4444');
    setPx(d, 24, 23, '#38BDF8');
    setPx(d, 25, 23, '#22C55E');
    fillBoxPx(d, 16, 28, 24, 2, '#2563EB');

    fillCubeFaces(d, specs.rightArm.faces, '#F1F5F9', true);
    fillCubeFaces(d, specs.leftArm.faces, '#F1F5F9', true);
    fillBoxPx(d, 40, 23, armStripW, 2, '#F97316');
    fillBoxPx(d, 32, 55, armStripW, 2, '#2563EB');
    fillBoxPx(d, 40, 29, armStripW, 3, '#64748B');
    fillBoxPx(d, 32, 61, armStripW, 3, '#64748B');

    fillCubeFaces(d, specs.rightLeg.faces, '#E2E8F0', true);
    fillCubeFaces(d, specs.leftLeg.faces, '#E2E8F0', true);
    fillBoxPx(d, 0, 28, 16, 4, '#475569');
    fillBoxPx(d, 16, 60, 16, 4, '#475569');

    fillCubeFaces(d, specs.hat.faces, '#F8FAFC', false);
    fillBoxPx(d, 41, 10, 6, 5, '#F59E0B');
    fillBoxPx(d, 42, 10, 4, 3, '#FBBF24');
    setPx(d, 42, 10, '#FEF08A');

    fillBoxPx(d, 33, 37, 6, 9, '#CBD5E1');
    fillBoxPx(d, 34, 38, 2, 7, '#94A3B8');
    fillBoxPx(d, 36, 38, 2, 7, '#94A3B8');
    return img;
  }

  // 6. SHARK ONESIE
  if (template === 'shark') {
    fillCubeFaces(d, specs.head.faces, '#F3C39C', false);
    fillBoxPx(d, 8, 8, 8, 2, '#5C3A21');
    setPx(d, 9, 12, '#FFFFFF');
    setPx(d, 10, 12, '#0F172A');
    setPx(d, 13, 12, '#0F172A');
    setPx(d, 14, 12, '#FFFFFF');
    setPx(d, 9, 13, '#FB7185');
    setPx(d, 14, 13, '#FB7185');
    fillBoxPx(d, 11, 14, 2, 1, '#E11D48');

    fillCubeFaces(d, specs.torso.faces, '#0284C7', true);
    fillBoxPx(d, 21, 21, 6, 10, '#F1F5F9');
    fillBoxPx(d, 22, 23, 4, 1, '#CBD5E1');
    fillBoxPx(d, 22, 26, 4, 1, '#CBD5E1');
    fillBoxPx(d, 22, 29, 4, 1, '#CBD5E1');
    fillBoxPx(d, 35, 20, 2, 12, '#0369A1');

    fillCubeFaces(d, specs.rightArm.faces, '#0284C7', true);
    fillCubeFaces(d, specs.leftArm.faces, '#0284C7', true);
    fillBoxPx(d, 40, 30, armStripW, 2, '#F8FAFC');
    fillBoxPx(d, 32, 62, armStripW, 2, '#F8FAFC');

    fillCubeFaces(d, specs.rightLeg.faces, '#0369A1', true);
    fillCubeFaces(d, specs.leftLeg.faces, '#0369A1', true);
    fillBoxPx(d, 0, 29, 16, 1, '#F8FAFC');
    fillBoxPx(d, 0, 30, 16, 2, '#0284C7');
    fillBoxPx(d, 16, 61, 16, 1, '#F8FAFC');
    fillBoxPx(d, 16, 62, 16, 2, '#0284C7');

    fillCubeFaces(d, specs.hat.faces, '#0284C7', true);
    for (let y = 10; y <= 14; y++) {
      for (let x = 41; x <= 46; x++) {
        clearPx(d, x, y);
      }
    }
    for (const tx of [41, 43, 45]) setPx(d, tx, 10, '#F8FAFC');
    for (const bx of [42, 44, 46]) setPx(d, bx, 14, '#F8FAFC');
    fillBoxPx(d, 35, 10, 2, 2, '#0F172A');
    setPx(d, 35, 10, '#FFFFFF');
    fillBoxPx(d, 51, 10, 2, 2, '#0F172A');
    setPx(d, 52, 10, '#FFFFFF');
    fillBoxPx(d, 43, 1, 2, 6, '#0369A1');
    fillBoxPx(d, 59, 8, 2, 8, '#0369A1');
    fillBoxPx(d, 35, 37, 2, 9, '#0369A1');
    return img;
  }

  // 7. CRAZY BANANA SUIT
  if (template === 'banana') {
    fillCubeFaces(d, specs.head.faces, '#FEF08A', false);
    fillBoxPx(d, 9, 10, 2, 2, '#FFFFFF');
    fillBoxPx(d, 13, 10, 2, 2, '#FFFFFF');
    setPx(d, 10, 11, '#0F172A');
    setPx(d, 13, 10, '#0F172A');
    fillBoxPx(d, 10, 13, 4, 2, '#7F1D1D');
    fillBoxPx(d, 11, 14, 2, 1, '#FB7185');

    fillCubeFaces(d, specs.torso.faces, '#FACC15', true);
    fillBoxPx(d, 21, 20, 6, 5, '#FEF9C3');
    setPx(d, 21, 28, '#854D0E');
    setPx(d, 26, 29, '#854D0E');

    fillCubeFaces(d, specs.rightArm.faces, '#FACC15', true);
    fillCubeFaces(d, specs.leftArm.faces, '#FACC15', true);
    fillBoxPx(d, 40, 29, armStripW, 3, '#F8FAFC');
    fillRect(d, specs.rightArm.faces.bottom, '#E2E8F0', 1, false);
    fillBoxPx(d, 32, 61, armStripW, 3, '#F8FAFC');
    fillRect(d, specs.leftArm.faces.bottom, '#E2E8F0', 1, false);

    fillCubeFaces(d, specs.rightLeg.faces, '#EAB308', true);
    fillCubeFaces(d, specs.leftLeg.faces, '#EAB308', true);
    fillBoxPx(d, 0, 28, 16, 3, '#06B6D4');
    fillBoxPx(d, 0, 31, 16, 1, '#F8FAFC');
    fillBoxPx(d, 16, 60, 16, 3, '#EC4899');
    fillBoxPx(d, 16, 63, 16, 1, '#F8FAFC');

    fillCubeFaces(d, specs.hat.faces, '#FACC15', true);
    for (let y = 10; y <= 14; y++) {
      for (let x = 41; x <= 46; x++) {
        clearPx(d, x, y);
      }
    }
    fillBoxPx(d, 42, 2, 4, 4, '#713F12');
    fillBoxPx(d, 43, 3, 2, 2, '#422006');
    setPx(d, 35, 12, '#854D0E');
    setPx(d, 52, 11, '#854D0E');

    fillBoxPx(d, 16, 41, 24, 7, '#EAB308');
    for (const splitX of [20, 27, 32, 39]) {
      fillBoxPx(d, splitX, 41, 1, 4, '#FEF9C3');
      clearPx(d, splitX, 41);
      clearPx(d, splitX, 42);
    }
    return img;
  }

  // 8. GOOEY SLIME SCIENTIST
  if (template === 'slime') {
    fillCubeFaces(d, specs.head.faces, '#84CC16', true);
    fillBoxPx(d, 10, 2, 4, 4, '#15803D');
    fillBoxPx(d, 9, 10, 3, 3, '#ECFCCB');
    setPx(d, 10, 11, '#0F172A');
    fillBoxPx(d, 13, 11, 2, 2, '#ECFCCB');
    setPx(d, 13, 12, '#0F172A');
    fillBoxPx(d, 10, 14, 4, 1, '#14532D');
    setPx(d, 13, 14, '#22D3EE');
    setPx(d, 13, 15, '#22D3EE');

    fillCubeFaces(d, specs.torso.faces, '#65A30D', true);
    fillBoxPx(d, 22, 22, 4, 5, '#9333EA');
    setPx(d, 23, 23, '#E879F9');
    setPx(d, 24, 25, '#E879F9');

    fillCubeFaces(d, specs.rightArm.faces, '#84CC16', true);
    fillCubeFaces(d, specs.leftArm.faces, '#84CC16', true);
    fillBoxPx(d, 40, 28, armStripW, 4, '#7E22CE');
    fillBoxPx(d, 32, 60, armStripW, 4, '#7E22CE');

    fillCubeFaces(d, specs.rightLeg.faces, '#4D7C0F', true);
    fillCubeFaces(d, specs.leftLeg.faces, '#4D7C0F', true);
    fillBoxPx(d, 0, 28, 16, 4, '#1E293B');
    fillBoxPx(d, 16, 60, 16, 4, '#1E293B');

    fillRect(d, specs.hat.faces.top, '#A3E635', 12, true);
    fillBoxPx(d, 40, 8, 8, 3, '#334155');
    fillBoxPx(d, 41, 8, 2, 2, '#C084FC');
    fillBoxPx(d, 45, 9, 2, 2, '#38BDF8');

    fillCubeFaces(d, specs.jacket.faces, '#F8FAFC', false);
    for (let y = 36; y <= 47; y++) {
      clearPx(d, 23, y);
      clearPx(d, 24, y);
    }
    setPx(d, 21, 45, '#A855F7');
    setPx(d, 26, 44, '#A855F7');
    setPx(d, 27, 46, '#84CC16');
    fillBoxPx(d, 40, 36, armStripW, 8, '#F8FAFC');
    fillBoxPx(d, 48, 52, armStripW, 8, '#F8FAFC');
    return img;
  }

  // 9. RETRO GLITCH TV-HEAD
  if (template === 'tvhead') {
    fillCubeFaces(d, specs.head.faces, '#334155', true);
    fillBoxPx(d, 8, 8, 8, 8, '#0F172A');
    const bars = ['#F8FAFC', '#FACC15', '#22D3EE', '#4ADE80', '#EC4899', '#3B82F6'];
    for (let i = 0; i < bars.length; i++) {
      fillBoxPx(d, 9 + i, 9, 1, 5, bars[i]);
    }
    fillBoxPx(d, 9, 14, 6, 1, '#1E293B');
    setPx(d, 14, 14, '#EF4444');
    setPx(d, 10, 11, '#0F172A');
    setPx(d, 13, 11, '#0F172A');

    fillCubeFaces(d, specs.torso.faces, '#1E1B4B', true);
    fillBoxPx(d, 21, 22, 6, 2, '#EC4899');
    fillBoxPx(d, 22, 24, 4, 2, '#F59E0B');
    fillBoxPx(d, 23, 26, 2, 2, '#22D3EE');
    fillBoxPx(d, 16, 30, 24, 2, '#06B6D4');

    fillCubeFaces(d, specs.rightArm.faces, '#0EA5E9', true);
    fillCubeFaces(d, specs.leftArm.faces, '#DB2777', true);
    fillBoxPx(d, 40, 30, armStripW, 2, '#0F172A');
    fillBoxPx(d, 32, 62, armStripW, 2, '#0F172A');

    fillCubeFaces(d, specs.rightLeg.faces, '#1E293B', true);
    fillCubeFaces(d, specs.leftLeg.faces, '#1E293B', true);
    for (let x = 0; x < 16; x++) {
      setPx(d, x, 30, x % 2 === 0 ? '#F8FAFC' : '#0F172A');
      setPx(d, x, 31, '#EC4899');
      setPx(d, 16 + x, 62, x % 2 === 0 ? '#F8FAFC' : '#0F172A');
      setPx(d, 16 + x, 63, '#22D3EE');
    }

    fillCubeFaces(d, specs.hat.faces, '#475569', true);
    for (let y = 9; y <= 14; y++) {
      for (let x = 41; x <= 46; x++) {
        clearPx(d, x, y);
      }
    }
    fillBoxPx(d, 35, 10, 2, 2, '#CBD5E1');
    fillBoxPx(d, 35, 13, 2, 1, '#F43F5E');
    fillBoxPx(d, 51, 10, 2, 2, '#CBD5E1');
    setPx(d, 42, 3, '#E2E8F0');
    setPx(d, 41, 2, '#E2E8F0');
    setPx(d, 40, 1, '#22D3EE');
    setPx(d, 45, 3, '#E2E8F0');
    setPx(d, 46, 2, '#E2E8F0');
    setPx(d, 47, 1, '#EC4899');
    return img;
  }

  // 10. FUNKY MUSHROOM WIZARD
  if (template === 'mushroom') {
    fillCubeFaces(d, specs.head.faces, '#1E1B4B', false);
    fillBoxPx(d, 9, 12, 2, 2, '#FACC15');
    setPx(d, 9, 12, '#FEF08A');
    fillBoxPx(d, 13, 12, 2, 2, '#FACC15');
    setPx(d, 13, 12, '#FEF08A');
    fillBoxPx(d, 8, 15, 8, 1, '#15803D');

    fillCubeFaces(d, specs.torso.faces, '#5B21B6', true);
    setPx(d, 21, 22, '#FDE047');
    setPx(d, 25, 24, '#FDE047');
    setPx(d, 22, 27, '#FDE047');

    fillCubeFaces(d, specs.rightArm.faces, '#6D28D9', true);
    fillCubeFaces(d, specs.leftArm.faces, '#6D28D9', true);
    fillBoxPx(d, 40, 28, armStripW, 1, '#FBBF24');
    fillBoxPx(d, 40, 30, armStripW, 2, '#D69264');
    fillBoxPx(d, 32, 60, armStripW, 1, '#FBBF24');
    fillBoxPx(d, 32, 62, armStripW, 2, '#D69264');

    fillCubeFaces(d, specs.rightLeg.faces, '#4C1D95', true);
    fillCubeFaces(d, specs.leftLeg.faces, '#4C1D95', true);
    fillBoxPx(d, 0, 27, 16, 3, '#15803D');
    fillBoxPx(d, 0, 30, 16, 2, '#78350F');
    fillBoxPx(d, 16, 59, 16, 3, '#15803D');
    fillBoxPx(d, 16, 62, 16, 2, '#78350F');

    fillRect(d, specs.hat.faces.top, '#DC2626', 14, true);
    fillBoxPx(d, 41, 1, 2, 2, '#F8FAFC');
    fillBoxPx(d, 45, 2, 2, 2, '#F8FAFC');
    fillBoxPx(d, 42, 5, 2, 2, '#F8FAFC');

    fillBoxPx(d, 32, 8, 32, 4, '#DC2626');
    for (const sx of [34, 41, 50, 58]) {
      fillBoxPx(d, sx, 9, 2, 2, '#F8FAFC');
    }
    fillBoxPx(d, 45, 8, 2, 2, '#F8FAFC');

    fillBoxPx(d, 16, 44, 24, 2, '#78350F');
    fillBoxPx(d, 23, 44, 2, 2, '#FBBF24');
    fillBoxPx(d, 20, 45, 2, 3, '#38BDF8');
    fillBoxPx(d, 26, 45, 2, 3, '#FB7185');
    return img;
  }

  // 11. DISCO RAINBOW JESTER
  if (template === 'jester') {
    fillCubeFaces(d, specs.head.faces, '#FEF3C7', false);
    setPx(d, 9, 12, '#FFFFFF');
    setPx(d, 10, 12, '#06B6D4');
    setPx(d, 13, 12, '#EC4899');
    setPx(d, 14, 12, '#FFFFFF');
    setPx(d, 9, 13, '#EC4899');
    setPx(d, 14, 13, '#06B6D4');
    fillBoxPx(d, 10, 14, 4, 1, '#E11D48');

    fillCubeFaces(d, specs.torso.faces, '#1E1B4B', false);
    fillBoxPx(d, 16, 20, 8, 12, '#F43F5E');
    fillBoxPx(d, 36, 20, 4, 12, '#F43F5E');
    fillBoxPx(d, 24, 20, 8, 12, '#06B6D4');
    fillBoxPx(d, 32, 20, 4, 12, '#06B6D4');
    fillBoxPx(d, 21, 24, 2, 3, '#FBBF24');
    fillBoxPx(d, 25, 24, 2, 3, '#A3E635');

    fillCubeFaces(d, specs.rightArm.faces, '#8B5CF6', true);
    fillBoxPx(d, 40, 24, armStripW, 2, '#FBBF24');
    fillBoxPx(d, 40, 30, armStripW, 2, '#F8FAFC');

    fillCubeFaces(d, specs.leftArm.faces, '#10B981', true);
    fillBoxPx(d, 32, 56, armStripW, 2, '#EC4899');
    fillBoxPx(d, 32, 62, armStripW, 2, '#F8FAFC');

    fillCubeFaces(d, specs.rightLeg.faces, '#06B6D4', true);
    fillBoxPx(d, 0, 29, 16, 3, '#EC4899');
    setPx(d, 5, 29, '#FBBF24');

    fillCubeFaces(d, specs.leftLeg.faces, '#F43F5E', true);
    fillBoxPx(d, 16, 61, 16, 3, '#06B6D4');
    setPx(d, 21, 61, '#FBBF24');

    fillBoxPx(d, 40, 0, 4, 8, '#2563EB');
    fillBoxPx(d, 44, 0, 4, 8, '#DB2777');
    fillBoxPx(d, 32, 8, 8, 8, '#2563EB');
    fillBoxPx(d, 48, 8, 8, 8, '#DB2777');
    fillBoxPx(d, 60, 8, 4, 8, '#2563EB');
    fillBoxPx(d, 56, 8, 4, 8, '#DB2777');
    fillBoxPx(d, 40, 8, 4, 3, '#2563EB');
    fillBoxPx(d, 44, 8, 4, 3, '#DB2777');
    for (const bellX of [40, 43, 44, 47]) {
      setPx(d, bellX, 10, '#FBBF24');
    }

    fillBoxPx(d, 16, 36, 24, 2, '#F8FAFC');
    for (const cx of [21, 24, 26]) setPx(d, cx, 38, '#FBBF24');
    for (let x = 16; x < 40; x++) {
      fillBoxPx(d, x, 46, 1, 2, x % 2 === 0 ? '#FBBF24' : '#1E1B4B');
    }
    return img;
  }

  // ================= UNIVERSAL MOB-INSPIRED PACK ("CREATURI / MOBS") =================

  // 12. MOSS BOOMER (Classic: mottled green pixel-noise body, blocky dark face, raised mossy Outer plates)
  if (template === 'mossBoomer') {
    const mossPalette = ['#4D8B31', '#3F7327', '#65A30D', '#365314', '#579A37'];
    for (const partId of BASE_PART_IDS) {
      fillMottledCubeFaces(d, specs[partId].faces, mossPalette, 31);
    }

    // Iconic blocky recessed dark eyes & downturned mouth on Head Base (alpha = 255)
    fillBoxPx(d, 9, 10, 2, 2, '#0B140A');
    fillBoxPx(d, 13, 10, 2, 2, '#0B140A');
    setPx(d, 9, 9, '#243E1D');
    setPx(d, 14, 9, '#243E1D');
    fillBoxPx(d, 11, 12, 2, 1, '#0B140A');
    fillBoxPx(d, 10, 13, 4, 2, '#0B140A');
    setPx(d, 10, 15, '#0B140A');
    setPx(d, 13, 15, '#0B140A');

    // Charred rocky toes on feet & lower arms
    for (let x = 0; x < 16; x++) {
      setPx(d, x, 30, x % 2 === 0 ? '#1E2920' : '#365314');
      setPx(d, x, 31, '#141E15');
      setPx(d, 16 + x, 62, x % 2 === 0 ? '#1E2920' : '#365314');
      setPx(d, 16 + x, 63, '#141E15');
    }

    // Raised mossy & rocky edge slabs on Outer Layer (with alpha = 0 cutouts)
    fillFaceBox(d, specs.hat.faces.top, 1, 1, 6, 6, '#65A30D');
    fillFaceBox(d, specs.hat.faces.top, 2, 2, 3, 3, '#84CC16');
    fillFaceBox(d, specs.hat.faces.front, 0, 0, 8, 1, '#65A30D');
    setPx(d, 40, 9, '#4D7C0F');
    setPx(d, 47, 9, '#4D7C0F');
    fillFaceBox(d, specs.hat.faces.right, 1, 0, 6, 3, '#4D7C0F');
    fillFaceBox(d, specs.hat.faces.left, 1, 0, 6, 3, '#4D7C0F');
    fillFaceBox(d, specs.hat.faces.back, 1, 0, 6, 4, '#3F6212');

    strokeFaceBorder(d, specs.jacket.faces.front, '#4D7C0F', '#84CC16');
    clearPx(d, 23, 36);
    clearPx(d, 24, 36);
    fillFaceBox(d, specs.jacket.faces.back, 1, 2, 6, 3, '#3F6212');
    fillFaceBox(d, specs.jacket.faces.back, 2, 7, 4, 3, '#4D7C0F');

    fillFaceBox(d, specs.rightSleeve.faces.front, 0, 0, armW, 2, '#65A30D');
    fillFaceBox(d, specs.leftSleeve.faces.front, 0, 0, armW, 2, '#65A30D');
    fillFaceBox(d, specs.rightPants.faces.front, 0, 5, 4, 2, '#4D7C0F');
    fillFaceBox(d, specs.leftPants.faces.front, 0, 5, 4, 2, '#4D7C0F');
    return img;
  }

  // 13. VOID STALKER (Slim 3px: obsidian-black Base, glowing magenta eyes, floating Outer void particles)
  if (template === 'voidStalker') {
    const voidPalette = ['#0D0B14', '#130F1E', '#09070E', '#191329'];
    for (const partId of BASE_PART_IDS) {
      fillMottledCubeFaces(d, specs[partId].faces, voidPalette, 47);
    }

    // Glowing violet/magenta 3-px eyes on Head Base
    setPx(d, 8, 12, '#F5D0FE');
    setPx(d, 9, 12, '#D946EF');
    setPx(d, 10, 12, '#F5D0FE');
    setPx(d, 9, 11, '#581C87');
    setPx(d, 9, 13, '#581C87');

    setPx(d, 13, 12, '#F5D0FE');
    setPx(d, 14, 12, '#D946EF');
    setPx(d, 15, 12, '#F5D0FE');
    setPx(d, 14, 11, '#581C87');
    setPx(d, 14, 13, '#581C87');

    // Subtle dimensional rift core on Torso Base
    fillBoxPx(d, 23, 22, 2, 4, '#3B0764');
    setPx(d, 23, 23, '#A855F7');
    setPx(d, 24, 24, '#D946EF');

    // Scattered floating purple pixel particles on Outer Layer (alpha = 0 space around motes!)
    setPx(d, 41, 2, '#D946EF');
    setPx(d, 46, 5, '#A855F7');
    setPx(d, 34, 9, '#E879F9');
    setPx(d, 37, 13, '#A855F7');
    setPx(d, 50, 10, '#D946EF');
    setPx(d, 53, 14, '#A855F7');
    setPx(d, 59, 11, '#E879F9');

    setPx(d, 21, 38, '#D946EF');
    setPx(d, 26, 40, '#E879F9');
    setPx(d, 22, 44, '#A855F7');
    setPx(d, 34, 39, '#D946EF');
    setPx(d, 37, 44, '#A855F7');

    fillFaceBox(d, specs.rightSleeve.faces.front, 0, 2, 1, 1, '#E879F9');
    fillFaceBox(d, specs.rightSleeve.faces.front, armW - 1, 7, 1, 1, '#A855F7');
    fillFaceBox(d, specs.rightSleeve.faces.right, 1, 5, 1, 1, '#D946EF');

    fillFaceBox(d, specs.leftSleeve.faces.front, armW - 1, 3, 1, 1, '#D946EF');
    fillFaceBox(d, specs.leftSleeve.faces.front, 0, 8, 1, 1, '#E879F9');
    fillFaceBox(d, specs.leftSleeve.faces.left, 2, 6, 1, 1, '#A855F7');

    setPx(d, 5, 39, '#A855F7');
    setPx(d, 7, 44, '#D946EF');
    setPx(d, 6, 55, '#E879F9');
    setPx(d, 4, 60, '#A855F7');
    return img;
  }

  // 14. BONE RATTLER (Slim 3px: solid #141619 charcoal Base + 3D skull, ribcage, spine & bones on Outer Layer)
  if (template === 'boneRattler') {
    // CRITICAL OPACITY RULE: Solid shadow-charcoal (#141619, alpha = 255) across all 6 Base parts!
    for (const partId of BASE_PART_IDS) {
      fillCubeFaces(d, specs[partId].faces, '#141619', false);
    }
    // Deep recessed eye/nose socket shadows on Head Base
    fillBoxPx(d, 9, 11, 2, 2, '#090A0C');
    fillBoxPx(d, 13, 11, 2, 2, '#090A0C');
    fillBoxPx(d, 11, 13, 2, 1, '#090A0C');

    // Outer 3D Skull on Hat with hollow cutouts for eyes, nose & teeth!
    fillCubeFaces(d, specs.hat.faces, '#E2E8F0', false);
    fillFaceBox(d, specs.hat.faces.top, 1, 1, 6, 6, '#F8FAFC');
    fillFaceBox(d, specs.hat.faces.front, 1, 0, 6, 2, '#F8FAFC');
    // Hollow eye sockets & nasal cavity (alpha = 0 reveals #141619 Base!)
    for (let y = 11; y <= 12; y++) {
      clearPx(d, 41, y);
      clearPx(d, 42, y);
      clearPx(d, 45, y);
      clearPx(d, 46, y);
    }
    clearPx(d, 43, 13);
    clearPx(d, 44, 13);
    // Toothed jawbone cutouts
    clearPx(d, 40, 14);
    clearPx(d, 47, 14);
    for (const tx of [40, 42, 44, 46]) {
      clearPx(d, tx, 15);
    }

    // Outer 3D Ribcage, Sternum, Spine & Pelvis on Jacket
    fillFaceBox(d, specs.jacket.faces.front, 0, 0, 8, 1, '#E2E8F0'); // collarbone
    fillFaceBox(d, specs.jacket.faces.front, 3, 0, 2, 8, '#F8FAFC'); // sternum
    for (const ribY of [2, 4, 6]) {
      fillFaceBox(d, specs.jacket.faces.front, 0, ribY, 8, 1, '#E2E8F0');
      fillFaceBox(d, specs.jacket.faces.right, 0, ribY, 4, 1, '#CBD5E1');
      fillFaceBox(d, specs.jacket.faces.left, 0, ribY, 4, 1, '#CBD5E1');
      fillFaceBox(d, specs.jacket.faces.back, 1, ribY, 6, 1, '#CBD5E1');
    }
    fillFaceBox(d, specs.jacket.faces.back, 3, 0, 2, 12, '#E2E8F0'); // spine vertebrae
    fillBoxPx(d, 16, 46, 24, 2, '#E2E8F0'); // pelvis rim

    // Outer 3D Arm & Leg Bones (narrow centered shafts with alpha = 0 side cutouts!)
    const drawBoneSleeve = (faces: CubeFacesUV) => {
      fillRect(d, faces.top, '#E2E8F0', 0, false);
      for (const f of ['front', 'back', 'right', 'left'] as const) {
        const rect = faces[f];
        const rw = rect[2];
        const shaftX = 1;
        const shaftW = Math.max(1, rw - 2);
        fillFaceBox(d, rect, 0, 0, rw, 1, '#E2E8F0'); // shoulder joint
        fillFaceBox(d, rect, shaftX, 1, shaftW, 10, '#E2E8F0'); // narrow bone shaft
        fillFaceBox(d, rect, 0, 5, rw, 1, '#CBD5E1'); // elbow joint
        fillFaceBox(d, rect, 0, 11, rw, 1, '#F8FAFC'); // bony fingers
      }
    };
    drawBoneSleeve(specs.rightSleeve.faces);
    drawBoneSleeve(specs.leftSleeve.faces);
    drawBoneSleeve(specs.rightPants.faces);
    drawBoneSleeve(specs.leftPants.faces);
    return img;
  }

  // 15. SLIME CUBE (Classic: darker green inner core Base + bright lime Outer frame & slime drips)
  if (template === 'slimeCube') {
    const corePalette = ['#15803D', '#166534', '#14532D', '#1E8E45'];
    for (const partId of BASE_PART_IDS) {
      fillMottledCubeFaces(d, specs[partId].faces, corePalette, 61);
    }

    // Asymmetrical inner-core eyes & offset square mouth on Head Base
    fillBoxPx(d, 9, 10, 2, 2, '#052E16');
    fillBoxPx(d, 13, 11, 2, 2, '#052E16');
    setPx(d, 12, 14, '#052E16');

    // Condensed inner nucleus inside Torso Base
    fillBoxPx(d, 22, 22, 4, 5, '#052E16');
    fillBoxPx(d, 23, 23, 2, 3, '#14532D');
    setPx(d, 23, 23, '#4ADE80');

    // Bright lime gelatinous Outer Layer cube frames & drips (alpha = 0 windows reveal inner core!)
    fillFaceBox(d, specs.hat.faces.top, 0, 0, 8, 8, '#84CC16');
    fillFaceBox(d, specs.hat.faces.top, 2, 2, 4, 4, '#A3E635');
    for (const f of ['front', 'back', 'right', 'left'] as const) {
      strokeFaceBorder(d, specs.hat.faces[f], '#84CC16', '#A3E635');
      // Gooey top drips hanging into window
      fillFaceBox(d, specs.hat.faces[f], 2, 1, 1, 2, '#A3E635');
      fillFaceBox(d, specs.hat.faces[f], 5, 1, 1, 1, '#84CC16');
    }

    for (const f of ['front', 'back', 'right', 'left'] as const) {
      strokeFaceBorder(d, specs.jacket.faces[f], '#84CC16', '#A3E635');
      strokeFaceBorder(d, specs.rightSleeve.faces[f], '#84CC16', '#A3E635');
      strokeFaceBorder(d, specs.leftSleeve.faces[f], '#84CC16', '#A3E635');
      strokeFaceBorder(d, specs.rightPants.faces[f], '#84CC16', '#A3E635');
      strokeFaceBorder(d, specs.leftPants.faces[f], '#84CC16', '#A3E635');
    }
    fillFaceBox(d, specs.jacket.faces.front, 2, 1, 1, 3, '#A3E635');
    fillFaceBox(d, specs.jacket.faces.front, 5, 1, 1, 2, '#84CC16');
    return img;
  }

  // 16. DEEP WARDEN (Classic: dark sculk-teal body, glowing cyan rib-core, raised Hat sensor horns)
  if (template === 'deepWarden') {
    const sculkPalette = ['#0F2937', '#134E4A', '#083344', '#0B1F2A'];
    for (const partId of BASE_PART_IDS) {
      fillMottledCubeFaces(d, specs[partId].faces, sculkPalette, 83);
    }

    // Blind pale-bone sculk maw on Head Base
    fillBoxPx(d, 8, 8, 8, 3, '#082F49');
    fillBoxPx(d, 9, 11, 6, 4, '#CBD5E1');
    fillBoxPx(d, 10, 12, 4, 3, '#04131A');
    setPx(d, 9, 14, '#94A3B8');
    setPx(d, 14, 14, '#94A3B8');

    // Bioluminescent glowing cyan rib-core on Torso Base
    fillBoxPx(d, 21, 21, 6, 8, '#083344');
    fillBoxPx(d, 22, 22, 4, 6, '#06B6D4');
    fillBoxPx(d, 23, 23, 2, 4, '#A5F3FC');
    for (const ry of [21, 24, 27]) {
      setPx(d, 20, ry, '#CBD5E1');
      setPx(d, 21, ry, '#E2E8F0');
      setPx(d, 26, ry, '#E2E8F0');
      setPx(d, 27, ry, '#CBD5E1');
    }

    // Pale bone wrist plates & claws on Arms & Legs Base
    fillBoxPx(d, 40, 30, armStripW, 2, '#CBD5E1');
    fillBoxPx(d, 32, 62, armStripW, 2, '#CBD5E1');
    fillBoxPx(d, 0, 30, 16, 2, '#94A3B8');
    fillBoxPx(d, 16, 62, 16, 2, '#94A3B8');

    // Raised cyan sculk sensor horns on Hat Outer + bone arches on Jacket Outer
    fillFaceBox(d, specs.hat.faces.front, 0, 0, 2, 3, '#0D9488');
    setPx(d, 40, 8, '#67E8F9');
    setPx(d, 41, 9, '#2DD4BF');
    fillFaceBox(d, specs.hat.faces.front, 6, 0, 2, 3, '#0D9488');
    setPx(d, 47, 8, '#67E8F9');
    setPx(d, 46, 9, '#2DD4BF');

    fillFaceBox(d, specs.hat.faces.right, 1, 0, 6, 4, '#0D9488');
    fillFaceBox(d, specs.hat.faces.right, 2, 1, 4, 2, '#67E8F9');
    fillFaceBox(d, specs.hat.faces.left, 1, 0, 6, 4, '#0D9488');
    fillFaceBox(d, specs.hat.faces.left, 2, 1, 4, 2, '#67E8F9');
    fillFaceBox(d, specs.hat.faces.top, 0, 1, 2, 6, '#2DD4BF');
    fillFaceBox(d, specs.hat.faces.top, 6, 1, 2, 6, '#2DD4BF');

    for (const jy of [2, 5, 8]) {
      fillFaceBox(d, specs.jacket.faces.front, 0, jy, 2, 1, '#E2E8F0');
      fillFaceBox(d, specs.jacket.faces.front, 6, jy, 2, 1, '#E2E8F0');
    }
    fillFaceBox(d, specs.rightSleeve.faces.front, 0, 0, armW, 2, '#0D9488');
    fillFaceBox(d, specs.rightSleeve.faces.front, 1, 1, 1, 1, '#67E8F9');
    fillFaceBox(d, specs.leftSleeve.faces.front, 0, 0, armW, 2, '#0D9488');
    fillFaceBox(d, specs.leftSleeve.faces.front, armW - 2, 1, 1, 1, '#67E8F9');
    return img;
  }

  // 17. AXOLOTL ONESIE (Classic: cute child face inside pink amphibian hoodie + Hat side gills & back tail)
  if (template === 'axolotlOnesie') {
    // Cute child face on Head Base (alpha = 255)
    fillCubeFaces(d, specs.head.faces, '#FAD2B8', false);
    fillBoxPx(d, 8, 8, 8, 2, '#6E472B');
    setPx(d, 9, 12, '#FFFFFF');
    setPx(d, 10, 12, '#1E293B');
    setPx(d, 13, 12, '#1E293B');
    setPx(d, 14, 12, '#FFFFFF');
    setPx(d, 9, 13, '#FB7185');
    setPx(d, 14, 13, '#FB7185');
    fillBoxPx(d, 11, 14, 2, 1, '#E11D48');

    // Pastel pink amphibian onesie on Torso, Arms & Legs Base
    fillCubeFaces(d, specs.torso.faces, '#F9A8D4', true);
    fillBoxPx(d, 21, 21, 6, 9, '#FCE7F3'); // soft cream-pink belly
    fillBoxPx(d, 35, 20, 2, 12, '#EC4899'); // dorsal tail base

    fillCubeFaces(d, specs.rightArm.faces, '#F9A8D4', true);
    fillCubeFaces(d, specs.leftArm.faces, '#F9A8D4', true);
    fillBoxPx(d, 40, 30, armStripW, 2, '#EC4899'); // berry-pink paws
    fillBoxPx(d, 32, 62, armStripW, 2, '#EC4899');

    fillCubeFaces(d, specs.rightLeg.faces, '#F472B6', true);
    fillCubeFaces(d, specs.leftLeg.faces, '#F472B6', true);
    fillBoxPx(d, 0, 30, 16, 2, '#EC4899');
    fillBoxPx(d, 16, 62, 16, 2, '#EC4899');

    // Outer 3D Pink Amphibian Hoodie + Feathery Side Gills + Frilled Tail Motif
    fillCubeFaces(d, specs.hat.faces, '#F472B6', true);
    for (let y = 10; y <= 15; y++) {
      for (let x = 41; x <= 46; x++) {
        clearPx(d, x, y); // front hoodie opening revealing child's face!
      }
    }
    // Cute axolotl hood eyes on top brow rim
    setPx(d, 41, 8, '#1E1B4B');
    setPx(d, 46, 8, '#1E1B4B');
    setPx(d, 40, 9, '#EC4899');
    setPx(d, 47, 9, '#EC4899');

    // External feathery magenta gill stalks on Hat Right & Hat Left (with cutout notches!)
    for (const gy of [0, 3, 6]) {
      fillFaceBox(d, specs.hat.faces.right, 1, gy, 6, 2, '#EC4899');
      fillFaceBox(d, specs.hat.faces.right, 0, gy, 2, 1, '#DB2777');
      fillFaceBox(d, specs.hat.faces.left, 1, gy, 6, 2, '#EC4899');
      fillFaceBox(d, specs.hat.faces.left, 6, gy, 2, 1, '#DB2777');
    }
    clearPx(d, 32, 10);
    clearPx(d, 33, 10);
    clearPx(d, 32, 13);
    clearPx(d, 33, 13);
    clearPx(d, 54, 10);
    clearPx(d, 55, 10);
    clearPx(d, 54, 13);
    clearPx(d, 55, 13);

    // Hoodie strings + cute frilled amphibian tail down Jacket Back & Pants
    fillFaceBox(d, specs.jacket.faces.front, 1, 0, 1, 4, '#FCE7F3');
    fillFaceBox(d, specs.jacket.faces.front, 6, 0, 1, 4, '#FCE7F3');
    fillFaceBox(d, specs.jacket.faces.back, 3, 1, 2, 11, '#EC4899');
    fillFaceBox(d, specs.jacket.faces.back, 2, 2, 4, 9, '#F472B6');
    fillFaceBox(d, specs.jacket.faces.back, 3, 2, 2, 9, '#DB2777');
    fillFaceBox(d, specs.rightPants.faces.front, 0, 9, 4, 1, '#FCE7F3');
    fillFaceBox(d, specs.leftPants.faces.front, 0, 9, 4, 1, '#FCE7F3');
    return img;
  }

  // 18. ROBOT
  fillCubeFaces(d, specs.head.faces, '#475569', true);
  fillBoxPx(d, 9, 10, 6, 5, '#0F172A');
  fillBoxPx(d, 9, 11, 2, 2, '#38BDF8');
  fillBoxPx(d, 13, 11, 2, 2, '#38BDF8');
  setPx(d, 10, 14, '#34D399');
  setPx(d, 12, 14, '#34D399');
  setPx(d, 13, 14, '#34D399');

  fillCubeFaces(d, specs.torso.faces, '#334155', true);
  fillBoxPx(d, 21, 21, 6, 6, '#1E293B');
  fillBoxPx(d, 22, 22, 4, 4, '#0EA5E9');
  fillBoxPx(d, 23, 23, 2, 2, '#E0F2FE');
  fillBoxPx(d, 21, 29, 6, 2, '#F59E0B');

  fillCubeFaces(d, specs.rightArm.faces, '#64748B', true);
  fillCubeFaces(d, specs.leftArm.faces, '#64748B', true);
  fillBoxPx(d, 40, 25, armStripW, 2, '#D97706');
  fillBoxPx(d, 32, 57, armStripW, 2, '#D97706');
  fillBoxPx(d, 40, 30, armStripW, 2, '#1E293B');
  fillBoxPx(d, 32, 62, armStripW, 2, '#1E293B');

  fillCubeFaces(d, specs.rightLeg.faces, '#475569', true);
  fillCubeFaces(d, specs.leftLeg.faces, '#475569', true);
  fillBoxPx(d, 0, 25, 16, 2, '#D97706');
  fillBoxPx(d, 16, 57, 16, 2, '#D97706');
  fillBoxPx(d, 0, 30, 16, 2, '#1E293B');
  fillBoxPx(d, 16, 62, 16, 2, '#1E293B');

  fillBoxPx(d, 43, 2, 2, 4, '#38BDF8');
  fillBoxPx(d, 34, 11, 3, 3, '#F59E0B');
  fillBoxPx(d, 51, 11, 3, 3, '#F59E0B');
  fillBoxPx(d, 20, 36, 8, 1, '#38BDF8');
  fillBoxPx(d, 20, 47, 8, 1, '#38BDF8');

  return img;
}
