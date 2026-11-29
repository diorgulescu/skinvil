// SPDX-License-Identifier: GPL-3.0-only
import {
  getSkinPartsSpec,
  type CubeFacesUV,
  type FaceName,
  type LayerKind,
  type ModelType,
  type PixelRect,
} from './uvMap';
import {
  generateBackgroundThumbRgba,
  type ActiveWorldBackgroundId,
} from './voxelBackgrounds';

export type AvatarStyleId = 'bust3d' | 'head3d' | 'face2d' | 'totem2d';

export type AvatarShapeId = 'square' | 'rounded' | 'circle';

export type AvatarSize = 256 | 512 | 1024;

export type AvatarBurstId =
  | 'burstCyan'
  | 'burstGold'
  | 'burstEmerald'
  | 'burstPurple'
  | 'burstCoral';

export type AvatarBackgroundId =
  | 'transparent'
  | AvatarBurstId
  | ActiveWorldBackgroundId;

export interface AvatarRenderOptions {
  skinData: Uint8ClampedArray;
  skinWidth?: number;
  skinHeight?: number;
  model: ModelType;
  style: AvatarStyleId;
  background: AvatarBackgroundId;
  shape: AvatarShapeId;
  size: number;
}

export const AVATAR_STYLES: readonly AvatarStyleId[] = [
  'bust3d',
  'head3d',
  'face2d',
  'totem2d',
];

export const AVATAR_SHAPES: readonly AvatarShapeId[] = [
  'square',
  'rounded',
  'circle',
];

export const AVATAR_SIZES: readonly AvatarSize[] = [256, 512, 1024];

export const AVATAR_BACKGROUNDS: readonly AvatarBackgroundId[] = [
  'transparent',
  'burstCyan',
  'burstGold',
  'burstEmerald',
  'burstPurple',
  'burstCoral',
  'overworldDay',
  'sunsetPlains',
  'starryNight',
  'snowyTaiga',
  'netherRealm',
  'endVoid',
];

interface BurstTheme {
  inner: readonly [number, number, number];
  outer: readonly [number, number, number];
  ray: readonly [number, number, number];
  ring: readonly [number, number, number];
}

const BURST_THEMES: Record<AvatarBurstId, BurstTheme> = {
  burstCyan: {
    inner: [56, 189, 248],
    outer: [15, 36, 84],
    ray: [125, 211, 252],
    ring: [186, 230, 253],
  },
  burstGold: {
    inner: [251, 191, 36],
    outer: [120, 42, 15],
    ray: [253, 224, 71],
    ring: [254, 240, 138],
  },
  burstEmerald: {
    inner: [52, 211, 153],
    outer: [13, 62, 52],
    ray: [110, 231, 183],
    ring: [167, 243, 208],
  },
  burstPurple: {
    inner: [192, 132, 252],
    outer: [46, 16, 88],
    ray: [232, 121, 249],
    ring: [245, 208, 254],
  },
  burstCoral: {
    inner: [251, 113, 133],
    outer: [88, 20, 44],
    ray: [253, 164, 116],
    ring: [254, 205, 211],
  },
};

function isBurstId(bg: AvatarBackgroundId): bg is AvatarBurstId {
  return bg in BURST_THEMES;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function sampleSkinTexel(
  skinData: Uint8ClampedArray,
  texW: number,
  px64: number,
  py64: number
): [number, number, number, number] {
  const scale = texW === 128 ? 2 : 1;
  const x = Math.max(0, Math.min(texW - 1, Math.floor(px64 * scale)));
  const y = Math.max(0, Math.min(texW - 1, Math.floor(py64 * scale)));
  const idx = (y * texW + x) * 4;
  return [skinData[idx], skinData[idx + 1], skinData[idx + 2], skinData[idx + 3]];
}

// ============================================================================
// Oriented 3D Voxel Box Setup & Exact UV Raytracer (for bust3d & head3d)
// ============================================================================
interface OrientedBox {
  layer: LayerKind;
  hx: number;
  hy: number;
  hz: number;
  cx: number;
  cy: number;
  cz: number;
  // Orthonormal basis rows (world -> local): local = R^T * (world - center)
  r00: number;
  r01: number;
  r02: number;
  r10: number;
  r11: number;
  r12: number;
  r20: number;
  r21: number;
  r22: number;
  faces: CubeFacesUV;
}

type Mat3 = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

function eulerXYZToMat3(rx: number, ry: number, rz: number): Mat3 {
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);

  // R = Rx * Ry * Rz (matches Three.js default Euler 'XYZ' rotation order)
  return [
    cy * cz,
    -cy * sz,
    sy,
    sx * sy * cz + cx * sz,
    -sx * sy * sz + cx * cz,
    -sx * cy,
    -cx * sy * cz + sx * sz,
    cx * sy * sz + sx * cz,
    cx * cy,
  ];
}

