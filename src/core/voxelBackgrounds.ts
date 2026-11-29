// SPDX-License-Identifier: GPL-3.0-only

export type StageBackgroundId =
  | 'none'
  | 'overworldDay'
  | 'sunsetPlains'
  | 'starryNight'
  | 'snowyTaiga'
  | 'netherRealm'
  | 'endVoid';

export type ActiveWorldBackgroundId = Exclude<StageBackgroundId, 'none'>;

export interface StageBackgroundMeta {
  id: StageBackgroundId;
}

export const STAGE_BACKGROUNDS: readonly StageBackgroundMeta[] = [
  { id: 'none' },
  { id: 'overworldDay' },
  { id: 'sunsetPlains' },
  { id: 'starryNight' },
  { id: 'snowyTaiga' },
  { id: 'netherRealm' },
  { id: 'endVoid' },
];

/** Default per-face resolution for high-res 3D skybox cubemaps (6 x 1024 x 1024 = 6.29 MP). */
export const DEFAULT_CUBEMAP_FACE_SIZE = 1024;

type PackedRgb = number;

// Voxel Block IDs
const B_AIR = 0;
const B_GRASS = 1;
const B_DIRT = 2;
const B_STONE = 3;
const B_OAK_LOG = 4;
const B_OAK_LEAVES = 5;
const B_BIRCH_LOG = 6;
const B_BIRCH_LEAVES = 7;
const B_WATER = 8;
const B_SAND = 9;
const B_PATH = 10;
const B_COBBLESTONE = 11;
const B_SNOW_GRASS = 12;
const B_SNOW = 13;
const B_ICE = 14;
const B_SPRUCE_LOG = 15;
const B_SPRUCE_LEAVES = 16;
const B_NETHERRACK = 17;
const B_NETHER_BRICK = 18;
const B_GLOWSTONE = 19;
const B_LAVA = 20;
const B_END_STONE = 21;
const B_OBSIDIAN = 22;
const B_END_CRYSTAL = 23;
const B_LANTERN = 24;
const B_BEDROCK = 25;
const BLOCK_COUNT = 26;

// World grid dimensions: X in [-64..63], Y in [0..47], Z in [-64..63]
const WORLD_SIZE = 128;
const WORLD_HALF = 64;
const WORLD_HEIGHT = 48;

function rgb(r: number, g: number, b: number): PackedRgb {
  return ((r & 255) << 16) | ((g & 255) << 8) | (b & 255);
}

function lerpPacked(a: PackedRgb, b: PackedRgb, t: number): PackedRgb {
  const c = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const ar = (a >>> 16) & 255;
  const ag = (a >>> 8) & 255;
  const ab = a & 255;
  const br = (b >>> 16) & 255;
  const bg = (b >>> 8) & 255;
  const bb = b & 255;
  const r = (ar + (br - ar) * c + 0.5) | 0;
  const g = (ag + (bg - ag) * c + 0.5) | 0;
  const bl = (ab + (bb - ab) * c + 0.5) | 0;
  return (r << 16) | (g << 8) | bl;
}

