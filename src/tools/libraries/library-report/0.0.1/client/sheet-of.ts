/* The Properties of what is chosen, with what a table's columns and several items at once have. */
import type { Box, Item, Report } from '../format/report';
import type { ReportFormat } from '../format/format';
import {
  type DeepReadonly,
  type Named,
  type PropGroup,
  type PropSheet,
  type Sheets,
  choice,
  removes,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import { REPORT, type ReportBox, SECTION, changeBy, saidOf } from './properties';
import { movable, readOf } from './scene';
import { Sheet } from './sheet';
import { reportSheet, sectionSheet } from './report-sheet';
import { LINES, LINE_LABELS, type LineUp, linedUp, putAt } from '../format/compose';
import { columnGroup } from './sheet/column-group';

const ICONS: Readonly<Record<Item['kind'], string>> = {
  text: 'text-label',
  chart: 'chart',
  table: 'table',
  image: 'image',
  line: 'line-straight',
  box: 'chart',
  ellipse: 'chart',
  other: 'chart',
};
/** The sheet of an item, of a section or of the report itself, by its key; none for anything else. */
export function sheetOf(
  format: ReportFormat,
  doc: DeepReadonly<ReportBox>,
  element: string,
  sheets: Sheets<ReportBox>,
): PropSheet | null {
  const report = readOf(format, doc.text);
  if (report.fault) {
    return null;
  }
  const sheet = new Sheet(format, report, sheets, element);
  if (element === REPORT) {
    return reportSheet(sheet);
  }
  if (element.startsWith(SECTION)) {
    return sectionSheet(sheet, element.slice(SECTION.length));
  }
  const item = report.items.get(element);
  if (!item) {
    return null;
  }
  const { locked } = sheets;
  const holder = item.fixed ? report.items.get(movable(report, item.key)) : undefined;
  const at = holder?.table ? columnOf(holder, item) : undefined;
  return {
    icon: ICONS[item.kind],
    colour: 'blue',
    title: item.name,
    subtitle: item.fixed ? `${item.what} in a table` : item.what,
    groups: [
      !!item.unshown && ['Not shown', [['', item.unshown]]],
      item.kind === 'text' && [
        'Text',
        [
          [
            'Says',
            {
              ...typed(
                item.text ?? '',
                value => {
                  sheet.set([element], { text: sheet.checked(value) });
                },
                locked,
                true,
              ),
              hint: format.expressions.hint,
            },
          ],
          [
            'Show a field',
            choice(
              '',
              [['', 'Choose a field'], ...sheet.fields(holder?.table?.data ?? '')],
              name => {
                if (name) {
                  const inside = item.fixed || !format.gathers;
                  sheet.set([element], {
                    text: inside ? format.expressions.field(name) : format.expressions.measured(name, 'First'),
                  });
                }
              },
              locked,
            ),
          ],
        ],
      ],
      ...(item.chart ? sheet.chart(item, item.chart) : []),
      ...(item.table ? sheet.table(item, item.table) : []),
      item.kind === 'image' && [
        'Picture',
        [
          [
            'From',
            {
              ...typed(
                item.source?.startsWith('data:') ? '' : (item.source ?? ''),
                value => {
                  sheet.set([element], { source: value.trim() });
                },
                locked,
              ),
              hint: 'https://…',
            },
          ],
        ],
      ],
      holder?.table &&
        at !== undefined &&
        columnGroup(new Sheet(format, report, sheets, holder.key), holder.key, holder.table, at),
      item.kind === 'text' && sheet.letters([element]),
      !item.fixed && sheet.place(item),
      ['text', 'box', 'line', 'ellipse', 'image'].includes(item.kind) &&
        sheet.ground([element], item.kind !== 'line' && item.kind !== 'image'),
      !item.fixed && [
        'Item',
        [
          [
            'Name',
            typed(
              item.name,
              value => {
                if (value.trim() && value.trim() !== item.name) {
                  let key = element;
                  void sheets
                    .change(
                      (box, named) => {
                        const done = format.write.set(box.text, [named.one(element)], { name: value.trim() });
                        box.text = done.text;
                        key = done.keys[0] ?? element;
                      },
                      () => key,
                    )
                    .catch((error: unknown) => {
                      sheets.host.problems.failed(sheets.item, saidOf(error));
                    });
                }
              },
              locked,
            ),
          ],
        ],
      ],
      !item.fixed &&
        removes(
          `the ${item.what.toLowerCase()}`,
          () => void changeBy(sheets, (text, named) => format.write.remove(text, [named.one(element)]), ''),
          locked,
        ),
    ],
  };
}
/** Which column of a table a cell of it is in. */
export function columnOf(table: Item, cell: Item): number | undefined {
  let x = table.box.x;
  for (const [at, column] of (table.table?.columns ?? []).entries()) {
    if (cell.box.x < x + column.width - 0.5) {
      return at;
    }
    x += column.width;
  }
  return undefined;
}
/* some places, by what their items are called in the document a change is made of */
const placesNow = (places: ReadonlyMap<string, Box>, named: Named): Map<string, Box> =>
  new Map(
    [...places].flatMap(([key, box]) => {
      const now = named.at(key);
      return now === undefined ? [] : [[now, box] as const];
    }),
  );
/** What lines some items up, for the Properties, the context menu and the agent alike. */
export const lineUps = (
  format: ReportFormat,
  report: Report,
  keys: readonly string[],
): ReadonlyArray<{ id: LineUp; label: string; run: (text: string, named: Named) => string }> => {
  const items = keys.flatMap(key => report.items.get(key) ?? []).filter(one => !one.fixed);
  const room = report.page.width - report.page.left - report.page.right;
  return LINES.filter(to =>
    to === 'across' || to === 'down'
      ? items.length > 2
      : items.length > 1 || to === 'left' || to === 'centre' || to === 'right',
  ).map(to => ({
    id: to,
    label: LINE_LABELS[to],
    run: (text, named) => putAt(format, text, placesNow(linedUp(items, to, room), named)),
  }));
};
/** The groups for several selected at once: what they look like together, and how they line up. */
export function severalOf(
  format: ReportFormat,
  doc: DeepReadonly<ReportBox>,
  elements: readonly string[],
  sheets: Sheets<ReportBox>,
): Array<PropGroup | false> {
  const report = readOf(format, doc.text);
  const sheet = new Sheet(format, report, sheets, elements.join(' '));
  const texts = elements.filter(key => report.items.get(key)?.kind === 'text');
  return [
    texts.length > 0 && sheet.letters(texts),
    texts.length > 0 && sheet.ground(texts, true),
    !sheets.locked && [
      'Line up',
      lineUps(format, report, elements).map(one => [
        '',
        {
          action: one.label,
          icon: 'move',
          run: () => {
            sheet.run(one.run);
          },
        },
      ]),
    ],
  ];
}
