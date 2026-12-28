/* How the designer's reading and engraving of a score compare with LilyPond 2.26's (etalii.adp spec 120, FR-040 to
   FR-044, SC-003, SC-004, contracts/engraving.md): the content of every bar, staff by staff (what is a note or a rest,
   its pitch, its duration, its place in the bar), which must be equal; the bar each system starts with and the number
   of pages, which are measured. A reference is the JSON that make.mjs wrote with dump.ly. */
import { readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { readScore } from '../../format/reading/read-score';
import { placeScore, voicesOf } from '../../format/place-score';
import { nameOf, marksOf } from '../../format/pitch';
import { add, compare as order, mul, rational, sub, type Rational } from '../../format/rational';
import type { Duration, MusicEvent, Staff, StaffGroup } from '../../format/types';
import { present } from '../../../../../../core/platform/present';

export interface Dumped {
  readonly kind: 'note' | 'rest' | 'fullBarRest';
  readonly staff: number;
  readonly bar: number;
  readonly at: string;
  readonly pitch?: string;
  readonly duration?: string;
  readonly x: number;
  readonly y: number;
}
export interface DumpedBook {
  readonly book: number;
  readonly pages: Array<{
    number: number;
    systems: Array<{ firstBar: number; staves: Array<{ number: number; name: string }> }>;
  }>;
  readonly events: Dumped[];
}
export interface Reference {
  readonly file: string;
  readonly lilypond: string;
  readonly books: DumpedBook[];
}

/* a duration as LilyPond writes it: 4., \breve, 8*2/3 */
export function durationText(duration: Duration): string {
  const base = duration.log === -1 ? '\\breve' : duration.log === -2 ? '\\longa' : String(2 ** duration.log);
  const { n, d } = duration.factor;
  return base + '.'.repeat(duration.dots) + (n === d ? '' : d === 1 ? `*${n}` : `*${n}/${d}`);
}

/* how long a duration as LilyPond writes it lasts, as a fraction of a whole note: a tremolo's 2*1/2 and the model's
   64*16 are one length written two ways */
export function lengthText(text: string): string {
  const found = /^(\\breve|\\longa|\d+)(\.*)(?:\*(\d+)(?:\/(\d+))?)?$/.exec(text);
  if (!found) {
    return text;
  }
  const base =
    found[1] === '\\breve' ? rational(2) : found[1] === '\\longa' ? rational(4) : rational(1, Number(found[1]));
  let length = base;
  for (let dot = 1; dot <= present(found[2], 'found[2]').length; dot++) {
    length = add(length, rational(base.n, base.d * 2 ** dot));
  }
  const factor = found[3] ? rational(Number(found[3]), Number(found[4] ?? 1)) : rational(1);
  return fraction(mul(length, factor));
}

/* one thing of a bar of a staff, as both sides say it: its place in the bar, a grace note, kind, pitch and duration */
const keyOf = (bar: number, at: string, grace: boolean, kind: string, pitch = '', duration = ''): string =>
  `${bar} ${at}${grace ? ' grace' : ''} ${kind} ${pitch} ${duration && lengthText(duration)}`.trimEnd();

const fraction = ({ n, d }: Rational): string => `${n}/${d}`;

/* LilyPond's place of an event: the bar and where in it, with a grace note's own time after its main time */
function placeOf(at: string): { at: string; grace: boolean } {
  const found = /^(-?\d+\/\d+)([+-]\d+\/\d+)?$/.exec(at);
  return { at: found ? present(found[1], 'found[1]') : at, grace: !!found?.[2] };
}

/* where rests of whole bars start and stop being set as one, in the order they come */
const timings = new WeakMap<StaffGroup, MusicEvent[]>();
function timingsOf(group: StaffGroup): MusicEvent[] {
  let found = timings.get(group);
  if (!found) {
    found = voicesOf(group)
      .flatMap(voice => voice.events)
      .filter(event => event.kind === 'timing' && (event.value === 'compress' || event.value === 'expand'))
      .sort((a, b) => order(a.at, b.at));
    timings.set(group, found);
  }
  return found;
}

const staffKinds = new Set(['Staff', 'RhythmicStaff', 'DrumStaff']);
function stavesOf(group: StaffGroup): Staff[] {
  return group.children.flatMap(child =>
    child.type === 'group' ? stavesOf(child) : staffKinds.has(child.kind) ? [child] : [],
  );
}

/* what a staff of the designer's model holds, bar by bar, in the words of keyOf */
function modelKeys(
  staff: Staff,
  barStart: (event: MusicEvent) => Rational,
  compressed: (event: MusicEvent) => boolean,
): string[] {
  const keys: string[] = [];
  const add = (event: MusicEvent, kind: string, pitch?: string) => {
    const bar = event.bar === 0 ? 1 : event.bar;
    keys.push(
      keyOf(
        bar,
        fraction(sub(event.at, barStart(event))),
        event.grace,
        kind,
        pitch,
        event.duration && durationText(event.duration),
      ),
    );
  };
  for (const voice of staff.voices) {
    if (voice.hidden) {
      continue;
    }
    for (const event of voice.events) {
      if (event.kind === 'note' || event.kind === 'chord') {
        for (const note of event.notes ?? []) {
          add(event, 'note', nameOf(note.pitch, 'nederlands') + marksOf(note.pitch.octave));
        }
      } else if (event.kind === 'rest') {
        add(event, 'rest');
      } else if (event.kind === 'fullBarRest')
      /* rests of whole bars set as one, where \compressFullBarRests or skipBars asks it, are one rest */
      {
        for (let bar = 0; bar < (compressed(event) ? 1 : (event.bars ?? 1)); bar++) {
          keys.push(keyOf((event.bar === 0 ? 1 : event.bar) + bar, '0/1', false, 'fullBarRest'));
        }
      }
    }
  }
  return keys.sort();
}

function dumpedKeys(events: readonly Dumped[]): string[] {
  return events
    .map(event => {
      const { at, grace } = placeOf(event.at);
      return event.kind === 'fullBarRest'
        ? keyOf(event.bar, '0/1', false, 'fullBarRest')
        : keyOf(event.bar, at, grace, event.kind, event.pitch, event.duration);
    })
    .sort();
}

/* what one side has that the other has not, as a multiset */
function difference(a: readonly string[], b: readonly string[]): string[] {
  const left = new Map<string, number>();
  for (const key of b) {
    left.set(key, (left.get(key) ?? 0) + 1);
  }
  const only: string[] = [];
  for (const key of a) {
    const count = left.get(key) ?? 0;
    if (count) {
      left.set(key, count - 1);
    } else {
      only.push(key);
    }
  }
  return only;
}

export interface StaffCompared {
  readonly staff: number;
  readonly name: string;
  readonly events: number;
  /* what only the designer read, and what only LilyPond placed */
  readonly onlyDesigner: string[];
  readonly onlyLilyPond: string[];
  /* the rests of parts \partCombine sets on one staff that differ, which LilyPond shows or not by rules of its own:
     measured, not held to */
  readonly combinedRests: string[];
}
export interface Compared {
  readonly file: string;
  readonly staves: StaffCompared[];
  /* where the systems start, LilyPond's and the designer's, and the pages of each */
  readonly lilypondBreaks: number[];
  readonly lilypondPages: number;
  readonly problems: string[];
}

/* the designer's reading of a score, its included files read from beside it */
export function readFile(path: string): ReturnType<typeof placeScore> {
  const text = readFileSync(path, 'utf8');
  return placeScore(
    readScore(text, included => {
      try {
        return readFileSync(normalize(join(dirname(path), included)), 'utf8');
      } catch {
        return undefined;
      }
    }),
  );
}

/* the bars in which LilyPond shows a staff: those of the systems it is in, each from the bar it starts with to the bar
   the next system starts with */
function shownBars(books: readonly DumpedBook[], staff: number): (bar: number) => boolean {
  const ranges: Array<[number, number]> = [];
  for (const book of books) {
    const systems = book.pages.flatMap(page => page.systems);
    systems.forEach((system, index) => {
      if (!system.staves.some(one => one.number === staff)) {
        return;
      }
      const next = systems[index + 1]?.firstBar;
      ranges.push([system.firstBar, next !== undefined && next > system.firstBar ? next : Infinity]);
    });
  }
  return bar => ranges.some(([from, to]) => bar >= from && bar < to);
}

/* How the score the model reads of a reference compares with what LilyPond engraved of it, staff by staff. */
export function compare(reference: Reference, root: string): Compared {
  const score = readFile(join(root, reference.file));
  /* every staff of every score, in order, on both sides: a book or a \score outside a book is a book of the model, and
     LilyPond numbers the staves of a whole file in the order it made them, which is the order they are written in */
  const dumped = reference.books.filter(book => book.events.length);
  const events = dumped.flatMap(book => book.events);
  const numbers = [...new Set(events.map(event => event.staff))].sort((a, b) => a - b);
  const names = new Map(
    dumped
      .flatMap(book => book.pages.flatMap(page => page.systems.flatMap(system => system.staves)))
      .map(s => [s.number, s.name]),
  );
  const read = score.books.flatMap(book =>
    book.scores.flatMap(music =>
      stavesOf(music.music)
        /* a staff with no note or rest, as a movement whose music is not there, LilyPond leaves out */
        .filter(staff =>
          staff.voices.some(
            voice =>
              !voice.hidden &&
              voice.events.some(event => ['note', 'chord', 'rest', 'fullBarRest'].includes(event.kind)),
          ),
        )
        .map(staff => ({
          staff,
          compressed: (event: MusicEvent) => {
            let on = false;
            for (const one of music.music.children.length ? timingsOf(music.music) : []) {
              if (order(one.at, event.at) <= 0) {
                on = one.value === 'compress';
              }
            }
            return on;
          },
          /* the start of the bar an event is in, the bar numbered 1 for an upbeat, as LilyPond counts its place */
          start: (event: MusicEvent) => {
            const bars = music.bars;
            if (event.bar === 0) {
              return bars.find(b => b.number === 1)?.at ?? present(bars[0], 'bars[0]').at;
            }
            let found = present(bars[0], 'bars[0]');
            for (const bar of bars) {
              if (order(bar.at, event.at) <= 0) {
                found = bar;
              }
            }
            return found.at;
          },
        })),
    ),
  );
  const staves: StaffCompared[] = [];
  const problems: string[] = [];
  if (read.length !== numbers.length) {
    problems.push(`the designer reads ${read.length} staves, LilyPond engraved ${numbers.length}`);
  }
  for (let at = 0; at < Math.min(read.length, numbers.length); at++) {
    /* a staff LilyPond took out of a system where it is empty (\RemoveEmptyStaves) shows none of its rests there */
    const shown = shownBars(dumped, present(numbers[at], 'numbers[at]'));
    const designer = modelKeys(
      present(read[at], 'read[at]').staff,
      present(read[at], 'read[at]').start,
      present(read[at], 'read[at]').compressed,
    ).filter(key => shown(Number(key.split(' ')[0])));
    const lilypond = dumpedKeys(events.filter(event => event.staff === numbers[at]));
    const combined = present(read[at], 'read[at]').staff.voices.some(voice => voice.combined);
    const rest = (key: string) => combined && / (rest|fullBarRest)( |$)/.test(key);
    const onlyDesigner = difference(designer, lilypond);
    const onlyLilyPond = difference(lilypond, designer);
    staves.push({
      staff: present(numbers[at], 'numbers[at]'),
      name: present(read[at], 'read[at]').staff.instrument ?? names.get(present(numbers[at], 'numbers[at]')) ?? '',
      events: lilypond.length,
      onlyDesigner: onlyDesigner.filter(key => !rest(key)),
      onlyLilyPond: onlyLilyPond.filter(key => !rest(key)),
      combinedRests: [...onlyDesigner, ...onlyLilyPond].filter(rest),
    });
  }
  return {
    file: reference.file,
    staves,
    lilypondBreaks: dumped.flatMap(book => book.pages.flatMap(page => page.systems.map(system => system.firstBar))),
    lilypondPages: dumped.reduce((pages, book) => pages + book.pages.length, 0),
    problems,
  };
}
