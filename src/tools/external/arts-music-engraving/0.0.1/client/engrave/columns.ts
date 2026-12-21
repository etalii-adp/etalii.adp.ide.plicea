/* The music of a score laid out in time before it is laid out on paper (etalii.adp spec 120, FR-018, research R4): its
   staves in order with the braces and brackets that join them, its bars, and in each bar the columns where something
   starts, each as wide as LilyPond's rule of spacing by duration asks and as its signs need. */
import type { Bravura, Clef } from '../../../../../libraries/library-vexflow/0.0.1/client/public';
import { add, compare, rational, same, sub, value, ZERO, type Rational } from '../../model/rational';
import type { Lyrics, MusicEvent, ScoreMusic, Staff, StaffGroup, Voice } from '../../model/types';
import { clefNamed, fifthsOf, timeShown } from './notation';
import { present } from '../../../../../../core/platform/present';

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
  readonly name?: string;
  readonly shortName?: string;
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
  breakAfter?: 'break' | 'pageBreak' | 'noBreak';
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

const DRAWN = new Set(['note', 'chord', 'rest', 'fullBarRest', 'spacer', 'chordName']);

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
const spaceFor = (duration: number, shortest: number): number =>
  SPACING_INCREMENT *
  (duration < shortest ? SHORTEST_SPACE - 1 + duration / shortest : SHORTEST_SPACE + Math.log2(duration / shortest));

