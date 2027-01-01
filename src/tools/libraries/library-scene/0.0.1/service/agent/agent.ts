/* What the scene tools offer the agent a person set (src/core/platform/service/agent.ts): a USD scene and a glTF model
   in words, each part with the key the functions take, and the functions that change them as the Toolbox, the Properties
   and the menus of the page do, through the same edits (usd/edit.ts, gltf/edit.ts). Every parameter is of its own type.
   Each change answers what it made, by its keys, and what is wrong afterwards. Nothing here reads a disk. */
import type { AgentForm, AgentParameter } from '../../../../../../core/platform/service/agent';
import { cut, describeUsd, round, triple } from '../describe-usd';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { usdFunctions } from '../usd-functions';
import { readUsd } from '../../usd/read-usd';
import { usdMeta } from './meta';
import { type GltfJson, type Outline, keyOf, nameOf, outlineOf } from '../../gltf/read';
import { assetFindings } from '../../gltf/asset-findings';
import { countsOf, durationOf, imageSource, placedOf } from '../../gltf/placed-of';

export const usdAgent: AgentForm<string> = {
  name: 'usd_scene',
  about:
    'A USD scene is a text layer of Universal Scene Description (.usda): prims in a tree, each named by its path as /World/Pump, with a type (Xform for a group, Mesh, Cube, Camera, lights, Material), attributes and a place from its parent. A prim can refer to another file of the project, a .gltf or .glb model or another .usda layer, which then shows in its place. Read it with read_scene first; positions are in the units of the scene and rotations in degrees about X, Y and Z.',
  read: source => source,
  write: doc => doc,
  unread: doc => readUsd(doc).findings.find(one => one.severity === 'error')?.message,
  describe: describeUsd,
  functions: withMeta(usdFunctions, usdMeta),
};

/* ---- glTF ---- */

/* a model as the agent works on it: its asset, and what its file was, to write it back the same way */
export interface Model {
  json: GltfJson;
  readonly was: string;
  readonly bin?: Uint8Array;
}
export const NODE: AgentParameter = {
  type: 'string',
  description: 'A node, by its key as read_model lists it, as nodes/3.',
};
export const MATERIAL: AgentParameter = {
  type: 'string',
  description: 'A material, by its key as read_model lists it, as materials/0.',
};
/* Why the agent cannot have what it asked of a model. */
export function gltfWrong(json: GltfJson, glb: boolean, bin?: Uint8Array): string {
  const found = assetFindings(json, glb, bin?.length);
  return found.length
    ? `\nWhat is wrong in the file:\n${found
        .slice(0, 20)
        .map(one => `- ${one.pointer || 'the model'}: ${one.message}`)
        .join('\n')}`
    : '';
}
/* A glTF model in words. */
export function describeGltf(model: Model, glb: boolean): string {
  const { json } = model;
  const lines = [
    `A glTF ${json.asset?.version ?? ''} model${glb ? ' in a GLB file' : ''}${json.asset?.generator ? `, made with ${json.asset.generator}` : ''}.`,
    'Nodes of the scene that shows, by their keys:',
  ];
  const walk = (outline: readonly Outline[], depth: number): void => {
    for (const one of outline) {
      const index = Number(one.key.split('/')[1]);
      const node = json.nodes?.[index];
      const placed = placedOf(node);
      const said: string[] = [];
      if (placed.translation.some(part => part !== 0)) {
        said.push(`at ${triple(placed.translation)}`);
      }
      if (placed.rotation.some(part => Math.abs(part) > 1e-6)) {
        said.push(`turned ${triple(placed.rotation)}`);
      }
      if (placed.scale.some(part => Math.abs(part - 1) > 1e-6)) {
        said.push(`scaled ${triple(placed.scale)}`);
      }
      if (node?.mesh !== undefined) {
        const material = json.meshes?.[node.mesh]?.primitives?.[0]?.material;
        said.push(
          `mesh ${keyOf('meshes', node.mesh)}${material === undefined ? '' : `, material ${keyOf('materials', material)}`}`,
        );
      }
      if (node?.camera !== undefined) {
        said.push('camera');
      }
      lines.push(`${'  '.repeat(depth)}- ${one.key} "${one.name}"${said.length ? `: ${said.join('; ')}` : ''}`);
      walk(one.children, depth + 1);
    }
  };
  walk(outlineOf(json), 0);
  const list = (title: string, rows: string[]): void => {
    if (rows.length) {
      lines.push(title, ...rows.map(row => `- ${row}`));
    }
  };
  list(
    'Meshes:',
    (json.meshes ?? []).map(
      (mesh, index) =>
        `${keyOf('meshes', index)} "${nameOf(json, keyOf('meshes', index))}": ${countsOf(json, mesh).triangles} triangles`,
    ),
  );
  list(
    'Materials:',
    (json.materials ?? []).map((material, index) => {
      const pbr = material.pbrMetallicRoughness;
      return `${keyOf('materials', index)} "${nameOf(json, keyOf('materials', index))}": base color ${triple(pbr?.baseColorFactor ?? [1, 1, 1, 1])}, metallic ${pbr?.metallicFactor ?? 1}, roughness ${pbr?.roughnessFactor ?? 1}`;
    }),
  );
  list(
    'Pictures:',
    (json.images ?? []).map(
      (image, index) =>
        `${keyOf('images', index)} "${nameOf(json, keyOf('images', index))}": ${image.uri && !image.uri.startsWith('data:') ? image.uri : imageSource(image)}`,
    ),
  );
  list(
    'Animations:',
    (json.animations ?? []).map(
      (animation, index) =>
        `${keyOf('animations', index)} "${nameOf(json, keyOf('animations', index))}": ${round(durationOf(json, animation))} seconds`,
    ),
  );
  return cut(lines) + gltfWrong(json, glb, model.bin);
}
