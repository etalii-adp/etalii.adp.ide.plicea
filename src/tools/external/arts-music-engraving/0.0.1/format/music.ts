/* Music as the reader makes it of the text, before it is placed in staves and voices (etalii.adp spec 120,
   contracts/language.md, Resolver): sequences, music at once, contexts, events, lyrics, repeats, tuplets and grace
   notes, each with where it is written. \relative, \fixed and \transpose change its pitches in place, in the order the
   music is written, as LilyPond's do. */
import type { Rational } from '../model/rational';
import type { Duration, EventKind, From, Mark, Note, Pitch } from '../model/types';
import { relativeTo, transposed } from './pitch';
import { present } from '../../../../../core/platform/present';

/* an event as it is written: its length comes from its duration, its moment from where it is placed */
export interface EventDraft {
  readonly kind: EventKind;
  readonly duration?: Duration;
  /* how long it lasts, where it has a length and no duration (a rest of whole bars with *n) */
  readonly length?: Rational;
  notes?: Note[] | undefined;
  readonly marks: Mark[];
  readonly value?: string;
  readonly bars?: number | undefined;
  /* q, which repeats the chord before it as it sounds */
  readonly repeated?: boolean;
  /* written in \drummode */
  drums?: boolean;
  readonly from: From;
}

export interface SyllableDraft {
  readonly text: string;
  hyphen: boolean;
  extender: boolean;
  readonly duration?: Duration | undefined;
  readonly from: From;
}

/* what a context is given: its instrument names, from \with or \set */
export interface ContextWith {
  instrument?: string;
  shortInstrument?: string;
  /* the instrument of General MIDI it sounds as (midiInstrument) */
  midi?: string;
}

export type Music =
  | { readonly t: 'seq'; readonly items: Music[]; readonly from: From }
  /* music at once: in voices of their own where it is <<{ } \\ { }>>, and two parts set on one staff where \partCombine
     made it (combined) */
  | {
      readonly t: 'sim';
      readonly items: Music[];
      readonly voices: boolean;
      readonly combined?: boolean;
      readonly from: From;
    }
  | { readonly t: 'event'; readonly event: EventDraft }
  | {
      readonly t: 'context';
      readonly type: string;
      readonly id?: string | undefined;
      readonly create: boolean;
      readonly with: ContextWith;
      readonly music: Music;
      readonly from: From;
    }
  | { readonly t: 'lyrics'; readonly syllables: SyllableDraft[]; readonly from: From }
  | { readonly t: 'lyricsto'; readonly voice: string; readonly music: Music; readonly from: From }
  | { readonly t: 'addlyrics'; readonly music: Music; readonly lyrics: Music[]; readonly from: From }
  | {
      readonly t: 'set';
      readonly context: string;
      readonly property: string;
      readonly value: string;
      readonly from: From;
    }
  | { readonly t: 'voice'; readonly role: number; readonly from: From }
  | {
      readonly t: 'repeat';
      readonly type: string;
      readonly count: number;
      readonly music: Music;
      readonly alternatives: Music[];
      readonly from: From;
    }
  | { readonly t: 'times'; readonly factor: Rational; readonly music: Music; readonly from: From }
  /* grace notes, and after grace notes (\afterGrace), which stand at a fraction of the note before them, 3/4 unless
     given */
  | { readonly t: 'grace'; readonly music: Music; readonly after?: Rational; readonly from: From }
  | { readonly t: 'relative'; readonly music: Music; readonly from: From }
  /* a bar check, |, where a bar is to end */
  | { readonly t: 'check'; readonly from: From }
  /* \change Staff = "name": what the voice holds after it stands on that staff, until it changes back */
  | { readonly t: 'change'; readonly staff: string; readonly from: From }
  /* a construct the designer does not draw, of the length its music has where it has one */
  | { readonly t: 'gap'; readonly construct: string; readonly music?: Music; readonly from: From };

/* a copy, so that music held by a variable is changed by \relative or \transpose only where it is used. What these
   and placing change is copied: every piece of music, an event and its notes, the syllables of lyrics (their hyphens
   and extenders) and what a context is given; what is never changed in place is shared: where a piece is written,
   pitches, durations, lengths and marks. A variable used many times is copied each time, so this is kept narrow. */
export function copyOf(music: Music): Music {
  switch (music.t) {
    case 'event': {
      const event = music.event;
      return {
        t: 'event',
        event: event.notes ? { ...event, notes: event.notes.map(note => ({ ...note })) } : { ...event },
      };
    }
    case 'seq':
    case 'sim':
      return { ...music, items: music.items.map(copyOf) };
    case 'lyrics':
      return { ...music, syllables: music.syllables.map(one => ({ ...one })) };
    case 'context':
      return { ...music, with: { ...music.with }, music: copyOf(music.music) };
    case 'addlyrics':
      return { ...music, music: copyOf(music.music), lyrics: music.lyrics.map(copyOf) };
    case 'repeat':
      return { ...music, music: copyOf(music.music), alternatives: music.alternatives.map(copyOf) };
    case 'lyricsto':
    case 'times':
    case 'grace':
    case 'relative':
      return { ...music, music: copyOf(music.music) };
    case 'gap':
      return music.music ? { ...music, music: copyOf(music.music) } : { ...music };
    default:
      return { ...music };
  }
}

