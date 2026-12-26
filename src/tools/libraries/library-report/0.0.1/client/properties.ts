/* What the Properties say of what is selected on a report, and change there: of a text what it says and in which letters,
   of a chart its kind, its data, its series and its axes, of a table its columns, its groups and its totals, of a picture
   where it is from; where each is and how large; of several the look they get together and how they line up; and of the
   report itself its page, its sections and its parameters. Places are said in centimetres, whatever the file has. */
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
  type PropSwatches,
  type Sheets,
} from '../../../../../core/client/common/tool/kit';
import { PALETTE } from '../chart/data';
import { CHART_KINDS, kindSaid, SLOTS, type ChartKind, type Slot } from '../chart/kinds';
import { colourOf } from '../layout/dress';
import { asKind, dataOf, LINE_LABELS, linedUp, LINES, newChart, putAt, type LineUp } from '../model/compose';
import { columnFor, titled, type ItemChange, type ReportFormat } from '../model/format';
import type {
  Box,
  ChartSaid,
  ColumnSaid,
  Item,
  LookName,
  PageSize,
  Report,
  SeriesSaid,
  TableSaid,
} from '../model/report';
import { movable, readOf } from './scene';

export interface ReportBox {
  text: string;
}
/** What stands for the report itself and for a section of it among what is selected. */
export const REPORT = '.report';
export const SECTION = '.section.';

type Changes = Pick<Sheets<ReportBox>, 'host' | 'item' | 'change'>;
export const saidOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
/** Changes a report by an operation on its text, as one step of Undo; what refuses it is said in the Problems. */
export function changeBy(sheets: Changes, operation: (text: string) => string, pick?: string): Promise<void> {
  return sheets
    .change(box => {
      box.text = operation(box.text);
    }, pick)
    .catch((error: unknown) => {
      sheets.host.problems.failed(sheets.item, saidOf(error));
    });
}
const CM = 72 / 2.54;
const cm = (points: number): string => String(Math.round((points / CM) * 100) / 100);

const NAMES = ['Blue', 'Orange', 'Teal', 'Yellow', 'Pink', 'Green', 'Purple', 'Red'];
const COLOURS: ReadonlyArray<readonly [css: string, name: string]> = [
  ['#1c2430', 'Ink'],
  ['#6b7280', 'Grey'],
  ['#d5d9df', 'Light grey'],
  ['#f0f2f5', 'Very light grey'],
  ['#ffffff', 'White'],
  ...PALETTE.map((css, at) => [css, NAMES[at] ?? css] as const),
];
const NO_PAINT = 'linear-gradient(to top right, transparent 46%, var(--red) 46% 54%, transparent 54%)';
const FONTS: readonly Choice[] = [
  '',
  'Arial',
  'Segoe UI',
  'Calibri',
  'Verdana',
  'Georgia',
  'Times New Roman',
  'Courier New',
].map(name => [name, name || 'The report\u2019s own']);
/* the ways a value is written that both formats know alike */
export const FORMATS: readonly Choice[] = [
  ['', 'As it is'],
  ['#,##0', '1,234'],
  ['#,##0.0', '1,234.5'],
  ['#,##0.00', '1,234.56'],
  ['0%', '12%'],
  ['0.0%', '12.3%'],
  ['yyyy-MM-dd', '2026-12-31'],
  ['dd MMM yyyy', '31 Dec 2026'],
  ['MMM yyyy', 'Dec 2026'],
  ['HH:mm', '18:30'],
  ['dd MMM HH:mm', '31 Dec 18:30'],
];
const listed = (options: readonly Choice[], value: string): readonly Choice[] =>
  options.some(([one]) => one === value) ? options : [...options, [value, value]];

