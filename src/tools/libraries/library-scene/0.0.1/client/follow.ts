/* Where the parts of a scene went when somebody else changed its file: a prim is called by its path, which is another
   once it or what holds it is renamed; a part of a glTF model is called by its place in the list it is in, which is
   another once one before it is gone, so it is known again by what the file holds of it. */
import { type FilePart, type Followed, followParts } from '../../../../../core/client/portal/tool/kit';
import { type Collection, type GltfJson, COLLECTIONS, keyOf } from '../gltf/read';
import { eachPrim, parentPath, readUsd } from '../usd/read-usd';
import type { Box } from './adapters/adapter';
import { read } from './adapters/gltf-adapter';

/** Where the prims of a USD scene went. */
export const followPrims: Followed<Box> = followParts<Box>(({ text }) =>
  eachPrim(readUsd(text)).map(({ path, span, nameSpan }) => ({
    element: path,
    within: parentPath(path) || undefined,
    id: path,
    /* what it says but its name, so that one that was renamed is known again */
    says: text.slice(span.start, nameSpan.start) + text.slice(nameSpan.end, span.end),
  })),
);

/* the members that name something else of the file by its place, which moves with whatever is taken away */
const REFERENCES: ReadonlySet<string> = new Set([
  'bufferView',
  'camera',
  'children',
  'indices',
  'input',
  'inverseBindMatrices',
  'joints',
  'light',
  'material',
  'mesh',
  'node',
  'nodes',
  'output',
  'sampler',
  'skeleton',
  'skin',
  'source',
]);
/* what a part holds itself, without the places of others */
const ownOf = (part: unknown): string =>
  JSON.stringify(part, (member, value: unknown) =>
    REFERENCES.has(member) || (member === 'index' && typeof value === 'number') ? undefined : value,
  );
/* the shape of a mesh, by the size of what its parts are made of */
const shapeOf = (json: GltfJson, mesh: number): string =>
  ownOf(
    (json.meshes?.[mesh]?.primitives ?? []).map(({ attributes }) => {
      const { count, min, max } = json.accessors?.[attributes?.['POSITION'] ?? -1] ?? {};
      return { count, min, max };
    }),
  );
/* the node each node of a model is under */
function holdersOf(json: GltfJson): ReadonlyMap<number, number> {
  const holders = new Map<number, number>();
  for (const [index, node] of (json.nodes ?? []).entries()) {
    for (const child of node.children ?? []) {
      holders.set(child, index);
    }
  }
  return holders;
}
function partsOf(json: GltfJson): FilePart[] {
  const holders = holdersOf(json);
  const says = (collection: Collection, part: unknown, index: number): string => {
    if (collection === 'meshes') {
      const { name } = json.meshes?.[index] ?? {};
      return `${ownOf({ name })}${shapeOf(json, index)}`;
    }
    const mesh = collection === 'nodes' ? json.nodes?.[index]?.mesh : undefined;
    return `${ownOf(part)}${mesh === undefined ? '' : `${json.meshes?.[mesh]?.name ?? ''}${shapeOf(json, mesh)}`}`;
  };
  return COLLECTIONS.flatMap(collection => [
    { element: collection, id: collection, fixed: true, says: '' },
    ...((json[collection] as unknown[] | undefined) ?? []).map((part, index) => {
      const holder = collection === 'nodes' ? holders.get(index) : undefined;
      return {
        element: keyOf(collection, index),
        within: holder === undefined ? collection : keyOf('nodes', holder),
        says: says(collection, part, index),
      };
    }),
  ]);
}
/** Where the parts of a glTF model went: of a .gltf file, or of a .glb file where glb is true. */
export const followModel = (glb: boolean): Followed<Box> =>
  followParts<Box>(({ text }) => {
    const { json } = read(glb, text);
    return json ? partsOf(json) : [];
  });
