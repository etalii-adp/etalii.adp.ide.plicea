/* What a year and the list of what was found work out before they are drawn. */
import { DAY } from '../../disk/days';
import { type Entry, type Occurrence, byStart, nextOf } from '../../format/occurrences';
import { type Drawing, colourOf } from '../drawing';
import { daysOn } from '../layout';

/** The colours of what is there on each day of a year, by the day, one for each entry. */
export function marksOf({ state: { found, from, to } }: Drawing): Map<number, string[]> {
  const marks = new Map<number, string[]>();
  for (const one of found) {
    const [first, last] = daysOn(one);
    for (let day = Math.max(first, from); day < Math.min(last, to); day++) {
      marks.set(day, [...(marks.get(day) ?? []), colourOf(one.entry)]);
    }
  }
  return marks;
}

/* how many of what was found are listed */
const MOST = 200;
export interface Hit {
  readonly entry: Entry;
  readonly one: Occurrence | undefined;
}
/** What was found with the next time it is there: what is still to come first, by when that is, and then what is over,
    the latest first. */
export function hitsOf({ state: { entries, now } }: Drawing): Hit[] {
  const hits = entries.map((entry): Hit => ({ entry, one: nextOf(entry, now.day) }));
  const over = ({ one }: Hit): boolean => !one || one.end <= now.day * DAY;
  const byTime = (a: Hit, b: Hit): number => (a.one && b.one ? byStart(a.one, b.one) : Number(!a.one) - Number(!b.one));
  return [
    ...hits.filter(hit => !over(hit)).sort(byTime),
    ...hits.filter(over).sort((a, b) => (a.one && b.one ? -byTime(a, b) : byTime(a, b))),
  ].slice(0, MOST);
}
