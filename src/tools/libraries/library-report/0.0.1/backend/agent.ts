/* What a report offers the agent a person set (src/core/platform/service/agent.ts), the same for every format: its page,
   its items and its data in words, each item with its key, and the functions that change it as the Toolbox, the
   Properties, the data grid and the context menu of the designer do, through the same operations of the format
   (model/format.ts). Every parameter is of its own type. Each change answers what it made and what is wrong afterwards,
   and a chart answers what it shows, worked out from the data, so that a mistake in it is seen without a picture. The
   only files read are those beside the report that it reads its own data from. */
import type {
  AgentDone,
  AgentFiles,
  AgentForm,
  AgentFunction,
  AgentParameter,
  AgentSchema,
} from '../../../../../core/platform/service/agent';
import {
  agentFunction as fn,
  numberArg,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../core/platform/service/agent-kit';
import { present } from '../../../../../core/platform/present';
import { kindSaid, SLOTS, type ChartKind, type Slot } from '../chart/kinds';
import { rowsSaid } from '../chart/draw';
import {
  asKind,
  dataOf,
  EXAMPLE,
  EXAMPLE_DATA,
  linedUp,
  LINES,
  mainSectionOf,
  newChart,
  newTable,
  putAt,
} from '../model/compose';
import { csvOf, sheetOf, type Sheet } from '../model/data';
import {
  NO_FILES,
  ORDERINGS,
  type Edited,
  type Files,
  type ItemChange,
  type NewItem,
  type ReportFormat,
} from '../model/format';
import {
  itemNamed,
  topOf,
  type Box,
  type ChartSaid,
  type ColumnSaid,
  type DataSet,
  type Item,
  type LookName,
  type Report,
  type SeriesSaid,
  type TableSaid,
} from '../model/report';
import { colourOf } from '../layout/dress';
import type { ValueType } from '../model/values';
import { meta } from './meta';

type Doc = string;
type Args = Readonly<Record<string, unknown>>;
const TYPES = ['text', 'number', 'date', 'boolean'] as const satisfies readonly ValueType[];
const LEGENDS = ['none', 'top', 'right', 'bottom', 'left'] as const;
const SIDES = ['left', 'center', 'right'] as const;
const text = (description: string, maxLength = 2000): AgentParameter => ({ type: 'string', maxLength, description });
const size = (description: string): AgentParameter => ({ type: 'number', minimum: 0, maximum: 5000, description });

const ITEM = text('An item, by its key or its name as read_report lists it.', 200);
const ITEMS: AgentParameter = {
  type: 'array',
  items: { type: 'string', maxLength: 200 },
  minItems: 1,
  maxItems: 500,
  description: 'Items, by their keys or names as read_report lists them.',
};
const PLACE = {
  x: size('Its left side in points from the left margin (72 points are an inch); where not given, 0.'),
  y: size('Its top in points from the top of its section; where not given, below what is there.'),
  width: size('How wide it is, in points.'),
  height: size('How high it is, in points.'),
  section: text('The section to put it on, by its key as read_report lists it; the main one where not given.', 200),
} as const satisfies Readonly<Record<string, AgentParameter>>;
const EXPRESSION: AgentSchema = { type: 'string', maxLength: 4000 };

const saidOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
function choiceArg<T extends string>(args: Args, name: string, among: readonly T[]): T | undefined {
  if (args[name] === undefined || args[name] === null) {
    return undefined;
  }
  const found = among.find(one => one === args[name]);
  if (!found) {
    throw new Error(`${name} is one of ${among.join(', ')}.`);
  }
  return found;
}
/* a text that may be empty, which takes away what was said */
const saidArg = (args: Args, name: string): string | undefined => {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new Error(`${name} is a text.`);
  }
  return value;
};
const flagArg = (args: Args, name: string): boolean | undefined => {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'boolean') {
    throw new Error(`${name} is true or false.`);
  }
  return value;
};
const entriesArg = (args: Args, name: string): Args[] | undefined => {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (!Array.isArray(value) || value.some(one => typeof one !== 'object' || one === null)) {
    throw new Error(`${name} is a list of objects.`);
  }
  return value as Args[];
};
const round = (value: number): number => Math.round(value * 10) / 10;
const boxSaid = (box: Box): string =>
  `at (${round(box.x)}, ${round(box.y)}), ${round(box.width)} × ${round(box.height)}`;
const given = <T extends object>(values: { [K in keyof T]: T[K] | undefined }): Partial<T> =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as Partial<T>;

/* no more items and rows than this are said at once */
const MOST = 250;
const MOST_ROWS = 200;

