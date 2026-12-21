/* The keyboard of the math designers (etalii.adp spec 121, FR-013 to FR-021, FR-063): a formula is typed linearly and
   built up into two dimensions at once, as in MathQuill and MathLive; commands after \ are completed as they are typed;
   pairs of signs turn into one, and Tab right after cycles their look-alikes, as in GNU TeXmacs; Tab and Shift+Tab visit
   the empty slots; the arrows move by the layout; and the selection grows and shrinks by the structure of the formula,
   as MathCAT navigates it.

   Everything here is a pure answer: an editing state and a key in, the state after it out, or where the caret leaves the
   formula (to the next or the previous card or step), or nothing where the key is not the formula's. Nothing here draws
   or knows a page. */
import {
  APPLY,
  OPENS,
  boxOf,
  emptyBox,
  emptySlots,
  isLarge,
  isLimit,
  isRelation,
  rowAt,
  samePath,
  token,
  withRowAt,
  type Box,
  type Item,
  type Path,
  type Row,
  type Shape,
} from './formula';
import {
  COMMANDS,
  SHORTCUTS,
  SIGN_OF,
  SUFFIX_WORDS,
  WHOLE_WORDS,
  commandNamed,
  completionsOf,
  variantsOf,
  type Command,
} from './symbols';
import { present } from '../../../../core/platform/present';

/* where the caret is: in the row a path leads to, before the item at an index */
export interface Caret {
  readonly path: Path;
  readonly at: number;
}
/* the editing state of one formula */
export interface Editing {
  readonly row: Row;
  readonly caret: Caret;
  /* where the selection starts, in the caret's row; the items between it and the caret are selected */
  readonly anchor?: number;
  /* a command being typed after \, not yet in the formula */
  readonly command?: string;
  /* a sign just made, whose look-alikes Tab cycles through */
  readonly variant?: {
    readonly path: Path;
    readonly at: number;
    readonly list: readonly string[];
    readonly index: number;
  };
  /* the selections the selection grew from, for shrinking it again */
  readonly grown?: readonly Selection[];
  /* a script left by itself after a single sign, which typing on enters again */
  readonly left?: { readonly path: Path; readonly at: number };
  /* a text being typed after \text, in an mtext at the caret */
  readonly texting?: boolean;
}
export interface Selection {
  readonly path: Path;
  readonly anchor: number;
  readonly at: number;
}

/* where a key took the caret out of the formula */
export type Out = 'next' | 'previous' | 'up' | 'down' | 'done';
export interface Answer {
  readonly state: Editing;
  readonly out?: Out;
}
/* a key as the keyboard hears it */
export interface Key {
  readonly key: string;
  readonly shift?: boolean;
  readonly control?: boolean;
  readonly alt?: boolean;
}

/** A state with the caret at the end of a formula. */
export const editingOf = (row: Row, caret?: Caret): Editing => ({ row, caret: caret ?? { path: [], at: row.length } });

const plain = (state: Editing, more: Partial<Editing>): Editing => {
  const { anchor: _a, variant: _v, grown: _g, left: _l, command: _c, texting: _t, ...rest } = state;
  return { ...rest, ...more };
};

/** The row the caret is in. */
export const caretRow = (state: Editing): Row => rowAt(state.row, state.caret.path) ?? [];

/** The selected items' range in the caret's row, or none. */
export function selectedRange(state: Editing): readonly [number, number] | undefined {
  if (state.anchor === undefined || state.anchor === state.caret.at) {
    return undefined;
  }
  return [Math.min(state.anchor, state.caret.at), Math.max(state.anchor, state.caret.at)];
}

/* the state with the items of the caret's row from start up to end replaced by others, the caret after them */
function replaced(state: Editing, start: number, end: number, items: readonly Item[], caret?: Caret): Editing {
  const row = withRowAt(state.row, state.caret.path, now => [...now.slice(0, start), ...items, ...now.slice(end)]);
  return plain(state, { row, caret: caret ?? { path: state.caret.path, at: start + items.length } });
}

