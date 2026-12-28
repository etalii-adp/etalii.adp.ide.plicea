/* A formula as the items the editor moves over, read from its MathML. */
import { type XmlElement, type XmlNode, elementsOf, textOf } from './xml';
import { nth, present } from '../../../../core/platform/present';

/* the namespace of MathML */
export const MATHML = 'http://www.w3.org/1998/Math/MathML';
/* the invisible operator that applies a function to what follows it, written after its name */
export const APPLY = '\u2061';
/* what an empty slot shows */
export const PLACEHOLDER = '\u2B1A';

export type Attributes = Readonly<Record<string, string>>;

export type TokenTag = 'mi' | 'mn' | 'mo' | 'mtext' | 'ms' | 'mspace';
export interface Token {
  readonly kind: 'token';
  readonly tag: TokenTag;
  readonly text: string;
  readonly attributes: Attributes;
  /* a function's name: written with the invisible application after it */
  readonly fn?: boolean;
}

/* the boxes, by the slots they have:
   frac [numerator, denominator]; sqrt [body]; root [body, index]; sup [base, superscript]; sub [base, subscript];
   subsup [base, subscript, superscript]; under [base, under]; over [base, over]; underover [base, under, over];
   fence [body] with its open and close signs; table [cells, row by row] with its columns; group [body] with the tag it
   is written as (mrow with attributes, mstyle, mpadded, mphantom, menclose, merror, semantics) */
export type Shape =
  'frac' | 'sqrt' | 'root' | 'sup' | 'sub' | 'subsup' | 'under' | 'over' | 'underover' | 'fence' | 'table' | 'group';
export interface Box {
  readonly kind: 'box';
  readonly shape: Shape;
  readonly attributes: Attributes;
  readonly slots: readonly Row[];
  /* a fence's signs; an empty one is not drawn */
  readonly open?: string;
  readonly close?: string;
  /* a table's columns */
  readonly columns?: number;
  /* a group's element */
  readonly tag?: string;
  /* what a group of semantics holds besides its presentation: its annotations, as written */
  readonly annotations?: readonly string[];
}
export interface Raw {
  readonly kind: 'raw';
  /* the markup as it was written */
  readonly xml: string;
  /* its element's name, to say what it is */
  readonly name: string;
}
export type Item = Token | Box | Raw;
export type Row = readonly Item[];

/** How many slots a shape has; a table has as many as its cells. */
export const SLOTS: Readonly<Record<Exclude<Shape, 'table'>, number>> = {
  frac: 2,
  sqrt: 1,
  root: 2,
  sup: 2,
  sub: 2,
  subsup: 3,
  under: 2,
  over: 2,
  underover: 3,
  fence: 1,
  group: 1,
};

/* the element each shape is written as */
export const TAGS: Readonly<Record<Exclude<Shape, 'fence' | 'table' | 'group'>, string>> = {
  frac: 'mfrac',
  sqrt: 'msqrt',
  root: 'mroot',
  sup: 'msup',
  sub: 'msub',
  subsup: 'msubsup',
  under: 'munder',
  over: 'mover',
  underover: 'munderover',
};
const SHAPES: Readonly<Record<string, Shape>> = Object.fromEntries(
  Object.entries(TAGS).map(([shape, tag]) => [tag, shape as Shape]),
);
const TOKENS = new Set<string>(['mi', 'mn', 'mo', 'mtext', 'ms', 'mspace']);
const GROUPS = new Set(['mrow', 'mstyle', 'mpadded', 'mphantom', 'menclose', 'merror', 'semantics']);
/* the signs that open and close a fence */
export const OPENS: Readonly<Record<string, string>> = {
  '(': ')',
  '[': ']',
  '{': '}',
  '|': '|',
  '‖': '‖',
  '⟨': '⟩',
  '⌊': '⌋',
  '⌈': '⌉',
};
const CLOSES = new Set(Object.values(OPENS));

/* -------------------------------------------------------------------------------------------------- making items */

export const token = (tag: TokenTag, text: string, attributes: Attributes = {}, fn?: boolean): Token => ({
  kind: 'token',
  tag,
  text,
  attributes,
  ...(fn ? { fn } : {}),
});
export const box = (
  shape: Shape,
  slots: readonly Row[],
  more: Partial<Omit<Box, 'kind' | 'shape' | 'slots'>> = {},
): Box => ({
  kind: 'box',
  shape,
  attributes: more.attributes ?? {},
  slots,
  ...(more.open !== undefined ? { open: more.open } : {}),
  ...(more.close !== undefined ? { close: more.close } : {}),
  ...(more.columns !== undefined ? { columns: more.columns } : {}),
  ...(more.tag !== undefined ? { tag: more.tag } : {}),
  ...(more.annotations !== undefined ? { annotations: more.annotations } : {}),
});
/** An empty box of a shape, its slots placeholders. */
export const emptyBox = (
  shape: Exclude<Shape, 'table'>,
  more: Partial<Omit<Box, 'kind' | 'shape' | 'slots'>> = {},
): Box =>
  box(
    shape,
    Array.from({ length: SLOTS[shape] }, () => []),
    more,
  );
/** An empty table of rows and columns. */
export const emptyTable = (rows: number, columns: number, attributes: Attributes = {}): Box =>
  box(
    'table',
    Array.from({ length: rows * columns }, () => []),
    { columns, attributes },
  );

