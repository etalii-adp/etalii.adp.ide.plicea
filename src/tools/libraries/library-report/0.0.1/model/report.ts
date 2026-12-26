/* A report as every reporting tool shows it, whatever format it is kept in: its page, its sections from the top to the
   bottom, what is on them by the key of each, its data sets and its parameters. A format reads its file into it
   (model/format.ts); it is made anew whenever the text of the file changed, and nothing of it is ever written: a change
   is one of the text. Everything is measured in points, 72 to an inch, whatever unit the file is in. */
import type { ChartKind, Slot } from '../chart/kinds';
import type { ChartData, ChartRange, LegendPlace } from '../chart/data';
import type { Field, Sheet } from './data';
import type { ValueType } from './values';

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface PageSize {
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}
/* what a text or a shape looks like, as it is written: a value or an expression of the format; absent where the report
   says nothing */
export interface Look {
  readonly font?: string;
  readonly size?: string;
  readonly bold?: boolean | string;
  readonly italic?: boolean | string;
  readonly underline?: boolean | string;
  readonly colour?: string;
  readonly fill?: string;
  readonly align?: string;
  readonly valign?: string;
  readonly format?: string;
  readonly lineColour?: string;
  readonly lineWidth?: string;
}
export const LOOKS = [
  'font',
  'size',
  'bold',
  'italic',
  'underline',
  'colour',
  'fill',
  'align',
  'valign',
  'format',
  'lineColour',
  'lineWidth',
] as const satisfies ReadonlyArray<keyof Look>;
export type LookName = (typeof LOOKS)[number];

export type ItemKind = 'text' | 'chart' | 'table' | 'image' | 'line' | 'box' | 'ellipse' | 'other';

/* a series of a chart: what it is called, and each of its values (chart/kinds.ts, Slot) as an expression */
export interface SeriesSaid {
  readonly name: string;
  readonly values: Readonly<Partial<Record<Slot, string>>>;
  /* a kind of its own, where a chart holds several together */
  readonly kind?: ChartKind;
  readonly colour?: string;
}
export interface ChartSaid {
  readonly kind: ChartKind;
  readonly data: string;
  readonly title: string;
  readonly subtitle?: string;
  /* what each category is, and what splits the rows into series, as expressions */
  readonly category: string;
  readonly group: string;
  readonly series: readonly SeriesSaid[];
  readonly legend: LegendPlace;
  readonly categoryTitle: string;
  readonly valueTitle: string;
  readonly min: string;
  readonly max: string;
  readonly format: string;
  readonly labels: boolean;
  readonly palette: readonly string[];
  readonly ranges: readonly ChartRange[];
}
export interface ColumnSaid {
  readonly header: string;
  readonly value: string;
  readonly width: number;
  readonly align?: 'left' | 'center' | 'right';
  readonly format?: string;
  /* what the last row says below it, as an expression; nothing where it is empty */
  readonly total?: string;
}
export interface TableSaid {
  readonly data: string;
  readonly columns: readonly ColumnSaid[];
  /* what its rows are gathered by, as an expression; empty where they are not */
  readonly group: string;
  /* whether its rows are only the groups, without the rows in them */
  readonly summary: boolean;
}

