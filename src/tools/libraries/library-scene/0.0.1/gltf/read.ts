/* A glTF 2.0 asset as its JSON says it, from a .gltf file (the JSON itself) or a .glb file (the JSON and its binary
   buffer in one container), and what a person is shown of it: its scenes and nodes as a tree, its meshes, materials,
   textures and animations, each with a key that names it (nodes/3, materials/0). The shapes follow the glTF 2.0
   specification of Khronos; what a file holds beyond them is kept as it is. Nothing here draws or knows a page. */
import { nonEmpty } from '../../../../../core/platform/present';

// oxlint-disable-next-line plicea/no-null-alias -- null is one of the values a file writes
export type Json = null | boolean | number | string | Json[] | { [name: string]: Json };
export interface Extended {
  name?: string;
  extensions?: Record<string, Json>;
  extras?: Json;
}
export interface GltfNode extends Extended {
  children?: number[];
  mesh?: number;
  camera?: number;
  skin?: number;
  translation?: number[];
  rotation?: number[];
  scale?: number[];
  matrix?: number[];
  weights?: number[];
}
export interface GltfPrimitive {
  attributes?: Record<string, number>;
  indices?: number;
  material?: number;
  mode?: number;
  targets?: Array<Record<string, number>>;
  extensions?: Record<string, Json>;
}
export interface GltfMesh extends Extended {
  primitives?: GltfPrimitive[];
  weights?: number[];
}
export interface TextureRef {
  index?: number;
  texCoord?: number;
  scale?: number;
  strength?: number;
}
export interface GltfMaterial extends Extended {
  pbrMetallicRoughness?: {
    baseColorFactor?: number[];
    metallicFactor?: number;
    roughnessFactor?: number;
    baseColorTexture?: TextureRef;
    metallicRoughnessTexture?: TextureRef;
  };
  normalTexture?: TextureRef;
  occlusionTexture?: TextureRef;
  emissiveTexture?: TextureRef;
  emissiveFactor?: number[];
  alphaMode?: string;
  alphaCutoff?: number;
  doubleSided?: boolean;
}
export interface GltfAccessor extends Extended {
  bufferView?: number;
  byteOffset?: number;
  componentType?: number;
  normalized?: boolean;
  count?: number;
  type?: string;
  max?: number[];
  min?: number[];
  sparse?: Json;
}
export interface GltfAnimation extends Extended {
  channels?: Array<{ sampler?: number; target?: { node?: number; path?: string; extensions?: Record<string, Json> } }>;
  samplers?: Array<{ input?: number; output?: number; interpolation?: string }>;
}
export interface GltfJson extends Extended {
  asset?: { version?: string; minVersion?: string; generator?: string; copyright?: string };
  scene?: number;
  scenes?: Array<Extended & { nodes?: number[] }>;
  nodes?: GltfNode[];
  meshes?: GltfMesh[];
  materials?: GltfMaterial[];
  textures?: Array<Extended & { source?: number; sampler?: number }>;
  images?: Array<Extended & { uri?: string; mimeType?: string; bufferView?: number }>;
  samplers?: Array<Extended & { magFilter?: number; minFilter?: number; wrapS?: number; wrapT?: number }>;
  accessors?: GltfAccessor[];
  bufferViews?: Array<
    Extended & { buffer?: number; byteOffset?: number; byteLength?: number; byteStride?: number; target?: number }
  >;
  buffers?: Array<Extended & { uri?: string; byteLength?: number }>;
  animations?: GltfAnimation[];
  skins?: Array<Extended & { joints?: number[]; skeleton?: number; inverseBindMatrices?: number }>;
  cameras?: Array<
    Extended & {
      type?: string;
      perspective?: { yfov?: number; znear?: number; zfar?: number; aspectRatio?: number };
      orthographic?: { xmag?: number; ymag?: number; znear?: number; zfar?: number };
    }
  >;
  extensionsUsed?: string[];
  extensionsRequired?: string[];
}

/* ---- the container of a .glb file ---- */

const MAGIC = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
export interface GlbParts {
  /* the JSON of the asset, as its text */
  readonly json: string;
  /* its binary buffer, where it has one */
  readonly bin?: Uint8Array;
}
export const isGlb = (bytes: Uint8Array): boolean =>
  bytes.length >= 4 && bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46;

/** The parts of a .glb file; throws an Error that says what is wrong with its container. */
export function glbParts(bytes: Uint8Array): GlbParts {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 12 || view.getUint32(0, true) !== MAGIC) {
    throw new Error('This is no GLB file: it does not start with "glTF"');
  }
  const version = view.getUint32(4, true);
  if (version !== 2) {
    throw new Error(`This GLB file is of version ${version}: only glTF 2.0 is read`);
  }
  const length = view.getUint32(8, true);
  if (length > bytes.length) {
    throw new Error(`The GLB file says it is ${length} bytes long, and has ${bytes.length}: it was cut off`);
  }
  let at = 12;
  let json: string | undefined;
  let bin: Uint8Array | undefined;
  while (at + 8 <= length) {
    const size = view.getUint32(at, true);
    const type = view.getUint32(at + 4, true);
    const from = at + 8;
    if (from + size > length) {
      throw new Error('A chunk of the GLB file reaches past its end');
    }
    if (type === JSON_CHUNK && json === undefined) {
      json = new TextDecoder().decode(bytes.subarray(from, from + size));
    } else if (type === BIN_CHUNK && bin === undefined) {
      bin = bytes.subarray(from, from + size);
    }
    at = from + size + ((4 - (size % 4)) % 4);
  }
  if (json === undefined) {
    throw new Error('The GLB file has no JSON chunk');
  }
  return { json, ...(bin ? { bin } : {}) };
}
/** A .glb file of the JSON of an asset and its binary buffer. */
export function glbOf(json: string, bin?: Uint8Array): Uint8Array {
  const text = new TextEncoder().encode(json);
  const jsonSize = text.length + ((4 - (text.length % 4)) % 4);
  const binSize = bin ? bin.length + ((4 - (bin.length % 4)) % 4) : 0;
  const length = 12 + 8 + jsonSize + (bin ? 8 + binSize : 0);
  const bytes = new Uint8Array(length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, length, true);
  view.setUint32(12, jsonSize, true);
  view.setUint32(16, JSON_CHUNK, true);
  bytes.fill(0x20, 20, 20 + jsonSize);
  bytes.set(text, 20);
  if (bin) {
    const at = 20 + jsonSize;
    view.setUint32(at, binSize, true);
    view.setUint32(at + 4, BIN_CHUNK, true);
    bytes.set(bin, at + 8);
  }
  return bytes;
}

