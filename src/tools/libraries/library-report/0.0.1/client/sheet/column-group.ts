/* The group of a column of a table in the Properties. */
import type { SheetText } from './sheet-text';
import type { TableSaid, ColumnSaid } from '../../format/report';
import {
  type PropGroup,
  type Named,
  typed,
  choice,
  numbered,
  type PropRow,
} from '../../../../../../core/client/portal/tool/kit';
import { tableNow, inList } from '../follow';
import { listed, FORMATS, cm, CM } from '../properties';

/* The group of a column of a table. */
export function columnGroup(sheet: SheetText, key: string, table: TableSaid, at: number): PropGroup {
  const { format, locked } = sheet;
  const column = table.columns[at] ?? { header: '', value: '', width: 72 };
  /* the columns as they are now, with the one this group was drawn of changed */
  const among =
    (by: (all: ColumnSaid[], at: number) => readonly ColumnSaid[]) =>
    (text: string, named: Named): string =>
      tableNow(format, text, named.one(key), now => ({ columns: inList(table.columns, now.columns, at, by) }));
  const changed = (by: (one: ColumnSaid) => ColumnSaid): ReturnType<typeof among> =>
    among((all, place) => all.map((one, i) => (i === place ? by(one) : one)));
  const set = (to: Partial<ColumnSaid>): void => {
    sheet.run(changed(one => ({ ...one, ...to })));
  };
  const moved = (by: number): void => {
    sheet.run(
      among((all, place) => {
        all.splice(Math.max(0, place + by), 0, ...all.splice(place, 1));
        return all;
      }),
    );
  };
  return [
    `Column ${at + 1}${column.header ? `: ${column.header}` : ''}`,
    [
      [
        'Header',
        typed(
          column.header,
          value => {
            set({ header: value });
          },
          locked,
        ),
      ],
      ...sheet.value('Field', table.data, column.value, (text, value, named) =>
        changed(one => ({ ...one, value }))(text, named),
      ),
      [
        'Written as',
        choice(
          column.format ?? '',
          listed(FORMATS, column.format ?? ''),
          value => {
            sheet.run(changed(({ format: _, ...rest }) => ({ ...rest, ...(value ? { format: value } : {}) })));
          },
          locked,
        ),
      ],
      [
        'Alignment',
        choice(
          column.align ?? '',
          [
            ...(column.align ? [] : [['', 'By itself'] as const]),
            ['left', 'Left'],
            ['center', 'Centre'],
            ['right', 'Right'],
          ],
          value => {
            set({ align: value as 'left' });
          },
          locked,
        ),
      ],
      [
        'Width',
        numbered(
          cm(column.width),
          value => {
            if (Number(value) > 0) {
              set({ width: Number(value) * CM });
            }
          },
          locked,
          { min: 0, step: 0.1, unit: 'cm' },
        ),
      ],
      [
        'Total',
        {
          ...typed(
            column.total ?? '',
            value => {
              set({ total: sheet.checked(value) });
            },
            locked,
          ),
          hint: format.expressions.hint,
        },
      ],
      ...(locked
        ? []
        : ([
            at > 0 && [
              '',
              {
                action: 'Move left',
                icon: 'up',
                run: () => {
                  moved(-1);
                },
              },
            ],
            at < table.columns.length - 1 && [
              '',
              {
                action: 'Move right',
                icon: 'down',
                run: () => {
                  moved(1);
                },
              },
            ],
            table.columns.length > 1 && [
              '',
              {
                action: 'Remove this column',
                icon: 'trash',
                run: () => {
                  sheet.run(among((all, place) => all.filter((_, i) => i !== place)));
                },
              },
            ],
          ].filter(Boolean) as PropRow[])),
    ],
  ];
}
