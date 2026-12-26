/* A USD scene as the page of the scene tools shows it (adapter.ts): the prims of the layer as the outline, by their
   paths, the stage that draws them (usd-stage.ts), and every change as a splice of the text of the layer (usd/edit.ts),
   so that what a person wrote around it stays as it was written. '/' is the key of the layer itself. */
import {
  KEYS,
  choice,
  numbered,
  typed,
  type MenuEntry,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
} from '../../../../../core/client/common/tool/kit';
import {
  addPrim,
  duplicatePrim,
  freeName,
  keyPlace,
  materialPicture,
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
import { filesNamed, layerFindings, lineFinder } from '../usd/findings';
import {
  assetsOf,
  eachPrim,
  metaOf,
  numbersOf,
  parentPath,
  propertyOf,
  readUsd,
  textsOf,
  type UsdLayer,
  type UsdPrim,
} from '../usd/read';
import { groupOf, KINDS, labelOf, PRIM_TYPES, UP_AXES, type PrimGroup } from '../usd/schema';
import { codeAfter, timingOf, transformOf, type Simple } from '../usd/xform';
import {
  hexOf,
  sharesOf,
  shown,
  typedNumber,
  why,
  type Adapter,
  type Box,
  type Moment,
  type Row,
  type Working,
} from './adapter';
import { tryOut, type Physical } from './physics';
import type { Three } from './three';
import { stageOf } from './usd-stage';

export const STAGE = '/';
const FILE = 'file:';
const ICONS: Readonly<Record<PrimGroup, string>> = {
  group: 'shape-box',
  geometry: 'cube',
  camera: 'eye',
  light: 'sparkle',
  shading: 'palette',
  skeleton: 'flow',
  physics: 'target',
  other: 'shape-oval',
};
const BODY = 'PhysicsRigidBodyAPI';
const COLLIDER = 'PhysicsCollisionAPI';
const MASS = 'PhysicsMassAPI';

const apisOf = (prim: UsdPrim): readonly string[] => textsOf(metaOf(prim.metadata, 'apiSchemas')?.value);
const moves = (prim: UsdPrim): boolean => prim.properties.some(one => one.written === 'timeSamples');
const physical = (prim: UsdPrim): boolean =>
  groupOf(prim.type) === 'physics' || apisOf(prim).some(one => one.startsWith('Physics'));
const refers = (prim: UsdPrim): string =>
  ['references', 'payload'].flatMap(name => assetsOf(metaOf(prim.metadata, name)?.value)).map(one => one.asset)[0] ??
  '';
const hidden = (prim: UsdPrim): boolean => textsOf(propertyOf(prim, 'visibility')?.value)[0] === 'invisible';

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
function tree(prims: readonly UsdPrim[], depth: number, rows: Row[]): Row[] {
  for (const prim of prims) {
    rows.push(rowOf(prim, depth));
    tree(prim.children, depth + 1, rows);
  }
  return rows;
}
const flat = (layer: UsdLayer, takes: (prim: UsdPrim) => boolean): Row[] =>
  eachPrim(layer)
    .filter(takes)
    .map(prim => ({ ...rowOf(prim, 0), note: parentPath(prim.path) || '/' }));

/* a change of the text of the layer by one of the edits, which says in the Problems why it cannot be made */
function edit(sheets: Pick<Sheets<Box>, 'change' | 'host' | 'item'>, by: (text: string) => Edited, pick = true): void {
  let picked: string | undefined;
  void sheets
    .change(
      box => {
        const edited = by(box.text);
        box.text = edited.text;
        picked = edited.paths[0];
      },
      () => (pick && picked !== undefined ? picked : ''),
    )
    .catch((error: unknown) => {
      sheets.host.problems.failed(sheets.item, why(error));
    });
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

function add(text: string, entry: string, picked: readonly string[]): { text: string; keys: readonly string[] } {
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
const STAGE_TIME = 'stage';
const PHYSICS = 'physics';
const TRIED_SECONDS = 10;
/* the time code of the moment that shows; while physics is tried out, the start of the stage */
const codeOf = (layer: UsdLayer, moment: Moment): number =>
  codeAfter(timingOf(layer), moment.clip === PHYSICS ? 0 : moment.seconds);

/* What of a scene takes part in physics, as the objects that are drawn of it: the rigid bodies that stand still in
   the file, the prims that only collide, and how things fall. Nothing where no body could fall. */
function physicalOf(layer: UsdLayer, root: Three.Object3D, metersPerUnit: number, zUp: boolean): Physical | undefined {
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
const sameCode = (one: number, other: number): boolean => Math.abs(one - other) < 5e-5;

function placing(prim: UsdPrim, sheets: Sheets<Box>, locked: boolean, code: number): PropGroup {
  const { times } = transformOf(prim);
  const simple = transformOf(prim, times.length ? code : undefined).simple;
  if (!simple) {
    return ['Place', [['', 'Its place is written in a way of its own: it is changed in the text of the file.']]];
  }
  const to = (part: keyof Simple) => (values: [number, number, number]) => {
    edit(sheets, text => placePrim(text, prim.path, { [part]: values }, times.length ? code : undefined));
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

/* the attributes of the prim's type that are a number or one of a few words, as its type says them */
function shape(prim: UsdPrim, sheets: Sheets<Box>, locked: boolean): PropGroup | false {
  const rows: PropRow[] = [];
  for (const [name, attribute] of Object.entries(PRIM_TYPES[prim.type]?.attributes ?? {})) {
    if (!attribute.label || name === 'visibility' || name === 'purpose') {
      continue;
    }
    const property = propertyOf(prim, name);
    const type = property?.type ?? attribute.types[0] ?? 'double';
    if (attribute.among) {
      const now = textsOf(property?.value)[0] ?? String(attribute.fallback ?? '');
      rows.push([
        attribute.label,
        choice(
          now,
          attribute.among,
          value => {
            edit(sheets, text =>
              setProperty(text, prim.path, { type, name, uniform: property?.uniform ?? true }, textSaid(value)),
            );
          },
          locked,
        ),
      ]);
    } else if (attribute.types.includes('double') || attribute.types.includes('float')) {
      const value = property?.value;
      if (property && typeof value !== 'number') {
        continue;
      }
      rows.push([
        attribute.label,
        numbered(
          typeof value === 'number' ? shown(value) : attribute.fallback === undefined ? '' : String(attribute.fallback),
          said => {
            const number = typedNumber(said);
            edit(sheets, text =>
              setProperty(text, prim.path, { type, name }, number === undefined ? null : numberSaid(number)),
            );
          },
          locked,
        ),
      ]);
    }
  }
  return rows.length > 0 && [labelOf(prim.type), rows];
}

function colourRow(
  label: string,
  prim: UsdPrim,
  name: string,
  type: string,
  list: boolean,
  sheets: Sheets<Box>,
  locked: boolean,
): PropRow {
  const now = numbersOf(propertyOf(prim, name)?.value);
  return [
    label,
    typed(
      hexOf(now),
      value => {
        const shares = sharesOf(value);
        if (shares || !value.trim()) {
          edit(sheets, text =>
            setProperty(
              text,
              prim.path,
              { type, name },
              shares ? (list ? `[${tupleSaid(shares)}]` : tupleSaid(shares)) : null,
            ),
          );
        }
      },
      locked,
    ),
  ];
}

function looks(layer: UsdLayer, prim: UsdPrim, sheets: Sheets<Box>, locked: boolean): PropGroup | false {
  const group = groupOf(prim.type);
  if (group === 'geometry' || refers(prim) || prim.type === 'Xform') {
    const materials = eachPrim(layer).filter(one => one.type === 'Material');
    const bound = propertyOf(prim, 'material:binding')?.targets?.[0] ?? '';
    return [
      'Look',
      [
        ...(group === 'geometry'
          ? [colourRow('Colour', prim, 'primvars:displayColor', 'color3f[]', true, sheets, locked)]
          : []),
        [
          'Material',
          choice(
            bound,
            [['', 'None'], ...materials.map((one): [string, string] => [one.path, one.name])],
            value => {
              edit(sheets, text =>
                setProperty(text, prim.path, { type: 'rel', name: 'material:binding' }, value ? `<${value}>` : null),
              );
            },
            locked,
          ),
        ],
      ],
    ];
  }
  if (prim.type === 'Material') {
    const file = materialPicture(layer, prim.path);
    return [
      'Look',
      [
        [
          'Colour picture',
          typed(
            file,
            value => {
              if (value.trim() !== file) {
                edit(sheets, text => setMaterialPicture(text, prim.path, value.trim() || null));
              }
            },
            locked,
          ),
        ],
      ],
    ];
  }
  if (prim.type === 'Shader') {
    const number = (label: string, name: string): PropRow => {
      const value = propertyOf(prim, name)?.value;
      return [
        label,
        numbered(
          typeof value === 'number' ? shown(value) : '',
          said => {
            const typedIn = typedNumber(said);
            edit(sheets, text =>
              setProperty(text, prim.path, { type: 'float', name }, typedIn === undefined ? null : numberSaid(typedIn)),
            );
          },
          locked,
          { min: 0, max: 1, step: 0.05 },
        ),
      ];
    };
    return [
      'Surface',
      [
        colourRow('Colour', prim, 'inputs:diffuseColor', 'color3f', false, sheets, locked),
        colourRow('Glow', prim, 'inputs:emissiveColor', 'color3f', false, sheets, locked),
        number('Metal', 'inputs:metallic'),
        number('Roughness', 'inputs:roughness'),
        number('Opacity', 'inputs:opacity'),
      ],
    ];
  }
  if (group === 'light') {
    const value = propertyOf(prim, 'inputs:intensity')?.value;
    return [
      'Light',
      [
        colourRow('Colour', prim, 'inputs:color', 'color3f', false, sheets, locked),
        [
          'Intensity',
          numbered(
            typeof value === 'number' ? shown(value) : '',
            said => {
              const typedIn = typedNumber(said);
              edit(sheets, text =>
                setProperty(
                  text,
                  prim.path,
                  { type: 'float', name: 'inputs:intensity' },
                  typedIn === undefined ? null : numberSaid(typedIn),
                ),
              );
            },
            locked,
            { min: 0 },
          ),
        ],
      ],
    ];
  }
  return false;
}

/* the schemas of a prim with one of them added or taken away, as the layer writes the list */
function withApi(text: string, prim: UsdPrim, api: string, on: boolean): Edited {
  const now = apisOf(prim).filter(one => one !== api);
  const next = on ? [...now, api] : now;
  return setPrimMeta(
    text,
    prim.path,
    'apiSchemas',
    next.length ? `[${next.map(textSaid).join(', ')}]` : null,
    'prepend',
  );
}
function physics(prim: UsdPrim, sheets: Sheets<Box>, locked: boolean): PropGroup | false {
  const group = groupOf(prim.type);
  if (group !== 'geometry' && group !== 'group') {
    return false;
  }
  const apis = apisOf(prim);
  const yesNo = (label: string, api: string): PropRow => [
    label,
    choice(
      apis.includes(api) ? 'Yes' : 'No',
      ['No', 'Yes'],
      value => {
        edit(sheets, text => withApi(text, prim, api, value === 'Yes'));
      },
      locked,
    ),
  ];
  const mass = propertyOf(prim, 'physics:mass')?.value;
  return [
    'Physics',
    [
      yesNo('Rigid body', BODY),
      yesNo('Collides', COLLIDER),
      ...(apis.includes(BODY) || apis.includes(MASS)
        ? [
            [
              'Mass',
              numbered(
                typeof mass === 'number' ? shown(mass) : '',
                said => {
                  const number = typedNumber(said);
                  edit(sheets, text => {
                    const has = apisOf(readUsd(text).byPath.get(prim.path) ?? prim).includes(MASS);
                    const ready = has || number === undefined ? text : withApi(text, prim, MASS, true).text;
                    return setProperty(
                      ready,
                      prim.path,
                      { type: 'float', name: 'physics:mass' },
                      number === undefined ? null : numberSaid(number),
                    );
                  });
                },
                locked,
                { min: 0, unit: 'kg' },
              ),
            ] satisfies PropRow,
          ]
        : []),
    ],
  ];
}

function stageSheet(layer: UsdLayer, sheets: Sheets<Box>): PropSheet {
  const { locked } = sheets;
  const meta = (name: string): string => {
    const value = metaOf(layer.metadata, name)?.value;
    return typeof value === 'number' ? shown(value) : (textsOf(value)[0] ?? '');
  };
  const number = (label: string, name: string, bounds: { min?: number; unit?: string } = {}): PropRow => [
    label,
    numbered(
      meta(name),
      said => {
        const typedIn = typedNumber(said);
        edit(sheets, text => setLayerMeta(text, name, typedIn === undefined ? null : numberSaid(typedIn)), false);
      },
      locked,
      bounds,
    ),
  ];
  const tops = layer.prims.map(prim => prim.name);
  return {
    icon: 'globe',
    title: sheets.item.name,
    subtitle: 'USD scene',
    groups: [
      [
        'Stage',
        [
          [
            'Up',
            choice(
              meta('upAxis') || 'Y',
              UP_AXES,
              value => {
                edit(sheets, text => setLayerMeta(text, 'upAxis', textSaid(value)), false);
              },
              locked,
            ),
          ],
          number('Metres a unit', 'metersPerUnit', { min: 0 }),
          [
            'Default prim',
            choice(
              meta('defaultPrim'),
              [['', 'None'], ...tops.map((one): [string, string] => [one, one])],
              value => {
                edit(sheets, text => setLayerMeta(text, 'defaultPrim', value ? textSaid(value) : null), false);
              },
              locked,
            ),
          ],
        ],
      ],
      [
        'Time',
        [
          number('Starts at', 'startTimeCode'),
          number('Ends at', 'endTimeCode'),
          number('Time codes a second', 'timeCodesPerSecond', { min: 0 }),
        ],
      ],
      [
        'Holds',
        [
          ['Prims', String(eachPrim(layer).length)],
          ['Files', String(new Set(filesNamed(layer).map(one => one.asset)).size)],
        ],
      ],
    ],
  };
}

function sheet(_text: string, layer: UsdLayer, key: string, sheets: Sheets<Box>, moment: Moment): PropSheet | null {
  if (key === STAGE) {
    return stageSheet(layer, sheets);
  }
  if (key.startsWith(FILE)) {
    const asset = key.slice(FILE.length);
    const named = filesNamed(layer).filter(one => one.asset === asset);
    return {
      icon: 'globe',
      title: asset.slice(asset.lastIndexOf('/') + 1),
      subtitle: 'File the scene refers to',
      groups: [
        [
          'File',
          [
            ['Path', asset],
            ['Used as', [...new Set(named.map(one => one.as))].join(', ')],
            ['Used by', [...new Set(named.map(one => one.from ?? 'the layer'))].join(', ')],
          ],
        ],
      ],
    };
  }
  const prim = layer.byPath.get(key);
  if (!prim) {
    return null;
  }
  const locked = sheets.locked || prim.inVariant || layer.findings.some(one => one.severity === 'error');
  const file = refers(prim);
  const kind = textsOf(metaOf(prim.metadata, 'kind')?.value)[0] ?? '';
  return {
    icon: file ? 'globe' : ICONS[groupOf(prim.type)],
    title: prim.name,
    subtitle: labelOf(prim.type),
    groups: [
      [
        'Prim',
        [
          [
            'Name',
            typed(
              prim.name,
              value => {
                if (value !== prim.name) {
                  edit(sheets, now => renamePrim(now, prim.path, value.trim()));
                }
              },
              locked,
            ),
          ],
          ['Path', prim.path],
          [
            'Kind',
            choice(
              kind,
              [['', 'None'], ...KINDS.map((one): [string, string] => [one, one])],
              value => {
                edit(sheets, now => setPrimMeta(now, prim.path, 'kind', value ? textSaid(value) : null));
              },
              locked,
            ),
          ],
          [
            'Shows',
            choice(
              hidden(prim) ? 'No' : 'Yes',
              ['Yes', 'No'],
              value => {
                edit(sheets, now =>
                  setProperty(
                    now,
                    prim.path,
                    { type: 'token', name: 'visibility' },
                    value === 'No' ? textSaid('invisible') : null,
                  ),
                );
              },
              locked,
            ),
          ],
          ...(file || prim.type === 'Xform' || !prim.type
            ? [
                [
                  'Model file',
                  typed(
                    file,
                    value => {
                      if (value.trim() && value !== file) {
                        edit(sheets, now => referTo(now, prim.path, value.trim()));
                      }
                    },
                    locked,
                  ),
                ] satisfies PropRow,
              ]
            : []),
        ],
      ],
      ...(PRIM_TYPES[prim.type]?.attributes['xformOpOrder'] || !prim.type
        ? [placing(prim, sheets, locked, codeOf(layer, moment))]
        : []),
      shape(prim, sheets, locked),
      looks(layer, prim, sheets, locked),
      physics(prim, sheets, locked),
      prim.inVariant && ['Variant', [['', 'It is written inside a variant: it is changed in the text of the file.']]],
    ].filter((one): one is PropGroup => !!one),
  };
}

/* whether a key can be set of a prim: one that is placed the simple way, outside a variant */
const keyable = (prim: UsdPrim): boolean =>
  !prim.inVariant && (!!PRIM_TYPES[prim.type]?.attributes['xformOpOrder'] || !prim.type) && !!transformOf(prim).simple;
/* each prim of some paths with one change after another made to the text */
function eachEdited(text: string, paths: readonly string[], by: (text: string, path: string) => Edited): Edited {
  let now = text;
  for (const path of paths) {
    now = by(now, path).text;
  }
  return { text: now, paths };
}
/* what the menu offers of the keys of some prims at the moment that shows */
function keyEntries(layer: UsdLayer, prims: readonly UsdPrim[], working: Working): MenuEntry[] {
  const able = prims.filter(keyable);
  if (!able.length) {
    return [];
  }
  const code = codeOf(layer, working.moment);
  const paths = able.map(prim => prim.path);
  const here = able.filter(prim => transformOf(prim).times.some(at => sameCode(at, code))).map(prim => prim.path);
  const moving = able.filter(prim => transformOf(prim).times.length).map(prim => prim.path);
  return [
    '-',
    {
      label: 'Set a Key Here',
      icon: 'motion',
      disabled: working.locked,
      action: () => {
        edit(working, now => eachEdited(now, paths, (text, path) => keyPlace(text, path, code)));
      },
    },
    {
      label: 'Remove the Key Here',
      icon: 'minus',
      disabled: working.locked || !here.length,
      action: () => {
        edit(working, now => eachEdited(now, here, (text, path) => unkeyPlace(text, path, code)));
      },
    },
    {
      label: 'Make It Stand Still',
      icon: 'stop',
      disabled: working.locked || !moving.length,
      action: () => {
        edit(working, now => eachEdited(now, moving, (text, path) => stillPlace(text, path, code)));
      },
    },
    '-',
  ];
}

function menu(_text: string, layer: UsdLayer, keys: readonly string[], working: Working): MenuEntry[] {
  const prims = keys.map(key => layer.byPath.get(key)).filter((one): one is UsdPrim => !!one);
  const first = prims[0];
  const adds = (label: string, entry: string, icon: string): MenuEntry => ({
    label,
    icon,
    disabled: working.locked,
    action: () => {
      let made: readonly string[] = [];
      void working
        .change(
          box => {
            const added = add(box.text, entry, keys);
            box.text = added.text;
            made = added.keys;
          },
          () => made[0] ?? '',
        )
        .catch((error: unknown) => {
          working.host.problems.failed(working.item, why(error));
        });
    },
  });
  const entries: MenuEntry[] = [
    {
      label: 'Add',
      icon: 'plus',
      submenu: [
        adds('Group', 'Xform', 'shape-box'),
        adds('Cube', 'Cube', 'cube'),
        adds('Sphere', 'Sphere', 'cube'),
        adds('Cylinder', 'Cylinder', 'cube'),
        '-',
        adds('Camera', 'Camera', 'eye'),
        adds('Sun', 'DistantLight', 'sparkle'),
        adds('Lamp', 'SphereLight', 'sparkle'),
        adds('Material', 'Material', 'palette'),
      ],
    },
  ];
  if (first) {
    entries.push(
      '-',
      {
        label: 'Look at It',
        icon: 'target',
        action: () => {
          working.frame(keys);
        },
      },
      ...(first.type === 'Camera'
        ? [
            {
              label: 'Look Through This Camera',
              icon: 'eye',
              action: () => {
                working.through(first.path);
              },
            } satisfies MenuEntry,
          ]
        : []),
      {
        label: hidden(first) ? 'Show' : 'Hide',
        icon: 'eye',
        disabled: working.locked || first.inVariant,
        action: () => {
          edit(working, now =>
            setProperty(
              now,
              first.path,
              { type: 'token', name: 'visibility' },
              hidden(first) ? null : textSaid('invisible'),
            ),
          );
        },
      },
      ...keyEntries(layer, prims, working),
      {
        label: 'Duplicate',
        icon: 'copy',
        disabled: working.locked || first.inVariant,
        action: () => {
          edit(working, now => duplicatePrim(now, first.path));
        },
      },
      {
        label: prims.length > 1 ? `Remove ${prims.length} Prims` : 'Remove',
        icon: 'x',
        shortcut: KEYS.remove,
        disabled: working.locked,
        action: () => {
          edit(working, now => removePrims(now, keys), false);
        },
      },
    );
  }
  return entries;
}

export const usdAdapter: Adapter<UsdLayer> = {
  word: 'scene',
  empty: () =>
    '#usda 1.0\n(\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Y"\n)\n\ndef Xform "World"\n{\n}\n',
  read: readUsd,
  unreadable: layer =>
    layer.prims.length === 0 && layer.findings.some(one => one.severity === 'error')
      ? (layer.findings.find(one => one.severity === 'error')?.message ?? 'The file cannot be read')
      : undefined,
  sections: layer => {
    const files = [...new Set(filesNamed(layer).map(one => one.asset))];
    return [
      {
        id: 'scene',
        label: 'Scene',
        rows: [{ key: STAGE, name: 'Stage', icon: 'globe', note: 'the layer', depth: 0 }, ...tree(layer.prims, 1, [])],
        none: 'The scene is empty. Add a prim from the Toolbox.',
      },
      {
        id: 'materials',
        label: 'Materials',
        rows: flat(layer, prim => prim.type === 'Material'),
        none: 'The scene has no materials of its own.',
      },
      {
        id: 'animations',
        label: 'Animations',
        rows: flat(layer, moves),
        none: 'Nothing of the scene moves over time.',
      },
      {
        id: 'physics',
        label: 'Physics',
        rows: flat(layer, physical),
        none: 'Nothing of the scene is a rigid body, a collider or a joint.',
      },
      {
        id: 'files',
        label: 'Files',
        rows: files.map(asset => ({
          key: FILE + asset,
          name: asset.slice(asset.lastIndexOf('/') + 1),
          icon: 'globe',
          note: asset,
          depth: 0,
        })),
        none: 'The scene refers to no other file.',
      },
    ];
  },
  findings: layer => {
    const all = [
      ...layer.findings,
      ...(layer.findings.some(one => one.severity === 'error') ? [] : layerFindings(layer)),
    ];
    return all.map(one => ({
      severity: one.severity,
      message: one.message,
      line: one.line,
      ...(one.prim ? { key: one.prim } : {}),
    }));
  },
  build: (kit, layer, files, redraw) => {
    const stage = stageOf(kit, layer, files, redraw);
    const seconds = stage.moves ? (stage.end - stage.start) / (stage.perSecond || 24) : 0;
    const step = 1 / (stage.perSecond || 24);
    const physical = physicalOf(layer, stage.root, stage.metersPerUnit, stage.zUp);
    const tried = physical ? tryOut(kit, physical, redraw) : undefined;
    const clips = [
      ...(stage.moves ? [{ id: STAGE_TIME, label: 'Stage time', seconds, step }] : []),
      ...(tried ? [{ id: PHYSICS, label: 'Physics, tried out', seconds: TRIED_SECONDS }] : []),
    ];
    return Promise.resolve({
      root: stage.root,
      zUp: stage.zUp,
      scale: stage.metersPerUnit,
      cameras: stage.cameras,
      ...(clips.length
        ? {
            playing: {
              clips,
              at: (clip: string, at: number) => {
                if (clip === PHYSICS) {
                  tried?.at(at);
                } else {
                  tried?.rest();
                  stage.at(stage.start + at * (stage.perSecond || 24));
                }
              },
              said: (clip: string, at: number) =>
                clip === PHYSICS
                  ? `${(Math.round(at * 10) / 10).toFixed(1)} s after it is let go`
                  : `Time code ${Math.round((stage.start + at * (stage.perSecond || 24)) * 10) / 10}`,
            },
          }
        : {}),
      missed: () => stage.missed,
      loaded: stage.loaded,
      ...(tried ? { gone: tried.rest } : {}),
    });
  },
  places: (layer, key) => {
    const prim = layer.byPath.get(key);
    if (!prim || prim.inVariant || layer.findings.some(one => one.severity === 'error')) {
      return false;
    }
    return !!transformOf(prim).simple;
  },
  placed: (text, key, at, moment) => {
    const layer = readUsd(text);
    const prim = layer.byPath.get(key);
    const moves = !!prim && transformOf(prim).times.length > 0;
    return placePrim(
      text,
      key,
      { translate: at.position, rotate: at.rotation, scale: at.scale },
      moves ? codeOf(layer, moment) : undefined,
    ).text;
  },
  keys: {
    at: (layer, keys, moment) => {
      const { start, perSecond } = timingOf(layer);
      const times = new Set<number>();
      for (const key of keys) {
        const prim = layer.byPath.get(key);
        for (const time of prim ? transformOf(prim).times : []) {
          times.add(Math.round(((time - start) / perSecond) * 1e6) / 1e6);
        }
      }
      return moment.clip === STAGE_TIME || !moment.clip ? [...times].filter(at => at >= 0).sort((a, b) => a - b) : [];
    },
    takes: (layer, keys, moment) =>
      moment.clip !== PHYSICS &&
      !layer.findings.some(one => one.severity === 'error') &&
      keys.some(key => {
        const prim = layer.byPath.get(key);
        return !!prim && keyable(prim);
      }),
    set: (text, keys, moment) => {
      const layer = readUsd(text);
      const code = codeOf(layer, moment);
      const paths = keys.filter(key => {
        const prim = layer.byPath.get(key);
        return !!prim && keyable(prim);
      });
      return eachEdited(text, paths, (now, path) => keyPlace(now, path, code)).text;
    },
    remove: (text, keys, moment) => {
      const layer = readUsd(text);
      const code = codeOf(layer, moment);
      const paths = keys.filter(key => {
        const prim = layer.byPath.get(key);
        return !!prim && transformOf(prim).times.some(at => sameCode(at, code));
      });
      return eachEdited(text, paths, (now, path) => unkeyPlace(now, path, code)).text;
    },
  },
  all: layer => eachPrim(layer).map(prim => prim.path),
  remove: (text, keys) => {
    const paths = keys.filter(key => key.startsWith('/') && key !== STAGE);
    return paths.length ? removePrims(text, paths).text : text;
  },
  sheet,
  offers: [
    {
      title: 'Structure',
      entries: [
        { id: 'Xform', label: 'Group', icon: 'shape-box', colour: 'blue' },
        { id: 'Scope', label: 'Scope', icon: 'shape-oval', colour: 'blue' },
      ],
    },
    {
      title: 'Shapes',
      entries: ['Cube', 'Sphere', 'Cylinder', 'Cone', 'Capsule'].map(id => ({
        id,
        label: id,
        icon: 'cube',
        colour: 'green',
      })),
    },
    {
      title: 'Cameras and lights',
      entries: [
        { id: 'Camera', label: 'Camera', icon: 'eye', colour: 'purple' },
        { id: 'DistantLight', label: 'Sun', icon: 'sparkle', colour: 'amber' },
        { id: 'SphereLight', label: 'Lamp', icon: 'sparkle', colour: 'amber' },
        { id: 'DomeLight', label: 'Sky', icon: 'sparkle', colour: 'amber' },
      ],
    },
    {
      title: 'Looks and physics',
      entries: [
        { id: 'Material', label: 'Material', icon: 'palette', colour: 'red' },
        { id: 'PhysicsScene', label: 'Physics scene', icon: 'target', colour: 'red' },
      ],
    },
  ],
  add,
  menu,
  summary: layer => {
    const prims = eachPrim(layer);
    const files = new Set(filesNamed(layer).map(one => one.asset)).size;
    return `${prims.length} ${prims.length === 1 ? 'prim' : 'prims'}, ${files} ${files === 1 ? 'file' : 'files'}`;
  },
};
export { lineFinder };
