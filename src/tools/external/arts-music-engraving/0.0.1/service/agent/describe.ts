/* What the agent is told of a score, and how it names a staff, a bar and an event. */
import type { AgentParameter, AgentSchema } from '../../../../../../core/platform/service/agent';
import { DRUMS, drumAt, pitchOfDrum } from '../../format/drums';
import type { Book, MusicEvent, Pitch, Score, ScoreMusic, Staff, StaffGroup } from '../../format/types';
import { numberArg } from '../../../../../../core/platform/service/agent-kit';
import { present, nonEmpty } from '../../../../../../core/platform/present';
import { readLily } from '../../format/reading/syntax';
import { scoreOfTexts } from '../../format/reading/settled';
import { text as rationalText } from '../../format/rational';

export type Doc = string;
export type Args = Readonly<Record<string, unknown>>;

export const STEPS = ['c', 'd', 'e', 'f', 'g', 'a', 'b'] as const;
const DURATIONS = ['1', '2', '4', '8', '16', '32', '64', '128'] as const;
export const MUSIC: ReadonlySet<string> = new Set(['note', 'chord', 'rest', 'fullBarRest']);
export const HEADER_FIELDS = [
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
export const BOOK: AgentParameter = {
  type: 'integer',
  minimum: 1,
  description: 'The book, from 1, as read_score numbers them; 1 where the score has one.',
};
export const STAFF: AgentParameter = {
  type: 'integer',
  minimum: 1,
  description: 'The staff: its number from 1 from the top, as read_score lists them (Staff 1, Staff 2).',
};
export const PLACE: AgentParameter = {
  type: 'object',
  description: 'A note, chord or rest: the bar it is in, and its number in that bar from 1, as read_bars gives it.',
  properties: {
    bar: { type: 'integer', minimum: 0, description: 'The bar number; 0 is an upbeat.' },
    index: { type: 'integer', minimum: 1, description: 'Its number in the bar, from 1.' },
  },
  required: ['bar', 'index'],
};
export const PITCH: AgentSchema = {
  type: 'object',
  description: 'A pitch: its step, its alteration in semitones and its octave, 4 being the octave of middle C.',
  properties: {
    step: { type: 'string', enum: [...STEPS], description: 'The step, c to b.' },
    alter: { type: 'integer', minimum: -2, maximum: 2, description: '-1 flat, 1 sharp, -2 and 2 double; 0 none.' },
    octave: { type: 'integer', minimum: 0, maximum: 9, description: 'The octave in scientific pitch: C4 is middle C.' },
  },
  required: ['step', 'octave'],
};
export const DURATION: AgentParameter = {
  type: 'integer',
  minimum: 1,
  maximum: 128,
  description: 'The value of the note: 1 whole, 2 half, 4 quarter, 8 eighth, 16, 32, 64 or 128.',
};
/* the drums of \drummode, by LilyPond's short and long names */
export const DRUM_LIST: AgentParameter = {
  type: 'array',
  maxItems: 8,
  items: { type: 'string', enum: [...DRUMS.keys()] },
  description:
    'On a staff of drums, in place of pitches: the drums struck at once, by their LilyPond names (bd bass drum, sn snare, hh closed hi-hat, hho open hi-hat, hhp pedal hi-hat, cymc crash, cymr ride, tomh, tommh, tomml, toml, tomfh, tomfl toms, ss side stick, cb cowbell, tamb tambourine).',
};
/* the pitches drums are drawn at, on a staff that has drums; refused on another */
export function drumsOf(staff: Staff, names: unknown): Pitch[] {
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
export const DOTS: AgentParameter = { type: 'integer', minimum: 0, maximum: 2, description: 'Its dots, 0 to 2.' };

/* ---- reading ---- */

/* the staves of a staff group, from the top */
export const stavesOf = (group: StaffGroup): Staff[] =>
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
export function staffArg(music: ScoreMusic, args: Args, name = 'staff'): Staff {
  const number = numberArg(args, name, true);
  if (number === undefined) {
    throw new Error(`${name} is the number of a staff, from 1.`);
  }
  return staffOf(music, number);
}
export const staffName = (staff: Staff): string => nonEmpty(staff.instrument) ?? staff.id;

/* the book asked for, and its music, which is its first score's */
export function bookOf(score: Score, args: Args): { book: Book; music: ScoreMusic; number: number } {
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
export const eventsInBar = (staff: Staff, bar: number): MusicEvent[] =>
  staff.voices.flatMap(voice =>
    voice.hidden ? [] : voice.events.filter(event => MUSIC.has(event.kind) && !event.grace && event.bar === bar),
  );

/* the event at a place */
export function eventAt(staff: Staff, place: unknown, name: string): MusicEvent {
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
export function firstOfStaff(staff: Staff): MusicEvent {
  const events = staff.voices.flatMap(voice => voice.events);
  const first = events.find(event => MUSIC.has(event.kind)) ?? events.find(event => event.kind === 'spacer');
  if (!first) {
    throw new Error(`${staffName(staff)} has no music to find it by.`);
  }
  return first;
}

/* where music added at the end of a staff follows: its first voice's last note, chord or rest, or, where it has none
   yet, its first empty time, which the music then takes the place of */
export function lastMusicOf(staff: Staff): MusicEvent {
  const events = staff.voices[0]?.events ?? [];
  const last = events.filter(event => MUSIC.has(event.kind)).at(-1) ?? events.find(event => event.kind === 'spacer');
  if (!last) {
    throw new Error(`${staffName(staff)} has no music to add to: give after.`);
  }
  return last;
}

/* a pitch as it is said: c#4, bb3 */
export const pitchSaid = (pitch: Pitch): string =>
  present(STEPS[pitch.step], 'STEPS[pitch.step]') +
  (pitch.alter > 0 ? '#'.repeat(pitch.alter * 2) : 'b'.repeat(-pitch.alter * 2)) +
  (pitch.octave + 4);
/* a pitch from what the agent gave */
export function pitchOf(given: unknown): Pitch {
  const { step, alter = 0, octave } = (given ?? {}) as { step?: string; alter?: number; octave?: number };
  const at = STEPS.indexOf(step as (typeof STEPS)[number]);
  if (at < 0 || typeof octave !== 'number') {
    throw new Error('A pitch is a step c to b and an octave.');
  }
  return { step: at, alter: alter / 2, octave: octave - 4 };
}
export const logOf = (duration: unknown): number => {
  const at = typeof duration === 'number' ? DURATIONS.indexOf(String(duration) as (typeof DURATIONS)[number]) : -1;
  if (at < 0) {
    throw new Error(`A duration is one of ${DURATIONS.join(', ')}.`);
  }
  return at;
};

/* an event as read_bars says it */
export function eventSaid(event: MusicEvent, index: number): string {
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
    lines.push('', `Book ${at + 1}: ${book.headers.title ?? book.title}`.trim());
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
          `  Staff ${number + 1}: ${staffName(staff)}; clef ${nonEmpty(sign('clef')) ?? 'treble'}, key ${nonEmpty(sign('key')) ?? 'c major'}, time ${nonEmpty(sign('time')) ?? nonEmpty(music.bars[0]?.time) ?? '4/4'}; ${staff.voices.length} voice${staff.voices.length === 1 ? '' : 's'}${staff.lyrics.length ? `, ${staff.lyrics.length} verse${staff.lyrics.length === 1 ? '' : 's'} of lyrics` : ''}`,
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
