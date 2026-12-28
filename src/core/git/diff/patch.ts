/* The difference of two texts as `git diff` prints it (etalii.adp spec 105, contracts/browser-git.md, rows `patch` and
   `apply`): the lines of each, the shortest way from one to the other (Myers' algorithm, as git's own), cut into hunks
   with three lines around each change, and a hunk's header with the line git names it by. The program shelves a
   change as such a patch and brings it back with `apply`, which the browser's git answers with what this module
   reads back. */

import { linesOf, steps } from './lines';
import { nth } from '../../platform/present';

export { linesOf, steps };

/* the line git names a hunk by: the nearest line before it that starts with a letter, `_` or `$`, as git's default */
function nameOf(lines: readonly string[], before: number): string {
  for (let i = before - 1; i >= 0; i--) {
    if (/^[A-Za-z_$]/.test(nth(lines, i))) {
      return nth(lines, i).slice(0, 80).trimEnd();
    }
  }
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
      const same = nth(all, at);
      all.splice(
        at,
        1,
        { kind: '-', line: same.line, before: same.before, after: same.after },
        { kind: '+', line: same.line, before: same.before + 1, after: same.after },
      );
    }
  }
  const changed = all.map((step, i) => (step.kind === ' ' ? -1 : i)).filter(i => i >= 0);
  if (!changed.length) {
    return '';
  }
  /* changes closer than twice the context share a hunk */
  const groups: Array<[number, number]> = [];
  for (const i of changed) {
    const last = groups[groups.length - 1];
    if (last && i - last[1] <= 2 * context + 1) {
      last[1] = i;
    } else {
      groups.push([i, i]);
    }
  }
  let out = '';
  for (const [first, last] of groups) {
    const from = Math.max(0, first - context);
    const to = Math.min(all.length - 1, last + context);
    const shown = all.slice(from, to + 1);
    const removed = shown.filter(step => step.kind !== '+');
    const added = shown.filter(step => step.kind !== '-');
    const startA = removed.length ? nth(removed, 0).before : nth(shown, 0).before;
    const startB = added.length ? nth(added, 0).after : nth(shown, 0).after;
    const name = nameOf(a.lines, nth(shown, 0).before);
    out += `@@ -${range(startA, removed.length)} +${range(startB, added.length)} @@${name ? ' ' + name : ''}\n`;
    for (const step of shown) {
      out += `${step.kind}${step.line}\n`;
      const lastOfA = step.kind !== '+' && step.before === a.lines.length - 1 && !a.ended;
      const lastOfB = step.kind !== '-' && step.after === b.lines.length - 1 && !b.ended;
      if (lastOfA || lastOfB) {
        out += '\\ No newline at end of file\n';
      }
    }
  }
  return out;
}
