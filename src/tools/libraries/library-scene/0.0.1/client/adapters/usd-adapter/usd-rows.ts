/* The rows of the tree of a USD scene, and the physics a prim has. */
import { type PrimGroup, groupOf, labelOf } from '../../../usd/schema';
import { type UsdLayer, type UsdPrim, assetsOf, metaOf, numbersOf, propertyOf, textsOf } from '../../../usd/read';
import { type Box, type Moment, type Row, shown, typedNumber, why } from '../adapter';
import { eachPrim, parentPath, readUsd } from '../../../usd/read-usd';
import {
  type Named,
  type PropGroup,
  type PropRow,
  type Sheets,
  numbered,
} from '../../../../../../../core/client/portal/tool/kit';
import { type Edited, addPrim, freeName, numberSaid } from '../../../usd/prims';
import { setProperty } from '../../../usd/materials';
import { placePrim, referTo } from '../../../usd/edit';
import { type Simple, codeAfter, timingOf, transformOf } from '../../../usd/xform';
import type { Three } from '../../three';
import type { Physical } from '../../physics';

export const STAGE = '/';
export const FILE = 'file:';
export const ICONS: Readonly<Record<PrimGroup, string>> = {
  group: 'shape-box',
  geometry: 'cube',
  camera: 'eye',
  light: 'sparkle',
  shading: 'palette',
  skeleton: 'flow',
  physics: 'target',
  other: 'shape-oval',
};
export const BODY = 'PhysicsRigidBodyAPI';
export const COLLIDER = 'PhysicsCollisionAPI';
export const MASS = 'PhysicsMassAPI';

export const apisOf = (prim: UsdPrim): readonly string[] => textsOf(metaOf(prim.metadata, 'apiSchemas')?.value);
export const moves = (prim: UsdPrim): boolean => prim.properties.some(one => one.written === 'timeSamples');
export const physical = (prim: UsdPrim): boolean =>
  groupOf(prim.type) === 'physics' || apisOf(prim).some(one => one.startsWith('Physics'));
export const refers = (prim: UsdPrim): string =>
  ['references', 'payload'].flatMap(name => assetsOf(metaOf(prim.metadata, name)?.value)).map(one => one.asset)[0] ??
  '';
export const hidden = (prim: UsdPrim): boolean => textsOf(propertyOf(prim, 'visibility')?.value)[0] === 'invisible';

function rowOf(prim: UsdPrim, depth: number): Row {
  const file = refers(prim);
  return {
    key: prim.path,
    name: prim.name,
    icon: file ? 'globe' : ICONS[groupOf(prim.type)],
    note: file ? file.slice(file.lastIndexOf('/') + 1) : labelOf(prim.type),
    depth,
    dim: hidden(prim) || prim.specifier !== 'def',
  };
}
/* The rows of the tree of a scene. */
export function tree(prims: readonly UsdPrim[], depth: number, rows: Row[]): Row[] {
  for (const prim of prims) {
    rows.push(rowOf(prim, depth));
    tree(prim.children, depth + 1, rows);
  }
  return rows;
}
export const flat = (layer: UsdLayer, takes: (prim: UsdPrim) => boolean): Row[] =>
  eachPrim(layer)
    .filter(takes)
    .map(prim => ({ ...rowOf(prim, 0), note: parentPath(prim.path) || '/' }));

/* a change of the text of the layer by one of the edits, which says in the Problems why it cannot be made */
export function edit(
  sheets: Pick<Sheets<Box>, 'change' | 'host' | 'item'>,
  by: (text: string, named: Named) => Edited,
  pick = true,
): void {
  let picked: string | undefined;
  void sheets
    .change(
      (box, where) => {
        const edited = by(box.text, where);
        box.text = edited.text;
        picked = edited.paths[0];
      },
      () => (pick && picked !== undefined ? picked : ''),
    )
    .catch((error: unknown) => {
      sheets.host.problems.failed(sheets.item, why(error));
    });
}

/** The same of one prim, by the path it has now. */
export function editPrim(
  sheets: Pick<Sheets<Box>, 'change' | 'host' | 'item'>,
  prim: UsdPrim,
  by: (text: string, path: string, named: Named) => Edited,
): void {
  edit(sheets, (text, named) => by(text, named.one(prim.path), named));
}