function hash2D(x: number, z: number, seed: number): number {
  let h =
    (Math.imul(x, 374761393) +
      Math.imul(z, 668265263) +
      Math.imul(seed, 1442695041)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2D(x: number, z: number, seed: number): number {
  return (
    valueNoise2D(x, z, seed) * 0.62 +
    valueNoise2D(x * 2.03, z * 2.03, seed + 31) * 0.26 +
    valueNoise2D(x * 4.11, z * 4.11, seed + 67) * 0.12
  );
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// ============================================================================
// 16x16 Procedural Voxel Block Texture Atlas (Top=0, Side=1, Bottom=2)
// ============================================================================
let cachedAtlas: Uint32Array | null = null;

function isEmissiveBlock(blockId: number): boolean {
  return (
    blockId === B_GLOWSTONE ||
    blockId === B_LAVA ||
    blockId === B_END_CRYSTAL ||
    blockId === B_LANTERN
  );
}

function writeTexPixel(
  atlas: Uint32Array,
  blockId: number,
  faceGroup: 0 | 1 | 2,
  u: number,
  v: number,
  col: PackedRgb
): void {
  atlas[(blockId * 3 + faceGroup) * 256 + (v << 4) + u] = col;
}

function pickPalette(pal: readonly PackedRgb[], n: number): PackedRgb {
  const idx = Math.min(pal.length - 1, (n * pal.length) | 0);
  return pal[idx];
}

function getBlockAtlas(): Uint32Array {
  if (cachedAtlas) return cachedAtlas;
  const atlas = new Uint32Array(BLOCK_COUNT * 3 * 256);

  const grassTopPal = [
    rgb(79, 158, 44),
    rgb(91, 174, 52),
    rgb(102, 186, 60),
    rgb(71, 145, 39),
  ];
  const dirtPal = [
    rgb(134, 96, 67),
    rgb(121, 85, 58),
    rgb(146, 106, 75),
    rgb(106, 74, 50),
  ];
  const stonePal = [
    rgb(125, 128, 132),
    rgb(114, 117, 122),
    rgb(136, 139, 144),
    rgb(102, 105, 110),
  ];
  const sandPal = [rgb(224, 211, 162), rgb(214, 200, 149), rgb(232, 220, 174)];
  const snowPal = [rgb(246, 250, 254), rgb(236, 243, 250), rgb(226, 236, 246)];
  const netherrackPal = [
    rgb(112, 38, 35),
    rgb(96, 31, 28),
    rgb(126, 46, 42),
    rgb(78, 23, 21),
  ];
  const endStonePal = [
    rgb(225, 229, 168),
    rgb(211, 216, 150),
    rgb(194, 200, 132),
    rgb(234, 237, 182),
  ];
  const obsidianPal = [
    rgb(24, 16, 44),
    rgb(34, 22, 60),
    rgb(17, 11, 32),
    rgb(46, 29, 78),
  ];

  for (let v = 0; v < 16; v++) {
    for (let u = 0; u < 16; u++) {
      const n1 = hash2D(u, v, 101);
      const n2 = hash2D(u, v, 202);

      // DIRT
      const dirt = pickPalette(dirtPal, n1);
      for (const fg of [0, 1, 2] as const) {
        writeTexPixel(atlas, B_DIRT, fg, u, v, dirt);
      }

      // GRASS (top = lush green, bottom = dirt, side = grass overhang + dirt)
      const grassTop = pickPalette(grassTopPal, n1);
      writeTexPixel(atlas, B_GRASS, 0, u, v, grassTop);
      writeTexPixel(atlas, B_GRASS, 2, u, v, dirt);
      const overhangDepth = 2 + ((hash2D(u, 0, 303) * 3) | 0);
      writeTexPixel(
        atlas,
        B_GRASS,
        1,
        u,
        v,
        v < overhangDepth ? pickPalette(grassTopPal, n2) : dirt
      );

      // SNOW_GRASS
      const snowCol = pickPalette(snowPal, n1);
      writeTexPixel(atlas, B_SNOW_GRASS, 0, u, v, snowCol);
      writeTexPixel(atlas, B_SNOW_GRASS, 2, u, v, dirt);
      writeTexPixel(
        atlas,
        B_SNOW_GRASS,
        1,
        u,
        v,
        v < overhangDepth + 1 ? snowCol : dirt
      );

      // SNOW
      for (const fg of [0, 1, 2] as const) {
        writeTexPixel(atlas, B_SNOW, fg, u, v, snowCol);
      }

      // STONE
      const stoneN = clamp01(n1 * 0.7 + hash2D(0, v >> 1, 404) * 0.3);
      const stoneCol = pickPalette(stonePal, stoneN);
      for (const fg of [0, 1, 2] as const) {
        writeTexPixel(atlas, B_STONE, fg, u, v, stoneCol);
      }

      // COBBLESTONE
      const cobbleEdge =
        (u + (v >> 1) * 3) % 5 === 0 || (v + (u >> 2) * 2) % 4 === 0;
      const cobbleCol = cobbleEdge
        ? rgb(82, 86, 92)
        : n1 > 0.5
          ? rgb(132, 136, 142)
          : rgb(112, 116, 122);
      for (const fg of [0, 1, 2] as const) {
        writeTexPixel(atlas, B_COBBLESTONE, fg, u, v, cobbleCol);
      }

      // SAND & PATH
      const sandCol = pickPalette(sandPal, n1);
      const pathCol =
        n1 > 0.55
          ? rgb(174, 136, 84)
          : n1 > 0.2
            ? rgb(158, 121, 73)
            : rgb(142, 107, 63);
      for (const fg of [0, 1, 2] as const) {
        writeTexPixel(atlas, B_SAND, fg, u, v, sandCol);
        writeTexPixel(atlas, B_PATH, fg, u, v, fg === 0 ? pathCol : dirt);
      }

      // OAK LOG
      const ringDist = Math.max(Math.abs(u - 7.5), Math.abs(v - 7.5));
      const oakTop =
        ringDist > 6
          ? rgb(102, 76, 44)
          : (ringDist | 0) % 2 === 0
            ? rgb(182, 146, 94)
            : rgb(164, 128, 78);
      const barkStripe = hash2D(u, v >> 2, 505);
      const oakSide =
        barkStripe > 0.62
          ? rgb(116, 88, 52)
          : barkStripe > 0.25
            ? rgb(98, 73, 43)
            : rgb(80, 58, 34);
      writeTexPixel(atlas, B_OAK_LOG, 0, u, v, oakTop);
      writeTexPixel(atlas, B_OAK_LOG, 2, u, v, oakTop);
      writeTexPixel(atlas, B_OAK_LOG, 1, u, v, oakSide);

      // BIRCH LOG
      const birchNotch =
        (v % 5 === 2 && (u + v * 3) % 7 < 3) || (n1 > 0.91 && v % 2 === 0);
      const birchSide = birchNotch
        ? rgb(58, 56, 54)
        : n2 > 0.4
          ? rgb(236, 234, 228)
          : rgb(218, 215, 208);
      writeTexPixel(atlas, B_BIRCH_LOG, 0, u, v, oakTop);
      writeTexPixel(atlas, B_BIRCH_LOG, 2, u, v, oakTop);
      writeTexPixel(atlas, B_BIRCH_LOG, 1, u, v, birchSide);

      // SPRUCE LOG
      const spruceSide =
        barkStripe > 0.55
          ? rgb(74, 52, 34)
          : barkStripe > 0.2
            ? rgb(58, 40, 26)
            : rgb(46, 31, 20);
      writeTexPixel(atlas, B_SPRUCE_LOG, 0, u, v, oakTop);
      writeTexPixel(atlas, B_SPRUCE_LOG, 2, u, v, oakTop);
      writeTexPixel(atlas, B_SPRUCE_LOG, 1, u, v, spruceSide);

      // LEAVES
      const oakLeaf =
        n1 > 0.68
          ? rgb(74, 162, 44)
          : n1 > 0.32
            ? rgb(58, 138, 35)
            : n1 > 0.1
              ? rgb(45, 112, 28)
              : rgb(34, 88, 22);
      const birchLeaf =
        n1 > 0.62
          ? rgb(114, 168, 72)
          : n1 > 0.25
            ? rgb(96, 148, 58)
            : rgb(76, 122, 46);
      const spruceLeaf =
        n1 > 0.65
          ? rgb(48, 96, 66)
          : n1 > 0.28
            ? rgb(36, 78, 54)
            : rgb(26, 58, 40);
      for (const fg of [0, 1, 2] as const) {
        writeTexPixel(atlas, B_OAK_LEAVES, fg, u, v, oakLeaf);
        writeTexPixel(atlas, B_BIRCH_LEAVES, fg, u, v, birchLeaf);
        writeTexPixel(atlas, B_SPRUCE_LEAVES, fg, u, v, spruceLeaf);
      }

      // WATER
      const waterWave = hash2D(u >> 1, v, 606);
      const waterCol =
        waterWave > 0.78
          ? rgb(96, 165, 250)
          : waterWave > 0.35
            ? rgb(52, 120, 236)
            : rgb(36, 94, 208);
      for (const fg of [0, 1, 2] as const) {
        writeTexPixel(atlas, B_WATER, fg, u, v, waterCol);
      }

      // ICE
      const diag = (u + v) % 7;
      const iceCol =
        diag === 0
          ? rgb(212, 240, 255)
          : n1 > 0.55
            ? rgb(142, 206, 250)
            : rgb(116, 184, 240);
      for (const fg of [0, 1, 2] as const) {
        writeTexPixel(atlas, B_ICE, fg, u, v, iceCol);
      }

      // NETHERRACK
      const nethCol = pickPalette(netherrackPal, n1);
      for (const fg of [0, 1, 2] as const) {
        writeTexPixel(atlas, B_NETHERRACK, fg, u, v, nethCol);
      }

      // NETHER BRICK
      const brickRow = v >> 2;
      const mortar = v % 4 === 0 || (u + (brickRow % 2) * 4) % 8 === 0;
      const nBrickCol = mortar
        ? rgb(34, 16, 20)
        : n1 > 0.5
          ? rgb(64, 30, 36)
          : rgb(52, 24, 29);
      for (const fg of [0, 1, 2] as const) {
        writeTexPixel(atlas, B_NETHER_BRICK, fg, u, v, nBrickCol);
      }

      // GLOWSTONE
      const glowCol =
        n1 > 0.72
          ? rgb(255, 250, 190)
          : n1 > 0.38
            ? rgb(250, 204, 42)
            : n1 > 0.14
              ? rgb(217, 132, 24)
              : rgb(154, 82, 18);
      for (const fg of [0, 1, 2] as const) {
        writeTexPixel(atlas, B_GLOWSTONE, fg, u, v, glowCol);
      }

      // LAVA
      const lavaCell = hash2D(u >> 1, v >> 1, 707);
      const lavaCol =
        lavaCell > 0.78
          ? rgb(254, 232, 72)
          : lavaCell > 0.38
            ? rgb(249, 122, 22)
            : rgb(214, 62, 14);
      for (const fg of [0, 1, 2] as const) {
        writeTexPixel(atlas, B_LAVA, fg, u, v, lavaCol);
      }

      // END STONE
      const endCobble =
        (u + (v >> 1) * 3) % 6 === 0 || (v + (u >> 1) * 2) % 5 === 0;
      const endCol = endCobble ? rgb(182, 188, 120) : pickPalette(endStonePal, n1);
      for (const fg of [0, 1, 2] as const) {
        writeTexPixel(atlas, B_END_STONE, fg, u, v, endCol);
      }

      // OBSIDIAN & BEDROCK
      const obsCol = pickPalette(obsidianPal, n1);
      const bedCol =
        n1 > 0.65
          ? rgb(96, 96, 100)
          : n1 > 0.3
            ? rgb(62, 62, 66)
            : rgb(38, 38, 42);
      for (const fg of [0, 1, 2] as const) {
        writeTexPixel(atlas, B_OBSIDIAN, fg, u, v, obsCol);
        writeTexPixel(atlas, B_BEDROCK, fg, u, v, bedCol);
      }

      // END CRYSTAL
      const frame =
        u <= 1 || u >= 14 || v <= 1 || v >= 14 || u === v || u + v === 15;
      const crystalCol = frame
        ? rgb(244, 114, 210)
        : n1 > 0.45
          ? rgb(253, 212, 248)
          : rgb(217, 70, 239);
      for (const fg of [0, 1, 2] as const) {
        writeTexPixel(atlas, B_END_CRYSTAL, fg, u, v, crystalCol);
      }

      // LANTERN
      const lanternFrame = u <= 2 || u >= 13 || v <= 2 || v >= 13;
      const lanternCol = lanternFrame
        ? rgb(71, 85, 105)
        : n1 > 0.4
          ? rgb(254, 240, 138)
          : rgb(251, 191, 36);
      for (const fg of [0, 1, 2] as const) {
        writeTexPixel(atlas, B_LANTERN, fg, u, v, lanternCol);
      }
    }
  }

  cachedAtlas = atlas;
  return atlas;
}

// ============================================================================
// 3D Voxel World Representation & Biome Builders
// ============================================================================
interface VoxelWorld {
  id: ActiveWorldBackgroundId;
  blocks: Uint8Array;
  colMaxY: Uint8Array;
  colCeilMinY: Uint8Array;
  shadowCache: Uint8Array;
  distantProfile: Float32Array;
  eyeX: number;
  eyeY: number;
  eyeZ: number;
  maxSolidY: number;
  hasCeiling: boolean;
  sunDir: readonly [number, number, number] | null;
  ambientR: number;
  ambientG: number;
  ambientB: number;
  fogColor: PackedRgb;
}

const cachedWorlds = new Map<ActiveWorldBackgroundId, VoxelWorld>();

function blockIndex(x: number, y: number, z: number): number {
  return (y << 14) | ((z + WORLD_HALF) << 7) | (x + WORLD_HALF);
}

function getVoxel(blocks: Uint8Array, x: number, y: number, z: number): number {
  if (
    x < -WORLD_HALF ||
    x >= WORLD_HALF ||
    z < -WORLD_HALF ||
    z >= WORLD_HALF ||
    y < 0 ||
    y >= WORLD_HEIGHT
  ) {
    return B_AIR;
  }
  return blocks[(y << 14) | ((z + WORLD_HALF) << 7) | (x + WORLD_HALF)];
}

function setVoxel(
  blocks: Uint8Array,
  x: number,
  y: number,
  z: number,
  id: number
): void {
  if (
    x < -WORLD_HALF ||
    x >= WORLD_HALF ||
    z < -WORLD_HALF ||
    z >= WORLD_HALF ||
    y < 0 ||
    y >= WORLD_HEIGHT
  ) {
    return;
  }
  blocks[blockIndex(x, y, z)] = id;
}

function placeOakOrBirchTree(
  blocks: Uint8Array,
  tx: number,
  baseY: number,
  tz: number,
  isBirch: boolean
): number {
  const logId = isBirch ? B_BIRCH_LOG : B_OAK_LOG;
  const leafId = isBirch ? B_BIRCH_LEAVES : B_OAK_LEAVES;
  const trunkH = 4 + ((hash2D(tx, tz, 901) * 2) | 0);

  for (let dy = 1; dy <= trunkH; dy++) {
    setVoxel(blocks, tx, baseY + dy, tz, logId);
  }

  const crownBase = baseY + trunkH - 1;
  for (let ly = 0; ly <= 3; ly++) {
    const r = ly <= 1 ? 2 : 1;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) === r && Math.abs(dz) === r) {
          if (ly === 3 || (ly === 0 && hash2D(tx + dx, tz + dz, 911 + ly) > 0.45)) {
            continue;
          }
        }
        if (dx === 0 && dz === 0 && ly < 2) continue;
        if (getVoxel(blocks, tx + dx, crownBase + ly, tz + dz) === B_AIR) {
          setVoxel(blocks, tx + dx, crownBase + ly, tz + dz, leafId);
        }
      }
    }
  }
  return crownBase + 3;
}

