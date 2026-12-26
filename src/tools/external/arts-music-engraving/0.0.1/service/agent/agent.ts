/* What a score of LilyPond offers the agent a person set (etalii.adp spec 120, FR-050, contracts/agent.md): its books,
   staves and bars, the events of bars, and the functions that change it as the Properties, the Toolbox and the context
   menu of the designer do, through the same edits (format/edit.ts). Every function takes things of their own kinds: a
   staff its number, a pitch a step, an alteration and an octave, a duration one of the values of a note, a place a bar
   and the number of the note in it. Only read_music, write_music and add_part speak LilyPond: a part, a verse or a
   chorus read and written whole, in absolute pitches, so that a song takes a few calls rather than one per bar. A function works on the file of one item: the
   music a score includes from another file is changed on that file's own item. Each change answers the problems it
   caused. Nothing here reads a disk. */
import type {
  AgentForm,
  AgentFunction,
  AgentParameter,
  AgentSchema,
} from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, numberArg, textArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import {
  addAfter,
  addMark,
  addSlur,
  fromKey,
  lengthOfMusic,
  musicOf,
  writeMusic,
  makeChord,
  removeMarks,
  scoreOfTexts,
  setDuration,
  setLyrics,
  setClef,
  addStaff,
  removeStaff,
  setDirection,
  setKey,
  setPitches,
  setStaffName,
  setTime,
  splitVoices,
  CLEFS,
  toRests,
  transpose,
  type Edited,
  type Texts,
} from '../../format/edit';
import { drumAt, DRUMS, pitchOfDrum } from '../../format/drums';
import { MARKS } from '../../format/marks';
import { readLily } from '../../format/syntax';
import { add, rational, text as rationalText, sub, type Rational } from '../../model/rational';
import type { Book, MusicEvent, Pitch, Score, ScoreMusic, Staff, StaffGroup } from '../../model/types';
import { meta } from './meta';
import { present } from '../../../../../../core/platform/present';
import { asText } from '../../../../../../core/platform/as-text';

type Doc = string;
type Args = Readonly<Record<string, unknown>>;

const STEPS = ['c', 'd', 'e', 'f', 'g', 'a', 'b'] as const;
const DURATIONS = ['1', '2', '4', '8', '16', '32', '64', '128'] as const;
const MUSIC = new Set(['note', 'chord', 'rest', 'fullBarRest']);
const HEADER_FIELDS = [
  'title',
  'subtitle',
  'subsubtitle',
  'composer',
  'arranger',
  'poet',
  'opus',
  'piece',
  'instrument',
  'dedication',
  'meter',
  'copyright',
  'tagline',
] as const;

/* the parameters every function of a place in the music shares */
const BOOK: AgentParameter = {
  type: 'integer',
  minimum: 1,
  description: 'The book, from 1, as read_score numbers them; 1 where the score has one.',
};
const STAFF: AgentParameter = {
  type: 'integer',
  minimum: 1,
  description: 'The staff: its number from 1 from the top, as read_score lists them (Staff 1, Staff 2).',
};
const PLACE: AgentParameter = {
  type: 'object',
  description: 'A note, chord or rest: the bar it is in, and its number in that bar from 1, as read_bars gives it.',
  properties: {
    bar: { type: 'integer', minimum: 0, description: 'The bar number; 0 is an upbeat.' },
    index: { type: 'integer', minimum: 1, description: 'Its number in the bar, from 1.' },
  },
  required: ['bar', 'index'],
};
const PITCH: AgentSchema = {
  type: 'object',
  description: 'A pitch: its step, its alteration in semitones and its octave, 4 being the octave of middle C.',
  properties: {
    step: { type: 'string', enum: [...STEPS], description: 'The step, c to b.' },
    alter: { type: 'integer', minimum: -2, maximum: 2, description: '-1 flat, 1 sharp, -2 and 2 double; 0 none.' },
    octave: { type: 'integer', minimum: 0, maximum: 9, description: 'The octave in scientific pitch: C4 is middle C.' },
  },
  required: ['step', 'octave'],
};
const DURATION: AgentParameter = {
  type: 'integer',
  minimum: 1,
  maximum: 128,
  description: 'The value of the note: 1 whole, 2 half, 4 quarter, 8 eighth, 16, 32, 64 or 128.',
};
/* the drums of \drummode, by LilyPond's short and long names */
const DRUM_LIST: AgentParameter = {
  type: 'array',
  maxItems: 8,
  items: { type: 'string', enum: [...DRUMS.keys()] },
  description:
    'On a staff of drums, in place of pitches: the drums struck at once, by their LilyPond names (bd bass drum, sn snare, hh closed hi-hat, hho open hi-hat, hhp pedal hi-hat, cymc crash, cymr ride, tomh, tommh, tomml, toml, tomfh, tomfl toms, ss side stick, cb cowbell, tamb tambourine).',
};
/* the pitches drums are drawn at, on a staff that has drums; refused on another */
function drumsOf(staff: Staff, names: unknown): Pitch[] {
  if (!Array.isArray(names)) {
    throw new Error('drums is a list of drum names.');
  }
  if (!names.length) {
    return [];
  }
  if (staff.kind !== 'DrumStaff' && !staff.voices.some(voice => voice.events.some(event => event.drums))) {
    throw new Error(`${staffName(staff)} is no staff of drums: give pitches, or add a staff with clef percussion.`);
  }
  return names.map(name => {
    const drum = typeof name === 'string' ? DRUMS.get(name) : undefined;
    if (!drum) {
      throw new Error(`${String(name)} is no drum LilyPond knows.`);
    }
    return pitchOfDrum(drum);
  });
}
const DOTS: AgentParameter = { type: 'integer', minimum: 0, maximum: 2, description: 'Its dots, 0 to 2.' };

/* ---- reading ---- */

/* the staves of a staff group, from the top */
const stavesOf = (group: StaffGroup): Staff[] =>
  group.children.flatMap(child => (child.type === 'group' ? stavesOf(child) : [child]));

