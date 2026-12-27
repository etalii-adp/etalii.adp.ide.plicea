/* What the Properties show of what is selected: an element with its measures, its place, its type, its material and
   its property sets; a storey, a type, a material, a parameter, and the project. A measure takes a number or a formula
   (=WallHeight - 1), and what is typed is one step of Undo. */
import {
  choice,
  numbered,
  removes,
  slid,
  typed,
  type Choice,
  type PropField,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
} from '../../../../../core/client/common/tool/kit';
import { fitsType, KIND_NAMES, KINDS, kindOf, measuresOf, type Edit } from '../model/edits';
import { elementIn, elementsOf, storeysOf, type Element } from '../model/elements';
import { modelOf } from '../model/file';
import {
  ELEVATION,
  formulasOf,
  FORMULAS,
  FUNCTION_NAMES,
  parametersOf,
  PARAMETERS,
  STOREY_HEIGHT,
} from '../model/formulas';
import type { Entity, Model } from '../model/model';
import { propertySetsOf, type Property, type Said } from '../model/properties';
import { lookOfMaterial, materialsOf, shapeOf, typeOf, type Look } from '../model/shapes';
import { volumeOf } from '../model/solids';
import { areaOf, perimeterOf } from '../model/vectors';
import { colourRead, colourSaid, metres, nameOf, typesOf, typeWords } from '../model/words';
import { change, make, parameterOf, why, type Box } from './working';

/* a group that is left out where there is nothing to say */
type Falsy = false | null | undefined | '' | 0;
/* the measures that are no length */
const COUNTED = new Set(['Steps']);
/* the property set a property goes into where none is named */
const OWN_SET = 'Properties';

/** A number as a person types it, with a comma or a point; nothing where it is none. */
export function numberTyped(said: string): number | undefined {
  const value = Number(said.trim().replace(',', '.'));
  return said.trim() && Number.isFinite(value) ? value : undefined;
}
/** A property as a person types it: "Pset_WallCommon.FireRating = REI 60"; nothing where it says no name or no value. */
export function propertyTyped(said: string): { set: string; name: string; value: Said } | undefined {
  const at = said.indexOf('=');
  const named = said.slice(0, Math.max(0, at)).trim();
  const value = said.slice(at + 1).trim();
  const dot = named.indexOf('.');
  const set = dot < 0 ? OWN_SET : named.slice(0, dot).trim();
  const name = named.slice(dot + 1).trim();
  if (!name || !set || !value) {
    return undefined;
  }
  const yes = /^(?:true|yes)$/i.test(value);
  return { set, name, value: yes || /^(?:false|no)$/i.test(value) ? yes : (numberTyped(value) ?? value) };
}

/** What a sheet is made with. */
interface Making {
  readonly model: Model;
  readonly sheets: Sheets<Box>;
  readonly locked: boolean;
}
const does = ({ sheets }: Making, by: (edit: Edit) => unknown): void => {
  change(sheets, edit => {
    by(edit);
    return undefined;
  });
};
const refuse = ({ sheets }: Making, message: string): void => {
  sheets.host.problems.failed(sheets.item, message);
};
/* a measure: its number, or its formula with what that comes to in the label */
function measure(
  making: Making,
  name: string,
  value: number | undefined,
  formula: string | undefined,
  set: (to: number | string | undefined) => void,
  back?: () => void,
): PropRow {
  const unit = COUNTED.has(name) ? '' : ' m';
  const worked = value === undefined ? '' : `${metres(value)}${unit}`;
  const field: PropField = {
    ...typed(
      formula === undefined ? (value === undefined ? '' : metres(value)) : `=${formula}`,
      said => {
        const number = numberTyped(said);
        if (said.trim().startsWith('=')) {
          set(said.trim());
        } else if (number !== undefined) {
          set(number);
        } else if (!said.trim()) {
          set(undefined);
        } else {
          refuse(making, `${name} is a number, or a formula that starts with = , and not "${said}".`);
        }
      },
      making.locked,
    ),
    hint: 'A number, or =formula',
  };
  const label = formula !== undefined && worked ? `${name} (${worked})` : `${name}${unit ? ' (m)' : ''}`;
  return back && !making.locked ? [label, field, false, back] : [label, field];
}
const place = (
  { locked }: Making,
  label: string,
  value: number,
  set: (to: number) => void,
  unit = 'm',
  step = 0.1,
): PropRow => [
  label,
  numbered(
    metres(value),
    said => {
      const number = numberTyped(said);
      if (number !== undefined) {
        set(number);
      }
    },
    locked,
    { step, unit },
  ),
];
const naming = (making: Making, entity: Entity): PropRow => [
  'Name',
  typed(
    making.model.words(entity, 'Name'),
    value => {
      does(making, edit => {
        edit.rename(entity.id, value);
      });
    },
    making.locked,
  ),
];
const describing = (making: Making, entity: Entity): PropRow => [
  'Description',
  typed(
    making.model.words(entity, 'Description'),
    value => {
      does(making, edit => {
        edit.describe(entity.id, value);
      });
    },
    making.locked,
    true,
  ),
];

