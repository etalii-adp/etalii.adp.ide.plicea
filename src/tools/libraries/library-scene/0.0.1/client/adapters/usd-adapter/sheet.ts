/* The properties of a prim of a USD scene, and which of them can be keyed. */
import { type UsdLayer, type UsdPrim, metaOf, propertyOf, textsOf } from '../../../usd/read';
import { type Edited, numberSaid, renamePrim, setLayerMeta, textSaid } from '../../../usd/prims';
import {
  BODY,
  COLLIDER,
  FILE,
  ICONS,
  MASS,
  STAGE,
  apisOf,
  codeOf,
  edit,
  editPrim,
  hidden,
  placing,
  refers,
  sameCode,
} from './usd-rows';
import { setPrimMeta, setProperty } from '../../../usd/materials';
import {
  type MenuEntry,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
  choice,
  numbered,
  typed,
} from '../../../../../../../core/client/portal/tool/kit';
import { type Box, type Moment, type Working, shown, typedNumber } from '../adapter';
import { KINDS, PRIM_TYPES, UP_AXES, groupOf, labelOf } from '../../../usd/schema';
import { eachPrim, readUsd } from '../../../usd/read-usd';
import { filesNamed } from '../../../usd/findings';
import { keyPlace, referTo, stillPlace, unkeyPlace } from '../../../usd/edit';
import { looks, shape } from './looks';
import { transformOf } from '../../../usd/xform';

const apisAt = (text: string, path: string): readonly string[] => {
  const prim = readUsd(text).byPath.get(path);
  return prim ? apisOf(prim) : [];
};
/* the schemas of a prim with one of them added or taken away, as the layer writes the list */
function withApi(text: string, path: string, schema: string, on: boolean): Edited {
  const now = apisAt(text, path).filter(one => one !== schema);
  const next = on ? [...now, schema] : now;
  return setPrimMeta(text, path, 'apiSchemas', next.length ? `[${next.map(textSaid).join(', ')}]` : null, 'prepend');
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
        editPrim(sheets, prim, (text, path) => withApi(text, path, api, value === 'Yes'));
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
                  editPrim(sheets, prim, (text, path) => {
                    const ready =
                      number === undefined || apisAt(text, path).includes(MASS)
                        ? text
                        : withApi(text, path, MASS, true).text;
                    return setProperty(
                      ready,
                      path,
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
          number('Meters a unit', 'metersPerUnit', { min: 0 }),
          [
            'Default prim',
            choice(
              meta('defaultPrim'),
              [['', 'None'], ...tops.map((one): [string, string] => [one, one])],
              value => {
                edit(
                  sheets,
                  (text, named) =>
                    setLayerMeta(text, 'defaultPrim', value ? textSaid(named.one(`/${value}`).slice(1)) : null),
                  false,
                );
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

/* The properties of what is chosen in a scene. */
export function sheet(
  _text: string,
  layer: UsdLayer,
  key: string,
  sheets: Sheets<Box>,
  moment: Moment,
): PropSheet | null {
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
                  editPrim(sheets, prim, (now, path) => renamePrim(now, path, value.trim()));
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
                editPrim(sheets, prim, (now, path) => setPrimMeta(now, path, 'kind', value ? textSaid(value) : null));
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
                editPrim(sheets, prim, (now, path) =>
                  setProperty(
                    now,
                    path,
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
                        editPrim(sheets, prim, (now, path) => referTo(now, path, value.trim()));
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
export const keyable = (prim: UsdPrim): boolean =>
  !prim.inVariant && (!!PRIM_TYPES[prim.type]?.attributes['xformOpOrder'] || !prim.type) && !!transformOf(prim).simple;
/* each prim of some paths with one change after another made to the text */
export function eachEdited(text: string, paths: readonly string[], by: (text: string, path: string) => Edited): Edited {
  let now = text;
  for (const path of paths) {
    now = by(now, path).text;
  }
  return { text: now, paths };
}
/* what the menu offers of the keys of some prims at the moment that shows */
export function keyEntries(layer: UsdLayer, prims: readonly UsdPrim[], working: Working): MenuEntry[] {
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
        edit(working, (now, named) => eachEdited(now, named.all(paths), (text, path) => keyPlace(text, path, code)));
      },
    },
    {
      label: 'Delete the Key Here',
      icon: 'minus',
      disabled: working.locked || !here.length,
      action: () => {
        edit(working, (now, named) => eachEdited(now, named.all(here), (text, path) => unkeyPlace(text, path, code)));
      },
    },
    {
      label: 'Make It Stand Still',
      icon: 'stop',
      disabled: working.locked || !moving.length,
      action: () => {
        edit(working, (now, named) => eachEdited(now, named.all(moving), (text, path) => stillPlace(text, path, code)));
      },
    },
    '-',
  ];
}
