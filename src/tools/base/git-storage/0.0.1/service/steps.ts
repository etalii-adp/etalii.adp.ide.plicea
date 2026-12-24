/* The steps more than one part of the git store takes: setting the changes aside and bringing them back, updating
   the project, pushing it, and what a commit and the middle of a merge are. Each part is handed them with the
   context (context.ts). */
import { Refused } from '../../../../ide/ide-hierarchy/0.0.1/service/public';
import { readCommit, type RootRead } from '../../../../ide/ide-git/0.0.1/service/public';
import { MIDDLE, type GitBase } from './context';
import { asideSteps } from './steps-aside';
import { pushSteps } from './steps-push';
import { updateSteps } from './steps-update';
import type { Opened } from './host';

/* The steps of git that several calls share, with nothing moving a branch while the repository is in the middle of
   something. */
export function gitSteps(context: GitBase) {
  const { byGit } = context;
  const aside = asideSteps(context);
  /* nothing moves the branch while the repository is in the middle of something */
  const notInTheMiddle = (state: RootRead, before: string): void => {
    const middle = MIDDLE[state.operation];
    if (middle) {
      throw new Refused(
        'invalid',
        `The repository is in the middle of ${middle}: conclude or abort it before ${before}.`,
      );
    }
  };
  /* a commit with its whole message, the files of the project it changed and the branches that have it */
  const commitAt = async (
    opened: Opened,
    hash: string,
  ): Promise<NonNullable<Awaited<ReturnType<typeof readCommit>>>> => {
    const found = await byGit(() => readCommit(opened.git.repository, hash.trim(), opened.git.within));
    if (!found) {
      throw new Refused('unknown', `There is no commit ${hash} here.`);
    }
    return found;
  };
  return { ...aside, ...updateSteps(context, aside), ...pushSteps(context), notInTheMiddle, commitAt };
}
/* what every part of the git store is handed: the context and the steps */
export type GitContext = GitBase & ReturnType<typeof gitSteps>;
