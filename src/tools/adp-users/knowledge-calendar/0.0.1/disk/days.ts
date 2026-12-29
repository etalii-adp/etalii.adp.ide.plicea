/* The days and the times of a calendar, reckoned as numbers: a day is how many days it is after 1 January 1970, and a
   moment how many minutes after its start. Neither is in a time zone, so no hour is lost or had twice in one. */

export const DAY = 1440;
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MS = 86_400_000;
const two = (value: number): string => String(value).padStart(2, '0');

/** A day of the Gregorian calendar; the month is counted from 0, and one beyond the year is of a year beside it. */
export function dayOf(year: number, month: number, date: number): number {
  const at = new Date(0);
  at.setUTCFullYear(year, month, date);
  return Math.round(at.getTime() / MS);
}
/** The year, the month from 0 and the date of a day. */
export function partsOf(day: number): { year: number; month: number; date: number } {
  const at = new Date(day * MS);
  return { year: at.getUTCFullYear(), month: at.getUTCMonth(), date: at.getUTCDate() };
}
export const daysIn = (year: number, month: number): number => dayOf(year, month + 1, 1) - dayOf(year, month, 1);
/** Which day of the week a day is, Monday being 0. */
export const weekdayOf = (day: number): number => (((day + 3) % 7) + 7) % 7;
/** The first day of the week a day is in, where a week starts on the weekday given. */
export const weekOf = (day: number, starts: number): number => day - ((weekdayOf(day) - starts + 7) % 7);
/** The day it is here, and the minute of it. */
export function nowHere(now = new Date()): { day: number; minute: number } {
  return {
    day: dayOf(now.getFullYear(), now.getMonth(), now.getDate()),
    minute: now.getHours() * 60 + now.getMinutes(),
  };
}

/** A day as a file has it. */
export function dayText(day: number): string {
  const { year, month, date } = partsOf(day);
  return `${String(year).padStart(4, '0')}-${two(month + 1)}-${two(date)}`;
}
export const timeText = (minute: number): string => `${two(Math.floor(minute / 60))}:${two(minute % 60)}`;
/** A moment as a file has it. */
export const momentText = (moment: number): string =>
  `${dayText(Math.floor(moment / DAY))} ${timeText(((moment % DAY) + DAY) % DAY)}`;

/** A day that is written, or nothing where it is none: 30 February is none. */
export function readDay(text: string): number | undefined {
  const found = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
  if (!found) {
    return undefined;
  }
  const day = dayOf(Number(found[1]), Number(found[2]) - 1, Number(found[3]));
  return dayText(day) === text.trim() ? day : undefined;
}
/** A day, or a day and a time, that is written; minute is left out where it is a day alone. */
export function readMoment(text: string): { day: number; minute?: number } | undefined {
  const [date = '', time, ...more] = text.trim().split(/[T ]+/);
  const day = readDay(date);
  if (day === undefined || more.length) {
    return undefined;
  }
  if (time === undefined) {
    return { day };
  }
  const found = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(time);
  const [hour, minute] = [Number(found?.[1]), Number(found?.[2])];
  if (!found || minute > 59 || hour > 24 || (hour === 24 && minute)) {
    return undefined;
  }
  /* midnight as the end of a day is the start of the next */
  return hour === 24 ? { day: day + 1, minute: 0 } : { day, minute: hour * 60 + minute };
}

/** A day as a person reads it: "Mon 4 January 2027". */
export function daySaid(day: number): string {
  const { year, month, date } = partsOf(day);
  return `${(WEEKDAYS[weekdayOf(day)] ?? '').slice(0, 3)} ${date} ${MONTHS[month] ?? ''} ${year}`;
}

/** The start and the end of a stretch of time, as an entry has them. */
export const writtenSpan = ({
  start,
  end,
  entire,
}: {
  readonly start: number;
  readonly end: number;
  readonly entire: boolean;
}): { start: string; end: string } =>
  entire
    ? {
        start: dayText(Math.floor(start / DAY)),
        end: dayText(Math.max(Math.ceil(end / DAY) - 1, Math.floor(start / DAY))),
      }
    : { start: momentText(start), end: momentText(end) };