function mulMat3(a: Mat3, b: Mat3): Mat3 {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
    a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
    a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
    a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
    a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
    a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
    a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
}

function makeJointPartBoxes(
  specs: ReturnType<typeof getSkinPartsSpec>,
  baseId: 'head' | 'torso' | 'rightArm' | 'leftArm',
  outerId: 'hat' | 'jacket' | 'rightSleeve' | 'leftSleeve',
  pivot: readonly [number, number, number],
  localOffset: readonly [number, number, number],
  yawY: number,
  pitchX: number,
  rollZ: number
): OrientedBox[] {
  const m = mulMat3(
    eulerXYZToMat3(0, yawY, 0),
    eulerXYZToMat3(pitchX, 0, rollZ)
  );
  const [ox, oy, oz] = localOffset;
  const cx = pivot[0] + m[0] * ox + m[1] * oy + m[2] * oz;
  const cy = pivot[1] + m[3] * ox + m[4] * oy + m[5] * oz;
  const cz = pivot[2] + m[6] * ox + m[7] * oy + m[8] * oz;

  // World -> local is M^T: row 0 = col 0 of M, row 1 = col 1 of M, row 2 = col 2 of M
  const makeOne = (partSpec: (typeof specs)[typeof baseId]): OrientedBox => {
    const s = partSpec.scale;
    return {
      layer: partSpec.layer,
      hx: (partSpec.size[0] * s) * 0.5,
      hy: (partSpec.size[1] * s) * 0.5,
      hz: (partSpec.size[2] * s) * 0.5,
      cx,
      cy,
      cz,
      r00: m[0],
      r01: m[3],
      r02: m[6],
      r10: m[1],
      r11: m[4],
      r12: m[7],
      r20: m[2],
      r21: m[5],
      r22: m[8],
      faces: partSpec.faces,
    };
  };

  return [makeOne(specs[baseId]), makeOne(specs[outerId])];
}

function sampleBoxFaceTexel(
  box: OrientedBox,
  face: FaceName,
  lx: number,
  ly: number,
  lz: number,
  skinData: Uint8ClampedArray,
  texW: number
): [number, number, number, number] {
  const fx = clamp01((lx + box.hx) / (2 * box.hx));
  const fy = clamp01((ly + box.hy) / (2 * box.hy));
  const fz = clamp01((lz + box.hz) / (2 * box.hz));

  let uNorm = 0;
  let vNorm = 0;
  switch (face) {
    case 'right': // -X
      uNorm = fz;
      vNorm = 1 - fy;
      break;
    case 'left': // +X
      uNorm = 1 - fz;
      vNorm = 1 - fy;
      break;
    case 'top': // +Y
      uNorm = fx;
      vNorm = fz;
      break;
    case 'bottom': // -Y
      uNorm = fx;
      vNorm = fz;
      break;
    case 'front': // +Z
      uNorm = fx;
      vNorm = 1 - fy;
      break;
    case 'back': // -Z
      uNorm = 1 - fx;
      vNorm = 1 - fy;
      break;
  }

  const rect: PixelRect = box.faces[face];
  const [rx, ry, rw, rh] = rect;
  const px64 = rx + Math.min(rw - 0.001, Math.max(0, uNorm * rw));
  const py64 = ry + Math.min(rh - 0.001, Math.max(0, vNorm * rh));
  return sampleSkinTexel(skinData, texW, px64, py64);
}

interface BoxHit {
  t: number;
  r: number;
  g: number;
  b: number;
  wx: number;
  wy: number;
  wz: number;
  wnx: number;
  wny: number;
  wnz: number;
}

