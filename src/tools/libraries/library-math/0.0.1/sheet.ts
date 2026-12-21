/* A sheet of mathematics as both math designers keep it, whatever their file (etalii.adp spec 121, FR-025 to FR-034,
   FR-050, FR-051, FR-064): formula cards placed freely on an infinite canvas, each a derivation chain of steps that are
   aligned on their relation sign and may carry a justification; a card may branch from a step of another; cards may be
   labelled, numbered in reading order, marked as definitions and gathered in titled frames; a sub-term may be folded
   under a name. Definitions and their uses are not kept: they are found in the formulas.

   Every change here is pure: a sheet in, a sheet out, with what it made. Each math tool reads its file into a sheet and
   writes the changes back (the MathML designer by splices of the card rows of its .mml file). */
import { newShortGuidBeside } from '../../../../core/platform/ids';
import {
  box,
  isRelation,
  rowAt,
  token,
  tokensOf,
  withRowAt,
  type Box,
  type Item,
  type Path,
  type Row,
} from './formula';

export interface Step {
  readonly id: string;
  readonly formula: Row;
  /* the justification, in words; a label of another card in it, as (1) or a name, is a link to that card */
  readonly why?: string;
}
export interface Card {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly steps: readonly Step[];
  /* a label given by hand */
  readonly label?: string;
  /* numbered in reading order where it has no label of its own */
  readonly numbered?: boolean;
  /* every step of it defines the name on its left */
  readonly definition?: boolean;
  /* the frame it is in */
  readonly frame?: string;
  /* the step of another card it branches from */
  readonly from?: string;
}
export interface Frame {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly title: string;
  readonly collapsed?: boolean;
}
export interface Sheet {
  readonly cards: readonly Card[];
  readonly frames: readonly Frame[];
}
export interface Point {
  readonly x: number;
  readonly y: number;
}

export const EMPTY_SHEET: Sheet = { cards: [], frames: [] };

/* the ids made for what is added: a letter for what it is (an id of XML starts with a letter) and a ShortGuid */
const taken = (sheet: Sheet): string[] => [
  ...sheet.cards.flatMap(card => [card.id, ...card.steps.map(step => step.id)]),
  ...sheet.frames.map(frame => frame.id),
];
const newId = (sheet: Sheet, letter: 'c' | 's' | 'f', also: readonly string[] = []): string =>
  letter + newShortGuidBeside([...taken(sheet), ...also].flatMap(id => (id.startsWith(letter) ? [id.slice(1)] : [])));

/* ------------------------------------------------------------------------------------------------- finding */

/** A card by its id. */
export const cardOf = (sheet: Sheet, id: string): Card | undefined => sheet.cards.find(card => card.id === id);
/** The card a step is in, with the step and its place. */
export function stepOf(sheet: Sheet, id: string): { card: Card; step: Step; at: number } | undefined {
  for (const card of sheet.cards) {
    const at = card.steps.findIndex(step => step.id === id);
    if (at >= 0) {
      return { card, step: card.steps[at]!, at };
    }
  }
  return undefined;
}

/** The cards in reading order: by rows from the top, each row from the left. */
export function readingOrder(sheet: Sheet): Card[] {
  return [...sheet.cards].sort((a, b) => (Math.abs(a.y - b.y) > 24 ? a.y - b.y : a.x - b.x));
}

/** The label each card shows: its own, else its number in reading order where it is numbered (FR-051). */
export function labelsOf(sheet: Sheet): Map<string, string> {
  const labels = new Map<string, string>();
  let number = 0;
  for (const card of readingOrder(sheet)) {
    if (card.label) {
      labels.set(card.id, card.label);
    } else if (card.numbered) {
      labels.set(card.id, `(${++number})`);
    }
  }
  return labels;
}

