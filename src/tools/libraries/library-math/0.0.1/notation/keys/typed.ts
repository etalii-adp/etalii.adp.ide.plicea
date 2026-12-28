/* What a typed character makes of a formula: fractions, scripts, fences and spaces. */
import {
  type Answer,
  DIGIT,
  type Editing,
  LETTER,
  caretRow,
  commandDone,
  digitTyped,
  inserted,
  letterTyped,
  made,
  numberBefore,
  plain,
  replaced,
  resumeScript,
  selectedRange,
  takeSelection,
  textTyped,
  withVariant,
} from '../keys';
import type { Command } from '../../signs';
import { COMMANDS, SHORTCUTS, SIGN_OF, commandNamed } from '../symbols';
import { type Box, OPENS, type Row, emptyBox, token } from '../../items-of';
import { present } from '../../../../../../core/platform/present';
import { boxOf, isLarge, isLimit, rowAt } from '../../formula';

/** What a typed character does. */
export function typed(state: Editing, character: string, commands: readonly Command[] = COMMANDS): Answer {
  if (state.command !== undefined) {
    return { state: commandTyped(state, character, commands) };
  }
  if (state.texting) {
    return { state: textTyped(state, character) };
  }
  if (character === '\\') {
    return { state: plain(takeSelection(state).state, { command: '' }) };
  }
  const resumed = resumeScript(state, character);
  if (resumed) {
    return { state: resumed };
  }
  if (DIGIT.test(character) || (character === '.' && numberBefore(state))) {
    return { state: digitTyped(state, character) };
  }
  if (LETTER.test(character)) {
    return { state: letterTyped(state, character, commands) };
  }
  if (character === '/') {
    return { state: fractionTyped(state) };
  }
  if (character === '^') {
    return { state: scriptTyped(state, 'sup') };
  }
  if (character === '_') {
    return { state: scriptTyped(state, 'sub') };
  }
  if (OPENS[character] !== undefined && character !== '|') {
    return { state: fenceTyped(state, character) };
  }
  if (character === '|') {
    return { state: barTyped(state) };
  }
  if (character === ')' || character === ']' || character === '}') {
    return { state: closeTyped(state, character) };
  }
  if (character === ' ') {
    return spaceTyped(state);
  }
  return { state: operatorTyped(state, character) };
}

/* a command being typed: letters go on, anything else ends it and is typed after it */
function commandTyped(state: Editing, character: string, commands: readonly Command[]): Editing {
  const name = state.command ?? '';
  if (/^[A-Za-z]$/.test(character)) {
    return { ...state, command: name + character };
  }
  const done = commandDone(state, commands);
  if (character === ' ') {
    return done;
  }
  return typed(done, character, commands).state;
}

/* an operator, and then a pair or triple of signs that turns into one */
function operatorTyped(state: Editing, character: string): Editing {
  const sign = SIGN_OF[character] ?? character;
  const next = inserted(state, [token('mo', sign)]);
  const row = caretRow(next);
  /* the signs typed last, back to a sign that is not an operator, as typed: up to three */
  const signs: string[] = [];
  for (let at = next.caret.at - 1; at >= 0 && signs.length < 3; at--) {
    const item = present(row[at], 'row[at]');
    if (item.kind !== 'token' || item.tag !== 'mo') {
      break;
    }
    signs.unshift(unsign(item.text));
  }
  for (let count = signs.length; count >= 2; count--) {
    const found = SHORTCUTS[signs.slice(signs.length - count).join('')];
    if (!found) {
      continue;
    }
    return withVariant(replaced(next, next.caret.at - count, next.caret.at, [token('mo', found)]));
  }
  return withVariant(next);
}
const UNSIGN: Readonly<Record<string, string>> = {
  '−': '-',
  '⋅': '*',
  ...Object.fromEntries(Object.entries(SHORTCUTS).map(([pair, sign]) => [sign, pair])),
};
const unsign = (text: string): string => UNSIGN[text] ?? text;

