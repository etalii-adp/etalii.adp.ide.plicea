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
import { placed, safeAttributes, type Marks, GROUP_TAGS, TAGS, ELEMENTS } from './formula';

/* an element of MathML or HTML, made with its attributes and children */
export const el = (tag: string, props: Record<string, unknown>, ...children: ComponentChildren[]): VNode =>
  h(tag, props, ...children) as VNode;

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
