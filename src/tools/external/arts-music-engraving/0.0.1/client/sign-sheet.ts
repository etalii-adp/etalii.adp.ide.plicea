/* The properties of a sign of a score, and of several that are chosen. */
import type { Mark } from '../format/types';
import type { Choice, DeepReadonly, PropRow, PropSheet, Sheets } from '../../../../../core/client/portal/tool/kit';
import { DURATIONS, type Doc, KINDS, durationOfText, lastOf, pitchesOfText, timeOf } from './properties';
import { repick, scoreOf, selectedFroms } from './shared';
import { eventsOf } from '../format/place-score';
import { fromText } from './engrave/signs';
import { type Texts, durationText } from '../format/reading/settled';
import { addMark, removeMarks, setDuration, setPitches, toRests } from '../format/reading/pitches-and-durations';
import { edit } from './operations';
import { marksOf, nameOf, pitchOf } from '../format/pitch';
import { MARKS, markLabel } from '../format/marks';
import {
  CLEFS,
  setClef,
  setDirection,
  setKey,
  setLyrics,
  setStaffName,
  setTime,
  staffOfEvent,
  verseText,
} from '../format/reading/staves-and-signs';
import { present } from '../../../../../core/platform/present';

const clefName = (clef: string): string => clef.replace(/_8$/, ' 8 below').replace(/^./, first => first.toUpperCase());
/* the keys of the Properties, by their tonic in Dutch names and their mode, by fifths */
const KEYS: ReadonlyArray<readonly [string, 'major' | 'minor']> = [
  ...'ces ges des as es bes f c g d a e b fis cis'.split(' ').map(name => [name, 'major'] as const),
  ...'as es bes f c g d a e b fis cis gis dis ais'.split(' ').map(name => [name, 'minor'] as const),
];
/* the marks whose place above or below the Properties set, and their names */
const PLACED: Partial<Record<Mark['kind'], string>> = {
  slur: 'Slur',
  phrasingSlur: 'Phrasing slur',
  hairpin: 'Hairpin',
  text: 'Text',
  fingering: 'Fingering',
};
const DIRECTIONS: readonly Choice[] = [
  ['default', 'Where LilyPond puts it'],
  ['up', 'Above'],
  ['down', 'Below'],
];