function placeSpruceTree(
  blocks: Uint8Array,
  tx: number,
  baseY: number,
  tz: number,
  snowy: boolean
): number {
  const trunkH = 6 + ((hash2D(tx, tz, 929) * 3) | 0);
  for (let dy = 1; dy <= trunkH; dy++) {
    setVoxel(blocks, tx, baseY + dy, tz, B_SPRUCE_LOG);
  }

  const topY = baseY + trunkH + 1;
  for (let step = 0; step <= trunkH - 1; step++) {
    const y = topY - step;
    const radius = step === 0 ? 0 : step === 1 ? 1 : step % 2 === 0 ? 2 : 1;
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (radius >= 2 && Math.abs(dx) === radius && Math.abs(dz) === radius) continue;
        if (dx === 0 && dz === 0 && y <= baseY + trunkH) continue;
        setVoxel(blocks, tx + dx, y, tz + dz, B_SPRUCE_LEAVES);
      }
    }
  }
  if (snowy) {
    setVoxel(blocks, tx, topY + 1, tz, B_SNOW);
  }
  return topY + (snowy ? 1 : 0);
}

function buildVoxelWorld(id: ActiveWorldBackgroundId): VoxelWorld {
  const existing = cachedWorlds.get(id);
  if (existing) return existing;

  const blocks = new Uint8Array(WORLD_SIZE * WORLD_HEIGHT * WORLD_SIZE);
  let maxSolidY = 16;
  let eyeY = 15.2;
  let hasCeiling = false;
  let sunDir: readonly [number, number, number] | null = [-0.44, 0.42, -0.8];
  let ambientR = 255;
  let ambientG = 255;
  let ambientB = 255;
  let fogColor = rgb(182, 216, 255);

  if (id === 'overworldDay' || id === 'sunsetPlains' || id === 'starryNight') {
    const seed = id === 'overworldDay' ? 10 : id === 'sunsetPlains' ? 40 : 70;
    const waterLevel = 10;
    const heights = new Int16Array(WORLD_SIZE * WORLD_SIZE);

    for (let z = -WORLD_HALF; z < WORLD_HALF; z++) {
      for (let x = -WORLD_HALF; x < WORLD_HALF; x++) {
        const dist = Math.hypot(x, z);
        const meadowBlend = clamp01((dist - 7) / 14);
        const n = fbm2D(x * 0.045, z * 0.045, seed);
        const ridge =
          Math.max(0, fbm2D(x * 0.028 + 9, z * 0.028 - 4, seed + 5) - 0.52) * 18;
        let h = Math.round(11 + (n * 8 + ridge - 3.2) * meadowBlend);

        const riverCenterZ = -18 + Math.sin(x * 0.09) * 5.5;
        const riverDist = Math.abs(z - riverCenterZ);
        if (riverDist < 4.2 && dist > 9) {
          const carve = Math.round((4.2 - riverDist) * 1.3);
          h = Math.min(h, waterLevel + 1 - carve);
        }

        h = Math.max(4, Math.min(28, h));
        heights[(z + WORLD_HALF) * WORLD_SIZE + (x + WORLD_HALF)] = h;
        if (h > maxSolidY) maxSolidY = h;

        const pathCenterX = Math.sin(z * 0.08) * 5 + 4;
        const onPath =
          (id === 'sunsetPlains' || id === 'starryNight') &&
          Math.abs(x - pathCenterX) < 1.6 &&
          h > waterLevel;

        for (let y = 0; y <= Math.max(h, waterLevel); y++) {
          if (y <= h) {
            let b = B_STONE;
            if (y === h) {
              if (h <= waterLevel + 1 && riverDist < 5.5 && dist > 8) {
                b = B_SAND;
              } else if (onPath) {
                b = id === 'starryNight' && (x + z) % 3 === 0 ? B_COBBLESTONE : B_PATH;
              } else if (h >= 22) {
                b = B_STONE;
              } else {
                b = B_GRASS;
              }
            } else if (y >= h - 2) {
              b = B_DIRT;
            }
            setVoxel(blocks, x, y, z, b);
          } else if (y <= waterLevel) {
            setVoxel(blocks, x, y, z, B_WATER);
          }
        }
      }
    }

    for (let z = -56; z <= 56; z += 5) {
      for (let x = -56; x <= 56; x += 5) {
        const jx = x + ((hash2D(x, z, seed + 11) * 3) | 0) - 1;
        const jz = z + ((hash2D(x, z, seed + 13) * 3) | 0) - 1;
        const dist = Math.hypot(jx, jz);
        if (dist < 12 || dist > 57) continue;
        const h = heights[(jz + WORLD_HALF) * WORLD_SIZE + (jx + WORLD_HALF)];
        if (h <= waterLevel + 1 || h >= 21) continue;
        if (getVoxel(blocks, jx, h, jz) !== B_GRASS) continue;

        const roll = hash2D(jx, jz, seed + 19);
        if (roll > 0.58) {
          const top =
            id === 'starryNight' && roll > 0.78
              ? placeSpruceTree(blocks, jx, h, jz, false)
              : placeOakOrBirchTree(blocks, jx, h, jz, roll > 0.84);
          if (top > maxSolidY) maxSolidY = top;
        }
      }
    }

    if (id === 'sunsetPlains' || id === 'starryNight') {
      for (const lz of [-14, -28, 16, 30]) {
        const lx = Math.round(Math.sin(lz * 0.08) * 5 + 6.5);
        const lh = heights[(lz + WORLD_HALF) * WORLD_SIZE + (lx + WORLD_HALF)];
        if (lh > waterLevel) {
          setVoxel(blocks, lx, lh + 1, lz, B_OAK_LOG);
          setVoxel(blocks, lx, lh + 2, lz, B_OAK_LOG);
          setVoxel(blocks, lx, lh + 3, lz, B_LANTERN);
          if (lh + 3 > maxSolidY) maxSolidY = lh + 3;
        }
      }
    }

    eyeY = 14.7;
    if (id === 'sunsetPlains') {
      sunDir = [0.36, 0.14, -0.92];
      ambientR = 255;
      ambientG = 224;
      ambientB = 196;
      fogColor = rgb(250, 148, 72);
    } else if (id === 'starryNight') {
      sunDir = [-0.4, 0.34, -0.85];
      ambientR = 118;
      ambientG = 146;
      ambientB = 204;
      fogColor = rgb(22, 34, 68);
    }
  } else if (id === 'snowyTaiga') {
    const iceLevel = 10;
    const heights = new Int16Array(WORLD_SIZE * WORLD_SIZE);

    for (let z = -WORLD_HALF; z < WORLD_HALF; z++) {
      for (let x = -WORLD_HALF; x < WORLD_HALF; x++) {
        const dist = Math.hypot(x, z);
        const blend = clamp01((dist - 7) / 13);
        const n = fbm2D(x * 0.042, z * 0.042, 120);
        const mountain =
          Math.pow(clamp01((dist - 22) / 36), 1.3) *
          fbm2D(x * 0.035 + 4, z * 0.035 - 7, 135) *
          22;
        let h = Math.round(11 + (n * 6 - 2.2) * blend + mountain);

        const lakeDist = Math.hypot(x + 12, z + 20);
        if (lakeDist < 8.5) {
          h = Math.min(h, iceLevel - Math.round((8.5 - lakeDist) * 0.4));
        }

        h = Math.max(5, Math.min(34, h));
        heights[(z + WORLD_HALF) * WORLD_SIZE + (x + WORLD_HALF)] = h;
        if (h > maxSolidY) maxSolidY = h;

        for (let y = 0; y <= Math.max(h, iceLevel); y++) {
          if (y <= h) {
            let b = B_STONE;
            if (y === h) {
              b = h >= 24 ? B_SNOW : h >= 19 ? B_STONE : B_SNOW_GRASS;
            } else if (y >= h - 2 && h < 20) {
              b = B_DIRT;
            }
            setVoxel(blocks, x, y, z, b);
          } else if (y <= iceLevel) {
            setVoxel(blocks, x, y, z, y === iceLevel ? B_ICE : B_WATER);
          }
        }
      }
    }

    for (let z = -54; z <= 54; z += 5) {
      for (let x = -54; x <= 54; x += 5) {
        const jx = x + ((hash2D(x, z, 141) * 3) | 0) - 1;
        const jz = z + ((hash2D(x, z, 143) * 3) | 0) - 1;
        const dist = Math.hypot(jx, jz);
        if (dist < 12 || dist > 55) continue;
        const h = heights[(jz + WORLD_HALF) * WORLD_SIZE + (jx + WORLD_HALF)];
        if (h <= iceLevel || h >= 21) continue;
        if (hash2D(jx, jz, 149) > 0.5) {
          const top = placeSpruceTree(blocks, jx, h, jz, true);
          if (top > maxSolidY) maxSolidY = top;
        }
      }
    }

    eyeY = 14.8;
    sunDir = [0.38, 0.36, -0.85];
    ambientR = 238;
    ambientG = 246;
    ambientB = 255;
    fogColor = rgb(214, 234, 252);
  } else if (id === 'netherRealm') {
    hasCeiling = true;
    const lavaLevel = 9;
    maxSolidY = WORLD_HEIGHT - 1;

    for (let z = -WORLD_HALF; z < WORLD_HALF; z++) {
      for (let x = -WORLD_HALF; x < WORLD_HALF; x++) {
        const dist = Math.hypot(x, z);
        const island = clamp01(1 - (dist - 8) / 9) * 5;
        const outerCliffs =
          clamp01((dist - 24) / 18) * fbm2D(x * 0.05, z * 0.05, 501) * 16;
        const floorH = Math.max(
          4,
          Math.min(
            26,
            Math.round(
              7 + island + outerCliffs + (fbm2D(x * 0.08, z * 0.08, 507) - 0.5) * 4
            )
          )
        );

        for (let y = 0; y <= Math.max(floorH, lavaLevel); y++) {
          setVoxel(blocks, x, y, z, y <= floorH ? B_NETHERRACK : B_LAVA);
        }

        const ceilBase = Math.round(
          32 + fbm2D(x * 0.055, z * 0.055, 513) * 8 - clamp01((dist - 34) / 24) * 5
        );
        for (let y = Math.max(24, ceilBase); y < WORLD_HEIGHT; y++) {
          setVoxel(blocks, x, y, z, B_NETHERRACK);
        }

        const gx = Math.floor(x / 6);
        const gz = Math.floor(z / 6);
        if (dist > 7 && dist < 48 && hash2D(gx, gz, 521) > 0.84) {
          const cx = gx * 6 + 3;
          const cz = gz * 6 + 3;
          const dCluster = Math.hypot(x - cx, z - cz);
          if (dCluster < 2.2) {
            const hang = Math.round(2.5 - dCluster + hash2D(x, z, 523) * 1.5);
            for (let dy = 1; dy <= hang; dy++) {
              setVoxel(blocks, x, ceilBase - dy, z, B_GLOWSTONE);
            }
          }
        }
      }
    }

    for (let x = -54; x <= 54; x++) {
      for (let z = -26; z <= -22; z++) {
        setVoxel(blocks, x, 16, z, B_NETHER_BRICK);
        setVoxel(blocks, x, 17, z, B_NETHER_BRICK);
        if (z === -26 || z === -22) {
          setVoxel(blocks, x, 18, z, B_NETHER_BRICK);
          if (Math.abs(x) % 2 === 0) {
            setVoxel(blocks, x, 19, z, B_NETHER_BRICK);
          }
        }
      }
      if ((x + 60) % 12 <= 1) {
        for (let y = 5; y <= 15; y++) {
          setVoxel(blocks, x, y, -25, B_NETHER_BRICK);
          setVoxel(blocks, x, y, -23, B_NETHER_BRICK);
        }
      }
    }

    for (const [lx, lz] of [
      [-18, -34],
      [22, -30],
      [-26, 20],
      [24, 24],
    ] as const) {
      for (let y = lavaLevel; y <= 36; y++) {
        setVoxel(blocks, lx, y, lz, B_LAVA);
      }
    }

    eyeY = 15.6;
    sunDir = null;
    ambientR = 248;
    ambientG = 192;
    ambientB = 176;
    fogColor = rgb(92, 20, 18);
  } else {
    maxSolidY = 36;

    for (let z = -WORLD_HALF; z < WORLD_HALF; z++) {
      for (let x = -WORLD_HALF; x < WORLD_HALF; x++) {
        const angle = Math.atan2(z, x);
        const radius =
          34 + Math.sin(angle * 5) * 4 + fbm2D(x * 0.08, z * 0.08, 601) * 6;
        const dist = Math.hypot(x, z);

        if (dist < radius) {
          const edgeFade = clamp01((radius - dist) / 8);
          const topY = Math.round(
            10 + fbm2D(x * 0.06, z * 0.06, 607) * 2.5 * clamp01((dist - 7) / 10)
          );
          const botY = Math.max(
            2,
            Math.round(topY - 2 - edgeFade * 6 * fbm2D(x * 0.1, z * 0.1, 611))
          );
          for (let y = botY; y <= topY; y++) {
            setVoxel(blocks, x, y, z, B_END_STONE);
          }
        }
      }
    }

    const pillars: readonly [number, number, number, number][] = [
      [-14, -22, 2, 25],
      [15, -24, 2, 29],
      [-25, -8, 1, 22],
      [25, -6, 2, 26],
      [-20, 18, 2, 28],
      [18, 20, 1, 23],
      [0, 26, 2, 31],
    ];
    for (const [px, pz, r, topH] of pillars) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (r === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
          for (let y = 9; y <= topH; y++) {
            setVoxel(blocks, px + dx, y, pz + dz, B_OBSIDIAN);
          }
        }
      }
      setVoxel(blocks, px, topH + 1, pz, B_BEDROCK);
      setVoxel(blocks, px, topH + 2, pz, B_END_CRYSTAL);
    }

    eyeY = 14.6;
    sunDir = [0.25, 0.55, -0.8];
    ambientR = 226;
    ambientG = 214;
    ambientB = 248;
    fogColor = rgb(22, 12, 42);
  }

  // Summarize per-column vertical bounds (32 KB L1-cache acceleration structure)
  const colMaxY = new Uint8Array(WORLD_SIZE * WORLD_SIZE);
  const colCeilMinY = new Uint8Array(WORLD_SIZE * WORLD_SIZE);
  colCeilMinY.fill(WORLD_HEIGHT);

  for (let z = -WORLD_HALF; z < WORLD_HALF; z++) {
    const zOff = (z + WORLD_HALF) << 7;
    for (let x = -WORLD_HALF; x < WORLD_HALF; x++) {
      const cIdx = zOff | (x + WORLD_HALF);
      let topGround = 0;
      const groundSearchTop = hasCeiling ? 23 : WORLD_HEIGHT - 1;
      for (let y = groundSearchTop; y >= 0; y--) {
        if (blocks[(y << 14) | cIdx] !== B_AIR) {
          topGround = y;
          break;
        }
      }
      colMaxY[cIdx] = topGround;

      if (hasCeiling) {
        for (let y = 20; y < WORLD_HEIGHT; y++) {
          if (blocks[(y << 14) | cIdx] !== B_AIR) {
            colCeilMinY[cIdx] = y;
            break;
          }
        }
      }
    }
  }

  // Precompute 2048-sample high-res distant mountain horizon silhouette around 360 deg
  const distantProfile = new Float32Array(2048);
  for (let i = 0; i < 2048; i++) {
    const az = (i / 2048) * Math.PI * 2 - Math.PI;
    const ca = Math.cos(az);
    const sa = Math.sin(az);
    if (id === 'overworldDay') {
      distantProfile[i] = (fbm2D(ca * 2.4, sa * 2.4, 15) - 0.42) * 0.16;
    } else if (id === 'sunsetPlains') {
      distantProfile[i] = (fbm2D(ca * 2.2, sa * 2.2, 45) - 0.45) * 0.14;
    } else if (id === 'starryNight') {
      distantProfile[i] = (fbm2D(ca * 2.5, sa * 2.5, 75) - 0.44) * 0.15;
    } else if (id === 'snowyTaiga') {
      distantProfile[i] = (fbm2D(ca * 3.1, sa * 3.1, 155) - 0.3) * 0.24;
    } else {
      distantProfile[i] = -1;
    }
  }

  const world: VoxelWorld = {
    id,
    blocks,
    colMaxY,
    colCeilMinY,
    shadowCache: new Uint8Array(WORLD_SIZE * WORLD_HEIGHT * WORLD_SIZE),
    distantProfile,
    eyeX: 0.5,
    eyeY,
    eyeZ: 0.5,
    maxSolidY,
    hasCeiling,
    sunDir,
    ambientR,
    ambientG,
    ambientB,
    fogColor,
  };
  cachedWorlds.set(id, world);
  return world;
}

