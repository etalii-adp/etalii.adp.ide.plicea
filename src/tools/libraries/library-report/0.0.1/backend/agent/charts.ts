/* The files a report reads its data from, and what the agent gives of a chart. */
import type { Files } from '../../format/format';
import type {
  AgentDone,
  AgentFiles,
  AgentFunction,
  AgentParameter,
  AgentSchema,
} from '../../../../../../core/platform/service/agent';
import {
  type Args,
  type Doc,
  EXPRESSION,
  LEGENDS,
  choiceArg,
  entriesArg,
  flagArg,
  given,
  saidArg,
  text,
} from '../agent-args';
import type { ChartSaid, DataSet, SeriesSaid } from '../../format/report';
import { agentFunction as fn, numberArg, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import { type ChartKind, SLOTS, type Slot, kindSaid } from '../../chart/kinds';
import { colourOf } from '../../layout/dress';
import { ignored } from '../../../../../../core/log';
import { ReportSaying } from './saying';

/** A format, with the parameters of a chart and what they come to. */
export class ReportCharts extends ReportSaying {
  /* the texts of the files a report reads its data from, read before a function that needs them runs */
  readonly beside = async (doc: Doc, _: Args, files: AgentFiles): Promise<ReadonlyMap<string, string>> => {
    const found = new Map<string, string>();
    for (const path of this.format.files(this.format.read(doc))) {
      try {
        found.set(path, new TextDecoder().decode(await files.bytes(path)));
      } catch (error) {
        /* it is not there, which the data says when it is read */ ignored('library-report/agent')(error);
      }
    }
    return found;
  };

  readonly filesOf = (prepared: unknown): Files => {
    const found = prepared instanceof Map ? (prepared as ReadonlyMap<string, string>) : undefined;
    return path => found?.get(path);
  };

  readonly withFiles = (
    own: AgentFunction<Doc>,
    run: (doc: Doc, args: Args, files: Files) => AgentDone<Doc>,
  ): AgentFunction<Doc> => ({
    ...own,
    prepares: this.beside,
    run: (doc, args, context) => run(doc, args, this.filesOf(context?.prepared)),
  });

  readonly reading = (
    named: string,
    description: string,
    parameters: Readonly<Record<string, AgentParameter>>,
    required: readonly string[],
    run: (doc: Doc, args: Args, files: Files) => AgentDone<Doc>,
  ): AgentFunction<Doc> =>
    this.withFiles(
      fn(named, description, parameters, [...required], () => ({ said: '' })),
      run,
    );

  readonly SERIES: AgentParameter = {
    type: 'array',
    maxItems: 24,
    description: `The series, each with what it is called and its values, as a field of the data by its name or an expression. ${
      this.format.gathers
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
        ...(this.format.measures.length
          ? { measure: { type: 'string', enum: this.format.measures.map(one => one.id) } as const }
          : {}),
        colour: { type: 'string', maxLength: 40, description: 'As #rrggbb; its own in turn where not given.' },
      },
    },
  };

  readonly CHART = {
    title: text('What stands above it; empty for nothing.', 400),
    category: text('What its rows are put in categories by: a field by its name, or an expression.', 4000),
    split_by: text(
      'What splits its rows into a series each: a field by its name, or an expression; empty for nothing.',
      4000,
    ),
    series: this.SERIES,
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

  readonly colourArg = (value: string): string => {
    if (!colourOf(value)) {
      throw new Error(`"${value}" is no colour. Give one as #rrggbb.`);
    }
    return value;
  };

  readonly seriesArg = (args: Args, data: DataSet | undefined, kind: ChartKind): SeriesSaid[] | undefined =>
    entriesArg(args, 'series')?.map((one, at): SeriesSaid => {
      const { slots } = kindSaid(kind);
      const extra = Object.keys(one).find(key => key in SLOTS && !slots.includes(key as Slot));
      if (extra) {
        throw new Error(`A series of a ${kind} chart has no ${extra}, but ${slots.join(', ')}.`);
      }
      /* a point of a plane is one row, unless rows are gathered */
      const dial = kindSaid(kind).form === 'dial';
      const gathers = (this.format.gathers && kind !== 'time') || dial;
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
          this.expressed(
            data,
            value,
            gathers || (slot === 'value' && this.format.gathers) ? asked || (each[slot] ?? 'Sum') : undefined,
          ),
        ] as const;
      });
      const colour = textArg(one, 'colour', true);
      return {
        name: textArg(one, 'name', true) || textArg(one, slots[0] ?? 'value', true),
        values: Object.fromEntries(values),
        ...(colour ? { colour: this.colourArg(colour) } : {}),
      };
    });

  readonly chartArgs = (args: Args, data: DataSet | undefined, kind: ChartKind): Partial<ChartSaid> => {
    const across = saidArg(args, 'category');
    const split = saidArg(args, 'split_by');
    const colours = args.colours === undefined || args.colours === null ? undefined : textsArg(args, 'colours');
    const takes = this.format.takes(kind);
    if (split && !takes.group) {
      throw new Error(`A ${kind} chart cannot be split into series.`);
    }
    return given<ChartSaid>({
      title: saidArg(args, 'title'),
      category: across && !takes.category ? undefined : across && this.expressed(data, across),
      group: split && this.expressed(data, split),
      series: this.seriesArg(args, data, kind),
      legend: choiceArg(args, 'legend', LEGENDS),
      categoryTitle: saidArg(args, 'category_title'),
      valueTitle: saidArg(args, 'value_title'),
      min: saidArg(args, 'min'),
      max: saidArg(args, 'max'),
      format: saidArg(args, 'format'),
      labels: flagArg(args, 'labels'),
      palette: colours?.map(this.colourArg),
      ranges: entriesArg(args, 'ranges')?.map(one => ({
        from: numberArg(one, 'from') ?? 0,
        to: numberArg(one, 'to') ?? 0,
        ...(textArg(one, 'colour', true) ? { colour: this.colourArg(textArg(one, 'colour')) } : {}),
        ...(textArg(one, 'label', true) ? { label: textArg(one, 'label') } : {}),
      })),
      kind: undefined,
      data: undefined,
      subtitle: undefined,
    });
  };
}
