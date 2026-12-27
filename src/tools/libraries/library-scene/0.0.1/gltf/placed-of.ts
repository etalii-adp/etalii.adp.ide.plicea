/* Where a node of a glTF model stands, how it is turned and how large it is, and what its accessors count. */
import type { GltfAnimation, GltfJson, GltfMesh, GltfNode } from './read';

const COMPONENTS: Readonly<Record<string, number>> = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT2: 4,
  MAT3: 9,
  MAT4: 16,
};
const BYTES: Readonly<Record<number, number>> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
export const componentsOf = (type: string | undefined): number => COMPONENTS[type ?? ''] ?? 0;
export const bytesOfComponent = (componentType: number | undefined): number => BYTES[componentType ?? 0] ?? 0;

export interface Counted {
  readonly vertices: number;
  readonly triangles: number;
}
/* how many corners and triangles a mesh has, as its accessors say */
export function countsOf(json: GltfJson, mesh: GltfMesh | undefined): Counted {
  let vertices = 0;
  let triangles = 0;
  for (const primitive of Array.isArray(mesh?.primitives) ? mesh.primitives : []) {
    const positions = json.accessors?.[primitive.attributes?.POSITION ?? -1]?.count ?? 0;
    const corners = primitive.indices === undefined ? positions : (json.accessors?.[primitive.indices]?.count ?? 0);
    vertices += positions;
    const mode = primitive.mode ?? 4;
    triangles += mode === 4 ? Math.floor(corners / 3) : mode === 5 || mode === 6 ? Math.max(0, corners - 2) : 0;
  }
  return { vertices, triangles };
}
/** How long an animation is, in seconds: the last moment any of its samplers has. */
export function durationOf(json: GltfJson, animation: GltfAnimation | undefined): number {
  let last = 0;
  for (const sampler of Array.isArray(animation?.samplers) ? animation.samplers : []) {
    const max = json.accessors?.[sampler.input ?? -1]?.max?.[0];
    if (typeof max === 'number' && Number.isFinite(max)) {
      last = Math.max(last, max);
    }
  }
  return last;
}
/* where the picture of an image is: a file beside the asset, inside the asset, or elsewhere */
export function imageSource(image: { uri?: string; bufferView?: number } | undefined): string {
  if (image?.bufferView !== undefined) {
    return 'inside the file';
  }
  if (!image?.uri) {
    return 'nowhere';
  }
  return image.uri.startsWith('data:') ? 'inside the file' : decodeURI(image.uri);
}

/* ---- turning ---- */

export type Quaternion = readonly [number, number, number, number];
const RADIANS = Math.PI / 180;
/** The quaternion (x, y, z, w) of turning about X, then Y, then Z by degrees, as glTF keeps a rotation. */
export function quaternionOf([x, y, z]: readonly number[]): Quaternion {
  const [c1, c2, c3] = [
    Math.cos(((x ?? 0) * RADIANS) / 2),
    Math.cos(((y ?? 0) * RADIANS) / 2),
    Math.cos(((z ?? 0) * RADIANS) / 2),
  ];
  const [s1, s2, s3] = [
    Math.sin(((x ?? 0) * RADIANS) / 2),
    Math.sin(((y ?? 0) * RADIANS) / 2),
    Math.sin(((z ?? 0) * RADIANS) / 2),
  ];
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 + s1 * s2 * c3,
    c1 * c2 * c3 - s1 * s2 * s3,
  ];
}
/** The degrees about X, Y and Z a quaternion (x, y, z, w) turns by, in that order. */
export function degreesOf([x = 0, y = 0, z = 0, w = 1]: readonly number[]): [number, number, number] {
  const length = Math.hypot(x, y, z, w) || 1;
  const [qx, qy, qz, qw] = [x / length, y / length, z / length, w / length];
  const m11 = 1 - 2 * (qy * qy + qz * qz);
  const m12 = 2 * (qx * qy - qz * qw);
  const m13 = 2 * (qx * qz + qy * qw);
  const m22 = 1 - 2 * (qx * qx + qz * qz);
  const m23 = 2 * (qy * qz - qx * qw);
  const m32 = 2 * (qy * qz + qx * qw);
  const m33 = 1 - 2 * (qx * qx + qy * qy);
  const ry = Math.asin(Math.max(-1, Math.min(1, m13)));
  const [rx, rz] =
    Math.abs(m13) < 0.9999999 ? [Math.atan2(-m23, m33), Math.atan2(-m12, m11)] : [Math.atan2(m32, m22), 0];
  const tidy = (radians: number): number => Math.round((radians / RADIANS) * 1e4) / 1e4 || 0;
  return [tidy(rx), tidy(ry), tidy(rz)];
}
export interface Placed {
  readonly translation: readonly [number, number, number];
  /* degrees about X, Y and Z */
  readonly rotation: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
}
const three = (value: unknown, rest: number): [number, number, number] =>
  Array.isArray(value) && value.length === 3 && value.every(one => typeof one === 'number')
    ? (value as [number, number, number])
    : [rest, rest, rest];
/** Where a node stands; of one that says a matrix, what the matrix comes to where it only moves, turns and scales. */
export function placedOf(node: GltfNode | undefined): Placed {
  const matrix = node?.matrix;
  if (Array.isArray(matrix) && matrix.length === 16) {
    const m = matrix as number[];
    const sx = Math.hypot(m[0] ?? 0, m[1] ?? 0, m[2] ?? 0);
    const sy = Math.hypot(m[4] ?? 0, m[5] ?? 0, m[6] ?? 0);
    const sz = Math.hypot(m[8] ?? 0, m[9] ?? 0, m[10] ?? 0);
    const r = [
      (m[0] ?? 0) / (sx || 1),
      (m[4] ?? 0) / (sy || 1),
      (m[8] ?? 0) / (sz || 1),
      (m[1] ?? 0) / (sx || 1),
      (m[5] ?? 0) / (sy || 1),
      (m[9] ?? 0) / (sz || 1),
      (m[2] ?? 0) / (sx || 1),
      (m[6] ?? 0) / (sy || 1),
      (m[10] ?? 0) / (sz || 1),
    ] as const;
    const ry = Math.asin(Math.max(-1, Math.min(1, r[2])));
    const [rx, rz] =
      Math.abs(r[2]) < 0.9999999 ? [Math.atan2(-r[5], r[8]), Math.atan2(-r[1], r[0])] : [Math.atan2(r[7], r[4]), 0];
    const tidy = (radians: number): number => Math.round((radians / RADIANS) * 1e4) / 1e4 || 0;
    return {
      translation: [m[12] ?? 0, m[13] ?? 0, m[14] ?? 0],
      rotation: [tidy(rx), tidy(ry), tidy(rz)],
      scale: [sx, sy, sz],
    };
  }
  return {
    translation: three(node?.translation, 0),
    rotation: Array.isArray(node?.rotation) && node.rotation.length === 4 ? degreesOf(node.rotation) : [0, 0, 0],
    scale: three(node?.scale, 1),
  };
}
