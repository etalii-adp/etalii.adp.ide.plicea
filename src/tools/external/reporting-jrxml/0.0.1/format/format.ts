/* The JasperReports report (.jrxml) as the designer, the agent and the checks of the report library know a format. */
import {
  ExpressionError,
  type ChartKind,
  type Measure,
  type ReportFormat,
} from '../../../../libraries/library-report/0.0.1/public';
import { readXml } from '../../../../libraries/library-xml/0.0.1/public';
import { WRITES } from './charts';
import { filesOf, sheetIn } from './reading/data';
import { isExpression, javaIn, MEASURED, readJava, splitOf } from './expression';
import { idOfUuid, isUuid, uuidOf } from '../disk/values';
import { chartShown, layJrxml } from './lay';
import { readJrxml } from './reading/read-jrxml';
import { write } from './write';

export const KIND = 'reporting-jrxml';
const MEASURES: readonly Measure[] = Object.entries(MEASURED).map(([id, label]) => ({ id, label }));
const wrong = (expression: string): string | undefined => {
  if (!isExpression(expression)) {
    return undefined;
  }
  try {
    readJava(javaIn(expression));
    return undefined;
  } catch (error) {
    if (error instanceof ExpressionError) {
      return error.message;
    }
    throw error;
  }
};
const EMPTY = { kind: 'column', categories: [], series: [], title: '', legend: 'none' } as const;
const PLANE: readonly ChartKind[] = ['time', 'scatter', 'bubble', 'line-xy'];
export const jrxml: ReportFormat = {
  kind: KIND,
  noun: 'JasperReports report',
  maker: 'JasperReports or Jaspersoft Studio',
  read: readJrxml,
  lay: layJrxml,
  rows(report, data, files) {
    const { root } = readXml(report.text);
    if (!root) {
      throw new Error('The report cannot be read.');
    }
    return sheetIn(root, data, files);
  },
  chartOf: (report, item, files) => chartShown(report, item, files) ?? EMPTY,
  files: report => filesOf(report.data),
  charts: WRITES,
  ellipses: true,
  measures: MEASURES,
  gathers: false,
  summaries: false,
  takes: kind => {
    const dial = kind === 'gauge' || kind === 'thermometer';
    const prices = kind === 'stock' || kind === 'candlestick';
    return {
      category: !dial && !PLANE.includes(kind),
      group: !dial && !prices && kind !== 'pie',
      several: !dial && !prices && kind !== 'pie',
    };
  },
  expressions: {
    field: name => `$F{${name}}`,
    measured: (name, measure) => `$V{${name}_${measure}}`,
    text: text => (isExpression(text) ? `=${JSON.stringify(text)}` : text),
    split: splitOf,
    plain: expression => (isExpression(expression) ? undefined : expression),
    wrong,
    read: expression => (isExpression(expression) ? readJava(javaIn(expression)) : { is: 'value', value: expression }),
    about:
      'An expression is Java as JasperReports reads it and names a field, a variable or a parameter: $F{Load}, $F{Load} / 1000, "Page " + $V{PAGE_NUMBER}, $P{Region}, $F{Load} > 700 ? "High" : "Low", new java.text.SimpleDateFormat("d MMM").format($F{Day}). What is measured over all rows is a variable named after the field: $V{Load_Sum}, $V{Load_Average}, $V{Load_Count}, $V{Load_DistinctCount}, $V{Load_Lowest}, $V{Load_Highest} and $V{Load_First} are declared for you. One that names none of these starts with =, as =new java.util.Date(). Any other text is shown as it is.',
    hint: '$V{Load_Sum}',
  },
  /* JasperReports writes a uuid on every item, which an id of Plicea is as well */
  idOf: key => (isUuid(key) ? idOfUuid(key) : undefined),
  keyOf: uuidOf,
  write,
};
