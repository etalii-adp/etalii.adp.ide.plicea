/* The tones of a score in the order they sound, with its repeats and its dynamics. */
import type { Book, MusicEvent, ScoreMusic, StaffGroup } from '../../format/types';
import { type Played, type Tone, quartersOf } from './tone';
import { programOf, programOfMidi, velocityOf } from '../../../../../libraries/library-soundfont/0.0.1/client/public';
import { type Rational, ZERO, add, compare, sub, value } from '../../format/rational';
import { present } from '../../../../../../core/platform/present';
import { fromKey } from '../../format/reading/settled';
import { chordTones } from '../../format/chords';
import { semitones } from '../../format/pitch';
import { DRUMS } from '../../format/drums';

const stavesOf = (group: StaffGroup, named?: string, midi?: string, transpose = 0, piano?: StaffGroup): Played[] =>
  group.children.flatMap((child): Played[] =>
    child.type === 'group'
      ? stavesOf(
          child,
          child.instrument ?? named,
          child.midi ?? midi,
          child.transpose ?? transpose,
          child.kind === 'PianoStaff' || child.kind === 'GrandStaff' ? child : piano,
        )
      : [
          {
            staff: child,
            instrument: child.instrument ?? named,
            midi: child.midi ?? midi,
            transpose: child.transpose ?? transpose,
            piano,
          },
        ],
  );

/* The program a staff plays: the instrument of General MIDI its midiInstrument names, else the one its name says, a
   piano where it says none (a guitar on a staff of tablature). A staff named only Bass in a score with drums or guitars
   is a bass guitar, not a singer. */
function programFor(played: Played, band: boolean): number {
  const asked = programOfMidi(played.midi);
  if (asked !== undefined) {
    return asked;
  }
  if (band && /^\s*(bass|basso)\.?\s*$/i.test(played.instrument ?? '')) {
    return 33;
  }
  return programOf(played.instrument) ?? (played.staff.kind === 'TabStaff' ? 24 : 0);
}

/* a stretch of the music as it is played: the music written from from to to, heard from at on */
interface Stretch {
  readonly from: Rational;
  readonly to: Rational;
  readonly at: Rational;
}
/* The music of a score in the order it is played: what is before a repeat, the repeated music as often as it is
   played, each time with the alternative ending of that time (the first serving the first times where there are fewer
   than the times), and what is after it; and how long that takes. */
export function stretchesOf(music: ScoreMusic): { stretches: Stretch[]; length: Rational } {
  const stretches: Stretch[] = [];
  let played = ZERO;
  let written = ZERO;
  const take = (from: Rational, to: Rational): void => {
    if (compare(to, from) <= 0) {
      return;
    }
    stretches.push({ from, to, at: played });
    played = add(played, sub(to, from));
  };
  for (const repeat of music.repeats ?? []) {
    if (compare(repeat.at, written) < 0) {
      continue;
    }
    take(written, repeat.at);
    const endings = repeat.alternatives;
    const times = Math.max(repeat.count, endings.length);
    for (let time = 0; time < times; time++) {
      take(repeat.at, repeat.end);
      const ending = endings[Math.max(0, time - (times - endings.length))];
      if (ending) {
        take(ending.at, ending.end);
      }
    }
    written = endings.at(-1)?.end ?? repeat.end;
  }
  take(written, music.length);
  return { stretches, length: played };
}

/* how much a hairpin changes how hard the notes are played where no dynamic ends it */
const SWELL = 25;
/* how hard the chords of chord names are played, under the music */
const COMPING = 58;

/* how hard notes are played before a dynamic says, mezzo forte */
export const PLAYED = 80;
/* the dynamics that are a note's own, after which the level of the music is the one before; fp and sfp are played loud
   and then soft */
const ACCENTED = new Set(['sf', 'sfz', 'sff', 'rfz', 'rf', 'fz', 'sp', 'spp']);
const THEN_SOFT = new Set(['fp', 'sfp', 'sfpp']);
const SHORT: Readonly<Record<string, number>> = { staccato: 0.5, staccatissimo: 0.3, portato: 0.8 };

/* a note or chord as it is heard: from when to when, and where it is written */
interface Heard {
  readonly at: Rational;
  readonly end: Rational;
  readonly from: string;
}

