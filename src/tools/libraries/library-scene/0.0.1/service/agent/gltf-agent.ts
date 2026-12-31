/* What the agent can do with a glTF model. */
import type {
  AgentDone,
  AgentForm,
  AgentFunction,
  AgentParameter,
} from '../../../../../../core/platform/service/agent';
import { MATERIAL, type Model, NODE, describeGltf, gltfWrong } from './agent';
import { type Args, PLACE, boolArg, sharesArg, threeArg } from '../describe-usd';
import {
  ALPHA_MODES,
  addMaterial,
  addNode,
  duplicateNode,
  moveNode,
  placeNode,
  removeNodes,
  rename,
  setLook,
} from '../../gltf/nodes';
import {
  agentFunction as fn,
  numberArg,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { PICTURES, type Picture, assignMaterial, removeAnimation, setImageFile, setPicture } from '../../gltf/edit';
import { glbOf, glbParts, gltfOf, gltfText } from '../../gltf/read';
import { base64Of, bytesOf } from '../../../../../../core/platform/texts/base64';
import { gltfMeta } from './meta';

function gltfFunctions(glb: boolean): ReadonlyArray<AgentFunction<Model>> {
  const done = (model: Model, keys: readonly string[], said: string, label: string): AgentDone<Model> => ({
    said: `${said}${keys.length ? ` ${keys.join(', ')}` : ''}.${gltfWrong(model.json, glb, model.bin)}`,
    document: model,
    label,
  });
  /* the model with its asset copied, which a function changes */
  const copy = (model: Model): Model => ({ ...model, json: structuredClone(model.json) });
  const placing = (args: Args) => {
    const translation = threeArg(args, 'position');
    const rotation = threeArg(args, 'rotation');
    const scale = threeArg(args, 'scale');
    return { ...(translation ? { translation } : {}), ...(rotation ? { rotation } : {}), ...(scale ? { scale } : {}) };
  };
  const LOOKS = {
    base_colour: {
      type: 'array',
      items: { type: 'number', minimum: 0, maximum: 1 },
      minItems: 4,
      maxItems: 4,
      description: 'Red, green, blue and how much shows, each from 0 to 1.',
    },
    metallic: { type: 'number', minimum: 0, maximum: 1, description: 'How much of a metal it is.' },
    roughness: { type: 'number', minimum: 0, maximum: 1, description: 'How rough it is: 0 mirrors, 1 is dull.' },
    emissive: {
      type: 'array',
      items: { type: 'number', minimum: 0, maximum: 1 },
      minItems: 3,
      maxItems: 3,
      description: 'The red, green and blue it glows in.',
    },
    alpha_mode: {
      type: 'string',
      enum: [...ALPHA_MODES],
      description: 'Whether it is see-through: never, cut out, or blended.',
    },
    double_sided: { type: 'boolean', description: 'Whether both sides of its faces show.' },
  } satisfies Readonly<Record<string, AgentParameter>>;
  const lookOf = (args: Args) => {
    const baseColor = sharesArg(args, 'base_colour', 4);
    const emissive = sharesArg(args, 'emissive', 3);
    const metallic = numberArg(args, 'metallic');
    const roughness = numberArg(args, 'roughness');
    const alphaMode = textArg(args, 'alpha_mode', true);
    const doubleSided = boolArg(args, 'double_sided');
    return {
      ...(baseColor ? { baseColor } : {}),
      ...(emissive ? { emissive } : {}),
      ...(metallic === undefined ? {} : { metallic }),
      ...(roughness === undefined ? {} : { roughness }),
      ...(alphaMode ? { alphaMode } : {}),
      ...(doubleSided === undefined ? {} : { doubleSided }),
    };
  };
  return [
    fn(
      'read_model',
      'Reads the model: its nodes by their keys with their places, and its meshes, materials, pictures and animations, and what is wrong in it.',
      {},
      [],
      doc => ({ said: describeGltf(doc, glb) }),
    ),
    fn(
      'add_node',
      'Adds a node under a node or to the scene; it can carry a mesh of the model, so that the mesh shows once more.',
      {
        name: { type: 'string', minLength: 1, maxLength: 200, description: 'What it is called.' },
        parent: { type: 'string', description: 'The node to put it under, by its key; the scene where not given.' },
        mesh: { type: 'string', description: 'A mesh of the model it shows, by its key as meshes/0.' },
        ...PLACE,
      },
      ['name'],
      (doc, args) => {
        const model = copy(doc);
        const mesh = textArg(args, 'mesh', true);
        const keys = addNode(model.json, textArg(args, 'parent', true), {
          name: textArg(args, 'name'),
          ...(mesh ? { mesh } : {}),
        });
        placeNode(model.json, keys[0] ?? '', placing(args));
        return done(model, keys, 'Added', 'Add a node');
      },
    ),
    fn(
      'place_node',
      'Moves, turns or scales a node; what is not given stays as it is.',
      { node: NODE, ...PLACE },
      ['node'],
      (doc, args) => {
        const model = copy(doc);
        return done(model, placeNode(model.json, textArg(args, 'node'), placing(args)), 'Placed', 'Place a node');
      },
    ),
    fn(
      'move_node',
      'Puts a node, with everything under it, under another node or in the scene.',
      {
        node: NODE,
        parent: { type: 'string', description: 'The node to put it under, by its key; "" for the scene.' },
      },
      ['node', 'parent'],
      (doc, args) => {
        const model = copy(doc);
        return done(
          model,
          moveNode(model.json, textArg(args, 'node'), textArg(args, 'parent', true)),
          'Moved',
          'Move a node',
        );
      },
    ),
    fn(
      'duplicate_node',
      'Copies a node, with everything under it, beside itself.',
      { node: NODE },
      ['node'],
      (doc, args) => {
        const model = copy(doc);
        return done(model, duplicateNode(model.json, textArg(args, 'node')), 'Copied as', 'Copy a node');
      },
    ),
    fn(
      'remove_nodes',
      'Removes nodes, each with everything under it. The keys of the nodes after them change: read the model again before the next change.',
      {
        nodes: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          maxItems: 200,
          description: 'The nodes, by their keys.',
        },
      },
      ['nodes'],
      (doc, args) => {
        const model = copy(doc);
        removeNodes(model.json, textsArg(args, 'nodes'));
        return done(model, [], `Removed ${textsArg(args, 'nodes').join(', ')}`, 'Remove nodes');
      },
    ),
    fn(
      'rename_part',
      'Renames a node, a mesh, a material, a picture, an animation or a scene.',
      {
        part: { type: 'string', description: 'What to rename, by its key, as nodes/3 or materials/0.' },
        name: { type: 'string', maxLength: 200, description: 'Its new name.' },
      },
      ['part', 'name'],
      (doc, args) => {
        const model = copy(doc);
        return done(model, rename(model.json, textArg(args, 'part'), textArg(args, 'name')), 'Renamed', 'Rename');
      },
    ),
    fn(
      'add_material',
      'Adds a material to the model, which assign_material gives to a node.',
      { name: { type: 'string', minLength: 1, maxLength: 200, description: 'What it is called.' }, ...LOOKS },
      ['name'],
      (doc, args) => {
        const model = copy(doc);
        return done(model, addMaterial(model.json, textArg(args, 'name'), lookOf(args)), 'Added', 'Add a material');
      },
    ),
    fn(
      'set_material',
      'Sets the look of a material; what is not given stays as it is.',
      { material: MATERIAL, ...LOOKS },
      ['material'],
      (doc, args) => {
        const model = copy(doc);
        return done(model, setLook(model.json, textArg(args, 'material'), lookOf(args)), 'Set', 'Set a material');
      },
    ),
    fn(
      'assign_material',
      'Gives the mesh a node carries a material. Every node that carries the same mesh shows it.',
      { node: NODE, material: MATERIAL },
      ['node', 'material'],
      (doc, args) => {
        const model = copy(doc);
        return done(
          model,
          assignMaterial(model.json, textArg(args, 'node'), textArg(args, 'material')),
          'Assigned to',
          'Assign a material',
        );
      },
    ),
    fn(
      'remove_animation',
      'Removes an animation.',
      { animation: { type: 'string', description: 'The animation, by its key as animations/0.' } },
      ['animation'],
      (doc, args) => {
        const model = copy(doc);
        removeAnimation(model.json, textArg(args, 'animation'));
        return done(model, [], `Removed ${textArg(args, 'animation')}`, 'Remove an animation');
      },
    ),
    fn(
      'set_image_file',
      'Sets the file a picture of the model is read from, by its path from the folder of the model.',
      {
        image: { type: 'string', description: 'The picture, by its key as images/0.' },
        file: { type: 'string', minLength: 1, maxLength: 500, description: 'The file, as textures/steel.png.' },
      },
      ['image', 'file'],
      (doc, args) => {
        const model = copy(doc);
        return done(
          model,
          setImageFile(model.json, textArg(args, 'image'), textArg(args, 'file')),
          'Set the file of',
          'Set a picture file',
        );
      },
    ),
    fn(
      'set_picture',
      'Gives a material a picture read from a PNG or JPEG file beside the model, or takes that picture away. A mesh shows it where it has texture coordinates.',
      {
        material: { type: 'string', description: 'The material, by its key as materials/0.' },
        picture: {
          type: 'string',
          enum: [...PICTURES],
          description:
            'What the picture is for: colour (base color), roughness (metallic and roughness), bumps (a normal map), shadows (occlusion) or glow (emissive).',
        },
        file: {
          type: 'string',
          maxLength: 500,
          description:
            'The file, by its path from the folder of the model, as textures/steel.png. Left out, the picture is taken away.',
        },
      },
      ['material', 'picture'],
      (doc, args) => {
        const model = copy(doc);
        const file = textArg(args, 'file', true);
        const picture = textArg(args, 'picture');
        if (!(PICTURES as readonly string[]).includes(picture)) {
          throw new Error(`picture is one of ${PICTURES.join(', ')}.`);
        }
        return done(
          model,
          setPicture(model.json, textArg(args, 'material'), picture as Picture, file || null),
          file ? 'Gave a picture to' : 'Took a picture of',
          'Set a picture of a material',
        );
      },
    ),
  ];
}

const ABOUT =
  'A glTF model holds nodes in a tree, each with a place from its parent and maybe a mesh or a camera, and beside them its meshes, materials, pictures and animations. Every part is named by a key as nodes/3 or materials/0. Read it with read_model first; positions are in meters, Y up, and rotations in degrees about X, Y and Z. The geometry of a mesh is not changed here.';

/** The agent statement of a .gltf file (its JSON as text) or a .glb file (the file as base64). */
export const gltfAgent = (glb: boolean): AgentForm<Model> => ({
  name: glb ? 'glb_model' : 'gltf_model',
  about: ABOUT,
  read: source => {
    if (glb) {
      const parts = glbParts(bytesOf(source));
      return { json: gltfOf(parts.json), was: source, ...(parts.bin ? { bin: parts.bin } : {}) };
    }
    return { json: gltfOf(source), was: source };
  },
  write: model => (glb ? base64Of(glbOf(JSON.stringify(model.json), model.bin)) : gltfText(model.json, model.was)),
  describe: model => describeGltf(model, glb),
  functions: withMeta(gltfFunctions(glb), gltfMeta),
});
