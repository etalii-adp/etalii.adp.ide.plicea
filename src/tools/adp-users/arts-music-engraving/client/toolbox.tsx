/* What the Toolbox offers a score (etalii.adp spec 120, FR-031, FR-032): notes and rests of each duration, added after
   the note they are dropped on or the last one selected; and articulations, ornaments, dynamics, hairpins and ties,
   written on the notes they are dropped on or on those selected. Each entry is drawn with its sign of Bravura, the font
   the pages are engraved in, once the engraver is loaded. */
import type { VNode } from 'preact';
import type { ToolboxGroup } from '../../../../core/client/common/tool/kit';
import { addAfter, addMark, scoreOfTexts, startOfEmpty, type Edited, type Texts } from '../format/edit';
import { MARKS, type MarkGroup } from '../format/marks';
import { eventsOf } from '../model/place';
import type { Pitch } from '../model/types';
import { selectedFroms } from './shared';

/* what the Toolbox says of an entry it adds: which, what is selected, and where on the page it was dropped */
interface Adding {
  readonly entry: string;
  readonly picked: string;
  readonly dropped?: { readonly x: number; readonly y: number };
}

const NOTE = 'note:';
const REST = 'rest:';
const MARK = 'mark:';

/* the signs of SMuFL each entry is drawn with */
const NOTES: readonly (readonly [log: number, label: string, note: string, rest: string])[] = [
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
const signOfMark = (written: string): string | undefined =>
  MARK_SIGNS[written] ??
  (/^\\[pmfrsz]+$/.test(written) ? [...written.slice(1)].map(letter => DYNAMIC_LETTERS[letter]).join('') : undefined);

const glyph = (text: string): VNode => <span class="me-glyph">{text}</span>;

/* the groups of the Toolbox */
export const toolboxGroups = (): readonly ToolboxGroup[] => [
  {
    title: 'Notes',
    two: true,
    entries: NOTES.map(([log, label, note]) => ({ id: `${NOTE}${log}`, label, drawing: glyph(note) })),
  },
  {
    title: 'Rests',
    two: true,
    folded: true,
    entries: NOTES.map(([log, label, , rest]) => ({
      id: `${REST}${log}`,
      label: `${label} rest`,
      drawing: glyph(rest),
    })),
  },
  ...(
    ['Articulations', 'Ornaments', 'Dynamics', 'Hairpins', 'Ties and slurs'] as const satisfies readonly MarkGroup[]
  ).map((group): ToolboxGroup => ({
    title: group,
    two: true,
    folded: group !== 'Articulations' && group !== 'Dynamics',
    entries: MARKS.filter(([, , of]) => of === group).map(([written, label]) => {
      const sign = signOfMark(written);
      return sign
        ? { id: `${MARK}${written}`, label, drawing: glyph(sign) }
        : { id: `${MARK}${written}`, label, icon: 'line-curve' };
    }),
  })),
];

/* what an entry of the Toolbox does to a score, on the sign it was dropped on, else on what is selected: a mark is
   written on each, and a note or rest is added after the last, a note at that one's pitch (or the c above middle c
   after a rest); on an empty score, with nothing selected, a note or rest fills its first bar */
export function entryEdit(texts: Texts, adding: Adding, under: string | undefined): Edited {
  const empty = adding.entry.startsWith(MARK) ? undefined : startOfEmpty(texts);
  const chosen = under ? [under] : selectedFroms(adding.picked);
  const froms = chosen.length || !empty ? chosen : [empty];
  if (!froms.length) return { refused: 'Select a note first, or drop the entry on one.' };
  if (adding.entry.startsWith(MARK)) return addMark(texts, froms, adding.entry.slice(MARK.length));
  const log = Number(adding.entry.slice(adding.entry.indexOf(':') + 1));
  const last = lastOf(texts, froms);
  if (!last) return { refused: 'What is selected is no note, chord or rest.' };
  const pitch: Pitch | null = adding.entry.startsWith(NOTE) ? (last.pitch ?? { step: 0, alter: 0, octave: 1 }) : null;
  return addAfter(texts, last.from, pitch, log, 0);
}

/* the last of the signs named in the order of the score, and its first pitch */
function lastOf(texts: Texts, froms: readonly string[]): { from: string; pitch?: Pitch } | undefined {
  const score = scoreOfTexts(texts);
  let best: { from: string; pitch?: Pitch; start: number } | undefined;
  for (const book of score.books)
    for (const one of book.scores)
      for (const event of eventsOf(one.music)) {
        const from = `${event.from.file}:${event.from.start}:${event.from.end}`;
        if (!froms.includes(from)) continue;
        if (!best || event.from.start > best.start)
          best = { from, pitch: event.notes?.[0]?.pitch, start: event.from.start };
      }
  return best && { from: best.from, pitch: best.pitch };
}
