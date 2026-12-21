/* A file of MathML (.mml) as the MathML designer reads it (etalii.adp spec 121, FR-003; contracts/mml-file.md): one
   sheet of cards in one math element, the cards and frames as the rows of its first table, each card's steps as the
   rows of the table in it, every fact of the canvas in an attribute data-adp-*, which MathML lets any element carry and
   every other reader of MathML passes over. Each card and frame is read with where it is written, so that a change is a
   splice of its row and the rest of the file stays as it was.

   A file of plain MathML, written by another program, is read as one card of its math: a table at its top is a chain of
   steps, a row each; anything else is one step. It is written in the form of a sheet the first time it is changed. */
import {
  attributeOf,
  elementsOf,
  readXml,
  rowOfNodes,
  type Card,
  type Frame,
  type Item,
  type Sheet,
  type Span,
  type Step,
  type XmlElement,
} from '../../../../libraries/library-math/0.0.1/public';
import { present } from '../../../../../core/platform/present';

export const SHEET = 'data-adp-sheet';
export const ID = /^[A-Za-z][\w-]{0,63}$/;

/* something wrong in the file, where it is written */
export interface MmlFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line: number;
  readonly column: number;
  /* the card, step or frame it is about */
  readonly element?: string;
}

export interface MmlRead {
  readonly text: string;
  /* sheet: written by Plicea; plain: MathML of another program; empty: no math at all; fault: not well-formed */
  readonly form: 'sheet' | 'plain' | 'empty' | 'fault';
  readonly sheet: Sheet;
  /* where each card and frame of a sheet is written: its row */
  readonly spans: ReadonlyMap<string, Span>;
  /* where a new row is written: before the end tag of the sheet's table, at the indent of its rows */
  readonly end?: { readonly at: number; readonly indent: string };
  readonly findings: readonly MmlFinding[];
}

const number = (element: XmlElement, name: string): number | undefined => {
  const value = attributeOf(element, name);
  if (value === undefined) {
    return undefined;
  }
  const read = Number(value);
  return Number.isFinite(read) ? read : undefined;
};
const flag = (element: XmlElement, name: string): boolean => attributeOf(element, name) !== undefined;

/* the formula of a row of a chain: the items of its cells one after the other */
const formulaOf = (row: XmlElement, text: string): Item[] =>
  elementsOf(row)
    .filter(cell => cell.local === 'mtd')
    .flatMap(cell => rowOfNodes(cell.children, text));

/** A file of MathML read as a sheet, with what is wrong in it. */
export function readMml(text: string): MmlRead {
  const read = readXml(text);
  const findings: MmlFinding[] = [];
  if (read.fault) {
    return {
      text,
      form: text.trim() ? 'fault' : 'empty',
      sheet: { cards: [], frames: [] },
      spans: new Map(),
      findings: text.trim()
        ? [
            {
              severity: 'error',
              message: `The file is not well-formed XML: ${read.fault.message}.`,
              line: read.fault.line,
              column: read.fault.column,
            },
          ]
        : [],
    };
  }
  const root = present(read.root, 'read.root');
  if (root.local !== 'math') {
    findings.push({
      severity: 'error',
      message: `The root element is ${root.name}, where MathML has math.`,
      line: root.line,
      column: root.column,
    });
    return { text, form: 'empty', sheet: { cards: [], frames: [] }, spans: new Map(), findings };
  }
  if (root.namespace !== 'http://www.w3.org/1998/Math/MathML') {
    findings.push({
      severity: 'warning',
      message:
        'The math element is not in the namespace of MathML (xmlns="http://www.w3.org/1998/Math/MathML"), so a browser may not draw it.',
      line: root.line,
      column: root.column,
    });
  }
  if (!flag(root, SHEET)) {
    return plainOf(root, text, findings);
  }

  const table = elementsOf(root).find(one => one.local === 'mtable');
  if (!table) {
    return { text, form: 'sheet', sheet: { cards: [], frames: [] }, spans: new Map(), findings };
  }
  const cards: Card[] = [];
  const frames: Frame[] = [];
  const spans = new Map<string, Span>();
  const seen = new Set<string>();
  const idOf = (element: XmlElement, name: string, letter: string, index: number): string => {
    const written = attributeOf(element, name);
    let id = written && ID.test(written) ? written : `${letter}${index}`;
    if (written && !ID.test(written)) {
      findings.push({
        severity: 'error',
        message: `The id "${written}" is no XML name: it starts with a letter and holds letters, digits, _ and -.`,
        line: element.line,
        column: element.column,
      });
    }
    if (seen.has(id)) {
      findings.push({
        severity: 'error',
        message: `The id ${id} is given twice; ids on a sheet are unique.`,
        line: element.line,
        column: element.column,
        element: id,
      });
      id = `${id}-${index}`;
    }
    seen.add(id);
    return id;
  };
  elementsOf(table).forEach((row, index) => {
    if (row.local !== 'mtr') {
      return;
    }
    if (flag(row, 'data-adp-frame')) {
      const id = idOf(row, 'data-adp-frame', 'f', index);
      const title = row.children.length ? textOfCells(row) : '';
      frames.push({
        id,
        x: number(row, 'data-adp-x') ?? 0,
        y: number(row, 'data-adp-y') ?? 0,
        width: number(row, 'data-adp-width') ?? 400,
        height: number(row, 'data-adp-height') ?? 300,
        title,
        ...(flag(row, 'data-adp-collapsed') ? { collapsed: true } : {}),
      });
      spans.set(id, row.span);
      return;
    }
    if (!flag(row, 'data-adp-card')) {
      findings.push({
        severity: 'warning',
        message: 'A row of the sheet is no card (data-adp-card): it is read as one.',
        line: row.line,
        column: row.column,
      });
    }
    const id = idOf(row, 'data-adp-card', 'c', index);
    const x = number(row, 'data-adp-x');
    const y = number(row, 'data-adp-y');
    if (x === undefined || y === undefined) {
      findings.push({
        severity: 'warning',
        message: `The card ${id} has no place (data-adp-x, data-adp-y): it is put at the left.`,
        line: row.line,
        column: row.column,
        element: id,
      });
    }
    const chain = elementsOf(row)
      .filter(one => one.local === 'mtd')
      .flatMap(cell => elementsOf(cell))
      .find(one => one.local === 'mtable');
    const steps: Step[] = [];
    if (chain) {
      elementsOf(chain).forEach((stepRow, n) => {
        if (stepRow.local !== 'mtr') {
          return;
        }
        const step = idOf(stepRow, 'data-adp-step', `s${index}-`, n);
        const why = attributeOf(stepRow, 'data-adp-why');
        steps.push({ id: step, formula: formulaOf(stepRow, text), ...(why ? { why } : {}) });
      });
    } else {
      const formula = elementsOf(row)
        .filter(cell => cell.local === 'mtd')
        .flatMap(cell => rowOfNodes(cell.children, text));
      steps.push({ id: `${id}-s`, formula });
    }
    if (!steps.length) {
      steps.push({ id: `${id}-s`, formula: [] });
    }
    const label = attributeOf(row, 'data-adp-label');
    const inFrame = attributeOf(row, 'data-adp-in');
    const from = attributeOf(row, 'data-adp-from');
    cards.push({
      id,
      x: x ?? 0,
      y: y ?? index * 80,
      steps,
      ...(label ? { label } : {}),
      ...(flag(row, 'data-adp-numbered') ? { numbered: true } : {}),
      ...(flag(row, 'data-adp-definition') ? { definition: true } : {}),
      ...(inFrame ? { frame: inFrame } : {}),
      ...(from ? { from } : {}),
    });
    spans.set(id, row.span);
  });
  const sheet = { cards, frames };
  findings.push(...referencesOf(sheet, table));
  const close = table.close ?? table.span;
  const last = elementsOf(table).at(-1);
  const indent = last ? indentBefore(text, last.span.start) : indentBefore(text, table.span.start) + '  ';
  return { text, form: 'sheet', sheet, spans, end: { at: lineStartOf(text, close.start), indent }, findings };
}

