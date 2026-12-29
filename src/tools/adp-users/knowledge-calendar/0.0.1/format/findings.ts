/* What is wrong in a calendar that can be read: entries that say no time they are at, or recur in a way nothing can be
   made of. Such an entry is kept as it is; one that says no time is shown nowhere until it is put right. */
import { COLOURS, isColour } from './colours';
import { type Calendar, type Entry, ruleOf, spanOf } from './occurrences';
import { DAY, readDay, readMoment } from '../disk/days';

export interface Finding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  /* the entry it is about, by its id */
  readonly element: string;
}

function wrongTime({ start, end }: Entry): string | undefined {
  if (!start) {
    return 'does not say when it starts';
  }
  const [from, to] = [readMoment(start), readMoment(end)];
  if (!from || !to) {
    return `${from ? 'ends' : 'starts'} on "${from ? end : start}", which is no day (2027-01-04) or day and time (2027-01-04 09:00)`;
  }
  if ((from.minute === undefined) !== (to.minute === undefined)) {
    return 'has a time at its start or its end alone: give both a time, or neither for entire days';
  }
  return spanOf({ start, end }) ? undefined : 'ends before it starts';
}
function wrongRepeat(entry: Entry): string | undefined {
  if (!entry.repeats) {
    return undefined;
  }
  const [rule, span] = [ruleOf(entry), spanOf(entry)];
  if (!rule) {
    return `recurs "${entry.repeats}", which is not understood: say it as "weekly on Monday until 2027-03-01"`;
  }
  return span && rule.until !== undefined && rule.until < Math.floor(span.start / DAY)
    ? 'stops recurring before it starts'
    : undefined;
}

/** What is wrong with the entries of a calendar. */
export function findingsOf(doc: Calendar): Finding[] {
  return doc.entries.flatMap(entry => {
    const wrong = [
      wrongTime(entry),
      wrongRepeat(entry),
      ...(entry.skips ?? []).map(day =>
        readDay(day) === undefined ? `skips "${day}", which is no day (2027-01-04)` : undefined,
      ),
    ].flatMap(said => (said ? [{ severity: 'error', said } as const] : []));
    const colour = entry.colour;
    const odd =
      colour && !isColour(colour)
        ? [
            {
              severity: 'warning',
              said: `has the colour "${colour}", which is none of ${COLOURS.join(', ')}`,
            } as const,
          ]
        : [];
    return [...wrong, ...odd].map(({ severity, said }) => ({
      severity,
      message: `The entry "${entry.title || 'Untitled'}" ${said}.`,
      element: entry.id,
    }));
  });
}
