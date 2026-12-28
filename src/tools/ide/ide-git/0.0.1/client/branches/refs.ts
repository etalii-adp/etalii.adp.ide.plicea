/* How branches are listed, in the Branches popup and beside the log: under the folders their names have, each with how
   far it is from the branch it follows. */
import type { GitRef } from '../../../../../../core/client/portal/tool/kit';
import { project } from '../reach';
import { nth } from '../../../../../../core/platform/present';

/* The branches of a list under the folders their names have: in the order of their names, so that what is in a
   folder is together, with the folder of the branch that is checked out first. A folder is given once, before what
   is in it. */
export function inFolders<T>(
  group: string,
  refs: readonly GitRef[],
  line: (ref: GitRef, depth: number, label: string) => T,
  folder: (key: string, label: string, depth: number) => T,
): T[] {
  const git = project.git;
  const top = (name: string): string => nth(name.split('/'), 0);
  const leads = (ref: GitRef): number => Number(ref.kind !== 'local' || top(ref.name) !== top(git.branch));
  const lines: T[] = [];
  const folders = new Set<string>();
  for (const ref of [...refs].sort((a, b) => leads(a) - leads(b) || (a.name < b.name ? -1 : 1))) {
    const parts = ref.name.split('/');
    for (let depth = 0; depth < parts.length - 1; depth++) {
      const key = `${group}/${parts.slice(0, depth + 1).join('/')}`;
      if (folders.has(key)) {
        continue;
      }
      folders.add(key);
      lines.push(folder(key, nth(parts, depth), depth));
    }
    lines.push(line(ref, parts.length - 1, nth(parts, parts.length - 1)));
  }
  return lines;
}
/* how many commits a branch has to take in and to push, as the title bar's arrows say it */
export const sync = (ref: GitRef): string =>
  [ref.behind ? '↓' + ref.behind : '', ref.ahead ? '↑' + ref.ahead : ''].filter(Boolean).join(' ');
