/* The Properties of a type and of a material. */
import { removes, type PropSheet } from '../../../../../../core/client/portal/tool/kit';
import { elementsOf } from '../../format/elements';
import { formulasOf } from '../../format/shapes/formulas';
import { KIND_NAMES, KINDS, measuresOf } from '../../format/schema/kinds';
import type { Entity } from '../../format/model';
import { lookOfMaterial, materialsOf } from '../../format/shapes/shapes';
import { nameOf, typeWords } from '../../format/words';
import { propertyGroups } from './property-sets';
import { does, looks, materialChoice, measure, naming, numberTyped, type Making } from '../rows';
import { make } from '../working';
/** The Properties of a type, which every element of it follows. */
export function typeSheet(making: Making, entity: Entity): PropSheet {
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
/** The Properties of a material: its name and its colour. */
export function materialSheet(making: Making, entity: Entity): PropSheet {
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
