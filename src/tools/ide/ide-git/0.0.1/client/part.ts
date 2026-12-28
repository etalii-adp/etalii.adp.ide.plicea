/* What the Git tool window adds to the page (etalii.adp spec 113, contracts/page-part.md): the Git tool window with its
   log and branches, the notice that git cannot be run, and the commands the title bar, its keys and the Explorer ask
   for. It shows git as git storage serves it, so a page given no part that serves git shows none of it. The page
   starts it with what it reaches of the page (reach.ts), which the Commit tool window reaches too. */
import type { PagePart } from '../../../../../core/client/portal/tool/kit';
import { reachOf } from './reach';
import { askNewBranch, mountBranches, openBranches } from './branches/branches';
import { mountCommits } from './commits';
import { askPush, askUpdate, offerPush, updateProject } from './git';
import { renderGit, showCommit, showHistory } from './git/render-git';
import { noticeGit } from './git-missing';
import { askManageRemotes, noRemoteWarning } from './branches/remotes';

export const part: PagePart = {
  uses: 'git',
  start: reach => {
    reachOf(reach);
    offerPush();
    mountCommits();
    mountBranches();
  },
  drawn: [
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
    push: () => {
      askPush();
    },
    manageRemotes: root => void askManageRemotes(root),
    noRemote: noRemoteWarning,
    newBranch: () => {
      askNewBranch();
    },
    branches: openBranches,
    history: showHistory,
    commitShown: showCommit,
  },
};