function traceBoxes(
  boxes: readonly OrientedBox[],
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  skinData: Uint8ClampedArray,
  texW: number
): BoxHit | null {
  let bestHit: BoxHit | null = null;

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const relX = ox - b.cx;
    const relY = oy - b.cy;
    const relZ = oz - b.cz;

    const lox = b.r00 * relX + b.r01 * relY + b.r02 * relZ;
    const loy = b.r10 * relX + b.r11 * relY + b.r12 * relZ;
    const loz = b.r20 * relX + b.r21 * relY + b.r22 * relZ;

    const ldx = b.r00 * dx + b.r01 * dy + b.r02 * dz;
    const ldy = b.r10 * dx + b.r11 * dy + b.r12 * dz;
    const ldz = b.r20 * dx + b.r21 * dy + b.r22 * dz;

    let tMin = -1e9;
    let tMax = 1e9;
    let nearFace: FaceName = 'front';
    let farFace: FaceName = 'back';

    // X slab
    if (Math.abs(ldx) < 1e-7) {
      if (lox < -b.hx || lox > b.hx) continue;
    } else {
      const inv = 1 / ldx;
      let t1 = (-b.hx - lox) * inv;
      let t2 = (b.hx - lox) * inv;
      let f1: FaceName = 'right';
      let f2: FaceName = 'left';
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        f1 = 'left';
        f2 = 'right';
      }
      if (t1 > tMin) {
        tMin = t1;
        nearFace = f1;
      }
      if (t2 < tMax) {
        tMax = t2;
        farFace = f2;
      }
      if (tMin > tMax) continue;
    }

    // Y slab
    if (Math.abs(ldy) < 1e-7) {
      if (loy < -b.hy || loy > b.hy) continue;
    } else {
      const inv = 1 / ldy;
      let t1 = (-b.hy - loy) * inv;
      let t2 = (b.hy - loy) * inv;
      let f1: FaceName = 'bottom';
      let f2: FaceName = 'top';
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        f1 = 'top';
        f2 = 'bottom';
      }
      if (t1 > tMin) {
        tMin = t1;
        nearFace = f1;
      }
      if (t2 < tMax) {
        tMax = t2;
        farFace = f2;
      }
      if (tMin > tMax) continue;
    }

    // Z slab
    if (Math.abs(ldz) < 1e-7) {
      if (loz < -b.hz || loz > b.hz) continue;
    } else {
      const inv = 1 / ldz;
      let t1 = (-b.hz - loz) * inv;
      let t2 = (b.hz - loz) * inv;
      let f1: FaceName = 'back';
      let f2: FaceName = 'front';
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        f1 = 'front';
        f2 = 'back';
      }
      if (t1 > tMin) {
        tMin = t1;
        nearFace = f1;
      }
      if (t2 < tMax) {
        tMax = t2;
        farFace = f2;
      }
      if (tMin > tMax) continue;
    }

    if (tMax <= 0.01) continue;

    // Test front entry hit first
    const candidates: Array<{ t: number; face: FaceName; invertNormal: boolean }> = [];
    if (tMin > 0.01 && (!bestHit || tMin < bestHit.t)) {
      candidates.push({ t: tMin, face: nearFace, invertNormal: false });
    }
    // Outer layers are DoubleSide (matching SkinStage3D outerMaterial) so inner hat brims render!
    if (b.layer === 'outer' && tMax > 0.01 && (!bestHit || tMax < bestHit.t)) {
      candidates.push({ t: tMax, face: farFace, invertNormal: true });
    }

    for (const cand of candidates) {
      if (bestHit && cand.t >= bestHit.t) continue;
      const lx = lox + ldx * cand.t;
      const ly = loy + ldy * cand.t;
      const lz = loz + ldz * cand.t;
      const [tr, tg, tb, ta] = sampleBoxFaceTexel(
        b,
        cand.face,
        lx,
        ly,
        lz,
        skinData,
        texW
      );
      if (ta < 128) continue;

      let lnx = 0;
      let lny = 0;
      let lnz = 0;
      if (cand.face === 'right') lnx = -1;
      else if (cand.face === 'left') lnx = 1;
      else if (cand.face === 'top') lny = 1;
      else if (cand.face === 'bottom') lny = -1;
      else if (cand.face === 'front') lnz = 1;
      else lnz = -1;

      if (cand.invertNormal) {
        lnx = -lnx;
        lny = -lny;
        lnz = -lnz;
      }

      // Local -> world is M = (R_worldToLocal)^T
      const wnx = b.r00 * lnx + b.r10 * lny + b.r20 * lnz;
      const wny = b.r01 * lnx + b.r11 * lny + b.r21 * lnz;
      const wnz = b.r02 * lnx + b.r12 * lny + b.r22 * lnz;

      bestHit = {
        t: cand.t,
        r: tr,
        g: tg,
        b: tb,
        wx: ox + dx * cand.t,
        wy: oy + dy * cand.t,
        wz: oz + dz * cand.t,
        wnx,
        wny,
        wnz,
      };
      break;
    }
  }

  return bestHit;
}

