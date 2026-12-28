/* A formula as the math designers edit it (etalii.adp spec 121, R2, FR-061): a row of items, each a token (an
   identifier, a number, an operator, a text), a box with slots (a fraction, a root, scripts, a fence, a table, a group),
   or markup the editor does not edit, kept as it was written. Every slot is a row of its own, so that a caret always
   stands in a row, between two of its items, and every command of the keyboard (keys.ts) is a small change of rows.

   A formula is read from MathML presentation markup (an element of xml.ts) and written as it: an mrow without
   attributes is the row it holds, an mrow that opens and closes with a fence is a fence, an mi followed by the
   invisible function application (U+2061) is a function's name, and an empty mrow is an empty slot (a placeholder). */
import { APPLY, type Attributes, type Box, type Item, type Row, TAGS, type Token, tableRows } from './items-of';
import { escaped } from './xml';
import { nth, present } from '../../../../core/platform/present';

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
    return itemXml(nth(row, 0));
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
  one.length === other.length &&
  one.every((step, at) => step[0] === nth(other, at)[0] && step[1] === nth(other, at)[1]);

/** A path as text, as the drawing names a row by it. */
export const pathKey = (path: Path): string => path.map(([item, slot]) => `${item}.${slot}`).join('/');
/** The path a text names. */
export const pathOfKey = (key: string): Path =>
  key
    ? key.split('/').map(step => {
        const [item, slot] = step.split('.');
        return [Number(item), Number(slot)];
      })
    : [];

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
export const RELATIONS: ReadonlySet<string> = new Set([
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
export const LARGE_SIGNS: ReadonlySet<string> = new Set(['∑', '∏', '∐', '⋃', '⋂', '⋀', '⋁', '∫', '∬', '∭', '∮']);
/* the text of the one token in the first slot of a box, where that is all it holds */
const signIn = (box: Box): string | undefined => {
  const [sign, ...more] = box.slots[0] ?? [];
  return sign?.kind === 'token' && !more.length ? sign.text : undefined;
};
/** Whether an item is a large operator with its limits: a sum, a product, an integral. */
export const isLarge = (item: Item | undefined): boolean =>
  item?.kind === 'box' &&
  (item.shape === 'underover' || item.shape === 'subsup' || item.shape === 'under' || item.shape === 'sub') &&
  LARGE_SIGNS.has(signIn(item) ?? '');
/** Whether an item is a limit, lim with what goes under it. */
export const isLimit = (item: Item | undefined): boolean =>
  item?.kind === 'box' && item.shape === 'under' && signIn(item) === 'lim';