/* the lines a new prim of the Toolbox starts with, by its entry */
const STARTS: Readonly<Record<string, { type: string; name: string; properties?: readonly string[] }>> = {
  Xform: { type: 'Xform', name: 'Group' },
  Scope: { type: 'Scope', name: 'Scope' },
  Cube: { type: 'Cube', name: 'Cube', properties: ['double size = 1'] },
  Sphere: { type: 'Sphere', name: 'Sphere', properties: ['double radius = 0.5'] },
  Cylinder: {
    type: 'Cylinder',
    name: 'Cylinder',
    properties: ['double radius = 0.5', 'double height = 1', 'uniform token axis = "Y"'],
  },
  Cone: {
    type: 'Cone',
    name: 'Cone',
    properties: ['double radius = 0.5', 'double height = 1', 'uniform token axis = "Y"'],
  },
  Capsule: {
    type: 'Capsule',
    name: 'Capsule',
    properties: ['double radius = 0.25', 'double height = 1', 'uniform token axis = "Y"'],
  },
  Camera: { type: 'Camera', name: 'Camera', properties: ['float focalLength = 35'] },
  DistantLight: { type: 'DistantLight', name: 'Sun', properties: ['float inputs:intensity = 3'] },
  SphereLight: {
    type: 'SphereLight',
    name: 'Lamp',
    properties: ['float inputs:intensity = 30', 'float inputs:radius = 0.1'],
  },
  DomeLight: { type: 'DomeLight', name: 'Sky', properties: ['float inputs:intensity = 1'] },
  Material: { type: 'Material', name: 'Material' },
  PhysicsScene: {
    type: 'PhysicsScene',
    name: 'Physics',
    properties: ['vector3f physics:gravityDirection = (0, -1, 0)', 'float physics:gravityMagnitude = 9.81'],
  },
};

/* the parent a new prim goes under: what is selected where that is a prim that holds others, else the default prim,
   else the top of the layer */
function parentFor(layer: UsdLayer, picked: readonly string[]): string {
  const first = layer.byPath.get(picked[0] ?? '');
  if (first && !first.inVariant) {
    return ['group', 'other'].includes(groupOf(first.type)) && !refers(first) ? first.path : parentPath(first.path);
  }
  const chosen = textsOf(metaOf(layer.metadata, 'defaultPrim')?.value)[0];
  return chosen && layer.byPath.has(`/${chosen}`) ? `/${chosen}` : '';
}

/** A material with a preview surface of a colour, as the lines of a new prim cannot say it: added as text under a parent. */
function addMaterial(text: string, parent: string, name: string): Edited {
  const made = addPrim(text, parent, { type: 'Material', name });
  const path = made.paths[0] ?? '';
  const withShader = addPrim(made.text, path, {
    type: 'Shader',
    name: 'Surface',
    properties: [
      'uniform token info:id = "UsdPreviewSurface"',
      'color3f inputs:diffuseColor = (0.6, 0.6, 0.6)',
      'float inputs:metallic = 0',
      'float inputs:roughness = 0.5',
      'token outputs:surface',
    ],
  });
  const bound = setProperty(
    withShader.text,
    path,
    { type: 'token', name: 'outputs:surface.connect' },
    `<${path}/Surface.outputs:surface>`,
  );
  return { text: bound.text, paths: [path] };
}

/* What can be added to a scene, and where it goes. */
export function add(text: string, entry: string, picked: readonly string[]): { text: string; keys: readonly string[] } {
  const layer = readUsd(text);
  const parent = parentFor(layer, picked);
  if (entry.startsWith(FILE)) {
    const asset = entry.slice(FILE.length);
    const wanted = asset
      .slice(asset.lastIndexOf('/') + 1)
      .replace(/\.[^.]+$/, '')
      .replace(/[^A-Za-z0-9_]/g, '_');
    const name = freeName(layer, parent, /^[0-9]/.test(wanted) || !wanted ? `Model_${wanted}` : wanted);
    const made = addPrim(text, parent, { type: 'Xform', name });
    const referred = referTo(made.text, made.paths[0] ?? '', asset.startsWith('.') ? asset : `./${asset}`);
    return { text: referred.text, keys: made.paths };
  }
  const start = STARTS[entry];
  if (!start) {
    throw new Error(`The Toolbox has no "${entry}".`);
  }
  const name = freeName(layer, parent, start.name);
  const made = entry === 'Material' ? addMaterial(text, parent, name) : addPrim(text, parent, { ...start, name });
  return { text: made.text, keys: made.paths };
}

/* ---- the Properties ---- */

const three = (
  label: string,
  values: readonly number[],
  set: (values: [number, number, number]) => void,
  locked: boolean,
  unit?: string,
): PropRow[] =>
  ['X', 'Y', 'Z'].map((axis, index): PropRow => [
    `${label} ${axis}`,
    numbered(
      shown(values[index] ?? 0),
      value => {
        const number = typedNumber(value);
        if (number !== undefined) {
          const next: [number, number, number] = [values[0] ?? 0, values[1] ?? 0, values[2] ?? 0];
          next[index] = number;
          set(next);
        }
      },
      locked,
      unit ? { unit } : {},
    ),
  ]);