/* lays a score out in time */
export function planOf(score: ScoreMusic, bravura: Bravura): Plan {
  const { staves, groups } = stavesOf(score.music);
  const plans: StaffPlan[] = staves.map((staff, index) => ({
    staff,
    index,
    voices: staff.voices.filter(voice => !voice.hidden),
    lyrics: staff.lyrics,
  }));
  const bars: BarPlan[] = score.bars.map((bar, index) => ({
    index,
    number: bar.number,
    numbers: 1,
    at: bar.at,
    end: score.bars[index + 1]?.at ?? score.length,
    time: bar.time,
    columns: [],
    starts: new Map(),
    line: index + 1 === score.bars.length ? 'end' : 'single',
    repeatStart: false,
    above: [],
  }));
  if (!bars.length) {
    return {
      staves: plans,
      groups,
      bars,
      opening: plans.map((plan): Opening => ({ clef: plan.staff.kind === 'DrumStaff' ? 'percussion' : 'treble' })),
    };
  }
  /* the last bar that starts at or before a moment, found by halving: a score has thousands of events and hundreds of
     bars */
  const barAt = (at: Rational): BarPlan => {
    let low = 0;
    let high = bars.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (compare(present(bars[middle], 'bars[middle]').at, at) <= 0) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    return present(bars[low], 'bars[low]');
  };
  /* a bar that ends where a moment is: the bar before the one that starts there */
  const barEnding = (at: Rational): BarPlan | undefined => {
    const index = bars.findIndex(bar => same(bar.at, at));
    return index > 0 ? bars[index - 1] : index < 0 && same(at, score.length) ? bars.at(-1) : undefined;
  };
  const opening: Opening[] = plans.map((plan): Opening => ({
    clef: plan.staff.kind === 'DrumStaff' ? 'percussion' : 'treble',
  }));
  const columns = new Map<string, Column>();
  const compressedAt: Array<{ at: Rational; on: boolean }> = [];
  for (const plan of plans) {
    plan.voices.forEach((voice, voiceIndex) => {
      let graceRun: MusicEvent[] = [];
      for (const event of voice.events) {
        const bar = barAt(event.at);
        const atStart = same(bar.at, event.at);
        switch (event.kind) {
          case 'clef':
          case 'key':
          case 'time': {
            const change: Start =
              event.kind === 'clef'
                ? { clef: clefNamed(event.value) }
                : event.kind === 'key'
                  ? { key: fifthsOf(event) }
                  : { time: timeShown(event.value ?? '4/4') };
            if (same(event.at, ZERO)) {
              Object.assign(present(opening[plan.index], 'opening[plan.index]'), change);
            } else if (atStart) {
              /* a time is every staff's */
              const staves = event.kind === 'time' ? plans.map(one => one.index) : [plan.index];
              for (const staff of staves) {
                bar.starts.set(staff, { ...bar.starts.get(staff), ...change });
              }
            } else if (event.kind === 'clef') {
              columnAt(columns, event.at, 0).entries.push({ staff: plan.index, voice: voiceIndex, event });
            }
            break;
          }
          case 'bar': {
            const ending = barEnding(event.at);
            const line = event.value ?? '|';
            const kind =
              line === '|.'
                ? 'end'
                : line === '||'
                  ? 'double'
                  : line.startsWith(':') && line.endsWith(':')
                    ? 'repeatBoth'
                    : line.startsWith(':')
                      ? 'repeatEnd'
                      : line.endsWith(':')
                        ? 'repeatBegin'
                        : line === ''
                          ? 'none'
                          : line === '!'
                            ? 'dashed'
                            : 'single';
            if (kind === 'repeatBegin' && atStart) {
              bar.repeatStart = true;
            } else if (ending) {
              ending.line = kind;
            }
            break;
          }
          case 'repeat': {
            if (event.value === 'start') {
              /* a repeat from the very start has no sign */
              if (atStart && compare(event.at, ZERO) > 0) {
                bar.repeatStart = true;
              }
            } else {
              const ending = barEnding(event.at);
              if (ending) {
                ending.line = ending.line === 'repeatBegin' ? 'repeatBoth' : 'repeatEnd';
              }
            }
            break;
          }
          case 'volta':
          case 'tempo':
          case 'mark':
            if (event.value && !event.value.startsWith('ottava:')) {
              bar.above.push({ at: event.at, text: event.value.replace(/^\w+:/, '') });
            }
            break;
          case 'break': {
            const ending = barEnding(event.at) ?? bar;
            ending.breakAfter = event.value === 'pageBreak' ? 'pageBreak' : 'break';
            break;
          }
          case 'timing':
            if (event.value === 'compress' || event.value === 'expand') {
              compressedAt.push({ at: event.at, on: event.value === 'compress' });
            }
            break;
          default:
            if (!DRAWN.has(event.kind)) {
              break;
            }
            if (event.grace) {
              graceRun.push(event);
              break;
            }
            graceRun.forEach((grace, index) => {
              columnAt(columns, event.at, index - graceRun.length).entries.push({
                staff: plan.index,
                voice: voiceIndex,
                event: grace,
              });
            });
            graceRun = [];
            columnAt(columns, event.at, 0).entries.push({ staff: plan.index, voice: voiceIndex, event });
            /* a rest of several bars is a rest in each of them, unless they are drawn as one */
            if (event.kind === 'fullBarRest') {
              const end = add(event.at, event.length);
              for (const later of bars) {
                if (compare(later.at, event.at) > 0 && compare(later.at, end) < 0) {
                  columnAt(columns, later.at, 0).entries.push({ staff: plan.index, voice: voiceIndex, event });
                }
              }
            }
        }
      }
    });
  }
  /* each bar takes its columns, in time and grace order */
  const ordered = [...columns.values()].sort((a, b) => compare(a.at, b.at) || a.grace - b.grace);
  for (const column of ordered) {
    barAt(column.at).columns.push(column);
  }
  const shortest = commonShortest(bars);
  for (const bar of bars) {
    widthsOf(bar, shortest, flaggedOf(bar), bravura);
  }
  /* bars of rest on every staff, while rests are compressed, are drawn as one */
  compressedAt.sort((a, b) => compare(a.at, b.at));
  const merged: BarPlan[] = [];
  for (const bar of bars) {
    const compress = compressedAt.filter(one => compare(one.at, bar.at) <= 0).at(-1)?.on ?? false;
    const last = merged.at(-1);
    if (
      compress &&
      last &&
      restsOnly(last) &&
      restsOnly(bar) &&
      !bar.starts.size &&
      !bar.above.length &&
      last.line === 'single' &&
      !last.breakAfter
    ) {
      merged[merged.length - 1] = {
        ...last,
        end: bar.end,
        numbers: last.numbers + 1,
        line: bar.line,
        breakAfter: bar.breakAfter,
      };
    } else {
      merged.push(bar);
    }
  }
  /* bars of rest drawn as one show their number over the rest, which takes room */
  for (const bar of merged) {
    if (bar.numbers > 1) {
      for (const column of bar.columns) {
        column.ink = Math.max(column.ink, 8);
        column.ideal = Math.max(column.ideal, 8.3);
      }
    }
  }
  return { staves: plans, groups, bars: merged, opening };
}

