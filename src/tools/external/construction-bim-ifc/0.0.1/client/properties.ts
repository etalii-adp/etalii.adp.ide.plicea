/* What the Properties show of what is selected: an element with its measures, its place, its type, its material and
   its property sets; a storey, a type, a material, a parameter, and the project. A measure takes a number or a formula
   (=WallHeight - 1), and what is typed is one step of Undo. */
import {
  choice,
  removes,
  typed,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
} from '../../../../../core/client/portal/tool/kit';
import { elementIn, elementsOf, storeysOf } from '../format/elements';
import { modelOf } from '../format/file';
import { ELEVATION, formulasOf, FUNCTION_NAMES, parametersOf, STOREY_HEIGHT } from '../format/shapes/formulas';
import { kindOf } from '../format/schema/kinds';
import type { Entity } from '../format/model';
import { materialsOf } from '../format/shapes/shapes';
import { areaOf } from '../format/shapes/vectors';
import { metres, nameOf, typeWords } from '../format/words';
import { elementSheet } from './sheets/element-sheet';
import { propertyGroups } from './sheets/property-sets';
import {
  describing,
  does,
  materialChoice,
  measure,
  naming,
  storeyChoice,
  typeChoice,
  type Falsy,
  type Making,
} from './rows';
import { materialSheet, typeSheet } from './sheets/type-sheet';
import { make, parameterOf, why, type Box } from './working';
function storeySheet(making: Making, entity: Entity): PropSheet {
  const { model, locked, sheets } = making;
  const storey = storeysOf(model).find(one => one.id === entity.id);
  const elements = elementsOf(model).filter(one => one.storey === entity.id);
  const rooms = elements.filter(one => one.type === 'IfcSpace');
  return {
    icon: 'canvas',
    title: nameOf(model, entity),
    subtitle: 'Storey',
    groups: [
      [
        'Storey',
        [
          naming(making, entity),
          measure(making, ELEVATION, storey?.elevation ?? 0, formulasOf(model, entity).get(ELEVATION), to => {
            does(making, edit => {
              edit.setElevation(entity.id, to ?? storey?.elevation ?? 0);
            });
          }),
          ['Height', `${metres(storey?.height ?? 0)} m, to the storey above`],
          ['Elements', String(elements.length)],
          ...(rooms.length
            ? [
                [
                  'Rooms',
                  `${rooms.length}, ${metres(Math.round(rooms.reduce((sum, one) => sum + Math.abs(areaOf(one.outline ?? [])), 0) * 100) / 100)} m²`,
                ] satisfies PropRow,
              ]
            : []),
        ],
      ],
      ...propertyGroups(making, entity),
      removes(
        elements.length ? 'storey and what is on it' : 'storey',
        () => {
          make(sheets, edit => {
            edit.removeStorey(entity.id);
            return undefined;
          });
        },
        locked,
      ),
    ],
  };
}
function parameterSheet(making: Making, name: string): PropSheet | null {
  const { model, locked, sheets } = making;
  const one = parametersOf(model).find(other => other.name === name);
  if (!one) {
    return null;
  }
  const others = parametersOf(model)
    .map(other => other.name)
    .filter(other => other !== name);
  return {
    icon: 'sigma',
    title: name,
    subtitle: 'Parameter',
    groups: [
      [
        'Parameter',
        [
          [
            'Name',
            typed(
              name,
              value => {
                make(sheets, edit => {
                  edit.renameParameter(name, value.trim());
                  return `parameter:${value.trim()}`;
                });
              },
              locked,
            ),
          ],
          measure(making, 'Value', one.value, one.formula, to => {
            does(making, edit => {
              edit.setParameter(name, typeof to === 'string' ? { formula: to } : { value: to ?? 0 });
            });
          }),
          [
            'Counts',
            choice(
              one.length ? 'Meters' : 'A plain number',
              ['Meters', 'A plain number'],
              value => {
                does(making, edit => {
                  edit.setParameter(name, {
                    value: one.value,
                    length: value === 'Meters',
                    ...(one.formula === undefined ? {} : { formula: one.formula }),
                  });
                });
              },
              locked,
            ),
          ],
          ...(one.error ? [['Wrong', one.error, true] satisfies PropRow] : []),
        ],
      ],
      [
        'In a formula',
        [
          ['Parameters', others.join(', ') || 'none yet beside this one'],
          ['Of a storey', STOREY_HEIGHT],
          ['Functions', FUNCTION_NAMES.join(', ')],
        ],
      ],
      removes(
        'parameter',
        () => {
          make(sheets, edit => {
            edit.removeParameter(name);
            return undefined;
          });
        },
        locked,
      ),
    ],
  };
}
function projectSheet(making: Making, entity: Entity): PropSheet {
  const { model } = making;
  const elements = elementsOf(model);
  const counts = new Map<string, number>();
  for (const one of elements) {
    const words = typeWords(one.type);
    counts.set(words, (counts.get(words) ?? 0) + 1);
  }
  return {
    icon: 'cube',
    colour: 'amber',
    title: nameOf(model, entity),
    subtitle: 'BIM model',
    groups: [
      ['Project', [naming(making, entity), describing(making, entity)]],
      [
        'File',
        [
          ['Schema', model.schema.name],
          ['Form', model.form === 'xml' ? 'ifcXML' : 'IFC (STEP)'],
          ['Entities', String(model.entities.size)],
        ],
      ],
      [
        'Holds',
        [
          ['Storeys', String(storeysOf(model).length)],
          ...[...counts].sort((a, b) => b[1] - a[1]).map(([words, count]): PropRow => [words, String(count)]),
        ],
      ],
      ...propertyGroups(making, entity),
    ],
  };
}

