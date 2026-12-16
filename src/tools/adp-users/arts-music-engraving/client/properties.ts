/* What the Properties say of a note, chord or rest that is marked in the drawing (etalii.adp spec 120, FR-029): what it
   is, its pitches as the score's language names them, its duration and bar, its marks, and the file and line it is
   written at. Changing them comes with the editing of the score (etalii.adp spec 120, part G). */
import type { DeepReadonly, PropSheet, Sheets } from '../../../../core/client/common/tool/kit';
import { marksOf, nameOf } from '../format/pitch';
import { eventsOf } from '../model/place';
import type { Duration, MusicEvent } from '../model/types';
import { fromText } from './engrave/signs';
import { fromOfSign, scoreOf } from './shared';

const KINDS: Partial<Record<MusicEvent['kind'], string>> = {
  note: 'Note',
  chord: 'Chord',
  rest: 'Rest',
  fullBarRest: 'Rest of whole bars',
  spacer: 'Spacer',
};
const DURATIONS: Record<number, string> = {
  [-3]: 'Maxima',
  [-2]: 'Longa',
  [-1]: 'Breve',
  0: 'Whole',
  1: 'Half',
  2: 'Quarter',
  3: 'Eighth',
  4: 'Sixteenth',
  5: 'Thirty-second',
  6: 'Sixty-fourth',
  7: 'Hundred twenty-eighth',
};
const DOTS = ['', 'Dotted ', 'Double dotted ', 'Triple dotted '];
const durationOf = (duration: Duration): string => {
  const name = DURATIONS[duration.log] ?? '';
  const dotted = duration.dots ? `${DOTS[duration.dots] ?? `${duration.dots} dots `}${name.toLowerCase()}` : name;
  const { n, d } = duration.factor;
  return n === d ? dotted : `${dotted} × ${n}/${d}`;
};

export function signSheet(
  doc: DeepReadonly<{ text: string }>,
  element: string,
  sheets: Sheets<{ text: string }>,
): PropSheet | null {
  const from = fromOfSign(element);
  if (!from) return null;
  const read = scoreOf(sheets.host, sheets.item, doc.text);
  const event = read.score.books
    .flatMap(book => book.scores)
    .flatMap(score => eventsOf(score.music))
    .find(one => fromText(one) === from);
  if (!event) return null;
  const language = read.score.language;
  const pitches = (event.notes ?? []).map(note => nameOf(note.pitch, language) + marksOf(note.pitch.octave));
  const marks = event.marks.filter(mark => mark.kind !== 'beam').map(mark => `${mark.kind} ${mark.value}`.trim());
  return {
    icon: 'music',
    title: KINDS[event.kind] ?? 'Note',
    subtitle: `Bar ${event.bar}`,
    groups: [
      [
        'Music',
        [
          ...(pitches.length
            ? [[pitches.length > 1 ? 'Pitches' : 'Pitch', pitches.join(' ')] as [string, string]]
            : []),
          ...(event.duration ? [['Duration', durationOf(event.duration)] as [string, string]] : []),
          ...(event.bars ? [['Bars', String(event.bars)] as [string, string]] : []),
          ['Bar', String(event.bar)],
          ...(marks.length ? [['Marks', marks.join(', ')] as [string, string]] : []),
        ],
      ],
      [
        'Defined in',
        [
          ['File', event.from.file || sheets.item.name],
          ['Line', String(event.from.line)],
        ],
      ],
    ],
  };
}