const restsOnly = (bar: BarPlan): boolean =>
  bar.columns.length > 0 &&
  bar.columns.every(column => column.entries.every(entry => entry.event.kind === 'fullBarRest'));

function columnAt(columns: Map<string, Column>, at: Rational, grace: number): Column {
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
function commonShortest(bars: readonly BarPlan[]): number {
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

/* The eighths and shorter of a bar that are drawn with a flag: those with no such note beside them in their voice to
   be beamed with. Beamed notes have no flag, so they need no room for one. */
function flaggedOf(bar: BarPlan): Set<MusicEvent> {
  const voices = new Map<string, MusicEvent[]>();
  for (const column of bar.columns) {
    for (const { staff, voice, event } of column.entries) {
      const key = `${staff}/${voice}`;
      if (!voices.has(key)) {
        voices.set(key, []);
      }
      present(voices.get(key), 'voices.get(key)').push(event);
    }
  }
  const short = (event: MusicEvent | undefined): boolean =>
    !!event && (event.kind === 'note' || event.kind === 'chord') && !event.grace && (event.duration?.log ?? 2) >= 3;
  const flagged = new Set<MusicEvent>();
  for (const events of voices.values()) {
    events.forEach((event, index) => {
      if (short(event) && !short(events[index - 1]) && !short(events[index + 1])) {
        flagged.add(event);
      }
    });
  }
  return flagged;
}

const HEADS: Record<number, string> = { [-1]: 'noteheadDoubleWhole', 0: 'noteheadWhole', 1: 'noteheadHalf' };

/* the space each column of a bar asks, and the ink it holds */
function widthsOf(bar: BarPlan, shortest: number, flagged: ReadonlySet<MusicEvent>, bravura: Bravura): void {
  const main = bar.columns.filter(column => column.grace === 0);
  for (const column of bar.columns) {
    let ink = 0;
    let before = 0;
    let dots = 0;
    let flag = 0;
    for (const { event } of column.entries) {
      if (event.kind === 'spacer') {
        continue;
      }
      if (event.kind === 'fullBarRest') {
        ink = Math.max(ink, 2);
        continue;
      }
      const log = event.duration?.log ?? 2;
      const head = event.kind === 'rest' ? 1.2 : bravura.width(HEADS[log] ?? 'noteheadBlack');
      /* a second in a chord puts a head on the other side of the stem */
      const steps = (event.notes ?? []).map(note => note.pitch.octave * 7 + note.pitch.step).sort((a, b) => a - b);
      const seconds = steps.some(
        (step, index) => index > 0 && step - present(steps[index - 1], 'steps[index - 1]') === 1,
      );
      ink = Math.max(ink, head * (seconds ? 2 : 1) * (event.grace ? 0.7 : 1));
      const accidentals = (event.notes ?? []).filter(note => note.pitch.alter !== 0 || note.accidental).length;
      before = Math.max(before, Math.min(accidentals, 3) * 1.1);
      dots = Math.max(dots, (event.duration?.dots ?? 0) * 0.6);
      flag = Math.max(flag, flagged.has(event) ? 0.9 : 0);
    }
    column.ink = ink + dots + flag;
    const asked = column.ink;
    column.before = before;
    if (column.grace < 0) {
      column.ideal = column.ink + 0.6;
      continue;
    }
    const index = main.indexOf(column);
    const next = main[index + 1]?.at ?? bar.end;
    const distance = value(sub(next, column.at));
    column.ideal = Math.max(spaceFor(distance, shortest), asked + 0.3);
  }
}

/* the rational length of the music in bars, for the tests */
export const barsLength = (plan: Plan): Rational =>
  plan.bars.reduce((sum, bar) => add(sum, sub(bar.end, bar.at)), rational(0));