/* ---- choosing ---- */

const materialChoice = (making: Making, ids: readonly string[], now: string): PropField =>
  choice(
    now,
    [['', 'None'], ...making.model.all('IfcMaterial').map((one): Choice => [one.id, nameOf(making.model, one)])],
    value => {
      does(making, edit => {
        edit.assignMaterial(ids, value || undefined);
      });
    },
    making.locked,
  );
const storeyChoice = (making: Making, ids: readonly string[], now: string): PropField => {
  const storeys = storeysOf(making.model);
  return choice(
    now,
    [
      ...(storeys.some(one => one.id === now) ? [] : [[now, 'None'] satisfies Choice]),
      ...storeys.map((one): Choice => [one.id, one.name || 'Storey']),
    ],
    value => {
      if (value) {
        does(making, edit => {
          edit.toStorey(ids, value);
        });
      }
    },
    making.locked,
  );
};
const typeChoice = (making: Making, ids: readonly string[], type: string, now: string): PropField | undefined => {
  const fitting = typesOf(making.model).filter(one => fitsType(type, one.type));
  return fitting.length
    ? choice(
        now,
        [['', 'None'], ...fitting.map((one): Choice => [one.id, nameOf(making.model, one)])],
        value => {
          does(making, edit => {
            edit.assignType(ids, value || undefined);
          });
        },
        making.locked,
      )
    : undefined;
};
/* a colour as #rrggbb, and how far it is seen through */
function looks(making: Making, look: Look | undefined, set: (look: Look | undefined) => void, hint: string): PropRow[] {
  const { locked } = making;
  return [
    [
      'Colour',
      {
        ...typed(
          look ? colourSaid(look) : '',
          said => {
            const read = said.trim() ? colourRead(said, look?.clear ?? 0) : undefined;
            if (said.trim() && !read) {
              refuse(making, `A colour is written as #rrggbb, and not "${said}".`);
              return;
            }
            set(read);
          },
          locked,
        ),
        hint,
      },
    ],
    ...(look
      ? [
          [
            'Transparency',
            slid(
              Math.round(look.clear * 100),
              0,
              100,
              5,
              value => {
                set({ colour: look.colour, clear: value / 100 });
              },
              locked,
              { unit: '%' },
            ),
          ] satisfies PropRow,
        ]
      : []),
  ];
}

/* ---- property sets ---- */

