/* What a key that types nothing does in a formula: the arrows, deleting and choosing. */
import {
  type Answer,
  type Editing,
  type Key,
  type Selection,
  caretRow,
  commandDone,
  plain,
  replaced,
  selectedRange,
  takeSelection,
} from '../keys';
import type { Command } from '../../signs';
import { COMMANDS } from '../symbols';
import { moved } from './typed';
import { type Box, type Item, type Row, token } from '../../items-of';
import { present } from '../../../../../../core/platform/present';
import { type Path, boxOf, emptySlots, isRelation, samePath } from '../../formula';

/* -------------------------------------------------------------------------------------------------- keys */

/** What a key that is no character does: the arrows, Home and End, Backspace and Delete, Tab, Escape, and with Control
    and Shift the selection by the structure. Nothing where the key is not the formula's. */
export function pressed(state: Editing, key: Key, commands: readonly Command[] = COMMANDS): Answer | undefined {
  if (state.command !== undefined) {
    if (key.key === 'Escape') {
      return { state: plain(state, {}) };
    }
    if (key.key === 'Backspace') {
      return { state: state.command ? { ...state, command: state.command.slice(0, -1) } : plain(state, {}) };
    }
    if (key.key === 'Enter' || key.key === 'Tab') {
      return { state: commandDone(state, commands) };
    }
    return pressed(commandDone(state, commands), key, commands);
  }
  if (state.texting && (key.key === 'Escape' || key.key === 'Enter')) {
    return { state: plain(state, {}) };
  }
  const control = !!key.control;
  switch (key.key) {
    case 'ArrowLeft':
      return key.shift ? { state: extended(state, -1) } : moved(state, -1);
    case 'ArrowRight':
      return key.shift ? { state: extended(state, 1) } : moved(state, 1);
    case 'ArrowUp':
      if (control && key.shift) {
        return { state: grownSelection(state) };
      }
      return vertical(state, -1);
    case 'ArrowDown':
      if (control && key.shift) {
        return { state: shrunkSelection(state) };
      }
      return vertical(state, 1);
    case 'Home':
      return {
        state: key.shift
          ? { ...state, anchor: state.anchor ?? state.caret.at, caret: { ...state.caret, at: 0 } }
          : plain(state, { caret: { path: [], at: 0 } }),
      };
    case 'End':
      return {
        state: key.shift
          ? { ...state, anchor: state.anchor ?? state.caret.at, caret: { ...state.caret, at: caretRow(state).length } }
          : plain(state, { caret: { path: [], at: state.row.length } }),
      };
    case 'Backspace':
      return { state: deleted(state, -1) };
    case 'Delete':
      return { state: deleted(state, 1) };
    case 'Tab':
      return tabbed(state, key.shift ? -1 : 1);
    case 'Escape':
      return { state: plain(state, {}), out: 'done' };
    case 'a':
      if (control) {
        return { state: { ...plain(state, { caret: { path: [], at: state.row.length } }), anchor: 0 } };
      }
      return undefined;
    default:
      return undefined;
  }
}

/* Shift and an arrow: the selection, in the caret's row */
function extended(state: Editing, by: -1 | 1): Editing {
  const anchor = state.anchor ?? state.caret.at;
  const at = Math.max(0, Math.min(caretRow(state).length, state.caret.at + by));
  return { ...plain(state, { caret: { ...state.caret, at } }), anchor };
}

/* the slot above (-1) or below (1) a slot of a box, by its shape */
function slotBeside(box: Box, slot: number, by: -1 | 1): number | undefined {
  switch (box.shape) {
    case 'frac':
      return by < 0 ? (slot === 1 ? 0 : undefined) : slot === 0 ? 1 : undefined;
    case 'sup':
    case 'over':
      return by < 0 ? (slot === 0 ? 1 : undefined) : slot === 1 ? 0 : undefined;
    case 'sub':
    case 'under':
      return by < 0 ? (slot === 1 ? 0 : undefined) : slot === 0 ? 1 : undefined;
    case 'subsup':
      return by < 0 ? (slot === 1 ? 0 : slot === 0 ? 2 : undefined) : slot === 2 ? 0 : slot === 0 ? 1 : undefined;
    case 'underover':
      return by < 0 ? (slot === 1 ? 0 : slot === 0 ? 2 : undefined) : slot === 2 ? 0 : slot === 0 ? 1 : undefined;
    case 'root':
      return by < 0 ? (slot === 0 ? 1 : undefined) : slot === 1 ? 0 : undefined;
    case 'table': {
      const to = slot + by * (box.columns ?? 1);
      return to >= 0 && to < box.slots.length ? to : undefined;
    }
    default:
      return undefined;
  }
}