/** The card a label names, as a justification writes it: (2), or a label given by hand. */
export function cardLabelled(sheet: Sheet, label: string): Card | undefined {
  const labels = labelsOf(sheet);
  const wanted = label.trim();
  for (const [id, shown] of labels) {
    if (shown === wanted || shown === `(${wanted})`) {
      return cardOf(sheet, id);
    }
  }
  return undefined;
}

/** The parts of a justification: words, and the labels in it that name a card. */
export function whyParts(sheet: Sheet, why: string): Array<{ text: string } | { text: string; card: string }> {
  const labels = [...labelsOf(sheet)].sort((a, b) => b[1].length - a[1].length);
  const parts: Array<{ text: string } | { text: string; card: string }> = [];
  let rest = why;
  while (rest) {
    let found: { at: number; label: string; card: string } | undefined;
    for (const [card, label] of labels) {
      const at = rest.indexOf(label);
      if (at >= 0 && (!found || at < found.at)) {
        found = { at, label, card };
      }
    }
    if (!found) {
      parts.push({ text: rest });
      break;
    }
    if (found.at) {
      parts.push({ text: rest.slice(0, found.at) });
    }
    parts.push({ text: found.label, card: found.card });
    rest = rest.slice(found.at + found.label.length);
  }
  return parts;
}

/* The name a step defines: a single identifier (with its scripts) before ≔ or ≝ anywhere, before = in a card of
   definitions, and before = in the first step of a card that is no branch; a later step name = … of a chain is a result of the
   derivation, not a definition. */
function definedBy(step: Step, always: boolean, first = true): string | undefined {
  const row = step.formula;
  const at = row.findIndex(isRelation);
  const relation = row[at];
  if (at !== 1 || relation?.kind !== 'token') {
    return undefined;
  }
  const assigns = relation.text === '≔' || relation.text === '≝';
  if (!always && !assigns && !(first && relation.text === '=')) {
    return undefined;
  }
  return nameOf(row[0]!);
}
/** The name an item is, as definitions and uses are matched: an identifier, with its subscript. */
export function nameOf(item: Item): string | undefined {
  if (item.kind === 'token' && item.tag === 'mi' && !item.fn) {
    return item.text;
  }
  if (item.kind === 'box' && item.shape === 'sub') {
    const base = item.slots[0]!;
    const script = item.slots[1]!;
    if (base.length === 1 && base[0]!.kind === 'token' && base[0]!.tag === 'mi') {
      return `${base[0]!.text}_${script.map(one => (one.kind === 'token' ? one.text : '…')).join('')}`;
    }
  }
  return undefined;
}

export interface Place {
  readonly card: string;
  readonly step: string;
  /* the row of the name's item and its place there */
  readonly path: Path;
  readonly at: number;
}
/** The names the sheet defines, each with the steps that define it (two are a finding, FR-040). */
export function definitionsOf(sheet: Sheet): Map<string, Place[]> {
  const found = new Map<string, Place[]>();
  for (const card of sheet.cards) {
    for (const [at, step] of card.steps.entries()) {
      const name = definedBy(step, !!card.definition, at === 0 && !card.from);
      if (!name) {
        continue;
      }
      found.set(name, [...(found.get(name) ?? []), { card: card.id, step: step.id, path: [], at: 0 }]);
    }
  }
  return found;
}
/** Every use of a name on the sheet: the identifiers (and subscripted identifiers) that are it, but its definitions. */
export function usesOf(sheet: Sheet, name: string): Place[] {
  const defined = new Set((definitionsOf(sheet).get(name) ?? []).map(place => place.step));
  const found: Place[] = [];
  for (const card of sheet.cards) {
    for (const step of card.steps) {
      const visit = (row: Row, path: Path): void => {
        row.forEach((item, at) => {
          if (defined.has(step.id) && !path.length && at === 0) {
            return;
          }
          if (nameOf(item) === name) {
            found.push({ card: card.id, step: step.id, path, at });
            return;
          }
          if (item.kind === 'box') {
            item.slots.forEach((slot, s) => {
              visit(slot, [...path, [at, s]]);
            });
          }
        });
      };
      visit(step.formula, []);
    }
  }
  return found;
}
/** The names used on a sheet that nothing on it defines (a hint, FR-040): single letters are left out, as most need no
    definition. */