function hasAnyOccluder(
  boxes: readonly OrientedBox[],
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  skinData: Uint8ClampedArray,
  texW: number
): boolean {
  const hit = traceBoxes(boxes, ox, oy, oz, dx, dy, dz, skinData, texW);
  return hit !== null && hit.t < 18;
}

// ============================================================================
// Background & Shape Mask Generators
// ============================================================================
export function renderAvatarBackgroundRgba(
  background: AvatarBackgroundId,
  size: number
): Uint8ClampedArray {
  if (background === 'transparent') {
    return new Uint8ClampedArray(size * size * 4);
  }

  if (isBurstId(background)) {
    const theme = BURST_THEMES[background];
    const out = new Uint8ClampedArray(size * size * 4);
    const half = size * 0.5;
    const rays = 16;

    for (let y = 0; y < size; y++) {
      const dy = (y + 0.5 - half) / half;
      for (let x = 0; x < size; x++) {
        const dx = (x + 0.5 - half) / half;
        const dist = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);
        const sector = Math.sin(angle * rays) > 0 ? 1 : 0;
        const radial = clamp01(dist * 0.88);

        let r = theme.inner[0] + (theme.outer[0] - theme.inner[0]) * radial;
        let g = theme.inner[1] + (theme.outer[1] - theme.inner[1]) * radial;
        let b = theme.inner[2] + (theme.outer[2] - theme.inner[2]) * radial;

        if (sector === 1) {
          const rayStrength = (1 - radial * 0.72) * 0.16;
          r += (theme.ray[0] - r) * rayStrength;
          g += (theme.ray[1] - g) * rayStrength;
          b += (theme.ray[2] - b) * rayStrength;
        }

        // Subtle vignette near corners for extra character contrast
        const vig = clamp01((dist - 0.72) * 0.55);
        r *= 1 - vig * 0.35;
        g *= 1 - vig * 0.35;
        b *= 1 - vig * 0.35;

        const idx = (y * size + x) * 4;
        out[idx] = Math.min(255, Math.max(0, Math.round(r)));
        out[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
        out[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
        out[idx + 3] = 255;
      }
    }
    return out;
  }

  return generateBackgroundThumbRgba(background, size, size);
}

// ============================================================================
// Style Renderers (Foreground RGBA Layer)
// ============================================================================
function render3DCharacterLayer(
  style: 'bust3d' | 'head3d',
  model: ModelType,
  skinData: Uint8ClampedArray,
  texW: number,
  size: number
): Uint8ClampedArray {
  const specs = getSkinPartsSpec(model);
  const out = new Uint8ClampedArray(size * size * 4);

  let boxes: OrientedBox[];
  let camPos: readonly [number, number, number];
  let camTarget: readonly [number, number, number];
  let fovDeg: number;

  if (style === 'head3d') {
    boxes = makeJointPartBoxes(
      specs,
      'head',
      'hat',
      [0, 0, 0],
      [0, 0, 0],
      -0.48,
      0.06,
      0
    );
    camPos = [0, 3.3, 19.2];
    camTarget = [0, -0.1, 0];
    fovDeg = 35;
  } else {
    const armX = model === 'slim' ? 5.5 : 6.0;
    const bodyYaw = -0.36;
    const cosY = Math.cos(bodyYaw);
    const sinY = Math.sin(bodyYaw);
    boxes = [
      ...makeJointPartBoxes(
        specs,
        'head',
        'hat',
        [0, 24, 0],
        [0, 4, 0],
        -0.2,
        0.05,
        -0.02
      ),
      ...makeJointPartBoxes(
        specs,
        'torso',
        'jacket',
        [0, 24, 0],
        [0, -6, 0],
        bodyYaw,
        0,
        0
      ),
      ...makeJointPartBoxes(
        specs,
        'rightArm',
        'rightSleeve',
        [-armX * cosY, 22, armX * sinY],
        [0, -4, 0],
        bodyYaw,
        -0.38,
        -0.12
      ),
      ...makeJointPartBoxes(
        specs,
        'leftArm',
        'leftSleeve',
        [armX * cosY, 22, -armX * sinY],
        [0, -4, 0],
        bodyYaw,
        0.28,
        0.14
      ),
    ];
    camPos = [1.8, 25.0, 29.5];
    camTarget = [0, 22.2, 0];
    fovDeg = 37;
  }

  // Camera orthonormal basis
  let fwx = camTarget[0] - camPos[0];
  let fwy = camTarget[1] - camPos[1];
  let fwz = camTarget[2] - camPos[2];
  const fLen = Math.hypot(fwx, fwy, fwz);
  fwx /= fLen;
  fwy /= fLen;
  fwz /= fLen;

  // right = normalize(cross(forward, up=[0,1,0])) = normalize([-fwz, 0, fwx])?
  // cross(f, [0,1,0]) = (fy*0 - fz*1, fz*0 - fx*0, fx*1 - fy*0) = (-fz, 0, fx)
  let rwx = -fwz;
  let rwz = fwx;
  const rLen = Math.hypot(rwx, rwz) || 1;
  rwx /= rLen;
  rwz /= rLen;

  // up = cross(right, forward)
  const uwx = -rwz * fwy;
  const uwy = rwz * fwx - rwx * fwz;
  const uwz = rwx * fwy;

  const halfTan = Math.tan((fovDeg * Math.PI) / 360);

  // Key light direction (upper front-left)
  const lx = -0.44;
  const ly = 0.68;
  const lz = 0.58;
  const lLen = Math.hypot(lx, ly, lz);
  const keyX = lx / lLen;
  const keyY = ly / lLen;
  const keyZ = lz / lLen;

  // 2x2 rotated-grid supersampling for crisp anti-aliased 3D silhouette edges
  const subOffsets: readonly [number, number][] = [
    [0.125, 0.375],
    [0.625, 0.125],
    [0.375, 0.875],
    [0.875, 0.625],
  ];

  const invSize = 1 / size;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let hitCount = 0;

      for (let s = 0; s < 4; s++) {
        const ndcX = ((px + subOffsets[s][0]) * invSize * 2 - 1) * halfTan;
        const ndcY = (1 - (py + subOffsets[s][1]) * invSize * 2) * halfTan;

        let dx = fwx + rwx * ndcX + uwx * ndcY;
        let dy = fwy + uwy * ndcY;
        let dz = fwz + rwz * ndcX + uwz * ndcY;
        const invD = 1 / Math.hypot(dx, dy, dz);
        dx *= invD;
        dy *= invD;
        dz *= invD;

        const hit = traceBoxes(
          boxes,
          camPos[0],
          camPos[1],
          camPos[2],
          dx,
          dy,
          dz,
          skinData,
          texW
        );
        if (!hit) continue;

        const ndotl = Math.max(
          0,
          hit.wnx * keyX + hit.wny * keyY + hit.wnz * keyZ
        );
        const fill = Math.max(0, -hit.wnx * 0.5 + hit.wny * 0.25 + hit.wnz * 0.4) * 0.16;
        let shade = 0.62 + ndotl * 0.44 + fill;

        // Cast 1 shadow ray on sample 0 for crisp 3D hat-brim & chin self-shadowing
        if (
          ndotl > 0.05 &&
          hasAnyOccluder(
            boxes,
            hit.wx + hit.wnx * 0.04,
            hit.wy + hit.wny * 0.04,
            hit.wz + hit.wnz * 0.04,
            keyX,
            keyY,
            keyZ,
            skinData,
            texW
          )
        ) {
          shade *= 0.8;
        }

        sumR += Math.min(255, hit.r * shade);
        sumG += Math.min(255, hit.g * shade);
        sumB += Math.min(255, hit.b * shade);
        hitCount++;
      }

      if (hitCount > 0) {
        const idx = (py * size + px) * 4;
        out[idx] = Math.round(sumR / hitCount);
        out[idx + 1] = Math.round(sumG / hitCount);
        out[idx + 2] = Math.round(sumB / hitCount);
        out[idx + 3] = Math.round((hitCount / 4) * 255);
      }
    }
  }

  return out;
}