/* Up and Down: to the slot above or below in the nearest box that has one, else out of the formula */
function vertical(state: Editing, by: -1 | 1): Answer {
  for (let depth = state.caret.path.length; depth > 0; depth--) {
    const path = state.caret.path.slice(0, depth);
    const inside = present(boxOf(state.row, path), 'boxOf(state.row, path)');
    const slot = slotBeside(inside.box, inside.step[1], by);
    if (slot === undefined) {
      continue;
    }
    const target = present(inside.box.slots[slot], 'inside.box.slots[slot]');
    const atEnd = depth === state.caret.path.length && state.caret.at > 0;
    return {
      state: plain(state, {
        caret: { path: [...inside.parent, [inside.step[0], slot]], at: atEnd ? target.length : 0 },
      }),
    };
  }
  /* from just before or after a box at the caret's row, into its upper or lower slot */
  const row = caretRow(state);
  for (const item of [state.caret.at - 1, state.caret.at]) {
    const found = row[item];
    if (found?.kind !== 'box') {
      continue;
    }
    const slot = slotBeside(found, found.shape === 'frac' ? (by < 0 ? 1 : 0) : 0, by);
    if (slot === undefined) {
      continue;
    }
    return { state: plain(state, { caret: { path: [...state.caret.path, [item, slot]], at: 0 } }) };
  }
  return { state: plain(state, {}), out: by < 0 ? 'up' : 'down' };
}

/* Backspace and Delete: the selection; else the sign beside the caret, a digit of a number at a time; a box beside the
   caret is entered, and one whose slots are all empty is taken away; at an end of a slot the caret leaves it */
function deleted(state: Editing, by: -1 | 1): Editing {
  if (selectedRange(state)) {
    return takeSelection(state).state;
  }
  const row = caretRow(state);
  const { path, at } = state.caret;
  const index = by < 0 ? at - 1 : at;
  const item = row[index];
  if (item?.kind === 'token') {
    if (item.tag === 'mn' && item.text.length > 1 && by < 0) {
      return replaced(state, index, index + 1, [{ ...item, text: item.text.slice(0, -1) }]);
    }
    return replaced(state, index, index + 1, [], { path, at: index });
  }
  if (item?.kind === 'raw') {
    return replaced(state, index, index + 1, [], { path, at: index });
  }
  if (item?.kind === 'box') {
    if (item.slots.every(slot => !slot.length)) {
      return replaced(state, index, index + 1, [], { path, at: index });
    }
    const slot = by < 0 ? item.slots.length - 1 : 0;
    return plain(state, {
      caret: { path: [...path, [index, slot]], at: by < 0 ? present(item.slots[slot], 'item.slots[slot]').length : 0 },
    });
  }
  const inside = boxOf(state.row, path);
  if (!inside) {
    return plain(state, {});
  }
  const { box, step, parent } = inside;
  if (box.slots.every(slot => !slot.length)) {
    const now = plain(state, { caret: { path: parent, at: step[0] } });
    return replaced(now, step[0], step[0] + 1, [], { path: parent, at: step[0] });
  }
  /* Backspace at the start of a script, a root or a fence: the box is undone, its slots kept in a row */
  if (
    by < 0 &&
    step[1] === (box.shape === 'frac' || box.shape === 'fence' || box.shape === 'sqrt' ? 0 : 1) &&
    at === 0
  ) {
    const now = plain(state, { caret: { path: parent, at: step[0] } });
    const kept = unwrappedItems(box);
    const before =
      box.shape === 'frac' || box.shape === 'fence' || box.shape === 'sqrt'
        ? 0
        : present(box.slots[0], 'box.slots[0]').length;
    return replaced(now, step[0], step[0] + 1, kept, { path: parent, at: step[0] + before });
  }
  return plain(state, { caret: { path: parent, at: by < 0 ? step[0] : step[0] + 1 } });
}

/* what a box leaves when it is undone: its slots one after the other (a fraction's with a / between them) */
export function unwrappedItems(box: Box): Item[] {
  if (box.shape === 'frac') {
    return [
      ...present(box.slots[0], 'box.slots[0]'),
      ...(present(box.slots[1], 'box.slots[1]').length
        ? [token('mo', '/'), ...present(box.slots[1], 'box.slots[1]')]
        : []),
    ];
  }
  if (box.shape === 'fence') {
    return [...present(box.slots[0], 'box.slots[0]')];
  }
  return box.slots.flat();
}

