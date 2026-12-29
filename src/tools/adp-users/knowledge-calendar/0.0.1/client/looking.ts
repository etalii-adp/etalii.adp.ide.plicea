/* What of a calendar shows: a view of it, a day in it, and the days that view has then. It is kept in the browser of
   the person who looks, and never in the file. */
import type { ToolHost } from '../../../../../core/client/portal/tool/kit';
import { DAY, MONTHS, daySaid, daysIn, dayOf, nowHere, partsOf, weekOf } from '../disk/days';

export const VIEWS = ['day', 'week', 'month', 'year'] as const;
/* what each is called */
export const VIEW_NAMES = { day: 'Day', week: 'Week', month: 'Month', year: 'Year' } as const;
export type ViewName = (typeof VIEWS)[number];
export interface Look {
  readonly view: ViewName;
  /* a day of what shows */
  readonly day: number;
}

const kept = (item: string): string => `calendar-look-${item}`;
/** How a person looked at a calendar last in this browser: the month it is now, where they never did. */
export function lookOf(host: ToolHost, item: string): Look {
  const was = host.shell.looked(kept(item)) as Partial<Look> | null | undefined;
  const view = VIEWS.find(one => one === was?.view) ?? 'month';
  return { view, day: Number.isInteger(was?.day) ? Number(was?.day) : nowHere().day };
}
export const keepLook = (host: ToolHost, item: string, look: Look): void => {
  host.shell.look(kept(item), look);
};

/** The days a view shows, the first included and the last not. */
export function daysShown({ view, day }: Look, starts: number): { from: number; to: number } {
  const { year, month } = partsOf(day);
  switch (view) {
    case 'day':
      return { from: day, to: day + 1 };
    case 'week': {
      const from = weekOf(day, starts);
      return { from, to: from + 7 };
    }
    case 'month':
      return {
        from: weekOf(dayOf(year, month, 1), starts),
        to: weekOf(dayOf(year, month, daysIn(year, month)), starts) + 7,
      };
    case 'year':
      return { from: dayOf(year, 0, 1), to: dayOf(year + 1, 0, 1) };
  }
}
/** What shows after or before what shows now. */
export function stepped({ view, day }: Look, by: number): Look {
  const { year, month, date } = partsOf(day);
  const inMonth = (at: number, of: number): number => {
    const first = partsOf(dayOf(at, of, 1));
    return dayOf(first.year, first.month, Math.min(date, daysIn(first.year, first.month)));
  };
  switch (view) {
    case 'day':
      return { view, day: day + by };
    case 'week':
      return { view, day: day + 7 * by };
    case 'month':
      return { view, day: inMonth(year, month + by) };
    case 'year':
      return { view, day: inMonth(year + by, month) };
  }
}
/** What shows, in words: "January 2027", "4 to 10 January 2027". */
export function lookSaid(look: Look, starts: number): string {
  const { year, month } = partsOf(look.day);
  switch (look.view) {
    case 'day':
      return daySaid(look.day);
    case 'month':
      return `${MONTHS[month] ?? ''} ${year}`;
    case 'year':
      return String(year);
    case 'week': {
      const { from, to } = daysShown(look, starts);
      const [a, b] = [partsOf(from), partsOf(to - 1)];
      const first = [
        a.date,
        ...(a.month === b.month ? [] : [MONTHS[a.month]]),
        ...(a.year === b.year ? [] : [a.year]),
      ].join(' ');
      return `${first} to ${b.date} ${MONTHS[b.month] ?? ''} ${b.year}`;
    }
  }
}

/** The moment an entry that is added nowhere in particular starts: the next hour where today shows, and nine in the
    morning of the first day of what shows otherwise. */
export function nextFree(look: Look, starts: number, now = nowHere()): number {
  const { from, to } = daysShown(look, starts);
  if (now.day >= from && now.day < to) {
    return now.day * DAY + Math.min(23, Math.floor(now.minute / 60) + 1) * 60;
  }
  return (look.view === 'month' || look.view === 'year' ? monthStart(look.day) : from) * DAY + 9 * 60;
}
const monthStart = (day: number): number => {
  const { year, month } = partsOf(day);
  return dayOf(year, month, 1);
};
