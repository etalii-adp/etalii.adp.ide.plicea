/* The keyboard of the math designers (etalii.adp spec 121, FR-013 to FR-021, FR-063): a formula is typed linearly and
   built up into two dimensions at once, as in MathQuill and MathLive; commands after \ are completed as they are typed;
   pairs of signs turn into one, and Tab right after cycles their look-alikes, as in GNU TeXmacs; Tab and Shift+Tab visit
   the empty slots; the arrows move by the layout; and the selection grows and shrinks by the structure of the formula,
   as MathCAT navigates it.

   Everything here is a pure answer: an editing state and a key in, the state after it out, or where the caret leaves the
   formula (to the next or the previous card or step), or nothing where the key is not the formula's. Nothing here draws
   or knows a page. */
import { type Path, boxOf, rowAt, withRowAt } from '../formula';
import { type Box, type Item, type Row, token } from '../items-of';
import type { Command } from '../signs';
import { COMMANDS, SUFFIX_WORDS, WHOLE_WORDS, commandNamed, completionsOf, variantsOf } from './symbols';
import { present } from '../../../../../core/platform/present';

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

export const plain = (state: Editing, more: Partial<Editing>): Editing => {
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
export function replaced(state: Editing, start: number, end: number, items: readonly Item[], caret?: Caret): Editing {
  const row = withRowAt(state.row, state.caret.path, now => [...now.slice(0, start), ...items, ...now.slice(end)]);
  return plain(state, { row, caret: caret ?? { path: state.caret.path, at: start + items.length } });
}

/* the state with the selection taken out, the caret where it was; and what was taken */
export function takeSelection(state: Editing): { state: Editing; taken: Item[] } {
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

export const LETTER = /^\p{L}$/u;
export const DIGIT = /^[0-9]$/;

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
export function textTyped(state: Editing, character: string): Editing {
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

export const numberBefore = (state: Editing): boolean => {
  const before = caretRow(state)[state.caret.at - 1];
  return before?.kind === 'token' && before.tag === 'mn';
};

/* a digit: a number goes on where one is before the caret */
export function digitTyped(state: Editing, digit: string): Editing {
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
/* Where typing goes on in a script that was left. */
export function resumeScript(state: Editing, character: string): Editing | undefined {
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
export function letterTyped(state: Editing, letter: string, commands: readonly Command[]): Editing {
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

/* the sign just before the caret may be cycled through its look-alikes with Tab */
export function withVariant(state: Editing): Editing {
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