export interface Item {
  readonly key: string;
  readonly kind: ItemKind;
  readonly name: string;
  /* what it is called in words, as Text and Bar chart */
  readonly what: string;
  /* the section it is on, and what holds it there, as a rectangle or a table, by its key */
  readonly section: string;
  readonly within?: string;
  /* where it is, from the corner of its section */
  readonly box: Box;
  /* what a text says: its words, or an expression of the format */
  readonly text?: string;
  /* the same as a person reads it, with what is filled in later in marks */
  readonly says?: string;
  readonly look: Look;
  readonly chart?: ChartSaid;
  /* a table that is made of columns, and so can be changed as one; any other table is shown and only its cells change */
  readonly table?: TableSaid;
  /* the picture it shows, as an address or the name of one kept in the report */
  readonly source?: string;
  /* a cell of a table lies where the table puts it */
  readonly fixed?: boolean;
  /* why it is not shown as it would be elsewhere, where that is so */
  readonly unshown?: string;
  readonly line: number;
}
export interface Section {
  readonly key: string;
  readonly label: string;
  readonly height: number;
  /* one that is not there yet, and is added by putting something on it */
  readonly offered?: boolean;
}
export interface DataSet {
  readonly name: string;
  readonly fields: readonly Field[];
  /* the rows it holds itself; a file beside the report it reads them from; or a question put to a server elsewhere */
  readonly kept: 'rows' | 'file' | 'query';
  readonly sheet?: Sheet;
  readonly file?: {
    readonly path: string;
    readonly form: 'csv' | 'json' | 'xml';
    readonly at?: string;
    readonly separator?: string;
  };
  /* what is asked, and of what */
  readonly query?: { readonly language: string; readonly text: string };
  /* whether its rows are only a sample, which the program that makes the real report does not read */
  readonly sample?: boolean;
  /* the names of the fields that are worked out from the others */
  readonly reckoned?: readonly string[];
  readonly line: number;
}
export interface Parameter {
  readonly name: string;
  readonly type: ValueType;
  readonly prompt: string;
  /* its value where nobody gave another, as an expression */
  readonly value: string;
}
export interface Finding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line: number;
  readonly column: number;
  readonly item?: string;
}
export interface Report {
  readonly text: string;
  readonly title: string;
  readonly about: string;
  readonly page: PageSize;
  readonly sections: readonly Section[];
  readonly items: ReadonlyMap<string, Item>;
  readonly data: readonly DataSet[];
  readonly parameters: readonly Parameter[];
  readonly findings: readonly Finding[];
  /* why nothing of it can be shown, where that is so */
  readonly fault?: Finding;
}
/** What of a report lies on its sections themselves, in the order it is drawn in. */
export const topOf = (report: Report): Item[] => [...report.items.values()].filter(one => !one.within);
/** An item of a report by its key, or, for an agent, by its name. */
export function itemNamed(report: Report, named: string): Item | undefined {
  return report.items.get(named) ?? [...report.items.values()].find(one => one.name === named);
}

/* ---- a report laid out on its pages ------------------------------------------------------------------------------------- */

/* what a text looks like once its expressions are worked out */
export interface Dressed {
  readonly font: string;
  readonly size: number;
  readonly bold: boolean;
  readonly italic: boolean;
  readonly underline: boolean;
  readonly colour: string;
  readonly fill?: string;
  readonly align: 'left' | 'center' | 'right';
  readonly valign: 'top' | 'middle' | 'bottom';
  /* the room around what a text says */
  readonly pad: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
  /* a line at each side that has one: its width and its colour */
  readonly lines: Readonly<
    Partial<Record<'left' | 'right' | 'top' | 'bottom', readonly [width: number, colour: string]>>
  >;
}
export interface Placed {
  /* the item it is of; one item is on the pages as many times as there are rows */
  readonly key: string;
  readonly kind: 'text' | 'box' | 'line' | 'ellipse' | 'image' | 'chart' | 'note';
  readonly box: Box;
  readonly look: Dressed;
  readonly lines?: readonly string[];
  readonly chart?: ChartData;
  readonly source?: string;
  /* a line that goes from the bottom left to the top right */
  readonly rises?: boolean;
}
export interface PageLaid {
  readonly width: number;
  readonly height: number;
  readonly placed: readonly Placed[];
}
export interface Laid {
  readonly pages: readonly PageLaid[];
  /* what could not be worked out, by the item it is of */
  readonly problems: ReadonlyArray<{ readonly item: string; readonly message: string }>;
  /* whether pages were left out as there are too many */
  readonly cut: boolean;
}
