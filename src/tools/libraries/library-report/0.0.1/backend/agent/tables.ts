/* What the agent gives of a table and of the look of an item. */
import type { Files, NewItem } from '../../format/format';
import type { AgentDone, AgentParameter } from '../../../../../../core/platform/service/agent';
import {
  type Args,
  type Doc,
  EXPRESSION,
  SIDES,
  choiceArg,
  entriesArg,
  flagArg,
  given,
  saidArg,
  text,
} from '../agent-args';
import type { Box, ColumnSaid, DataSet, LookName } from '../../format/report';
import { numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { kindSaid } from '../../chart/kinds';
import { nonEmpty } from '../../../../../../core/platform/present';
import { ReportCharts } from './charts';

/** A format, with the parameters of a table and of a look and what they come to. */
export class ReportTables extends ReportCharts {
  readonly COLUMNS: AgentParameter = {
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

  readonly columnsArg = (args: Args, data: DataSet | undefined, wide: number): ColumnSaid[] | undefined => {
    const asked = entriesArg(args, 'columns');
    const each = asked && Math.min(110, wide / asked.length);
    return asked?.map((one): ColumnSaid => {
      const value = textArg(one, 'value');
      const field = data?.fields.find(own => own.name === value);
      const total = saidArg(one, 'total');
      const align = choiceArg(one, 'align', SIDES) ?? (field?.type === 'number' ? 'right' : undefined);
      return {
        header: saidArg(one, 'header') ?? value,
        value: this.expressed(data, value),
        width: numberArg(one, 'width') ?? each ?? 72,
        ...(align ? { align } : {}),
        ...(textArg(one, 'format', true) ? { format: textArg(one, 'format') } : {}),
        ...(total === undefined ? {} : { total: total && this.expressed(data, total) }),
      };
    });
  };

  readonly GROUP = {
    group_by: text('What its rows are gathered by: a field by its name, or an expression; empty for nothing.', 4000),
    ...(this.format.summaries
      ? {
          only_groups: {
            type: 'boolean',
            description: 'Whether it shows one row for each group, without the rows in it.',
          } as const,
        }
      : {}),
  } as const satisfies Readonly<Record<string, AgentParameter>>;

  readonly KIND = {
    type: 'string',
    enum: this.format.charts,
    description: `The kind of chart: ${this.format.charts.map(kind => `${kind} (${kindSaid(kind).about})`).join(' ')}`,
  } as const satisfies AgentParameter;

  readonly DATA = text('The data it shows, by its name; the first of the report where not given.', 200);

  readonly LOOK = {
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

  readonly lookArg = (args: Args): Partial<Record<LookName, string | null>> => {
    const paint = (named: string): string | null | undefined => {
      const value = saidArg(args, named);
      if (value === undefined || value === '') {
        return value === '' ? null : undefined;
      }
      if (this.expressions.plain(value) !== undefined) {
        return this.colourArg(value);
      }
      return this.expressed(undefined, value);
    };
    const flag = (named: string): string | undefined => flagArg(args, named)?.toString();
    return given<Record<LookName, string | null>>({
      font: nonEmpty(saidArg(args, 'font')),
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

  readonly add = (doc: Doc, section: string, what: NewItem, box: Box, label: string, files?: Files): AgentDone<Doc> =>
    this.made(doc, this.write.add(doc, section, what, box), label, files);
}
