/* The .omt sheet (etalii.adp spec 122, contracts/file-format.md): one OpenMath object holding the whole canvas, a list
   of cards, each card an attribution of its place, frame, label and marks around the list of its steps, each step an
   attribution of its relation and reason around the object it is. The frames are attributed to the list. Every fact of
   the canvas is said with a symbol of the designer's own dictionary, plicea_sheet1, so any other reader of OpenMath
   still reads a list of formulas.

   A file that holds no canvas, one object or a stream of them as other systems write it, is read as one card for each
   object, placed one below the other; it is written as a sheet the first time it is changed. A sheet's file is changed
   by splices: a card that changed is written again where it is, one that went is taken away with its lines and a new
   one is put at the end of the list, so what was not changed keeps its bytes. */
import type { Card, Frame, Sheet, Step } from '../../../../libraries/library-math/0.0.1/public';
import {
  CD,
  NAME,
  applied,
  attributionOf,
  bare,
  idsOf,
  indentOf,
  indentStepOf,
  isRelation,
  isSymbol,
  lineEndOf,
  lineSpanOf,
  meaningOf,
  oma,
  omattr,
  omDocument,
  omf,
  oms,
  omstr,
  omXml,
  readOpenMath,
  rowOfOm,
  token,
  type Item,
  type Notations,
  type OMS,
  type Om,
  type OmFault,
  type Pair,
  type Row,
  type Span,
  type Splice,
} from '../../../../libraries/library-math/0.0.1/public';
import { present } from '../../../../../core/platform/present';

/* the dictionary of the canvas */
export const SHEET_CD = 'plicea_sheet1';
const fact = (name: string): OMS => oms(SHEET_CD, name);
const LIST = oms('list1', 'list');
const TRUE = oms('logic1', 'true');

export interface SheetRead {
  readonly sheet: Sheet;
  /* the text it was read from */
  readonly text: string;
  /* sheet: the canvas form; objects: objects with no canvas, which are written as a sheet when changed */
  readonly form: 'sheet' | 'objects';
  /* where each card is written, by its id */
  readonly cards: ReadonlyMap<string, Span>;
  /* where the list of cards ends (the start of its closing tag), and where the value of the frames is */
  readonly listClose?: number;
  readonly frames?: Span;
  /* what is wrong with the file */
  readonly faults: readonly OmFault[];
  /* where the file is no XML at all: its text is kept and nothing is shown */
  readonly unreadable?: OmFault;
}

/* ------------------------------------------------------------------------------------------------- reading */

/** The sheet a text of OpenMath holds. */
export function readSheet(text: string, notations: Notations): SheetRead {
  const read = readOpenMath(text);
  const empty = { sheet: { cards: [], frames: [] }, text, form: 'objects' as const, cards: new Map<string, Span>() };
  if (read.fault) {
    const unreadable = { message: read.fault.message, line: read.fault.line, column: read.fault.column };
    return { ...empty, faults: [unreadable], unreadable };
  }
  if (!text.trim() || !read.objects.length) {
    return { ...empty, faults: text.trim() ? read.faults : [] };
  }
  const only = read.objects.length === 1 ? present(read.objects[0], 'read.objects[0]').om : undefined;
  if (only && isCanvas(only)) {
    return { ...readCanvas(only, text, notations), faults: read.faults };
  }
  /* objects with no canvas: one card each */
  const used = new Set(read.objects.flatMap(({ om }) => [...idsOf(om).keys()]));
  const fresh = freshIds(used);
  const cards: Card[] = read.objects.map(({ om }, n) => ({
    id: fresh('c'),
    x: 40,
    y: 40 + n * 120,
    steps: [{ id: fresh('s'), formula: rowOfOm(om, notations) }],
  }));
  return { ...empty, sheet: { cards, frames: [] }, faults: read.faults };
}