function render2DFaceLayer(
  skinData: Uint8ClampedArray,
  texW: number,
  size: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const headBoxSize = Math.round(size * 0.68);
  const headX0 = Math.round((size - headBoxSize) * 0.5);
  const headY0 = Math.round((size - headBoxSize) * 0.5);

  const hatBoxSize = Math.round(size * 0.75);
  const hatX0 = Math.round((size - hatBoxSize) * 0.5);
  const hatY0 = Math.round((size - hatBoxSize) * 0.5);
  const shadowOff = Math.max(2, Math.round(size * 0.025));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      // Soft drop shadow behind head card
      const sx = x - shadowOff;
      const sy = y - shadowOff;
      if (
        sx >= headX0 &&
        sx < headX0 + headBoxSize &&
        sy >= headY0 &&
        sy < headY0 + headBoxSize
      ) {
        a = 95;
      }

      // Base Head Front [8..16, 8..16]
      if (
        x >= headX0 &&
        x < headX0 + headBoxSize &&
        y >= headY0 &&
        y < headY0 + headBoxSize
      ) {
        const u = ((x - headX0) / headBoxSize) * 8;
        const v = ((y - headY0) / headBoxSize) * 8;
        const [hr, hg, hb, ha] = sampleSkinTexel(skinData, texW, 8 + u, 8 + v);
        if (ha > 0) {
          r = hr;
          g = hg;
          b = hb;
          a = 255;
        }
      }

      // Subtle shadow cast by raised 3D Hat onto Base Head
      const hsx = x - Math.max(1, Math.round(size * 0.012));
      const hsy = y - Math.max(1, Math.round(size * 0.014));
      if (
        a === 255 &&
        hsx >= hatX0 &&
        hsx < hatX0 + hatBoxSize &&
        hsy >= hatY0 &&
        hsy < hatY0 + hatBoxSize
      ) {
        const hu = ((hsx - hatX0) / hatBoxSize) * 8;
        const hv = ((hsy - hatY0) / hatBoxSize) * 8;
        const [, , , hatShadowA] = sampleSkinTexel(skinData, texW, 40 + hu, 8 + hv);
        if (hatShadowA >= 128) {
          r = Math.round(r * 0.8);
          g = Math.round(g * 0.8);
          b = Math.round(b * 0.8);
        }
      }

      // Raised Hat Front [40..48, 8..16]
      if (
        x >= hatX0 &&
        x < hatX0 + hatBoxSize &&
        y >= hatY0 &&
        y < hatY0 + hatBoxSize
      ) {
        const hu = ((x - hatX0) / hatBoxSize) * 8;
        const hv = ((y - hatY0) / hatBoxSize) * 8;
        const [or, og, ob, oa] = sampleSkinTexel(skinData, texW, 40 + hu, 8 + hv);
        if (oa >= 128) {
          r = or;
          g = og;
          b = ob;
          a = 255;
        }
      }

      if (a > 0) {
        const idx = (y * size + x) * 4;
        out[idx] = r;
        out[idx + 1] = g;
        out[idx + 2] = b;
        out[idx + 3] = a;
      }
    }
  }
  return out;
}