/* ---- reading and writing the JSON ---- */

export const isObject = (value: unknown): value is Record<string, Json> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The asset of the text of its JSON; throws where the text is no JSON object. */
export function gltfOf(text: string): GltfJson {
  const read = JSON.parse(text) as Json;
  if (!isObject(read)) {
    throw new Error('A glTF file is a JSON object');
  }
  return read;
}
/* what a file is indented with: as it is, two spaces where it cannot be told, nothing for a file on one line */
export function indentOf(text: string): string | number {
  const match = /^\{\r?\n([ \t]+)"/.exec(text);
  if (match) {
    return match[1] ?? 2;
  }
  return /^\{\s*"/.test(text) && !text.includes('\n') && text.length > 2 ? 0 : 2;
}
/** The text of an asset, written as the text it was read from is: with its indentation and its end of lines. */
export function gltfText(json: GltfJson, was = ''): string {
  const text = JSON.stringify(json, null, indentOf(was));
  const lines = was.includes('\r\n') ? text.replace(/\n/g, '\r\n') : text;
  return was.endsWith('\n') ? lines + (was.includes('\r\n') ? '\r\n' : '\n') : lines;
}

/* ---- keys ---- */

export type Collection =
  'scenes' | 'nodes' | 'meshes' | 'materials' | 'textures' | 'images' | 'animations' | 'cameras' | 'skins';
export const COLLECTIONS: readonly Collection[] = [
  'scenes',
  'nodes',
  'meshes',
  'materials',
  'textures',
  'images',
  'animations',
  'cameras',
  'skins',
];
export const SINGULAR: Readonly<Record<Collection, string>> = {
  scenes: 'Scene',
  nodes: 'Node',
  meshes: 'Mesh',
  materials: 'Material',
  textures: 'Texture',
  images: 'Image',
  animations: 'Animation',
  cameras: 'Camera',
  skins: 'Skin',
};
export const keyOf = (collection: Collection, index: number): string => `${collection}/${index}`;
/** What a key names: its collection and its place in it; nothing where it names nothing of the asset. */
export function named(
  json: GltfJson,
  key: string,
): { collection: Collection; index: number; value: Extended } | undefined {
  const [collection, said] = key.split('/');
  const index = Number(said);
  if (!COLLECTIONS.includes(collection as Collection) || !Number.isInteger(index)) {
    return undefined;
  }
  const value = json[collection as Collection]?.[index];
  return isObject(value) ? { collection: collection as Collection, index, value } : undefined;
}
export const nameOf = (json: GltfJson, key: string): string => {
  const found = named(json, key);
  return found ? (nonEmpty(found.value.name) ?? `${SINGULAR[found.collection]} ${found.index}`) : key;
};

/* ---- what is shown of it ---- */

export interface Outline {
  readonly key: string;
  readonly name: string;
  /* what a node carries: a mesh, a camera, a skin, a light of KHR_lights_punctual, or nothing */
  readonly carries: readonly string[];
  readonly children: readonly Outline[];
}
/* the nodes of a scene as a tree; a node that is reached twice, which the format forbids, is shown once */
export function outlineOf(json: GltfJson, scene = json.scene ?? 0): Outline[] {
  const nodes = json.nodes ?? [];
  const seen = new Set<number>();
  const of = (index: number): Outline | undefined => {
    const node = nodes[index];
    if (!node || typeof node !== 'object' || seen.has(index)) {
      return undefined;
    }
    seen.add(index);
    const carries = [
      node.mesh !== undefined && 'mesh',
      node.camera !== undefined && 'camera',
      node.skin !== undefined && 'skin',
      isObject(node.extensions) && 'KHR_lights_punctual' in node.extensions && 'light',
    ].filter((one): one is string => !!one);
    return {
      key: keyOf('nodes', index),
      name: nonEmpty(node.name) ?? `Node ${index}`,
      carries,
      children: (Array.isArray(node.children) ? node.children : []).map(of).filter((one): one is Outline => !!one),
    };
  };
  const roots = json.scenes?.[scene]?.nodes;
  return (Array.isArray(roots) ? roots : []).map(of).filter((one): one is Outline => !!one);
}
/* the node a node is a child of, for every node that is one */
export function parentsOf(json: GltfJson): Map<number, number> {
  const parents = new Map<number, number>();
  (json.nodes ?? []).forEach((node, index) => {
    for (const child of Array.isArray(node.children) ? node.children : []) {
      if (!parents.has(child)) {
        parents.set(child, index);
      }
    }
  });
  return parents;
}