export function undefinedNames(sheet: Sheet): Map<string, Place[]> {
  const defined = definitionsOf(sheet);
  const found = new Map<string, Place[]>();
  for (const card of sheet.cards) {
    for (const step of card.steps) {
      for (const { token: one, path, at } of tokensOf(step.formula)) {
        if (
          one.tag === 'mi' &&
          !one.fn &&
          one.text.length > 1 &&
          !defined.has(one.text) &&
          /^[A-Za-z]/.test(one.text)
        ) {
          found.set(one.text, [...(found.get(one.text) ?? []), { card: card.id, step: step.id, path, at }]);
        }
      }
    }
  }
  return found;
}

/** The folds of a step: the groups that carry a name, with where they are. */
export function foldsOf(row: Row, path: Path = []): Array<{ name: string; box: Box; path: Path; at: number }> {
  const found: Array<{ name: string; box: Box; path: Path; at: number }> = [];
  row.forEach((item, at) => {
    if (item.kind !== 'box') {
      return;
    }
    const name = item.shape === 'group' ? item.attributes[FOLD] : undefined;
    if (name) {
      found.push({ name, box: item, path, at });
    }
    item.slots.forEach((slot, s) => found.push(...foldsOf(slot, [...path, [at, s]])));
  });
  return found;
}
/* the attribute a fold's name is kept in */
export const FOLD = 'data-adp-fold';

/* ------------------------------------------------------------------------------------------------- changing */

const withCard = (sheet: Sheet, id: string, change: (card: Card) => Card): Sheet => ({
  ...sheet,
  cards: sheet.cards.map(card => (card.id === id ? change(card) : card)),
});
const withStep = (sheet: Sheet, id: string, change: (step: Step) => Step): Sheet => ({
  ...sheet,
  cards: sheet.cards.map(card =>
    card.steps.some(step => step.id === id)
      ? { ...card, steps: card.steps.map(step => (step.id === id ? change(step) : step)) }
      : card,
  ),
});

/** Adds a card at a place with a formula (or an empty one), numbered where asked. */
export function addCard(
  sheet: Sheet,
  at: Point,
  formulas: readonly Row[] = [[]],
  more: Partial<Pick<Card, 'label' | 'numbered' | 'definition' | 'frame' | 'from'>> = {},
): { sheet: Sheet; card: string; steps: string[] } {
  const card = newId(sheet, 'c');
  const steps: string[] = [];
  for (let n = 0; n < formulas.length; n++) {
    steps.push(newId(sheet, 's', [card, ...steps]));
  }
  const made: Card = {
    id: card,
    x: Math.round(at.x),
    y: Math.round(at.y),
    steps: formulas.map((formula, n) => ({ id: steps[n]!, formula })),
    ...Object.fromEntries(
      Object.entries(more).filter(([, value]) => value !== undefined && value !== false && value !== ''),
    ),
  };
  return { sheet: { ...sheet, cards: [...sheet.cards, made] }, card, steps };
}

/** A place beside every card, to the right of the rightmost at the height of the first, where a card is put that was
    given no place. */
export function besideAll(sheet: Sheet): Point {
  if (!sheet.cards.length) {
    return { x: 40, y: 40 };
  }
  const lowest = Math.max(...sheet.cards.map(card => card.y + 60 * card.steps.length));
  return { x: Math.min(...sheet.cards.map(card => card.x)), y: lowest + 40 };
}

