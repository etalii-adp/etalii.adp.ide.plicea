/* The music of a score laid out in time before it is laid out on paper (etalii.adp spec 120, FR-018, research R4): its
   staves in order with the braces and brackets that join them, its bars, and in each bar the columns where something
   starts, each as wide as LilyPond's rule of spacing by duration asks and as its signs need. */
import type { Lyrics, MusicEvent, Staff, StaffGroup, Voice } from '../../format/types';
import { type Rational, value } from '../../format/rational';
import type { Clef } from '../../../../../libraries/library-vexflow/0.0.1/client/public';

/* LilyPond's defaults: the space added for each doubling of a duration, and how many of it the shortest gets */
export const SPACING_INCREMENT = 1.2;
export const SHORTEST_SPACE = 2.0;

export interface StaffPlan {
  readonly staff: Staff;
  readonly index: number;
  /* the voices drawn, with their events in time order */
  readonly voices: readonly Voice[];
  readonly lyrics: readonly Lyrics[];
}

export interface GroupPlan {
  readonly kind: 'brace' | 'bracket';
  readonly from: number;
  readonly to: number;
  readonly name?: string | undefined;
  readonly shortName?: string | undefined;
}

/* what one voice has in a column */
export interface Entry {
  readonly staff: number;
  readonly voice: number;
  readonly event: MusicEvent;
}

export interface Column {
  readonly at: Rational;
  /* grace notes before a moment: -1 for the last before it, -2 before that; 0 the moment itself */
  readonly grace: number;
  readonly entries: Entry[];
  /* the space it asks after its left edge by its duration, the ink it holds, and the room it needs before it */
  ideal: number;
  ink: number;
  before: number;
}

/* what a staff starts a bar with, where it changes there */
export interface Start {
  clef?: Clef;
  key?: number;
  time?: string;
}

export type Opening = Start & { clef: Clef };

export interface BarPlan {
  readonly index: number;
  /* its number, and the numbers of bars of rest it stands for where those are drawn as one */
  readonly number: number;
  readonly numbers: number;
  readonly at: Rational;
  readonly end: Rational;
  readonly time: string;
  readonly columns: Column[];
  /* the changes at its start, by staff; changes inside it are in its columns' entries */
  readonly starts: Map<number, Start>;
  /* the line that ends it */
  line: 'single' | 'double' | 'end' | 'repeatBegin' | 'repeatEnd' | 'repeatBoth' | 'dashed' | 'none';
  /* a repeat that starts with it */
  repeatStart: boolean;
  /* what is asked of the break after it */
  breakAfter?: 'break' | 'pageBreak' | 'noBreak' | undefined;
  /* tempo marks, rehearsal marks and volta numbers above it, at their moments */
  readonly above: Array<{ readonly at: Rational; readonly text: string }>;
}

export interface Plan {
  readonly staves: readonly StaffPlan[];
  readonly groups: readonly GroupPlan[];
  readonly bars: readonly BarPlan[];
  /* what each staff starts the score with */
  readonly opening: readonly Opening[];
}

export const DRAWN: ReadonlySet<string> = new Set(['note', 'chord', 'rest', 'fullBarRest', 'spacer', 'chordName']);

/* the staves of a group in order, and the braces and brackets that join them */
export function stavesOf(
  group: StaffGroup,
  staves: Staff[] = [],
  groups: GroupPlan[] = [],
): { staves: Staff[]; groups: GroupPlan[] } {
  const from = staves.length;
  for (const child of group.children) {
    if (child.type === 'group') {
      stavesOf(child, staves, groups);
    } else if (
      child.kind === 'Staff' ||
      child.kind === 'RhythmicStaff' ||
      child.kind === 'DrumStaff' ||
      child.kind === 'TabStaff' ||
      child.kind === 'ChordNames'
    ) {
      staves.push(child);
    }
  }
  const to = staves.length - 1;
  if (group.kind !== 'none' && to >= from) {
    const kind = group.kind === 'PianoStaff' || group.kind === 'GrandStaff' ? 'brace' : 'bracket';
    groups.push({ kind, from, to, name: group.instrument, shortName: group.shortInstrument });
  }
  return { staves, groups };
}

/* the duration a column's space is reckoned by: from it to the next thing that starts on any staff */
export const spaceFor = (duration: number, shortest: number): number =>
  SPACING_INCREMENT *
  (duration < shortest ? SHORTEST_SPACE - 1 + duration / shortest : SHORTEST_SPACE + Math.log2(duration / shortest));

export const restsOnly = (bar: BarPlan): boolean =>
  bar.columns.length > 0 &&
  bar.columns.every(column => column.entries.every(entry => entry.event.kind === 'fullBarRest'));

/* The column of a bar at a moment. */
export function columnAt(columns: Map<string, Column>, at: Rational, grace: number): Column {
  const key = `${at.n}/${at.d}:${grace}`;
  let column = columns.get(key);
  if (!column) {
    column = { at, grace, entries: [], ideal: 0, ink: 0, before: 0 };
    columns.set(key, column);
  }
  return column;
}

/* LilyPond's common shortest duration: in each bar the shortest note or rest that starts there, and of those the one
   most bars have (the shorter where as many have each), never longer than a dotted eighth (base-shortest-duration) */
export function commonShortest(bars: readonly BarPlan[]): number {
  const counts = new Map<number, number>();
  for (const bar of bars) {
    let shortest = Infinity;
    for (const column of bar.columns) {
      if (column.grace !== 0) {
        continue;
      }
      for (const { event } of column.entries) {
        if ((event.kind === 'note' || event.kind === 'chord' || event.kind === 'rest') && !event.grace) {
          const length = value(event.length);
          if (length > 0) {
            shortest = Math.min(shortest, length);
          }
        }
      }
    }
    if (shortest < Infinity) {
      counts.set(shortest, (counts.get(shortest) ?? 0) + 1);
    }
  }
  let best = 1 / 8;
  let most = 0;
  for (const [shortest, count] of counts) {
    if (count > most || (count === most && shortest < best)) {
      [best, most] = [shortest, count];
    }
  }
  return Math.max(Math.min(best, 3 / 16), 1 / 64);
}