function render2DTotemLayer(
  model: ModelType,
  skinData: Uint8ClampedArray,
  texW: number,
  size: number
): Uint8ClampedArray {
  // Build a crisp 24x24 pixel-art Chibi Totem sprite, then upscale with a crisp sticker outline!
  const gridW = 24;
  const gridH = 24;
  const sprite = new Uint8ClampedArray(gridW * gridH * 4);

  const putGridPx = (gx: number, gy: number, rgba: [number, number, number, number]) => {
    if (gx < 0 || gx >= gridW || gy < 0 || gy >= gridH || rgba[3] < 128) return;
    const i = (gy * gridW + gx) * 4;
    sprite[i] = rgba[0];
    sprite[i + 1] = rgba[1];
    sprite[i + 2] = rgba[2];
    sprite[i + 3] = 255;
  };

  // 1. Big Chibi Head (8x8 at x=8..15, y=2..9) + Hat overlay
  for (let py = 0; py < 8; py++) {
    for (let px = 0; px < 8; px++) {
      putGridPx(8 + px, 2 + py, sampleSkinTexel(skinData, texW, 8 + px, 8 + py));
      putGridPx(8 + px, 2 + py, sampleSkinTexel(skinData, texW, 40 + px, 8 + py));
    }
  }

  // 2. Compact Chibi Torso (8w x 7h at x=8..15, y=10..16, sampling Torso Front [20..27, 20..31])
  for (let py = 0; py < 7; py++) {
    const srcY = Math.floor((py / 7) * 12);
    for (let px = 0; px < 8; px++) {
      putGridPx(8 + px, 10 + py, sampleSkinTexel(skinData, texW, 20 + px, 20 + srcY));
      putGridPx(8 + px, 10 + py, sampleSkinTexel(skinData, texW, 20 + px, 36 + srcY));
    }
  }

  // 3. Outstretched Totem Wings / Mini Arms (3w x 6h on each side: x=5..7 and x=16..18, y=10..15)
  const armSrcW = model === 'slim' ? 3 : 4;
  for (let py = 0; py < 6; py++) {
    const srcY = Math.floor((py / 6) * 12);
    for (let px = 0; px < 3; px++) {
      const srcX = Math.floor((px / 3) * armSrcW);
      // Right Arm (left of screen)
      putGridPx(5 + px, 10 + py, sampleSkinTexel(skinData, texW, 44 + srcX, 20 + srcY));
      putGridPx(5 + px, 10 + py, sampleSkinTexel(skinData, texW, 44 + srcX, 36 + srcY));
      // Left Arm (right of screen)
      putGridPx(16 + px, 10 + py, sampleSkinTexel(skinData, texW, 36 + srcX, 52 + srcY));
      putGridPx(16 + px, 10 + py, sampleSkinTexel(skinData, texW, 52 + srcX, 52 + srcY));
    }
  }

  // 4. Mini Chibi Legs (each 3w x 5h at x=9..11 and x=12..14, y=17..21)
  for (let py = 0; py < 5; py++) {
    const srcY = Math.floor((py / 5) * 12);
    for (let px = 0; px < 3; px++) {
      const srcX = Math.floor((px / 3) * 4);
      putGridPx(9 + px, 17 + py, sampleSkinTexel(skinData, texW, 4 + srcX, 20 + srcY));
      putGridPx(9 + px, 17 + py, sampleSkinTexel(skinData, texW, 4 + srcX, 36 + srcY));

      putGridPx(12 + px, 17 + py, sampleSkinTexel(skinData, texW, 20 + srcX, 52 + srcY));
      putGridPx(12 + px, 17 + py, sampleSkinTexel(skinData, texW, 4 + srcX, 52 + srcY));
    }
  }

  // Add a 1-texel dark-gold Totem sticker outline around opaque chibi pixels
  const outlined = new Uint8ClampedArray(sprite);
  for (let gy = 0; gy < gridH; gy++) {
    for (let gx = 0; gx < gridW; gx++) {
      const i = (gy * gridW + gx) * 4;
      if (sprite[i + 3] > 0) continue;
      const hasNeighbor =
        (gx > 0 && sprite[i - 4 + 3] > 0) ||
        (gx < gridW - 1 && sprite[i + 4 + 3] > 0) ||
        (gy > 0 && sprite[i - gridW * 4 + 3] > 0) ||
        (gy < gridH - 1 && sprite[i + gridW * 4 + 3] > 0);
      if (hasNeighbor) {
        outlined[i] = 20;
        outlined[i + 1] = 24;
        outlined[i + 2] = 38;
        outlined[i + 3] = 255;
      }
    }
  }

  const out = new Uint8ClampedArray(size * size * 4);
  const drawSize = Math.round(size * 0.86);
  const offX = Math.round((size - drawSize) * 0.5);
  const offY = Math.round((size - drawSize) * 0.5);

  for (let y = 0; y < drawSize; y++) {
    const gy = Math.min(gridH - 1, Math.floor((y / drawSize) * gridH));
    for (let x = 0; x < drawSize; x++) {
      const gx = Math.min(gridW - 1, Math.floor((x / drawSize) * gridW));
      const si = (gy * gridW + gx) * 4;
      if (outlined[si + 3] > 0) {
        const di = ((offY + y) * size + (offX + x)) * 4;
        out[di] = outlined[si];
        out[di + 1] = outlined[si + 1];
        out[di + 2] = outlined[si + 2];
        out[di + 3] = 255;
      }
    }
  }

  return out;
}

