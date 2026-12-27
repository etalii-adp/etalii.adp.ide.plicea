/* Edits of the nodes of a glTF model, and of how a material of it looks. */
import { type GltfJson, type GltfMaterial, type GltfNode, keyOf, named, parentsOf } from './read';
import { type Placed, placedOf, quaternionOf } from './placed-of';
import { drop } from '../../../../../core/platform/drop';
import { nonEmpty } from '../../../../../core/platform/present';

const round = (value: number): number => Math.round(value * 1e6) / 1e6 || 0;

/* The node at a place of the list, or why there is none. */
export function nodeAt(json: GltfJson, key: string): { index: number; node: GltfNode } {
  const found = named(json, key);
  if (found?.collection !== 'nodes') {
    throw new Error(`The model has no node "${key}".`);
  }
  return { index: found.index, node: found.value };
}
/* The material at a place of the list, or why there is none. */
export function materialAt(json: GltfJson, key: string): { index: number; material: GltfMaterial } {
  const found = named(json, key);
  if (found?.collection !== 'materials') {
    throw new Error(`The model has no material "${key}".`);
  }
  return { index: found.index, material: found.value };
}
/* the scene that shows: the one the asset names, else its first, made where it has none */
function sceneOf(json: GltfJson): { nodes?: number[] } {
  json.scenes ??= [];
  const index = json.scene ?? 0;
  let scene = json.scenes[index];
  if (!scene) {
    scene = { nodes: [] };
    json.scenes.push(scene);
    json.scene = json.scenes.length - 1;
  }
  return scene;
}

/** Gives a scene, a node, a mesh, a material, a texture, an image, an animation or a camera a name; '' takes it away. */
export function rename(json: GltfJson, key: string, name: string): string[] {
  const found = named(json, key);
  if (!found) {
    throw new Error(`The model has nothing called "${key}".`);
  }
  if (name) {
    found.value.name = name;
  } else {
    delete found.value.name;
  }
  return [key];
}

/** Places a node: where it is, how it is turned (degrees about X, Y and Z) and how large it is. What is not given
    stays; a node that said a matrix says the three afterwards. */
export function placeNode(json: GltfJson, key: string, to: Partial<Placed>): string[] {
  const { node } = nodeAt(json, key);
  const next = { ...placedOf(node), ...to };
  for (const [name, value] of Object.entries<readonly number[]>(next)) {
    if (!Array.isArray(value) || value.length !== 3 || !value.every(Number.isFinite)) {
      throw new Error(`${name} is three numbers.`);
    }
  }
  delete node.matrix;
  const rest = (values: readonly number[], at: number): boolean => values.every(value => Math.abs(value - at) < 1e-9);
  const put = (name: 'translation' | 'rotation' | 'scale', value: number[] | undefined): void => {
    if (value) {
      node[name] = value.map(round);
    } else {
      drop(node, name);
    }
  };
  put('translation', rest(next.translation, 0) ? undefined : [...next.translation]);
  put('rotation', rest(next.rotation, 0) ? undefined : [...quaternionOf(next.rotation)]);
  put('scale', rest(next.scale, 1) ? undefined : [...next.scale]);
  return [key];
}

export interface NewNode {
  readonly name: string;
  /* the mesh or the camera it carries, by its key */
  readonly mesh?: string;
  readonly camera?: string;
}
/** Adds a node under a node, or to the scene that shows where the parent is ''. */
export function addNode(json: GltfJson, parent: string, { name, mesh, camera }: NewNode): string[] {
  const under = parent ? nodeAt(json, parent).node : undefined;
  const node: GltfNode = { name };
  for (const [what, key] of [
    ['mesh', mesh],
    ['camera', camera],
  ] as const) {
    if (key) {
      const found = named(json, key);
      if (found?.collection !== (what === 'mesh' ? 'meshes' : 'cameras')) {
        throw new Error(`The model has no ${what} "${key}".`);
      }
      node[what] = found.index;
    }
  }
  json.nodes ??= [];
  json.nodes.push(node);
  const index = json.nodes.length - 1;
  if (under) {
    (under.children ??= []).push(index);
  } else {
    (sceneOf(json).nodes ??= []).push(index);
  }
  return [keyOf('nodes', index)];
}

/* a node with every node under it */
function withUnder(json: GltfJson, index: number, into = new Set<number>()): Set<number> {
  if (!into.has(index)) {
    into.add(index);
    for (const child of json.nodes?.[index]?.children ?? []) {
      withUnder(json, child, into);
    }
  }
  return into;
}

/** A copy of a node beside it, with the nodes under it; the copies carry the same meshes. */
export function duplicateNode(json: GltfJson, key: string): string[] {
  const { index } = nodeAt(json, key);
  const nodes = (json.nodes ??= []);
  const copy = (from: number): number => {
    const { children, ...rest } = nodes[from] ?? {};
    const made = structuredClone(rest) as GltfNode;
    /* a copy is in no skin: its joints would be the other's */
    delete made.skin;
    nodes.push(made);
    const at = nodes.length - 1;
    if (children?.length) {
      made.children = children.map(copy);
    }
    return at;
  };
  const made = copy(index);
  const top = nodes[made];
  if (top) {
    top.name = `${nonEmpty(top.name) ?? `Node ${index}`} copy`;
  }
  const parent = parentsOf(json).get(index);
  if (parent !== undefined) {
    ((nodes[parent] ??= {}).children ??= []).push(made);
  } else {
    (sceneOf(json).nodes ??= []).push(made);
  }
  return [keyOf('nodes', made)];
}