/* the two things a scene plays: its own time, and its physics tried out for some seconds */
export const STAGE_TIME = 'stage';
export const PHYSICS = 'physics';
export const TRIED_SECONDS = 10;
/* the time code of the moment that shows; while physics is tried out, the start of the stage */
export const codeOf = (layer: UsdLayer, moment: Moment): number =>
  codeAfter(timingOf(layer), moment.clip === PHYSICS ? 0 : moment.seconds);

/* What of a scene takes part in physics, as the objects that are drawn of it: the rigid bodies that stand still in
   the file, the prims that only collide, and how things fall. Nothing where no body could fall. */
export function physicalOf(
  layer: UsdLayer,
  root: Three.Object3D,
  metersPerUnit: number,
  zUp: boolean,
): Physical | undefined {
  const drawn = new Map<string, Three.Object3D>();
  root.traverse(object => {
    const key = object.userData.key as string | undefined;
    if (key && !drawn.has(key)) {
      drawn.set(key, object);
    }
  });
  const bodies: Array<{ object: Three.Object3D; mass?: number }> = [];
  const fixed: Three.Object3D[] = [];
  let scene: UsdPrim | undefined;
  for (const prim of eachPrim(layer)) {
    const apis = apisOf(prim);
    const object = drawn.get(prim.path);
    if (prim.type === 'PhysicsScene') {
      scene ??= prim;
    } else if (object && apis.includes(BODY) && !hidden(prim)) {
      /* a body that moves over time is moved by its keys, and falls nowhere */
      if (!transformOf(prim).times.length) {
        const mass = propertyOf(prim, 'physics:mass')?.value;
        bodies.push({ object, ...(typeof mass === 'number' && mass > 0 ? { mass } : {}) });
      }
    } else if (object && apis.includes(COLLIDER) && !hidden(prim)) {
      fixed.push(object);
    }
  }
  if (!bodies.length) {
    return undefined;
  }
  const said = numbersOf(scene ? propertyOf(scene, 'physics:gravityDirection')?.value : undefined);
  const long = Math.hypot(said?.[0] ?? 0, said?.[1] ?? 0, said?.[2] ?? 0);
  const down: [number, number, number] =
    said?.length === 3 && long > 0
      ? [(said[0] ?? 0) / long, (said[1] ?? 0) / long, (said[2] ?? 0) / long]
      : zUp
        ? [0, 0, -1]
        : [0, -1, 0];
  const strength = scene ? propertyOf(scene, 'physics:gravityMagnitude')?.value : undefined;
  /* what USD says where a scene says nothing: as on Earth, in the units of the stage */
  const pull =
    typeof strength === 'number' && Number.isFinite(strength) && strength >= 0 ? strength : 9.81 / metersPerUnit;
  return { root, bodies, fixed, gravity: [down[0] * pull, down[1] * pull, down[2] * pull] };
}
export const sameCode = (one: number, other: number): boolean => Math.abs(one - other) < 5e-5;

/* What moving, turning or sizing a prim writes. */
export function placing(prim: UsdPrim, sheets: Sheets<Box>, locked: boolean, code: number): PropGroup {
  const { times } = transformOf(prim);
  const simple = transformOf(prim, times.length ? code : undefined).simple;
  if (!simple) {
    return ['Place', [['', 'Its place is written in a way of its own: it is changed in the text of the file.']]];
  }
  const to = (part: keyof Simple) => (values: [number, number, number]) => {
    editPrim(sheets, prim, (text, path) => placePrim(text, path, { [part]: values }, times.length ? code : undefined));
  };
  return [
    times.length ? `Place at time code ${numberSaid(code)}` : 'Place',
    [
      ...(times.length
        ? [
            [
              'Keys',
              `${times.length === 1 ? 'One key' : `${times.length} keys`}, at ${times.slice(0, 8).map(numberSaid).join(', ')}${times.length > 8 ? ' and more' : ''}${times.some(at => sameCode(at, code)) ? '' : '; a change sets one here'}`,
            ] satisfies PropRow,
          ]
        : []),
      ...three('Position', simple.translate, to('translate'), locked),
      ...three('Turned', simple.rotate, to('rotate'), locked, '°'),
      ...three('Scale', simple.scale, to('scale'), locked),
    ],
  ];
}
