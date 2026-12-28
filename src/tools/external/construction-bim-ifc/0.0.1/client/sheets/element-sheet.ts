/* The Properties of an element. */
import { removes, type PropRow, type PropSheet } from '../../../../../../core/client/portal/tool/kit';
import type { Element } from '../../format/elements';
import { formulasOf } from '../../format/shapes/formulas';
import type { Entity } from '../../format/model';
import { materialsOf, shapeOf, typeOf } from '../../format/shapes/shapes';
import { volumeOf } from '../../format/shapes/solids';
import { areaOf, perimeterOf } from '../../format/shapes/vectors';
import { metres, nameOf, typeWords } from '../../format/words';
import { propertyGroups } from './property-sets';
import {
  COUNTED,
  does,
  looks,
  materialChoice,
  measure,
  naming,
  place,
  storeyChoice,
  typeChoice,
  type Making,
} from '../rows';
import { make } from '../working';
/** The Properties of one element: its type, its place, its measures and its property sets. */
export function elementSheet(making: Making, entity: Entity, one: Element): PropSheet {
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