// ============================================================================
// Compositing & Anti-Aliased Frame Mask (Square / Rounded / Circle)
// ============================================================================
function applyShapeMaskAndBorder(
  img: Uint8ClampedArray,
  size: number,
  shape: AvatarShapeId,
  hasOpaqueBackground: boolean
): void {
  if (shape === 'square') return;

  const half = size * 0.5;
  const maxR = half - 1;
  const cornerR = shape === 'circle' ? maxR : size * 0.2;
  const boxExtent = maxR - cornerR;
  const borderWidth = Math.max(2, size * 0.018);

  for (let y = 0; y < size; y++) {
    const dy = Math.abs(y + 0.5 - half);
    for (let x = 0; x < size; x++) {
      const dx = Math.abs(x + 0.5 - half);

      let distEdge: number;
      if (shape === 'circle') {
        distEdge = Math.hypot(dx, dy) - maxR;
      } else {
        const qx = Math.max(dx - boxExtent, 0);
        const qy = Math.max(dy - boxExtent, 0);
        distEdge = Math.hypot(qx, qy) + Math.min(Math.max(dx - boxExtent, dy - boxExtent), 0) - cornerR;
      }

      const idx = (y * size + x) * 4;
      if (distEdge >= 0.75) {
        img[idx] = 0;
        img[idx + 1] = 0;
        img[idx + 2] = 0;
        img[idx + 3] = 0;
        continue;
      }

      // Subtle bright inner rim when an opaque badge background is active
      if (hasOpaqueBackground && distEdge > -borderWidth) {
        const rimMix = clamp01(1 - Math.abs(distEdge + borderWidth * 0.5) / (borderWidth * 0.6)) * 0.35;
        img[idx] = Math.round(img[idx] + (255 - img[idx]) * rimMix);
        img[idx + 1] = Math.round(img[idx + 1] + (255 - img[idx + 1]) * rimMix);
        img[idx + 2] = Math.round(img[idx + 2] + (255 - img[idx + 2]) * rimMix);
      }

      // Smooth 1.5px anti-aliased outer alpha ramp
      if (distEdge > -0.75) {
        const cov = clamp01(0.5 - distEdge / 1.5);
        img[idx + 3] = Math.round(img[idx + 3] * cov);
      }
    }
  }
}

