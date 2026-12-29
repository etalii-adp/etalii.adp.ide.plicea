/* Where the entries of a calendar are drawn: in the rows of a week, where those that last over days are bars and the
   others lines of their day, and in the hours of a day, where those that overlap stand beside each other. */
import { DAY } from '../disk/days';
import type { Occurrence } from '../format/occurrences';

/** Whether an entry is drawn as a bar over days: one of entire days, or that lasts a day or more. */
export const isLong = ({ entire, start, end }: Occurrence): boolean => entire || end - start >= DAY;
/* the days an entry is drawn on, the last not included: a bar on every one it touches, a line on the one it starts on */
export function daysOn(one: Occurrence): readonly [from: number, to: number] {
  return isLong(one) ? [one.day, Math.max(one.day + 1, Math.ceil(one.end / DAY))] : [one.day, one.day + 1];
}

/** An entry in a row of days. */
export interface Placed {
  readonly one: Occurrence;
  /* the columns it takes, the last not included, and the line of the row it is in */
  readonly from: number;
  readonly to: number;
  readonly lane: number;
  /* whether it goes on before or after the row */
  readonly before: boolean;
  readonly after: boolean;
}
export interface Row {
  readonly placed: readonly Placed[];
  /* how many of each day do not show, for want of room */
  readonly more: readonly number[];
  readonly lanes: number;
}
/** Puts entries in a row of so many days, each in the first line that is free on its days; slots is how many lines
    there is room for, and what does not fit is counted. The entry that comes first has a line whatever else there is, as
    one that is being named. */
export function rowOf(
  found: readonly Occurrence[],
  start: number,
  days: number,
  slots = Infinity,
  first?: string,
): Row {
  const held: boolean[][] = Array.from({ length: days }, () => []);
  const rank = (one: Occurrence): number => (one.entry.id === first ? 0 : isLong(one) ? 1 : 2);
  const all = found
    .filter(one => daysOn(one)[0] < start + days && daysOn(one)[1] > start)
    .sort((a, b) => rank(a) - rank(b) || a.start - b.start || b.end - a.end)
    .map((one): Placed => {
      const [from, to] = [Math.max(0, daysOn(one)[0] - start), Math.min(days, daysOn(one)[1] - start)];
      const on = held.slice(from, to);
      let lane = 0;
      while (on.some(day => day[lane])) {
        lane++;
      }
      for (const day of on) {
        day[lane] = true;
      }
      return { one, from, to, lane, before: daysOn(one)[0] < start, after: daysOn(one)[1] > start + days };
    });
  /* a day with more than there is room for gives its last line to saying how many more there are */
  const full = held.map(day => day.length > slots);
  const fits = ({ from, to, lane }: Placed): boolean =>
    lane < slots - 1 || (lane < slots && !full.slice(from, to).includes(true));
  const more = held.map((_, day) => all.filter(one => !fits(one) && one.from <= day && one.to > day).length);
  return { placed: all.filter(fits), more, lanes: Math.max(0, ...held.map(day => day.length)) };
}

/** An entry in the hours of a day. */
export interface Block {
  readonly one: Occurrence;
  /* the minutes of the day it takes */
  readonly from: number;
  readonly to: number;
  /* its column, of as many as stand beside each other there */
  readonly column: number;
  readonly columns: number;
}
/* what is short is drawn as high as a line of text, and stands beside what it would lie over */
const LEAST = 25;
/** Puts the entries of a day beside each other where they overlap. */
export function blocksOf(found: readonly Occurrence[], day: number): Block[] {
  const all = found
    .filter(one => !isLong(one) && one.start < (day + 1) * DAY && (one.end > day * DAY || one.day === day))
    .map(one => {
      const from = Math.max(0, one.start - day * DAY);
      return { one, from: Math.min(from, DAY - LEAST), to: Math.min(DAY, Math.max(one.end - day * DAY, from + LEAST)) };
    })
    .sort((a, b) => a.from - b.from || b.to - a.to);
  const blocks: Block[] = [];
  let group: Array<{ one: Occurrence; from: number; to: number; column: number }> = [];
  let ends = 0;
  const close = (): void => {
    const columns = Math.max(0, ...group.map(one => one.column + 1));
    blocks.push(...group.map(one => ({ ...one, columns })));
    group = [];
  };
  for (const one of all) {
    if (one.from >= ends) {
      close();
    }
    let column = 0;
    while (group.some(other => other.column === column && other.to > one.from)) {
      column++;
    }
    group.push({ ...one, column });
    ends = Math.max(group.length === 1 ? 0 : ends, one.to);
  }
  close();
  return blocks;
}
