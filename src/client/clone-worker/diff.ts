/* The difference of two texts as `git diff` prints it (etalii.adp spec 105, contracts/browser-git.md, rows `patch` and
   `apply`): the lines of each, the shortest way from one to the other (Myers' algorithm, as git's own), cut into hunks
   with three lines around each change, and a hunk's header with the line git names it by. The program shelves a
   change as such a patch and brings it back with `apply`, which the browser runner answers with what this module
   reads back. */

/** The lines of a text, and whether its last line ends in a line break. */
export function linesOf(text: string): { lines: string[]; ended: boolean } {
  if (text === '') return { lines: [], ended: true };
  const ended = text.endsWith('\n');
  const lines = (ended ? text.slice(0, -1) : text).split('\n');
  return { lines, ended };
}

type Step = { kind: ' ' | '-' | '+'; line: string; before: number; after: number };

/* the shortest edit script from `a` to `b`, as steps over both, with what is removed before what is added in every
   run of changes, as git prints it */
export function steps(a: readonly string[], b: readonly string[]): Step[] {
  const n = a.length;
  const m = b.length;
  const most = n + m;
  const offset = most + 1;
  const v = new Int32Array(2 * most + 3);
  const trace: Int32Array[] = [];
  let found = -1;
  for (let d = 0; d <= most && found < 0; d++) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x =
        k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1]) ? v[offset + k + 1] : v[offset + k - 1] + 1;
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
  /* back from the end, step by step */
  const backwards: Array<' ' | '-' | '+'> = [];
  let x = n;
  let y = m;
  for (let d = found; d > 0; d--) {
    const before = trace[d];
    const k = x - y;
    const down = k === -d || (k !== d && before[offset + k - 1] < before[offset + k + 1]);
    const previousK = down ? k + 1 : k - 1;
    const previousX = before[offset + previousK];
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
  const ordered: Array<' ' | '-' | '+'> = [];
  for (let i = 0; i < kinds.length;) {
    if (kinds[i] === ' ') {
      ordered.push(' ');
      i++;
      continue;
    }
    let j = i;
    while (j < kinds.length && kinds[j] !== ' ') j++;
    const run = kinds.slice(i, j);
    ordered.push(...run.filter(kind => kind === '-'), ...run.filter(kind => kind === '+'));
    i = j;
  }
  const out: Step[] = [];
  let i = 0;
  let j = 0;
  for (const kind of ordered) {
    if (kind === ' ') out.push({ kind, line: a[i], before: i++, after: j++ });
    else if (kind === '-') out.push({ kind, line: a[i], before: i++, after: j });
    else out.push({ kind, line: b[j], before: i, after: j++ });
  }
  return out;
}

/* the line git names a hunk by: the nearest line before it that starts with a letter, `_` or `$`, as git's default */
function nameOf(lines: readonly string[], before: number): string {
  for (let i = before - 1; i >= 0; i--)
    if (/^[A-Za-z_$]/.test(lines[i])) return lines[i].slice(0, 80).replace(/\s+$/, '');
  return '';
}

const range = (start: number, count: number): string =>
  count === 1 ? `${start + 1}` : `${count === 0 ? start : start + 1},${count}`;

/** The hunks of the difference of two texts, as `git diff` prints them under a file's header; empty where both are
 * the same. */
export function hunks(before: string, after: string, context = 3): string {
  const a = linesOf(before);
  const b = linesOf(after);
  const all = steps(a.lines, b.lines);
  /* a last line without its break is a change of its own when the other side's has one */
  if (a.ended !== b.ended) {
    const lastA = a.lines.length - 1;
    const lastB = b.lines.length - 1;
    const at = all.findIndex(step => step.kind === ' ' && step.before === lastA && step.after === lastB);
    if (at >= 0) {
      const same = all[at];
      all.splice(
        at,
        1,
        { kind: '-', line: same.line, before: same.before, after: same.after },
        { kind: '+', line: same.line, before: same.before + 1, after: same.after },
      );
    }
  }
  const changed = all.map((step, i) => (step.kind === ' ' ? -1 : i)).filter(i => i >= 0);
  if (!changed.length) return '';
  /* changes closer than twice the context share a hunk */
  const groups: Array<[number, number]> = [];
  for (const i of changed) {
    const last = groups[groups.length - 1];
    if (last && i - last[1] <= 2 * context + 1) last[1] = i;
    else groups.push([i, i]);
  }
  let out = '';
  for (const [first, last] of groups) {
    const from = Math.max(0, first - context);
    const to = Math.min(all.length - 1, last + context);
    const shown = all.slice(from, to + 1);
    const removed = shown.filter(step => step.kind !== '+');
    const added = shown.filter(step => step.kind !== '-');
    const startA = removed.length ? removed[0].before : shown[0].before;
    const startB = added.length ? added[0].after : shown[0].after;
    const name = nameOf(a.lines, shown[0].before);
    out += `@@ -${range(startA, removed.length)} +${range(startB, added.length)} @@${name ? ' ' + name : ''}\n`;
    for (const step of shown) {
      out += `${step.kind}${step.line}\n`;
      const lastOfA = step.kind !== '+' && step.before === a.lines.length - 1 && !a.ended;
      const lastOfB = step.kind !== '-' && step.after === b.lines.length - 1 && !b.ended;
      if (lastOfA || lastOfB) out += '\\ No newline at end of file\n';
    }
  }
  return out;
}