/* whether an object is a sheet: a list of cards attributed with their places, or a list attributed with frames */
function isCanvas(om: Om): boolean {
  if (om.kind === 'OMATTR' && om.pairs.some(pair => isSymbol(pair.key, SHEET_CD, 'frames'))) {
    return true;
  }
  const list = bare(om);
  return (
    list.kind === 'OMA' &&
    isSymbol(list.head, 'list1', 'list') &&
    list.args.length > 0 &&
    list.args.every(card => card.kind === 'OMATTR' && card.pairs.some(pair => isSymbol(pair.key, SHEET_CD, 'place')))
  );
}

function readCanvas(om: Om, text: string, notations: Notations): Omit<SheetRead, 'faults'> {
  const list = bare(om) as Extract<Om, { kind: 'OMA' }>;
  const used = new Set(idsOf(om).keys());
  const fresh = freshIds(used);
  const spans = new Map<string, Span>();
  const cards = list.args.map(cardOm => {
    const card = cardOf(cardOm, notations, fresh);
    if (cardOm.span) {
      spans.set(card.id, cardOm.span);
    }
    return card;
  });
  const framesValue = om.kind === 'OMATTR' ? attributionOf(om, SHEET_CD, 'frames') : undefined;
  const frames = framesValue ? framesOf(framesValue) : [];
  const listClose = list.span ? text.lastIndexOf('</', list.span.end - 1) : undefined;
  return {
    sheet: { cards, frames },
    text,
    form: 'sheet',
    cards: spans,
    ...(listClose !== undefined && listClose >= 0 ? { listClose } : {}),
    ...(framesValue?.span ? { frames: framesValue.span } : {}),
  };
}

const textOfOm = (om: Om | undefined): string | undefined => (om?.kind === 'OMSTR' ? om.text : undefined);
const numberOf = (om: Om | undefined): number => {
  if (om?.kind === 'OMF') {
    return Number(om.dec ?? 0) || 0;
  }
  if (om?.kind === 'OMI') {
    return Number(om.text) || 0;
  }
  return 0;
};

function cardOf(om: Om, notations: Notations, fresh: (prefix: string) => string): Card {
  const facts = (name: string): Om | undefined => attributionOf(om, SHEET_CD, name);
  const place = facts('place');
  const [x, y] = place?.kind === 'OMA' ? place.args.map(numberOf) : [40, 40];
  const body = bare(om);
  const stepOms =
    body.kind === 'OMA' && isSymbol(body.head, 'list1', 'list') && body.args.every(isStep) ? body.args : [body];
  const steps = stepOms.map(stepOm => stepOf(stepOm, notations, fresh));
  const label = textOfOm(facts('label'));
  const frame = textOfOm(facts('frame'));
  const from = textOfOm(facts('from'));
  return {
    id: om.id ?? fresh('c'),
    x: Math.round(x ?? 40),
    y: Math.round(y ?? 40),
    steps,
    ...(label ? { label } : {}),
    ...(facts('numbered') ? { numbered: true } : {}),
    ...(facts('definition') ? { definition: true } : {}),
    ...(frame ? { frame } : {}),
    ...(from ? { from } : {}),
  };
}
const isStep = (om: Om): boolean =>
  om.kind === 'OMATTR' &&
  om.pairs.some(pair => isSymbol(pair.key, SHEET_CD, 'step') || isSymbol(pair.key, SHEET_CD, 'relation'));

function stepOf(om: Om, notations: Notations, fresh: (prefix: string) => string): Step {
  if (!isStep(om)) {
    return { id: fresh('s'), formula: rowOfOm(om, notations) };
  }
  const attributed = om as Extract<Om, { kind: 'OMATTR' }>;
  const relation = attributionOf(om, SHEET_CD, 'relation');
  const why = textOfOm(attributionOf(om, SHEET_CD, 'why'));
  /* the step's own facts come off; any other attribution stays with its object */
  const others = attributed.pairs.filter(pair => pair.key.kind !== 'OMS' || pair.key.cd !== SHEET_CD);
  const object = others.length ? omattr(others, attributed.object) : attributed.object;
  const formula: Row = [
    ...(relation?.kind === 'OMS' ? [relationToken(relation, notations)] : []),
    ...rowOfOm(object, notations),
  ];
  return { id: om.id ?? fresh('s'), formula, ...(why ? { why } : {}) };
}

