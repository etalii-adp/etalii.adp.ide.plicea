/* Builds the groups of the Properties for the items that are chosen. */
import type { ChartSaid, Item, SeriesSaid, TableSaid } from '../format/report';
import {
  type Named,
  type PropGroup,
  type PropRow,
  choice,
  sought,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import { colourRows, withColumn } from './properties';
import { chartNow, inList, tableNow } from './follow';
import { asKind, dataOf, newChart } from '../format/compose';
import { CHART_KINDS, type ChartKind, SLOTS, type Slot, kindSaid } from '../chart/kinds';
import { SheetText } from './sheet/sheet-text';
import { columnGroup } from './sheet/column-group';

/* Makes the groups of the Properties of an item. */
export class Sheet extends SheetText {
  chart(item: Item, chart: ChartSaid): Array<PropGroup | false> {
    const { format, locked } = this;
    const set = (change: Partial<ChartSaid>): void => {
      this.run((text, named) => format.write.chart(text, named.one(item.key), change));
    };
    /* the series as they are now, with the one that was drawn at a place changed */
    const among =
      (at: number, by: (all: SeriesSaid[], at: number) => readonly SeriesSaid[]) =>
      (text: string, named: Named): string =>
        chartNow(format, text, named.one(item.key), now => ({ series: inList(chart.series, now.series, at, by) }));
    const word = (
      label: string,
      name: 'title' | 'categoryTitle' | 'valueTitle' | 'min' | 'max',
      hint = '',
    ): PropRow => [
      label,
      {
        ...typed(
          chart[name],
          value => {
            set({ [name]: name === 'min' || name === 'max' ? this.checked(value.trim()) : value });
          },
          locked,
        ),
        hint,
      },
    ];
    const takes = format.takes(chart.kind);
    const { form } = kindSaid(chart.kind);
    const several = (place: number, change: (one: SeriesSaid) => SeriesSaid): ReturnType<typeof among> =>
      among(place, (all, at) => all.map((one, i) => (i === at ? change(one) : one)));
    const series = chart.series.map((one, at): PropGroup => {
      const kind = one.kind ?? chart.kind;
      return [
        chart.series.length > 1 ? `Series ${at + 1}: ${one.name}` : 'Values',
        [
          ...(form === 'dial'
            ? []
            : ([
                [
                  'Name',
                  typed(
                    one.name,
                    value => {
                      this.run(several(at, was => ({ ...was, name: value })));
                    },
                    locked,
                  ),
                ],
              ] as PropRow[])),
          ...kindSaid(kind).slots.flatMap((slot: Slot) =>
            this.value(
              kindSaid(kind).slots.length > 1 ? SLOTS[slot] : 'Value',
              chart.data,
              one.values[slot] ?? '',
              (text, value, named) =>
                several(at, was => ({ ...was, values: { ...was.values, [slot]: value } }))(text, named),
              undefined,
              format.gathers || form === 'dial',
            ),
          ),
          ...(form === 'parts'
            ? []
            : colourRows('Colour', one.colour ?? '', false, locked, value => {
                this.run(several(at, ({ colour: _, ...rest }) => (value ? { ...rest, colour: value } : rest)));
              })),
          ...(chart.series.length > 1 && !locked
            ? [
                [
                  '',
                  {
                    action: 'Remove this series',
                    icon: 'trash',
                    run: () => {
                      this.run(among(at, (all, place) => all.filter((_, i) => i !== place)));
                    },
                  },
                ] as PropRow,
              ]
            : []),
        ],
      ];
    });
    return [
      [
        'Chart',
        [
          [
            'Kind',
            sought(
              chart.kind,
              CHART_KINDS.filter(kind => format.charts.includes(kind)).map(
                kind => [kind, kindSaid(kind).label] as const,
              ),
              kind => {
                set(asKind(format, this.report, chart, kind as ChartKind));
              },
              locked,
              'Search charts',
            ),
          ],
          word('Title', 'title'),
          this.data(chart.data, (text, name, named) => {
            const data = dataOf(this.report, name);
            const known = new Set(data?.fields.map(one => one.name));
            const fits = [chart.category, chart.group, ...chart.series.flatMap(one => Object.values(one.values))].every(
              value => {
                const split = value ? format.expressions.split(value) : undefined;
                return !split || known.has(split.field);
              },
            );
            /* other data has other fields: the chart shows those it can */
            const { legend: _, ...fresh } = newChart(format, data, chart.kind);
            return format.write.chart(text, named.one(item.key), fits ? { data: name } : { ...fresh, data: name });
          }),
        ],
      ],
      takes.category && [
        form === 'plane' ? 'A point for each' : 'Categories',
        this.value(
          'Field',
          chart.data,
          chart.category,
          (text, value, named) => format.write.chart(text, named.one(item.key), { category: value }),
          'None',
        ),
      ],
      ...series,
      takes.group && [
        'Split into series by',
        this.value(
          'Field',
          chart.data,
          chart.group,
          (text, value, named) => format.write.chart(text, named.one(item.key), { group: value }),
          'Nothing',
        ),
      ],
      !locked &&
        takes.several && [
          'More',
          [
            [
              '',
              {
                action: 'Add a series',
                icon: 'plus',
                run: () => {
                  const used = new Set(chart.series.flatMap(one => Object.values(one.values)));
                  const data = dataOf(this.report, chart.data);
                  const free = data?.fields.filter(
                    field =>
                      field.type === 'number' &&
                      ![...used].some(value => format.expressions.split(value)?.field === field.name),
                  );
                  const [next] = newChart(
                    format,
                    data && {
                      ...data,
                      fields: [
                        ...(free?.length ? free : data.fields),
                        ...data.fields.filter(field => field.type !== 'number'),
                      ],
                    },
                    chart.kind,
                  ).series;
                  if (next) {
                    this.run((text, named) =>
                      chartNow(format, text, named.one(item.key), now => ({
                        series: [...now.series, next],
                        ...(now.legend === 'none' ? { legend: 'bottom' } : {}),
                      })),
                    );
                  }
                },
              },
            ],
          ],
        ],
      form === 'dial'
        ? [
            'Scale',
            [
              word('From', 'min', '0'),
              word('To', 'max', '100'),
              this.written(chart.format, set),
              ...this.bands(chart, set),
            ],
          ]
        : [
            'Axes and legend',
            [
              [
                'Legend',
                choice(
                  chart.legend,
                  [
                    ['none', 'None'],
                    ['top', 'Above'],
                    ['right', 'Right'],
                    ['bottom', 'Below'],
                    ['left', 'Left'],
                  ],
                  value => {
                    set({ legend: value as ChartSaid['legend'] });
                  },
                  locked,
                ),
              ],
              [
                'Amounts beside',
                {
                  field: chart.labels ? 'true' : '',
                  tick: true,
                  lock: locked,
                  set: value => {
                    set({ labels: !!value });
                  },
                },
              ],
              ...(form === 'parts'
                ? []
                : [
                    word('Categories say', 'categoryTitle'),
                    word('Amounts say', 'valueTitle'),
                    word('From', 'min', 'by itself'),
                    word('To', 'max', 'by itself'),
                  ]),
              this.written(chart.format, set),
            ],
          ],
    ];
  }
  /* ---- tables ---- */

  table(item: Item, table: TableSaid): Array<PropGroup | false> {
    const { format, locked } = this;
    const set = (change: Partial<TableSaid>): void => {
      this.run((text, named) => format.write.table(text, named.one(item.key), change));
    };
    return [
      [
        'Table',
        [
          this.data(table.data, (text, name, named) => format.write.table(text, named.one(item.key), { data: name })),
          ...this.value(
            'Grouped by',
            table.data,
            table.group,
            (text, value, named) => format.write.table(text, named.one(item.key), { group: value }),
            'Nothing',
          ),
          ...(table.group && this.format.summaries
            ? ([
                [
                  'Only the groups',
                  {
                    field: table.summary ? 'true' : '',
                    tick: true,
                    lock: locked,
                    set: value => {
                      set({ summary: !!value });
                    },
                  },
                ],
              ] as PropRow[])
            : []),
        ],
      ],
      ...table.columns.map((_, at) => columnGroup(this, item.key, table, at)),
      !locked && [
        'More',
        [
          [
            'Add a column',
            choice(
              '',
              [['', 'Choose a field'], ...this.fields(table.data)],
              name => {
                const field = dataOf(this.report, table.data)?.fields.find(one => one.name === name);
                if (field) {
                  this.run((text, named) =>
                    tableNow(format, text, named.one(item.key), now => ({ columns: withColumn(format, now, field) })),
                  );
                }
              },
              locked,
            ),
          ],
        ],
      ],
    ];
  }
}
