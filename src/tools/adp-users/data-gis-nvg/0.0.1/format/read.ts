/* An NVG file as the tool reads it (etalii.adp spec 117, FR-006, FR-012, data-model.md): its version and namespace,
   and its elements in the file's order, each with where its text is, so that every change is a splice of that text
   alone (write.ts). Read with saxes, which says where a text stops being well-formed XML: such a text is a fault at its
   line and column, and the tool keeps showing the last document it could read. What NVG does not know of, as
   comments, metadata, foreign attributes, extension and ExtendedData, is kept in the text and never read. */

/* the namespace of NVG 2.0 */
export const NVG_NAMESPACE = 'https://tide.act.nato.int/schemas/2012/10/nvg';

/* the elements of NVG 2.0 the tool draws and changes, as its schema names them (nvg.data.2.0.xsd, ContentGroup) */
export const SHAPES = [
  'point',
  'multipoint',
  'polyline',
  'polygon',
  'circle',
  'ellipse',
  'rect',
  'arc',
  'arcband',
  'corridor',
  'orbit',
  'arrow',
  'text',
  'content-item',
] as const;
export const GROUPS = ['g', 'composite'] as const;
export type NvgKind = (typeof SHAPES)[number] | (typeof GROUPS)[number];
export const TYPES: ReadonlySet<string> = new Set([...SHAPES, ...GROUPS]);

/* the measures an element of NVG may have, in metres and degrees (nvg.data.2.0.xsd) */
export const MEASURES = [
  'r',
  'rx',
  'ry',
  'minr',
  'maxr',
  'width',
  'startangle',
  'endangle',
  'rotation',
  'minaltitude',
  'maxaltitude',
  'z',
] as const;
export type Measure = (typeof MEASURES)[number];

/* where something is in the text, as offsets into it: from start, up to end */
export interface Span {
  readonly start: number;
  readonly end: number;
}
/* an attribute as written, with where its value is between its quotes and where the whole of it is */
export interface Attribute {
  readonly name: string;
  readonly value: string;
  readonly span: Span;
  readonly valueSpan: Span;
}
/* a symbol as `<scheme>:<code>` names it, as app6d:10031000001211000000 */
export interface SymbolCode {
  readonly scheme: string;
  readonly code: string;
}
export interface NvgElement {
  readonly type: NvgKind;
  /* its uri where it has one, else @ and its place among its siblings from 1, under its group's: @3, @3.1 */
  readonly key: string;
  readonly uri?: string;
  readonly label?: string;
  readonly symbol?: SymbolCode;
  /* the modifiers of its symbol, by their names, from `name:value;name:value` */
  readonly modifiers: Readonly<Record<string, string>>;
  readonly style?: string;
  /* its places, longitude and latitude in degrees: its point, its centre, or the points of its line */
  readonly places: ReadonlyArray<readonly [number, number]>;
  readonly measures: Readonly<Partial<Record<Measure, number>>>;
  readonly time?: { readonly stamp?: string; readonly begin?: string; readonly end?: string };
  /* the text of a text element */
  readonly content?: string;
  readonly children?: readonly NvgElement[];
  /* the whole of it in the file, its start tag, and its attributes as written */
  readonly span: Span;
  readonly tag: Span;
  readonly attributes: readonly Attribute[];
  /* where it starts, by line and column from 1 */
  readonly line: number;
  readonly column: number;
}
/* where a text stops being well-formed XML, or is no NVG */
export interface NvgFault {
  readonly message: string;
  readonly line: number;
  readonly column: number;
}