/* a staff of a score, by its number from 1 */
function staffOf(music: ScoreMusic, number: number): Staff {
  const staves = stavesOf(music.music);
  const found = staves[number - 1];
  if (found) {
    return found;
  }
  throw new Error(
    `There is no staff ${number}. The staves are: ${staves.map((staff, at) => `${at + 1} ${staffName(staff)}`).join(', ')}.`,
  );
}
/* the staff a parameter names by its number */
function staffArg(music: ScoreMusic, args: Args, name = 'staff'): Staff {
  const number = numberArg(args, name, true);
  if (number === undefined) {
    throw new Error(`${name} is the number of a staff, from 1.`);
  }
  return staffOf(music, number);
}
const staffName = (staff: Staff): string => staff.instrument || staff.id;

/* the book asked for, and its music, which is its first score's */
function bookOf(score: Score, args: Args): { book: Book; music: ScoreMusic; number: number } {
  const number = numberArg(args, 'book', true) ?? 1;
  const book = score.books[number - 1];
  if (!book) {
    throw new Error(`The score has ${score.books.length} book${score.books.length === 1 ? '' : 's'}, not ${number}.`);
  }
  const music = book.scores[0];
  if (!music) {
    throw new Error(`Book ${number} has no music.`);
  }
  return { book, music, number };
}

/* the notes, chords and rests of a staff in a bar, its first voice first, as read_bars numbers them */
const eventsInBar = (staff: Staff, bar: number): MusicEvent[] =>
  staff.voices.flatMap(voice =>
    voice.hidden ? [] : voice.events.filter(event => MUSIC.has(event.kind) && !event.grace && event.bar === bar),
  );

/* the event at a place */
function eventAt(staff: Staff, place: unknown, name: string): MusicEvent {
  const { bar, index } = (place ?? {}) as { bar?: number; index?: number };
  if (typeof bar !== 'number' || typeof index !== 'number') {
    throw new Error(`${name} is a bar and an index.`);
  }
  const events = eventsInBar(staff, bar);
  const event = events[index - 1];
  if (!event && !events.length && name === 'after') {
    throw new Error(
      `Bar ${bar} of ${staffName(staff)} has no notes or rests yet: leave out after to add at the end of the staff's music.`,
    );
  }
  if (!event) {
    throw new Error(`Bar ${bar} of ${staffName(staff)} has ${events.length} notes and rests, not ${index}: read it.`);
  }
  return event;
}

/* the first note, chord, rest or empty time of a staff, by which an edit finds the staff */
function firstOfStaff(staff: Staff): MusicEvent {
  const events = staff.voices.flatMap(voice => voice.events);
  const first = events.find(event => MUSIC.has(event.kind)) ?? events.find(event => event.kind === 'spacer');
  if (!first) {
    throw new Error(`${staffName(staff)} has no music to find it by.`);
  }
  return first;
}

/* where music added at the end of a staff follows: its first voice's last note, chord or rest, or, where it has none
   yet, its first empty time, which the music then takes the place of */
function lastMusicOf(staff: Staff): MusicEvent {
  const events = staff.voices[0]?.events ?? [];
  const last = events.filter(event => MUSIC.has(event.kind)).at(-1) ?? events.find(event => event.kind === 'spacer');
  if (!last) {
    throw new Error(`${staffName(staff)} has no music to add to: give after.`);
  }
  return last;
}

/* a pitch as it is said: c#4, bb3 */
const pitchSaid = (pitch: Pitch): string =>
  present(STEPS[pitch.step], 'STEPS[pitch.step]') +
  (pitch.alter > 0 ? '#'.repeat(pitch.alter * 2) : 'b'.repeat(-pitch.alter * 2)) +
  (pitch.octave + 4);
/* a pitch from what the agent gave */
function pitchOf(given: unknown): Pitch {
  const { step, alter = 0, octave } = (given ?? {}) as { step?: string; alter?: number; octave?: number };
  const at = STEPS.indexOf(step as (typeof STEPS)[number]);
  if (at < 0 || typeof octave !== 'number') {
    throw new Error('A pitch is a step c to b and an octave.');
  }
  return { step: at, alter: alter / 2, octave: octave - 4 };
}
const logOf = (duration: unknown): number => {
  const at = typeof duration === 'number' ? DURATIONS.indexOf(String(duration) as (typeof DURATIONS)[number]) : -1;
  if (at < 0) {
    throw new Error(`A duration is one of ${DURATIONS.join(', ')}.`);
  }
  return at;
};

/* an event as read_bars says it */
function eventSaid(event: MusicEvent, index: number): string {
  const what =
    event.kind === 'rest'
      ? 'rest'
      : event.kind === 'fullBarRest'
        ? `rest of ${event.bars ?? 1} bar${(event.bars ?? 1) === 1 ? '' : 's'}`
        : (event.notes ?? [])
            .map(
              note =>
                (event.drums ? (note.drum ?? drumAt(note.pitch)) : pitchSaid(note.pitch)) + (note.tie ? ' tied' : ''),
            )
            .join(' + ');
  const duration = event.duration
    ? ` ${DURATIONS[event.duration.log] ?? `1/${2 ** event.duration.log}`}${'.'.repeat(event.duration.dots)}`
    : '';
  const marks = event.marks.filter(mark => mark.kind !== 'beam').map(mark => `${mark.kind} ${mark.value}`);
  return `${index}. ${what}${duration}${marks.length ? ` [${marks.join(', ')}]` : ''} (line ${event.from.line}${event.from.file ? ` of ${event.from.file}` : ''})`;
}