/** The sign a relation of a step is drawn as, carrying its symbol. */
export function relationToken(symbol: OMS, notations: Notations): Item {
  const form = notations.form(symbol);
  const sign = form?.kind === 'infix' ? form.sign : symbol.name;
  return token('mo', sign, { [CD]: symbol.cd, [NAME]: symbol.name });
}

function framesOf(om: Om): Frame[] {
  if (om.kind !== 'OMA' || !isSymbol(om.head, 'list1', 'list')) {
    return [];
  }
  return om.args.flatMap(one => {
    if (one.kind !== 'OMA' || !isSymbol(one.head, SHEET_CD, 'frame')) {
      return [];
    }
    const [id, x, y, width, height, title, collapsed] = one.args;
    const name = textOfOm(id);
    if (!name) {
      return [];
    }
    return [
      {
        id: name,
        x: numberOf(x),
        y: numberOf(y),
        width: numberOf(width),
        height: numberOf(height),
        title: textOfOm(title) ?? '',
        ...(collapsed && isSymbol(collapsed, SHEET_CD, 'collapsed') ? { collapsed: true } : {}),
      },
    ];
  });
}

/* ids not yet used in the file, as c1, s1 */
function freshIds(used: Set<string>): (prefix: string) => string {
  return prefix => {
    let n = 1;
    while (used.has(`${prefix}${n}`)) {
      n++;
    }
    used.add(`${prefix}${n}`);
    return `${prefix}${n}`;
  };
}

/* ------------------------------------------------------------------------------------------------- writing */

/** The object a step's formula means, and the symbol of its relation where it goes on from the step before. */
export function stepMeaning(step: Step, notations: Notations): { om: Om; relation?: OMS } {
  const first = step.formula[0];
  if (first && isRelation(first) && first.kind === 'token') {
    const relation =
      first.attributes[CD] && first.attributes[NAME]
        ? oms(first.attributes[CD], first.attributes[NAME])
        : notations.operator(first.text, 'infix');
    if (relation) {
      return { om: meaningOf(step.formula.slice(1), notations).om, relation };
    }
  }
  return { om: meaningOf(step.formula, notations).om };
}

/* a card's facts and steps as objects, as cardOm and the starters write them */
export interface CardObjects {
  readonly card: Omit<Card, 'steps'>;
  readonly steps: ReadonlyArray<{
    readonly id: string;
    readonly om: Om;
    readonly relation?: OMS;
    readonly why?: string;
  }>;
}
/** A card, given as objects, as the object that keeps it. */
export function cardObject({ card, steps }: CardObjects): Om {
  const pairs: Pair[] = [{ key: fact('place'), value: oma(LIST, omf(card.x), omf(card.y)) }];
  if (card.frame) {
    pairs.push({ key: fact('frame'), value: omstr(card.frame) });
  }
  if (card.label) {
    pairs.push({ key: fact('label'), value: omstr(card.label) });
  }
  if (card.numbered) {
    pairs.push({ key: fact('numbered'), value: TRUE });
  }
  if (card.definition) {
    pairs.push({ key: fact('definition'), value: TRUE });
  }
  if (card.from) {
    pairs.push({ key: fact('from'), value: omstr(card.from) });
  }
  const stepOms = steps.map(({ id, om, relation, why }) => {
    const facts: Pair[] = relation
      ? [{ key: fact('relation'), value: relation }]
      : [{ key: fact('step'), value: omstr('') }];
    if (why) {
      facts.push({ key: fact('why'), value: omstr(why) });
    }
    return { ...omattr(facts, om), id };
  });
  return { ...omattr(pairs, oma(LIST, ...stepOms)), id: card.id };
}
/** A card as the object that keeps it. */
export function cardOm(card: Card, notations: Notations): Om {
  const { steps, ...facts } = card;
  return cardObject({
    card: facts,
    steps: steps.map(step => ({
      id: step.id,
      ...stepMeaning(step, notations),
      ...(step.why ? { why: step.why } : {}),
    })),
  });
}