// ============================================================================
// Allocation-Free Sky, Clouds, Celestial Bodies & 3D Voxel DDA Raymarcher
// ============================================================================
let celDu = 99;
let celDv = 99;

function evalSquareCelestial(
  wx: number,
  wy: number,
  wz: number,
  sx: number,
  sy: number,
  sz: number
): boolean {
  const sLen = Math.hypot(sx, sy, sz);
  const fx = sx / sLen;
  const fy = sy / sLen;
  const fz = sz / sLen;

  const dot = wx * fx + wy * fy + wz * fz;
  if (dot <= 0.2) {
    return false;
  }

  const rLen = Math.hypot(fz, fx) || 1;
  const rx = -fz / rLen;
  const rz = fx / rLen;
  const ux = fy * rz;
  const uy = fz * rx - fx * rz;
  const uz = -fy * rx;

  celDu = (wx * rx + wz * rz) / dot;
  celDv = (wx * ux + wy * uy + wz * uz) / dot;
  return true;
}

function hasCloudCell(cx: number, cz: number, seed: number): boolean {
  const gx = Math.floor(cx / 4);
  const gz = Math.floor(cz / 3);
  return valueNoise2D(gx * 0.65, gz * 0.65, seed) > 0.62;
}

function sampleVolumetricCloudPacked(
  baseSky: PackedRgb,
  fogCol: PackedRgb,
  wx: number,
  wy: number,
  wz: number,
  eyeY: number,
  seed: number,
  topCol: PackedRgb,
  sideCol: PackedRgb,
  bottomCol: PackedRgb
): PackedRgb {
  if (wy <= 0.035) return baseSky;
  const tEnter = (30.0 - eyeY) / wy;
  const tExit = (31.35 - eyeY) / wy;
  if (tEnter > 145 || tExit <= 0) return baseSky;

  let t = tEnter > 0.1 ? tEnter : 0.1;
  const rx = wx * t;
  const rz = wz * t;
  let cx = Math.floor(rx);
  let cz = Math.floor(rz);

  if (hasCloudCell(cx, cz, seed)) {
    return lerpPacked(bottomCol, fogCol, clamp01((t - 48) / 92));
  }

  const stepX = wx >= 0 ? 1 : -1;
  const stepZ = wz >= 0 ? 1 : -1;
  const tDeltaX = Math.abs(wx) > 1e-5 ? Math.abs(1 / wx) : 1e6;
  const tDeltaZ = Math.abs(wz) > 1e-5 ? Math.abs(1 / wz) : 1e6;
  let tMaxX =
    Math.abs(wx) > 1e-5 ? t + (wx >= 0 ? cx + 1 - rx : rx - cx) * tDeltaX : 1e6;
  let tMaxZ =
    Math.abs(wz) > 1e-5 ? t + (wz >= 0 ? cz + 1 - rz : rz - cz) * tDeltaZ : 1e6;

  for (let i = 0; i < 4; i++) {
    let hitSideX = false;
    if (tMaxX < tMaxZ) {
      t = tMaxX;
      tMaxX += tDeltaX;
      cx += stepX;
      hitSideX = true;
    } else {
      t = tMaxZ;
      tMaxZ += tDeltaZ;
      cz += stepZ;
    }
    if (t > tExit) break;
    if (hasCloudCell(cx, cz, seed)) {
      const cCol = hitSideX ? sideCol : lerpPacked(topCol, sideCol, 0.5);
      return lerpPacked(cCol, fogCol, clamp01((t - 48) / 92));
    }
  }

  return baseSky;
}