/** Moves cards and frames by a distance; a frame takes its cards along. */
export function moved(sheet: Sheet, ids: readonly string[], dx: number, dy: number): Sheet {
  const frames = new Set(ids.filter(id => sheet.frames.some(frame => frame.id === id)));
  const cards = new Set([
    ...ids,
    ...sheet.cards.filter(card => card.frame && frames.has(card.frame)).map(card => card.id),
  ]);
  return {
    cards: sheet.cards.map(card =>
      cards.has(card.id) ? { ...card, x: Math.round(card.x + dx), y: Math.round(card.y + dy) } : card,
    ),
    frames: sheet.frames.map(frame =>
      frames.has(frame.id) ? { ...frame, x: Math.round(frame.x + dx), y: Math.round(frame.y + dy) } : frame,
    ),
  };
}

/** Takes cards, steps and frames away; a card whose last step goes, goes; branches of a step that goes lose their
    origin; a frame that goes leaves its cards. */
export function removed(sheet: Sheet, ids: readonly string[]): Sheet {
  const gone = new Set(ids);
  const cards = sheet.cards
    .filter(card => !gone.has(card.id))
    .map(card => ({ ...card, steps: card.steps.filter(step => !gone.has(step.id)) }))
    .filter(card => card.steps.length);
  const steps = new Set(cards.flatMap(card => card.steps.map(step => step.id)));
  const frames = sheet.frames.filter(frame => !gone.has(frame.id));
  const kept = new Set(frames.map(frame => frame.id));
  return {
    cards: cards.map(card => {
      let now = card;
      if (now.from && !steps.has(now.from)) {
        now = without(now, 'from');
      }
      if (now.frame && !kept.has(now.frame)) {
        now = without(now, 'frame');
      }
      return now;
    }),
    frames,
  };
}
const without = <T extends object, K extends keyof T>(value: T, key: K): T => {
  const { [key]: _gone, ...rest } = value;
  return rest as T;
};

/** Sets the formula of a step. */
export const withFormula = (sheet: Sheet, step: string, formula: Row): Sheet =>
  withStep(sheet, step, one => ({ ...one, formula }));

/** Sets the justification of a step; an empty one is none. */
export const withWhy = (sheet: Sheet, step: string, why: string | undefined): Sheet =>
  withStep(sheet, step, one => (why?.trim() ? { ...one, why: why.trim() } : without(one, 'why')));

/** Adds a step after another, or at the end of a card: by default it starts with the relation sign of the step before
    (FR-027), so a derivation goes on with = by itself. */
export function addStep(
  sheet: Sheet,
  after: { step: string } | { card: string },
  formula?: Row,
): { sheet: Sheet; step: string } {
  const where = 'step' in after ? stepOf(sheet, after.step) : undefined;
  const card = where?.card ?? cardOf(sheet, (after as { card: string }).card);
  if (!card) {
    throw new Error('There is no such card or step on the sheet.');
  }
  const at = where ? where.at + 1 : card.steps.length;
  const previous = card.steps[at - 1];
  const relation = previous?.formula.find(isRelation);
  const id = newId(sheet, 's');
  const made: Step = { id, formula: formula ?? (relation ? [relation] : []) };
  return {
    sheet: withCard(sheet, card.id, one => ({
      ...one,
      steps: [...one.steps.slice(0, at), made, ...one.steps.slice(at)],
    })),
    step: id,
  };
}

/** Starts a branch from a step: a card of its own to the right of the step's card, at the step's height, its first
    step going on from the relation sign of the step it branches from (FR-028). */
export function addBranch(
  sheet: Sheet,
  from: string,
  width = 320,
  formula?: Row,
): { sheet: Sheet; card: string; step: string } {
  const where = stepOf(sheet, from);
  if (!where) {
    throw new Error('There is no such step on the sheet.');
  }
  const relation = where.step.formula.find(isRelation);
  const siblings = sheet.cards.filter(card => card.from === from).length;
  const at = { x: where.card.x + width + 60, y: where.card.y + where.at * 56 + siblings * 120 };
  const made = addCard(sheet, at, [formula ?? (relation ? [relation] : [])], {
    from,
    ...(where.card.frame ? { frame: where.card.frame } : {}),
  });
  return { sheet: made.sheet, card: made.card, step: made.steps[0]! };
}

