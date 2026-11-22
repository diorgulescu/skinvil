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
  | 'blank';

export interface StarterTemplateMeta {
  id: StarterTemplateId;
  defaultModel: ModelType;
}

export const STARTER_TEMPLATES: readonly StarterTemplateMeta[] = [
  { id: 'explorer', defaultModel: 'classic' },
  { id: 'adventurer', defaultModel: 'slim' },
  { id: 'knight', defaultModel: 'classic' },
  { id: 'astronaut', defaultModel: 'classic' },
  { id: 'robot', defaultModel: 'classic' },
  { id: 'shark', defaultModel: 'classic' },
  { id: 'banana', defaultModel: 'classic' },
  { id: 'slime', defaultModel: 'classic' },
  { id: 'tvhead', defaultModel: 'slim' },
  { id: 'mushroom', defaultModel: 'slim' },
  { id: 'jester', defaultModel: 'classic' },
  { id: 'blank', defaultModel: 'classic' },
];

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
      const hash = Math.sin((x * 127.1 + y * 311.7 + noiseSeedOffset) * 43758.5453);
      const unit = hash - Math.floor(hash);
      const c = useNoise ? applyAutoNoiseLightness(base, unit) : base;
      const idx = (y * SKIN_TEX_SIZE + x) * 4;
      data[idx] = c.r;
      data[idx + 1] = c.g;
      data[idx + 2] = c.b;
      data[idx + 3] = c.a;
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

