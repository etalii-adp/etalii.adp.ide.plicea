/* A USD layer in its text form (.usda), read as what it says and where it says it: the metadata of the layer, its prims
   with their metadata, properties, variant sets and children, and of each the places in the text a change is spliced
   at (edit.ts). It is read leniently: what cannot be read is a finding with its line, and the reading goes on at the
   next line, so that a layer with a mistake still shows what the rest of it holds. Nothing here composes layers
   (stage.ts does) or knows a page. */

export interface Span {
  readonly start: number;
  readonly end: number;
}
export interface UsdFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line: number;
  readonly column: number;
  /* the prim it is about, by its path, where it is about one */
  readonly prim?: string;
}

/* a file another file names, with the prim of it where one is named: @./pump.glb@ or @props.usda@</Props/Valve> */
export interface UsdAsset {
  readonly asset: string;
  readonly prim?: string;
}
export interface UsdPath {
  readonly path: string;
}
export interface UsdTuple {
  readonly tuple: readonly UsdValue[];
}
/* a list of numbers, or of tuples of numbers all as wide, kept flat: the points of a mesh are many */
export interface UsdNumbers {
  readonly numbers: readonly number[];
  readonly width: number;
}
export interface UsdDictionary {
  readonly dictionary: Readonly<Record<string, UsdValue>>;
}
// oxlint-disable-next-line plicea/no-null-alias -- null is one of the values a file writes
export type UsdValue =
  number | string | boolean | null | UsdAsset | UsdPath | UsdTuple | UsdNumbers | UsdDictionary | readonly UsdValue[];

export type ListOp = 'add' | 'prepend' | 'append' | 'delete' | 'reorder';
export interface UsdMeta {
  readonly name: string;
  readonly listOp?: ListOp;
  readonly value: UsdValue;
  /* the whole entry, and its value alone */
  readonly span: Span;
  readonly valueSpan: Span;
  readonly line: number;
}
export interface UsdSample {
  readonly time: number;
  readonly value: UsdValue;
}
export interface UsdProperty {
  /* its name without .connect or .timeSamples */
  readonly name: string;
  /* float3, token, rel, …, without the [] of a list */
  readonly type: string;
  readonly array: boolean;
  readonly custom: boolean;
  readonly uniform: boolean;
  readonly listOp?: ListOp;
  /* what it holds, where it says a value */
  readonly value?: UsdValue;
  /* what it is connected to (.connect) or, of a relationship, what it leads to */
  readonly targets?: readonly string[];
  /* its values over time (.timeSamples), in the order of their times */
  readonly samples?: readonly UsdSample[];
  readonly metadata: readonly UsdMeta[];
  /* the whole statement, and its value alone where it has one */
  readonly span: Span;
  readonly valueSpan?: Span;
  /* which of the three it was written as */
  readonly written: 'value' | 'connect' | 'timeSamples';
  readonly line: number;
}
export interface UsdVariantSet {
  readonly name: string;
  readonly variants: readonly UsdVariant[];
  readonly span: Span;
}
export interface UsdVariant {
  readonly name: string;
  readonly properties: readonly UsdProperty[];
  readonly children: readonly UsdPrim[];
}
export type Specifier = 'def' | 'over' | 'class';
export interface UsdPrim {
  readonly specifier: Specifier;
  /* Xform, Mesh, …; '' where it says none */
  readonly type: string;
  readonly name: string;
  /* /World/Pump; a prim of a variant is at the path it has once the variant is chosen */
  readonly path: string;
  readonly metadata: readonly UsdMeta[];
  readonly properties: readonly UsdProperty[];
  readonly children: readonly UsdPrim[];
  readonly variantSets: readonly UsdVariantSet[];
  /* the whole prim from its specifier to its closing brace, its name with its quotes, its metadata with its
     parentheses, and what is between its braces */
  readonly span: Span;
  readonly nameSpan: Span;
  readonly metaSpan?: Span;
  readonly body: Span;
  readonly line: number;
  /* whether it is written inside a variant, where a change of the text is not offered */
  readonly inVariant: boolean;
}
export interface UsdLayer {
  readonly text: string;
  /* the version its first line says, '' where it has no such line */
  readonly version: string;
  readonly metadata: readonly UsdMeta[];
  readonly metaSpan?: Span;
  readonly prims: readonly UsdPrim[];
  readonly byPath: ReadonlyMap<string, UsdPrim>;
  readonly findings: readonly UsdFinding[];
}

export const isAsset = (value: unknown): value is UsdAsset =>
  typeof value === 'object' && value !== null && 'asset' in value;
export const isPath = (value: unknown): value is UsdPath =>
  typeof value === 'object' && value !== null && 'path' in value;
export const isTuple = (value: unknown): value is UsdTuple =>
  typeof value === 'object' && value !== null && 'tuple' in value;
export const isNumbers = (value: unknown): value is UsdNumbers =>
  typeof value === 'object' && value !== null && 'numbers' in value;
export const isDictionary = (value: unknown): value is UsdDictionary =>
  typeof value === 'object' && value !== null && 'dictionary' in value;

/** The numbers of a value that is a number, a tuple of numbers or a list of either; nothing for any other. */
export function numbersOf(value: UsdValue | undefined): readonly number[] | undefined {
  if (typeof value === 'number') {
    return [value];
  }
  if (isNumbers(value)) {
    return value.numbers;
  }
  if (isTuple(value)) {
    return value.tuple.every(one => typeof one === 'number') ? value.tuple : undefined;
  }
  if (Array.isArray(value) && value.length === 0) {
    return [];
  }
  return undefined;
}
/** The texts of a value that is a text or a list of texts. */
export function textsOf(value: UsdValue | undefined): readonly string[] {
  if (typeof value === 'string') {
    return [value];
  }
  return Array.isArray(value) ? (value as readonly UsdValue[]).filter(one => typeof one === 'string') : [];
}
/** The files a value names: one, or a list of them. */
export function assetsOf(value: UsdValue | undefined): readonly UsdAsset[] {
  if (isAsset(value)) {
    return [value];
  }
  return Array.isArray(value) ? (value as readonly UsdValue[]).filter(isAsset) : [];
}
export const propertyOf = (prim: UsdPrim, name: string): UsdProperty | undefined =>
  prim.properties.find(one => one.name === name && one.written === 'value') ??
  prim.properties.find(one => one.name === name);
export const metaOf = (metadata: readonly UsdMeta[], name: string): UsdMeta | undefined =>
  metadata.find(one => one.name === name);

/* ---- the reading ---- */

export const SPECIFIERS: ReadonlySet<string> = new Set(['def', 'over', 'class']);
export const LIST_OPS: ReadonlySet<string> = new Set(['add', 'prepend', 'append', 'delete', 'reorder']);
const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
/** Whether a text can be the name of a prim. */
export const isPrimName = (name: string): boolean => NAME.test(name);
/* radius, inputs:intensity, and one whose values over time or whose connection is set */
export const isPropertyName = (name: string): boolean =>
  /^[A-Za-z_]\w*(?::[A-Za-z_]\w*)*(?:\.(?:timeSamples|connect))?$/.test(name);

/* Said where a USD layer cannot be read any further. */
export class Failed extends Error {
  readonly at: number;

  constructor(message: string, at: number) {
    super(message);
    this.at = at;
  }
}
export interface Body {
  properties: UsdProperty[];
  children: UsdPrim[];
  variantSets: UsdVariantSet[];
}
export const sentence = (message: string): string => message.charAt(0).toUpperCase() + message.slice(1);
