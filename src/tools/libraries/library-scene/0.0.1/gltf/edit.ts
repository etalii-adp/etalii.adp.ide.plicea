/* What changes a glTF asset: plain functions on its JSON, which the tool writes afterwards. Each changes the asset it
   is handed and answers the keys of what it made or is about; one that cannot be made throws an Error whose sentence
   says why, before it changed anything. The buffers are never touched: taking a node away leaves the mesh it carried
   for the others that carry it. Nothing here knows a page. */
import { type Collection, type GltfJson, type Json, type TextureRef, isObject, keyOf, named } from './read';
import { materialAt, nodeAt } from './nodes';
import { drop } from '../../../../../core/platform/drop';
export {
  rename,
  placeNode,
  type NewNode,
  addNode,
  duplicateNode,
  moveNode,
  removeNodes,
  type Look,
  ALPHA_MODES,
  setLook,
  addMaterial,
} from './nodes';

/** Gives every part of the mesh a node carries a material; '' takes theirs away. A mesh other nodes carry too changes
    for all of them. */
export function assignMaterial(json: GltfJson, node: string, material: string): string[] {
  const mesh = json.meshes?.[nodeAt(json, node).node.mesh ?? -1];
  if (!mesh?.primitives?.length) {
    throw new Error('This node carries no mesh.');
  }
  const index = material ? materialAt(json, material).index : undefined;
  for (const primitive of mesh.primitives) {
    if (index === undefined) {
      delete primitive.material;
    } else {
      primitive.material = index;
    }
  }
  return [node];
}

/** Takes an animation away. */
export function removeAnimation(json: GltfJson, key: string): string[] {
  const found = named(json, key);
  if (found?.collection !== 'animations') {
    throw new Error(`The model has no animation "${key}".`);
  }
  json.animations?.splice(found.index, 1);
  if (!json.animations?.length) {
    delete json.animations;
  }
  return [];
}
/* the name of a picture file as an image of the model writes it; refused where it is no file beside the model */
function pictureUri(path: string): string {
  if (!path || /^[a-z][a-z0-9+.-]*:|^\//i.test(path) || path.split(/[\\/]/).includes('..')) {
    throw new Error('The picture of an image is a file beside the model or under its folder.');
  }
  return encodeURI(path.replace(/\\/g, '/'));
}
/** Has an image show another file beside the model, by its path from the folder the model is in. */
export function setImageFile(json: GltfJson, key: string, path: string): string[] {
  const found = named(json, key);
  if (found?.collection !== 'images') {
    throw new Error(`The model has no image "${key}".`);
  }
  pictureUri(path);
  const image = found.value as { uri?: string; bufferView?: number; mimeType?: string };
  delete image.bufferView;
  delete image.mimeType;
  image.uri = encodeURI(path.replace(/\\/g, '/'));
  return [key];
}
/* ---- the pictures of a material ---- */

/** What a picture of a material is for, as the Properties call it: its colour, how rough and how metallic it is, its
    bumps (a normal map), its shadows (occlusion) and what glows of it. */
export const PICTURES = ['colour', 'roughness', 'bumps', 'shadows', 'glow'] as const;
export type Picture = (typeof PICTURES)[number];
const PICTURE_OF: Readonly<Record<Picture, readonly [on: 'pbr' | 'material', name: string]>> = {
  colour: ['pbr', 'baseColorTexture'],
  roughness: ['pbr', 'metallicRoughnessTexture'],
  bumps: ['material', 'normalTexture'],
  shadows: ['material', 'occlusionTexture'],
  glow: ['material', 'emissiveTexture'],
};
type Refs = Record<string, TextureRef | undefined>;
/** The key of the image a picture of a material is read from; '' where it has none. */
export function pictureOf(json: GltfJson, key: string, picture: Picture): string {
  const { material } = materialAt(json, key);
  const [on, name] = PICTURE_OF[picture];
  const ref = ((on === 'pbr' ? material.pbrMetallicRoughness : material) as Refs | undefined)?.[name];
  const source = json.textures?.[ref?.index ?? -1]?.source;
  return source !== undefined && json.images?.[source] ? keyOf('images', source) : '';
}
/** Gives a material a picture, read from a PNG or JPEG file beside the model, by its path from the folder the model is
    in; null takes the picture away. An image and a texture of the model that show the file already are used again. */
export function setPicture(json: GltfJson, key: string, picture: Picture, file: string | null): string[] {
  const { material } = materialAt(json, key);
  const slot = PICTURE_OF[picture] as (typeof PICTURE_OF)[Picture] | undefined;
  if (!slot) {
    throw new Error(`A picture of a material is one of ${PICTURES.join(', ')}.`);
  }
  const [on, name] = slot;
  if (file === null) {
    const holder = (on === 'pbr' ? material.pbrMetallicRoughness : material) as Refs | undefined;
    if (holder) {
      drop(holder, name);
    }
    if (material.pbrMetallicRoughness && !Object.keys(material.pbrMetallicRoughness).length) {
      delete material.pbrMetallicRoughness;
    }
    return [key];
  }
  const uri = pictureUri(file.trim());
  if (!/\.(png|jpe?g)$/i.test(uri)) {
    throw new Error('A picture of a glTF model is a PNG or a JPEG file.');
  }
  json.images ??= [];
  let image = json.images.findIndex(one => one.uri === uri);
  if (image < 0) {
    image = json.images.push({ uri }) - 1;
  }
  json.textures ??= [];
  let texture = json.textures.findIndex(one => one.source === image);
  if (texture < 0) {
    texture = json.textures.push({ source: image }) - 1;
  }
  const holder = (on === 'pbr' ? (material.pbrMetallicRoughness ??= {}) : material) as Refs;
  holder[name] = { ...holder[name], index: texture };
  return [key];
}

/** Has the model show one of its scenes when it is opened. */
export function showScene(json: GltfJson, key: string): string[] {
  const found = named(json, key);
  if (found?.collection !== 'scenes') {
    throw new Error(`The model has no scene "${key}".`);
  }
  json.scene = found.index;
  return [key];
}
/** What several keys are of: the nodes among them. */
export const nodesAmong = (keys: readonly string[]): string[] => keys.filter(key => key.startsWith('nodes/'));
export const collectionOf = (key: string): Collection | '' => (key.split('/')[0] as Collection | undefined) ?? '';
export type { Json };
export { isObject };
