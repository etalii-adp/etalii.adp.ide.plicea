/* When the entries of a calendar are: each once, or again and again by how it recurs. A stretch of time is two moments,
   in minutes after 1 January 1970 (days.ts); entire days last from the start of the first to the end of the last. */
import type { CalendarDocument, CalendarEntry } from '../document';
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import { DAY, readMoment } from '../disk/days';
import { type Rule, daysOf, readRule } from './repeats';
import { skippedDays } from '../disk/file';

export type Entry = DeepReadonly<CalendarEntry>;
export type Calendar = DeepReadonly<CalendarDocument>;

export interface Span {
  readonly start: number;
  readonly end: number;
  readonly entire: boolean;
}
/** An entry at one of the times it is there. */
export interface Occurrence extends Span {
  readonly entry: Entry;
  /* the day it starts on, by which one of several is told from the others */
  readonly day: number;
}

/** When an entry is the first time, or nothing where its start and end do not say. */
export function spanOf({ start, end }: Pick<Entry, 'start' | 'end'>): Span | undefined {
  const [from, to] = [readMoment(start), readMoment(end)];
  if (!from || !to || (from.minute === undefined) !== (to.minute === undefined)) {
    return undefined;
  }
  const entire = from.minute === undefined;
  const span = {
    start: from.day * DAY + (from.minute ?? 0),
    end: entire ? (to.day + 1) * DAY : to.day * DAY + (to.minute ?? 0),
    entire,
  };
  return span.end < span.start ? undefined : span;
}
/** How an entry recurs; nothing where it does not, or says it in words that are no rule. */
export const ruleOf = (entry: Entry): Rule | undefined => (entry.repeats ? readRule(entry.repeats) : undefined);

/** The times an entry is there between two days, the first included and the last not. */
export function occurrencesOf(entry: Entry, from: number, to: number, most = Infinity): Occurrence[] {
  const span = spanOf(entry);
  if (!span) {
    return [];
  }
  const [starts, length] = [Math.floor(span.start / DAY), span.end - span.start];
  /* what started before the days that are asked for may last into them */
  const before = Math.ceil(length / DAY);
  const rule = ruleOf(entry);
  const skips = skippedDays(entry);
  const days = rule
    ? daysOf(rule, starts, from - before, to - 1, most + skips.size + before)
    : skips.has(starts)
      ? []
      : [starts];
  return days
    .filter(day => !skips.has(day))
    .map(day => {
      const start = span.start + (day - starts) * DAY;
      return { entry, day, start, end: start + length, entire: span.entire };
    })
    .filter(one => one.start < to * DAY && (one.end > from * DAY || one.start >= from * DAY))
    .slice(0, most);
}
/** What of a calendar is there between two days, by when it starts, the longer first. */
export const occurrencesIn = (entries: readonly Entry[], from: number, to: number): Occurrence[] =>
  entries.flatMap(entry => occurrencesOf(entry, from, to)).sort(byStart);
export const byStart = (a: Occurrence, b: Occurrence): number => a.start - b.start || b.end - a.end;

/* how far ahead the next time of an entry is looked for: a leap day comes back within eight years */
const AHEAD = 366 * 9;
/** The next time an entry is there from a day on, or, where it is over, the last time it was. */
export function nextOf(entry: Entry, from: number): Occurrence | undefined {
  const span = spanOf(entry);
  if (!span) {
    return undefined;
  }
  const starts = Math.floor(span.start / DAY);
  const ahead = Math.max(from, starts);
  const next = occurrencesOf(entry, ahead, ahead + AHEAD, 1)[0];
  return next ?? occurrencesOf(entry, Math.max(starts, from - AHEAD), from).pop();
}