function sampleDistantIndex(wx: number, wz: number): number {
  const az = Math.atan2(wx, -wz);
  return (((az + Math.PI) * (2048 / (Math.PI * 2))) | 0) & 2047;
}

function sampleSkyPacked(
  world: VoxelWorld,
  wx: number,
  wy: number,
  wz: number,
  includeDistantSilhouette: boolean
): PackedRgb {
  const { id, eyeY, fogColor, distantProfile } = world;

  switch (id) {
    case 'overworldDay': {
      const tSky = clamp01((wy + 0.06) / 0.72);
      let sky =
        tSky < 0.4
          ? lerpPacked(fogColor, rgb(118, 174, 255), tSky / 0.4)
          : lerpPacked(rgb(118, 174, 255), rgb(70, 130, 244), (tSky - 0.4) / 0.6);

      if (evalSquareCelestial(wx, wy, wz, -0.44, 0.25, -0.86)) {
        const d = Math.max(Math.abs(celDu), Math.abs(celDv));
        if (d < 0.048) {
          sky = rgb(255, 254, 240);
        } else if (d < 0.068) {
          sky = rgb(254, 232, 110);
        } else if (d < 0.16) {
          const glow = 1 - (d - 0.068) / 0.092;
          sky = lerpPacked(sky, rgb(255, 246, 196), glow * glow * 0.55);
        }
      }

      sky = sampleVolumetricCloudPacked(
        sky,
        fogColor,
        wx,
        wy,
        wz,
        eyeY,
        101,
        rgb(252, 254, 255),
        rgb(226, 238, 254),
        rgb(208, 226, 248)
      );

      if (includeDistantSilhouette && wy < 0.14) {
        if (wy < distantProfile[sampleDistantIndex(wx, wz)]) {
          sky = lerpPacked(rgb(128, 176, 158), fogColor, 0.55);
        }
      }
      return sky;
    }

    case 'sunsetPlains': {
      const tSky = clamp01((wy + 0.05) / 0.72);
      let sky =
        tSky < 0.32
          ? lerpPacked(fogColor, rgb(214, 78, 108), tSky / 0.32)
          : tSky < 0.68
            ? lerpPacked(rgb(214, 78, 108), rgb(98, 52, 126), (tSky - 0.32) / 0.36)
            : lerpPacked(rgb(98, 52, 126), rgb(38, 28, 78), (tSky - 0.68) / 0.32);

      if (evalSquareCelestial(wx, wy, wz, 0.36, 0.12, -0.92)) {
        const d = Math.max(Math.abs(celDu), Math.abs(celDv));
        if (d < 0.056) {
          sky = rgb(255, 251, 208);
        } else if (d < 0.082) {
          sky = rgb(253, 192, 46);
        } else if (d < 0.22) {
          const glow = 1 - (d - 0.082) / 0.138;
          sky = lerpPacked(sky, rgb(251, 128, 36), glow * glow * 0.65);
        }
      }

      sky = sampleVolumetricCloudPacked(
        sky,
        fogColor,
        wx,
        wy,
        wz,
        eyeY,
        203,
        rgb(254, 202, 138),
        rgb(244, 126, 148),
        rgb(176, 84, 124)
      );

      if (includeDistantSilhouette && wy < 0.1) {
        if (wy < distantProfile[sampleDistantIndex(wx, wz)]) {
          sky = lerpPacked(rgb(124, 78, 74), fogColor, 0.5);
        }
      }
      return sky;
    }

    case 'starryNight': {
      const tSky = clamp01((wy + 0.06) / 0.72);
      let sky =
        tSky < 0.45
          ? lerpPacked(fogColor, rgb(13, 21, 46), tSky / 0.45)
          : lerpPacked(rgb(13, 21, 46), rgb(6, 10, 24), (tSky - 0.45) / 0.55);

      if (wy > -0.02) {
        const sx = Math.floor(wx * 220);
        const sy = Math.floor(wy * 220);
        const sz = Math.floor(wz * 220);
        const star = hash2D(sx * 37 + sy, sz * 19 - sy, 307);
        if (star > 0.992) {
          const bright = clamp01((wy + 0.02) * 3.5);
          const tint =
            star > 0.998
              ? rgb(254, 240, 168)
              : star > 0.995
                ? rgb(186, 230, 255)
                : rgb(244, 248, 255);
          sky = lerpPacked(sky, tint, bright);
        }
      }

      if (evalSquareCelestial(wx, wy, wz, -0.4, 0.28, -0.87)) {
        const d = Math.max(Math.abs(celDu), Math.abs(celDv));
        if (d < 0.05) {
          const mu = (((celDu + 0.05) / 0.1) * 8) | 0;
          const mv = (((celDv + 0.05) / 0.1) * 8) | 0;
          const crater =
            hash2D(mu, mv, 317) > 0.72 && mu > 0 && mu < 7 && mv > 0 && mv < 7;
          sky = crater ? rgb(168, 182, 204) : rgb(244, 248, 255);
        } else if (d < 0.14) {
          const glow = 1 - (d - 0.05) / 0.09;
          sky = lerpPacked(sky, rgb(120, 162, 232), glow * glow * 0.38);
        }
      }

      if (includeDistantSilhouette && wy < 0.1) {
        if (wy < distantProfile[sampleDistantIndex(wx, wz)]) {
          sky = rgb(16, 26, 48);
        }
      }
      return sky;
    }

    case 'snowyTaiga': {
      const tSky = clamp01((wy + 0.06) / 0.72);
      let sky =
        tSky < 0.45
          ? lerpPacked(fogColor, rgb(158, 198, 242), tSky / 0.45)
          : lerpPacked(rgb(158, 198, 242), rgb(108, 158, 224), (tSky - 0.45) / 0.55);

      if (evalSquareCelestial(wx, wy, wz, 0.38, 0.26, -0.88)) {
        const d = Math.max(Math.abs(celDu), Math.abs(celDv));
        if (d < 0.046) {
          sky = rgb(255, 255, 248);
        } else if (d < 0.12) {
          const glow = 1 - (d - 0.046) / 0.074;
          sky = lerpPacked(sky, rgb(240, 249, 255), glow * glow * 0.55);
        }
      }

      sky = sampleVolumetricCloudPacked(
        sky,
        fogColor,
        wx,
        wy,
        wz,
        eyeY,
        401,
        rgb(252, 254, 255),
        rgb(228, 239, 250),
        rgb(206, 222, 240)
      );

      if (includeDistantSilhouette && wy < 0.2) {
        const peak = distantProfile[sampleDistantIndex(wx, wz)];
        if (wy < peak) {
          sky = wy > peak - 0.045 ? rgb(238, 245, 252) : rgb(156, 178, 206);
        }
      }
      return sky;
    }

    case 'netherRealm': {
      const glowBand = clamp01(1 - Math.abs(wy + 0.04) * 2.8);
      return lerpPacked(rgb(52, 11, 11), rgb(116, 28, 22), glowBand);
    }

    case 'endVoid': {
      const tSky = clamp01(Math.abs(wy) * 1.4);
      let sky = lerpPacked(rgb(26, 14, 48), rgb(8, 4, 18), tSky);
      const sx = Math.floor(wx * 180);
      const sy = Math.floor(wy * 180);
      const sz = Math.floor(wz * 180);
      const speck = hash2D(sx * 29 + sy, sz * 23 - sy, 601);
      if (speck > 0.989) {
        sky = speck > 0.996 ? rgb(216, 164, 255) : rgb(118, 48, 182);
      }
      return sky;
    }
  }
}

