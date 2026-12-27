/* Music placed in staves and voices, each event at its moment (etalii.adp spec 120, data-model.md), as LilyPond's
   contexts place it: \new Staff and the groups of staves make what they say, music with no staff of its own goes into
   one made for it, << { } \\ { } >> makes voices on one staff, lyrics follow the voice they are given or are written
   beside, tuplets scale their notes and grace notes take no time. The bars come from the time signatures and an
   upbeat, and a bar check that falls inside a bar is a problem where it is written. */
import type { Duration, From, MusicEvent, Staff, StaffGroup, Voice } from './types';
import { type Rational, add, compare, mul, rational, same } from './rational';
import { type Music, copyOf } from '../format/music';

/* how long a duration lasts, as a fraction of a whole note; once for each duration, which reading a score again
   mostly shares */
const LENGTHS = new WeakMap<Duration, Rational>();
/* How long a duration is, as a fraction of a whole note. */
export function lengthOf(duration: Duration): Rational {
  let known = LENGTHS.get(duration);
  if (!known) {
    LENGTHS.set(duration, (known = lengthNow(duration)));
  }
  return known;
}
function lengthNow(duration: Duration): Rational {
  let length = duration.log >= 0 ? rational(1, 2 ** duration.log) : rational(2 ** -duration.log);
  let dot = length;
  for (let i = 0; i < duration.dots; i++) {
    dot = mul(dot, rational(1, 2));
    length = add(length, dot);
  }
  return mul(length, duration.factor);
}

export interface Place {
  readonly group: StaffGroup;
  readonly staff?: Staff | undefined;
  readonly voice?: Voice | undefined;
  readonly factor: Rational;
  readonly grace: boolean;
  /* inside \repeat tremolo: every note bears the strokes of a tremolo */
  readonly tremolo?: boolean;
}

export const copy = copyOf;

/* where music in braces or in << >> is written, through \relative, \fixed or \transpose before it: its end is where
   what follows the music may be written */
export function bracedOf(music: Music): From | undefined {
  if (music.t === 'seq' || music.t === 'sim') {
    return music.from;
  }
  return music.t === 'relative' ? bracedOf(music.music) : undefined;
}

/* What \partCombine shows of two parts on one staff, as LilyPond 2.26 sets them: where both rest alike, one rest; where
   one part rests while the other plays, its rest is not shown (solo); notes in unison keep a head each. What is not shown stays in its voice as a spacer, so it keeps its place and the file's words. */
export function combine(one: Voice, two: Voice, from: Rational, to: Rational): void {
  one.combined = true;
  two.combined = true;
  const within = (voice: Voice) =>
    voice.events.filter(event => compare(event.at, from) >= 0 && compare(event.at, to) < 0 && !event.grace);
  const sounding = (voice: Voice, start: Rational, end: Rational) =>
    within(voice).some(
      event =>
        (event.kind === 'note' || event.kind === 'chord') &&
        compare(event.at, end) < 0 &&
        compare(add(event.at, event.length), start) > 0,
    );
  const hide = (event: MusicEvent) => {
    (event as { kind: MusicEvent['kind'] }).kind = 'spacer';
  };
  const resting = (event: MusicEvent) => event.kind === 'rest' || event.kind === 'fullBarRest';
  const second = within(two);
  for (const event of within(one)) {
    const end = add(event.at, event.length);
    if (resting(event)) {
      const alike = second.find(
        other => resting(other) && same(other.at, event.at) && same(other.length, event.length),
      );
      if (alike) {
        hide(alike);
      } else if (sounding(two, event.at, end)) {
        hide(event);
      }
    }
  }
  for (const event of second) {
    if (resting(event) && sounding(one, event.at, add(event.at, event.length))) {
      hide(event);
    }
  }
}