function property(making: Making, id: string, set: string, one: Property, fixed: boolean): PropRow {
  const { value } = one;
  if (value === undefined || fixed) {
    return [
      one.name,
      value === undefined ? 'only shown in its text' : typeof value === 'number' ? metres(value) : String(value),
    ];
  }
  const to = (said: Said): void => {
    does(making, edit => {
      edit.setProperty(id, set, one.name, said);
    });
  };
  const gone = (): void => {
    does(making, edit => {
      edit.removeProperty(id, set, one.name);
    });
  };
  if (typeof value === 'boolean') {
    return [
      one.name,
      choice(
        value ? 'Yes' : 'No',
        ['Yes', 'No', ...(making.locked ? [] : ['Remove'])],
        said => {
          if (said === 'Remove') {
            gone();
          } else {
            to(said === 'Yes');
          }
        },
        making.locked,
      ),
    ];
  }
  return [
    one.name,
    typed(
      String(value),
      said => {
        const number = typeof value === 'number' ? numberTyped(said) : undefined;
        if (!said.trim()) {
          gone();
        } else {
          to(number ?? said);
        }
      },
      making.locked,
    ),
  ];
}
function propertyGroups(making: Making, entity: Entity): Array<PropGroup | Falsy> {
  const sets = propertySetsOf(making.model, entity).filter(one => one.name !== FORMULAS && one.name !== PARAMETERS);
  return [
    ...sets.map((set): PropGroup => [
      set.name || 'Properties',
      set.properties.map(one => property(making, entity.id, set.name, one, !!set.quantities)),
    ]),
    !making.locked && [
      'Add a property',
      [
        [
          'Property',
          {
            ...typed(
              '',
              said => {
                const read = propertyTyped(said);
                if (read) {
                  does(making, edit => {
                    edit.setProperty(entity.id, read.set, read.name, read.value);
                  });
                } else if (said.trim()) {
                  refuse(making, `A property is written as Set.Name = value, and not "${said}".`);
                }
              },
              making.locked,
            ),
            hint: 'Set.Name = value',
          },
        ],
      ],
    ],
  ];
}

/* ---- each kind of thing ---- */