function isInShadow(
  blocks: Uint8Array,
  ox: number,
  oy: number,
  oz: number,
  sunDir: readonly [number, number, number]
): boolean {
  const sx = sunDir[0];
  const sy = sunDir[1];
  const sz = sunDir[2];
  let x = Math.floor(ox);
  let y = Math.floor(oy);
  let z = Math.floor(oz);

  const stepX = sx >= 0 ? 1 : -1;
  const stepY = sy >= 0 ? 1 : -1;
  const stepZ = sz >= 0 ? 1 : -1;

  const tDeltaX = Math.abs(sx) > 1e-5 ? Math.abs(1 / sx) : 1e6;
  const tDeltaY = Math.abs(sy) > 1e-5 ? Math.abs(1 / sy) : 1e6;
  const tDeltaZ = Math.abs(sz) > 1e-5 ? Math.abs(1 / sz) : 1e6;

  let tMaxX = Math.abs(sx) > 1e-5 ? (sx >= 0 ? x + 1 - ox : ox - x) * tDeltaX : 1e6;
  let tMaxY = Math.abs(sy) > 1e-5 ? (sy >= 0 ? y + 1 - oy : oy - y) * tDeltaY : 1e6;
  let tMaxZ = Math.abs(sz) > 1e-5 ? (sz >= 0 ? z + 1 - oz : oz - z) * tDeltaZ : 1e6;

  for (let i = 0; i < 14; i++) {
    if (tMaxX < tMaxY) {
      if (tMaxX < tMaxZ) {
        tMaxX += tDeltaX;
        x += stepX;
      } else {
        tMaxZ += tDeltaZ;
        z += stepZ;
      }
    } else if (tMaxY < tMaxZ) {
      tMaxY += tDeltaY;
      y += stepY;
    } else {
      tMaxZ += tDeltaZ;
      z += stepZ;
    }
    if (y > 36) return false;
    const b = getVoxel(blocks, x, y, z);
    if (b !== B_AIR && b !== B_WATER && !isEmissiveBlock(b)) {
      return true;
    }
  }
  return false;
}

