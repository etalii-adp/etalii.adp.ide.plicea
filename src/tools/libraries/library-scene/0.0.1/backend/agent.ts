/* What the scene tools offer the agent a person set (src/core/platform/service/agent.ts): a USD scene and a glTF model
   in words, each part with the key the functions take, and the functions that change them as the Toolbox, the Properties
   and the menus of the page do, through the same edits (usd/edit.ts, gltf/edit.ts). Every parameter is of its own type.
   Each change answers what it made, by its keys, and what is wrong afterwards. Nothing here reads a disk. */
import type { AgentDone, AgentForm, AgentFunction, AgentParameter } from '../../../../../core/platform/service/agent';
import {
  agentFunction as fn,
  numberArg,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../core/platform/service/agent-kit';
import { base64Of, bytesOf } from '../../../../../core/platform/base64';
import {
  addMaterial,
  addNode,
  ALPHA_MODES,
  assignMaterial,
  duplicateNode,
  moveNode,
  placeNode,
  removeAnimation,
  removeNodes,
  rename,
  PICTURES,
  setImageFile,
  setLook,
  setPicture,
  type Picture,
} from '../gltf/edit';
import { assetFindings } from '../gltf/findings';
import {
  countsOf,
  durationOf,
  glbOf,
  glbParts,
  gltfOf,
  gltfText,
  imageSource,
  keyOf,
  nameOf,
  outlineOf,
  placedOf,
  type GltfJson,
  type Outline,
} from '../gltf/read';
import {
  addPrim,
  duplicatePrim,
  freeName,
  keyPlace,
  movePrim,
  numberSaid,
  placePrim,
  referTo,
  removePrims,
  renamePrim,
  setLayerMeta,
  setMaterialPicture,
  setPrimMeta,
  setProperty,
  stillPlace,
  textSaid,
  tupleSaid,
  unkeyPlace,
  type Edited,
} from '../usd/edit';
import { filesNamed, layerFindings } from '../usd/findings';
import { assetsOf, metaOf, numbersOf, propertyOf, readUsd, textsOf, type UsdPrim } from '../usd/read';
import { labelOf, PRIM_TYPES, UP_AXES } from '../usd/schema';
import { timingOf, transformOf, type Simple } from '../usd/xform';
import { gltfMeta, usdMeta } from './meta';

type Args = Readonly<Record<string, unknown>>;
const three = (description: string): AgentParameter => ({
  type: 'array',
  items: { type: 'number' },
  minItems: 3,
  maxItems: 3,
  description,
});
function threeArg(args: Args, name: string): [number, number, number] | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every(one => typeof one === 'number' && Number.isFinite(one))
  ) {
    return [value[0] as number, value[1] as number, value[2] as number];
  }
  throw new Error(`${name} is three numbers.`);
}
function sharesArg(args: Args, name: string, count: number): number[] | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (
    Array.isArray(value) &&
    value.length === count &&
    value.every(one => typeof one === 'number' && one >= 0 && one <= 1)
  ) {
    return value as number[];
  }
  throw new Error(`${name} is ${count} numbers from 0 to 1.`);
}
const round = (value: number): number => Math.round(value * 1000) / 1000;
const triple = (values: readonly number[]): string => `(${values.map(round).join(', ')})`;
const MOST_LINES = 400;
const cut = (lines: string[]): string =>
  lines.length > MOST_LINES
    ? [...lines.slice(0, MOST_LINES), `(${lines.length - MOST_LINES} more lines are left out)`].join('\n')
    : lines.join('\n');

/* ---- USD ---- */