/* the title of a frame: the text of its cells */
const textOfCells = (row: XmlElement): string => {
  const all = (node: XmlElement): string =>
    node.children.map(child => (child.kind === 'text' ? child.text : all(child))).join('');
  return all(row).trim();
};

/* the white space before an element on its line */
const indentBefore = (text: string, at: number): string => {
  const start = text.lastIndexOf('\n', at - 1) + 1;
  const before = text.slice(start, at);
  return /^[ \t]*$/.test(before) ? before : '';
};
/* where a new line goes before an end tag: at the start of its line where it stands alone there */
const lineStartOf = (text: string, at: number): number => {
  const start = text.lastIndexOf('\n', at - 1) + 1;
  return /^[ \t]*$/.test(text.slice(start, at)) ? start : at;
};

/* a branch or a frame that names what is not on the sheet */
function referencesOf(sheet: Sheet, table: XmlElement): MmlFinding[] {
  const steps = new Set(sheet.cards.flatMap(card => card.steps.map(step => step.id)));
  const frames = new Set(sheet.frames.map(frame => frame.id));
  const found: MmlFinding[] = [];
  const rowOf = (id: string): XmlElement | undefined =>
    elementsOf(table).find(row => attributeOf(row, 'data-adp-card') === id);
  for (const card of sheet.cards) {
    const row = rowOf(card.id);
    const at = { line: row?.line ?? 1, column: row?.column ?? 1, element: card.id };
    if (card.from && !steps.has(card.from)) {
      found.push({
        severity: 'warning',
        message: `The card ${card.id} branches from the step ${card.from}, which is not on the sheet.`,
        ...at,
      });
    }
    if (card.frame && !frames.has(card.frame)) {
      found.push({
        severity: 'warning',
        message: `The card ${card.id} is in the frame ${card.frame}, which is not on the sheet.`,
        ...at,
      });
    }
  }
  return found;
}

/* plain MathML: one card, its steps the rows of a table at its top */
function plainOf(root: XmlElement, text: string, findings: MmlFinding[]): MmlRead {
  const children = elementsOf(root);
  const top = children.length === 1 ? present(children[0], 'children[0]') : undefined;
  const table =
    top?.local === 'mtable'
      ? top
      : top?.local === 'mrow' &&
          elementsOf(top).length === 1 &&
          present(elementsOf(top)[0], 'elementsOf(top)[0]').local === 'mtable'
        ? elementsOf(top)[0]
        : undefined;
  const steps: Step[] = table
    ? elementsOf(table)
        .filter(row => row.local === 'mtr')
        .map((row, n) => ({ id: `s${n + 1}`, formula: formulaOf(row, text) }))
    : [{ id: 's1', formula: rowOfNodes(root.children, text) }];
  return {
    text,
    form: 'plain',
    sheet: {
      cards: [{ id: 'c1', x: 40, y: 40, steps: steps.length ? steps : [{ id: 's1', formula: [] }] }],
      frames: [],
    },
    spans: new Map(),
    findings,
  };
}
