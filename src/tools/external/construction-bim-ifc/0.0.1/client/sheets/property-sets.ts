/* The property sets of an element in the Properties. */
import { choice, typed, type PropGroup, type PropRow } from '../../../../../../core/client/portal/tool/kit';
import { FORMULAS, PARAMETERS } from '../../format/shapes/formulas';
import type { Entity } from '../../format/model';
import { propertySetsOf, type Property, type Said } from '../../format/properties';
import { metres } from '../../format/words';
import { does, numberTyped, refuse, type Falsy, type Making } from '../rows';

/* the property set a property goes into where none is named */
export const OWN_SET = 'Properties';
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
/** The row of one property of a set, which can be changed unless it is fixed. */
export function property(making: Making, id: string, set: string, one: Property, fixed: boolean): PropRow {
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
/** A group of rows for each property set of an entity, and the way to add a property. */
export function propertyGroups(making: Making, entity: Entity): Array<PropGroup | Falsy> {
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
