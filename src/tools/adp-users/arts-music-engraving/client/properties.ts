/* What the Properties say of a note, chord or rest that is marked in the drawing (etalii.adp spec 120, FR-029, FR-030,
   FR-036): what it is, its pitches as the score's language names them, its duration and its marks, each changed there
   as an edit of the text where the music is written, and the file and line that is. */
import type { Choice, DeepReadonly, PropRow, PropSheet, Sheets } from '../../../../core/client/common/tool/kit';
import {
  addMark,
  durationText,
  removeMarks,
  setDuration,
  setLyrics,
  setPitches,
  staffOfEvent,
  toRests,
  verseText,
  type Texts,
} from '../format/edit';
import { MARKS, markLabel } from '../format/marks';
import { marksOf, nameOf, pitchOf } from '../format/pitch';
import { eventsOf } from '../model/place';
import type { MusicEvent, Pitch } from '../model/types';
import { fromText } from './engrave/signs';
import { edit } from './operations';
import { repick, scoreOf, selectedFroms } from './shared';

type Doc = { text: string };
const KINDS: Partial<Record<MusicEvent['kind'], string>> = {
  note: 'Note',
  chord: 'Chord',
  rest: 'Rest',
  fullBarRest: 'Rest of whole bars',
  spacer: 'Spacer',
};
const NAMES: Record<number, string> = {
  [-1]: 'Breve',
  0: 'Whole',
  1: 'Half',
  2: 'Quarter',
  3: 'Eighth',
  4: 'Sixteenth',
  5: 'Thirty-second',
  6: 'Sixty-fourth',
};
/* the durations the Properties choose from: each with no dot and with one */
export const DURATIONS: readonly Choice[] = Object.entries(NAMES)
  .map(([log, name]) => [Number(log), name] as const)
  .sort((a, b) => a[0] - b[0])
  .flatMap(([log, name]) => [
    [durationText(log, 0), name] as const,
    [durationText(log, 1), `Dotted ${name.toLowerCase()}`] as const,
  ]);
