/* What git storage adds to the page (etalii.adp spec 113, contracts/page-part.md): the Git tool window with its log,
   branches and shelf, the Commit tool window, the notice that git cannot be run, and the commands the title bar, its
   keys and the Explorer ask for. The page starts it with what it reaches of the page (reach.ts). */
import type { PagePart } from '../../../../core/client/common/tool/kit';
import { reachOf } from './reach';
import { askNewBranch, mountBranches, openBranches } from './branches';
import { askCommit, renderCommit, rollback, rollbackSelected } from './commit';
import { mountCommits } from './commits';
import { askPush, askUpdate, offerPush, renderGit, showCommit, showHistory, updateProject } from './git';
import { noticeGit } from './git-missing';
import { askManageRemotes, noRemoteWarning } from './remotes';

export const part: PagePart = {
  start: reach => {
    reachOf(reach);
    offerPush();
    mountCommits();
    mountBranches();
  },
  drawn: [
    { window: 'commit', stores: ['Git', 'Solution'], draw: renderCommit },
    {
      window: 'git',
      stores: ['Git', 'Solution'],
      draw: () => {
        renderGit();
        noticeGit();
      },
    },
  ],
  git: {
    update: updateProject,
    askUpdate,
    commit: files => askCommit(files),
    push: askPush,
    rollback,
    rollbackSelected,
    manageRemotes: root => void askManageRemotes(root),
    noRemote: noRemoteWarning,
    newBranch: () => askNewBranch(),
    branches: openBranches,
    history: showHistory,
    commitShown: showCommit,
  },
};