class Sheet {
  readonly locked: boolean;
  constructor(
    readonly format: ReportFormat,
    readonly report: Report,
    readonly sheets: Sheets<ReportBox>,
    readonly pick: string,
  ) {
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
/** The columns of a table with one more, of a field, each narrower so that the table stays as wide as it was. */
export function withColumn(
  format: ReportFormat,
  table: TableSaid,
  field: { name: string; type: string },
): ColumnSaid[] {
  const wide = table.columns.reduce((sum, one) => sum + one.width, 0);
  const own = columnFor(format, field, wide / table.columns.length);
  const all = [
    ...table.columns,
    table.summary && field.type === 'number' && format.measures.length
      ? { ...own, value: format.expressions.measured(field.name, 'Sum') }
      : own,
  ];
  const by = wide / all.reduce((sum, one) => sum + one.width, 0);
  return all.map(one => ({ ...one, width: one.width * by }));
}
function columnGroup(sheet: Sheet, key: string, table: TableSaid, at: number): PropGroup {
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
const SIDES = (now: string): readonly Choice[] => sided(now, ['left', 'center', 'right'], ['Left', 'Centre', 'Right']);
const UPRIGHT = (now: string): readonly Choice[] =>
  sided(now, ['top', 'middle', 'bottom'], ['Top', 'Middle', 'Bottom']);
/* the sides, in the case the file writes them in */
function sided(now: string, sides: readonly string[], labels: readonly string[]): readonly Choice[] {
  const at = sides.indexOf(now.toLowerCase());
  return [['', 'By itself'], ...sides.map((side, i) => [i === at ? now : side, labels[i] ?? side] as const)];
}
function colourRows(
  label: string,
  now: string,
  differs: boolean,
  locked: boolean,
  set: (value: string | null) => void,
): PropRow[] {
  const swatches: PropSwatches = {
    swatch: differs ? '' : now.toLowerCase() || 'none',
    swatches: [
      ['none', `No ${label.toLowerCase()} of its own`, NO_PAINT],
      ...COLOURS.map(([css, name]) => [css, name, css] as const),
    ],
    set: value => {
      set(value === 'none' ? null : value);
    },
    lock: locked,
    differs,
  };
  return [
    [label, swatches],
    [
      `${label} value`,
      {
        ...typed(
          differs ? '' : now,
          value => {
            set(value.trim() || null);
          },
          locked,
        ),
        differs,
        hint: '#rrggbb',
      },
    ],
  ];
}
const NAMED: Readonly<Record<string, string>> = {
  green: '#008a17',
  yellow: '#f2a600',
  orange: '#f47230',
  red: '#ec4647',
  blue: '#257de0',
  grey: '#cfd4db',
};
/** The bands of a dial as a person types them: 0-60 green, 60-100 red. */
export function bandsIn(text: string): ChartSaid['ranges'] {
  return text
    .split(',')
    .filter(one => one.trim())
    .map(one => {
      const found = /^(-?[\d.]+)(?: ?- ?| to | )(-?[\d.]+)(?: (\S+))?$/.exec(one.trim().replace(/\s+/g, ' '));
      const colour = found?.[3] ? (NAMED[found[3].toLowerCase()] ?? colourOf(found[3])) : undefined;
      if (!found || (found[3] && !colour)) {
        throw new Error(`"${one.trim()}" is no band. Type each as 0-60 green, with a comma between two.`);
      }
      return { from: Number(found[1]), to: Number(found[2]), ...(colour ? { colour } : {}) };
    });
}

/* ---- the sheets ------------------------------------------------------------------------------------------------------- */

const PAGES: ReadonlyArray<readonly [name: string, width: number, height: number]> = [
  ['A4', 595.28, 841.89],
  ['A3', 841.89, 1190.55],
  ['A5', 419.53, 595.28],
  ['Letter', 612, 792],
  ['Legal', 612, 1008],
  ['Screen 16:9', 960, 540],
];
function reportSheet(sheet: Sheet): PropSheet {
  const { format, report, locked, sheets } = sheet;
  const { page } = report;
  const set = (change: Partial<PageSize>): void => {
    sheet.run(text => format.write.page(text, change));
  };
  const near = (a: number, b: number): boolean => Math.abs(a - b) < 2;
  const known = PAGES.find(
    ([, w, h]) => (near(w, page.width) && near(h, page.height)) || (near(h, page.width) && near(w, page.height)),
  );
  const across = page.width > page.height;
  const side = (label: string, name: keyof PageSize): PropRow => [
    label,
    numbered(
      cm(page[name]),
      value => {
        if (value !== '' && Number(value) >= 0) {
          set({ [name]: Number(value) * CM });
        }
      },
      locked,
      { min: 0, step: 0.5, unit: 'cm' },
    ),
  ];
  return {
    icon: 'chart',
    colour: 'blue',
    title: sheets.item.name,
    subtitle: 'The report itself',
    groups: [
      [
        'Report',
        [
          [
            'About',
            typed(
              report.about,
              value => {
                sheet.run(text => format.write.about(text, value));
              },
              locked,
              true,
            ),
          ],
          ['Data', report.data.map(one => one.name).join(', ') || 'None yet: add some in the view Table'],
        ],
      ],
      [
        'Page',
        [
          [
            'Size',
            choice(
              known?.[0] ?? '',
              [...(known ? [] : [['', 'Its own'] as const]), ...PAGES.map(([name]) => [name, name] as const)],
              name => {
                const found = PAGES.find(one => one[0] === name);
                if (found) {
                  const [, w, h] = found;
                  set(across === w > h ? { width: w, height: h } : { width: h, height: w });
                }
              },
              locked,
            ),
          ],
          [
            'Lies',
            choice(
              across ? 'across' : 'up',
              [
                ['up', 'Upright'],
                ['across', 'Across'],
              ],
              () => {
                set({ width: page.height, height: page.width });
              },
              locked,
            ),
          ],
          side('Width', 'width'),
          side('Height', 'height'),
        ],
      ],
      ['Margins', [side('Left', 'left'), side('Right', 'right'), side('Top', 'top'), side('Bottom', 'bottom')]],
      report.parameters.length > 0 && [
        'Parameters',
        report.parameters.map((one): PropRow => [
          one.prompt || one.name,
          typed(
            one.value,
            value => {
              sheet.run(text => format.write.parameter(text, one.name, { value }));
            },
            locked,
          ),
        ]),
      ],
    ],
  };
}
function sectionSheet(sheet: Sheet, key: string): PropSheet | null {
  const { format, report, locked } = sheet;
  const section = report.sections.find(one => one.key === key);
  if (!section) {
    return null;
  }
  return {
    icon: 'chart',
    colour: 'blue',
    title: section.label,
    subtitle: 'A section of the report',
    groups: [
      [
        'Section',
        [
          [
            'Height',
            numbered(
              section.offered ? '' : cm(section.height),
              value => {
                if (Number(value) > 0) {
                  sheet.run(text => format.write.section(text, key, Number(value) * CM));
                }
              },
              locked,
              { min: 0, step: 0.1, unit: 'cm', hint: 'not there' },
            ),
          ],
          ['Holds', String([...report.items.values()].filter(one => one.section === key && !one.within).length)],
        ],
      ],
    ],
  };
}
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
                      box => {
                        const done = format.write.set(box.text, [element], { name: value.trim() });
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
          () => void changeBy(sheets, text => format.write.remove(text, [element]), ''),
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
/** What lines some items up, for the Properties, the context menu and the agent alike. */
export const lineUps = (
  format: ReportFormat,
  report: Report,
  keys: readonly string[],
): ReadonlyArray<{ id: LineUp; label: string; run: (text: string) => string }> => {
  const items = keys.flatMap(key => report.items.get(key) ?? []).filter(one => !one.fixed);
  const room = report.page.width - report.page.left - report.page.right;
  return LINES.filter(to =>
    to === 'across' || to === 'down'
      ? items.length > 2
      : items.length > 1 || to === 'left' || to === 'centre' || to === 'right',
  ).map(to => ({ id: to, label: LINE_LABELS[to], run: text => putAt(format, text, linedUp(items, to, room)) }));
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
