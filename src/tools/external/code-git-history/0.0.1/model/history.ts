/* What the service of the Git History tool tells its page: the course of the history, a part of its commits, and the
   files there were at a moment. Moments are seconds since 1970. */
import { nth } from '../../../../../core/platform/present';

/** The course of a history: how many commits it has, when it began and when it was last changed, and how it is spread
    over that time, which is cut in equal parts. */
export interface Course {
  /** the commit it is the history of */
  readonly head: string;
  readonly total: number;
  readonly first: number;
  readonly last: number;
  /** for each part of the time, how many commits came before it; the last number is the total */
  readonly starts: readonly number[];
}
export type Change = 'added' | 'modified' | 'deleted';
export interface ChangedFile {
  readonly path: string;
  readonly change: Change;
  /** how many bytes it is from then on; 0 where that is not known */
  readonly size: number;
}
export interface Commit {
  readonly hash: string;
  readonly at: number;
  readonly author: string;
  readonly subject: string;
  readonly files: readonly ChangedFile[];
}
export interface SizedFile {
  readonly path: string;
  readonly size: number;
}

/** Who changed files last within a part of the commits: a file by its path, and the place of who it was in the names. */
export interface Touched {
  readonly people: readonly string[];
  readonly files: ReadonlyArray<readonly [path: string, person: number]>;
}
/** What the files are coloured by: their type, or the contributor who changed them last. */
export type ColouredBy = 'type' | 'person';

/** how many commits are read at once to learn who changed files last, from the newest back */
export const STRETCH = 2000;
/** how many parts the time of a history is cut in at most, and how many commits are read at once */
export const PARTS = 4000;
export const PORTION = 400;
export const DAY = 86_400;

export interface Moment {
  readonly hash: string;
  readonly at: number;
}

const GIT_MADE = Date.UTC(1990, 0, 1) / 1000;

/* Puts commits in the order they are played: that of their moments. A commit with a moment that cannot be, later than
   the last one or before Git was made, as a computer with a wrong clock gave it, is placed beside the one before it. */
export function inOrder(commits: readonly Moment[]): Moment[] {
  const last = commits.at(-1)?.at ?? 0;
  let before = commits.find(one => one.at >= GIT_MADE && one.at <= last)?.at ?? last;
  return commits
    .map(one => {
      if (one.at >= GIT_MADE && one.at <= last) {
        before = one.at;
        return one;
      }
      return { ...one, at: before };
    })
    .sort((a, b) => a.at - b.at);
}

/** The course of commits that are in order. */
export function courseOf(head: string, commits: readonly Moment[]): Course {
  const first = commits[0]?.at ?? 0;
  const last = commits.at(-1)?.at ?? 0;
  const parts = Math.max(1, Math.min(PARTS, Math.ceil((last - first) / 3600)));
  const starts: number[] = [];
  let index = 0;
  for (let part = 0; part < parts; part++) {
    const from = first + ((last - first) * part) / parts;
    while (index < commits.length && nth(commits, index).at < from) {
      index++;
    }
    starts.push(index);
  }
  return { head, total: commits.length, first, last, starts: [...starts, commits.length] };
}

/** The commit that comes first at or after the part of the time a moment is in; past the last one, all of them. */
export function indexAt(course: Course, at: number): number {
  if (at >= course.last) {
    return course.total;
  }
  return course.starts[partAt(course, at)] ?? 0;
}
const partAt = (course: Course, at: number): number => {
  const parts = course.starts.length - 1;
  const span = course.last - course.first;
  return span ? Math.max(0, Math.min(parts - 1, Math.floor(((at - course.first) / span) * parts))) : 0;
};
/** where the part of the time a moment is in begins, which is where a history is taken up when a person goes there */
export function beginningOf(course: Course, at: number): number {
  const parts = course.starts.length - 1;
  return at >= course.last ? course.last : course.first + ((course.last - course.first) * partAt(course, at)) / parts;
}

/** How busy each of a number of equal parts of the time was, from 0 to 1, for the picture of the timeline: by the square
    root, so that a quiet year still shows beside a busy one. */
export function busyness(course: Course, bars: number): number[] {
  const parts = course.starts.length - 1;
  const counts = Array.from({ length: bars }, (_, bar) => {
    const from = Math.floor((bar * parts) / bars);
    const to = Math.max(from + 1, Math.floor(((bar + 1) * parts) / bars));
    return (course.starts[to] ?? course.total) - (course.starts[from] ?? 0);
  });
  const most = Math.max(1, ...counts);
  return counts.map(count => Math.sqrt(count / most));
}

/** How fast time can go, in days for each second. */
export const SPEEDS = [
  { days: 1 / 1440, label: '1 minute per second' },
  { days: 1 / 24, label: '1 hour per second' },
  { days: 1 / 2, label: '12 hours per second' },
  { days: 1, label: '1 day per second' },
  { days: 7, label: '1 week per second' },
  { days: 30, label: '1 month per second' },
  { days: 91, label: '3 months per second' },
  { days: 365, label: '1 year per second' },
] as const;
/* the most commits that are played in a second of a speed nobody chose: more of them than this are a blur */
const FOLLOWED = 150;
/** The speed a history is played at where a person chose none: the one that takes it nearest to two minutes, or longer
    where that would be more commits at once than anyone can follow; never one slower than a day, which a person chooses
    to look closely. */
export function speedFor(course: Course): number {
  const days = Math.max(1, (course.last - course.first) / DAY);
  const wanted = Math.max(1, Math.min(days / 120, (FOLLOWED * days) / Math.max(1, course.total)));
  const far = (days: number): number => Math.abs(Math.log(days / wanted));
  return SPEEDS.reduce<{ days: number }>((best, one) => (far(one.days) < far(best.days) ? one : best), SPEEDS[0]).days;
}

/** a moment as a person reads it, as 24 Dec 2026 */
export const dayOf = (at: number): string =>
  new Date(at * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
/** a moment with its time, as 24 Dec 2026, 14:05 */
export const minuteOf = (at: number): string =>
  `${dayOf(at)}, ${new Date(at * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })}`;

/** how large something is, as a person reads it */
export function sizeOf(bytes: number): string {
  if (bytes < 1000) {
    return `${bytes} B`;
  }
  const [value, unit] = bytes < 1e6 ? [bytes / 1e3, 'kB'] : [bytes / 1e6, 'MB'];
  return `${value.toFixed(value < 10 ? 1 : 0)} ${unit}`;
}

/** the type of a file, by which it is coloured: its ending in lower case, or its name where it has none */
export function typeOfFile(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot).toLowerCase() : name;
}
