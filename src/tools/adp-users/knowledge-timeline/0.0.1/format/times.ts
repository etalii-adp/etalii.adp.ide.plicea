/* How a timeline reads and writes its times, as the timeline of every host does (etalii.adp's timeline.md, "Times and
   the time plugin"): a time is kept as the text it was written with and read at face value, at offset zero, never in
   the time zone of the computer. A text with a T in it carries a time of day, one without is a date, and a value the
   tool writes back keeps the form of the one it replaces. Nothing here draws. */

import { leading, nth } from '../../../../../core/platform/present';
export const DAY = 86_400_000;
/** How long a minute is, which one x of a note is across the time. */
export const MINUTE = 60_000;

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june'];
const MORE_MONTHS = ['july', 'august', 'september', 'october', 'november', 'december'];
const ALL_MONTHS = [...MONTHS, ...MORE_MONTHS];
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/* a month or a weekday by its name or the first three letters of it */
function named(names: readonly string[], word: string): number | undefined {
  const lower = word.toLowerCase().replace(/\.$/, '');
  const index = names.findIndex(name => name === lower || (lower.length === 3 && name.startsWith(lower)));
  return index < 0 ? undefined : index;
}
const monthNamed = (word: string): number | undefined => {
  const index = named(ALL_MONTHS, word);
  return index === undefined ? undefined : index + 1;
};
/* A year before the common era is written with a minus, -0045 for 45 BCE, and counted without a gap: the year before
   the year 1 is the year 0, so that a length over the turn of the era comes out right. */
const counted = (written: string | undefined): number => {
  const year = Number(written);
  return year < 0 ? year + 1 : year;
};
const written = (year: number): string =>
  year < 1 ? `-${String(1 - year).padStart(4, '0')}` : String(year).padStart(4, '0');
/* A year as a timeline names it: 2027, or 45 BCE. */
export const yearName = (year: number): string => (year < 1 ? `${1 - year} BCE` : String(year));
/* The first day of a month of a counted year, also of a year before 100, which Date.UTC reads as 1900 and later. */
export function monthStart(year: number, month: number): number {
  const at = new Date(0);
  at.setUTCFullYear(year, month, 1);
  return at.getTime();
}
const CLOCK = String.raw`(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,7}))?)?)?(Z|[+-]\d{2}:\d{2})?`;
/* each form that is read, and how its parts give the year, the month (from 1) and the day */
const FORMS: ReadonlyArray<[RegExp, (parts: readonly string[]) => [number, number | undefined, number]]> = [
  [new RegExp(`^(-?\\d{4})-(\\d{1,2})-(\\d{1,2})${CLOCK}$`, 'i'), ([y, m, d]) => [counted(y), Number(m), Number(d)]],
  [new RegExp(`^(\\d{4})/(\\d{1,2})/(\\d{1,2})${CLOCK}$`, 'i'), ([y, m, d]) => [Number(y), Number(m), Number(d)]],
  [new RegExp(`^(\\d{1,2})/(\\d{1,2})/(\\d{4})${CLOCK}$`, 'i'), ([m, d, y]) => [Number(y), Number(m), Number(d)]],
  [new RegExp(`^(\\d{4})-(\\d{1,2})${CLOCK}$`, 'i'), ([y, m]) => [Number(y), Number(m), 1]],
  [
    new RegExp(`^(\\d{1,2})\\s+([a-z]+\\.?)\\s+(\\d{4})${CLOCK}$`, 'i'),
    ([d, m = '', y]) => [Number(y), monthNamed(m), Number(d)],
  ],
  [
    new RegExp(`^([a-z]+\\.?)\\s+(\\d{1,2}),?\\s+(\\d{4})${CLOCK}$`, 'i'),
    ([m = '', d, y]) => [Number(y), monthNamed(m), Number(d)],
  ],
];

/* The instant a text names, in milliseconds since 1970 at offset zero; undefined where it is no time a timeline
   reads. A date that does not exist (2026-02-30) is none. */