/* every event of music, in the order it is written */
/* the music with every repeat written out, as \unfoldRepeats has LilyPond engrave and play it */
export function unfolded(music: Music): Music {
  switch (music.t) {
    case 'seq':
    case 'sim':
      return { ...music, items: music.items.map(unfolded) };
    case 'repeat':
      return {
        ...music,
        type: music.type === 'volta' || music.type === 'segno' ? 'unfold' : music.type,
        music: unfolded(music.music),
        alternatives: music.alternatives.map(unfolded),
      };
    case 'addlyrics':
      return { ...music, music: unfolded(music.music) };
    case 'context':
    case 'times':
    case 'grace':
    case 'relative':
    case 'lyricsto':
      return { ...music, music: unfolded(music.music) };
    case 'gap':
      return music.music ? { ...music, music: unfolded(music.music) } : music;
    default:
      return music;
  }
}

export const eachEvent = (music: Music, visit: (event: EventDraft) => void): void => {
  switch (music.t) {
    case 'event':
      visit(music.event);
      return;
    case 'seq':
    case 'sim':
      music.items.forEach(item => {
        eachEvent(item, visit);
      });
      return;
    case 'repeat':
      eachEvent(music.music, visit);
      music.alternatives.forEach(item => {
        eachEvent(item, visit);
      });
      return;
    case 'addlyrics':
    case 'context':
    case 'times':
    case 'grace':
    case 'relative':
    case 'lyricsto':
      eachEvent(music.music, visit);
      return;
    default:
  }
};

const eachNote = (music: Music, visit: (note: Note, event: EventDraft, first: boolean) => void): void => {
  switch (music.t) {
    case 'event':
      music.event.notes?.forEach((note, index) => {
        visit(note, music.event, index === 0);
      });
      return;
    case 'seq':
    case 'sim':
      music.items.forEach(item => {
        eachNote(item, visit);
      });
      return;
    case 'addlyrics':
      eachNote(music.music, visit);
      return;
    case 'repeat':
      eachNote(music.music, visit);
      music.alternatives.forEach(item => {
        eachNote(item, visit);
      });
      return;
    case 'context':
    case 'times':
    case 'grace':
    case 'relative':
    case 'lyricsto':
      eachNote(music.music, visit);
      return;
    default:
  }
};

/* \relative: every pitch from the one before, a chord's notes each from the one before it and the note after a chord
   from its first note; music already made relative inside it is left as it is, and what follows it goes on from the pitch before it */
export function makeRelative(music: Music, start: Pitch): Music {
  let before = start;
  let chord: readonly Pitch[] = [];
  const walk = (part: Music): void => {
    switch (part.t) {
      case 'event': {
        const notes = part.event.notes;
        /* a key's pitch, a chord name and a figure are no notes: they leave the one before as it is */
        /* nor is a drum, which stands where it stands */
        if (
          !notes?.length ||
          ['chordName', 'figure', 'key'].includes(part.event.kind) ||
          present(notes[0], 'notes[0]').drum
        ) {
          return;
        }
        /* q is the chord before as it sounds, which LilyPond repeats after \relative made its pitches */
        if (part.event.repeated) {
          notes.forEach((note, index) => {
            if (chord[index]) {
              notes[index] = { ...note, pitch: chord[index] };
            }
          });
          return;
        }
        let inChord = before;
        notes.forEach((note, index) => {
          const marks = note.pitch.octave + 1;
          const pitch = relativeTo(inChord, note.pitch.step, note.pitch.alter, marks);
          notes[index] = { ...note, pitch };
          inChord = pitch;
        });
        before = present(notes[0], 'notes[0]').pitch;
        if (part.event.kind === 'chord') {
          chord = notes.map(note => note.pitch);
        }
        return;
      }
      /* as LilyPond 2.26 does: what comes after it goes on from the pitch before it (tests/reference) */
      case 'relative':
        return;
      case 'seq':
      case 'sim':
        part.items.forEach(walk);
        return;
      case 'addlyrics':
        walk(part.music);
        return;
      case 'repeat':
        walk(part.music);
        part.alternatives.forEach(walk);
        return;
      case 'context':
      case 'times':
      case 'grace':
      case 'lyricsto':
        walk(part.music);
        return;
      default:
    }
  };
  walk(music);
  return { t: 'relative', music, from: 'from' in music ? music.from : music.event.from };
}

/* \fixed: every pitch an octave mark more or less, as its pitch is above or below c */
export function makeFixed(music: Music, by: Pitch): Music {
  eachNote(music, (note, event) => {
    if (event.kind === 'key' || note.drum) {
      return;
    }
    (note as { pitch: Pitch }).pitch = { ...note.pitch, octave: note.pitch.octave + by.octave + 1 };
  });
  return { t: 'relative', music, from: 'from' in music ? music.from : music.event.from };
}

/* \transpose: every pitch, and a key's, by the interval from one pitch to another */
export function transpose(music: Music, from: Pitch, to: Pitch): Music {
  eachNote(music, note => {
    if (note.drum) {
      return;
    }
    (note as { pitch: Pitch }).pitch = transposed(note.pitch, from, to);
  });
  return music;
}