function elementSheet(making: Making, entity: Entity, one: Element): PropSheet {
  const { model, locked, sheets } = making;
  const type = typeOf(model, entity);
  const own = formulasOf(model, entity);
  const typeSays = formulasOf(model, type);
  const [material] = materialsOf(model, entity);
  const shape = shapeOf(model, entity);
  const look = shape.parts.find(part => part.look)?.look;
  const types = typeChoice(making, [one.id], one.type, one.of ?? '');
  const area = one.outline ? Math.abs(areaOf(one.outline)) : undefined;
  const holes = (one.holes ?? []).reduce((sum, hole) => sum + Math.abs(areaOf(hole)), 0);
  const volume = shape.missed.length ? 0 : shape.parts.reduce((sum, part) => sum + Math.abs(volumeOf(part.faces)), 0);
  const host = one.host === undefined ? undefined : model.get(one.host);
  const measures = Object.entries(one.dims).map(([name, value]): PropRow => {
    if (!one.sets.includes(name)) {
      return [name, `${metres(value)}${COUNTED.has(name) ? '' : ' m'}`];
    }
    const says = typeSays.has(name);
    const follow = (): void => {
      does(making, edit => {
        edit.setMeasure(one.id, name, undefined);
      });
    };
    return measure(
      making,
      name,
      value,
      own.get(name) ?? (says ? typeSays.get(name) : undefined),
      to => {
        does(making, edit => {
          edit.setMeasure(one.id, name, to);
        });
      },
      says && own.has(name) ? follow : undefined,
    );
  });
  const moves = one.host === undefined;
  return {
    icon: 'cube',
    colour: 'amber',
    title: one.name || typeWords(one.type),
    subtitle: typeWords(one.type),
    groups: [
      [
        typeWords(one.type),
        [
          naming(making, entity),
          ...(types
            ? [['Type', types] satisfies PropRow]
            : type
              ? [['Type', nameOf(model, type)] satisfies PropRow]
              : []),
          ['Storey', storeyChoice(making, [one.id], one.storey ?? '')],
          ...(host ? [['In', nameOf(model, host)] satisfies PropRow] : []),
          ['Material', materialChoice(making, [one.id], material?.id ?? '')],
          ...looks(
            making,
            look,
            to => {
              does(making, edit => {
                edit.colour(one.id, to);
              });
            },
            'As its material',
          ),
        ],
      ],
      !!measures.length && ['Measures', measures],
      moves && [
        'Place',
        [
          place(making, 'X', one.at[0], to => {
            does(making, edit => {
              edit.place(one.id, [to, one.at[1]]);
            });
          }),
          place(making, 'Y', one.at[1], to => {
            does(making, edit => {
              edit.place(one.id, [one.at[0], to]);
            });
          }),
          place(
            making,
            'Turned',
            one.turn,
            to => {
              does(making, edit => {
                edit.turnTo(one.id, to);
              });
            },
            '°',
            15,
          ),
        ],
      ],
      [
        'Amounts',
        [
          ...(area === undefined || !one.outline
            ? []
            : ([
                ['Area', `${metres(area - holes)} m²`],
                ['Around', `${metres(perimeterOf(one.outline))} m`],
              ] satisfies PropRow[])),
          ['Volume', volume ? `${metres(volume)} m³` : 'not known'],
        ],
      ],
      ...propertyGroups(making, entity),
      [
        'IFC',
        [
          ['Entity', one.type],
          ['GlobalId', model.words(entity, 'GlobalId')],
        ],
      ],
      removes(
        typeWords(one.type).toLowerCase(),
        () => {
          make(sheets, edit => {
            edit.remove([one.id]);
            return undefined;
          });
        },
        locked,
      ),
    ],
  };
}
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
function typeSheet(making: Making, entity: Entity): PropSheet {
  const { model, locked, sheets } = making;
  const formulas = formulasOf(model, entity);
  const kind = KIND_NAMES.find(one => KINDS[one].typed === entity.type);
  const count = elementsOf(model).filter(one => one.of === entity.id).length;
  const [material] = materialsOf(model, entity);
  return {
    icon: 'copy',
    title: nameOf(model, entity),
    subtitle: `${kind ? KINDS[kind].label : typeWords(entity.type)} type`,
    groups: [
      [
        'Type',
        [
          naming(making, entity),
          ['Material', materialChoice(making, [entity.id], material?.id ?? '')],
          ['Elements', `${count} of this type`],
        ],
      ],
      !!kind && [
        'Measures of all of them',
        measuresOf(kind).map(name => {
          const formula = formulas.get(name);
          const number = formula === undefined ? undefined : numberTyped(formula);
          return measure(making, name, number, number === undefined ? formula : undefined, to => {
            does(making, edit => {
              edit.setTypeMeasure(entity.id, name, to);
            });
          });
        }),
      ],
      ...propertyGroups(making, entity),
      removes(
        'type',
        () => {
          make(sheets, edit => {
            edit.removeType(entity.id);
            return undefined;
          });
        },
        locked,
      ),
    ],
  };
}
function materialSheet(making: Making, entity: Entity): PropSheet {
  const { model, locked, sheets } = making;
  const uses = elementsOf(model).filter(one => materialsOf(model, model.get(one.id)).includes(entity)).length;
  return {
    icon: 'palette',
    title: nameOf(model, entity),
    subtitle: 'Material',
    groups: [
      [
        'Material',
        [
          naming(making, entity),
          ...looks(
            making,
            lookOfMaterial(model, entity),
            to => {
              if (to) {
                does(making, edit => {
                  edit.colourMaterial(entity.id, to);
                });
              }
            },
            '#rrggbb',
          ),
          ['Elements', `${uses} made of it`],
        ],
      ],
      removes(
        'material',
        () => {
          make(sheets, edit => {
            edit.removeMaterial(entity.id);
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
              one.length ? 'Metres' : 'A plain number',
              ['Metres', 'A plain number'],
              value => {
                does(making, edit => {
                  edit.setParameter(name, {
                    value: one.value,
                    length: value === 'Metres',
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