/* the operand before the caret: back to an operator or the start of the row (MathQuill's fraction) */
export function operandStart(row: Row, at: number): number {
  let start = at;
  while (start > 0) {
    const item = present(row[start - 1], 'row[start - 1]');
    if (item.kind === 'token' && (item.tag === 'mo' || item.tag === 'mtext')) {
      break;
    }
    start--;
  }
  return start;
}

/* / makes a fraction of the operand before the caret, or of what is selected; the caret goes to the denominator */
function fractionTyped(state: Editing): Editing {
  const range = selectedRange(state);
  if (range) {
    return made(state, present(commandNamed('frac'), "commandNamed('frac')"));
  }
  const row = caretRow(state);
  const start = operandStart(row, state.caret.at);
  const numerator = unfenced(row.slice(start, state.caret.at));
  const fraction: Box = { ...emptyBox('frac'), slots: [numerator, []] };
  const next = replaced(state, start, state.caret.at, [fraction]);
  return plain(next, { caret: { path: [...state.caret.path, [start, numerator.length ? 1 : 0]], at: 0 } });
}

/* a row that is one pair of parentheses alone is what they hold, as a fraction's numerator or denominator */
function unfenced(row: Row): Row {
  const only = row[0];
  return row.length === 1 && only?.kind === 'box' && only.shape === 'fence' && only.open === '(' && only.close === ')'
    ? present(only.slots[0], 'only.slots[0]')
    : row;
}

/* ^ and _ make a script of the item before the caret; a script that has the other already becomes both */
function scriptTyped(state: Editing, shape: 'sup' | 'sub'): Editing {
  const { state: now, taken } = takeSelection(state);
  const row = caretRow(now);
  const at = now.caret.at;
  const before = row[at - 1];
  if (
    !taken.length &&
    before?.kind === 'box' &&
    (before.shape === 'sup' || before.shape === 'sub') &&
    before.shape !== shape
  ) {
    const [base, script] = before.slots as [Row, Row];
    const both: Box = {
      ...emptyBox('subsup'),
      attributes: before.attributes,
      slots: before.shape === 'sub' ? [base, script, []] : [base, [], script],
    };
    const next = replaced(now, at - 1, at, [both]);
    return plain(next, { caret: { path: [...now.caret.path, [at - 1, shape === 'sub' ? 1 : 2]], at: 0 } });
  }
  if (!taken.length && before?.kind === 'box' && (before.shape === shape || before.shape === 'subsup')) {
    const slot = before.shape === 'subsup' ? (shape === 'sub' ? 1 : 2) : 1;
    return plain(now, {
      caret: {
        path: [...now.caret.path, [at - 1, slot]],
        at: present(before.slots[slot], 'before.slots[slot]').length,
      },
    });
  }
  /* a large operator or a limit takes its limits in its own slots */
  if (!taken.length && before?.kind === 'box' && (isLarge(before) || isLimit(before)) && before.slots.length === 3) {
    return plain(now, {
      caret: {
        path: [...now.caret.path, [at - 1, shape === 'sub' ? 1 : 2]],
        at: present(before.slots[shape === 'sub' ? 1 : 2], "before.slots[shape === 'sub' ? 1 : 2]").length,
      },
    });
  }
  if (!taken.length && before?.kind === 'box' && isLimit(before) && shape === 'sub') {
    return plain(now, {
      caret: { path: [...now.caret.path, [at - 1, 1]], at: present(before.slots[1], 'before.slots[1]').length },
    });
  }
  /* ^ or _ typed in an empty limit of a large operator goes to that limit */
  const around = boxOf(now.row, now.caret.path);
  if (!taken.length && !before && around && (isLarge(around.box) || isLimit(around.box))) {
    const slot = shape === 'sub' ? 1 : 2;
    if (slot < around.box.slots.length) {
      return plain(now, {
        caret: {
          path: [...around.parent, [around.step[0], slot]],
          at: present(around.box.slots[slot], 'around.box.slots[slot]').length,
        },
      });
    }
  }
  const base = taken.length ? taken : before && !(before.kind === 'token' && before.tag === 'mo') ? [before] : [];
  const start = taken.length ? at : base.length ? at - 1 : at;
  const script: Box = { ...emptyBox(shape), slots: [base, []] };
  const next = replaced(now, start, at, [script]);
  return plain(next, { caret: { path: [...now.caret.path, [start, base.length ? 1 : 0]], at: 0 } });
}

