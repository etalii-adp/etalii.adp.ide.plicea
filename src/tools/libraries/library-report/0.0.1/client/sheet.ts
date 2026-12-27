/* Builds the groups of the Properties for the items that are chosen. */
import { type ItemChange, type ReportFormat, titled } from '../model/format';
import type { Box, ChartSaid, ColumnSaid, Item, LookName, Report, SeriesSaid, TableSaid } from '../model/report';
import {
  type Choice,
  type PropGroup,
  type PropRow,
  type Sheets,
  choice,
  numbered,
  sought,
  typed,
} from '../../../../../core/client/common/tool/kit';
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
import { asKind, dataOf, newChart, putAt } from '../model/compose';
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
  run(operation: (text: string) => string): void {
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
    set: (text: string, value: string) => string,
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
      this.run(text => set(text, this.checked(value)));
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
    this.run(text => this.format.write.set(text, keys, change).text);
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
            this.run(text =>
              putAt(this.format, text, new Map([[item.key, { ...item.box, [name]: Number(value) * CM }]])),
            );
          }
        },
        this.locked,
        { min: least, step: 0.1, unit: 'cm' },
      ),
    ];
    return ['Place', [of('Left', 'x', 0), of('Top', 'y', 0), of('Width', 'width', 0), of('Height', 'height', 0)]];
  }

  /* ---- charts ---- */

  data(now: string, set: (text: string, name: string) => string): PropRow {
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
          this.run(text => set(text, name));
        },
        this.locked,
      ),
    ];
  }
  chart(item: Item, chart: ChartSaid): Array<PropGroup | false> {
    const { format, locked } = this;
    const set = (change: Partial<ChartSaid>): void => {
      this.run(text => format.write.chart(text, item.key, change));
    };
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
    const several = (at: number, change: Partial<SeriesSaid>): Partial<ChartSaid> => ({
      series: chart.series.map((one, i) => (i === at ? { ...one, ...change } : one)),
    });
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
                      set(several(at, { name: value }));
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
              (text, value) =>
                format.write.chart(text, item.key, several(at, { values: { ...one.values, [slot]: value } })),
              undefined,
              format.gathers || form === 'dial',
            ),
          ),
          ...(form === 'parts'
            ? []
            : colourRows('Colour', one.colour ?? '', false, locked, value => {
                const { colour: _, ...rest } = one;
                set({
                  series: chart.series.map((was, i) => (i === at ? (value ? { ...rest, colour: value } : rest) : was)),
                });
              })),
          ...(chart.series.length > 1 && !locked
            ? [
                [
                  '',
                  {
                    action: 'Remove this series',
                    icon: 'trash',
                    run: () => {
                      set({ series: chart.series.filter((_, i) => i !== at) });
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
          this.data(chart.data, (text, name) => {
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
            return format.write.chart(text, item.key, fits ? { data: name } : { ...fresh, data: name });
          }),
        ],
      ],
      takes.category && [
        form === 'plane' ? 'A point for each' : 'Categories',
        this.value(
          'Field',
          chart.data,
          chart.category,
          (text, value) => format.write.chart(text, item.key, { category: value }),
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
          (text, value) => format.write.chart(text, item.key, { group: value }),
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
                    set({ series: [...chart.series, next], ...(chart.legend === 'none' ? { legend: 'bottom' } : {}) });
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
      this.run(text => format.write.table(text, item.key, change));
    };
    return [
      [
        'Table',
        [
          this.data(table.data, (text, name) => format.write.table(text, item.key, { data: name })),
          ...this.value(
            'Grouped by',
            table.data,
            table.group,
            (text, value) => format.write.table(text, item.key, { group: value }),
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
                  set({ columns: withColumn(format, table, field) });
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
  const change = (to: Partial<ColumnSaid>): Partial<TableSaid> => ({
    columns: table.columns.map((one, i) => (i === at ? { ...one, ...to } : one)),
  });
  const set = (to: Partial<ColumnSaid>): void => {
    sheet.run(text => format.write.table(text, key, change(to)));
  };
  const moved = (by: number): void => {
    const all = [...table.columns];
    all.splice(at + by, 0, ...all.splice(at, 1));
    sheet.run(text => format.write.table(text, key, { columns: all }));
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
      ...sheet.value('Field', table.data, column.value, (text, value) =>
        format.write.table(text, key, change({ value })),
      ),
      [
        'Written as',
        choice(
          column.format ?? '',
          listed(FORMATS, column.format ?? ''),
          value => {
            const { format: _, ...rest } = column;
            sheet.run(text =>
              format.write.table(text, key, {
                columns: table.columns.map((one, i) =>
                  i === at ? { ...rest, ...(value ? { format: value } : {}) } : one,
                ),
              }),
            );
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
                  sheet.run(text =>
                    format.write.table(text, key, { columns: table.columns.filter((_, i) => i !== at) }),
                  );
                },
              },
            ],
          ].filter(Boolean) as PropRow[])),
    ],
  ];
}
