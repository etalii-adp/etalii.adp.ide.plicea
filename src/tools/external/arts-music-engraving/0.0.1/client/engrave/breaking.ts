/* Where the systems of a score break, and how wide each bar is drawn in its system (etalii.adp spec 120, FR-018,
   research R4): every bar has a width it asks and a width it cannot go below; the breaks are the ones over the whole
   score that stretch or squeeze its systems least, as LilyPond's optimal breaker chooses them, where \break and
   \pageBreak force one and \noBreak forbids it. */
import type { BarPlan, Opening, Plan, Start } from './columns';
import type { Bravura, Clef } from '../../../../../libraries/library-vexflow/0.0.1/client/public';
import { clefNamed, timeShown } from './notation';
import { present } from '../../../../../../core/platform/present';

/* what a staff stands in at the start of a bar */
export interface State {
  clef: Clef;
  key: number;
  time: string;
}

/* the room after a bar line before the first note, and the bar line's own */
export const BAR_START = 1.2;
export const BAR_LINE = 0.6;

const CLEF_GLYPHS: Record<string, string> = { treble: 'gClef', bass: 'fClef', percussion: 'unpitchedPercussionClef1' };
export const clefWidth = (clef: Clef, bravura: Bravura): number =>
  bravura.width(
    CLEF_GLYPHS[clef.replace(/[_^]8$/, '')] ??
      (clef.includes('bass') || clef === 'subbass' || clef === 'baritone-f' ? 'fClef' : 'cClef'),
  ) + 1;
export const keyWidth = (fifths: number): number => (fifths ? Math.abs(fifths) * 1.0 + 0.8 : 0);
export const timeWidth = (time: string): number =>
  (time === 'C' || time === 'C|' ? 2.0 : Math.max(...time.split('/').map(part => part.length)) * 1.9) + 1.0;

/* the state of every staff at the start of every bar, and what changes there */
export function statesOf(plan: Plan): State[][] {
  const now: State[] = plan.opening.map((one: Opening) => ({
    clef: one.clef,
    key: one.key ?? 0,
    time: one.time ?? timeShown(plan.bars[0]?.time ?? '4/4'),
  }));
  return plan.bars.map(bar => {
    for (const [staff, start] of bar.starts) {
      Object.assign(present(now[staff], 'now[staff]'), defined(start));
    }
    const states = now.map(state => ({ ...state }));
    /* a clef changed inside the bar holds from the next */
    for (const column of bar.columns) {
      for (const entry of column.entries) {
        if (entry.event.kind === 'clef' && now[entry.staff]) {
          present(now[entry.staff], 'now[entry.staff]').clef = clefNamed(entry.event.value);
        }
      }
    }
    return states;
  });
}
const defined = (start: Start): Partial<State> =>
  Object.fromEntries(Object.entries(start).filter(([, one]) => one !== undefined));

/* the width of what a system starts with: the widest clef, key and time of its staves */
export function openingWidth(states: readonly State[], showTime: boolean, bravura: Bravura): number {
  let width = 0.8;
  width += Math.max(...states.map(state => clefWidth(state.clef, bravura)));
  width += Math.max(...states.map(state => keyWidth(state.key)));
  if (showTime) {
    width += Math.max(...states.map(state => timeWidth(state.time)));
  }
  return width;
}

/* the width of the changes a bar starts with inside a system */
export function changesWidth(bar: BarPlan, bravura: Bravura): number {
  let width = 0;
  for (const start of bar.starts.values()) {
    let one = 0;
    if (start.clef) {
      one += clefWidth(start.clef, bravura) * 0.8;
    }
    if (start.key !== undefined) {
      one += keyWidth(start.key) + (start.key === 0 ? 1.5 : 0);
    }
    if (start.time) {
      one += timeWidth(start.time);
    }
    width = Math.max(width, one);
  }
  return width;
}

/* the room each column of a bar takes at a stretch: what it asks times the stretch, never less than its ink and the room
   the next column needs before it */
export function allotments(bar: BarPlan, stretch: number): number[] {
  return bar.columns.map((column, index) => {
    const next = bar.columns[index + 1];
    /* the last column's space reaches to the first note of the next bar, as LilyPond's does: the bar line stands in it */
    const shared = next ? 0 : SHARED;
    return Math.max(column.ideal * stretch - shared, column.ink + (next?.before ?? 0) + 0.3);
  });
}
const SHARED = 1.4;