const PRIM: AgentParameter = {
  type: 'string',
  description: 'A prim, by its path as read_scene lists it, as /World/Pump.',
};
const usdWrong = (text: string): string => {
  const layer = readUsd(text);
  const found = [
    ...layer.findings,
    ...(layer.findings.some(one => one.severity === 'error') ? [] : layerFindings(layer)),
  ];
  return found.length
    ? `\nWhat is wrong in the file:\n${found
        .slice(0, 20)
        .map(one => `- line ${one.line}: ${one.message}`)
        .join('\n')}`
    : '';
};
const usdDone = (edited: Edited, said: string, label: string): AgentDone<string> => ({
  said: `${said}${edited.paths.length ? ` ${edited.paths.join(', ')}` : ''}.${usdWrong(edited.text)}`,
  document: edited.text,
  label,
});
function primLine(prim: UsdPrim, depth: number): string {
  const said: string[] = [];
  const transform = transformOf(prim);
  const simple = transform.simple;
  if (simple) {
    if (simple.translate.some(one => one !== 0)) {
      said.push(`at ${triple(simple.translate)}`);
    }
    if (simple.rotate.some(one => one !== 0)) {
      said.push(`turned ${triple(simple.rotate)}`);
    }
    if (simple.scale.some(one => one !== 1)) {
      said.push(`scaled ${triple(simple.scale)}`);
    }
  }
  if (transform.times.length) {
    said.push(
      `moves over time, with keys at ${transform.times.slice(0, 12).map(numberSaid).join(', ')}${transform.times.length > 12 ? ' and more' : ''}`,
    );
  }
  const files = ['references', 'payload'].flatMap(name => assetsOf(metaOf(prim.metadata, name)?.value));
  if (files.length) {
    said.push(`refers to ${files.map(one => one.asset + (one.prim ? `<${one.prim}>` : '')).join(', ')}`);
  }
  const apis = textsOf(metaOf(prim.metadata, 'apiSchemas')?.value);
  if (apis.length) {
    said.push(`has ${apis.join(', ')}`);
  }
  const mass = propertyOf(prim, 'physics:mass')?.value;
  if (typeof mass === 'number') {
    said.push(`mass ${mass} kg`);
  }
  const bound = propertyOf(prim, 'material:binding')?.targets?.[0];
  if (bound) {
    said.push(`material ${bound}`);
  }
  for (const [name, attribute] of Object.entries(PRIM_TYPES[prim.type]?.attributes ?? {})) {
    const value = propertyOf(prim, name)?.value;
    if (attribute.label && (typeof value === 'number' || typeof value === 'string') && name !== 'visibility') {
      said.push(`${name} ${value}`);
    }
  }
  const colour = numbersOf(
    propertyOf(prim, 'primvars:displayColor')?.value ?? propertyOf(prim, 'inputs:diffuseColor')?.value,
  );
  if (colour?.length === 3) {
    said.push(`colour ${triple(colour)}`);
  }
  if (textsOf(propertyOf(prim, 'visibility')?.value)[0] === 'invisible') {
    said.push('hidden');
  }
  return `${'  '.repeat(depth)}- ${prim.path} (${prim.specifier === 'def' ? '' : `${prim.specifier} `}${labelOf(prim.type)})${said.length ? `: ${said.join('; ')}` : ''}`;
}
function describeUsd(text: string): string {
  const layer = readUsd(text);
  const meta = (name: string): string => {
    const value = metaOf(layer.metadata, name)?.value;
    return typeof value === 'number' ? String(value) : (textsOf(value)[0] ?? '');
  };
  const lines = [
    `A USD scene (text layer). Up axis ${meta('upAxis') || 'Y'}, ${meta('metersPerUnit') || '0.01'} metres a unit, default prim ${meta('defaultPrim') || 'none'}${meta('endTimeCode') ? `, time codes ${meta('startTimeCode') || '0'} to ${meta('endTimeCode')} at ${meta('timeCodesPerSecond') || '24'} a second` : ''}.`,
    'Prims, by their paths:',
  ];
  const walk = (prims: readonly UsdPrim[], depth: number): void => {
    for (const prim of prims) {
      lines.push(primLine(prim, depth));
      walk(prim.children, depth + 1);
    }
  };
  walk(layer.prims, 0);
  const files = [...new Set(filesNamed(layer).map(one => `${one.asset} (${one.as})`))];
  if (files.length) {
    lines.push('Files it refers to:', ...files.map(one => `- ${one}`));
  }
  return cut(lines) + usdWrong(text);
}
/* the properties a new prim of a type starts with, so that it shows */
const STARTS: Readonly<Record<string, readonly string[]>> = {
  Cube: ['double size = 1'],
  Sphere: ['double radius = 0.5'],
  Cylinder: ['double radius = 0.5', 'double height = 1', 'uniform token axis = "Y"'],
  Cone: ['double radius = 0.5', 'double height = 1', 'uniform token axis = "Y"'],
  Capsule: ['double radius = 0.25', 'double height = 1', 'uniform token axis = "Y"'],
  Camera: ['float focalLength = 35'],
  DistantLight: ['float inputs:intensity = 3'],
  SphereLight: ['float inputs:intensity = 30', 'float inputs:radius = 0.1'],
  DomeLight: ['float inputs:intensity = 1'],
};
/* where the arguments say a prim is, how it is turned and how large it is: only what is given */
function placeArgs(args: Args): Partial<Simple> {
  const position = threeArg(args, 'position');
  const rotation = threeArg(args, 'rotation');
  const scale = threeArg(args, 'scale');
  return {
    ...(position ? { translate: position } : {}),
    ...(rotation ? { rotate: rotation } : {}),
    ...(scale ? { scale } : {}),
  };
}
function timeArg(args: Args, required: boolean): number | undefined {
  const time = args['time'];
  if (typeof time === 'number' && Number.isFinite(time)) {
    return time;
  }
  if (required || time !== undefined) {
    throw new Error('time is a time code of the scene, a number.');
  }
  return undefined;
}
function placedIn(text: string, path: string, args: Args): Edited {
  const to = placeArgs(args);
  return Object.keys(to).length ? placePrim(text, path, to, timeArg(args, false)) : { text, paths: [path] };
}
const TIME = {
  type: 'number',
  minimum: -1e9,
  maximum: 1e9,
  description: 'The time code: the stage counts them from its start, 24 a second unless it says another number.',
} as const;
const PLACE = {
  position: three('Where it is, from its parent: x, y and z in the units of the scene.'),
  rotation: three('How it is turned about X, Y and Z, in degrees.'),
  scale: three('How large it is along X, Y and Z: 1 is its own size.'),
};
function withApis(text: string, path: string, wanted: Readonly<Record<string, boolean | undefined>>): Edited {
  const prim = readUsd(text).byPath.get(path);
  const now = prim ? textsOf(metaOf(prim.metadata, 'apiSchemas')?.value) : [];
  let next = [...now];
  for (const [api, on] of Object.entries(wanted)) {
    if (on === true && !next.includes(api)) {
      next.push(api);
    } else if (on === false) {
      next = next.filter(one => one !== api);
    }
  }
  return setPrimMeta(text, path, 'apiSchemas', next.length ? `[${next.map(textSaid).join(', ')}]` : null, 'prepend');
}
function boolArg(args: Args, name: string): boolean | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  throw new Error(`${name} is true or false.`);
}