/**
 * Pure offline RGBA avatar generator combining background, 3D/2D character style, and frame shape.
 */
export function generateAvatarRgba(options: AvatarRenderOptions): Uint8ClampedArray {
  const {
    skinData,
    skinWidth = 64,
    model,
    style,
    background,
    shape,
    size,
  } = options;

  const out = renderAvatarBackgroundRgba(background, size);

  let fg: Uint8ClampedArray;
  switch (style) {
    case 'bust3d':
    case 'head3d':
      fg = render3DCharacterLayer(style, model, skinData, skinWidth, size);
      break;
    case 'face2d':
      fg = render2DFaceLayer(skinData, skinWidth, size);
      break;
    case 'totem2d':
      fg = render2DTotemLayer(model, skinData, skinWidth, size);
      break;
  }

  // Alpha-composite character foreground onto background using straight-alpha Porter-Duff over
  const total = size * size * 4;
  for (let i = 0; i < total; i += 4) {
    const fa = fg[i + 3] / 255;
    if (fa <= 0) continue;
    if (fa >= 0.999 || out[i + 3] === 0) {
      const ba = (out[i + 3] / 255) * (1 - fa);
      const outA = fa + ba;
      if (outA > 0) {
        out[i] = Math.round((fg[i] * fa + out[i] * ba) / outA);
        out[i + 1] = Math.round((fg[i + 1] * fa + out[i + 1] * ba) / outA);
        out[i + 2] = Math.round((fg[i + 2] * fa + out[i + 2] * ba) / outA);
        out[i + 3] = Math.round(outA * 255);
      }
    } else {
      const inv = 1 - fa;
      out[i] = Math.round(fg[i] * fa + out[i] * inv);
      out[i + 1] = Math.round(fg[i + 1] * fa + out[i + 1] * inv);
      out[i + 2] = Math.round(fg[i + 2] * fa + out[i + 2] * inv);
      out[i + 3] = 255;
    }
  }

  applyShapeMaskAndBorder(out, size, shape, background !== 'transparent');
  return out;
}