/* The property sheet of what is picked in the score, one sign or several, or nothing where nothing is. */
export function signSheet(doc: DeepReadonly<Doc>, element: string, sheets: Sheets<Doc>): PropSheet | null {
  const froms = selectedFroms(element);
  if (froms.length > 1) {
    return severalSheet(doc, froms, sheets);
  }
  const from = froms[0];
  if (!from) {
    return null;
  }
  const { host, item, locked } = sheets;
  const read = scoreOf(host, item, doc.text);
  const event = read.score.books
    .flatMap(book => book.scores)
    .flatMap(score => eventsOf(score.music))
    .find(one => fromText(one) === from);
  /* what an edit just selected where the score's new text is still on its way */
  if (!event) {
    return { icon: 'music', title: 'Note', subtitle: 'Being read', groups: [] };
  }
  const language = read.score.language;
  const change = (label: string, by: (texts: Texts) => ReturnType<typeof setDuration>): void =>
    void edit(host, item, doc.text, label, by, froms => {
      repick(item, froms);
    });
  const pitched = event.kind === 'note' || event.kind === 'chord';
  const pitches = (event.notes ?? []).map(note => nameOf(note.pitch, language) + marksOf(note.pitch.octave));
  const written = event.marks
    .filter(mark => mark.kind !== 'beam')
    .map(mark => read.texts.get(mark.from.file)?.slice(mark.from.start, mark.from.end) ?? '')
    .filter(Boolean);
  const music: PropRow[] = [];
  if (pitched || event.kind === 'rest') {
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
  }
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
          if (wanted) {
            change('Set duration', texts => setDuration(texts, [from], wanted.log, wanted.dots));
          }
        },
      },
    ]);
  }
  if (event.bars) {
    music.push(['Bars', String(event.bars)]);
  }
  music.push(['Bar', String(event.bar)]);
  if (event.kind !== 'spacer') {
    music.push([
      'Marks',
      {
        many: written.map(one => [one, markLabel(one)] as const),
        options: MARKS.filter(([one]) => !written.includes(one)).map(([one, label]) => [one, label] as const),
        lock: locked,
        add: value => {
          change('Add mark', texts => addMark(texts, [from], value));
        },
        remove: value => {
          change('Remove mark', texts => removeMarks(texts, [from], { written: value }));
        },
      },
    ]);
  }
  if (pitched && !locked) {
    music.push([
      '',
      {
        action: 'Make rest',
        icon: 'eraser',
        run: () => {
          change('Make rest', texts => toRests(texts, [from]));
        },
      },
    ]);
  }
  /* the staff it is on, and the verses sung to it, each typed as its words; an empty last one adds a verse */
  const staff = staffOfEvent(read.score, from);
  const verses = staff?.lyrics.filter(one => one.syllables.length) ?? [];
  const verseRow = (at: number): PropRow => [
    verses.length === 0 && at === 0 ? 'Lyrics' : `Verse ${at + 1}`,
    {
      field: verses[at] ? verseText(read.texts, verses[at]) : '',
      hint: verses[at] ? undefined : 'Words sung to the notes: syl -- la -- bles',
      lock: locked,
      set: value => {
        change('Set lyrics', texts => setLyrics(texts, from, at, value));
      },
    },
  ];
  const voice = staff?.voices.find(one => one.events.includes(event));
  const staffRows: PropRow[] = staff
    ? [
        [
          'Instrument',
          {
            field: staff.instrument ?? '',
            hint: 'The name before the staff',
            lock: locked,
            set: value => {
              change('Set instrument', texts => setStaffName(texts, from, 'instrument', value));
            },
          },
        ],
        [
          'Short name',
          {
            field: staff.shortInstrument ?? '',
            hint: 'The name before the later systems',
            lock: locked,
            set: value => {
              change('Set short name', texts => setStaffName(texts, from, 'short', value));
            },
          },
        ],
        ...(voice
          ? [
              [
                'Clef',
                {
                  field: lastOf(voice, event, 'clef')?.value ?? 'treble',
                  options: CLEFS.map(clef => [clef, clefName(clef)] as const),
                  lock: locked,
                  set: (value: string) => {
                    change('Set clef', texts => setClef(texts, from, value));
                  },
                },
              ] as PropRow,
            ]
          : []),
        ...verses.map((_, at) => verseRow(at)),
        ...(staff.ends !== undefined ? [verseRow(verses.length)] : []),
      ]
    : [];
  /* the key and the time from this bar on, as they are written at its start in the voice, or as they hold there */
  const keyNow = voice && lastOf(voice, event, 'key');
  const keyText = keyNow?.notes?.[0]
    ? `${nameOf(keyNow.notes[0].pitch, language)} ${keyNow.value === 'minor' ? 'minor' : 'major'}`
    : `${nameOf({ step: 0, alter: 0, octave: 0 }, language)} major`;
  const keys = KEYS.map(([name, mode]) => {
    const pitch = present(pitchOf(name, 0, 'nederlands'), "pitchOf(name, 0, 'nederlands')");
    return [`${nameOf(pitch, language)} ${mode}`, `${nameOf(pitch, language)} ${mode}`] as const;
  });
  const timeNow = staff ? timeOf(staff, event) : '4/4';
  const barRows: PropRow[] = voice
    ? [
        [
          'Key',
          {
            field: keyText,
            options: keys.some(([one]) => one === keyText) ? keys : [[keyText, keyText], ...keys],
            lock: locked,
            set: value => {
              const [name, mode] = value.split(' ');
              const tonic = name ? pitchOf(name, 0, language) : undefined;
              if (tonic) {
                change('Set key', texts => setKey(texts, from, tonic, mode === 'minor' ? 'minor' : 'major'));
              }
            },
          },
        ],
        [
          'Time',
          {
            field: timeNow,
            hint: '3/4',
            lock: locked,
            set: value => {
              const found = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(value);
              if (!found) {
                host.problems.failed(item, `"${value}" is no time: write it as 3/4 or 6/8.`);
                return;
              }
              change('Set time', texts => setTime(texts, from, Number(found[1]), Number(found[2])));
            },
          },
        ],
      ]
    : [];
  /* the slurs, hairpins, texts and fingerings that start on it, each above, below or where LilyPond puts it */
  const spanRows: PropRow[] = event.marks
    .filter(mark => PLACED[mark.kind] && !(mark.value === 'end' || mark.value === '!'))
    .map(mark => [
      present(PLACED[mark.kind], 'PLACED[mark.kind]'),
      {
        field: mark.direction,
        options: DIRECTIONS,
        lock: locked,
        set: value => {
          change('Set direction', texts =>
            setDirection(texts, from, fromText(mark), value as 'up' | 'down' | 'default'),
          );
        },
      },
    ]);
  if (event.duration && event.duration.factor.n !== event.duration.factor.d) {
    spanRows.push(['Tuplet', `${event.duration.factor.d}:${event.duration.factor.n}`]);
  }
  return {
    icon: 'music',
    title: KINDS[event.kind] ?? 'Note',
    subtitle: `Bar ${event.bar}`,
    groups: [
      ['Music', music],
      staffRows.length ? ['Staff', staffRows] : false,
      barRows.length ? [`Bar ${event.bar}`, barRows] : false,
      spanRows.length ? ['Spans', spanRows] : false,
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
    void edit(host, item, doc.text, label, by, froms => {
      repick(item, froms);
    });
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
                if (wanted) {
                  change('Set duration', texts => setDuration(texts, froms, wanted.log, wanted.dots));
                }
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
              set: value => {
                if (value) {
                  change('Add mark', texts => addMark(texts, froms, value));
                }
              },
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
                    run: () => {
                      change('Make rests', texts => toRests(texts, froms));
                    },
                  },
                ] as PropRow,
              ]),
        ],
      ],
    ],
  };
}
