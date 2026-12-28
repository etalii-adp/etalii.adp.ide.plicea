/* Builds the groups of the Properties for the items that are chosen. */
import { type ItemChange, type ReportFormat, titled } from '../format/format';
import type { Box, ChartSaid, ColumnSaid, Item, LookName, Report, SeriesSaid, TableSaid } from '../format/report';
import {
  type Choice,
  type Named,
  type PropGroup,
  type PropRow,
  type Sheets,
  choice,
  numbered,
  sought,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import {
  CM,
  FONTS,
  FORMATS,
  type ReportBox,
  SIDES,
  UPRIGHT,
  bandsIn,
  changeBy,
  cm,
  colourRows,
  listed,
  withColumn,
} from './properties';
import { chartNow, inList, tableNow } from './follow';
import { asKind, dataOf, newChart, putAt } from '../format/compose';
import { colourOf } from '../layout/dress';
import { CHART_KINDS, type ChartKind, SLOTS, type Slot, kindSaid } from '../chart/kinds';

/* Makes the groups of the Properties of an item. */
export class Sheet {
  readonly locked: boolean;
  readonly format: ReportFormat;
  readonly report: Report;
  readonly sheets: Sheets<ReportBox>;
  readonly pick: string;

  constructor(format: ReportFormat, report: Report, sheets: Sheets<ReportBox>, pick: string) {
    this.format = format;
    this.report = report;
    this.sheets = sheets;
    this.pick = pick;

    this.locked = sheets.locked;
  }
  run(operation: (text: string, named: Named) => string): void {
    void changeBy(this.sheets, operation, this.pick);
  }

  /* ---- expressions ---- */

  /* what a value may be: a field of the data, or anything as an expression */
  fields(data: string): Choice[] {
    return (dataOf(this.report, data)?.fields ?? []).map(one => [one.name, titled(one.name)]);
  }
  checked(expression: string): string {
    const wrong = expression.trim() && this.format.expressions.wrong(expression);
    if (wrong) {
      throw new Error(`"${expression}" is not understood: ${wrong}`);
    }
    return expression;
  }
  /* the rows of a value: the field it is of, what is measured of it, and the expression it is */
  value(
    label: string,
    data: string,
    now: string,
    set: (text: string, value: string, named: Named) => string,
    none?: string,
    measured = true,
  ): PropRow[] {
    const { expressions, measures } = this.format;
    const split = expressions.split(now);
    const own = split ? split.field : now ? '\u0000' : '';
    const measure = split?.measure ?? '';
    const made = (field: string, by: string): string =>
      field ? (by ? expressions.measured(field, by) : expressions.field(field)) : '';
    const write = (value: string): void => {
      this.run((text, named) => set(text, this.checked(value), named));
    };
    const measuring = none === undefined && measured && measures.length > 0;
    return [
      [
        label,
        choice(
          own,
          [
            ...(none === undefined && now ? [] : [['', none ?? 'Choose a field'] as const]),
            ...this.fields(data),
            ...(own === '\u0000' ? [['\u0000', 'An expression'] as const] : []),
          ],
          field => {
            if (field !== '\u0000') {
              const type = dataOf(this.report, data)?.fields.find(one => one.name === field)?.type;
              write(made(field, measuring ? measure || (type === 'number' ? 'Sum' : 'Count') : ''));
            }
          },
          this.locked,
        ),
      ],
      ...(measuring && split
        ? [
            [
              'Shown as',
              choice(
                measure,
                [['', 'Each value'], ...measures.map(one => [one.id, one.label] as const)],
                by => {
                  write(made(split.field, by));
                },
                this.locked,
              ),
            ] as PropRow,
          ]
        : []),
      ['Expression', { ...typed(now, write, this.locked), hint: expressions.hint }],
    ];
  }

  /* ---- looks ---- */

  look(keys: readonly string[], name: LookName): { value: string; differs: boolean } {
    const all = keys.map(key => String(this.report.items.get(key)?.look[name] ?? ''));
    return { value: all[0] ?? '', differs: all.some(one => one !== all[0]) };
  }
  set(keys: readonly string[], change: ItemChange): void {
    this.run((text, named) => this.format.write.set(text, named.all(keys), change).text);
  }
  colour(label: string, keys: readonly string[], name: 'colour' | 'fill' | 'lineColour'): PropRow[] {
    const now = this.look(keys, name);
    return colourRows(label, now.value, now.differs, this.locked, value => {
      if (value && !colourOf(value) && this.format.expressions.plain(value) !== undefined) {
        throw new Error(`"${value}" is no colour. Type a name, as Teal, or a value, as #0d9488.`);
      }
      this.set(keys, { [name]: value });
    });
  }
  tick(label: string, keys: readonly string[], name: 'bold' | 'italic' | 'underline'): PropRow {
    const now = this.look(keys, name);
    return [
      label,
      {
        field: now.value === 'true' ? 'true' : '',
        tick: true,
        lock: this.locked,
        differs: now.differs,
        set: value => {
          this.set(keys, { [name]: value ? 'true' : null });
        },
      },
    ];
  }
  letters(keys: readonly string[]): PropGroup {
    const of = (name: LookName): { value: string; differs: boolean } => this.look(keys, name);
    const chosen = (label: string, name: LookName, options: readonly Choice[]): PropRow => {
      const now = of(name);
      return [
        label,
        {
          ...choice(
            now.value,
            listed(options, now.value),
            value => {
              this.set(keys, { [name]: value || null });
            },
            this.locked,
          ),
          differs: now.differs,
        },
      ];
    };
    const size = of('size');
    const sized = Number.parseFloat(size.value);
    return [
      'Letters',
      [
        chosen('Font', 'font', FONTS),
        [
          'Size',
          {
            ...numbered(
              Number.isFinite(sized) ? String(sized) : '',
              value => {
                this.set(keys, { size: value || null });
              },
              this.locked,
              { min: 1, step: 1, unit: 'pt', hint: '10' },
            ),
            differs: size.differs,
          },
        ],
        this.tick('Bold', keys, 'bold'),
        this.tick('Italic', keys, 'italic'),
        this.tick('Underline', keys, 'underline'),
        ...this.colour('Colour', keys, 'colour'),
        chosen('Alignment', 'align', SIDES(of('align').value)),
        chosen('Upright', 'valign', UPRIGHT(of('valign').value)),
        chosen('Written as', 'format', FORMATS),
      ],
    ];
  }
  ground(keys: readonly string[], fills: boolean): PropGroup {
    const width = this.look(keys, 'lineWidth');
    const wide = Number.parseFloat(width.value);
    return [
      fills ? 'Fill and line' : 'Line',
      [
        ...(fills ? this.colour('Fill', keys, 'fill') : []),
        ...this.colour('Line', keys, 'lineColour'),
        [
          'Line width',
          {
            ...numbered(
              Number.isFinite(wide) ? String(wide) : '',
              value => {
                this.set(keys, { lineWidth: value || null });
              },
              this.locked,
              { min: 0, step: 0.25, unit: 'pt', hint: 'none' },
            ),
            differs: width.differs,
          },
        ],
      ],
    ];
  }

  place(item: Item): PropGroup {
    const of = (label: string, name: keyof Box, least: number): PropRow => [
      label,
      numbered(
        cm(item.box[name]),
        value => {
          if (value !== '' && Number(value) >= least) {
            this.run((text, named) => {
              const key = named.one(item.key);
              const now = this.format.read(text).items.get(key)?.box ?? item.box;
              return putAt(this.format, text, new Map([[key, { ...now, [name]: Number(value) * CM }]]));
            });
          }
        },
        this.locked,
        { min: least, step: 0.1, unit: 'cm' },
      ),
    ];
    return ['Place', [of('Left', 'x', 0), of('Top', 'y', 0), of('Width', 'width', 0), of('Height', 'height', 0)]];
  }

  /* ---- charts ---- */

  data(now: string, set: (text: string, name: string, named: Named) => string): PropRow {
    return [
      'Data',
      choice(
        now,
        listed(
          [
            ...(now ? [] : [['', 'Choose data'] as const]),
            ...this.report.data.map(one => [one.name, one.name] as const),
          ],
          now,
        ),
        name => {
          this.run((text, named) => set(text, name, named));
        },
        this.locked,
      ),
    ];
  }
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
  written(now: string, set: (change: Partial<ChartSaid>) => void): PropRow {
    return [
      'Written as',
      choice(
        now,
        listed(FORMATS, now),
        value => {
          set({ format: value });
        },
        this.locked,
      ),
    ];
  }
  /* the bands of a dial, as from-to in a colour */
  bands(chart: ChartSaid, set: (change: Partial<ChartSaid>) => void): PropRow[] {
    return [
      [
        'Bands',
        {
          ...typed(
            chart.ranges.map(one => `${one.from}-${one.to} ${one.colour ?? ''}`.trim()).join(', '),
            value => {
              set({ ranges: bandsIn(value) });
            },
            this.locked,
          ),
          hint: '0-60 green, 60-100 red',
        },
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
/* The group of a column of a table. */
export function columnGroup(sheet: Sheet, key: string, table: TableSaid, at: number): PropGroup {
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