function renderWorldRayPacked(
  world: VoxelWorld,
  atlas: Uint32Array,
  wx: number,
  wy: number,
  wz: number
): PackedRgb {
  const maxDist = 58;
  const { blocks, colMaxY, colCeilMinY, shadowCache, eyeX, eyeY, eyeZ } = world;

  if (!world.hasCeiling && (wy > 0.44 || (wy > 0 && eyeY + wy * 6 > world.maxSolidY + 1))) {
    return sampleSkyPacked(world, wx, wy, wz, false);
  }

  // Advance ray past empty near-camera air slab when looking steeply up in Nether or down onto floor
  let startT = 0;
  if (world.hasCeiling && wy > 0.32 && eyeY < 23.5) {
    startT = (23.5 - eyeY) / wy;
  } else if (wy < -0.38 && eyeY > 12.2) {
    startT = Math.min(3.5, (eyeY - 12.2) / -wy);
  }

  const startX = eyeX + wx * startT;
  const startY = eyeY + wy * startT;
  const startZ = eyeZ + wz * startT;

  let vx = Math.floor(startX);
  let vy = Math.floor(startY);
  let vz = Math.floor(startZ);

  const stepX = wx >= 0 ? 1 : -1;
  const stepY = wy >= 0 ? 1 : -1;
  const stepZ = wz >= 0 ? 1 : -1;

  const tDeltaX = Math.abs(wx) > 1e-6 ? Math.abs(1 / wx) : 1e9;
  const tDeltaY = Math.abs(wy) > 1e-6 ? Math.abs(1 / wy) : 1e9;
  const tDeltaZ = Math.abs(wz) > 1e-6 ? Math.abs(1 / wz) : 1e9;

  let tMaxX =
    startT +
    (Math.abs(wx) > 1e-6 ? (wx >= 0 ? vx + 1 - startX : startX - vx) * tDeltaX : 1e9);
  let tMaxY =
    startT +
    (Math.abs(wy) > 1e-6 ? (wy >= 0 ? vy + 1 - startY : startY - vy) * tDeltaY : 1e9);
  let tMaxZ =
    startT +
    (Math.abs(wz) > 1e-6 ? (wz >= 0 ? vz + 1 - startZ : startZ - vz) * tDeltaZ : 1e9);

  let t = startT;
  let hitAxis = 1;
  let hitBlock = B_AIR;

  for (let step = 0; step < 92; step++) {
    if (tMaxX < tMaxY) {
      if (tMaxX < tMaxZ) {
        t = tMaxX;
        tMaxX += tDeltaX;
        vx += stepX;
        hitAxis = 0;
      } else {
        t = tMaxZ;
        tMaxZ += tDeltaZ;
        vz += stepZ;
        hitAxis = 2;
      }
    } else if (tMaxY < tMaxZ) {
      t = tMaxY;
      tMaxY += tDeltaY;
      vy += stepY;
      hitAxis = 1;
    } else {
      t = tMaxZ;
      tMaxZ += tDeltaZ;
      vz += stepZ;
      hitAxis = 2;
    }

    if (t > maxDist || vy < 0) break;
    if (!world.hasCeiling && wy > 0 && vy > world.maxSolidY) break;
    if (((vx + WORLD_HALF) | (vz + WORLD_HALF)) & ~127) {
      break;
    }

    if (vy < WORLD_HEIGHT) {
      const cIdx = ((vz + WORLD_HALF) << 7) | (vx + WORLD_HALF);
      if (vy <= colMaxY[cIdx] || vy >= colCeilMinY[cIdx]) {
        const b = blocks[(vy << 14) | cIdx];
        if (b !== B_AIR) {
          hitBlock = b;
          break;
        }
      }
    }
  }

  if (hitBlock === B_AIR) {
    return sampleSkyPacked(world, wx, wy, wz, true);
  }

  const hx = eyeX + wx * t;
  const hy = eyeY + wy * t;
  const hz = eyeZ + wz * t;
  const fx = hx - Math.floor(hx);
  const fy = hy - Math.floor(hy);
  const fz = hz - Math.floor(hz);

  let faceGroup: 0 | 1 | 2 = 1;
  let u = 0;
  let v = 0;
  let dirShade = 0.8;

  if (hitAxis === 1) {
    const isTop = stepY < 0;
    faceGroup = isTop ? 0 : 2;
    u = (fx * 16) & 15;
    v = (fz * 16) & 15;
    dirShade = isTop ? 1.0 : 0.54;
  } else if (hitAxis === 0) {
    faceGroup = 1;
    u = (fz * 16) & 15;
    v = (15 - ((fy * 16) | 0)) & 15;
    dirShade = stepX > 0 ? 0.72 : 0.66;
  } else {
    faceGroup = 1;
    u = (fx * 16) & 15;
    v = (15 - ((fy * 16) | 0)) & 15;
    dirShade = stepZ > 0 ? 0.86 : 0.78;
  }

  let col = atlas[(hitBlock * 3 + faceGroup) * 256 + (v << 4) + u];

  if (!isEmissiveBlock(hitBlock)) {
    let ao = 1.0;
    if (hitAxis === 1 && stepY < 0) {
      if (fx < 0.22 && getVoxel(blocks, vx - 1, vy + 1, vz) !== B_AIR) {
        ao *= 0.8 + fx * 0.9;
      } else if (fx > 0.78 && getVoxel(blocks, vx + 1, vy + 1, vz) !== B_AIR) {
        ao *= 0.8 + (1 - fx) * 0.9;
      }
      if (fz < 0.22 && getVoxel(blocks, vx, vy + 1, vz - 1) !== B_AIR) {
        ao *= 0.8 + fz * 0.9;
      } else if (fz > 0.78 && getVoxel(blocks, vx, vy + 1, vz + 1) !== B_AIR) {
        ao *= 0.8 + (1 - fz) * 0.9;
      }
    }

    let shadowMul = 1.0;
    if (world.sunDir && hitBlock !== B_WATER && t < 44) {
      const nx = hitAxis === 0 ? -stepX : 0;
      const ny = hitAxis === 1 ? -stepY : 0;
      const nz = hitAxis === 2 ? -stepZ : 0;
      const ndotl = nx * world.sunDir[0] + ny * world.sunDir[1] + nz * world.sunDir[2];
      if (ndotl <= 0.02) {
        shadowMul = 0.82;
      } else {
        const adjX = vx + nx;
        const adjY = vy + ny;
        const adjZ = vz + nz;
        if (
          (((adjX + WORLD_HALF) | (adjZ + WORLD_HALF)) & ~127) === 0 &&
          adjY >= 0 &&
          adjY < WORLD_HEIGHT
        ) {
          const sIdx = (adjY << 14) | ((adjZ + WORLD_HALF) << 7) | (adjX + WORLD_HALF);
          let cached = shadowCache[sIdx];
          if (cached === 0) {
            cached = isInShadow(
              blocks,
              adjX + 0.5,
              adjY + 0.5,
              adjZ + 0.5,
              world.sunDir
            )
              ? 2
              : 1;
            shadowCache[sIdx] = cached;
          }
          if (cached === 2) {
            shadowMul = 0.76;
          }
        }
      }
    }

    const light = dirShade * ao * shadowMul;
    const r = Math.min(255, ((((col >>> 16) & 255) * light * world.ambientR) / 255 + 0.5) | 0);
    const g = Math.min(255, ((((col >>> 8) & 255) * light * world.ambientG) / 255 + 0.5) | 0);
    const b = Math.min(255, (((col & 255) * light * world.ambientB) / 255 + 0.5) | 0);
    col = (r << 16) | (g << 8) | b;

    if (hitBlock === B_WATER) {
      const fresnel = clamp01(1 - Math.abs(wy) * 2.1) * 0.42;
      const sky = sampleSkyPacked(world, wx, Math.abs(wy), wz, false);
      col = lerpPacked(col, sky, fresnel);
    }
  }

  if (t > 24) {
    const uFog = clamp01((t - 24) / (maxDist - 24));
    col = lerpPacked(col, world.fogColor, uFog * Math.sqrt(uFog));
  }
  return col;
}

