/* What the Properties say of what is chosen in a form: a section, or a setting with its label, its kind, its value and
   what goes with that kind, each changed there. */
import {
  choice,
  numbered,
  removes,
  sought,
  typed,
  type Choice,
  type DeepReadonly,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
} from '../../../../../core/client/portal/tool/kit';
import { nth } from '../../../../../core/platform/present';
import { FIELD_KINDS, type FieldKind, type FormDocument, type FormField } from './document';
import { move, placeOf, removeAll, rename, setChoices, setKind, setValue, valueText } from './edits';

/** The items of the project a setting can name, each called with where it is. */
export function itemChoices(host: Sheets<FormDocument>['host'], not: string): Choice[] {
  return host.hierarchy
    .everyItem()
    .filter(item => item.parent && item.id !== not)
    .map(item => [item.id, item.parent?.parent ? `${item.name} (${item.parent.name})` : item.name]);
}
/** What the value of a setting is, from what was typed or chosen in a control of it. */
export const choosesItem = (host: Sheets<FormDocument>['host'], id: string): [name: string, id: string] => [
  host.hierarchy.byId(id)?.name ?? '',
  id,
];

/* the rows of a setting's value, by its kind */
function valueRows(field: DeepReadonly<FormField>, element: string, sheets: Sheets<FormDocument>): PropRow[] {
  const { change, locked, host, item } = sheets;
  const set = (value: string, itemId?: string): void =>
    void change(doc => {
      setValue(doc, element, value, itemId);
    }, element);
  const text = valueText(field);
  switch (field[1]) {
    case 'tog':
      return [
        [
          'Value',
          {
            field: field[2] ? 'yes' : '',
            tick: true,
            lock: locked,
            set: on => {
              set(on ? 'Yes' : 'No');
            },
          },
        ],
      ];
    case 'num':
      return [['Value', numbered(text, set, locked, { step: 0.000001 })]];
    case 'ref':
      return [
        [
          'Item',
          sought(
            field[3],
            [
              ...(host.hierarchy.byId(field[3]) ? [] : [[field[3], field[2] || 'None'] as const]),
              ...itemChoices(host, item.id),
            ],
            id => {
              set(...choosesItem(host, id));
            },
            locked,
            'Search items',
          ),
        ],
      ];
    case 'sel': {
      const choices = field[3] ?? [];
      return [
        [
          'Value',
          choices.length ? choice(text, [...new Set([text, ...choices])], set, locked) : typed(text, set, locked),
        ],
        [
          'Choices, one on a line',
          typed(
            choices.join('\n'),
            told =>
              void change(doc => {
                setChoices(doc, element, told.split('\n'));
              }, element),
            locked,
            true,
          ),
        ],
      ];
    }
    default:
      return [['Value', typed(text, set, locked, field[1] === 'area')]];
  }
}
/* the buttons that move what is chosen, and the one that takes it away */
function changes(what: string, element: string, { change, locked }: Sheets<FormDocument>): PropGroup[] {
  const removal = removes(
    what,
    () =>
      void change(doc => {
        removeAll(doc, [element]);
      }, ''),
    locked,
  );
  if (!removal) {
    return [];
  }
  const moves = (by: -1 | 1) => (): void => {
    let to = element;
    void change(
      doc => {
        to = move(doc, element, by);
      },
      () => to,
    );
  };
  return [
    [
      removal[0],
      [
        ['', { action: 'Move up', icon: 'up', run: moves(-1) }],
        ['', { action: 'Move down', icon: 'down', run: moves(1) }],
        ...removal[1],
      ],
    ],
  ];
}

/** The sheet of an element of a form; nothing where the form has none of that name. */
export function formSheet(
  doc: DeepReadonly<FormDocument>,
  element: string,
  sheets: Sheets<FormDocument>,
): PropSheet | null {
  const place = placeOf(doc, element);
  if (!place) {
    return null;
  }
  const { change, locked } = sheets;
  const [title, fields] = nth(doc.sections, place.section);
  const called = (name: string): void =>
    void change(held => {
      rename(held, element, name);
    }, element);
  if (place.field === undefined) {
    return {
      icon: 'form',
      title,
      subtitle: 'Section',
      groups: [
        [
          'Section',
          [
            ['Title', typed(title, called, locked)],
            ['Settings', String(fields.length)],
          ],
        ],
        ...changes('section', element, sheets),
      ],
    };
  }
  const field = nth(fields, place.field);
  const kinds = FIELD_KINDS.map(([kind, label]): Choice => [kind, label]);
  return {
    icon: FIELD_KINDS.find(([kind]) => kind === field[1])?.[2] ?? 'form',
    title: field[0],
    subtitle: `Setting of ${title}`,
    groups: [
      [
        'Setting',
        [
          ['Name', typed(field[0], called, locked)],
          [
            'Kind',
            choice(
              field[1],
              kinds,
              kind =>
                void change(held => {
                  setKind(held, element, kind as FieldKind);
                }, element),
              locked,
            ),
          ],
          ...valueRows(field, element, sheets),
        ],
      ],
      ...changes('setting', element, sheets),
    ],
  };
}