/** A whole sheet, given as objects, as the text of its file. */
export function sheetObjectsDocument(
  cards: readonly CardObjects[],
  frames: readonly Frame[] = [],
  eol = '\n',
  step = '  ',
): string {
  const om = omattr([{ key: fact('frames'), value: framesValueOm(frames) }], oma(LIST, ...cards.map(cardObject)));
  return omDocument(om, { indent: '', step, eol });
}

const frameOm = (frame: Frame): Om =>
  oma(
    fact('frame'),
    omstr(frame.id),
    omf(frame.x),
    omf(frame.y),
    omf(frame.width),
    omf(frame.height),
    omstr(frame.title),
    ...(frame.collapsed ? [fact('collapsed')] : []),
  );
const framesValueOm = (frames: readonly Frame[]): Om => oma(LIST, ...frames.map(frameOm));

/** A whole sheet as the text of its file. */
export function sheetDocument(sheet: Sheet, notations: Notations, eol = '\n', step = '  '): string {
  const om = omattr(
    [{ key: fact('frames'), value: framesValueOm(sheet.frames) }],
    oma(LIST, ...sheet.cards.map(card => cardOm(card, notations))),
  );
  return omDocument(om, { indent: '', step, eol });
}

/** The text of a sheet's file after a change: splices of what changed into the text it was read from, or the whole
    sheet written where the file held no canvas. */
export function sheetText(read: SheetRead, sheet: Sheet, notations: Notations): string {
  const { text } = read;
  const eol = lineEndOf(text);
  const step = indentStepOf(text);
  if (read.unreadable || read.form !== 'sheet' || read.listClose === undefined) {
    return sheetDocument(sheet, notations, eol, step);
  }
  const before = new Map(read.sheet.cards.map(card => [card.id, card]));
  const now = new Set(sheet.cards.map(card => card.id));
  const splices: Splice[] = [];
  const framesChanged = JSON.stringify(read.sheet.frames) !== JSON.stringify(sheet.frames);
  if (framesChanged) {
    if (!read.frames) {
      return sheetDocument(sheet, notations, eol, step);
    }
    const layout = { indent: indentOf(text, read.frames.start), step, eol };
    splices.push({ ...read.frames, text: omXml(framesValueOm(sheet.frames), layout) });
  }
  for (const [id, span] of read.cards) {
    if (!now.has(id)) {
      splices.push({ ...lineSpanOf(text, span), text: '' });
    }
  }
  const cardIndent = (() => {
    const first = [...read.cards.values()][0];
    return first ? indentOf(text, first.start) : indentOf(text, read.listClose) + step;
  })();
  const added: string[] = [];
  for (const card of sheet.cards) {
    const old = before.get(card.id);
    const span = read.cards.get(card.id);
    if (old && span) {
      if (JSON.stringify(old) !== JSON.stringify(card)) {
        splices.push({
          ...span,
          text: omXml(cardOm(card, notations), { indent: indentOf(text, span.start), step, eol }),
        });
      }
    } else {
      added.push(cardIndent + omXml(cardOm(card, notations), { indent: cardIndent, step, eol }) + eol);
    }
  }
  if (added.length) {
    /* new cards go before the closing tag of the list, on lines of their own */
    const lineStart = text.lastIndexOf('\n', read.listClose - 1) + 1;
    const alone = /^[ \t]*$/.test(text.slice(lineStart, read.listClose));
    splices.push(
      alone
        ? { start: lineStart, end: lineStart, text: added.join('') }
        : { start: read.listClose, end: read.listClose, text: eol + added.join('') + indentOf(text, read.listClose) },
    );
  }
  return splices.length ? applied(text, splices) : text;
}
