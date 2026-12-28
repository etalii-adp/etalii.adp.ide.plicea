/* A sheet of mathematics as both math designers keep it, whatever their file (etalii.adp spec 121, FR-025 to FR-034,
   FR-050, FR-051, FR-064): formula cards placed freely on an infinite canvas, each a derivation chain of steps that are
   aligned on their relation sign and may carry a justification; a card may branch from a step of another; cards may be
   labelled, numbered in reading order, marked as definitions and gathered in titled frames; a sub-term may be folded
   under a name. Definitions and their uses are not kept: they are found in the formulas.

   Every change here is pure: a sheet in, a sheet out, with what it made. Each math tool reads its file into a sheet and
   writes the changes back (the MathML designer by splices of the card rows of its .mml file). */
import { type Box, type Item, type Row, box, token } from './items-of';
import { type Path, isRelation, rowAt, withRowAt } from './formula';
import { type Card, type Frame, type Point, type Sheet, type Step, cardOf, newId, stepOf } from './uses-of';
import { nth } from '../../../../core/platform/present';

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
  while (steps.length < formulas.length) {
    steps.push(newId(sheet, 's', [card, ...steps]));
  }
  const made: Card = {
    id: card,
    x: Math.round(at.x),
    y: Math.round(at.y),
    steps: formulas.map((formula, n) => ({ id: nth(steps, n), formula })),
    ...Object.fromEntries(Object.entries(more).filter(([, value]) => value !== false && value !== '')),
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
const without = <T extends object>(value: T, key: keyof T): T => {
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
  return { sheet: made.sheet, card: made.card, step: nth(made.steps, 0) };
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
        ...nth(found.box.slots, 0),
        ...row.slice(found.at + 1),
      ]),
    };
  });
}

/** What a fold shows in its step: its name. */
export const foldShown = (name: string): Item => token('mi', name, { mathvariant: 'normal' });

/** The row of a step a path leads to. */
export const stepRowAt = (step: Step, path: Path): Row | undefined => rowAt(step.formula, path);
