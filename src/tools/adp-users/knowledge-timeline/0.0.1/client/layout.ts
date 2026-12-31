/* Where a timeline draws what it holds: time across and rows down. The scale is fitted once, when a timeline that has
   elements is first drawn on a page (its span and a tenth on each side over about 1200 points), and kept, so that an
   edit never rescales the drawing under the person; an empty timeline starts at today, a day 20 points wide. The ruler
   chooses how often it says a time from how wide the time is drawn, so that what it says neither crowds nor vanishes,
   and says it on round times, never on offsets from its edge. Nothing here draws. */
import type { TimelineDocument } from '../document';
import { beginOf, finishOf, spanOf } from '../format/operations';
import { DAY, monthShort, monthStart, today, yearName } from '../format/times';
import type { DeepReadonly, Point } from '../../../../../core/client/portal/tool/kit';
import { present } from '../../../../../core/platform/present';

/* how high a row is, how high a period's box and a moment's diamond, the margin around the plane, and the width the
   first fit spreads a timeline over */
export const GRID = { row: 46, box: 30, diamond: 14, margin: 24, fit: 1200, pad: 0.1 } as const;
/* how wide a day is on an empty timeline */
const EMPTY_DAY = 20;
/* the least and the most a day is drawn as, so that a timeline of a moment or of millennia still draws */
const LEAST = 1e-4;
const MOST = 2400;

/* the scale of each timeline as it was first fitted on this page, in points per millisecond, by the id of its item */
const fitted = new Map<string, { per: number; pad: number }>();

/* the scale of a timeline: kept from its first fit, or fitted now */
export function scaleOf(item: string, doc: DeepReadonly<TimelineDocument>): { per: number; pad: number } {
  const kept = fitted.get(item);
  if (kept) {
    return kept;
  }
  const span = spanOf(doc);
  if (!span) {
    return { per: EMPTY_DAY / DAY, pad: 3 * DAY };
  }
  const length = Math.max(span.last - span.first, DAY);
  const per = Math.min(MOST / DAY, Math.max(LEAST / DAY, GRID.fit / (length * (1 + 2 * GRID.pad))));
  const made = { per, pad: length * GRID.pad };
  fitted.set(item, made);
  return made;
}
/* Draws the time of a timeline so many times wider, and nothing else: Ctrl and the wheel stretch the time across while
   the rows stay as high. Answers by how much it was stretched, which is less where a day would be drawn narrower or
   wider than it can be, and 1 where it is as narrow or as wide as it gets. */
export function stretch(item: string, doc: DeepReadonly<TimelineDocument>, factor: number): number {
  const was = scaleOf(item, doc);
  const per = Math.min(MOST / DAY, Math.max(LEAST / DAY, was.per * factor));
  fitted.set(item, { ...was, per });
  return per / was.per;
}
/* forgets the fit of a timeline, so that it is fitted again */
export const refit = (item: string): boolean => fitted.delete(item);

export interface Laid {
  /* the time at the left edge of the plane, and how many points a millisecond is */
  origin: number;
  per: number;
  /* the first and the last row the plane shows */
  top: number;
  bottom: number;
  width: number;
  height: number;
  x: (time: number) => number;
  y: (row: number) => number;
  /* the time and the row at a point of the plane */
  timeAt: (x: number) => number;
  rowAt: (y: number) => number;
}

/* A timeline as it is laid out: from a tenth of its span before its first element to as much after its last. */
export function laidOut(item: string, doc: DeepReadonly<TimelineDocument>): Laid {
  const { per, pad } = scaleOf(item, doc);
  const span = spanOf(doc) ?? { first: today(), last: today() + 14 * DAY };
  const origin = span.first - pad;
  const last = span.last + pad;
  const rows = doc.elements.map(element => element.row);
  const top = Math.min(0, ...rows);
  const bottom = Math.max(0, ...rows);
  const x = (time: number): number => GRID.margin + (time - origin) * per;
  const y = (row: number): number => GRID.margin + (row - top) * GRID.row;
  return {
    origin,
    per,
    top,
    bottom,
    width: Math.ceil(x(last) + GRID.margin),
    height: GRID.margin * 2 + (bottom - top + 1) * GRID.row,
    x,
    y,
    timeAt: px => origin + (px - GRID.margin) / per,
    rowAt: py => top + Math.round((py - GRID.margin - GRID.row / 2) / GRID.row),
  };
}
/* the time and the row at a point of a timeline's plane, as the Toolbox drops at it */
export function placeAt(item: string, doc: DeepReadonly<TimelineDocument>, at: Point): { time: number; row: number } {
  const laid = laidOut(item, doc);
  return { time: laid.timeAt(at.x), row: laid.rowAt(at.y) };
}

/* Where an element is drawn: the left and right of a period's box, or the left tip of a moment's diamond, and the
   middle of its height, on the row it is on. An element whose begin does not read is drawn at the left edge as a
   moment, so that it stays to be selected. */