/* an opening sign makes a fence that waits for its closing sign; around what is selected it fences that */
function fenceTyped(state: Editing, open: string): Editing {
  const { state: now, taken } = takeSelection(state);
  const fence: Box = { ...emptyBox('fence', { open, close: present(OPENS[open], 'OPENS[open]') }), slots: [taken] };
  if (taken.length) {
    return inserted(now, [fence]);
  }
  return inserted(now, [fence], { item: 0, slot: 0 });
}
/* | opens an absolute value, or closes one the caret is at the end of */
function barTyped(state: Editing): Editing {
  const inside = boxOf(state.row, state.caret.path);
  if (inside?.box.shape === 'fence' && inside.box.close === '|' && state.caret.at === caretRow(state).length) {
    return plain(state, { caret: { path: inside.parent, at: inside.step[0] + 1 } });
  }
  return fenceTyped(state, '|');
}
/* a closing sign at the end of a fence that waits for it leaves the fence; elsewhere it is an operator */
function closeTyped(state: Editing, close: string): Editing {
  for (let depth = state.caret.path.length; depth > 0; depth--) {
    const path = state.caret.path.slice(0, depth);
    const inside = boxOf(state.row, path);
    if (inside?.box.shape !== 'fence') {
      continue;
    }
    if (inside.box.close !== close && !(inside.box.close === '' && close === '}')) {
      continue;
    }
    const outer = boxOf(state.row, inside.parent);
    const parentRow = rowAt(state.row, inside.parent) ?? [];
    if (outer?.box.shape === 'frac' && parentRow.length === 1 && close === ')') {
      const body = present(inside.box.slots[0], 'inside.box.slots[0]');
      const now = plain(state, { caret: { path: inside.parent, at: 0 } });
      return replaced(now, 0, 1, body, { path: inside.parent, at: body.length });
    }
    return plain(state, { caret: { path: inside.parent, at: inside.step[0] + 1 } });
  }
  return operatorTyped(state, close);
}

/* a space leaves the slot the caret is in, to after its box (as Word's equations build up on a space) */
function spaceTyped(state: Editing): Answer {
  const inside = boxOf(state.row, state.caret.path);
  if (!inside || !caretRow(state).length) {
    return { state: plain(state, {}) };
  }
  return { state: plain(state, { caret: { path: inside.parent, at: inside.step[0] + 1 } }) };
}

/* Left and Right: through the row, into a box's slots and out of them */
export function moved(state: Editing, by: -1 | 1): Answer {
  const range = selectedRange(state);
  if (range) {
    return { state: plain(state, { caret: { ...state.caret, at: by < 0 ? range[0] : range[1] } }) };
  }
  const row = caretRow(state);
  const { path, at } = state.caret;
  const next = by > 0 ? row[at] : row[at - 1];
  if (next?.kind === 'box' && next.slots.length) {
    const slot = by > 0 ? 0 : next.slots.length - 1;
    const item = by > 0 ? at : at - 1;
    return {
      state: plain(state, {
        caret: { path: [...path, [item, slot]], at: by > 0 ? 0 : present(next.slots[slot], 'next.slots[slot]').length },
      }),
    };
  }
  if (next) {
    return { state: plain(state, { caret: { path, at: at + by } }) };
  }
  /* at an end of the row: on to the next slot of its box, or out of the box */
  const inside = boxOf(state.row, path);
  if (!inside) {
    return { state: plain(state, {}), out: by > 0 ? 'next' : 'previous' };
  }
  const { box, step, parent } = inside;
  const slot = step[1] + by;
  if (slot >= 0 && slot < box.slots.length) {
    return {
      state: plain(state, {
        caret: {
          path: [...parent, [step[0], slot]],
          at: by > 0 ? 0 : present(box.slots[slot], 'box.slots[slot]').length,
        },
      }),
    };
  }
  return { state: plain(state, { caret: { path: parent, at: by > 0 ? step[0] + 1 : step[0] } }) };
}
