/* How an entry recurs. A rule is written in words a person can read and type in the file: "daily", "weekly on Monday,
   Wednesday until 2027-03-01", "every 2 weeks", "monthly on the last Friday", "yearly for 5 times". It recurs on the
   days that fit the rule from the day the entry starts; a month that has no 31st, and a year without 29 February, is
   passed over. Weeks are counted from Monday, whatever day a person has their week start on, so that a file means the
   same to everybody. */
import { WEEKDAYS, dayOf, dayText, daysIn, partsOf, readDay, weekdayOf } from '../disk/days';

export const UNITS = ['day', 'week', 'month', 'year'] as const;
export type Unit = (typeof UNITS)[number];
/** Which weekday of a month: the first to the fourth, or the last, -1. */
export interface Nth {
  readonly which: number;
  readonly weekday: number;
}
export interface Rule {
  readonly unit: Unit;
  readonly every: number;
  /* the weekdays of a week it recurs on, from 0 for Monday; the one it starts on where there are none */
  readonly weekdays?: readonly number[];
  readonly nth?: Nth;
  /* the last day it may recur on, or how many times it is there */
  readonly until?: number;
  readonly times?: number;
}

const ALONE: Readonly<Record<string, Unit>> = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' };
const SAID: Readonly<Record<Unit, string>> = { day: 'daily', week: 'weekly', month: 'monthly', year: 'yearly' };
export const WHICH: ReadonlyArray<readonly [number, string]> = [
  [1, 'first'],
  [2, 'second'],
  [3, 'third'],
  [4, 'fourth'],
  [-1, 'last'],
];
export const MOST_EVERY = 999;
export const MOST_TIMES = 9999;

const weekdayNamed = (name: string): number => {
  const lower = name.trim().toLowerCase();
  return lower.length < 3 ? -1 : WEEKDAYS.findIndex(day => day.toLowerCase().startsWith(lower));
};

/* what stands before "on", "until" and "for": how often */
function oftenIn(text: string): Pick<Rule, 'unit' | 'every'> | undefined {
  const alone = ALONE[text];
  if (alone) {
    return { unit: alone, every: 1 };
  }
  const [each, ...rest] = text.split(' ');
  const count = rest.length === 2 ? Number(rest[0]) : 1;
  const unit = UNITS.find(one => rest.length < 3 && [one, `${one}s`].includes(rest[rest.length - 1] ?? ''));
  return each === 'every' && unit && Number.isInteger(count) && count >= 1 && count <= MOST_EVERY
    ? { unit, every: count }
    : undefined;
}
/* what stands after "on" */
function onIn(text: string, unit: Unit): Pick<Rule, 'weekdays' | 'nth'> | undefined {
  if (unit === 'week') {
    const weekdays = text
      .split(/,| and /)
      .map(weekdayNamed)
      .sort((a, b) => a - b);
    return weekdays.includes(-1) ? undefined : { weekdays: [...new Set(weekdays)] };
  }
  const [the, said, name = '', ...more] = text.split(' ');
  const which = WHICH.find(([, word]) => word === said)?.[0];
  const weekday = weekdayNamed(name);
  return unit === 'month' && the === 'the' && which !== undefined && weekday >= 0 && !more.length
    ? { nth: { which, weekday } }
    : undefined;
}

/** The rule a text says, or nothing where it says none. */
export function readRule(text: string): Rule | undefined {
  let rest = text.trim().toLowerCase().replaceAll(/\s+/g, ' ');
  const end = / until (\S+)$| for (\d+) times?$/.exec(rest);
  let until: number | undefined;
  let times: number | undefined;
  if (end) {
    rest = rest.slice(0, end.index);
    until = end[1] === undefined ? undefined : readDay(end[1]);
    times = end[2] === undefined ? undefined : Number(end[2]);
    if ((until === undefined && times === undefined) || times === 0 || (times ?? 0) > MOST_TIMES) {
      return undefined;
    }
  }
  const at = rest.indexOf(' on ');
  const often = oftenIn(at < 0 ? rest : rest.slice(0, at));
  const on = !often || at < 0 ? {} : onIn(rest.slice(at + 4), often.unit);
  return (
    often &&
    on && {
      ...often,
      ...on,
      ...(until === undefined ? {} : { until }),
      ...(times === undefined ? {} : { times }),
    }
  );
}