/* the state with the selection taken out, the caret where it was; and what was taken */
function takeSelection(state: Editing): { state: Editing; taken: Item[] } {
  const range = selectedRange(state);
  if (!range) {
    return { state: plain(state, {}), taken: [] };
  }
  const taken = caretRow(state).slice(range[0], range[1]);
  return { state: replaced(state, range[0], range[1], []), taken };
}

/** Puts items in at the caret, in the place of the selection; the caret goes after them, or into a slot of one. */
export function inserted(
  state: Editing,
  items: readonly Item[],
  into?: { item: number; slot: number; at?: number },
): Editing {
  const { state: now } = takeSelection(state);
  const at = now.caret.at;
  const next = replaced(now, at, at, items);
  if (!into) {
    return next;
  }
  return plain(next, { caret: { path: [...now.caret.path, [at + into.item, into.slot]], at: into.at ?? 0 } });
}

/* ------------------------------------------------------------------------------------------------- typing */

const LETTER = /^\p{L}$/u;
const DIGIT = /^[0-9]$/;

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

/** Ends the command being typed: the command it names, or the first it completes to, is made; a name no command has is
    put in as the text it is, so nothing typed is lost. */
export function commandDone(state: Editing, commands: readonly Command[] = COMMANDS): Editing {
  const name = state.command ?? '';
  const now = plain(state, {});
  if (!name) {
    return now;
  }
  const command = commandNamed(name, commands) ?? completionsOf(name, commands)[0];
  if (!command) {
    return inserted(now, [token('mi', '\\' + name, { mathcolor: 'red' })]);
  }
  return made(now, command);
}

/** Makes a command at the caret: a sign, a function's name, a structure whose first slot the caret goes into, around
    what is selected, or a text. */
export function made(state: Editing, command: Command): Editing {
  const made = command.made;
  if (made.kind === 'sign') {
    const next = inserted(state, [token(made.tag, made.text)]);
    return withVariant(next);
  }
  if (made.kind === 'function') {
    return inserted(state, [token('mi', made.text, {}, true)]);
  }
  if (made.kind === 'text') {
    return { ...inserted(state, [token('mtext', '')], { item: 0, slot: 0 }), caret: state.caret, texting: true };
  }
  const { state: now, taken } = takeSelection(state);
  const item = made.item() as Box;
  if (!taken.length) {
    return inserted(now, [item], { item: 0, slot: made.slot });
  }
  /* what was selected goes into the slot the caret would have gone to, and the caret to the next empty one */
  const filled: Box = { ...item, slots: item.slots.map((slot, at) => (at === made.slot ? taken : slot)) };
  const next = inserted(now, [filled]);
  const empty = filled.slots.findIndex(slot => !slot.length);
  return empty >= 0 ? plain(next, { caret: { path: [...now.caret.path, [now.caret.at, empty]], at: 0 } }) : next;
}

/* a text after \text: what is typed goes into the mtext before the caret, until Escape, Enter or the arrows */
function textTyped(state: Editing, character: string): Editing {
  const row = caretRow(state);
  const before = row[state.caret.at - 1];
  if (before?.kind !== 'token' || before.tag !== 'mtext') {
    return { ...inserted(state, [token('mtext', character)]), texting: true };
  }
  return {
    ...replaced(state, state.caret.at - 1, state.caret.at, [{ ...before, text: before.text + character }]),
    texting: true,
  };
}

const numberBefore = (state: Editing): boolean => {
  const before = caretRow(state)[state.caret.at - 1];
  return before?.kind === 'token' && before.tag === 'mn';
};

/* a digit: a number goes on where one is before the caret */
function digitTyped(state: Editing, digit: string): Editing {
  const wasEmpty = !caretRow(state).length && state.anchor === undefined;
  let next: Editing;
  const before = caretRow(state)[state.caret.at - 1];
  if (before?.kind === 'token' && before.tag === 'mn' && state.anchor === undefined) {
    next = replaced(state, state.caret.at - 1, state.caret.at, [{ ...before, text: before.text + digit }]);
  } else {
    next = inserted(state, [token('mn', digit)]);
  }
  return leftScript(next, wasEmpty);
}

