/* A formula drawn by the browser's own MathML (MathML Core, etalii.adp spec 121, research R1): every item of the edit
   tree becomes the element it is written as, and carries where it is, its row (data-r, the key of the path to it) and
   its place in that row (data-i), so that the caret and the selection are measured from what the browser laid out
   (formula.ts) and a click is turned into a caret. An empty slot shows a dotted square (data-empty). A fold shows its
   name. What the edit tree keeps as written (Raw) is drawn from its markup, read and rebuilt element by element, with
   only the elements and attributes of MathML: nothing in a file runs or loads anything. */
import { h, type ComponentChildren, type VNode } from 'preact';
import { APPLY, PLACEHOLDER, tableRows, type Item, type Row } from '../items-of';
import { pathKey, type Path } from '../formula';
import { FOLD } from '../sheet';
import { readXml, type XmlNode } from '../xml';
import { present } from '../../../../../core/platform/present';

/* what the drawing marks besides the formula itself */
export interface Marks {
  /* the folds drawn open, by name; the others show their name */
  readonly open?: ReadonlySet<string>;
  /* the items to mark, by the key of their row and their place: as a definition, a use or a problem */
  readonly marked?: ReadonlyMap<string, string>;
}

/* an element of MathML or HTML, made with its attributes and children */
export const el = (tag: string, props: Record<string, unknown>, ...children: ComponentChildren[]): VNode =>
  h(tag, props, ...children) as VNode;

const placeKey = (path: Path, at: number): string => `${pathKey(path)}#${at}`;
/** The key a place of an item is marked by. */
export const markKey = placeKey;

/* the attributes of an item that place it */
const placed = (path: Path, at: number, marks: Marks, more: Record<string, string> = {}): Record<string, string> => {
  const mark = marks.marked?.get(placeKey(path, at));
  return {
    'data-r': pathKey(path),
    'data-i': String(at),
    ...more,
    ...(mark ? { class: ((more.class ?? '') + ' ' + mark).trim() } : {}),
  };
};

/* a row as the children of the element that holds it; an empty one is the square of an empty slot */
function rowNodes(row: Row, path: Path, marks: Marks): VNode[] {
  if (!row.length) {
    return [
      el('mi', { class: 'mm-empty', 'data-r': pathKey(path), 'data-empty': '', mathvariant: 'normal' }, PLACEHOLDER),
    ];
  }
  return row.map((item, at) => itemNode(item, path, at, marks));
}
/* a slot that takes one element: its row in an mrow */
const slotNode = (row: Row, path: Path, marks: Marks): VNode => el('mrow', {}, rowNodes(row, path, marks));

/** One item of a row as its element. */
export function itemNode(item: Item, path: Path, at: number, marks: Marks): VNode {
  const inside = (slot: number): Path => [...path, [at, slot]];
  if (item.kind === 'raw') {
    return el('mrow', placed(path, at, marks, { class: 'mm-raw' }), rawNodes(item.xml));
  }
  if (item.kind === 'token') {
    const own = el(item.tag, { ...safeAttributes(item.attributes) }, item.text);
    if (item.fn) {
      return el('mrow', placed(path, at, marks), [own, el('mo', {}, APPLY)]);
    }
    return el(item.tag, { ...safeAttributes(item.attributes), ...placed(path, at, marks) }, item.text);
  }
  const attributes = { ...safeAttributes(item.attributes), ...placed(path, at, marks) };
  const slots = item.slots;
  switch (item.shape) {
    case 'fence':
      return el('mrow', { ...safeAttributes(item.attributes), ...placed(path, at, marks, { class: 'mm-fence' }) }, [
        item.open ? el('mo', { fence: 'true' }, item.open) : null,
        ...rowNodes(slots[0] ?? [], inside(0), marks),
        item.close ? el('mo', { fence: 'true' }, item.close) : null,
      ]);
    case 'table':
      return el(
        'mtable',
        attributes,
        tableRows(item).map((cells, r) =>
          el(
            'mtr',
            {},
            cells.map((cell, c) => el('mtd', {}, rowNodes(cell, inside(r * (item.columns ?? 1) + c), marks))),
          ),
        ),
      );
    case 'group': {
      const name = item.attributes[FOLD];
      if (name && !marks.open?.has(name)) {
        return el(
          'mi',
          { ...placed(path, at, marks, { class: 'mm-fold', 'data-fold': name }), mathvariant: 'normal' },
          name,
        );
      }
      const tag = item.tag && GROUP_TAGS.has(item.tag) && item.tag !== 'semantics' ? item.tag : 'mrow';
      return el(
        tag,
        { ...attributes, ...(name ? { class: 'mm-folded', 'data-fold': name } : {}) },
        rowNodes(slots[0] ?? [], inside(0), marks),
      );
    }
    case 'sqrt':
      return el('msqrt', attributes, rowNodes(slots[0] ?? [], inside(0), marks));
    default:
      return el(
        present(TAGS[item.shape], 'TAGS[item.shape]'),
        attributes,
        slots.map((slot, s) => slotNode(slot, inside(s), marks)),
      );
  }
}
const TAGS: Readonly<Record<string, string>> = {
  frac: 'mfrac',
  root: 'mroot',
  sup: 'msup',
  sub: 'msub',
  subsup: 'msubsup',
  under: 'munder',
  over: 'mover',
  underover: 'munderover',
};
const GROUP_TAGS = new Set(['mrow', 'mstyle', 'mpadded', 'mphantom', 'menclose', 'merror']);

