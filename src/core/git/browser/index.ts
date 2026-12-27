/* git in the browser (etalii.adp spec 105, contracts/browser-git.md; spec 109, contracts/git-questions.md): what
   answers the questions of git (src/core/git/port.ts) in the online version's worker, where no git can be started. Each question
   is answered with isomorphic-git from the clone's file system, as what the port names for it: nothing is printed as
   git prints it to be read again. A question the browser cannot answer is refused in words, and nothing is sent to a
   repository but a visitor's own push. The git of a computer is the reference: where the two answer differently, this
   one is wrong (git-answers.test.ts asks both the same). */
import { ignored as letGo } from '../../log';
import type { AnswerOf, Git } from '../port';
import type { GitRow, RowValues } from '../program/run';
import { refuse, OUTSIDE, type BrowserGitSettings, type Answering } from './repository';
import { repository } from './repository/repository-class';
import { reads } from './reads';
import { blame } from './blame';
import { changes } from './changes';
import { branches } from './branches';
import { merges } from './merges';
import { remotes } from './remotes';
import { shelf } from './shelf';
import { work } from './work';
import git from 'isomorphic-git';
import { namesIn } from '../../platform/fields';

export type { BrowserGitSettings } from './repository';
export type { RunnerFs } from './file-system';
export { NOT_HERE, SENDS_NOTHING } from './repository';

/* Git in the browser: every row Plicea asks of git, answered with isomorphic-git on the online version's file
   system. */
export function browserGit(settings: BrowserGitSettings): Git {
  const r = repository(settings);
  const w = work(r);
  const rows: Answering = {
    ...reads(r),
    ...blame(r),
    ...changes(r, w),
    ...branches(r, w),
    ...merges(r, w),
    ...remotes(r),
    ...shelf(r, w),
  };
  /* every question but those that make a repository or ask where one is needs one around it */
  const asked = <N extends GitRow>(name: N): Git[N] =>
    (async (within: string, ...values: RowValues<N>) => {
      const row = rows[name] as (dir: string, values: readonly unknown[]) => Promise<AnswerOf<N>>;
      if (
        !OUTSIDE.has(name) &&
        !(await git.findRoot({ fs: settings.fs, filepath: within }).catch(letGo('git/browser')))
      ) {
        return refuse('fatal: not a git repository (or any of the parent directories): .git');
      }
      return row(within, values);
    }) as Git[N];
  return Object.fromEntries(namesIn(rows).map(name => [name, asked(name)])) as Git;
}
