/* What the template toolbox.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import { type Texts, type Edited, scoreOfTexts } from '../format/reading/settled';
import { startOfEmpty, addAfter } from '../format/edit';
import { addMark } from '../format/reading/pitches-and-durations';
import { selectedFroms } from './shared';
import type { Pitch } from '../format/types';
import { eventsOf } from '../format/place-score';

/* what the Toolbox says of an entry it adds: which, what is selected, and where on the page it was dropped */
interface Adding {
  readonly entry: string;
  readonly picked: string;
  readonly dropped?: { readonly x: number; readonly y: number } | undefined;
}

export const NOTE = 'note:';

export const REST = 'rest:';

export const MARK = 'mark:';

/* the signs of SMuFL each entry is drawn with */
export const NOTES: ReadonlyArray<readonly [log: number, label: string, note: string, rest: string]> = [
  [0, 'Whole', '', ''],
  [1, 'Half', '', ''],
  [2, 'Quarter', '', ''],
  [3, 'Eighth', '', ''],
  [4, 'Sixteenth', '', ''],
  [5, 'Thirty-second', '', ''],
];

const MARK_SIGNS: Readonly<Record<string, string>> = {
  '-.': '',
  '-!': '',
  '->': '',
  '--': '',
  '-^': '',
  '-_': '',
  '\\fermata': '',
  '\\trill': '',
  '\\turn': '',
  '\\mordent': '',
  '\\prall': '',
  '\\<': '',
  '\\>': '',
};

const DYNAMIC_LETTERS: Readonly<Record<string, string>> = {
  p: '',
  m: '',
  f: '',
  r: '',
  s: '',
  z: '',
};

export const signOfMark = (written: string): string | undefined =>
  MARK_SIGNS[written] ??
  (/^\\[pmfrsz]+$/.test(written)
    ? Array.from(written.slice(1))
        .map(letter => DYNAMIC_LETTERS[letter])
        .join('')
    : undefined);

/* what an entry of the Toolbox does to a score, on the sign it was dropped on, else on what is selected: a mark is
   written on each, and a note or rest is added after the last, a note at that one's pitch (or the c above middle c
   after a rest); on an empty score, with nothing selected, a note or rest fills its first bar */
export function entryEdit(texts: Texts, adding: Adding, under: string | undefined): Edited {
  const empty = adding.entry.startsWith(MARK) ? undefined : startOfEmpty(texts);
  const chosen = under ? [under] : selectedFroms(adding.picked);
  const froms = chosen.length || !empty ? chosen : [empty];
  if (!froms.length) {
    return { refused: 'Select a note first, or drop the entry on one.' };
  }
  if (adding.entry.startsWith(MARK)) {
    return addMark(texts, froms, adding.entry.slice(MARK.length));
  }
  const log = Number(adding.entry.slice(adding.entry.indexOf(':') + 1));
  const last = lastOf(texts, froms);
  if (!last) {
    return { refused: 'What is selected is no note, chord or rest.' };
  }
  const pitch: Pitch | null = adding.entry.startsWith(NOTE) ? (last.pitch ?? { step: 0, alter: 0, octave: 1 }) : null;
  return addAfter(texts, last.from, pitch, log, 0);
}

/* the last of the signs named in the order of the score, and its first pitch */
function lastOf(texts: Texts, froms: readonly string[]): { from: string; pitch?: Pitch | undefined } | undefined {
  const score = scoreOfTexts(texts);
  let best: { from: string; pitch?: Pitch | undefined; start: number } | undefined;
  for (const book of score.books) {
    for (const one of book.scores) {
      for (const event of eventsOf(one.music)) {
        const from = `${event.from.file}:${event.from.start}:${event.from.end}`;
        if (!froms.includes(from)) {
          continue;
        }
        if (!best || event.from.start > best.start) {
          best = { from, pitch: event.notes?.[0]?.pitch, start: event.from.start };
        }
      }
    }
  }
  return best && { from: best.from, pitch: best.pitch };
}