/* a duration as written (8.) as its log and dots */
export function durationOfText(text: string): { log: number; dots: number } | undefined {
  const found = /^(\d+|\\breve)(\.*)$/.exec(text);
  if (!found) return undefined;
  const log = found[1] === '\\breve' ? -1 : Math.log2(Number(found[1]));
  return Number.isInteger(log) ? { log, dots: found[2]!.length } : undefined;
}
/* pitches typed as LilyPond writes them outside \relative, in the score's language: fis'' or e'' g'' */
export function pitchesOfText(text: string, language: string): Pitch[] | undefined {
  const pitches: Pitch[] = [];
  for (const word of text.trim().replace(/[<>]/g, ' ').split(/\s+/).filter(Boolean)) {
    const found = /^([a-z-]+?)([',]*)$/.exec(word);
    const marks = found ? [...found[2]!].reduce((sum, mark) => sum + (mark === "'" ? 1 : -1), 0) : 0;
    const pitch = found ? pitchOf(found[1]!, marks, language) : undefined;
    if (!pitch) return undefined;
    pitches.push(pitch);
  }
  return pitches.length ? pitches : undefined;
}

export function signSheet(doc: DeepReadonly<Doc>, element: string, sheets: Sheets<Doc>): PropSheet | null {
  const froms = selectedFroms(element);
  if (froms.length > 1) return severalSheet(doc, froms, sheets);
  const from = froms[0];
  if (!from) return null;
  const { host, item, locked } = sheets;
  const read = scoreOf(host, item, doc.text);
  const event = read.score.books
    .flatMap(book => book.scores)
    .flatMap(score => eventsOf(score.music))
    .find(one => fromText(one) === from);
  /* what an edit just selected where the score's new text is still on its way */
  if (!event) return { icon: 'music', title: 'Note', subtitle: 'Being read', groups: [] };
  const language = read.score.language;
  const change = (label: string, by: (texts: Texts) => ReturnType<typeof setDuration>): void =>
    void edit(host, item, doc.text, label, by, froms => repick(item, froms));
  const pitched = event.kind === 'note' || event.kind === 'chord';
  const pitches = (event.notes ?? []).map(note => nameOf(note.pitch, language) + marksOf(note.pitch.octave));
  const written = event.marks
    .filter(mark => mark.kind !== 'beam')
    .map(mark => read.texts.get(mark.from.file)?.slice(mark.from.start, mark.from.end) ?? '')
    .filter(Boolean);
  const music: PropRow[] = [];
  if (pitched || event.kind === 'rest')
    music.push([
      pitches.length > 1 ? 'Pitches' : 'Pitch',
      {
        field: pitches.join(' '),
        hint: event.kind === 'rest' ? 'A pitch makes it a note' : undefined,
        lock: locked,
        set: value => {
          const wanted = pitchesOfText(value, language);
          if (!wanted) {
            host.problems.failed(item, `"${value}" is no pitch of LilyPond: write it as c'' or fis' a'.`);
            return;
          }
          change('Set pitch', texts => setPitches(texts, from, wanted));
        },
      },
    ]);
  if (event.duration && event.kind !== 'spacer') {
    const now = durationText(event.duration.log, event.duration.dots);
    music.push([
      'Duration',
      {
        field: now,
        options: DURATIONS.some(([value]) => value === now) ? DURATIONS : [[now, now], ...DURATIONS],
        lock: locked,
        set: value => {
          const wanted = durationOfText(value);
          if (wanted) change('Set duration', texts => setDuration(texts, [from], wanted.log, wanted.dots));
        },
      },
    ]);
  }
  if (event.bars) music.push(['Bars', String(event.bars)]);
  music.push(['Bar', String(event.bar)]);
  if (event.kind !== 'spacer')
    music.push([
      'Marks',
      {
        many: written.map(one => [one, markLabel(one)] as const),
        options: MARKS.filter(([one]) => !written.includes(one)).map(([one, label]) => [one, label] as const),
        lock: locked,
        add: value => change('Add mark', texts => addMark(texts, [from], value)),
        remove: value => change('Remove mark', texts => removeMarks(texts, [from], { written: value })),
      },
    ]);
  if (pitched && !locked)
    music.push([
      '',
      { action: 'Make rest', icon: 'eraser', run: () => change('Make rest', texts => toRests(texts, [from])) },
    ]);
  /* the staff it is on, and the verses sung to it, each typed as its words; an empty last one adds a verse */
  const staff = staffOfEvent(read.score, from);
  const verses = staff?.lyrics.filter(one => one.syllables.length) ?? [];
  const verseRow = (at: number): PropRow => [
    verses.length === 0 && at === 0 ? 'Lyrics' : `Verse ${at + 1}`,
    {
      field: verses[at] ? verseText(read.texts, verses[at]) : '',
      hint: verses[at] ? undefined : 'Words sung to the notes: syl -- la -- bles',
      lock: locked,
      set: value => change('Set lyrics', texts => setLyrics(texts, from, at, value)),
    },
  ];
  const staffRows: PropRow[] = staff
    ? [
        ['Instrument', staff.instrument || 'No name'],
        ...verses.map((_, at) => verseRow(at)),
        ...(staff.ends !== undefined ? [verseRow(verses.length)] : []),
      ]
    : [];
  return {
    icon: 'music',
    title: KINDS[event.kind] ?? 'Note',
    subtitle: `Bar ${event.bar}`,
    groups: [
      ['Music', music],
      staffRows.length ? ['Staff', staffRows] : false,
      [
        'Defined in',
        [
          ['File', event.from.file || item.name],
          ['Line', String(event.from.line)],
        ],
      ],
    ],
  };
}

/* what the Properties say of several notes, chords and rests selected at once: how many, and what is set on all of them:
   a duration, a mark, or rests in their place */
function severalSheet(doc: DeepReadonly<Doc>, froms: readonly string[], sheets: Sheets<Doc>): PropSheet {
  const { host, item, locked } = sheets;
  const change = (label: string, by: (texts: Texts) => ReturnType<typeof setDuration>): void =>
    void edit(host, item, doc.text, label, by, froms => repick(item, froms));
  return {
    icon: 'music',
    title: `${froms.length} selected`,
    subtitle: 'Notes, chords and rests',
    groups: [
      [
        'Music',
        [
          [
            'Duration',
            {
              field: '',
              differs: true,
              options: DURATIONS,
              lock: locked,
              set: value => {
                const wanted = durationOfText(value);
                if (wanted) change('Set duration', texts => setDuration(texts, froms, wanted.log, wanted.dots));
              },
            },
          ],
          [
            'Add mark',
            {
              field: '',
              hint: 'Choose a mark for all of them',
              options: MARKS.map(([one, label]) => [one, label] as const),
              lock: locked,
              set: value => value && change('Add mark', texts => addMark(texts, froms, value)),
            },
          ],
          ...(locked
            ? []
            : [
                [
                  '',
                  {
                    action: 'Make rests',
                    icon: 'eraser',
                    run: () => change('Make rests', texts => toRests(texts, froms)),
                  },
                ] as PropRow,
              ]),
        ],
      ],
    ],
  };
}