/** A rule in the words a file has it in. */
export function ruleText({ unit, every, weekdays, nth, until, times }: Rule): string {
  const on = nth
    ? ` on the ${WHICH.find(([which]) => which === nth.which)?.[1] ?? 'last'} ${WEEKDAYS[nth.weekday] ?? ''}`
    : unit === 'week' && weekdays?.length
      ? ` on ${weekdays.map(day => WEEKDAYS[day] ?? '').join(', ')}`
      : '';
  const ends = until === undefined ? (times === undefined ? '' : ` for ${times} times`) : ` until ${dayText(until)}`;
  return `${every === 1 ? SAID[unit] : `every ${every} ${unit}s`}${on}${ends}`;
}

/** Which weekday of its month a day is: the last where it is in the last seven days, and otherwise the first to the
    fourth. */
export function nthOf(day: number): Nth {
  const { year, month, date } = partsOf(day);
  return { which: date + 7 > daysIn(year, month) ? -1 : Math.ceil(date / 7), weekday: weekdayOf(day) };
}
/* the day of a month a rule fits, where the month has one */
function dayInMonth(year: number, month: number, date: number, nth: Nth | undefined): number[] {
  const first = dayOf(year, month, 1);
  const days = daysIn(partsOf(first).year, partsOf(first).month);
  if (!nth) {
    return date <= days ? [first + date - 1] : [];
  }
  const start = first + ((nth.weekday - weekdayOf(first) + 7) % 7);
  return [nth.which < 0 ? start + 7 * Math.floor((first + days - 1 - start) / 7) : start + 7 * (nth.which - 1)];
}
/* the days of the turn of a rule that is so many turns after the one it starts in, in their order */
function turnOf(rule: Rule, start: number, turn: number): number[] {
  const step = turn * rule.every;
  switch (rule.unit) {
    case 'day':
      return [start + step];
    case 'week': {
      const monday = start - weekdayOf(start) + 7 * step;
      return (rule.weekdays?.length ? rule.weekdays : [weekdayOf(start)]).map(day => monday + day);
    }
    case 'month': {
      const { year, month, date } = partsOf(start);
      return dayInMonth(year, month + step, date, rule.nth);
    }
    case 'year': {
      const { year, month, date } = partsOf(start);
      return dayInMonth(year + step, month, date, undefined);
    }
  }
}
const LONGEST: Readonly<Record<Unit, number>> = { day: 1, week: 7, month: 31, year: 366 };
/* a rule that fits no day, as the fifth of a month would be, is not looked for without an end */
const MOST_TURNS = 200_000;

/** The days a rule recurs on from one day to another, both included, for an entry that starts on start; most is how many
    are looked for. */
export function daysOf(rule: Rule, start: number, from: number, to: number, most = Infinity): number[] {
  const last = Math.min(to, rule.until ?? to);
  const found: number[] = [];
  /* the turns before the days that are asked for are passed over, unless how many times it was there is counted */
  let turn =
    rule.times === undefined ? Math.max(0, Math.floor((from - start) / (LONGEST[rule.unit] * rule.every)) - 1) : 0;
  let times = 0;
  for (let turns = 0; turns < MOST_TURNS; turns++, turn++) {
    for (const day of turnOf(rule, start, turn)) {
      if (day < start) {
        continue;
      }
      times++;
      if (day > last || times > (rule.times ?? Infinity) || found.length >= most) {
        return found;
      }
      if (day >= from) {
        found.push(day);
      }
    }
  }
  return found;
}

/** A rule for an entry that was moved by so many days: the weekdays it names go along. */
export function shiftedRule(rule: Rule, start: number, by: number): Rule {
  if (rule.nth) {
    return { ...rule, nth: nthOf(start + by) };
  }
  return rule.weekdays?.length
    ? { ...rule, weekdays: rule.weekdays.map(day => (((day + by) % 7) + 7) % 7).sort((a, b) => a - b) }
    : rule;
}
