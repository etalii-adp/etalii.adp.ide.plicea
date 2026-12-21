/* A formula as the math designers edit it (etalii.adp spec 121, R2, FR-061): a row of items, each a token (an
   identifier, a number, an operator, a text), a box with slots (a fraction, a root, scripts, a fence, a table, a group),
   or markup the editor does not edit, kept as it was written. Every slot is a row of its own, so that a caret always
   stands in a row, between two of its items, and every command of the keyboard (keys.ts) is a small change of rows.

   A formula is read from MathML presentation markup (an element of xml.ts) and written as it: an mrow without
   attributes is the row it holds, an mrow that opens and closes with a fence is a fence, an mi followed by the
   invisible function application (U+2061) is a function's name, and an empty mrow is an empty slot (a placeholder). */
import { escaped, type XmlElement, type XmlNode, elementsOf, textOf } from './xml';
import { present } from '../../../../core/platform/present';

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
const TAGS: Readonly<Record<Exclude<Shape, 'fence' | 'table' | 'group'>, string>> = {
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
  const first = children[0];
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

/* --------------------------------------------------------------------------------------------- writing MathML */

const attributesText = (attributes: Attributes): string =>
  Object.entries(attributes)
    .map(([name, value]) => ` ${name}="${escaped(value)}"`)
    .join('');

/** An item as MathML. */
export function itemXml(item: Item): string {
  if (item.kind === 'raw') {
    return item.xml;
  }
  if (item.kind === 'token') {
    const written =
      item.tag === 'mspace' && !item.text
        ? `<mspace${attributesText(item.attributes)}/>`
        : `<${item.tag}${attributesText(item.attributes)}>${escaped(item.text)}</${item.tag}>`;
    return item.fn ? `${written}<mo>${APPLY}</mo>` : written;
  }
  switch (item.shape) {
    case 'fence':
      return (
        `<mrow${attributesText(item.attributes)}>` +
        (item.open ? `<mo>${escaped(item.open)}</mo>` : '') +
        rowItemsXml(item.slots[0] ?? []) +
        (item.close ? `<mo>${escaped(item.close)}</mo>` : '') +
        '</mrow>'
      );
    case 'table': {
      const rows = tableRows(item)
        .map(cells => '<mtr>' + cells.map(cell => `<mtd>${rowItemsXml(cell)}</mtd>`).join('') + '</mtr>')
        .join('');
      return `<mtable${attributesText(item.attributes)}>${rows}</mtable>`;
    }
    case 'group': {
      const tag = item.tag ?? 'mrow';
      const inner = rowItemsXml(item.slots[0] ?? []);
      if (tag === 'semantics') {
        return `<semantics${attributesText(item.attributes)}>${slotXml(item.slots[0] ?? [])}${(item.annotations ?? []).join('')}</semantics>`;
      }
      return `<${tag}${attributesText(item.attributes)}>${inner}</${tag}>`;
    }
    case 'sqrt':
      return `<msqrt${attributesText(item.attributes)}>${rowItemsXml(item.slots[0] ?? [])}</msqrt>`;
    default: {
      const tag = TAGS[item.shape];
      return `<${tag}${attributesText(item.attributes)}>${item.slots.map(slotXml).join('')}</${tag}>`;
    }
  }
}
/** The items of a row as MathML, one after the other. */
export const rowItemsXml = (row: Row): string => row.map(itemXml).join('');
/** A row as one element of MathML, for a slot that takes one: the item where it is one, else an mrow. */
export function slotXml(row: Row): string {
  if (row.length === 1 && !(row[0]?.kind === 'token' && row[0].fn)) {
    return itemXml(row[0]);
  }
  return row.length ? `<mrow>${rowItemsXml(row)}</mrow>` : '<mrow/>';
}

/* --------------------------------------------------------------------------------------------- paths and rows */

/* a step from a row into a slot: the item at an index, and its slot */
export type PathStep = readonly [item: number, slot: number];
/* the way from the root row to a row */
export type Path = readonly PathStep[];

/** The row at a path, or none where the path leads nowhere. */
export function rowAt(root: Row, path: Path): Row | undefined {
  let row: Row | undefined = root;
  for (const [item, slot] of path) {
    const found: Item | undefined = row?.[item];
    if (found?.kind !== 'box') {
      return undefined;
    }
    row = found.slots[slot];
  }
  return row;
}

/** The root with the row at a path made anew. */
export function withRowAt(root: Row, path: Path, make: (row: Row) => Row): Row {
  if (!path.length) {
    return make(root);
  }
  const [[item, slot], ...rest] = path as [PathStep, ...PathStep[]];
  const found = root[item];
  if (found?.kind !== 'box') {
    return root;
  }
  const slots = found.slots.map((one, at) => (at === slot ? withRowAt(one, rest, make) : one));
  return root.map((one, at) => (at === item ? { ...found, slots } : one));
}

/** The item a path leads into last: the box whose slot holds the row, with the step, or none at the root. */
export function boxOf(root: Row, path: Path): { box: Box; step: PathStep; parent: Path } | undefined {
  if (!path.length) {
    return undefined;
  }
  const parent = path.slice(0, -1);
  const step = present(path.at(-1), 'path.at(-1)');
  const item = rowAt(root, parent)?.[step[0]];
  return item?.kind === 'box' ? { box: item, step, parent } : undefined;
}

/** Whether two paths are one. */
export const samePath = (one: Path, other: Path): boolean =>
  one.length === other.length && one.every((step, at) => step[0] === other[at][0] && step[1] === other[at][1]);

/** A path as text, as the drawing names a row by it. */
export const pathKey = (path: Path): string => path.map(([item, slot]) => `${item}.${slot}`).join('/');
/** The path a text names. */
export const pathOfKey = (key: string): Path =>
  key ? key.split('/').map(step => step.split('.').map(Number) as unknown as PathStep) : [];

/** Every empty slot of a formula, in reading order. */
export function emptySlots(root: Row, path: Path = []): Path[] {
  const found: Path[] = [];
  root.forEach((item, at) => {
    if (item.kind !== 'box') {
      return;
    }
    item.slots.forEach((slot, s) => {
      const inner: Path = [...path, [at, s]];
      if (!slot.length) {
        found.push(inner);
      } else {
        found.push(...emptySlots(slot, inner));
      }
    });
  });
  return found;
}

/** Whether a row holds no item at all, deep down. */
export const isEmpty = (row: Row): boolean => !row.length;

/** The relation signs a step is aligned on. */
export const RELATIONS = new Set([
  '=',
  '<',
  '>',
  '≤',
  '≥',
  '≠',
  '≈',
  '≡',
  '≅',
  '∼',
  '≃',
  '∝',
  '⇒',
  '⇔',
  '⟹',
  '⟺',
  '→',
  '↦',
  '∈',
  '∉',
  '⊂',
  '⊆',
  '≔',
  '≝',
  '⩽',
  '⩾',
  '≪',
  '≫',
]);
/** Whether an item is a relation sign. */
export const isRelation = (item: Item | undefined): boolean =>
  item?.kind === 'token' && item.tag === 'mo' && RELATIONS.has(item.text);

/** Where the first relation of a row is, or -1. */
export const relationAt = (row: Row): number => row.findIndex(isRelation);

/** The plain text of a row, as an index or a name reads it. */
export function plainOf(row: Row): string {
  return row
    .map(item => {
      if (item.kind === 'token') {
        return item.text;
      }
      if (item.kind === 'raw') {
        return '…';
      }
      return item.slots.map(plainOf).join(' ');
    })
    .join('');
}

/** Every token of a row and of all within it, with the path of its row and its place there. */
export function tokensOf(root: Row, path: Path = []): Array<{ token: Token; path: Path; at: number }> {
  const found: Array<{ token: Token; path: Path; at: number }> = [];
  root.forEach((item, at) => {
    if (item.kind === 'token') {
      found.push({ token: item, path, at });
    }
    if (item.kind === 'box') {
      item.slots.forEach((slot, s) => found.push(...tokensOf(slot, [...path, [at, s]])));
    }
  });
  return found;
}

/* the signs of the large operators */
export const LARGE_SIGNS = new Set(['∑', '∏', '∐', '⋃', '⋂', '⋀', '⋁', '∫', '∬', '∭', '∮']);
/** Whether an item is a large operator with its limits: a sum, a product, an integral. */
export const isLarge = (item: Item | undefined): boolean =>
  item?.kind === 'box' &&
  (item.shape === 'underover' || item.shape === 'subsup' || item.shape === 'under' || item.shape === 'sub') &&
  item.slots[0]?.length === 1 &&
  item.slots[0][0].kind === 'token' &&
  LARGE_SIGNS.has(item.slots[0][0].text);
/** Whether an item is a limit, lim with what goes under it. */
export const isLimit = (item: Item | undefined): boolean =>
  item?.kind === 'box' &&
  item.shape === 'under' &&
  item.slots[0]?.length === 1 &&
  item.slots[0][0].kind === 'token' &&
  item.slots[0][0].text === 'lim';