export function readTime(text: string | undefined): number | undefined {
  if (typeof text !== 'string') {
    return undefined;
  }
  let rest = text.trim();
  const weekday = /^([a-z]+\.?),?\s+(?=\S)/i.exec(rest);
  const day = weekday ? named(WEEKDAYS, nth(weekday, 1)) : undefined;
  if (weekday && day !== undefined) {
    rest = rest.slice(weekday[0].length);
  }
  for (const [form, date] of FORMS) {
    const parts = form.exec(rest);
    if (!parts) {
      continue;
    }
    const [year, month, dayOfMonth] = date(parts.slice(1, 4));
    const [hour, minute, second] = leading(
      parts.slice(4, 7).map(part => Number(part || 0)),
      3,
    );
    if (month === undefined) {
      return undefined;
    }
    const at = new Date(0);
    at.setUTCFullYear(year, month - 1, dayOfMonth);
    at.setUTCHours(hour, minute, second, parts[7] === undefined ? 0 : Math.floor(Number(`0.${parts[7]}`) * 1000));
    if (
      at.getUTCFullYear() !== year ||
      at.getUTCMonth() !== month - 1 ||
      at.getUTCDate() !== dayOfMonth ||
      hour > 23 ||
      minute > 59 ||
      second > 59
    ) {
      return undefined;
    }
    if (day !== undefined && at.getUTCDay() !== day) {
      return undefined;
    }
    const offset = parts[8];
    if (offset === undefined || offset.toUpperCase() === 'Z') {
      return at.getTime();
    }
    const sign = offset.startsWith('-') ? -1 : 1;
    return at.getTime() - sign * (Number(offset.slice(1, 3)) * 60 + Number(offset.slice(4, 6))) * 60_000;
  }
  return undefined;
}

/* whether a text carries a time of day, as the tool tells the two forms apart: by a T in it */
export const hasClock = (text: string | undefined): boolean => !!text && text.includes('T');

const two = (value: number): string => String(value).padStart(2, '0');
/* a time as a date, yyyy-MM-dd */
export function dateText(time: number): string {
  const at = new Date(time);
  return `${written(at.getUTCFullYear())}-${two(at.getUTCMonth() + 1)}-${two(at.getUTCDate())}`;
}
/* a time as a date and a time of day, yyyy-MM-ddTHH:mm:ss, to the whole second */
export function clockText(time: number): string {
  const at = new Date(Math.round(time / 1000) * 1000);
  return `${dateText(at.getTime())}T${two(at.getUTCHours())}:${two(at.getUTCMinutes())}:${two(at.getUTCSeconds())}`;
}
/* a time written in the form of the text it replaces: a date stays a date, a date and a time of day stays one */
export const textLike = (time: number, like: string | undefined): string =>
  hasClock(like) ? clockText(time) : dateText(time);

/* the start of the day a time is in */
export const dayOf = (time: number): number => Math.floor(time / DAY) * DAY;
/* the start of today, at offset zero */
export const today = (): number => dayOf(Date.now());

/* how a time reads to a person: 3 Mar 2027, with the time of day where it has one */
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/* A time as a timeline names it, such as 3 Mar 2025 or 3 Mar 2025 14:00. */
export function timeName(text: string | undefined): string {
  const time = readTime(text);
  if (time === undefined) {
    return text ? `"${text}"` : 'no time';
  }
  const at = new Date(time);
  const day = `${at.getUTCDate()} ${SHORT[at.getUTCMonth()]} ${yearName(at.getUTCFullYear())}`;
  return hasClock(text) ? `${day}, ${two(at.getUTCHours())}:${two(at.getUTCMinutes())}` : day;
}
export const monthShort = (month: number): string => nth(SHORT, month);

/* how long an element lasts, in words: a moment, or its days, weeks or months */
export function lasting(begin: string, end: string | undefined): string {
  if (end === undefined) {
    return 'A moment';
  }
  const [from, to] = [readTime(begin), readTime(end)];
  if (from === undefined || to === undefined) {
    return 'Unknown';
  }
  const days = Math.round((to - from) / DAY);
  if (to - from < 2 * DAY && (hasClock(begin) || hasClock(end))) {
    const hours = Math.round((to - from) / 3_600_000);
    return hours === 1 ? '1 hour' : `${hours} hours`;
  }
  if (days < 1) {
    return 'Less than a day';
  }
  if (days < 15) {
    return days === 1 ? '1 day' : `${days} days`;
  }
  if (days < 63) {
    return `${Math.round(days / 7)} weeks`;
  }
  return `${Math.round(days / 30.44)} months`;
}