/* What the agent is told of the document: the score as staves, bars and their notes, or why it cannot be read. */
export function describe(doc: Doc): string {
  const fault = readLily(doc).fault;
  if (fault) {
    return `The file is not whole LilyPond: ${fault.message} (line ${fault.line}). Change it as text first.`;
  }
  const score = scoreOfTexts(new Map([['', doc]]));
  const lines = [
    `Language of pitch names: ${score.language}${score.version ? `, LilyPond ${score.version}` : ''}.`,
    ...Object.entries(score.headers).map(([field, value]) => `${field}: ${value}`),
  ];
  if (score.files.length > 1) {
    lines.push(`Files it includes (each changed on its own item): ${score.files.slice(1).join(', ')}`);
  }
  score.books.forEach((book, at) => {
    lines.push('', `Book ${at + 1}: ${book.headers.title ?? book.title ?? ''}`.trim());
    for (const music of book.scores) {
      lines.push(`  ${music.bars.length} bars, length ${rationalText(music.length)} whole notes.`);
      stavesOf(music.music).forEach((staff, number) => {
        const first = staff.voices[0]?.events ?? [];
        const sign = (kind: string): string => {
          const found = first.find(event => event.kind === kind);
          const tonic = found?.notes?.[0]?.pitch;
          return found
            ? (tonic ? pitchSaid(tonic).replace(/(?:-|(?<![-\d]))\d+$/, '') + ' ' : '') + (found.value ?? '')
            : '';
        };
        lines.push(
          `  Staff ${number + 1}: ${staffName(staff)}; clef ${sign('clef') || 'treble'}, key ${sign('key') || 'c major'}, time ${sign('time') || music.bars[0]?.time || '4/4'}; ${staff.voices.length} voice${staff.voices.length === 1 ? '' : 's'}${staff.lyrics.length ? `, ${staff.lyrics.length} verse${staff.lyrics.length === 1 ? '' : 's'} of lyrics` : ''}`,
        );
      });
    }
  });
  const gaps = [...new Set(score.gaps.map(gap => gap.construct))];
  if (gaps.length) {
    lines.push('', `Kept but not drawn: ${gaps.join(', ')}`);
  }
  if (score.problems.length) {
    lines.push(
      '',
      'Problems:',
      ...score.problems.map(one => `- ${one.severity} line ${one.from.line}: ${one.message}`),
    );
  }
  return lines.join('\n');
}

/* ---- changing ---- */

/* what an edit made, with the problems it caused, or the words of why it was refused */
function done(before: Doc, edited: Edited, said: string, label: string) {
  if (edited.refused !== undefined) {
    throw new Error(edited.refused);
  }
  const after = edited.texts.get('') ?? before;
  if (after === before) {
    return { said: `${said} It was so already; nothing changed.` };
  }
  const known = new Set(scoreOfTexts(new Map([['', before]])).problems.map(one => one.message));
  const caused = scoreOfTexts(new Map([['', after]])).problems.filter(one => !known.has(one.message));
  return {
    document: after,
    said: caused.length
      ? `${said} It caused: ${caused.map(one => `${one.message} (line ${one.from.line})`).join('; ')}.`
      : said,
    label,
  };
}

/* the score of a document, refused where it is not whole LilyPond */
function scoreOf(doc: Doc): { score: Score; texts: Texts } {
  const fault = readLily(doc).fault;
  if (fault) {
    throw new Error(
      `The file is not whole LilyPond (${fault.message}, line ${fault.line}); nothing can be changed in it.`,
    );
  }
  const texts = new Map([['', doc]]);
  return { score: scoreOfTexts(texts), texts };
}

/* the events between two places of a staff, or of whole bars from and to */
function eventsBetween(staff: Staff, from: MusicEvent, to: MusicEvent | undefined): MusicEvent[] {
  if (!to) {
    return [from];
  }
  const all = staff.voices.flatMap(voice => voice.events.filter(event => MUSIC.has(event.kind)));
  const [start, end] = sub(from.at, to.at).n <= 0 ? [from, to] : [to, from];
  return all.filter(event => sub(event.at, start.at).n >= 0 && sub(end.at, event.at).n >= 0);
}

/* where a local event of the document is: only those in its own file can be changed here */
function own(events: readonly MusicEvent[]): string[] {
  const outside = events.find(event => event.from.file !== '');
  if (outside) {
    throw new Error(`That music is written in ${outside.from.file}: change it on the item of that file.`);
  }
  return events.map(fromKey);
}

const markWritten = (kind: string, value: string): string => {
  const group = { articulation: 'Articulations', ornament: 'Ornaments', dynamic: 'Dynamics' }[kind];
  const found = MARKS.find(
    ([written, label, of]) =>
      of === group && (label.toLowerCase() === value.trim().toLowerCase() || written === value.trim()),
  );
  if (!found) {
    throw new Error(
      `${value} is no ${kind} here. They are: ${MARKS.filter(([, , of]) => of === group)
        .map(([, label]) => label)
        .join(', ')}.`,
    );
  }
  return found[0];
};