/** The sheet of what a key names; nothing where the model has it no more. */
export function sheetOf(box: Readonly<Box>, key: string, sheets: Sheets<Box>): PropSheet | null {
  const model = modelOf(box.text);
  const making: Making = { model, sheets, locked: sheets.locked };
  const parameter = parameterOf(key);
  if (parameter !== undefined) {
    return parameterSheet(making, parameter);
  }
  const entity = model.get(key);
  if (!entity) {
    return null;
  }
  try {
    const element = elementIn(model, key);
    if (element) {
      return elementSheet(making, entity, element);
    }
  } catch (error) {
    return {
      icon: 'cube',
      title: nameOf(model, entity),
      subtitle: entity.type,
      groups: [['Wrong', [['', why(error)]]]],
    };
  }
  if (model.is(entity, 'IfcBuildingStorey')) {
    return storeySheet(making, entity);
  }
  if (model.is(entity, 'IfcTypeObject')) {
    return typeSheet(making, entity);
  }
  if (entity.type === 'IfcMaterial') {
    return materialSheet(making, entity);
  }
  return entity.type === 'IfcProject' ? projectSheet(making, entity) : null;
}
/** What several selected elements have in common: their storey, their material, and their type where it is one kind. */
export function severalSheet(
  box: Readonly<Box>,
  keys: readonly string[],
  sheets: Sheets<Box>,
): ReadonlyArray<PropGroup | Falsy> {
  const model = modelOf(box.text);
  const making: Making = { model, sheets, locked: sheets.locked };
  const elements = keys.flatMap(key => elementIn(model, key) ?? []);
  if (elements.length !== keys.length || !elements[0]) {
    return [];
  }
  const ids = elements.map(one => one.id);
  const same = (values: readonly string[]): { value: string; differs: boolean } => ({
    value: values[0] ?? '',
    differs: values.some(one => one !== values[0]),
  });
  const storey = same(elements.map(one => one.storey ?? ''));
  const material = same(ids.map(id => materialsOf(model, model.get(id))[0]?.id ?? ''));
  const type = same(elements.map(one => one.of ?? ''));
  const [first] = elements;
  const types = elements.every(one => one.type === first.type)
    ? typeChoice(making, ids, first.type, type.value)
    : undefined;
  const kind = kindOf(first);
  /* a measure they all have is set for all of them at once */
  const shared = kind
    ? Object.keys(first.dims).filter(name => elements.every(one => one.sets.includes(name) && name !== 'Length'))
    : [];
  return [
    [
      'All of them',
      [
        ['Storey', { ...storeyChoice(making, ids, storey.value), differs: storey.differs }],
        ['Material', { ...materialChoice(making, ids, material.value), differs: material.differs }],
        ...(types ? [['Type', { ...types, differs: type.differs }] satisfies PropRow] : []),
      ],
    ],
    !!shared.length && [
      'Measures',
      shared.map(name => {
        const values = same(elements.map(one => metres(one.dims[name] ?? 0)));
        const [label, field] = measure(making, name, first.dims[name], undefined, to => {
          does(making, edit => {
            for (const id of ids) {
              edit.setMeasure(id, name, to);
            }
          });
        });
        return typeof field === 'object' && 'field' in field
          ? [label, { ...field, differs: values.differs }]
          : [label, field];
      }),
    ],
  ];
}