/* the tones of a book, its tempo marks, the notes and chords as they are heard, and where the first note selected
   starts */
export function tonesOf(
  book: Book,
  from: readonly string[],
): { tones: Tone[]; tempi: Array<{ at: Rational; quarters: number }>; heard: Heard[]; start: Rational } {
  type Made = { -readonly [K in keyof Tone]: Tone[K] };
  const tones: Made[] = [];
  const heard: Heard[] = [];
  const tempi: Array<{ at: Rational; quarters: number }> = [];
  let start: Rational | undefined;
  let offset = ZERO;
  for (const music of book.scores) {
    const staves = stavesOf(music.music);
    const band = staves.some(
      ({ staff, instrument, midi }) =>
        staff.kind === 'DrumStaff' ||
        staff.kind === 'TabStaff' ||
        /guitar|gitarre|guitare|drum/i.test(`${instrument ?? ''} ${midi ?? ''}`),
    );
    const { stretches, length } = stretchesOf(music);
    /* the times a pedal is down, by the piano (or the staff) it holds, and the tones it may hold */
    const pedals = new Map<object, Array<{ on: Rational; off: Rational }>>();
    const pedalled = new Map<object, Made[]>();
    for (const played of staves) {
      const { staff } = played;
      /* a staff of figures or dynamics has nothing to play; chord names play their chords, drums their drums */
      if (!['Staff', 'RhythmicStaff', 'DrumStaff', 'TabStaff', 'ChordNames'].includes(staff.kind)) {
        continue;
      }
      const program = staff.kind === 'ChordNames' ? 0 : programFor(played, band);
      const pedal = played.piano ?? staff;
      const held = pedalled.get(pedal) ?? [];
      pedalled.set(pedal, held);
      const downs = pedals.get(pedal) ?? [];
      pedals.set(pedal, downs);
      for (const voice of staff.voices) {
        if (voice.hidden) {
          continue;
        }
        let level = PLAYED;
        for (const stretch of stretches) {
          const shift = sub(stretch.at, stretch.from);
          const when = (at: Rational) => add(offset, add(at, shift));
          /* a note tied to the one before it lengthens that one */
          let tied = new Map<number, Made>();
          /* the notes and chords played, with their tones, and a hairpin that is open: from which of them */
          const sounded: Array<{ tones: Made[]; velocity: number }> = [];
          let swelling: { index: number; up: boolean } | undefined;
          const swell = (to: number | undefined): void => {
            if (!swelling) {
              return;
            }
            const begun = sounded[swelling.index];
            const target =
              to ?? Math.max(20, Math.min(127, (begun?.velocity ?? level) + (swelling.up ? SWELL : -SWELL)));
            const steps = sounded.length - swelling.index;
            for (let index = swelling.index + 1; index < sounded.length; index++) {
              const velocity = Math.round(
                present(begun, 'begun').velocity +
                  ((target - present(begun, 'begun').velocity) * (index - swelling.index)) / steps,
              );
              for (const tone of present(sounded[index], 'sounded[index]').tones) {
                tone.velocity = velocity;
              }
            }
            level = target;
            swelling = undefined;
          };
          let pedalDown: Rational | undefined;
          for (const event of voice.events) {
            if (compare(event.at, stretch.from) < 0 || compare(event.at, stretch.to) >= 0) {
              continue;
            }
            if (event.kind === 'tempo') {
              const quarters = quartersOf(event.value ?? '');
              if (quarters) {
                tempi.push({ at: when(event.at), quarters });
              }
            }
            for (const mark of event.marks) {
              if (mark.kind === 'text' && (mark.value === 'Ped.' || mark.value === '*')) {
                if (pedalDown) {
                  downs.push({ on: pedalDown, off: when(event.at) });
                }
                pedalDown = mark.value === 'Ped.' ? when(event.at) : undefined;
              }
            }
            if (!sounds(event)) {
              continue;
            }
            if (from.includes(fromKey(event)) && (!start || compare(when(event.at), start) < 0)) {
              start = when(event.at);
            }
            heard.push({ at: when(event.at), end: when(add(event.at, event.length)), from: fromKey(event) });
            let velocity = event.kind === 'chordName' ? COMPING : level;
            let length = 1;
            let ends: number | undefined;
            for (const mark of event.marks) {
              const said = mark.kind === 'dynamic' ? velocityOf(mark.value) : undefined;
              if (said !== undefined) {
                ends ??= said;
                velocity = said;
                if (THEN_SOFT.has(mark.value)) {
                  level = present(velocityOf('p'), "velocityOf('p')");
                } else if (!ACCENTED.has(mark.value)) {
                  level = said;
                }
              }
              if (mark.kind === 'hairpin' && mark.value !== '<' && mark.value !== '>') {
                ends ??= -1;
              }
              if (mark.kind === 'articulation') {
                if (mark.value === 'accent') {
                  velocity += 15;
                }
                if (mark.value === 'marcato') {
                  velocity += 22;
                }
                length = Math.min(length, SHORT[mark.value] ?? 1);
              }
            }
            /* a hairpin ends where a dynamic or its end is, the notes before it played louder or softer by and by */
            if (swelling && ends !== undefined) {
              swell(ends >= 0 ? ends : undefined);
              if (ends < 0) {
                velocity = level;
              }
            }
            velocity = Math.min(127, velocity);
            const pitches =
              event.kind === 'chordName'
                ? chordTones(
                    present(present(event.notes, 'event.notes')[0], "present(event.notes, 'event.notes')[0]").pitch,
                    event.value ?? '',
                    present(event.notes, 'event.notes')[1]?.pitch,
                  ).map((pitch): { pitch: number; tie: boolean; drum?: number } => ({ pitch, tie: false }))
                : (event.notes ?? []).map((note): { pitch: number; tie: boolean; drum?: number | undefined } => ({
                    pitch: semitones(note.pitch) + (note.drum ? 0 : played.transpose),
                    tie: !!note.tie,
                    drum: note.drum ? DRUMS.get(note.drum)?.key : undefined,
                  }));
            const now = new Map<number, Made>();
            const made: Made[] = [];
            for (const one of pitches) {
              const before = tied.get(one.pitch);
              let tone: Made;
              if (before) {
                before.length = add(before.length, event.length);
                before.held = length;
                tone = before;
              } else {
                tone = {
                  at: when(event.at),
                  length: event.length,
                  pitch: one.pitch,
                  program,
                  ...(one.drum !== undefined ? { drum: one.drum } : {}),
                  velocity,
                  held: length,
                };
                tones.push(tone);
                if (tone.drum === undefined) {
                  held.push(tone);
                }
              }
              made.push(tone);
              if (one.tie) {
                now.set(one.pitch, tone);
              }
            }
            tied = now;
            sounded.push({ tones: made.filter(tone => compare(tone.at, when(event.at)) === 0), velocity });
            for (const mark of event.marks) {
              if (mark.kind === 'hairpin' && (mark.value === '<' || mark.value === '>')) {
                swell(undefined);
                swelling = { index: sounded.length - 1, up: mark.value === '<' };
              }
            }
          }
          if (swelling) {
            swell(undefined);
          }
          if (pedalDown) {
            downs.push({ on: pedalDown, off: when(stretch.to) });
          }
        }
      }
    }
    /* a note that ends while the pedal is down rings on until it comes up */
    for (const [pedal, downs] of pedals) {
      for (const down of downs) {
        for (const tone of pedalled.get(pedal) ?? []) {
          const end = add(tone.at, tone.length);
          if (compare(tone.at, down.off) < 0 && compare(end, down.on) >= 0 && compare(end, down.off) < 0) {
            tone.length = sub(down.off, tone.at);
            tone.held = 1;
          }
        }
      }
    }
    offset = add(offset, length);
  }
  tones.sort((a, b) => compare(a.at, b.at));
  tempi.sort((a, b) => compare(a.at, b.at));
  heard.sort((a, b) => compare(a.at, b.at));
  return { tones, tempi, heard, start: start ?? ZERO };
}
const sounds = (event: MusicEvent): boolean =>
  (event.kind === 'note' || event.kind === 'chord' || (event.kind === 'chordName' && !!event.notes?.length)) &&
  !event.grace &&
  value(event.length) > 0;