/* the voice of a staff a parameter names, from 1; the first where not given */
const VOICE: AgentParameter = {
  type: 'integer',
  minimum: 1,
  maximum: 8,
  description: 'The voice of the staff, from 1, as read_score counts them; 1 where not given.',
};
function voiceArg(staff: Staff, args: Args): Staff['voices'][number] {
  const number = numberArg(args, 'voice', true) ?? 1;
  const voice = staff.voices[number - 1];
  if (!voice) {
    throw new Error(
      `${staffName(staff)} has ${staff.voices.length} voice${staff.voices.length === 1 ? '' : 's'}, not ${number}.`,
    );
  }
  return voice;
}
/* the bars a voice has music in, or those from and to name */
function barsArg(voice: Staff['voices'][number], args: Args): { from: number; to: number } {
  const bars = voice.events.filter(event => WRITTEN.has(event.kind)).map(event => event.bar);
  if (!bars.length) {
    throw new Error('That voice has no music, not even empty time, to read or write over.');
  }
  const from = numberArg(args, 'from', true) ?? Math.min(...bars);
  const to = Math.max(from, numberArg(args, 'to', true) ?? Math.max(...bars));
  return { from, to };
}
/* the music of a part, verse or chorus as LilyPond text */
const MUSIC_TEXT: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 20000,
  description:
    "The music as LilyPond: notes with absolute octaves (c' middle C, c'' above, c below, c, lower), each with its duration (4 quarter, 8 eighth, 2. dotted half), r for a rest, <c' e' g'>2 for a chord, ~ ties, ( ) slurs, \\f and \\p dynamics, \\< \\! hairpins, -. staccato, \\tuplet 3/2 { } triplets, | between bars; on a staff of drums the drums' names (bd8 hh sn hh), <bd hh>8 for drums struck at once. Signs as \\key d \\major or \\time 3/4 may stand between the notes.",
};
/* the notes, chords, rests and empty time of a voice a writing replaces */
const WRITTEN = new Set(['note', 'chord', 'rest', 'fullBarRest', 'spacer']);
/* writes music in the place of the bars of a voice */
function writeOver(
  doc: Doc,
  texts: Texts,
  music: ScoreMusic,
  staff: Staff,
  voice: Staff['voices'][number],
  from: number,
  to: number,
  lily: string,
) {
  const events = voice.events.filter(event => WRITTEN.has(event.kind) && event.bar >= from && event.bar <= to);
  const first = events[0];
  const last = events.at(-1);
  if (!first || !last) {
    throw new Error(`Bars ${from} to ${to} of ${staffName(staff)} have no music, not even empty time, to write over.`);
  }
  own([first, last]);
  /* nothing of another voice or staff may be written among them */
  const mine = new Set(voice.events.map(fromKey));
  const among = stavesOf(music.music)
    .flatMap(one => one.voices)
    .flatMap(one => one.events)
    .find(
      event =>
        event.from.file === first.from.file &&
        event.from.start >= first.from.start &&
        event.from.end <= last.from.end &&
        !mine.has(fromKey(event)),
    );
  if (among) {
    throw new Error(
      `Another voice is written among bars ${from} to ${to} of ${staffName(staff)} (line ${among.from.line}): write each voice over the bars it has alone.`,
    );
  }
  const length = (one: readonly MusicEvent[]): Rational =>
    one.reduce((sum, event) => add(sum, event.length), rational(0));
  const edited = writeMusic(texts, fromKey(first), fromKey(last), lily);
  const result = done(doc, edited, `Wrote bars ${from} to ${to} of ${staffName(staff)}.`, 'Write Music');
  if (!edited.texts) {
    return result;
  }
  /* how much longer or shorter the music is than the bars it replaced */
  const written = lengthOfMusic(lily, scoreOfTexts(texts).language, !!first.drums);
  const differs = written ? sub(written, length(events.filter(event => !event.grace))) : rational(0);
  return differs.n === 0
    ? result
    : {
        ...result,
        said: `${result.said} The music is ${rationalText(differs.n > 0 ? differs : sub(rational(0), differs))} whole notes ${differs.n > 0 ? 'longer' : 'shorter'} than the bars it took the place of, so the music after it moved; read the score to check.`,
      };
}

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'read_score',
    'Reads the score: its books, staves (name, clef, key, time), bars, files, what it keeps undrawn and its problems.',
    {},
    [],
    doc => ({
      said: describe(doc),
    }),
  ),
  fn(
    'read_bars',
    'Reads the notes, chords and rests of bars of one staff, numbered in each bar as the other functions name them.',
    {
      book: BOOK,
      staff: STAFF,
      from: { type: 'integer', minimum: 0, description: 'The first bar.' },
      to: { type: 'integer', minimum: 0, description: 'The last bar; the first where not given.' },
    },
    ['staff', 'from'],
    (doc, args) => {
      const { score } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      const from = present(numberArg(args, 'from', true), "numberArg(args, 'from', true)");
      const to = Math.max(from, numberArg(args, 'to', true) ?? from);
      if (to - from > 64) {
        throw new Error('Read at most 64 bars at once.');
      }
      const lines = [`${staffName(staff)}, bars ${from} to ${to}:`];
      for (let bar = from; bar <= to; bar++) {
        const events = eventsInBar(staff, bar);
        lines.push(
          `Bar ${bar}:${events.length ? '' : ' nothing'}`,
          ...events.map((event, at) => `  ${eventSaid(event, at + 1)}`),
        );
      }
      return { said: lines.join('\n') };
    },
  ),
  fn(
    'read_music',
    "Reads the music of one voice of a staff as LilyPond, bar by bar: every pitch absolute (c' is middle C, c'' the octave above, c the octave below), or by its drum's name on a staff of drums, every duration written, with its marks; what write_music takes again.",
    {
      book: BOOK,
      staff: STAFF,
      voice: VOICE,
      from: { type: 'integer', minimum: 0, description: 'The first bar; the first of the staff where not given.' },
      to: { type: 'integer', minimum: 0, description: 'The last bar; the last of the staff where not given.' },
    },
    ['staff'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      const voice = voiceArg(staff, args);
      const { from, to } = barsArg(voice, args);
      const bars = musicOf(
        texts,
        voice.events.filter(event => event.bar >= from && event.bar <= to),
        score.language,
      );
      const language = `pitch names in ${score.language}${score.language === 'nederlands' ? ' (cis sharp, bes flat)' : ''}`;
      return {
        said: [
          `Staff ${stavesOf(music.music).indexOf(staff) + 1} ${staffName(staff)}, voice ${staff.voices.indexOf(voice) + 1} of ${staff.voices.length}, bars ${from} to ${to}; ${voice.events.some(event => event.drums) ? 'drums by their names' : language}:`,
          ...bars.map(one => `% bar ${one.bar}\n${one.text} |`),
        ].join('\n'),
      };
    },
  ),
  fn(
    'write_music',
    "Writes music as LilyPond in the place of bars of one voice of a staff: every note, chord and rest of those bars, and what is written between them, is replaced; the bars after keep their music. Pitches are absolute (c' is middle C) in the pitch names read_music says, or drum names on a staff of drums; write every duration. It is how a part, a verse or a chorus is written in one call.",
    {
      book: BOOK,
      staff: STAFF,
      voice: VOICE,
      from: {
        type: 'integer',
        minimum: 0,
        description: 'The first bar written over; the first of the staff where not given.',
      },
      to: {
        type: 'integer',
        minimum: 0,
        description: 'The last bar written over; the last of the staff where not given.',
      },
      music: MUSIC_TEXT,
    },
    ['staff', 'music'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      const voice = voiceArg(staff, args);
      const { from, to } = barsArg(voice, args);
      return writeOver(doc, texts, music, staff, voice, from, to, textArg(args, 'music'));
    },
  ),
  fn(
    'add_part',
    'Adds an instrument with its whole music at once: a staff of its own below the staff named (or the last), with its name, its clef and the music as LilyPond, as write_music takes it. Clef percussion makes a staff of drums written by drum names; guitars are written in treble_8, a bass guitar in bass_8. Its name chooses the sound it is played with.',
    {
      book: BOOK,
      instrument: { type: 'string', minLength: 1, maxLength: 80, description: 'The name before the new staff.' },
      clef: { type: 'string', enum: [...CLEFS], description: 'The clef it is written in; treble where not given.' },
      after: { ...STAFF, description: 'The staff it comes below; the last where not given.' },
      music: MUSIC_TEXT,
    },
    ['instrument', 'music'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const clef = args.clef === undefined ? 'treble' : textArg(args, 'clef');
      if (!CLEFS.includes(clef)) {
        throw new Error(`clef is one of ${CLEFS.join(', ')}.`);
      }
      const { music } = bookOf(score, args);
      const staves = stavesOf(music.music);
      const below = args.after === undefined ? staves.at(-1) : staffArg(music, args, 'after');
      if (!below) {
        throw new Error('The score has no staff to add an instrument below.');
      }
      const instrument = textArg(args, 'instrument');
      const added = addStaff(texts, fromKey(firstOfStaff(below)), instrument, clef);
      if (added.refused !== undefined) {
        throw new Error(added.refused);
      }
      const now = bookOf(scoreOfTexts(added.texts), args).music;
      /* the new staff: the last of its name with no notes, chords or rests yet */
      const staff = stavesOf(now.music)
        .filter(
          one =>
            one.instrument === instrument &&
            one.voices.every(voice => voice.events.every(event => !MUSIC.has(event.kind))),
        )
        .at(-1);
      if (!staff?.voices[0]) {
        throw new Error('The new staff could not be found to write its music.');
      }
      const voice = staff.voices[0];
      const bars = barsArg(voice, {});
      const after = added.texts.get('') ?? doc;
      const result = writeOver(after, added.texts, now, staff, voice, bars.from, bars.to, textArg(args, 'music'));
      return {
        ...result,
        document: result.document ?? after,
        said: `Added the staff ${instrument} below ${staffName(below)}. ${result.said}`,
        label: 'Add Part',
      };
    },
  ),
  fn(
    'set_lyrics',
    'Sets the words of a verse sung to a staff: syllables apart, -- between the syllables of a word, __ where one is held, _ for a note without one; each is sung to the next note. The verse after the last adds one.',
    {
      book: BOOK,
      staff: STAFF,
      verse: { type: 'integer', minimum: 1, description: 'The verse, from 1; the one after the last adds a verse.' },
      words: { type: 'string', description: 'Its words, as LilyPond writes lyrics: Twin -- kle, twin -- kle.' },
    },
    ['staff', 'verse', 'words'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      const verse = numberArg(args, 'verse', true);
      if (verse === undefined || verse < 1) {
        throw new Error('verse is a number from 1.');
      }
      const first = staff.voices.flatMap(voice => voice.events).find(event => MUSIC.has(event.kind));
      if (!first) {
        throw new Error(`${staffName(staff)} has no notes to sing words to.`);
      }
      const edited = setLyrics(texts, fromKey(first), verse - 1, textArg(args, 'words'));
      const elsewhere = edited.changed?.find(path => path !== '');
      if (elsewhere) {
        throw new Error(`That verse is written in ${elsewhere}: change it on the item of that file.`);
      }
      return done(doc, edited, `Verse ${verse} of ${staffName(staff)} is set.`, 'Set lyrics');
    },
  ),
  fn(
    'set_header',
    'Sets a field of the header of the score: its title, composer and the like, in plain words.',
    {
      field: { type: 'string', enum: [...HEADER_FIELDS], description: 'The field.' },
      value: { type: 'string', description: 'Its words; empty takes the field away.' },
    },
    ['field', 'value'],
    (doc, args) => {
      scoreOf(doc);
      const field = textArg(args, 'field');
      if (!HEADER_FIELDS.includes(field as (typeof HEADER_FIELDS)[number])) {
        throw new Error(`${field} is no field.`);
      }
      const value = typeof args.value === 'string' ? args.value.trim() : '';
      const written = `${field} = "${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
      const header = /\\header\s*\{/.exec(doc);
      let after: string;
      if (!header) {
        if (!value) {
          return { said: `The score has no ${field}.` };
        }
        const version = /\\version\s*"[^"]*"\s*\n?/.exec(doc);
        const at = version ? version.index + version[0].length : 0;
        after = `${doc.slice(0, at)}\\header {\n  ${written}\n}\n${doc.slice(at)}`;
      } else {
        const start = header.index + header[0].length;
        const end = closingBrace(doc, start);
        const inside = doc.slice(start, end);
        const line = new RegExp(
          `(^|\\n)([ \\t]*)${field}\\s*=\\s*(?:"(?:[^"\\\\]|\\\\.)*"|\\\\markup\\s*\\{[^}]*\\}|##[tf]|[^\\s}]+)`,
        ).exec(inside);
        const changed = line
          ? value
            ? inside.slice(0, line.index) + `${line[1]}${line[2]}${written}` + inside.slice(line.index + line[0].length)
            : inside.slice(0, line.index) + inside.slice(line.index + line[0].length)
          : value
            ? `${inside.trimEnd()}\n  ${written}\n`
            : inside;
        after = doc.slice(0, start) + changed + doc.slice(end);
      }
      return done(doc, { texts: new Map([['', after]]), changed: [''] }, `Set the ${field}.`, `Set ${field}`);
    },
  ),
  fn(
    'insert_notes',
    "Adds notes, chords or rests after a note, chord or rest of a staff, in its voice, one after the other; without after, after the staff's last note, chord or rest, or from its start where it has none yet, which is how a new score or a new staff is filled. Notes added where the music is empty time (a spacer, s) take its place.",
    {
      book: BOOK,
      staff: STAFF,
      after: {
        ...PLACE,
        description:
          "The note, chord or rest they come after; left out, after the staff's last note, chord or rest, or from its start.",
      },
      notes: {
        type: 'array',
        minItems: 1,
        maxItems: 64,
        description: 'What is added, in order: each a note or chord (its pitches) or a rest (no pitches).',
        items: {
          type: 'object',
          properties: {
            pitches: { type: 'array', maxItems: 12, items: PITCH, description: 'Its pitches; none makes a rest.' },
            drums: DRUM_LIST,
            duration: DURATION,
            dots: DOTS,
          },
          required: ['duration'],
        },
      },
    },
    ['staff', 'notes'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      let [from] = own([args.after === undefined ? lastMusicOf(staff) : eventAt(staff, args.after, 'after')]);
      let now: Texts = texts;
      const notes = args.notes as ReadonlyArray<{
        pitches?: unknown[];
        drums?: unknown;
        duration: number;
        dots?: number;
      }>;
      for (const note of notes) {
        const pitches = note.drums !== undefined ? drumsOf(staff, note.drums) : (note.pitches ?? []).map(pitchOf);
        const added = addAfter(now, present(from, 'from'), pitches[0] ?? null, logOf(note.duration), note.dots ?? 0);
        if (added.refused !== undefined) {
          throw new Error(added.refused);
        }
        now = added.texts;
        from = added.picked?.[0] ?? from;
        if (pitches.length > 1) {
          const chord = setPitches(now, present(from, 'from'), pitches);
          if (chord.refused !== undefined) {
            throw new Error(chord.refused);
          }
          now = chord.texts;
          from = chord.picked?.[0] ?? from;
        }
      }
      return done(
        doc,
        { texts: now, changed: [''] },
        `Added ${notes.length} ${args.after === undefined ? `at the end of ${staffName(staff)}` : 'after it'}.`,
        'Add Notes',
      );
    },
  ),
  fn(
    'set_note',
    'Changes one note, chord or rest: its pitches (one makes a note, several a chord, none a rest), its duration and dots, or whether it is tied to the next.',
    {
      book: BOOK,
      staff: STAFF,
      at: PLACE,
      field: { type: 'string', enum: ['pitch', 'duration', 'tie'], description: 'What changes.' },
      pitches: {
        type: 'array',
        maxItems: 12,
        items: PITCH,
        description: 'For pitch: its pitches; none makes it a rest.',
      },
      drums: { ...DRUM_LIST, description: `For pitch on a staff of drums: ${String(DRUM_LIST.description)}` },
      duration: DURATION,
      dots: DOTS,
      tie: { type: 'boolean', description: 'For tie: true ties it to the next note, false unties it.' },
    },
    ['staff', 'at', 'field'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      const event = eventAt(staff, args.at, 'at');
      const froms = own([event]);
      const field = textArg(args, 'field');
      if (field === 'pitch') {
        if (args.drums === undefined && !Array.isArray(args.pitches)) {
          throw new Error('pitches is a list of pitches for the field pitch (drums on a staff of drums).');
        }
        const pitches =
          args.drums !== undefined ? drumsOf(staff, args.drums) : (args.pitches as unknown[]).map(pitchOf);
        return done(
          doc,
          pitches.length ? setPitches(texts, present(froms[0], 'froms[0]'), pitches) : toRests(texts, froms),
          pitches.length
            ? `Set it to ${args.drums !== undefined ? (args.drums as string[]).join(' + ') : pitches.map(pitchSaid).join(' + ')}.`
            : 'Made it a rest.',
          pitches.length ? 'Set Pitch' : 'Make Rest',
        );
      }
      if (field === 'duration') {
        if (args.duration === undefined) {
          throw new Error('duration is needed for the field duration.');
        }
        const dots = numberArg(args, 'dots', true) ?? 0;
        return done(
          doc,
          setDuration(texts, froms, logOf(args.duration), dots),
          `Set its duration to ${asText(args.duration)}${'.'.repeat(dots)}.`,
          'Change Duration',
        );
      }
      if (field === 'tie') {
        if (typeof args.tie !== 'boolean') {
          throw new Error('tie is true or false for the field tie.');
        }
        return done(
          doc,
          args.tie ? addMark(texts, froms, '~') : removeMarks(texts, froms, { kind: 'tie' }),
          args.tie ? 'Tied it to the next note.' : 'Untied it.',
          args.tie ? 'Add Tie' : 'Remove Tie',
        );
      }
      throw new Error('field is pitch, duration or tie.');
    },
  ),
  fn(
    'add_mark',
    'Adds a mark to a note, chord or rest, or from one to another: an articulation, an ornament (fermata included), a dynamic, a slur, a hairpin or a tie.',
    {
      book: BOOK,
      staff: STAFF,
      from: PLACE,
      to: {
        ...PLACE,
        description: 'For a slur or a hairpin, where it ends; for the others, every note up to it is marked.',
      },
      mark: {
        type: 'string',
        enum: ['articulation', 'ornament', 'dynamic', 'slur', 'hairpin', 'tie'],
        description: 'The kind of mark.',
      },
      value: {
        type: 'string',
        description:
          'Which one: staccato, staccatissimo, accent, tenuto, marcato, portato; fermata, trill, turn, mordent, prall; ppp to fff, sf, sfz, fp; crescendo or decrescendo for a hairpin.',
      },
    },
    ['staff', 'from', 'mark'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      const first = eventAt(staff, args.from, 'from');
      const last = args.to === undefined ? undefined : eventAt(staff, args.to, 'to');
      const mark = textArg(args, 'mark');
      if (mark === 'slur') {
        if (!last) {
          throw new Error('A slur needs to: where it ends.');
        }
        return done(doc, addSlur(texts, own([first, last])), 'Added the slur.', 'Add Slur');
      }
      if (mark === 'hairpin') {
        if (!last) {
          throw new Error('A hairpin needs to: where it ends.');
        }
        const value = textArg(args, 'value').toLowerCase();
        if (value !== 'crescendo' && value !== 'decrescendo') {
          throw new Error('A hairpin is crescendo or decrescendo.');
        }
        const [start, end] = own([first, last]);
        const opened = addMark(texts, [present(start, 'start')], value === 'crescendo' ? '\\<' : '\\>');
        if (opened.refused !== undefined) {
          throw new Error(opened.refused);
        }
        const moved = scoreOfTexts(opened.texts);
        const endEvent = eventsInBar(staffArg(bookOf(moved, args).music, args), last.bar)[
          (args.to as { index: number }).index - 1
        ];
        return done(
          doc,
          addMark(opened.texts, [endEvent ? fromKey(endEvent) : present(end, 'end')], '\\!'),
          `Added a ${value}.`,
          'Add Hairpin',
        );
      }
      const written = mark === 'tie' ? '~' : markWritten(mark, textArg(args, 'value'));
      return done(
        doc,
        addMark(texts, own(eventsBetween(staff, first, last)), written),
        `Added the ${mark}.`,
        'Add Mark',
      );
    },
  ),
  fn(
    'transpose',
    'Moves the notes and chords of bars up or down by steps of their key, and by whole octaves; on one staff, or on every staff where none is named.',
    {
      book: BOOK,
      staff: { ...STAFF, description: `${STAFF.description} Every staff where not given.` },
      from: { type: 'integer', minimum: 0, description: 'The first bar.' },
      to: { type: 'integer', minimum: 0, description: 'The last bar; the first where not given.' },
      steps: { type: 'integer', minimum: -7, maximum: 7, description: 'Steps of the key, up where more than 0.' },
      octaves: { type: 'integer', minimum: -4, maximum: 4, description: 'Whole octaves, up where more than 0.' },
    },
    ['from'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staves = args.staff === undefined ? stavesOf(music.music) : [staffArg(music, args)];
      const from = present(numberArg(args, 'from', true), "numberArg(args, 'from', true)");
      const to = Math.max(from, numberArg(args, 'to', true) ?? from);
      const steps = numberArg(args, 'steps', true) ?? 0;
      const octaves = numberArg(args, 'octaves', true) ?? 0;
      if (!steps && !octaves) {
        throw new Error('steps or octaves is not 0.');
      }
      const events = staves.flatMap(staff =>
        staff.voices.flatMap(voice => voice.events.filter(event => event.bar >= from && event.bar <= to)),
      );
      const pitched = events.filter(event => event.kind === 'note' || event.kind === 'chord');
      if (!pitched.length) {
        throw new Error(`Bars ${from} to ${to} have no notes there.`);
      }
      return done(
        doc,
        transpose(texts, own(pitched), steps, octaves),
        `Moved ${pitched.length} notes and chords.`,
        'Transpose',
      );
    },
  ),
  fn(
    'remove',
    'Takes notes away, leaving rests of their durations so the bars still add up, or takes the marks of notes away.',
    {
      book: BOOK,
      staff: STAFF,
      from: PLACE,
      to: { ...PLACE, description: 'The last one; only from where not given.' },
      what: {
        type: 'string',
        enum: ['notes', 'marks'],
        description: 'notes makes them rests; marks takes their marks.',
      },
    },
    ['staff', 'from', 'what'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      const first = eventAt(staff, args.from, 'from');
      const last = args.to === undefined ? undefined : eventAt(staff, args.to, 'to');
      const froms = own(eventsBetween(staff, first, last));
      return textArg(args, 'what') === 'marks'
        ? done(doc, removeMarks(texts, froms), 'Took the marks away.', 'Remove Marks')
        : done(doc, toRests(texts, froms), 'Made them rests.', 'Make Rest');
    },
  ),
  fn(
    'set_staff',
    'Names a staff, or gives it a short name for the systems after the first, or sets its clef from its start.',
    {
      book: BOOK,
      staff: STAFF,
      instrument: { type: 'string', description: 'The name before the staff.' },
      short_name: { type: 'string', description: 'The name before the later systems.' },
      clef: { type: 'string', enum: [...CLEFS], description: 'The clef the staff starts with.' },
    },
    ['staff'],
    (doc, args) => {
      let texts: Texts = scoreOf(doc).texts;
      const said: string[] = [];
      const step = (make: (from: string) => Edited, done: string): void => {
        const score = scoreOfTexts(texts);
        const staff = staffArg(bookOf(score, args).music, args);
        const first = firstOfStaff(staff);
        const edited = make(fromKey(first));
        if (edited.refused !== undefined) {
          throw new Error(edited.refused);
        }
        texts = edited.texts;
        said.push(done);
      };
      if (args.instrument !== undefined) {
        step(from => setStaffName(texts, from, 'instrument', textArg(args, 'instrument')), 'Named the staff.');
      }
      if (args.short_name !== undefined) {
        step(from => setStaffName(texts, from, 'short', textArg(args, 'short_name')), 'Gave it a short name.');
      }
      if (args.clef !== undefined) {
        const clef = textArg(args, 'clef');
        if (!CLEFS.includes(clef)) {
          throw new Error(`clef is one of ${CLEFS.join(', ')}.`);
        }
        step(from => setClef(texts, from, clef), `Set its clef to ${clef}.`);
      }
      if (!said.length) {
        throw new Error('Give instrument, short_name or clef.');
      }
      return done(doc, { texts, changed: [''] }, said.join(' '), 'Set Staff');
    },
  ),
  fn(
    'add_staff',
    'Adds an instrument: a staff of its own with its name and clef, the key the score starts in and an empty bar for each bar of the score, below the staff named (below the group it is in) or below the last; fill it with insert_notes without after. Clef percussion adds a staff of drums (a drum kit), filled with drums in place of pitches; guitars are written in treble_8, a bass guitar in bass_8. Its name chooses the sound it is played with (Electric Guitar, Distortion Guitar, Bass Guitar, Piano, Strings and the like).',
    {
      book: BOOK,
      instrument: { type: 'string', minLength: 1, maxLength: 80, description: 'The name before the new staff.' },
      clef: { type: 'string', enum: [...CLEFS], description: 'The clef it is written in; treble where not given.' },
      after: { ...STAFF, description: 'The staff it comes below; the last where not given.' },
    },
    ['instrument'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const clef = args.clef === undefined ? 'treble' : textArg(args, 'clef');
      if (!CLEFS.includes(clef)) {
        throw new Error(`clef is one of ${CLEFS.join(', ')}.`);
      }
      const music = bookOf(score, args).music;
      const below = args.after === undefined ? stavesOf(music.music).at(-1) : staffArg(music, args, 'after');
      if (!below) {
        throw new Error('The score has no staff to add an instrument below.');
      }
      const instrument = textArg(args, 'instrument').trim();
      if (!instrument) {
        throw new Error('Give the instrument a name.');
      }
      const added = addStaff(texts, fromKey(firstOfStaff(below)), instrument, clef);
      if (added.refused !== undefined) {
        throw new Error(added.refused);
      }
      return done(doc, added, `Added the staff ${instrument} below ${staffName(below)}.`, 'Add Instrument');
    },
  ),
  fn(
    'remove_staff',
    'Takes a staff out of the score, with the music written in it; a score keeps its last staff.',
    { book: BOOK, staff: STAFF },
    ['staff'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const staff = staffArg(bookOf(score, args).music, args);
      const removed = removeStaff(texts, fromKey(firstOfStaff(staff)));
      if (removed.refused !== undefined) {
        throw new Error(removed.refused);
      }
      return done(doc, removed, `Removed ${staffName(staff)}.`, 'Remove Instrument');
    },
  ),
  fn(
    'set_bar',
    'Sets the key or the time from a bar on, written at the start of that bar on a staff; a time holds for every staff.',
    {
      book: BOOK,
      staff: STAFF,
      bar: { type: 'integer', minimum: 0, description: 'The bar number; 0 is an upbeat.' },
      key: {
        type: 'object',
        description: 'The key: its tonic and its mode.',
        properties: {
          tonic: { type: 'string', enum: [...STEPS], description: 'The step of the tonic, c to b.' },
          alter: { type: 'integer', minimum: -1, maximum: 1, description: '-1 flat, 1 sharp, 0 none.' },
          mode: { type: 'string', enum: ['major', 'minor'], description: 'major or minor.' },
        },
        required: ['tonic', 'mode'],
      },
      time: {
        type: 'object',
        description: 'The time signature.',
        properties: {
          beats: { type: 'integer', minimum: 1, maximum: 32, description: 'How many beats in a bar.' },
          unit: {
            type: 'integer',
            minimum: 1,
            maximum: 64,
            description: 'The value of a beat: 1, 2, 4, 8, 16 or 32; 4 a quarter.',
          },
        },
        required: ['beats', 'unit'],
      },
    },
    ['staff', 'bar'],
    (doc, args) => {
      let texts: Texts = scoreOf(doc).texts;
      const bar = numberArg(args, 'bar');
      if (bar === undefined) {
        throw new Error('bar is the number of a bar.');
      }
      const said: string[] = [];
      const step = (make: (from: string) => Edited, done: string): void => {
        const staff = staffArg(bookOf(scoreOfTexts(texts), args).music, args);
        const first = eventsInBar(staff, bar)[0];
        if (!first) {
          throw new Error(`Bar ${bar} of ${staffName(staff)} has no notes or rests: read it.`);
        }
        const edited = make(fromKey(first));
        if (edited.refused !== undefined) {
          throw new Error(edited.refused);
        }
        texts = edited.texts;
        said.push(done);
      };
      if (args.key !== undefined) {
        const { tonic, alter = 0, mode } = args.key as { tonic?: string; alter?: number; mode?: string };
        const at = STEPS.indexOf(tonic as (typeof STEPS)[number]);
        if (at < 0 || (mode !== 'major' && mode !== 'minor')) {
          throw new Error('key is a tonic c to b and major or minor.');
        }
        step(
          from => setKey(texts, from, { step: at, alter: alter / 2, octave: 0 }, mode),
          `Set the key from bar ${bar} on.`,
        );
      }
      if (args.time !== undefined) {
        const { beats, unit } = args.time as { beats?: number; unit?: number };
        if (typeof beats !== 'number' || typeof unit !== 'number') {
          throw new Error('time is beats and a unit.');
        }
        step(from => setTime(texts, from, beats, unit), `Set the time to ${beats}/${unit} from bar ${bar} on.`);
      }
      if (!said.length) {
        throw new Error('Give key or time.');
      }
      return done(doc, { texts, changed: [''] }, said.join(' '), 'Set Bar');
    },
  ),
  fn(
    'place_mark',
    'Puts a slur, a hairpin, a text or a fingering that starts on a note above it, below it, or where LilyPond places it.',
    {
      book: BOOK,
      staff: STAFF,
      at: PLACE,
      mark: {
        type: 'string',
        enum: ['slur', 'phrasingSlur', 'hairpin', 'text', 'fingering'],
        description: 'The kind of mark.',
      },
      direction: {
        type: 'string',
        enum: ['up', 'down', 'default'],
        description: 'Above, below, or where LilyPond puts it.',
      },
    },
    ['staff', 'at', 'mark', 'direction'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const staff = staffArg(bookOf(score, args).music, args);
      const event = eventAt(staff, args.at, 'at');
      const kind = textArg(args, 'mark');
      const direction = textArg(args, 'direction');
      if (direction !== 'up' && direction !== 'down' && direction !== 'default') {
        throw new Error('direction is up, down or default.');
      }
      const mark = event.marks.find(one => one.kind === kind && one.value !== 'end');
      if (!mark) {
        throw new Error(`That note has no ${kind} starting on it.`);
      }
      return done(
        doc,
        setDirection(texts, fromKey(event), fromKey(mark), direction),
        `Placed the ${kind}.`,
        'Place Mark',
      );
    },
  ),
  fn(
    'group_notes',
    'Joins notes written one after another on a staff into one chord, or parts chords written one after another into two voices: the highest note of each above, the others below.',
    {
      book: BOOK,
      staff: STAFF,
      from: PLACE,
      to: { ...PLACE, description: 'The last one; only from where not given.' },
      how: {
        type: 'string',
        enum: ['chord', 'voices'],
        description: 'chord makes one chord of them; voices makes two voices of the chords.',
      },
    },
    ['staff', 'from', 'how'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      const first = eventAt(staff, args.from, 'from');
      const last = args.to === undefined ? undefined : eventAt(staff, args.to, 'to');
      const froms = own(eventsBetween(staff, first, last));
      const how = textArg(args, 'how');
      if (how !== 'chord' && how !== 'voices') {
        throw new Error('how is chord or voices.');
      }
      return how === 'chord'
        ? done(doc, makeChord(texts, froms), 'Made them one chord.', 'Make Chord')
        : done(doc, splitVoices(texts, froms), 'Split them into two voices.', 'Split into Voices');
    },
  ),
];