/* Tab: the look-alike of the sign just made; else the next empty slot of the formula, else out to the next */
function tabbed(state: Editing, by: -1 | 1): Answer {
  const variant = state.variant;
  if (variant && by > 0 && samePath(variant.path, state.caret.path) && variant.at === state.caret.at - 1) {
    const index = (variant.index + 1) % variant.list.length;
    const item = caretRow(state)[variant.at];
    if (item?.kind === 'token') {
      const next = replaced(state, variant.at, variant.at + 1, [
        { ...item, text: present(variant.list[index], 'variant.list[index]') },
      ]);
      return { state: { ...next, variant: { ...variant, index } } };
    }
  }
  const empty = emptySlots(state.row);
  const here = state.caret.path;
  const order = (path: Path): number => empty.findIndex(one => samePath(one, path));
  const current = order(here);
  if (current >= 0) {
    const to = empty[current + by];
    if (to) {
      return { state: plain(state, { caret: { path: to, at: 0 } }) };
    }
    return { state: plain(state, {}), out: by > 0 ? 'next' : 'previous' };
  }
  /* the first empty slot after (or before) the caret, by where it is drawn in reading order */
  const key = (path: Path, at: number): number[] => path.flatMap(([item, slot]) => [item, slot]).concat([at]);
  const mine = key(here, state.caret.at);
  const after = (path: Path): number => compare(key(path, 0), mine);
  const to = by > 0 ? empty.find(one => after(one) > 0) : [...empty].reverse().find(one => after(one) < 0);
  if (to) {
    return { state: plain(state, { caret: { path: to, at: 0 } }) };
  }
  return { state: plain(state, {}), out: by > 0 ? 'next' : 'previous' };
}
function compare(one: readonly number[], other: readonly number[]): number {
  for (let at = 0; at < Math.min(one.length, other.length); at++) {
    if (one[at] !== other[at]) {
      return present(one[at], 'one[at]') - present(other[at], 'other[at]');
    }
  }
  return one.length - other.length;
}

/* ------------------------------------------------------------------------------------------ the selection */

/* the operand a place of a row is in: between the operators around it */
function operandAround(row: Row, at: number): [number, number] {
  let start = at;
  while (start > 0 && !isOperator(row[start - 1])) {
    start--;
  }
  let end = at;
  while (end < row.length && !isOperator(row[end])) {
    end++;
  }
  return [start, end];
}
/* the side of a relation a place of a row is on */
function sideAround(row: Row, at: number): [number, number] {
  let start = at;
  while (start > 0 && !isRelation(row[start - 1])) {
    start--;
  }
  let end = at;
  while (end < row.length && !isRelation(row[end])) {
    end++;
  }
  return [start, end];
}
const isOperator = (item: Item | undefined): boolean => item?.kind === 'token' && item.tag === 'mo';

/** Ctrl+Shift+Up: the selection grows to the operand, then the side of a relation, then the row, then the box the row
    is a slot of, and on out (MathCAT's zooming out). */
export function grownSelection(state: Editing): Editing {
  const row = caretRow(state);
  const now: Selection = { path: state.caret.path, anchor: state.anchor ?? state.caret.at, at: state.caret.at };
  const [from, to] = [Math.min(now.anchor, now.at), Math.max(now.anchor, now.at)];
  const grown = [...(state.grown ?? []), now];
  const ranges = [operandAround(row, from), sideAround(row, from), [0, row.length] as [number, number]];
  const wider = ranges.find(([start, end]) => start <= from && end >= to && end > start && (start < from || end > to));
  if (wider) {
    return { ...plain(state, { caret: { path: state.caret.path, at: wider[1] } }), anchor: wider[0], grown };
  }
  const inside = boxOf(state.row, state.caret.path);
  if (!inside) {
    return state;
  }
  return {
    ...plain(state, { caret: { path: inside.parent, at: inside.step[0] + 1 } }),
    anchor: inside.step[0],
    grown,
  };
}
/** Ctrl+Shift+Down: the selection it grew from. */
export function shrunkSelection(state: Editing): Editing {
  const back = state.grown?.at(-1);
  if (!back) {
    return plain(state, {});
  }
  return {
    ...plain(state, { caret: { path: back.path, at: back.at } }),
    ...(back.anchor !== back.at ? { anchor: back.anchor } : {}),
    grown: present(state.grown, 'state.grown').slice(0, -1),
  };
}
