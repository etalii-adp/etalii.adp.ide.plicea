/* A formula that is wrapped, turned into a matrix or taken out of what holds it. */
import { type Editing, caretRow, inserted, plain, replaced, selectedRange, takeSelection } from '../keys';
import { operandStart } from './typed';
import { APPLY, type Box, type Item, type Shape, emptyBox } from '../../items-of';
import { present } from '../../../../../../core/platform/present';
import { boxOf, isRelation } from '../../formula';
import { unwrappedItems } from './pressed';

/* ------------------------------------------------------------------------------------ structural commands */

/* what the structural commands wrap: the selection, else the operand before the caret */
function wrapTarget(state: Editing): Editing {
  if (selectedRange(state)) {
    return state;
  }
  const row = caretRow(state);
  const start = operandStart(row, state.caret.at);
  if (start === state.caret.at) {
    return state;
  }
  return { ...state, anchor: start };
}

/** Wraps the selection (or the operand before the caret) in a box of a shape: what is wrapped becomes its first slot
    (a script's base), and the caret goes to the slot to fill. */
export function wrapped(
  state: Editing,
  shape: Exclude<Shape, 'table' | 'group'>,
  more: { open?: string; close?: string } = {},
): Editing {
  const target = wrapTarget(state);
  const { state: now, taken } = takeSelection(target);
  const empty = emptyBox(shape, shape === 'fence' ? { open: more.open ?? '(', close: more.close ?? ')' } : {});
  const filled: Box = { ...empty, slots: empty.slots.map((slot, at) => (at === 0 ? taken : slot)) };
  const next = inserted(now, [filled]);
  const slot = filled.slots.findIndex(one => !one.length);
  return slot >= 0 ? plain(next, { caret: { path: [...now.caret.path, [now.caret.at, slot]], at: 0 } }) : next;
}

/** Puts the selection, or the formula, in a table of one column, one row for each piece between commas. */
export function toMatrix(state: Editing): Editing {
  const target = selectedRange(state)
    ? state
    : { ...state, caret: { ...state.caret, at: caretRow(state).length }, anchor: 0 };
  const { state: now, taken } = takeSelection(target);
  const pieces: Item[][] = [[]];
  for (const item of taken) {
    if (item.kind === 'token' && item.tag === 'mo' && item.text === ',') {
      pieces.push([]);
    } else {
      present(pieces.at(-1), 'pieces.at(-1)').push(item);
    }
  }
  const table: Box = {
    ...emptyBox('fence', { open: '(', close: ')' }),
    slots: [[{ kind: 'box', shape: 'table', attributes: {}, columns: 1, slots: pieces }]],
  };
  return inserted(now, [table]);
}

const FLIPPED: Readonly<Record<string, string>> = {
  '<': '>',
  '>': '<',
  '≤': '≥',
  '≥': '≤',
  '⊂': '⊃',
  '⊃': '⊂',
  '⇒': '⇐',
  '⇐': '⇒',
  '→': '←',
  '←': '→',
};
/** Swaps the sides of the first relation of the caret's row; a relation with a direction is turned round. */
export function swappedSides(state: Editing): Editing {
  const row = caretRow(state);
  const at = row.findIndex(isRelation);
  if (at < 0) {
    return state;
  }
  const relation = row[at] as Item & { kind: 'token' };
  const turned = { ...relation, text: FLIPPED[relation.text] ?? relation.text };
  const swapped = [...row.slice(at + 1), turned, ...row.slice(0, at)];
  return replaced(plain(state, { caret: { path: state.caret.path, at: 0 } }), 0, row.length, swapped, {
    path: state.caret.path,
    at: swapped.length,
  });
}

/** Takes away the box the caret is in, keeping what its slots hold, in a row. */
export function unwrapped(state: Editing): Editing {
  const inside = boxOf(state.row, state.caret.path);
  if (!inside) {
    const before = caretRow(state)[state.caret.at - 1];
    if (before?.kind !== 'box') {
      return state;
    }
    const items = unwrappedItems(before);
    return replaced(state, state.caret.at - 1, state.caret.at, items);
  }
  const now = plain(state, { caret: { path: inside.parent, at: inside.step[0] } });
  return replaced(now, inside.step[0], inside.step[0] + 1, unwrappedItems(inside.box));
}

/** The function application written after a name, for those who look for it. */
export const APPLIED = APPLY;