/** Puts a node under another node, or at the top of the scene that shows where that is ''. */
export function moveNode(json: GltfJson, key: string, parent: string): string[] {
  const { index } = nodeAt(json, key);
  const to = parent ? nodeAt(json, parent).index : undefined;
  if (to !== undefined && withUnder(json, index).has(to)) {
    throw new Error('A node cannot be put under itself.');
  }
  for (const node of json.nodes ?? []) {
    if (node.children) {
      node.children = node.children.filter(child => child !== index);
      if (!node.children.length) {
        delete node.children;
      }
    }
  }
  for (const scene of json.scenes ?? []) {
    if (scene.nodes) {
      scene.nodes = scene.nodes.filter(root => root !== index);
    }
  }
  if (to !== undefined) {
    (((json.nodes ??= [])[to] ??= {}).children ??= []).push(index);
  } else {
    (sceneOf(json).nodes ??= []).push(index);
  }
  return [key];
}

/** Takes nodes away, with the nodes under them. The nodes after them are counted anew, and so is everything that
    names a node: children, scenes, skins and the channels of animations, of which those of a node that is gone go too. */
export function removeNodes(json: GltfJson, keys: readonly string[]): string[] {
  const gone = new Set<number>();
  for (const key of keys) {
    withUnder(json, nodeAt(json, key).index, gone);
  }
  for (const skin of json.skins ?? []) {
    const joint = (skin.joints ?? []).find(one => gone.has(one));
    if (joint !== undefined) {
      throw new Error(
        `"${nonEmpty(json.nodes?.[joint]?.name) ?? `Node ${joint}`}" is a joint of a skin, which would not move without it.`,
      );
    }
  }
  const nodes = json.nodes ?? [];
  const now = new Map<number, number>();
  let next = 0;
  nodes.forEach((_node, index) => {
    if (!gone.has(index)) {
      now.set(index, next++);
    }
  });
  const kept = (list: number[] | undefined): number[] =>
    (list ?? []).filter(one => now.has(one)).map(one => now.get(one) ?? 0);
  json.nodes = nodes.filter((_node, index) => !gone.has(index));
  for (const node of json.nodes) {
    if (node.children) {
      node.children = kept(node.children);
      if (!node.children.length) {
        delete node.children;
      }
    }
  }
  for (const scene of json.scenes ?? []) {
    if (scene.nodes) {
      scene.nodes = kept(scene.nodes);
    }
  }
  for (const skin of json.skins ?? []) {
    skin.joints = kept(skin.joints);
    if (skin.skeleton !== undefined) {
      if (now.has(skin.skeleton)) {
        skin.skeleton = now.get(skin.skeleton) ?? 0;
      } else {
        delete skin.skeleton;
      }
    }
  }
  for (const animation of json.animations ?? []) {
    animation.channels = (animation.channels ?? []).filter(
      channel => channel.target?.node === undefined || now.has(channel.target.node),
    );
    for (const channel of animation.channels) {
      if (channel.target?.node !== undefined) {
        channel.target.node = now.get(channel.target.node) ?? 0;
      }
    }
  }
  return [];
}

export interface Look {
  /* red, green, blue and how much shows, each from 0 to 1 */
  readonly baseColor?: readonly number[];
  readonly metallic?: number;
  readonly roughness?: number;
  readonly emissive?: readonly number[];
  readonly alphaMode?: string;
  readonly alphaCutoff?: number;
  readonly doubleSided?: boolean;
}
export const ALPHA_MODES = ['OPAQUE', 'MASK', 'BLEND'] as const;
const share = (value: number, name: string): number => {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${name} is a number from 0 to 1.`);
  }
  return round(value);
};
/** Changes how a material looks; what is not given stays. */
export function setLook(json: GltfJson, key: string, look: Look): string[] {
  const { material } = materialAt(json, key);
  const pbr = { ...material.pbrMetallicRoughness };
  if (look.baseColor) {
    if (look.baseColor.length !== 3 && look.baseColor.length !== 4) {
      throw new Error('A colour is red, green and blue, and how much shows where it is given.');
    }
    const was = pbr.baseColorFactor?.[3] ?? 1;
    pbr.baseColorFactor = [0, 1, 2, 3].map(at => share(look.baseColor?.[at] ?? was, 'A part of a colour'));
  }
  if (look.metallic !== undefined) {
    pbr.metallicFactor = share(look.metallic, 'metallic');
  }
  if (look.roughness !== undefined) {
    pbr.roughnessFactor = share(look.roughness, 'roughness');
  }
  if (look.emissive) {
    if (look.emissive.length !== 3) {
      throw new Error('What it glows in is red, green and blue.');
    }
    material.emissiveFactor = look.emissive.map(value => share(value, 'A part of a colour'));
  }
  if (look.alphaMode !== undefined) {
    if (!(ALPHA_MODES as readonly string[]).includes(look.alphaMode)) {
      throw new Error(`alphaMode is one of ${ALPHA_MODES.join(', ')}.`);
    }
    material.alphaMode = look.alphaMode;
  }
  if (look.alphaCutoff !== undefined) {
    material.alphaCutoff = share(look.alphaCutoff, 'alphaCutoff');
  }
  if (look.doubleSided !== undefined) {
    material.doubleSided = look.doubleSided;
  }
  if (Object.keys(pbr).length) {
    material.pbrMetallicRoughness = pbr;
  }
  return [key];
}
/** Adds a material. */
export function addMaterial(json: GltfJson, name: string, look: Look = {}): string[] {
  json.materials ??= [];
  json.materials.push({ name });
  const key = keyOf('materials', json.materials.length - 1);
  try {
    setLook(json, key, look);
  } catch (error) {
    json.materials.pop();
    throw error;
  }
  return [key];
}
