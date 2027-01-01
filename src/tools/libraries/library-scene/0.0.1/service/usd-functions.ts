/* What the agent can do with a USD scene. */
import type { AgentFunction } from '../../../../../core/platform/service/agent';
import { agentFunction as fn, numberArg, textArg, textsArg } from '../../../../../core/platform/service/agent-kit';
import {
  PLACE,
  PRIM,
  STARTS,
  TIME,
  boolArg,
  describeUsd,
  placeArgs,
  placedIn,
  sharesArg,
  timeArg,
  usdDone,
  usdWrong,
  withApis,
} from './describe-usd';
import { metaOf } from '../usd/read';
import { readUsd } from '../usd/read-usd';
import { PRIM_TYPES, UP_AXES } from '../usd/schema';
import {
  type Edited,
  addPrim,
  duplicatePrim,
  freeName,
  numberSaid,
  removePrims,
  renamePrim,
  setLayerMeta,
  textSaid,
  tupleSaid,
} from '../usd/prims';
import { keyPlace, referTo, stillPlace, unkeyPlace } from '../usd/edit';
import { timingOf } from '../usd/xform';
import { movePrim, setMaterialPicture, setProperty } from '../usd/materials';

export const usdFunctions: ReadonlyArray<AgentFunction<string>> = [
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
    'Has the color of a material read from a picture file of the project, or makes it a color alone again. A mesh shows the picture where it has texture coordinates (primvars:st).',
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
    'Sets the color a shape is drawn in, binds a material to a prim, or shows or hides it.',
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
      const color = sharesArg(args, 'color', 3);
      if (color) {
        const prim = readUsd(doc).byPath.get(path);
        const shader = prim?.type === 'Shader' || prim?.type.endsWith('Light');
        edited = setProperty(
          edited.text,
          path,
          shader
            ? { type: 'color3f', name: prim?.type === 'Shader' ? 'inputs:diffuseColor' : 'inputs:color' }
            : { type: 'color3f[]', name: 'primvars:displayColor' },
          shader ? tupleSaid(color) : `[${tupleSaid(color)}]`,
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
      meters_per_unit: { type: 'number', minimum: 0, description: 'How many meters a unit of the scene is: above 0.' },
      default_prim: {
        type: 'string',
        maxLength: 100,
        description: 'The name of the prim at the top that another file shows where it refers to this one.',
      },
      start_time: { type: 'number', description: 'The first time code.' },
      end_time: { type: 'number', description: 'The last time code.' },
      time_codes_per_second: {
        type: 'number',
        minimum: 0,
        description: 'How many time codes a second takes: above 0.',
      },
    },
    [],
    (doc, args) => {
      const stage = readUsd(doc).metadata;
      const [start, end] = (['start_time', 'end_time'] as const).map(
        (name, at) => numberArg(args, name) ?? metaOf(stage, at ? 'endTimeCode' : 'startTimeCode')?.value,
      );
      if (typeof start === 'number' && typeof end === 'number' && end < start) {
        throw new Error(`The stage would end at ${end}, before it starts at ${start}: give both where both change.`);
      }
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
