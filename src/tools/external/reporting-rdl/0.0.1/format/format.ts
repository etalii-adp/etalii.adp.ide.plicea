/* The report definition (.rdl) as the designer, the agent and the checks of the report library know a format. */
import {
  ExpressionError,
  type ChartSaid,
  type Measure,
  type ReportFormat,
  type Sheet,
} from '../../../../libraries/library-report/0.0.1/public';
import { isShortGuid } from '../../../../../core/platform/ids';
import { WRITES } from './charts';
import { isExpression, readExpression } from './expression';
import { chartShown, layRdl } from './lay';
import { readRdl } from './reading/read-rdl';
import { splitOf } from './reading/read-items';
import { ID } from './edit';
import { write } from './writing/write';

export const KIND = 'reporting-rdl';
const MEASURES: readonly Measure[] = [
  { id: 'Sum', label: 'Sum' },
  { id: 'Avg', label: 'Average' },
  { id: 'Count', label: 'Count' },
  { id: 'CountDistinct', label: 'Count of different ones' },
  { id: 'Min', label: 'Lowest' },
  { id: 'Max', label: 'Highest' },
  { id: 'First', label: 'First' },
  { id: 'Last', label: 'Last' },
];
const NOTHING: Sheet = { fields: [], rows: [] };
const wrong = (expression: string): string | undefined => {
  if (!isExpression(expression)) {
    return undefined;
  }
  try {
    readExpression(expression);
    return undefined;
  } catch (error) {
    if (error instanceof ExpressionError) {
      return error.message;
    }
    throw error;
  }
};
const EMPTY = { kind: 'column', categories: [], series: [], title: '', legend: 'none' } as const;
export const rdl: ReportFormat = {
  kind: KIND,
  noun: 'report definition',
  maker: 'SQL Server Reporting Services, Power BI or Report Builder',
  read: readRdl,
  lay: report => layRdl(report),
  rows(_report, data) {
    if (!data.sheet) {
      throw new Error(
        `The rows of "${data.name}" are asked of a server by the program that makes the report. Give it sample rows to see it here.`,
      );
    }
    return data.sheet ?? NOTHING;
  },
  chartOf: (report, item) => chartShown(report, item.key) ?? EMPTY,
  files: () => [],
  charts: WRITES satisfies ReadonlyArray<ChartSaid['kind']>,
  ellipses: false,
  measures: MEASURES,
  gathers: true,
  summaries: true,
  takes: kind => {
    const dial = kind === 'gauge' || kind === 'thermometer';
    return { category: !dial && kind !== 'time', group: !dial, several: !dial };
  },
  expressions: {
    field: name => `=Fields!${name}.Value`,
    measured: (name, measure) => `=${measure}(Fields!${name}.Value)`,
    text: text => text,
    split: splitOf,
    plain: expression => (isExpression(expression) ? undefined : expression),
    wrong,
    read: expression => (isExpression(expression) ? readExpression(expression) : { is: 'value', value: expression }),
    about:
      'An expression starts with = and is Visual Basic as Reporting Services reads it: =Fields!Load.Value, =Sum(Fields!Load.Value), =Sum(Fields!Load.Value, "Readings"), =Parameters!Region.Value, =Globals!PageNumber, =IIf(Sum(Fields!Load.Value) > 700, "Red", "Black"), ="Page " & Globals!PageNumber. A text that does not start with = is shown as it is.',
    hint: '=Sum(Fields!Load.Value)',
  },
  /* the id of an item is in its name, after letters, since a name starts with one */
  idOf: key => (key.startsWith(ID) && isShortGuid(key.slice(ID.length)) ? key.slice(ID.length) : undefined),
  keyOf: id => ID + id,
  write,
};
