/* A sheet written back into its .mml file (etalii.adp spec 121, FR-003, FR-004; contracts/mml-file.md): a card or a
   frame that changed is its row written anew in its place, one that is new is a row added at the end of the sheet's
   table, one that went is its lines taken away. Everything else of the file, the cards that did not change included,
   stays byte for byte as it was. A file of plain MathML, or an empty one, is written as a whole sheet. */
import {
  escaped,
  isRelation,
  rowItemsXml,
  slotXml,
  type Card,
  type Frame,
  type Row,
  type Sheet,
  type Splice,
  applied,
  lineEndOf,
  lineSpanOf,
} from '../../../../libraries/library-math/0.0.1/public';
import { SHEET, type MmlRead } from './read';

const MATHML = 'http://www.w3.org/1998/Math/MathML';

/* the attributes of a row, those that are set */
const attributes = (pairs: ReadonlyArray<[string, string | number | boolean | undefined]>): string =>
  pairs
    .filter(([, value]) => value !== undefined && value !== false)
    .map(([name, value]) => (value === true ? ` ${name}=""` : ` ${name}="${escaped(String(value))}"`))
    .join('');

/** The cells of a step: the left side, and the relation with the right side, so that every reader aligns the steps on
    their relation; a step that is no relation fills both. */
export function stepCells(formula: Row): string {
  const at = formula.findIndex(isRelation);
  if (at < 0) {
    return `<mtd columnspan="2">${slotXml(formula)}</mtd>`;
  }
  const left = formula.slice(0, at);
  const right = formula.slice(at);
  return `<mtd>${slotXml(left)}</mtd><mtd><mrow>${rowItemsXml(right)}</mrow></mtd>`;
}

/** A card as its row of the sheet, its lines indented from an indent, with the step of indentation given. */
export function cardXml(card: Card, indent: string, step = '  ', end = '\n'): string {
  const one = indent + step;
  const two = one + step;
  const three = two + step;
  const steps = card.steps
    .map(
      line =>
        `${three}<mtr${attributes([
          ['data-adp-step', line.id],
          ['data-adp-why', line.why],
        ])}>${stepCells(line.formula)}</mtr>`,
    )
    .join(end);
  return [
    `${indent}<mtr${attributes([
      ['data-adp-card', card.id],
      ['data-adp-x', Math.round(card.x)],
      ['data-adp-y', Math.round(card.y)],
      ['data-adp-label', card.label],
      ['data-adp-numbered', card.numbered],
      ['data-adp-definition', card.definition],
      ['data-adp-in', card.frame],
      ['data-adp-from', card.from],
    ])}>`,
    `${one}<mtd>`,
    `${two}<mtable columnalign="right left" displaystyle="true">`,
    steps,
    `${two}</mtable>`,
    `${one}</mtd>`,
    `${indent}</mtr>`,
  ].join(end);
}

/** A frame as its row of the sheet. */
export const frameXml = (frame: Frame, indent: string): string =>
  `${indent}<mtr${attributes([
    ['data-adp-frame', frame.id],
    ['data-adp-x', Math.round(frame.x)],
    ['data-adp-y', Math.round(frame.y)],
    ['data-adp-width', Math.round(frame.width)],
    ['data-adp-height', Math.round(frame.height)],
    ['data-adp-collapsed', frame.collapsed],
  ])}><mtd><mtext>${escaped(frame.title)}</mtext></mtd></mtr>`;

/** A whole file of a sheet. */
export function sheetXml(sheet: Sheet, end = '\n'): string {
  const rows = [
    ...sheet.frames.map(frame => frameXml(frame, '    ')),
    ...sheet.cards.map(card => cardXml(card, '    ', '  ', end)),
  ];
  return [
    `<math xmlns="${MATHML}" display="block" ${SHEET}="1">`,
    '  <mtable columnalign="left" rowspacing="1em">',
    ...rows,
    '  </mtable>',
    '</math>',
    '',
  ].join(end);
}

const same = (one: unknown, other: unknown): boolean => JSON.stringify(one) === JSON.stringify(other);

/** The text of a file with a sheet written into it, by splices of the rows that changed. */
export function written(read: MmlRead, sheet: Sheet): string {
  const end = lineEndOf(read.text);
  if (read.form !== 'sheet' || !read.end) {
    if (read.form === 'fault') {
      throw new Error('The file is not well-formed XML, so it is changed in its text only.');
    }
    const declaration = /^\s*<\?xml[^>]*\?>\s*/.exec(read.text)?.[0] ?? '';
    return declaration + sheetXml(sheet, end);
  }
  const splices: Splice[] = [];
  const { indent } = read.end;
  const step = indent.length >= 4 ? indent.slice(0, indent.length / 2) : '  ';
  const before = new Map<string, Card | Frame>([
    ...read.sheet.cards.map(card => [card.id, card] as const),
    ...read.sheet.frames.map(frame => [frame.id, frame] as const),
  ]);
  const now = new Set([...sheet.cards.map(card => card.id), ...sheet.frames.map(frame => frame.id)]);
  for (const [id, span] of read.spans) {
    if (!now.has(id)) {
      splices.push({ ...lineSpanOf(read.text, span), text: '' });
    }
  }
  const added: string[] = [];
  const place = (id: string, made: (indent: string) => string, value: Card | Frame): void => {
    const span = read.spans.get(id);
    if (!span) {
      added.push(made(indent) + end);
      return;
    }
    if (same(before.get(id), value)) {
      return;
    }
    splices.push({ ...span, text: made(indentBefore(read.text, span.start)).trimStart() });
  };
  for (const frame of sheet.frames) {
    place(frame.id, at => frameXml(frame, at), frame);
  }
  for (const card of sheet.cards) {
    place(card.id, at => cardXml(card, at, step, end), card);
  }
  if (added.length) {
    splices.push({ start: read.end.at, end: read.end.at, text: added.join('') });
  }
  return applied(read.text, splices);
}

const indentBefore = (text: string, at: number): string => {
  const start = text.lastIndexOf('\n', at - 1) + 1;
  const before = text.slice(start, at);
  return /^[ \t]*$/.test(before) ? before : '';
};
