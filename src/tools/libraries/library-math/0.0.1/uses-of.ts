/* The cards and steps of a sheet, and which of them use what another defines. */
import type { Item, Row } from './items-of';
import { newShortGuidBeside } from '../../../../core/platform/ids';
import { type Path, isRelation, tokensOf } from './formula';
import { nth } from '../../../../core/platform/present';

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
export const newId = (sheet: Sheet, letter: 'c' | 's' | 'f', also: readonly string[] = []): string =>
  letter + newShortGuidBeside([...taken(sheet), ...also].flatMap(id => (id.startsWith(letter) ? [id.slice(1)] : [])));

/* ------------------------------------------------------------------------------------------------- finding */

/** A card by its id. */
export const cardOf = (sheet: Sheet, id: string): Card | undefined => sheet.cards.find(card => card.id === id);
/** The card a step is in, with the step and its place. */
export function stepOf(sheet: Sheet, id: string): { card: Card; step: Step; at: number } | undefined {
  for (const card of sheet.cards) {
    const at = card.steps.findIndex(step => step.id === id);
    if (at >= 0) {
      return { card, step: nth(card.steps, at), at };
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
  return nameOf(nth(row, 0));
}
/** The name an item is, as definitions and uses are matched: an identifier, with its subscript. */
export function nameOf(item: Item): string | undefined {
  if (item.kind === 'token' && item.tag === 'mi' && !item.fn) {
    return item.text;
  }
  if (item.kind === 'box' && item.shape === 'sub') {
    const base = nth(item.slots, 0);
    const script = nth(item.slots, 1);
    if (base.length === 1 && base[0]?.kind === 'token' && base[0].tag === 'mi') {
      return `${base[0].text}_${script.map(one => (one.kind === 'token' ? one.text : '…')).join('')}`;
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
