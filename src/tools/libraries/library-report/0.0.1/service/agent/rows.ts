/* What the agent gives of the rows of a data set. */
import type { AgentParameter } from '../../../../../../core/platform/service/agent';
import { type Args, TYPES, choiceArg, entriesArg } from '../agent-args';
import type { DataSet } from '../../format/report';
import { textArg } from '../../../../../../core/platform/service/agent-kit';
import { type Sheet, sheetOf } from '../../format/data';
import { ReportTables } from './tables';

/** A format, with everything its agent's functions are made with. */
export class ReportRows extends ReportTables {
  readonly FIELDS: AgentParameter = {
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

  readonly ROWS: AgentParameter = {
    type: 'array',
    maxItems: 5000,
    items: { type: 'array', maxItems: 200, items: { type: 'string', maxLength: 10000 } },
    description:
      'The rows, each a list with a text for each field in their order: a number as 12.5, a date as 2026-12-26 or 2026-12-26T14:00, yes or no as true or false.',
  };

  readonly rowsArg = (args: Args): string[][] => {
    const rows = args.rows ?? [];
    if (!Array.isArray(rows) || rows.some(row => !Array.isArray(row) || row.some(cell => typeof cell !== 'string'))) {
      throw new Error('rows is a list of rows, each a list of texts.');
    }
    return rows as string[][];
  };

  readonly sheetArg = (args: Args, was: DataSet | undefined): Sheet => {
    const fields = entriesArg(args, 'fields');
    const rows = this.rowsArg(args);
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
}
