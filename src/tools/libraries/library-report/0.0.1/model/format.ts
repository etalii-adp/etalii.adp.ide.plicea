/* What a format of reports says of itself, which the designer (client/), the agent functions, the checks and the links
   (backend/) of its tool are made of: how its file is read, how a report is laid out with its data, and how each change
   is written in its text. Every change is made in the text by splices, so what it is not about stays as another program
   wrote it. */
import type { ChartKind } from '../chart/kinds';
import type { ChartData } from '../chart/data';
import type { Sheet } from './data';
import type { Expr } from './expression';
import type {
  Box,
  ChartSaid,
  ColumnSaid,
  DataSet,
  Item,
  Laid,
  LookName,
  PageSize,
  Parameter,
  Report,
  TableSaid,
} from './report';

/* a file beside the report by its path: undefined where it is not there, null while it is on its way */
export type Files = (path: string) => string | undefined | null;
/** A report on its own, whose data is all in it. */
export const NO_FILES: Files = () => undefined;

/* a text after a change, and the keys of what the change made */
export interface Edited {
  readonly text: string;
  readonly keys: readonly string[];
}
/* something new on a report */
export type NewItem =
  | { readonly kind: 'text'; readonly text: string; readonly look?: Readonly<Partial<Record<LookName, string>>> }
  | { readonly kind: 'chart'; readonly chart: ChartSaid }
  | { readonly kind: 'table'; readonly table: TableSaid }
  | { readonly kind: 'image'; readonly source: string }
  | { readonly kind: 'line' | 'box' | 'ellipse' };
/* what is changed of an item beside its place: null takes away what was said */
export type ItemChange = Readonly<Partial<Record<LookName, string | null>>> & {
  readonly text?: string;
  readonly name?: string;
  readonly source?: string;
};
export type Ordering = 'front' | 'forward' | 'backward' | 'back';
export const ORDERINGS = ['front', 'forward', 'backward', 'back'] as const satisfies readonly Ordering[];

/** Some keys from back to front with those that move brought to an end, or one step on. */
export function moved(all: readonly string[], moving: ReadonlySet<string>, to: Ordering): string[] {
  const own = all.filter(one => moving.has(one));
  const rest = all.filter(one => !moving.has(one));
  if (to === 'front') {
    return [...rest, ...own];
  }
  if (to === 'back') {
    return [...own, ...rest];
  }
  const next = [...all];
  const step = to === 'forward' ? 1 : -1;
  const places = [...next.keys()].filter(at => moving.has(next[at] ?? ''));
  for (const at of step > 0 ? places.reverse() : places) {
    const other = next[at + step];
    if (other !== undefined && !moving.has(other)) {
      next[at + step] = next[at] ?? '';
      next[at] = other;
    }
  }
  return next;
}

/* what is measured of a field of several rows */
export interface Measure {
  readonly id: string;
  readonly label: string;
}

export interface ReportFormat {
  /* the kind of the tool, and what a report of it is called in a sentence */
  readonly kind: string;
  readonly noun: string;
  /* the program that makes the real reports of the format, as the sentences name it */
  readonly maker: string;
  readonly read: (text: string) => Report;
  readonly lay: (report: Report, files: Files) => Laid;
  /* the rows of a data set as the report reads them; why there are none is thrown as an Error */
  readonly rows: (report: Report, data: DataSet, files: Files) => Sheet;
  /* what a chart shows, for the designer, where it is not on a page yet */
  readonly chartOf: (report: Report, item: Item, files: Files) => ChartData;
  /* the paths of the files beside the report it reads its data from */
  readonly files: (report: Report) => readonly string[];
  /* the kinds of chart it can write, and whether it draws ellipses */
  readonly charts: readonly ChartKind[];
  readonly ellipses: boolean;
  readonly measures: readonly Measure[];
  /* whether a chart puts the rows of a category together itself, so that its values are measured; else each row is a
     point, and only a value over all rows is measured */
  readonly gathers: boolean;
  /* whether a table can show its groups without the rows in them */
  readonly summaries: boolean;
  /* which of what a chart is made of a kind takes in it: something its rows are put in categories by, something that
     splits them into series, and several series beside each other */
  readonly takes: (kind: ChartKind) => {
    readonly category: boolean;
    readonly group: boolean;
    readonly several: boolean;
  };
  /* what an expression of it is made of */
  readonly expressions: {
    /* a field of a row, a field measured over several rows, and a text as it is */
    readonly field: (name: string) => string;
    readonly measured: (name: string, measure: string) => string;
    readonly text: (text: string) => string;
    /* the field and the measure an expression is made of, where it is only that */
    readonly split: (expression: string) => { readonly field: string; readonly measure: string } | undefined;
    /* the text an expression is, where it is only a text */
    readonly plain: (expression: string) => string | undefined;
    /* what is wrong with one, for a field a person types it in */
    readonly wrong: (expression: string) => string | undefined;
    readonly read: (expression: string) => Expr;
    /* how one is written, in a sentence for the agent and as a hint in a field */
    readonly about: string;
    readonly hint: string;
  };
  /* the id of Plicea an item can be linked by, where its key holds one, and the key of one that is given an id */
  readonly idOf: (key: string) => string | undefined;
  readonly keyOf: (id: string) => string;
  readonly write: {
    /* an item given an id, with whatever refers to it */
    readonly identified: (text: string, key: string, id: string) => string;
    readonly add: (text: string, section: string, what: NewItem, box: Box) => Edited;
    readonly place: (
      text: string,
      places: ReadonlyMap<string, { readonly box: Box; readonly section: string }>,
    ) => string;
    readonly set: (text: string, keys: readonly string[], change: ItemChange) => Edited;
    readonly chart: (text: string, key: string, change: Partial<ChartSaid>) => string;
    readonly table: (text: string, key: string, change: Partial<TableSaid>) => string;
    readonly remove: (text: string, keys: readonly string[]) => string;
    readonly order: (text: string, keys: readonly string[], to: Ordering) => string;
    /* what is copied, each as its markup with its place, and the same put on a section */
    readonly copied: (text: string, keys: readonly string[]) => string[];
    readonly pasted: (
      text: string,
      section: string,
      copies: readonly string[],
      by: { readonly x: number; readonly y: number },
    ) => Edited;
    readonly page: (text: string, page: Partial<PageSize>) => string;
    /* how high a section is; 0 takes it away with what is on it */
    readonly section: (text: string, key: string, height: number) => string;
    readonly about: (text: string, about: string) => string;
    /* the rows of a data set, kept in the report itself; a data set that is not there is added */
    readonly rows: (text: string, name: string, sheet: Sheet) => string;
    /* a field of a data set called otherwise, with every expression that asks for it */
    readonly renameField: (text: string, data: string, from: string, to: string) => string;
    readonly removeData: (text: string, name: string) => string;
    readonly parameter: (text: string, name: string, to: Partial<Parameter> | null) => string;
  };
}
/** A column of a table, for a field: its header, its value and how wide it is. */
export const columnFor = (
  format: ReportFormat,
  field: { readonly name: string; readonly type: string },
  width: number,
): ColumnSaid => ({
  header: titled(field.name),
  value: format.expressions.field(field.name),
  width,
  ...(field.type === 'number' ? { align: 'right' as const } : {}),
  ...(field.type === 'date' ? { format: 'd MMM yyyy' } : {}),
});
/** The name of a field as a title: BatchDate as Batch date, peak_load as Peak load. */
export function titled(name: string): string {
  const words = name
    .replace(/([a-z\d])([A-Z])/g, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`)
    .replace(/[_.]+/g, ' ')
    .trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