/** The rows of a table, each a list of its cells. */
export const tableRows = (table: Box): Row[][] => {
  const columns = table.columns ?? 1;
  const rows: Row[][] = [];
  for (let at = 0; at < table.slots.length; at += columns) {
    rows.push(table.slots.slice(at, at + columns));
  }
  return rows;
};

/* --------------------------------------------------------------------------------------------- reading MathML */

const attributesOfElement = (element: XmlElement): Attributes =>
  Object.fromEntries(element.attributes.filter(one => !one.name.startsWith('xmlns')).map(one => [one.name, one.value]));

const rawOf = (element: XmlElement, text: string): Raw => ({
  kind: 'raw',
  xml: text.slice(element.span.start, element.span.end),
  name: element.local,
});

/** The row a list of nodes is: the items of the elements, with an mi before an applied function marked. */
export function rowOfNodes(nodes: readonly XmlNode[], text: string): Item[] {
  const items: Item[] = [];
  for (const node of nodes) {
    if (node.kind !== 'element') {
      continue;
    }
    if (node.local === 'mo' && textOf(node).trim() === APPLY) {
      const before = items.at(-1);
      if (before?.kind === 'token' && before.tag === 'mi') {
        items[items.length - 1] = { ...before, fn: true };
        continue;
      }
    }
    items.push(...itemsOf(node, text));
  }
  return items;
}

/** The row an element is, in a slot: an mrow without attributes is the row it holds. */
export function rowOf(element: XmlElement, text: string): Item[] {
  return itemsOf(element, text);
}

/** The items an element is: most are one; an mrow without attributes that is no fence is its items. */
export function itemsOf(element: XmlElement, text: string): Item[] {
  const local = element.local;
  const attributes = attributesOfElement(element);
  const children = elementsOf(element);
  if (TOKENS.has(local)) {
    return [token(local as TokenTag, textOf(element).trim(), attributes)];
  }
  if (local === 'mrow') {
    const fence = fenceOf(element, text);
    if (fence) {
      return [fence];
    }
    if (!Object.keys(attributes).length) {
      return rowOfNodes(element.children, text);
    }
    return [box('group', [rowOfNodes(element.children, text)], { tag: 'mrow', attributes })];
  }
  if (local === 'mfenced') {
    /* MathML 3's fence, read as the fence MathML 4 writes */
    const separators = (attributes.separators ?? ',').replace(/\s/g, '');
    const body: Item[] = [];
    children.forEach((child, at) => {
      if (at) {
        body.push(token('mo', separators[Math.min(at - 1, separators.length - 1)] ?? ','));
      }
      body.push(...itemsOf(child, text));
    });
    return [box('fence', [body], { open: attributes.open ?? '(', close: attributes.close ?? ')' })];
  }
  /* a square root takes any number of children, as an mrow it infers */
  if (local === 'msqrt') {
    return [box('sqrt', [rowOfNodes(element.children, text)], { attributes })];
  }
  const shape = SHAPES[local];
  if (shape) {
    if (children.length !== SLOTS[shape as keyof typeof SLOTS]) {
      return [rawOf(element, text)];
    }
    return [
      box(
        shape,
        children.map(child => rowOf(child, text)),
        { attributes },
      ),
    ];
  }
  if (local === 'mtable') {
    const rows = children.filter(one => one.local === 'mtr' || one.local === 'mlabeledtr');
    if (rows.length !== children.length) {
      return [rawOf(element, text)];
    }
    const cells = rows.map(row => elementsOf(row).filter(one => one.local === 'mtd'));
    const columns = Math.max(1, ...cells.map(one => one.length));
    if (rows.some(row => row.local === 'mlabeledtr')) {
      return [rawOf(element, text)];
    }
    const slots: Row[] = [];
    for (const row of cells) {
      for (let column = 0; column < columns; column++) {
        const cell = row[column];
        slots.push(cell ? rowOfNodes(cell.children, text) : []);
      }
    }
    return [box('table', slots, { columns, attributes })];
  }
  if (local === 'semantics') {
    const [first, ...rest] = children;
    if (!first) {
      return [rawOf(element, text)];
    }
    return [
      box('group', [rowOf(first, text)], {
        tag: 'semantics',
        attributes,
        annotations: rest.map(one => text.slice(one.span.start, one.span.end)),
      }),
    ];
  }
  if (GROUPS.has(local)) {
    return [box('group', [rowOfNodes(element.children, text)], { tag: local, attributes })];
  }
  return [rawOf(element, text)];
}

/* an mrow that is a fence: an mo that opens first and an mo that closes last, or one of them alone */
function fenceOf(element: XmlElement, text: string): Box | undefined {
  /* a fold is a group of its own, whatever it holds */
  const attributes = attributesOfElement(element);
  if (attributes['data-adp-fold'] !== undefined) {
    return undefined;
  }
  const children = elementsOf(element);
  if (children.length < 2) {
    return undefined;
  }
  const first = nth(children, 0);
  const last = present(children.at(-1), 'children.at(-1)');
  const opening = first.local === 'mo' && OPENS[textOf(first).trim()] !== undefined;
  const closing = last.local === 'mo' && CLOSES.has(textOf(last).trim());
  if (!opening || !closing) {
    return undefined;
  }
  const inner = element.children.filter(one => one !== first && one !== last);
  return box('fence', [rowOfNodes(inner, text)], {
    open: textOf(first).trim(),
    close: textOf(last).trim(),
    attributes,
  });
}