/* the elements of MathML Core and the few of MathML 3 that browsers draw; nothing else of a file is drawn */
const ELEMENTS = new Set([
  'math',
  'mi',
  'mn',
  'mo',
  'mtext',
  'ms',
  'mspace',
  'mrow',
  'mfrac',
  'msqrt',
  'mroot',
  'msup',
  'msub',
  'msubsup',
  'munder',
  'mover',
  'munderover',
  'mmultiscripts',
  'mprescripts',
  'none',
  'mtable',
  'mtr',
  'mtd',
  'mstyle',
  'mpadded',
  'mphantom',
  'menclose',
  'merror',
  'semantics',
  'annotation',
  'maction',
  'mlabeledtr',
  'mfenced',
]);
/* the attributes that only say how something looks */
const ATTRIBUTES =
  /^(mathvariant|mathsize|mathcolor|mathbackground|displaystyle|scriptlevel|fence|separator|stretchy|symmetric|largeop|movablelimits|accent|accentunder|lspace|rspace|minsize|maxsize|linethickness|width|height|depth|voffset|columnalign|rowalign|columnspan|rowspan|columnspacing|rowspacing|columnlines|rowlines|frame|notation|open|close|separators|form|dir|display)$/;
/** The attributes of an item that may be drawn: those that say how it looks, never a handler, a link or a style. */
export const safeAttributes = (attributes: Readonly<Record<string, string>>): Record<string, string> =>
  Object.fromEntries(Object.entries(attributes).filter(([name]) => ATTRIBUTES.test(name)));

/** Markup kept as written, drawn as the elements of MathML it holds. */
export function rawNodes(xml: string): Array<VNode | string> {
  const read = readXml(`<mrow xmlns="http://www.w3.org/1998/Math/MathML">${xml}</mrow>`);
  if (!read.root) {
    return [el('mtext', { class: 'mm-bad' }, xml)];
  }
  const node = (one: XmlNode): VNode | string | null => {
    if (one.kind === 'text') {
      return one.text.trim() ? one.text : null;
    }
    if (!ELEMENTS.has(one.local) || one.local === 'annotation') {
      return null;
    }
    const attributes = safeAttributes(
      Object.fromEntries(one.attributes.map(attribute => [attribute.name, attribute.value])),
    );
    const tag =
      one.local === 'mfenced' || one.local === 'mlabeledtr' || one.local === 'maction' || one.local === 'math'
        ? 'mrow'
        : one.local;
    return el(
      tag,
      attributes,
      one.children.map(node).filter((made): made is VNode | string => made !== null),
    );
  };
  return read.root.children.map(node).filter((made): made is VNode | string => made !== null);
}

export interface FormulaProps {
  readonly row: Row;
  /* the items of the top row to draw: a part of it, as a side of a step aligned on its relation */
  readonly from?: number;
  readonly to?: number;
  readonly marks?: Marks;
  readonly display?: boolean | undefined;
  readonly class?: string;
}
/** A formula, or a part of its top row, as one math element. */
export const Formula = ({ row, from = 0, to = row.length, marks = {}, display, class: named }: FormulaProps): VNode => {
  const items = row.slice(from, to).map((item, n) => itemNode(item, [], from + n, marks));
  return el(
    'math',
    { class: 'mm-math' + (named ? ' ' + named : ''), ...(display ? { display: 'block' } : {}) },
    items.length || from > 0 ? el('mrow', {}, items) : rowNodes([], [], marks),
  );
};
