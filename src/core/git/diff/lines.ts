/* The lines of two texts and the shortest way from the one to the other (Myers' algorithm, as git's own): the one
   place Plicea compares two texts line by line. What prints a difference as `git diff` does (patch.ts), what shows one
   to a person (difference.ts), what merges three texts (three-way.ts) and what says which line of a file was which
   (linesWere, for the program's text files) are all made of these steps. Nothing here knows where it runs. */
import { nth, present } from '../../platform/present';

/** The lines of a text, and whether its last line ends in a line break. */
export function linesOf(text: string): { lines: string[]; ended: boolean } {
  if (text === '') {
    return { lines: [], ended: true };
  }
  const ended = text.endsWith('\n');
  const lines = (ended ? text.slice(0, -1) : text).split('\n');
  return { lines, ended };
}

export type StepKind = ' ' | '-' | '+';
/* a line both texts have, a line of the first alone, or a line of the second alone, with where it is in each */
export interface Step {
  kind: StepKind;
  line: string;
  before: number;
  after: number;
}

/* The shortest edit script from `a` to `b` as its kinds alone, with what is removed before what is added in every run
   of changes, as git prints it. Nothing where the two differ by more than `farthest` lines: comparing costs the square
   of what differs, in time and in what is kept of the way. */
function kindsOf(a: readonly string[], b: readonly string[], farthest: number): StepKind[] | undefined {
  const n = a.length;
  const m = b.length;
  const most = Math.min(n + m, farthest);
  const offset = most + 1;
  const v = new Int32Array(2 * most + 3);
  /* of each round only the part it can have reached is kept: the diagonals from -d to d */
  const trace: Int32Array[] = [];
  let found = -1;
  for (let d = 0; d <= most && found < 0; d++) {
    trace.push(v.slice(offset - d - 1, offset + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x =
        k === -d || (k !== d && nth(v, offset + k - 1) < nth(v, offset + k + 1))
          ? nth(v, offset + k + 1)
          : nth(v, offset + k - 1) + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      v[offset + k] = x;
      if (x >= n && y >= m) {
        found = d;
        break;
      }
    }
  }
  if (found < 0) {
    return undefined;
  }
  /* back from the end, step by step */
  const backwards: StepKind[] = [];
  let x = n;
  let y = m;
  for (let d = found; d > 0; d--) {
    const before = nth(trace, d);
    /* the part kept of round d starts at the diagonal -d - 1 */
    const at = (k: number): number => present(before[k + d + 1], 'before[k + d + 1]');
    const k = x - y;
    const down = k === -d || (k !== d && at(k - 1) < at(k + 1));
    const previousK = down ? k + 1 : k - 1;
    const previousX = at(previousK);
    const previousY = previousX - previousK;
    while (x > previousX && y > previousY) {
      backwards.push(' ');
      x--;
      y--;
    }
    backwards.push(down ? '+' : '-');
    x = previousX;
    y = previousY;
  }
  while (x > 0 && y > 0) {
    backwards.push(' ');
    x--;
    y--;
  }
  const kinds = backwards.reverse();
  /* in every run of changes, what is removed comes first */
  const ordered: StepKind[] = [];
  for (let i = 0; i < kinds.length;) {
    if (kinds[i] === ' ') {
      ordered.push(' ');
      i++;
      continue;
    }
    let j = i;
    while (j < kinds.length && kinds[j] !== ' ') {
      j++;
    }
    const run = kinds.slice(i, j);
    ordered.push(...run.filter(kind => kind === '-'), ...run.filter(kind => kind === '+'));
    i = j;
  }
  return ordered;
}

/* The shortest edit script from `a` to `b`, as steps over both; where they differ by more than `farthest` lines,
   nothing. The lines both start with and both end with are no part of the search. */
export function stepsWithin(a: readonly string[], b: readonly string[], farthest: number): Step[] | undefined {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    start++;
  }
  let [endA, endB] = [a.length, b.length];
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const kinds = kindsOf(a.slice(start, endA), b.slice(start, endB), farthest);
  if (!kinds) {
    return undefined;
  }
  const out: Step[] = [];
  let i = 0;
  let j = 0;
  const same = (): void => void out.push({ kind: ' ', line: nth(a, i), before: i++, after: j++ });
  while (i < start) {
    same();
  }
  for (const kind of kinds) {
    if (kind === ' ') {
      same();
    } else if (kind === '-') {
      out.push({ kind, line: nth(a, i), before: i++, after: j });
    } else {
      out.push({ kind, line: nth(b, j), before: i, after: j++ });
    }
  }
  while (i < a.length) {
    same();
  }
  return out;
}

/** The shortest edit script from `a` to `b`, however much they differ. */
export const steps = (a: readonly string[], b: readonly string[]): Step[] =>
  stepsWithin(a, b, Number.POSITIVE_INFINITY) as Step[];

/* For each line of the new text, the line of the old text it is: the same line where it was not edited, and the line
   it stands in the place of where it was; nothing where a line is new. Where the texts differ by more than `farthest`
   lines, each line between what they start and end with is taken for the one at its place. */
export function linesWere(old: readonly string[], now: readonly string[], farthest: number): Array<number | undefined> {
  const was: Array<number | undefined> = new Array<number | undefined>(now.length).fill(undefined);
  const found = stepsWithin(old, now, farthest);
  if (!found) {
    let start = 0;
    while (start < old.length && start < now.length && old[start] === now[start]) {
      was[start] = start++;
    }
    let [endOld, endNow] = [old.length, now.length];
    while (endOld > start && endNow > start && old[endOld - 1] === now[endNow - 1]) {
      was[--endNow] = --endOld;
    }
    for (let at = 0; start + at < endOld && start + at < endNow; at++) {
      was[start + at] = start + at;
    }
    return was;
  }
  /* in a run of changes a line that was added stands in the place of the line that was removed at its place */
  let removed: number[] = [];
  let added = 0;
  for (const step of found) {
    if (step.kind === ' ') {
      was[step.after] = step.before;
      removed = [];
      added = 0;
    } else if (step.kind === '-') {
      removed.push(step.before);
    } else {
      if (added < removed.length) {
        was[step.after] = removed[added];
      }
      added++;
    }
  }
  return was;
}