export interface Placed {
  left: number;
  right: number;
  middle: number;
  moment: boolean;
}
/* Where an element of a timeline is drawn, from its begin and end. */
export function placed(laid: Laid, element: DeepReadonly<TimelineDocument>['elements'][number]): Placed {
  const begin = beginOf(element);
  const middle = laid.y(element.row) + GRID.row / 2;
  if (begin === undefined) {
    return { left: GRID.margin / 2, right: GRID.margin / 2 + GRID.diamond, middle, moment: true };
  }
  const left = laid.x(begin);
  if (element.end === undefined) {
    return { left, right: left + GRID.diamond, middle, moment: true };
  }
  return {
    left,
    right: Math.max(left + 2, laid.x(present(finishOf(element), 'finishOf(element)'))),
    middle,
    moment: false,
  };
}

/* The color of a row: every period on a row is drawn in it, so that the rows of a timeline read as lanes. The colors
   come round again after the last. */
const TONES = ['blue', 'teal', 'purple', 'green', 'amber', 'pink'] as const;
export const toneOf = (row: number): string =>
  `var(--${TONES[((Math.trunc(row) % TONES.length) + TONES.length) % TONES.length]})`;

/* ---- the ruler --------------------------------------------------------------------------------------------------- */

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
/* the least room a label of the ruler has */
const ROOM = 80;
/* the steps the ruler says times at, short ones by their length and long ones in months */
const STEPS: ReadonlyArray<{ ms: number } | { months: number }> = [
  { ms: SECOND },
  { ms: 15 * SECOND },
  { ms: MINUTE },
  { ms: 5 * MINUTE },
  { ms: 15 * MINUTE },
  { ms: HOUR },
  { ms: 6 * HOUR },
  { ms: DAY },
  { ms: 7 * DAY },
  { months: 1 },
  { months: 3 },
  { months: 12 },
  { months: 24 },
  { months: 60 },
  { months: 120 },
  { months: 240 },
  { months: 600 },
  { months: 1200 },
  { months: 6000 },
  { months: 12_000 },
];
const AVERAGE_MONTH = 30.44 * DAY;
const two = (value: number): string => String(value).padStart(2, '0');

export interface Tick {
  time: number;
  label: string;
  /* the start of a year, which the ruler marks more strongly */
  year: boolean;
}
/* what a time says on the ruler, for the step it is said at */
function said(time: number, step: (typeof STEPS)[number]): string {
  const at = new Date(time);
  const [month, day] = [at.getUTCMonth(), at.getUTCDate()];
  if ('months' in step) {
    return step.months >= 12 || month === 0
      ? yearName(at.getUTCFullYear())
      : `${monthShort(month)} ${yearName(at.getUTCFullYear())}`;
  }
  if (step.ms < MINUTE) {
    return `${two(at.getUTCHours())}:${two(at.getUTCMinutes())}:${two(at.getUTCSeconds())}`;
  }
  if (step.ms < DAY && time % DAY) {
    return `${two(at.getUTCHours())}:${two(at.getUTCMinutes())}`;
  }
  if (month === 0 && day === 1) {
    return yearName(at.getUTCFullYear());
  }
  return day === 1 ? `${monthShort(month)} ${yearName(at.getUTCFullYear())}` : `${monthShort(month)} ${day}`;
}
/* The times the ruler says between two times, for how many points a millisecond is drawn as on the page. */
export function ticks(from: number, to: number, perOnPage: number): Tick[] {
  const step =
    STEPS.find(one => ('ms' in one ? one.ms : one.months * AVERAGE_MONTH) * perOnPage >= ROOM) ??
    present(STEPS.at(-1), 'STEPS.at(-1)');
  const found: Tick[] = [];
  if ('ms' in step) {
    /* a week starts on a Monday; 1 January 1970 was a Thursday */
    const shift = step.ms === 7 * DAY ? 4 * DAY : 0;
    for (let time = Math.ceil((from - shift) / step.ms) * step.ms + shift; time <= to; time += step.ms) {
      const at = new Date(time);
      found.push({
        time,
        label: said(time, step),
        year: at.getUTCMonth() === 0 && at.getUTCDate() === 1 && !(time % DAY),
      });
      if (found.length > 2000) {
        break;
      }
    }
    return found;
  }
  const start = new Date(from);
  let month = start.getUTCFullYear() * 12 + start.getUTCMonth();
  /* Steps of years are said on round years as they are named: 500 BCE is the counted year -499, so before the common
     era the round times lie a year later than the round counted ones. */
  const named = step.months >= 12 ? 12 : 0;
  month = Math.ceil((month - named) / step.months) * step.months;
  for (; ; month += step.months) {
    const counted = month < 0 ? month + named : month;
    const year = Math.floor(counted / 12);
    const time = monthStart(year === 0 && named ? 1 : year, counted - year * 12);
    if (time < from) {
      continue;
    }
    if (time > to || found.length > 2000) {
      break;
    }
    found.push({ time, label: said(time, step), year: counted - year * 12 === 0 });
  }
  return found;
}
