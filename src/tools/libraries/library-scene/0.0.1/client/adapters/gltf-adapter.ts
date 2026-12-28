/* A glTF model as the page of the scene tools shows it (adapter.ts): the nodes of the scene that shows as the outline,
   and its meshes, materials, pictures and animations beside it, each by its key (nodes/3, materials/0). The same serves
   a .gltf file, whose document is its JSON, and a .glb file, whose document is the file as base64: a change is made to
   the JSON and written back the way the file was written, the binary buffer of a .glb file untouched. '/' is the key of
   the model itself. */
import {
  type Collection,
  type GltfJson,
  type Outline,
  glbOf,
  glbParts,
  gltfOf,
  gltfText,
  keyOf,
  nameOf,
} from '../../gltf/read';
import { base64Of, bytesOf } from '../../../../../../core/platform/texts/base64';
import { type Row, why } from './adapter';
import type { Picture } from '../../gltf/edit';

export const MODEL = '/';
export interface GltfRead {
  readonly glb: boolean;
  /* the asset, where the file could be read */
  readonly json?: GltfJson;
  /* the text of its JSON, and the binary buffer of a .glb file */
  readonly said: string;
  readonly bin?: Uint8Array;
  readonly bytes: Uint8Array;
  readonly failed?: string;
}

/* A glTF model as its file says it. */
export function read(glb: boolean, text: string): GltfRead {
  let said = text;
  let bin: Uint8Array | undefined;
  let bytes = new Uint8Array();
  try {
    if (glb) {
      bytes = bytesOf(text);
      const parts = glbParts(bytes);
      said = parts.json;
      bin = parts.bin;
    } else {
      bytes = new TextEncoder().encode(text);
    }
    return { glb, json: gltfOf(said), said, ...(bin ? { bin } : {}), bytes };
  } catch (error) {
    return { glb, said, bytes, failed: why(error) };
  }
}
/* the document with its asset changed; answers the keys the change is about */
export function changed(
  glb: boolean,
  text: string,
  by: (json: GltfJson) => readonly string[],
): { text: string; keys: readonly string[] } {
  const was = read(glb, text);
  if (!was.json) {
    throw new Error(`The file cannot be changed while it cannot be read: ${was.failed ?? 'it is no glTF asset'}.`);
  }
  const keys = by(was.json);
  return { text: glb ? base64Of(glbOf(JSON.stringify(was.json), was.bin)) : gltfText(was.json, text), keys };
}

/* what each picture of a material is called in the Properties: a PNG or JPEG file beside the model */
export const PICTURE_LABELS: Readonly<Record<Picture, string>> = {
  colour: 'Colour picture',
  roughness: 'Roughness picture',
  bumps: 'Bumps picture',
  shadows: 'Shadows picture',
  glow: 'Glow picture',
};
export const ICONS: Readonly<Record<Collection, string>> = {
  scenes: 'globe',
  nodes: 'shape-box',
  meshes: 'cube',
  materials: 'palette',
  textures: 'image',
  images: 'image',
  animations: 'motion',
  cameras: 'eye',
  skins: 'flow',
};
/* The rows of the tree of a model. */
export function nodeRows(outline: readonly Outline[], depth: number, rows: Row[]): Row[] {
  for (const one of outline) {
    rows.push({
      key: one.key,
      name: one.name,
      icon: one.carries.includes('camera')
        ? 'eye'
        : one.carries.includes('light')
          ? 'sparkle'
          : one.carries.includes('mesh')
            ? 'cube'
            : 'shape-box',
      note: one.carries.join(', ') || 'node',
      depth,
    });
    nodeRows(one.children, depth + 1, rows);
  }
  return rows;
}
export const listed = (json: GltfJson, collection: Collection, note: (index: number) => string): Row[] =>
  ((json[collection] as unknown[] | undefined) ?? []).map((_one, index) => ({
    key: keyOf(collection, index),
    name: nameOf(json, keyOf(collection, index)),
    icon: ICONS[collection],
    note: note(index),
    depth: 0,
  }));
