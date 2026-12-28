/* The rows of the Properties: a measure, a place, a name, a choice and a colour. */
import {
  choice,
  numbered,
  slid,
  typed,
  type Choice,
  type PropField,
  type PropRow,
  type Sheets,
} from '../../../../../core/client/portal/tool/kit';
import type { Edit } from '../format/edits/edits';
import { storeysOf } from '../format/elements';
import { fitsType } from '../format/schema/kinds';
import type { Entity, Model } from '../format/model';
import type { Look } from '../format/shapes/shapes';
import { colourRead, colourSaid, metres, nameOf, typesOf } from '../format/words';
import { change, type Box } from './working';

/* a group that is left out where there is nothing to say */
export type Falsy = false | null | undefined | '' | 0;
/* the measures that are no length */
export const COUNTED: ReadonlySet<string> = new Set(['Steps']);
/** A number as a person types it, with a comma or a point; nothing where it is none. */
export function numberTyped(said: string): number | undefined {
  const value = Number(said.trim().replace(',', '.'));
  return said.trim() && Number.isFinite(value) ? value : undefined;
}
/** What a sheet is made with. */
export interface Making {
  readonly model: Model;
  readonly sheets: Sheets<Box>;
  readonly locked: boolean;
}
export const does = ({ sheets }: Making, by: (edit: Edit) => unknown): void => {
  change(sheets, edit => {
    by(edit);
    return undefined;
  });
};
export const refuse = ({ sheets }: Making, message: string): void => {
  sheets.host.problems.failed(sheets.item, message);
};
/* a measure: its number, or its formula with what that comes to in the label */
export function measure(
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
export const place = (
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
export const naming = (making: Making, entity: Entity): PropRow => [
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
export const describing = (making: Making, entity: Entity): PropRow => [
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
export const materialChoice = (making: Making, ids: readonly string[], now: string): PropField =>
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
export const storeyChoice = (making: Making, ids: readonly string[], now: string): PropField => {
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
export const typeChoice = (
  making: Making,
  ids: readonly string[],
  type: string,
  now: string,
): PropField | undefined => {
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
export function looks(
  making: Making,
  look: Look | undefined,
  set: (look: Look | undefined) => void,
  hint: string,
): PropRow[] {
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