/** The agent's form of a report of a format, whose functions are called name_…; about says what is its own. */
export function reportAgent(format: ReportFormat, name: string, about: string): AgentForm<Doc> {
  const { expressions, write } = format;
  const read = (doc: Doc): Report => {
    const report = format.read(doc);
    if (report.fault) {
      throw new Error(
        `The file cannot be read: ${report.fault.message} (line ${report.fault.line}). Change it as text first.`,
      );
    }
    return report;
  };
  const itemIn = (report: Report, named: string): Item => {
    const item = itemNamed(report, named);
    if (!item) {
      throw new Error(`The report has no item "${named}". read_report lists the key of each.`);
    }
    return item;
  };
  const itemsIn = (report: Report, args: Args): Item[] => {
    const named = textsArg(args, 'items');
    if (!named.length) {
      throw new Error('items names one item at least.');
    }
    return named.map(one => itemIn(report, one));
  };
  const dataIn = (report: Report, named: string | undefined): DataSet | undefined => {
    const data = dataOf(report, named || '');
    if (named && !data) {
      throw new Error(
        `The report has no data "${named}"${report.data.length ? `, but ${report.data.map(one => one.name).join(', ')}` : ''}. add_data adds some.`,
      );
    }
    return data;
  };
  /* a field by its name alone, or an expression, as the format writes it */
  const expressed = (data: DataSet | undefined, value: string, measure?: string): string => {
    const field = data?.fields.find(one => one.name === value);
    const said = !field ? value : measure ? expressions.measured(field.name, measure) : expressions.field(field.name);
    const wrong = expressions.wrong(said);
    if (wrong) {
      throw new Error(`"${value}" is not understood: ${wrong} ${expressions.about}`);
    }
    return said;
  };
  const sectionArg = (report: Report, args: Args): string => {
    const named = textArg(args, 'section', true);
    const found = report.sections.find(one => one.key === named || one.label.toLowerCase() === named.toLowerCase());
    if (named && !found) {
      throw new Error(`The report has no section "${named}", but ${report.sections.map(one => one.key).join(', ')}.`);
    }
    return found?.key ?? mainSectionOf(report);
  };
  /* where something new goes, below what is there unless said otherwise */
  const placeArg = (report: Report, args: Args, wide: number, high: number): { section: string; box: Box } => {
    const section = sectionArg(report, args);
    const below = topOf(report)
      .filter(one => one.section === section)
      .reduce((most, one) => Math.max(most, one.box.y + one.box.height + 12), 0);
    return {
      section,
      box: {
        x: numberArg(args, 'x') ?? 0,
        y: numberArg(args, 'y') ?? below,
        width: numberArg(args, 'width') ?? wide,
        height: numberArg(args, 'height') ?? high,
      },
    };
  };
  const room = (report: Report): number => report.page.width - report.page.left - report.page.right;

  /* ---- what is said ---- */

  const chartSaid = (chart: ChartSaid): string =>
    [
      `${kindSaid(chart.kind).label} chart (${chart.kind}) of ${chart.data || 'no data'}`,
      chart.title && `title ${JSON.stringify(chart.title)}`,
      chart.category && `category ${chart.category}`,
      chart.group && `split by ${chart.group}`,
      `series ${chart.series
        .map(
          one =>
            `${JSON.stringify(one.name)}: ${Object.entries(one.values)
              .map(([slot, value]) => `${slot} ${value}`)
              .join(', ')}`,
        )
        .join('; ')}`,
      (chart.min || chart.max) && `from ${chart.min || 'auto'} to ${chart.max || 'auto'}`,
      chart.legend !== 'none' && `legend ${chart.legend}`,
    ]
      .filter(Boolean)
      .join(', ');
  const tableSaid = (table: TableSaid): string =>
    `table of ${table.data || 'no data'}, columns ${table.columns
      .map(
        (one, at) =>
          `${at + 1}. ${JSON.stringify(one.header)} = ${one.value}${one.total ? ` (total ${one.total})` : ''}`,
      )
      .join('; ')}${table.group ? `, grouped by ${table.group}${table.summary ? ' (only the groups)' : ''}` : ''}`;
  const itemSaid = (item: Item): string => {
    const what = item.chart
      ? chartSaid(item.chart)
      : item.table
        ? tableSaid(item.table)
        : item.kind === 'text'
          ? `text ${JSON.stringify(item.text ?? '')}`
          : item.what.toLowerCase();
    const look = Object.entries(item.look).map(([property, value]) => `${property} ${String(value)}`);
    return `${item.key}${item.name && item.name !== item.key ? ` "${item.name}"` : ''}: ${what}, ${boxSaid(item.box)}${look.length ? `, ${look.join(', ')}` : ''}`;
  };
  const dataSaid = (data: DataSet): string => {
    const kept = {
      rows: `${data.sheet?.rows.length ?? 0} rows kept in the report`,
      file: `read from ${data.file?.path ?? 'a file'} beside the report`,
      query: `asked of a server (${data.query?.language ?? 'query'})${data.sheet ? `, with ${data.sheet.rows.length} sample rows` : ', without sample rows'}`,
    }[data.kept];
    return `${data.name}: ${data.fields.map(one => `${one.name} (${one.type})`).join(', ') || 'no fields'}; ${kept}`;
  };
  const describe = (doc: Doc): string => {
    const report = format.read(doc);
    if (report.fault) {
      return `The file cannot be read: ${report.fault.message} (line ${report.fault.line}). Change it as text first.`;
    }
    const { page } = report;
    const lines: string[] = [];
    let left = MOST;
    const list = (items: readonly Item[], indent: string): void => {
      for (const one of items) {
        if (left-- > 0) {
          lines.push(`${indent}- ${itemSaid(one)}`);
        }
        list(
          [...report.items.values()].filter(own => own.within === one.key),
          `${indent}  `,
        );
      }
    };
    for (const section of report.sections) {
      const own = topOf(report).filter(one => one.section === section.key);
      if (!section.offered || own.length) {
        lines.push(`Section ${section.key} (${section.label}), ${round(section.height)} high:`);
        list(own, '');
      }
    }
    const free = report.sections.filter(one => one.offered).map(one => one.key);
    return [
      `A ${format.noun}${report.title ? `, ${JSON.stringify(report.title)}` : ''}. Its pages are ${round(page.width)} × ${round(page.height)} points, with ${round(room(report))} between the left and the right margin; items are placed from the corner of their section.`,
      ...lines,
      ...(left < 0 ? [`and ${-left} more items.`] : []),
      ...(free.length ? [`Sections it can get: ${free.join(', ')}.`] : []),
      report.data.length ? 'Data:' : 'It has no data yet.',
      ...report.data.map(one => `- ${dataSaid(one)}`),
      ...(report.parameters.length
        ? ['Parameters:', ...report.parameters.map(one => `- ${one.name} (${one.type}) = ${one.value || 'nothing'}`)]
        : []),
      ...(report.findings.length
        ? [
            'Problems:',
            ...report.findings.slice(0, 20).map(one => `- ${one.severity}: ${one.message} (line ${one.line})`),
          ]
        : []),
    ].join('\n');
  };

  /* what a chart shows once it is worked out, or why it shows nothing */
  const shown = (report: Report, item: Item, files: Files): string => {
    if (!item.chart) {
      return '';
    }
    try {
      const data = format.chartOf(report, item, files);
      if (data.message) {
        return `It shows nothing: ${data.message}`;
      }
      const rows = rowsSaid(data);
      return rows.length
        ? `It shows: ${rows.slice(0, 12).join('; ')}${rows.length > 12 ? '; and more' : ''}.`
        : 'It shows nothing yet.';
    } catch (error) {
      return `It shows nothing: ${saidOf(error)}`;
    }
  };
  /* the text after a change, and what is said of it: what it did, and what is wrong now that was not before */
  const changed = (doc: Doc, now: Doc, label: string, what: string): AgentDone<Doc> => {
    const before = new Set(format.read(doc).findings.map(one => one.message));
    const after = format.read(now);
    if (after.fault) {
      throw new Error(`The report could not be read after that: ${after.fault.message}`);
    }
    const problems = after.findings.filter(one => !before.has(one.message)).map(one => one.message);
    return { document: now, label, said: problems.length ? `${what} Problems now: ${problems.join(' ')}` : what };
  };
  const made = (doc: Doc, now: Edited, label: string, files: Files = NO_FILES): AgentDone<Doc> => {
    const report = format.read(now.text);
    const items = now.keys.flatMap(key => report.items.get(key) ?? []);
    return changed(
      doc,
      now.text,
      label,
      items.map(one => [itemSaid(one) + '.', shown(report, one, files)].filter(Boolean).join(' ')).join('\n'),
    );
  };

  /* ---- the files beside a report ---- */

  /* the texts of the files a report reads its data from, read before a function that needs them runs */
  const beside = async (doc: Doc, _: Args, files: AgentFiles): Promise<ReadonlyMap<string, string>> => {
    const found = new Map<string, string>();
    for (const path of format.files(format.read(doc))) {
      try {
        found.set(path, new TextDecoder().decode(await files.bytes(path)));
      } catch {
        /* it is not there, which the data says when it is read */
      }
    }
    return found;
  };
  const filesOf = (prepared: unknown): Files => {
    const found = prepared instanceof Map ? (prepared as ReadonlyMap<string, string>) : undefined;
    return path => found?.get(path);
  };
  const withFiles = (
    own: AgentFunction<Doc>,
    run: (doc: Doc, args: Args, files: Files) => AgentDone<Doc>,
  ): AgentFunction<Doc> => ({
    ...own,
    prepares: beside,
    run: (doc, args, context) => run(doc, args, filesOf(context?.prepared)),
  });
  const reading = (
    named: string,
    description: string,
    parameters: Readonly<Record<string, AgentParameter>>,
    required: readonly string[],
    run: (doc: Doc, args: Args, files: Files) => AgentDone<Doc>,
  ): AgentFunction<Doc> =>
    withFiles(
      fn(named, description, parameters, [...required], () => ({ said: '' })),
      run,
    );

  /* ---- charts and tables ---- */

  const SERIES: AgentParameter = {
    type: 'array',
    maxItems: 24,
    description: `The series, each with what it is called and its values, as a field of the data by its name or an expression. ${
      format.gathers
        ? 'A field is summed over the rows of a category unless measure says otherwise.'
        : 'Each row of the data is a point of its own, so the data holds a row for each category; a gauge and a thermometer show a field measured over all rows, summed unless measure says otherwise.'
    } Most kinds take value; scatter, bubble, line-xy and time take x too, bubble size, a range low and high, stock and candlestick high, low, open and close, gantt start and end.`,
    items: {
      type: 'object',
      properties: {
        name: { type: 'string', maxLength: 200 },
        ...(Object.fromEntries(Object.keys(SLOTS).map(slot => [slot, EXPRESSION])) as Readonly<
          Record<Slot, AgentSchema>
        >),
        ...(format.measures.length
          ? { measure: { type: 'string', enum: format.measures.map(one => one.id) } as const }
          : {}),
        colour: { type: 'string', maxLength: 40, description: 'As #rrggbb; its own in turn where not given.' },
      },
    },
  };
  const CHART = {
    title: text('What stands above it; empty for nothing.', 400),
    category: text('What its rows are put in categories by: a field by its name, or an expression.', 4000),
    split_by: text(
      'What splits its rows into a series each: a field by its name, or an expression; empty for nothing.',
      4000,
    ),
    series: SERIES,
    legend: { type: 'string', enum: LEGENDS, description: 'Where its legend is.' },
    category_title: text('What is said along the categories; empty for nothing.', 400),
    value_title: text('What is said along the values, as their unit; empty for nothing.', 400),
    min: text('Where its scale starts, a number or an expression; empty to work it out.', 400),
    max: text('Where its scale ends, a number or an expression; empty to work it out.', 400),
    format: text('How its values are written, as #,##0.0 or N1.', 100),
    labels: { type: 'boolean', description: 'Whether each value is written beside its mark.' },
    colours: {
      type: 'array',
      maxItems: 24,
      items: { type: 'string', maxLength: 40 },
      description: 'The colours of its series or parts in their order, as #rrggbb; an empty list for its own.',
    },
    ranges: {
      type: 'array',
      maxItems: 12,
      items: {
        type: 'object',
        properties: {
          from: { type: 'number' },
          to: { type: 'number' },
          colour: { type: 'string', maxLength: 40 },
          label: { type: 'string', maxLength: 200 },
        },
        required: ['from', 'to'],
      },
      description: 'The bands on the scale of a gauge, each from and to a value in a colour.',
    },
  } as const satisfies Readonly<Record<string, AgentParameter>>;
  const colourArg = (value: string): string => {
    if (!colourOf(value)) {
      throw new Error(`"${value}" is no colour. Give one as #rrggbb.`);
    }
    return value;
  };
  const seriesArg = (args: Args, data: DataSet | undefined, kind: ChartKind): SeriesSaid[] | undefined =>
    entriesArg(args, 'series')?.map((one, at): SeriesSaid => {
      const { slots } = kindSaid(kind);
      const extra = Object.keys(one).find(key => key in SLOTS && !slots.includes(key as Slot));
      if (extra) {
        throw new Error(`A series of a ${kind} chart has no ${extra}, but ${slots.join(', ')}.`);
      }
      /* a point of a plane is one row, unless rows are gathered */
      const dial = kindSaid(kind).form === 'dial';
      const gathers = (format.gathers && kind !== 'time') || dial;
      const each: Readonly<Partial<Record<Slot, string>>> = {
        low: 'Min',
        high: 'Max',
        open: 'First',
        close: 'Last',
        start: 'Min',
        end: 'Max',
      };
      const asked = textArg(one, 'measure', true);
      const values = slots.map(slot => {
        const value = textArg(one, slot, true);
        if (!value) {
          throw new Error(`Series ${at + 1} of a ${kind} chart needs ${slot}: a field by its name, or an expression.`);
        }
        return [
          slot,
          expressed(
            data,
            value,
            gathers || (slot === 'value' && format.gathers) ? asked || (each[slot] ?? 'Sum') : undefined,
          ),
        ] as const;
      });
      const colour = textArg(one, 'colour', true);
      return {
        name: textArg(one, 'name', true) || textArg(one, slots[0] ?? 'value', true),
        values: Object.fromEntries(values),
        ...(colour ? { colour: colourArg(colour) } : {}),
      };
    });
  const chartArgs = (args: Args, data: DataSet | undefined, kind: ChartKind): Partial<ChartSaid> => {
    const across = saidArg(args, 'category');
    const split = saidArg(args, 'split_by');
    const colours = args.colours === undefined || args.colours === null ? undefined : textsArg(args, 'colours');
    const takes = format.takes(kind);
    if (split && !takes.group) {
      throw new Error(`A ${kind} chart cannot be split into series.`);
    }
    return given<ChartSaid>({
      title: saidArg(args, 'title'),
      category: across && !takes.category ? undefined : across && expressed(data, across),
      group: split && expressed(data, split),
      series: seriesArg(args, data, kind),
      legend: choiceArg(args, 'legend', LEGENDS),
      categoryTitle: saidArg(args, 'category_title'),
      valueTitle: saidArg(args, 'value_title'),
      min: saidArg(args, 'min'),
      max: saidArg(args, 'max'),
      format: saidArg(args, 'format'),
      labels: flagArg(args, 'labels'),
      palette: colours?.map(colourArg),
      ranges: entriesArg(args, 'ranges')?.map(one => ({
        from: numberArg(one, 'from') ?? 0,
        to: numberArg(one, 'to') ?? 0,
        ...(textArg(one, 'colour', true) ? { colour: colourArg(textArg(one, 'colour')) } : {}),
        ...(textArg(one, 'label', true) ? { label: textArg(one, 'label') } : {}),
      })),
      kind: undefined,
      data: undefined,
      subtitle: undefined,
    } as never);
  };
  const COLUMNS: AgentParameter = {
    type: 'array',
    minItems: 1,
    maxItems: 60,
    description: 'The columns of the table from the left to the right.',
    items: {
      type: 'object',
      properties: {
        header: { type: 'string', maxLength: 400, description: 'What stands above it.' },
        value: { ...EXPRESSION, description: 'What each row says: a field by its name, or an expression.' },
        width: { type: 'number', minimum: 4, maximum: 2000, description: 'In points.' },
        align: { type: 'string', enum: SIDES },
        format: { type: 'string', maxLength: 100, description: 'As #,##0.0 or yyyy-MM-dd.' },
        total: { ...EXPRESSION, description: 'What the last row says below it, as an expression; empty for nothing.' },
      },
      required: ['value'],
    },
  };
  const columnsArg = (args: Args, data: DataSet | undefined, wide: number): ColumnSaid[] | undefined => {
    const asked = entriesArg(args, 'columns');
    const each = asked && Math.min(110, wide / asked.length);
    return asked?.map((one): ColumnSaid => {
      const value = textArg(one, 'value');
      const field = data?.fields.find(own => own.name === value);
      const total = saidArg(one, 'total');
      const align = choiceArg(one, 'align', SIDES) ?? (field?.type === 'number' ? 'right' : undefined);
      return {
        header: saidArg(one, 'header') ?? value,
        value: expressed(data, value),
        width: numberArg(one, 'width') ?? each ?? 72,
        ...(align ? { align } : {}),
        ...(textArg(one, 'format', true) ? { format: textArg(one, 'format') } : {}),
        ...(total === undefined ? {} : { total: total && expressed(data, total) }),
      };
    });
  };
  const GROUP = {
    group_by: text('What its rows are gathered by: a field by its name, or an expression; empty for nothing.', 4000),
    ...(format.summaries
      ? {
          only_groups: {
            type: 'boolean',
            description: 'Whether it shows one row for each group, without the rows in it.',
          } as const,
        }
      : {}),
  } as const satisfies Readonly<Record<string, AgentParameter>>;
  const KIND = {
    type: 'string',
    enum: format.charts,
    description: `The kind of chart: ${format.charts.map(kind => `${kind} (${kindSaid(kind).about})`).join(' ')}`,
  } as const satisfies AgentParameter;
  const DATA = text('The data it shows, by its name; the first of the report where not given.', 200);

  /* ---- looks ---- */

  const LOOK = {
    font: text('The typeface, as Arial.', 200),
    font_size: { type: 'number', minimum: 1, maximum: 400, description: 'The size of the letters, in points.' },
    bold: { type: 'boolean', description: 'Whether the letters are bold.' },
    italic: { type: 'boolean', description: 'Whether the letters are slanted.' },
    underline: { type: 'boolean', description: 'Whether the letters are underlined.' },
    colour: text('The colour of the letters, as #rrggbb, or an expression.', 4000),
    fill: text(
      'The colour behind it, as #rrggbb, or an expression, so that a cell of a table is coloured by its value; empty for nothing.',
      4000,
    ),
    align: { type: 'string', enum: SIDES, description: 'Where the words stand across.' },
    vertical_align: {
      type: 'string',
      enum: ['top', 'middle', 'bottom'],
      description: 'Where the words stand up and down.',
    },
    format: text('How a number or a date is written, as #,##0.0 or yyyy-MM-dd; empty for as it is.', 100),
    line_colour: text('The colour of its line, as #rrggbb; empty for none.', 200),
    line_width: { type: 'number', minimum: 0, maximum: 50, description: 'How wide its line is, in points.' },
  } as const satisfies Readonly<Record<string, AgentParameter>>;
  const lookArg = (args: Args): Partial<Record<LookName, string | null>> => {
    const paint = (named: string): string | null | undefined => {
      const value = saidArg(args, named);
      if (value === undefined || value === '') {
        return value === '' ? null : undefined;
      }
      if (expressions.plain(value) !== undefined) {
        return colourArg(value);
      }
      return expressed(undefined, value);
    };
    const flag = (named: string): string | undefined => flagArg(args, named)?.toString();
    return given<Record<LookName, string | null>>({
      font: saidArg(args, 'font') || undefined,
      size: numberArg(args, 'font_size')?.toString(),
      bold: flag('bold'),
      italic: flag('italic'),
      underline: flag('underline'),
      colour: paint('colour'),
      fill: paint('fill'),
      align: choiceArg(args, 'align', SIDES),
      valign: choiceArg(args, 'vertical_align', ['top', 'middle', 'bottom']),
      format: saidArg(args, 'format') === '' ? null : saidArg(args, 'format'),
      lineColour: paint('line_colour'),
      lineWidth: numberArg(args, 'line_width')?.toString(),
    });
  };
  const add = (doc: Doc, section: string, what: NewItem, box: Box, label: string, files?: Files): AgentDone<Doc> =>
    made(doc, write.add(doc, section, what, box), label, files);

  /* ---- rows ---- */

  const FIELDS: AgentParameter = {
    type: 'array',
    minItems: 1,
    maxItems: 200,
    description:
      'The fields, each with its name (letters, digits and _) and the type of its values; the type is seen from the rows where not given.',
    items: {
      type: 'object',
      properties: { name: { type: 'string', minLength: 1, maxLength: 200 }, type: { type: 'string', enum: TYPES } },
      required: ['name'],
    },
  };
  const ROWS: AgentParameter = {
    type: 'array',
    maxItems: 5000,
    items: { type: 'array', maxItems: 200, items: { type: 'string', maxLength: 10000 } },
    description:
      'The rows, each a list with a text for each field in their order: a number as 12.5, a date as 2026-12-26 or 2026-12-26T14:00, yes or no as true or false.',
  };
  const rowsArg = (args: Args): string[][] => {
    const rows = args.rows ?? [];
    if (!Array.isArray(rows) || rows.some(row => !Array.isArray(row) || row.some(cell => typeof cell !== 'string'))) {
      throw new Error('rows is a list of rows, each a list of texts.');
    }
    return rows as string[][];
  };
  const sheetArg = (args: Args, was: DataSet | undefined): Sheet => {
    const fields = entriesArg(args, 'fields');
    const rows = rowsArg(args);
    const names = fields?.map(one => textArg(one, 'name')) ?? was?.fields.map(one => one.name) ?? [];
    const wrong = names.find((one, at) => !/^[A-Za-z_]\w*$/.test(one) || names.indexOf(one) !== at);
    if (!names.length || wrong !== undefined) {
      throw new Error(
        wrong === undefined
          ? 'fields says which fields the rows have.'
          : `"${wrong}" is no name of a field, or is there twice: a name is made of letters, digits and _, and starts with a letter.`,
      );
    }
    const long = rows.findIndex(row => row.length > names.length);
    if (long >= 0) {
      throw new Error(`Row ${long + 1} has ${rows[long]?.length ?? 0} values for ${names.length} fields.`);
    }
    const seen = sheetOf([names, ...rows]);
    return {
      fields: names.map((one, at) => ({
        name: one,
        type:
          choiceArg(fields?.[at] ?? {}, 'type', TYPES) ??
          (fields ? undefined : was?.fields[at]?.type) ??
          seen.fields[at]?.type ??
          'text',
      })),
      rows: rows.map(row => names.map((_, at) => row[at] ?? '')),
    };
  };

  const functions: ReadonlyArray<AgentFunction<Doc>> = [
    fn(
      'read_report',
      'Reads the report: its page, its sections with the items on them by their keys, its data and its parameters, and what is wrong in it.',
      {},
      [],
      doc => ({ said: describe(doc) }),
    ),
    reading(
      'read_data',
      'Reads the rows of a data set of the report as CSV, or, with a chart, what that shows, worked out from the data.',
      {
        data: text('The data, by its name; the first of the report where not given.', 200),
        chart: text('A chart, by its key or its name, to read what it shows instead.', 200),
        from: { type: 'integer', minimum: 1, description: 'The first row to read; 1 where not given.' },
      },
      [],
      (doc, args, files) => {
        const report = read(doc);
        const chart = textArg(args, 'chart', true);
        if (chart) {
          const item = itemIn(report, chart);
          if (!item.chart) {
            throw new Error(`"${chart}" is no chart.`);
          }
          const data = format.chartOf(report, item, files);
          return {
            said: data.message
              ? `It shows nothing: ${data.message}`
              : rowsSaid(data).slice(0, MOST_ROWS).join('\n') || 'It shows nothing.',
          };
        }
        const data = dataIn(report, textArg(args, 'data', true));
        if (!data) {
          return { said: 'The report has no data yet. add_data adds some.' };
        }
        const sheet = data.sheet ?? format.rows(report, data, files);
        const from = (numberArg(args, 'from', true) ?? 1) - 1;
        const rows = sheet.rows.slice(from, from + MOST_ROWS);
        const more = sheet.rows.length - from - rows.length;
        return {
          said: `${dataSaid(data)}\n${csvOf({ fields: sheet.fields, rows })}${more > 0 ? `\n(${more} more rows; read on from ${from + rows.length + 1})` : ''}`,
        };
      },
    ),
    reading(
      'add_chart',
      `Adds a chart of the data of the report. With only a kind it chooses the fields itself; the answer says what it shows. A report without data gets a small example. ${expressions.about}`,
      { kind: KIND, data: DATA, ...CHART, ...PLACE },
      ['kind'],
      (doc, args, files) => {
        const kind = present(choiceArg(args, 'kind', format.charts), 'kind');
        const text = read(doc).data.some(one => one.fields.length) ? doc : write.rows(doc, EXAMPLE_DATA, EXAMPLE);
        const report = read(text);
        const data = dataIn(report, textArg(args, 'data', true));
        const fresh = newChart(format, data, kind);
        const own = chartArgs(args, data, kind);
        const several = (own.series?.length ?? 0) > 1 || !!own.group;
        const chart: ChartSaid = {
          ...fresh,
          ...(own.series || own.category ? { title: '' } : {}),
          ...(several ? { legend: 'bottom' } : {}),
          ...own,
        };
        const { section, box } = placeArg(report, args, Math.min(360, room(report)), 220);
        const done = write.add(text, section, { kind: 'chart', chart }, box);
        return made(doc, done, 'Add chart', files);
      },
    ),
    reading(
      'set_chart',
      `Changes a chart: its kind, its data, what it shows, its titles, its legend, its scale and its colours. Only what is given changes. ${expressions.about}`,
      {
        chart: ITEM,
        kind: { ...KIND, description: `The kind it becomes: ${format.charts.join(', ')}.` },
        data: DATA,
        ...CHART,
      },
      ['chart'],
      (doc, args, files) => {
        const report = read(doc);
        const item = itemIn(report, textArg(args, 'chart'));
        if (!item.chart) {
          throw new Error(`"${item.name}" is no chart.`);
        }
        const kind = choiceArg(args, 'kind', format.charts);
        const named = textArg(args, 'data', true);
        const data = dataIn(report, named || item.chart.data || undefined);
        const next: Partial<ChartSaid> = {
          ...(kind && kind !== item.chart.kind ? asKind(format, report, item.chart, kind) : {}),
          ...(named ? { data: data?.name ?? '' } : {}),
          ...chartArgs(args, data, kind ?? item.chart.kind),
        };
        if (!Object.keys(next).length) {
          throw new Error('Say what of the chart to change.');
        }
        return made(doc, { text: write.chart(doc, item.key, next), keys: [item.key] }, 'Change chart', files);
      },
    ),
    fn(
      'add_table',
      `Adds a table with a row for each row of the data. With no columns it takes the fields of the data. Every column can have a total below it. ${expressions.about}`,
      { data: DATA, columns: COLUMNS, ...GROUP, ...PLACE },
      [],
      (doc, args) => {
        const text = read(doc).data.some(one => one.fields.length) ? doc : write.rows(doc, EXAMPLE_DATA, EXAMPLE);
        const report = read(text);
        const data = dataIn(report, textArg(args, 'data', true));
        const wide = numberArg(args, 'width') ?? room(report);
        const fresh = newTable(format, data, wide);
        const columns = columnsArg(args, data, wide) ?? fresh.columns;
        const group = saidArg(args, 'group_by');
        const table: TableSaid = {
          data: fresh.data,
          columns,
          group: group ? expressed(data, group) : '',
          summary: flagArg(args, 'only_groups') ?? false,
        };
        const { section, box } = placeArg(report, args, wide, 54);
        const width = columns.reduce((all, one) => all + one.width, 0);
        return made(doc, write.add(text, section, { kind: 'table', table }, { ...box, width }), 'Add table');
      },
    ),
    fn(
      'set_table',
      'Changes a table: its data, all its columns, and what its rows are gathered by. Only what is given changes; columns replaces them all, so give the ones that stay too.',
      { table: ITEM, data: DATA, columns: COLUMNS, ...GROUP },
      ['table'],
      (doc, args) => {
        const report = read(doc);
        const item = itemIn(report, textArg(args, 'table'));
        if (!item.table) {
          throw new Error(
            item.kind === 'table'
              ? `"${item.name}" is not made of plain columns, so only its cells can be changed, with set_text and set_look.`
              : `"${item.name}" is no table.`,
          );
        }
        const named = textArg(args, 'data', true);
        const data = dataIn(report, named || item.table.data || undefined);
        const group = saidArg(args, 'group_by');
        const next = given<TableSaid>({
          data: named ? data?.name : undefined,
          columns: columnsArg(args, data, item.box.width),
          group: group && expressed(data, group),
          summary: group === '' ? false : flagArg(args, 'only_groups'),
        });
        if (!Object.keys(next).length) {
          throw new Error('Say what of the table to change.');
        }
        return made(doc, { text: write.table(doc, item.key, next), keys: [item.key] }, 'Change table');
      },
    ),
    fn(
      'add_text',
      `Adds a text: words, or an expression that is worked out. ${expressions.about}`,
      { text: { ...EXPRESSION, minLength: 1, description: 'What it says.' }, ...LOOK, ...PLACE },
      ['text'],
      (doc, args) => {
        const report = read(doc);
        const words = expressed(undefined, textArg(args, 'text'));
        const high = (numberArg(args, 'font_size') ?? 10) * 1.6 * words.split('\n').length;
        const { section, box } = placeArg(report, args, Math.min(240, room(report)), Math.max(16, high));
        const look = Object.fromEntries(Object.entries(lookArg(args)).filter(([, value]) => typeof value === 'string'));
        return add(doc, section, { kind: 'text', text: words, look }, box, 'Add text');
      },
    ),
    fn(
      'set_text',
      `Sets what a text, or a cell of a table, says: words, or an expression. ${expressions.about}`,
      { target: ITEM, text: { ...EXPRESSION, description: 'What it says; empty for nothing.' } },
      ['target'],
      (doc, args) => {
        const item = itemIn(read(doc), textArg(args, 'target'));
        if (item.kind !== 'text') {
          throw new Error(
            `"${item.name}" is no text. set_chart sets the titles of a chart, set_table the headers of a table.`,
          );
        }
        const words = expressed(undefined, saidArg(args, 'text') ?? '');
        return made(doc, write.set(doc, [item.key], { text: words }), 'Set text');
      },
    ),
    fn(
      'add_shape',
      'Adds a line or a frame, to set parts of the report apart.',
      {
        shape: {
          type: 'string',
          enum: format.ellipses ? ['line', 'box', 'ellipse'] : ['line', 'box'],
          description: 'What to add; a line with a height of 0 goes across, with a width of 0 down.',
        },
        fill: LOOK.fill,
        line_colour: LOOK.line_colour,
        line_width: LOOK.line_width,
        ...PLACE,
      },
      ['shape'],
      (doc, args) => {
        const report = read(doc);
        const shape = present(choiceArg(args, 'shape', ['line', 'box', 'ellipse'] as const), 'shape');
        const { section, box } = placeArg(
          report,
          args,
          shape === 'line' ? room(report) : 160,
          shape === 'line' ? 0 : 90,
        );
        const now = write.add(doc, section, { kind: shape }, box);
        const look = lookArg(args);
        return made(doc, Object.keys(look).length ? write.set(now.text, now.keys, look) : now, `Add ${shape}`);
      },
    ),
    fn(
      'set_look',
      'Sets what texts, cells of tables and shapes look like: letters, colours, lines, and how a number is written. Only what is given changes. An expression as fill colours the cells of a table by their values.',
      { items: ITEMS, ...LOOK },
      ['items'],
      (doc, args) => {
        const items = itemsIn(read(doc), args);
        const look: ItemChange = lookArg(args);
        if (!Object.keys(look).length) {
          throw new Error('Say what of the look to set.');
        }
        return made(
          doc,
          write.set(
            doc,
            items.map(one => one.key),
            look,
          ),
          'Set look',
        );
      },
    ),
    fn(
      'place',
      'Puts an item somewhere, in points from the corner of its section, and sets how large it is. What is not given stays.',
      { target: ITEM, ...PLACE },
      ['target'],
      (doc, args) => {
        const report = read(doc);
        const item = itemIn(report, textArg(args, 'target'));
        if (item.fixed) {
          throw new Error(`"${item.name}" is a cell of a table, which lies where the table puts it.`);
        }
        const box: Box = {
          ...item.box,
          ...given<Box>({
            x: numberArg(args, 'x'),
            y: numberArg(args, 'y'),
            width: numberArg(args, 'width'),
            height: numberArg(args, 'height'),
          }),
        };
        const section = textArg(args, 'section', true) ? sectionArg(report, args) : item.section;
        return made(
          doc,
          { text: write.place(doc, new Map([[item.key, { box, section }]])), keys: [item.key] },
          'Place',
        );
      },
    ),
    fn(
      'arrange',
      'Lines items up with each other, gives them the same size or the same room between them, or puts them before or behind the others.',
      {
        items: ITEMS,
        how: {
          type: 'string',
          enum: [...LINES, ...ORDERINGS],
          description:
            'left, centre, right, top, middle or bottom lines them up; across and down put the same room between them; width and height make them as large as the first; front, forward, backward and back order them.',
        },
      },
      ['items', 'how'],
      (doc, args) => {
        const report = read(doc);
        const items = itemsIn(report, args).filter(one => !one.fixed);
        const keys = items.map(one => one.key);
        const how = present(choiceArg(args, 'how', [...LINES, ...ORDERINGS]), 'how');
        const ordering = ORDERINGS.find(one => one === how);
        const line = LINES.find(one => one === how);
        const now = ordering
          ? write.order(doc, keys, ordering)
          : line
            ? putAt(format, doc, linedUp(items, line, room(report)))
            : doc;
        return made(doc, { text: now, keys }, 'Arrange');
      },
    ),
    fn(
      'duplicate',
      'Copies items, a little to the right of and below where they are.',
      { items: ITEMS },
      ['items'],
      (doc, args) => {
        const items = itemsIn(read(doc), args);
        const [first] = items;
        const copies = write.copied(
          doc,
          items.map(one => one.key),
        );
        return made(doc, write.pasted(doc, first?.section ?? '', copies, { x: 12, y: 12 }), 'Duplicate');
      },
    ),
    fn('remove', 'Takes items off the report.', { items: ITEMS }, ['items'], (doc, args) => {
      const items = itemsIn(read(doc), args);
      const cell = items.find(one => one.fixed);
      if (cell) {
        throw new Error(`"${cell.name}" is a cell of a table. set_table takes a column away.`);
      }
      return changed(
        doc,
        write.remove(
          doc,
          items.map(one => one.key),
        ),
        'Remove',
        `Removed ${items.map(one => one.name).join(', ')}.`,
      );
    }),
    fn(
      'add_data',
      'Adds a data set to the report, whose rows are kept in it, which its charts and tables show.',
      { name: { ...text('What it is called: letters, digits and _.', 100), minLength: 1 }, fields: FIELDS, rows: ROWS },
      ['name', 'fields', 'rows'],
      (doc, args) => {
        const named = textArg(args, 'name');
        if (read(doc).data.some(one => one.name === named)) {
          throw new Error(`The report has data "${named}" already. set_rows changes its rows.`);
        }
        const sheet = sheetArg(args, undefined);
        const now = write.rows(doc, named, sheet);
        return changed(
          doc,
          now,
          'Add data',
          `Added ${dataSaid(
            present(
              read(now).data.find(one => one.name === named),
              'the data',
            ),
          )}.`,
        );
      },
    ),
    fn(
      'set_rows',
      'Puts other rows in a data set of the report, or adds rows to it. With fields it gets those fields; without, the rows are of the fields it has.',
      {
        data: text('The data, by its name.', 200),
        rows: ROWS,
        fields: FIELDS,
        add: {
          type: 'boolean',
          description: 'Whether the rows are added after those that are there, rather than put in their place.',
        },
      },
      ['data', 'rows'],
      (doc, args) => {
        const data = present(dataIn(read(doc), textArg(args, 'data')), 'the data');
        if (data.kept === 'file') {
          throw new Error(
            `The rows of "${data.name}" are read from ${data.file?.path ?? 'a file'} beside the report. Change that file instead.`,
          );
        }
        const adds = flagArg(args, 'add') === true;
        if (adds && args.fields !== undefined) {
          throw new Error('Rows that are added are of the fields the data has: leave fields out.');
        }
        const sheet = sheetArg(args, data);
        const now = write.rows(
          doc,
          data.name,
          adds ? { ...sheet, rows: [...(data.sheet?.rows ?? []), ...sheet.rows] } : sheet,
        );
        return changed(
          doc,
          now,
          'Set rows',
          `Now ${dataSaid(
            present(
              read(now).data.find(one => one.name === data.name),
              'the data',
            ),
          )}.`,
        );
      },
    ),
    fn(
      'rename_field',
      'Gives a field of a data set another name, in every expression that asks for it as well.',
      {
        data: text('The data, by its name.', 200),
        field: text('The field, by its name.', 200),
        to: { ...text('Its new name.', 200), minLength: 1 },
      },
      ['data', 'field', 'to'],
      (doc, args) => {
        const data = present(dataIn(read(doc), textArg(args, 'data')), 'the data');
        const [from, to] = [textArg(args, 'field'), textArg(args, 'to')];
        if (!data.fields.some(one => one.name === from)) {
          throw new Error(`"${data.name}" has no field "${from}", but ${data.fields.map(one => one.name).join(', ')}.`);
        }
        return changed(doc, write.renameField(doc, data.name, from, to), 'Rename field', `${from} is now ${to}.`);
      },
    ),
    fn(
      'remove_data',
      'Takes a data set out of the report. What shows it shows nothing afterwards.',
      { data: text('The data, by its name.', 200) },
      ['data'],
      (doc, args) => {
        const data = present(dataIn(read(doc), textArg(args, 'data')), 'the data');
        return changed(doc, write.removeData(doc, data.name), 'Remove data', `Removed ${data.name}.`);
      },
    ),
    fn(
      'set_page',
      'Sets the page of the report, in points: A4 is 595 × 842, Letter 612 × 792. What is not given stays.',
      {
        width: size('How wide the page is.'),
        height: size('How high the page is.'),
        left: size('The room at its left.'),
        right: size('The room at its right.'),
        top: size('The room at its top.'),
        bottom: size('The room at its bottom.'),
        about: text('What the report is about, in a sentence; empty for nothing.', 2000),
      },
      [],
      (doc, args) => {
        const report = read(doc);
        const page = given<Report['page']>({
          width: numberArg(args, 'width'),
          height: numberArg(args, 'height'),
          left: numberArg(args, 'left'),
          right: numberArg(args, 'right'),
          top: numberArg(args, 'top'),
          bottom: numberArg(args, 'bottom'),
        });
        const next = { ...report.page, ...page };
        if (next.width - next.left - next.right < 36 || next.height - next.top - next.bottom < 36) {
          throw new Error('That leaves no room between the margins.');
        }
        const about = saidArg(args, 'about');
        const sized = Object.keys(page).length ? write.page(doc, page) : doc;
        const now = about === undefined ? sized : write.about(sized, about);
        return changed(
          doc,
          now,
          'Set page',
          `Its pages are ${round(next.width)} × ${round(next.height)} points, with ${round(next.width - next.left - next.right)} between the margins.`,
        );
      },
    ),
    fn(
      'set_section',
      'Sets how high a section of the report is, in points; 0 takes it away with what is on it. A section that is not there yet is added.',
      { section: text('The section, by its key as read_report lists it.', 200), height: size('How high it is.') },
      ['section', 'height'],
      (doc, args) => {
        const key = sectionArg(read(doc), args);
        const high = numberArg(args, 'height') ?? 0;
        return changed(
          doc,
          write.section(doc, key, high),
          'Set section',
          high ? `${key} is ${round(high)} high.` : `Took ${key} away.`,
        );
      },
    ),
    fn(
      'set_parameter',
      'Adds a parameter to the report, which whoever makes the report fills in and expressions ask for, or changes one.',
      {
        name: { ...text('What it is called: letters, digits and _.', 100), minLength: 1 },
        type: { type: 'string', enum: TYPES, description: 'What it holds; a text where not given.' },
        prompt: text('What a person is asked.', 400),
        value: text('Its value where nobody gives one: a text, a number, a date, or an expression.', 4000),
      },
      ['name'],
      (doc, args) => {
        read(doc);
        const named = textArg(args, 'name');
        if (!/^[A-Za-z_]\w*$/.test(named)) {
          throw new Error(
            `"${named}" is no name of a parameter: it is made of letters, digits and _, and starts with a letter.`,
          );
        }
        const now = write.parameter(
          doc,
          named,
          given({
            name: undefined as string | undefined,
            type: choiceArg(args, 'type', TYPES),
            prompt: saidArg(args, 'prompt'),
            value: saidArg(args, 'value'),
          }),
        );
        return changed(doc, now, 'Set parameter', `${named} is a parameter of the report.`);
      },
    ),
    fn(
      'remove_parameter',
      'Takes a parameter out of the report.',
      { parameter: text('The parameter, by its name.', 100) },
      ['parameter'],
      (doc, args) => {
        const named = textArg(args, 'parameter');
        if (!read(doc).parameters.some(one => one.name === named)) {
          throw new Error(`The report has no parameter "${named}".`);
        }
        return changed(doc, write.parameter(doc, named, null), 'Remove parameter', `Removed ${named}.`);
      },
    ),
  ];
  return {
    name,
    about: `${about} Read it with read_report first; it lists each item by its key, its data and its sections. Everything is measured in points, 72 to an inch. A report shows data: put the rows in it with add_data, then show them with add_chart and add_table, and say what they mean with add_text. The answer of add_chart and set_chart says what the chart shows, so look whether that is what was asked. ${expressions.about}`,
    read: source => source,
    write: doc => doc,
    describe,
    functions: withMeta(functions, meta),
  };
}