const usdFunctions: ReadonlyArray<AgentFunction<string>> = [
  fn(
    'read_scene',
    'Reads the scene: its stage, every prim by its path with its type, place and what it refers to, the files it names, and what is wrong in it.',
    {},
    [],
    doc => ({ said: describeUsd(doc) }),
  ),
  fn(
    'read_prim',
    'Reads one prim as the USD text it is written as, with everything under it.',
    { prim: PRIM },
    ['prim'],
    (doc, args) => {
      const prim = readUsd(doc).byPath.get(textArg(args, 'prim'));
      if (!prim) {
        throw new Error(`The scene has no prim "${textArg(args, 'prim')}".`);
      }
      const text = doc.slice(prim.span.start, prim.span.end);
      return { said: text.length > 20000 ? `${text.slice(0, 20000)}\n(cut off here)` : text };
    },
  ),
  fn(
    'add_prim',
    'Adds a prim under a parent: a group (Xform), a shape (Cube, Sphere, Cylinder, Cone, Capsule), a Camera, a light (DistantLight, SphereLight, DomeLight), a Scope or any other type of USD.',
    {
      type: { type: 'string', enum: Object.keys(PRIM_TYPES), description: 'The type of the prim.' },
      name: {
        type: 'string',
        maxLength: 100,
        description: 'Its name: letters, digits and _, not starting with a digit. Another is taken where it is in use.',
      },
      parent: {
        type: 'string',
        description: 'The prim to put it under, by its path; the top of the scene where not given.',
      },
      ...PLACE,
    },
    ['type', 'name'],
    (doc, args) => {
      const type = textArg(args, 'type');
      const parent = textArg(args, 'parent', true);
      const name = freeName(readUsd(doc), parent, textArg(args, 'name'));
      const made = addPrim(doc, parent, { type, name, properties: STARTS[type] ?? [] });
      const placed = placedIn(made.text, made.paths[0] ?? '', args);
      return usdDone({ text: placed.text, paths: made.paths }, 'Added', `Add ${name}`);
    },
  ),
  fn(
    'add_model',
    'Adds a group that refers to a model file of the project (.gltf, .glb or .usda), by its path from the folder of the scene, so that the model shows in the scene.',
    {
      file: {
        type: 'string',
        minLength: 1,
        maxLength: 500,
        description: 'The file, by its path from the folder of the scene, as ./models/pump.glb.',
      },
      name: { type: 'string', maxLength: 100, description: 'What the group is called.' },
      parent: {
        type: 'string',
        description: 'The prim to put it under, by its path; the top of the scene where not given.',
      },
      prim: {
        type: 'string',
        description: 'Of a .usda file, the prim of it to show, by its path; its default prim where not given.',
      },
      ...PLACE,
    },
    ['file', 'name'],
    (doc, args) => {
      const parent = textArg(args, 'parent', true);
      const name = freeName(readUsd(doc), parent, textArg(args, 'name'));
      const made = addPrim(doc, parent, { type: 'Xform', name });
      const path = made.paths[0] ?? '';
      const referred = referTo(made.text, path, textArg(args, 'file'), textArg(args, 'prim', true) || undefined);
      const placed = placedIn(referred.text, path, args);
      return usdDone({ text: placed.text, paths: [path] }, 'Added', `Add ${name}`);
    },
  ),
  fn(
    'place_prim',
    'Moves, turns or scales a prim; what is not given stays as it is. A prim that moves over time is placed at a time code, which sets a key there.',
    { prim: PRIM, ...PLACE, time: TIME },
    ['prim'],
    (doc, args) => usdDone(placedIn(doc, textArg(args, 'prim'), args), 'Placed', 'Place a prim'),
  ),
  fn(
    'set_key',
    'Sets a key of a prim at a time code: where it is, how it is turned and how large it is there, as given or else as it is at that time. Between its keys the prim moves evenly, so two keys make it move.',
    { prim: PRIM, time: TIME, ...PLACE },
    ['prim', 'time'],
    (doc, args) =>
      usdDone(
        keyPlace(doc, textArg(args, 'prim'), timeArg(args, true) ?? 0, placeArgs(args)),
        'Set a key of',
        'Set a key',
      ),
  ),
  fn(
    'remove_key',
    'Takes the key of a prim at a time code away. Without time, the prim stands still from then on, as it is at the start of the stage.',
    { prim: PRIM, time: TIME },
    ['prim'],
    (doc, args) => {
      const time = timeArg(args, false);
      const path = textArg(args, 'prim');
      return usdDone(
        time === undefined ? stillPlace(doc, path, timingOf(readUsd(doc)).start) : unkeyPlace(doc, path, time),
        time === undefined ? 'Made still' : 'Took a key of',
        'Remove a key',
      );
    },
  ),
  fn(
    'set_attribute',
    'Sets an attribute of a prim to a value written as USD writes it, or takes the attribute away.',
    {
      prim: PRIM,
      type: {
        type: 'string',
        maxLength: 60,
        description: 'The type it is written as: double, float, token, color3f, point3f[], rel and so on.',
      },
      name: { type: 'string', maxLength: 200, description: 'Its name, as radius or inputs:intensity.' },
      value: {
        type: 'string',
        maxLength: 100000,
        description:
          'The value as USD text: 0.5, "Y", (1, 0, 0), [(0, 0, 0), (1, 0, 0)], </World/Looks/Red>. Left out, the attribute is taken away.',
      },
    },
    ['prim', 'type', 'name'],
    (doc, args) =>
      usdDone(
        setProperty(
          doc,
          textArg(args, 'prim'),
          { type: textArg(args, 'type'), name: textArg(args, 'name') },
          textArg(args, 'value', true) || null,
        ),
        'Set on',
        'Set an attribute',
      ),
  ),
  fn(
    'set_material_picture',
    'Has the colour of a material read from a picture file of the project, or makes it a colour alone again. A mesh shows the picture where it has texture coordinates (primvars:st).',
    {
      material: { type: 'string', maxLength: 500, description: 'The Material prim, by its path.' },
      file: {
        type: 'string',
        maxLength: 500,
        description:
          'The picture, by its path from the folder of the scene, as ./textures/gravel.png. Left out, the picture is taken away.',
      },
    },
    ['material'],
    (doc, args) =>
      usdDone(
        setMaterialPicture(doc, textArg(args, 'material'), textArg(args, 'file', true) || null),
        'Set the picture of',
        'Set the picture of a material',
      ),
  ),
  fn(
    'set_look',
    'Sets the colour a shape is drawn in, binds a material to a prim, or shows or hides it.',
    {
      prim: PRIM,
      color: {
        type: 'array',
        items: { type: 'number', minimum: 0, maximum: 1 },
        minItems: 3,
        maxItems: 3,
        description: 'Red, green and blue, each from 0 to 1.',
      },
      material: { type: 'string', description: 'A Material prim, by its path; "" takes the binding away.' },
      visible: { type: 'boolean', description: 'Whether it shows.' },
    },
    ['prim'],
    (doc, args) => {
      const path = textArg(args, 'prim');
      let edited: Edited = { text: doc, paths: [path] };
      const colour = sharesArg(args, 'color', 3);
      if (colour) {
        const prim = readUsd(doc).byPath.get(path);
        const shader = prim?.type === 'Shader' || prim?.type.endsWith('Light');
        edited = setProperty(
          edited.text,
          path,
          shader
            ? { type: 'color3f', name: prim?.type === 'Shader' ? 'inputs:diffuseColor' : 'inputs:color' }
            : { type: 'color3f[]', name: 'primvars:displayColor' },
          shader ? tupleSaid(colour) : `[${tupleSaid(colour)}]`,
        );
      }
      if (typeof args['material'] === 'string') {
        const material = args['material'].trim();
        edited = setProperty(
          edited.text,
          path,
          { type: 'rel', name: 'material:binding' },
          material ? `<${material}>` : null,
        );
      }
      const visible = boolArg(args, 'visible');
      if (visible !== undefined) {
        edited = setProperty(
          edited.text,
          path,
          { type: 'token', name: 'visibility' },
          visible ? null : textSaid('invisible'),
        );
      }
      return usdDone({ text: edited.text, paths: [path] }, 'Set the look of', 'Set a look');
    },
  ),
  fn(
    'set_physics',
    'Makes a prim a rigid body that moves under physics, a collider others collide with, or neither, and sets its mass.',
    {
      prim: PRIM,
      rigid_body: { type: 'boolean', description: 'Whether it is a rigid body.' },
      collider: { type: 'boolean', description: 'Whether others collide with it.' },
      mass: { type: 'number', minimum: 0, description: 'Its mass in kilograms.' },
    },
    ['prim'],
    (doc, args) => {
      const path = textArg(args, 'prim');
      const mass = numberArg(args, 'mass');
      let edited = withApis(doc, path, {
        PhysicsRigidBodyAPI: boolArg(args, 'rigid_body'),
        PhysicsCollisionAPI: boolArg(args, 'collider'),
        ...(mass === undefined ? {} : { PhysicsMassAPI: true }),
      });
      if (mass !== undefined) {
        edited = setProperty(edited.text, path, { type: 'float', name: 'physics:mass' }, numberSaid(mass));
      }
      return usdDone({ text: edited.text, paths: [path] }, 'Set the physics of', 'Set physics');
    },
  ),
  fn(
    'rename_prim',
    'Renames a prim; every path of the scene that leads to it or under it follows.',
    { prim: PRIM, name: { type: 'string', minLength: 1, maxLength: 100, description: 'Its new name.' } },
    ['prim', 'name'],
    (doc, args) =>
      usdDone(renamePrim(doc, textArg(args, 'prim'), textArg(args, 'name')), 'Renamed to', 'Rename a prim'),
  ),
  fn(
    'move_prim',
    'Puts a prim, with everything under it, under another prim or at the top of the scene.',
    {
      prim: PRIM,
      parent: { type: 'string', description: 'The prim to put it under, by its path; "" for the top of the scene.' },
    },
    ['prim', 'parent'],
    (doc, args) =>
      usdDone(movePrim(doc, textArg(args, 'prim'), textArg(args, 'parent', true)), 'Moved to', 'Move a prim'),
  ),
  fn(
    'duplicate_prim',
    'Copies a prim, with everything under it, beside itself under another name.',
    { prim: PRIM },
    ['prim'],
    (doc, args) => usdDone(duplicatePrim(doc, textArg(args, 'prim')), 'Copied as', 'Copy a prim'),
  ),
  fn(
    'remove_prims',
    'Removes prims, each with everything under it.',
    {
      prims: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        maxItems: 200,
        description: 'The prims, by their paths.',
      },
    },
    ['prims'],
    (doc, args) => {
      const edited = removePrims(doc, textsArg(args, 'prims'));
      return {
        said: `Removed ${textsArg(args, 'prims').join(', ')}.${usdWrong(edited.text)}`,
        document: edited.text,
        label: 'Remove prims',
      };
    },
  ),
  fn(
    'set_stage',
    'Sets what the stage says of itself; what is not given stays as it is.',
    {
      up_axis: { type: 'string', enum: [...UP_AXES], description: 'Which axis points up.' },
      meters_per_unit: { type: 'number', minimum: 0, description: 'How many metres a unit of the scene is.' },
      default_prim: {
        type: 'string',
        maxLength: 100,
        description: 'The name of the prim at the top that another file shows where it refers to this one.',
      },
      start_time: { type: 'number', description: 'The first time code.' },
      end_time: { type: 'number', description: 'The last time code.' },
      time_codes_per_second: { type: 'number', minimum: 0, description: 'How many time codes a second takes.' },
    },
    [],
    (doc, args) => {
      let text = doc;
      const set = (name: string, value: string | undefined): void => {
        if (value !== undefined) {
          text = setLayerMeta(text, name, value).text;
        }
      };
      const number = (name: string): string | undefined => {
        const value = numberArg(args, name);
        return value === undefined ? undefined : numberSaid(value);
      };
      set('upAxis', textArg(args, 'up_axis', true) ? textSaid(textArg(args, 'up_axis')) : undefined);
      set('metersPerUnit', number('meters_per_unit'));
      set('defaultPrim', textArg(args, 'default_prim', true) ? textSaid(textArg(args, 'default_prim')) : undefined);
      set('startTimeCode', number('start_time'));
      set('endTimeCode', number('end_time'));
      set('timeCodesPerSecond', number('time_codes_per_second'));
      return { said: `Set the stage.${usdWrong(text)}`, document: text, label: 'Set the stage' };
    },
  ),
];