/**
 * Converts a Three.js `CubeTexture` face index (`0..5` = `[px, nx, py, ny, pz, nz]`)
 * and texel coordinate `(col, row)` into the exact normalized 3D world ray `(wx, wy, wz)`
 * sampled by Three.js's `BackgroundCubeMaterial` (`flipEnvMap = -1`).
 */
export function cubeFaceTexelToWorldRay(
  faceIndex: number,
  col: number,
  row: number,
  size: number
): [number, number, number] {
  const sc = ((col + 0.5) / size) * 2 - 1;
  const tc = ((row + 0.5) / size) * 2 - 1;

  let rx = 0;
  let ry = 0;
  let rz = 0;

  switch (faceIndex) {
    case 0:
      rx = 1;
      ry = -tc;
      rz = -sc;
      break;
    case 1:
      rx = -1;
      ry = -tc;
      rz = sc;
      break;
    case 2:
      rx = sc;
      ry = 1;
      rz = tc;
      break;
    case 3:
      rx = sc;
      ry = -1;
      rz = -tc;
      break;
    case 4:
      rx = sc;
      ry = -tc;
      rz = 1;
      break;
    default:
      rx = -sc;
      ry = -tc;
      rz = -1;
      break;
  }

  const invLen = 1 / Math.hypot(rx, ry, rz);
  return [-rx * invLen, ry * invLen, rz * invLen];
}

/**
 * Generates all 6 high-resolution RGBA cubemap faces (`[px, nx, py, ny, pz, nz]`) by
 * 3D DDA raycasting through a procedural voxel Minecraft world with 16x16 block textures.
 */
export function generateCubemapFacesRgba(
  id: ActiveWorldBackgroundId,
  size = DEFAULT_CUBEMAP_FACE_SIZE
): [
  Uint8ClampedArray,
  Uint8ClampedArray,
  Uint8ClampedArray,
  Uint8ClampedArray,
  Uint8ClampedArray,
  Uint8ClampedArray,
] {
  const atlas = getBlockAtlas();
  const world = buildVoxelWorld(id);
  const invSize = 2 / size;
  const faces: Uint8ClampedArray[] = [];

  for (let f = 0; f < 6; f++) {
    const buf = new Uint8ClampedArray(size * size * 4);
    let offset = 0;
    for (let row = 0; row < size; row++) {
      const tc = (row + 0.5) * invSize - 1;
      for (let col = 0; col < size; col++) {
        const sc = (col + 0.5) * invSize - 1;
        let rx = 0;
        let ry = 0;
        let rz = 0;
        if (f === 0) {
          rx = 1;
          ry = -tc;
          rz = -sc;
        } else if (f === 1) {
          rx = -1;
          ry = -tc;
          rz = sc;
        } else if (f === 2) {
          rx = sc;
          ry = 1;
          rz = tc;
        } else if (f === 3) {
          rx = sc;
          ry = -1;
          rz = -tc;
        } else if (f === 4) {
          rx = sc;
          ry = -tc;
          rz = 1;
        } else {
          rx = -sc;
          ry = -tc;
          rz = -1;
        }

        const invLen = 1 / Math.sqrt(rx * rx + ry * ry + rz * rz);
        const packed = renderWorldRayPacked(
          world,
          atlas,
          -rx * invLen,
          ry * invLen,
          rz * invLen
        );
        buf[offset] = (packed >>> 16) & 255;
        buf[offset + 1] = (packed >>> 8) & 255;
        buf[offset + 2] = packed & 255;
        buf[offset + 3] = 255;
        offset += 4;
      }
    }
    faces.push(buf);
  }

  return faces as [
    Uint8ClampedArray,
    Uint8ClampedArray,
    Uint8ClampedArray,
    Uint8ClampedArray,
    Uint8ClampedArray,
    Uint8ClampedArray,
  ];
}

/**
 * Generates a crisp high-resolution RGBA preview thumbnail for any stage background preset.
 */
export function generateBackgroundThumbRgba(
  id: StageBackgroundId,
  width = 96,
  height = 68
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);

  if (id === 'none') {
    const gridStart = Math.floor(height * 0.62);
    for (let y = 0; y < height; y++) {
      const vNorm = y / Math.max(1, height - 1);
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const uNorm = x / Math.max(1, width - 1);
        const radial = clamp01(
          1 - Math.hypot((uNorm - 0.5) * 1.4, (vNorm - 0.42) * 1.4)
        );
        let packed = lerpPacked(rgb(20, 24, 36), rgb(38, 49, 79), radial);
        if (y >= gridStart) {
          const gy = y - gridStart;
          if (gy % 6 === 0 || x % 8 === 0) {
            packed = lerpPacked(packed, rgb(56, 189, 248), 0.55);
          }
        }
        out[idx] = (packed >>> 16) & 255;
        out[idx + 1] = (packed >>> 8) & 255;
        out[idx + 2] = packed & 255;
        out[idx + 3] = 255;
      }
    }
    return out;
  }

  const atlas = getBlockAtlas();
  const world = buildVoxelWorld(id);

  for (let y = 0; y < height; y++) {
    const wy = 0.36 - (y / Math.max(1, height - 1)) * 0.68;
    for (let x = 0; x < width; x++) {
      const wx = ((x / Math.max(1, width - 1)) * 2 - 1) * 0.68;
      const wz = -0.88;
      const invLen = 1 / Math.sqrt(wx * wx + wy * wy + wz * wz);
      const packed = renderWorldRayPacked(
        world,
        atlas,
        wx * invLen,
        wy * invLen,
        wz * invLen
      );
      const idx = (y * width + x) * 4;
      out[idx] = (packed >>> 16) & 255;
      out[idx + 1] = (packed >>> 8) & 255;
      out[idx + 2] = packed & 255;
      out[idx + 3] = 255;
    }
  }
  return out;
}