/* where a script was empty and a single sign was typed in it, the caret leaves it by itself (MathLive's smart
   superscript), so that x^2+1 is typed as it is said; typing a digit or a letter at once goes on in the script */
function leftScript(state: Editing, wasEmpty: boolean): Editing {
  if (!wasEmpty) {
    return state;
  }
  const inside = boxOf(state.row, state.caret.path);
  if (!inside) {
    return state;
  }
  const { box, step, parent } = inside;
  const script = (box.shape === 'sup' || box.shape === 'sub' || box.shape === 'subsup') && step[1] > 0;
  if (!script) {
    return state;
  }
  return { ...state, caret: { path: parent, at: step[0] + 1 }, left: { path: state.caret.path, at: state.caret.at } };
}
function resumeScript(state: Editing, character: string): Editing | undefined {
  const left = state.left;
  if (!left || !(DIGIT.test(character) || character === '.')) {
    return undefined;
  }
  const back = plain(state, { caret: left });
  const before = caretRow(back)[left.at - 1];
  if (!(before?.kind === 'token' && before.tag === 'mn')) {
    return undefined;
  }
  return replaced(back, left.at - 1, left.at, [{ ...before, text: before.text + character }]);
}

/* a letter: an identifier, and then a word that builds up where the letters before the caret spell one */
function letterTyped(state: Editing, letter: string, commands: readonly Command[]): Editing {
  const wasEmpty = !caretRow(state).length && state.anchor === undefined;
  const next = inserted(state, [token('mi', letter)]);
  const built = wordBuilt(next, commands);
  if (built) {
    return built;
  }
  return leftScript(withVariant(next), wasEmpty);
}

/* the run of single letters before the caret, and a function's name right before them */
function wordBuilt(state: Editing, commands: readonly Command[]): Editing | undefined {
  const row = caretRow(state);
  let start = state.caret.at;
  while (start > 0) {
    const item = present(row[start - 1], 'row[start - 1]');
    if (
      item.kind === 'token' &&
      item.tag === 'mi' &&
      !item.fn &&
      item.text.length === 1 &&
      /[A-Za-z]/.test(item.text)
    ) {
      start--;
    } else {
      break;
    }
  }
  const run = row
    .slice(start, state.caret.at)
    .map(item => (item as { text: string }).text)
    .join('');
  /* a function's name followed by letters that make a longer one (sin and h is sinh) */
  const fn = row[start - 1];
  if (fn?.kind === 'token' && fn.fn && SUFFIX_WORDS.has(fn.text + run)) {
    const word = fn.text + run;
    return replaced(state, start - 1, state.caret.at, [token('mi', word, {}, true)]);
  }
  if (WHOLE_WORDS.has(run) && (start === 0 || !isLetterToken(row[start - 1]))) {
    const command = commandNamed(run === 'oo' ? 'infty' : run, commands);
    if (command) {
      return made(replaced(state, start, state.caret.at, []), command);
    }
  }
  for (let from = start; from < state.caret.at - 1; from++) {
    const word = run.slice(from - start);
    if (!SUFFIX_WORDS.has(word)) {
      continue;
    }
    const command = commandNamed(word, commands);
    if (!command) {
      continue;
    }
    return made(replaced(state, from, state.caret.at, []), command);
  }
  return undefined;
}
const isLetterToken = (item: Item | undefined): boolean =>
  item?.kind === 'token' && item.tag === 'mi' && /^[A-Za-z]$/.test(item.text);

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

/* the sign just before the caret may be cycled through its look-alikes with Tab */
function withVariant(state: Editing): Editing {
  const before = caretRow(state)[state.caret.at - 1];
  if (before?.kind !== 'token') {
    return state;
  }
  const list = variantsOf(before.text);
  if (!list || list.length < 2) {
    return state;
  }
  return { ...state, variant: { path: state.caret.path, at: state.caret.at - 1, list, index: 0 } };
}

/* the operand before the caret: back to an operator or the start of the row (MathQuill's fraction) */
function operandStart(row: Row, at: number): number {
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

/* Left and Right: through the row, into a box's slots and out of them */
function moved(state: Editing, by: -1 | 1): Answer {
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
function unwrappedItems(box: Box): Item[] {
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