/** Sets what a card is called and marked as. */
export const withCardMarks = (
  sheet: Sheet,
  id: string,
  marks: { label?: string | null; numbered?: boolean; definition?: boolean },
): Sheet =>
  withCard(sheet, id, card => {
    let now: Card = card;
    if (marks.label !== undefined) {
      now = marks.label ? { ...now, label: marks.label } : without(now, 'label');
    }
    if (marks.numbered !== undefined) {
      now = marks.numbered ? { ...now, numbered: true } : without(now, 'numbered');
    }
    if (marks.definition !== undefined) {
      now = marks.definition ? { ...now, definition: true } : without(now, 'definition');
    }
    return now;
  });

/** Puts cards in a new frame around them, with a title. */
export function framed(
  sheet: Sheet,
  cards: readonly string[],
  title: string,
  sizes: ReadonlyMap<string, { width: number; height: number }> = new Map(),
): { sheet: Sheet; frame: string } {
  const chosen = sheet.cards.filter(card => cards.includes(card.id));
  if (!chosen.length) {
    throw new Error('A frame is put around cards: none was given.');
  }
  const size = (card: Card): { width: number; height: number } =>
    sizes.get(card.id) ?? { width: 240, height: 56 * card.steps.length };
  const left = Math.min(...chosen.map(card => card.x)) - 24;
  const top = Math.min(...chosen.map(card => card.y)) - 48;
  const right = Math.max(...chosen.map(card => card.x + size(card).width)) + 24;
  const bottom = Math.max(...chosen.map(card => card.y + size(card).height)) + 24;
  const id = newId(sheet, 'f');
  const frame: Frame = { id, x: left, y: top, width: right - left, height: bottom - top, title };
  return {
    sheet: {
      cards: sheet.cards.map(card => (cards.includes(card.id) ? { ...card, frame: id } : card)),
      frames: [...sheet.frames, frame],
    },
    frame: id,
  };
}

/** Changes a frame: its title, its size, whether it is collapsed. */
export const withFrame = (sheet: Sheet, id: string, change: Partial<Omit<Frame, 'id'>>): Sheet => ({
  ...sheet,
  frames: sheet.frames.map(frame => {
    if (frame.id !== id) {
      return frame;
    }
    const next = { ...frame, ...change };
    return change.collapsed === false ? without(next, 'collapsed') : next;
  }),
});

/** Folds a range of a row of a step under a name: it is kept where it is, in a group that carries the name (FR-032). */
export function folded(sheet: Sheet, step: string, path: Path, start: number, end: number, name: string): Sheet {
  if (!/^\S+$/.test(name)) {
    throw new Error('A fold is named by one word or sign, as A or R_1.');
  }
  return withStep(sheet, step, one => ({
    ...one,
    formula: withRowAt(one.formula, path, row => [
      ...row.slice(0, start),
      box('group', [row.slice(start, end)], { tag: 'mrow', attributes: { [FOLD]: name } }),
      ...row.slice(end),
    ]),
  }));
}
/** Unfolds a fold of a step by its name: what it held goes back into its row. */
export function unfolded(sheet: Sheet, step: string, name: string): Sheet {
  return withStep(sheet, step, one => {
    const found = foldsOf(one.formula).find(fold => fold.name === name);
    if (!found) {
      return one;
    }
    return {
      ...one,
      formula: withRowAt(one.formula, found.path, row => [
        ...row.slice(0, found.at),
        ...found.box.slots[0]!,
        ...row.slice(found.at + 1),
      ]),
    };
  });
}

/** What a fold shows in its step: its name. */
export const foldShown = (name: string): Item => token('mi', name, { mathvariant: 'normal' });

/** The row of a step a path leads to. */
export const stepRowAt = (step: Step, path: Path): Row | undefined => rowAt(step.formula, path);