export const barWidth = (bar: BarPlan, stretch: number, bravura: Bravura): number =>
  BAR_START +
  (bar.columns[0]?.before ?? 0) +
  allotments(bar, stretch).reduce((sum, one) => sum + one, 0) +
  BAR_LINE +
  changesWidth(bar, bravura);

/* the stretch at which bars fill a width: 1 is the spacing they ask, more spreads them out */
export function stretchFor(bars: readonly BarPlan[], width: number, bravura: Bravura): number {
  const total = (stretch: number) => bars.reduce((sum, bar) => sum + barWidth(bar, stretch, bravura), 0);
  let low = 0.3;
  let high = 8;
  if (total(high) <= width) {
    return high;
  }
  if (total(low) >= width) {
    return low;
  }
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (total(middle) < width) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return (low + high) / 2;
}

export interface Line {
  readonly from: number;
  readonly to: number;
}

/* The breaks over the whole score that stretch and squeeze its systems least, as LilyPond's breaker weighs them: each
   bar is springs that stretch by what they ask and squeeze down to what their signs need, a line's force is how far
   its springs are pulled or pushed to fill it, and the breaks are those whose lines' forces squared add up least. A
   line squeezed below what its signs need cannot be. */
export function breaksOf(
  plan: Plan,
  states: ReadonlyArray<readonly State[]>,
  widthOf: (line: number) => number,
  raggedLast: boolean,
  bravura: Bravura,
): Line[] {
  const bars = plan.bars;
  const natural = bars.map(bar => barWidth(bar, 1, bravura));
  const least = bars.map(bar => barWidth(bar, 0, bravura));
  const springs = bars.map(bar => bar.columns.reduce((sum, column) => sum + column.ideal, 0));
  const count = bars.length;
  /* best[i]: the least cost of breaking the bars before i, and the line count it takes */
  const best: Array<{ cost: number; from: number; lines: number }> = [{ cost: 0, from: -1, lines: 0 }];
  for (let end = 1; end <= count; end++) {
    best[end] = { cost: Infinity, from: 0, lines: 0 };
    let width = 0;
    let narrowest = 0;
    let stretches = 0;
    for (let start = end - 1; start >= 0; start--) {
      /* a line may not go across a forced break, nor end where a break is forbidden */
      if (
        start < end - 1 &&
        (present(bars[start], 'bars[start]').breakAfter === 'break' ||
          present(bars[start], 'bars[start]').breakAfter === 'pageBreak')
      ) {
        break;
      }
      width += present(natural[start], 'natural[start]');
      narrowest += present(least[start], 'least[start]');
      stretches += present(springs[start], 'springs[start]');
      if (end < count && present(bars[end - 1], 'bars[end - 1]').breakAfter === 'noBreak') {
        continue;
      }
      const before = present(best[start], 'best[start]');
      if (before.cost === Infinity) {
        continue;
      }
      const opening = openingWidth(
        present(states[start], 'states[start]'),
        start === 0 || present(bars[start], 'bars[start]').starts.size > 0,
        bravura,
      );
      const available = widthOf(before.lines) - opening;
      /* too full even squeezed as far as it goes: a longer line is fuller still, unless it is the only bar */
      if (available < narrowest && end - start > 1) {
        break;
      }
      const force =
        available >= width
          ? (available - width) / Math.max(stretches, 0.001)
          : (SQUEEZE * (available - width)) / Math.max(width - narrowest, 0.001);
      const last = end === count;
      const cost = last && (raggedLast || force > 0) ? 0 : force * force;
      const total = before.cost + cost + LINE_COST;
      if (total < present(best[end], 'best[end]').cost) {
        best[end] = { cost: total, from: start, lines: before.lines + 1 };
      }
    }
  }
  const lines: Line[] = [];
  for (let end = count; end > 0; end = present(best[end], 'best[end]').from) {
    lines.unshift({ from: present(best[end], 'best[end]').from, to: end });
  }
  return lines;
}
/* squeezing weighs half what stretching does, as LilyPond fills its lines fuller than they ask; each line costs a
   little, so that of two ways alike the one with fewer lines is taken */
const SQUEEZE = 0.5;
const LINE_COST = 0.1;