/**
 * Generates 12 procedural 64x64 offline starter skins (classic heroes + wacky/crazy outfits).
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

    // Outer Headphones + Pocket + Cuffs (all hair stays on Head Base so coloring hair is seamless!)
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

  // 3. SLIM ADVENTURER (Alex 3px-ready forest & emerald explorer with scarf & goggles!)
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

  // 6. SHARK ONESIE (Cozy kid in a toothy 3D shark hood & dorsal fin pajama!)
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
    fillBoxPx(d, 21, 21, 6, 10, '#F1F5F9'); // soft white shark belly
    fillBoxPx(d, 22, 23, 4, 1, '#CBD5E1');
    fillBoxPx(d, 22, 26, 4, 1, '#CBD5E1');
    fillBoxPx(d, 22, 29, 4, 1, '#CBD5E1');
    fillBoxPx(d, 35, 20, 2, 12, '#0369A1'); // back fin spine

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

    // Outer 3D Shark Jaws Hood + Side Shark Eyes + Dorsal Fin
    fillCubeFaces(d, specs.hat.faces, '#0284C7', true);
    for (let y = 10; y <= 14; y++) {
      for (let x = 41; x <= 46; x++) {
        clearPx(d, x, y);
      }
    }
    for (const tx of [41, 43, 45]) setPx(d, tx, 10, '#F8FAFC'); // upper shark teeth
    for (const bx of [42, 44, 46]) setPx(d, bx, 14, '#F8FAFC'); // lower shark teeth
    fillBoxPx(d, 35, 10, 2, 2, '#0F172A');
    setPx(d, 35, 10, '#FFFFFF');
    fillBoxPx(d, 51, 10, 2, 2, '#0F172A');
    setPx(d, 52, 10, '#FFFFFF');
    fillBoxPx(d, 43, 1, 2, 6, '#0369A1');
    fillBoxPx(d, 59, 8, 2, 8, '#0369A1');
    fillBoxPx(d, 35, 37, 2, 9, '#0369A1'); // 3D back dorsal fin
    return img;
  }

  // 7. CRAZY BANANA SUIT (Googly cross-eyed banana peel costume with mismatched neon kicks!)
  if (template === 'banana') {
    fillCubeFaces(d, specs.head.faces, '#FEF08A', false);
    // Wacky googly cross-eyes + giant laughing mouth with pink tongue
    fillBoxPx(d, 9, 10, 2, 2, '#FFFFFF');
    fillBoxPx(d, 13, 10, 2, 2, '#FFFFFF');
    setPx(d, 10, 11, '#0F172A');
    setPx(d, 13, 10, '#0F172A');
    fillBoxPx(d, 10, 13, 4, 2, '#7F1D1D');
    fillBoxPx(d, 11, 14, 2, 1, '#FB7185');

    fillCubeFaces(d, specs.torso.faces, '#FACC15', true);
    fillBoxPx(d, 21, 20, 6, 5, '#FEF9C3'); // peeled white banana flesh
    setPx(d, 21, 28, '#854D0E');
    setPx(d, 26, 29, '#854D0E');

    fillCubeFaces(d, specs.rightArm.faces, '#FACC15', true);
    fillCubeFaces(d, specs.leftArm.faces, '#FACC15', true);
    fillBoxPx(d, 40, 29, armStripW, 3, '#F8FAFC'); // cartoon white gloves
    fillRect(d, specs.rightArm.faces.bottom, '#E2E8F0', 1, false);
    fillBoxPx(d, 32, 61, armStripW, 3, '#F8FAFC');
    fillRect(d, specs.leftArm.faces.bottom, '#E2E8F0', 1, false);

    fillCubeFaces(d, specs.rightLeg.faces, '#EAB308', true);
    fillCubeFaces(d, specs.leftLeg.faces, '#EAB308', true);
    // Mismatched electric cyan & hot magenta high-top sneakers!
    fillBoxPx(d, 0, 28, 16, 3, '#06B6D4');
    fillBoxPx(d, 0, 31, 16, 1, '#F8FAFC');
    fillBoxPx(d, 16, 60, 16, 3, '#EC4899');
    fillBoxPx(d, 16, 63, 16, 1, '#F8FAFC');

    // Outer 3D Banana Hood + Woody Stem + Peeled Waist Petals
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

  // 8. GOOEY SLIME SCIENTIST (Lopsided neon slime creature in a potion-splattered 3D lab coat!)
  if (template === 'slime') {
    fillCubeFaces(d, specs.head.faces, '#84CC16', true);
    fillBoxPx(d, 10, 2, 4, 4, '#15803D'); // jelly brain nucleus
    // Lopsided wacky eyes (3x3 right eye, 2x2 left eye) + cyan drool
    fillBoxPx(d, 9, 10, 3, 3, '#ECFCCB');
    setPx(d, 10, 11, '#0F172A');
    fillBoxPx(d, 13, 11, 2, 2, '#ECFCCB');
    setPx(d, 13, 12, '#0F172A');
    fillBoxPx(d, 10, 14, 4, 1, '#14532D');
    setPx(d, 13, 14, '#22D3EE');
    setPx(d, 13, 15, '#22D3EE');

    fillCubeFaces(d, specs.torso.faces, '#65A30D', true);
    fillBoxPx(d, 22, 22, 4, 5, '#9333EA'); // bubbling potion core
    setPx(d, 23, 23, '#E879F9');
    setPx(d, 24, 25, '#E879F9');

    fillCubeFaces(d, specs.rightArm.faces, '#84CC16', true);
    fillCubeFaces(d, specs.leftArm.faces, '#84CC16', true);
    fillBoxPx(d, 40, 28, armStripW, 4, '#7E22CE'); // purple rubber lab gloves
    fillBoxPx(d, 32, 60, armStripW, 4, '#7E22CE');

    fillCubeFaces(d, specs.rightLeg.faces, '#4D7C0F', true);
    fillCubeFaces(d, specs.leftLeg.faces, '#4D7C0F', true);
    fillBoxPx(d, 0, 28, 16, 4, '#1E293B');
    fillBoxPx(d, 16, 60, 16, 4, '#1E293B');

    // Outer crooked lab goggles + open 3D white lab coat with potion splatters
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

  // 9. RETRO GLITCH TV-HEAD (Slim synthwave character with SMPTE color-bar CRT head & antennae!)
  if (template === 'tvhead') {
    fillCubeFaces(d, specs.head.faces, '#334155', true);
    fillBoxPx(d, 8, 8, 8, 8, '#0F172A');
    const bars = ['#F8FAFC', '#FACC15', '#22D3EE', '#4ADE80', '#EC4899', '#3B82F6'];
    for (let i = 0; i < bars.length; i++) {
      fillBoxPx(d, 9 + i, 9, 1, 5, bars[i]);
    }
    fillBoxPx(d, 9, 14, 6, 1, '#1E293B');
    setPx(d, 14, 14, '#EF4444'); // power/REC LED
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

    // Outer 3D CRT TV Bezel + Side Tuning Dials + Rabbit-Ear Antennae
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

  // 10. FUNKY MUSHROOM WIZARD (Spotted red toadstool cap, glowing eyes & potion belt!)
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

    // Outer 3D Red Toadstool Cap with crisp white polka dots + Potion Belt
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
    fillBoxPx(d, 20, 45, 2, 3, '#38BDF8'); // mana potion
    fillBoxPx(d, 26, 45, 2, 3, '#FB7185'); // health potion
    return img;
  }

  // 11. DISCO RAINBOW JESTER (Split harlequin carnival suit with heterochromia & golden bells!)
  if (template === 'jester') {
    fillCubeFaces(d, specs.head.faces, '#FEF3C7', false);
    setPx(d, 9, 12, '#FFFFFF');
    setPx(d, 10, 12, '#06B6D4'); // cyan right eye
    setPx(d, 13, 12, '#EC4899'); // magenta left eye
    setPx(d, 14, 12, '#FFFFFF');
    setPx(d, 9, 13, '#EC4899');
    setPx(d, 14, 13, '#06B6D4');
    fillBoxPx(d, 10, 14, 4, 1, '#E11D48');

    // Split harlequin torso (coral-red right half vs cyan left half + diamond accents)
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

    // Outer two-tone Jester Crown + Ruffled Collar & Golden Bells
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

  // 12. ROBOT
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