/* where the brace that closes a block ends, from just inside its opening one */
function closingBrace(text: string, start: number): number {
  let depth = 1;
  let quoted = false;
  let next = start;
  while (next < text.length) {
    const at = next++;
    const letter = text[at];
    if (quoted) {
      if (letter === '\\') {
        next++;
      } else if (letter === '"') {
        quoted = false;
      }
    } else if (letter === '"') {
      quoted = true;
    } else if (letter === '%') {
      const end = text.indexOf('\n', at);
      next = end < 0 ? text.length : end + 1;
    } else if (letter === '{') {
      depth++;
    } else if (letter === '}' && --depth === 0) {
      return at;
    }
  }
  return text.length;
}

export const agent: AgentForm<Doc> = {
  name: 'music',
  about:
    'A score is music written in LilyPond, which the designer engraves as sheet music. Read it with read_score first. Write whole parts, verses and choruses with write_music (or add_part for a new instrument) as LilyPond in absolute pitches, a few bars to a whole part per call; read_music gives a part back in the same form. For one note, read_bars names it by its bar and its number in that bar, which set_note, add_mark and the others take. Staves are named by their number from 1. Pitches are steps with octaves in scientific pitch (C4 is middle C). Music a score includes from another file is changed on the item of that file.',
  read: source => source,
  write: doc => doc,
  describe,
  functions: withMeta(functions, meta),
};
