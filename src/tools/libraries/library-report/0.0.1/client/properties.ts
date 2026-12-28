/* What the Properties say of what is selected on a report, and change there: of a text what it says and in which letters,
   of a chart its kind, its data, its series and its axes, of a table its columns, its groups and its totals, of a picture
   where it is from; where each is and how large; of several the look they get together and how they line up; and of the
   report itself its page, its sections and its parameters. Places are said in centimetres, whatever the file has. */
import {
  type Choice,
  type Named,
  type PropRow,
  type PropSwatches,
  type Sheets,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import { PALETTE } from '../chart/data';
import { type ReportFormat, columnFor } from '../format/format';
import type { ChartSaid, ColumnSaid, TableSaid } from '../format/report';
import { colourOf } from '../layout/dress';

export interface ReportBox {
  text: string;
}
/** What stands for the report itself and for a section of it among what is selected. */
export const REPORT = '.report';
export const SECTION = '.section.';

type Changes = Pick<Sheets<ReportBox>, 'host' | 'item' | 'change'>;
export const saidOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
/** Changes a report by an operation on its text, as one step of Undo; what refuses it is said in the Problems. */
export function changeBy(
  sheets: Changes,
  operation: (text: string, named: Named) => string,
  pick?: string,
): Promise<void> {
  return sheets
    .change((box, named) => {
      box.text = operation(box.text, named);
    }, pick)
    .catch((error: unknown) => {
      sheets.host.problems.failed(sheets.item, saidOf(error));
    });
}
export const CM = 72 / 2.54;
export const cm = (points: number): string => String(Math.round((points / CM) * 100) / 100);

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
export const FONTS: readonly Choice[] = [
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
export const listed = (options: readonly Choice[], value: string): readonly Choice[] =>
  options.some(([one]) => one === value) ? options : [...options, [value, value]];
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
export const SIDES = (now: string): readonly Choice[] =>
  sided(now, ['left', 'center', 'right'], ['Left', 'Centre', 'Right']);
export const UPRIGHT = (now: string): readonly Choice[] =>
  sided(now, ['top', 'middle', 'bottom'], ['Top', 'Middle', 'Bottom']);
/* the sides, in the case the file writes them in */
function sided(now: string, sides: readonly string[], labels: readonly string[]): readonly Choice[] {
  const at = sides.indexOf(now.toLowerCase());
  return [['', 'By itself'], ...sides.map((side, i) => [i === at ? now : side, labels[i] ?? side] as const)];
}
/* The rows of a colour. */
export function colourRows(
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