export const usdAgent: AgentForm<string> = {
  name: 'usd_scene',
  about:
    'A USD scene is a text layer of Universal Scene Description (.usda): prims in a tree, each named by its path as /World/Pump, with a type (Xform for a group, Mesh, Cube, Camera, lights, Material), attributes and a place from its parent. A prim can refer to another file of the project, a .gltf or .glb model or another .usda layer, which then shows in its place. Read it with read_scene first; positions are in the units of the scene and rotations in degrees about X, Y and Z.',
  read: source => source,
  write: doc => doc,
  describe: describeUsd,
  functions: withMeta(usdFunctions, usdMeta),
};

/* ---- glTF ---- */

/* a model as the agent works on it: its asset, and what its file was, to write it back the same way */
interface Model {
  json: GltfJson;
  readonly was: string;
  readonly bin?: Uint8Array;
}
const NODE: AgentParameter = { type: 'string', description: 'A node, by its key as read_model lists it, as nodes/3.' };
const MATERIAL: AgentParameter = {
  type: 'string',
  description: 'A material, by its key as read_model lists it, as materials/0.',
};
function gltfWrong(json: GltfJson, glb: boolean, bin?: Uint8Array): string {
  const found = assetFindings(json, glb, bin?.length);
  return found.length
    ? `\nWhat is wrong in the file:\n${found
        .slice(0, 20)
        .map(one => `- ${one.pointer || 'the model'}: ${one.message}`)
        .join('\n')}`
    : '';
}
function describeGltf(model: Model, glb: boolean): string {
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
      return `${keyOf('materials', index)} "${nameOf(json, keyOf('materials', index))}": base colour ${triple(pbr?.baseColorFactor ?? [1, 1, 1, 1])}, metallic ${pbr?.metallicFactor ?? 1}, roughness ${pbr?.roughnessFactor ?? 1}`;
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
    base_color: {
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
    const baseColor = sharesArg(args, 'base_color', 4);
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
      'rename',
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
            'What the picture is for: colour (base colour), roughness (metallic and roughness), bumps (a normal map), shadows (occlusion) or glow (emissive).',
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
  'A glTF model holds nodes in a tree, each with a place from its parent and maybe a mesh or a camera, and beside them its meshes, materials, pictures and animations. Every part is named by a key as nodes/3 or materials/0. Read it with read_model first; positions are in metres, Y up, and rotations in degrees about X, Y and Z. The geometry of a mesh is not changed here.';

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
