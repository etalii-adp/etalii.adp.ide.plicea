/* Draws the bands, texts and data of a report. */
import { type ItemChange, type ReportFormat, titled } from '../../format/format';
import type { Box, ChartSaid, Item, LookName, Report } from '../../format/report';
import {
  type Choice,
  type Named,
  type PropGroup,
  type PropRow,
  type Sheets,
  choice,
  numbered,
  typed,
} from '../../../../../../core/client/portal/tool/kit';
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
} from '../properties';
import { dataOf, putAt } from '../../format/compose';
import { colourOf } from '../../layout/dress';

/** Draws the bands, texts and data of a report. */
export abstract class SheetText {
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
}
