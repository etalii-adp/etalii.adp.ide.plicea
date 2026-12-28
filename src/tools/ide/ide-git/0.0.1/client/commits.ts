/* What is done from a commit of the log: its menu, with cherry-pick, revert, a checkout, a comparison and a new branch,
   and "Git Reset". */
import { h } from 'preact';
import { $ } from '../../../../../core/client/portal/tool/kit';
import { copy, dialog, menu } from './reach';
import type { Commit, ResetWay } from '../../../../../core/client/portal/tool/kit';
import { askNewBranch, checkout, compare } from './branches/branches';
import { offerOnCommit } from './git/render-git';
import { ResetModes } from './git.tsx';
import { act, project } from './reach';

/* carries out what a commit's menu asks; what it changed in git's store shows in the log, the changes and the bars,
   and in what shows a conflict a cherry-pick or a revert stopped at */
const done = (command: Promise<{ message: string }>): void => {
  void act(command);
};
/* "Reset Current Branch to Here": asks how, and says what a hard reset loses before it is asked for */
function askResetTo(commit: Commit): void {
  dialog(
    'Git Reset',
    h(ResetModes, { branch: project.git.branch, to: `${commit.hash} ${commit.message}` }),
    'Reset',
    form => {
      const how: ResetWay = $<HTMLInputElement>('#rs-soft', form).checked
        ? 'soft'
        : $<HTMLInputElement>('#rs-hard', form).checked
          ? 'hard'
          : 'mixed';
      done(project.git.reset(commit.hash, how));
    },
  );
}
/* what can be done from a commit of the log, in a JetBrains IDE's words */
function commitMenu(commit: Commit, x: number, y: number): void {
  const git = project.git;
  menu(
    [
      {
        label: 'Copy Revision Number',
        action: () => {
          copy(commit.full);
        },
      },
      '-',
      {
        label: 'Cherry-Pick',
        action: () => {
          done(git.cherryPick(commit.hash));
        },
      },
      { label: `Checkout Revision '${commit.hash}'`, action: () => void checkout(commit.hash) },
      { label: 'Compare with Local', action: () => void compare(commit.hash) },
      '-',
      {
        label: 'Reset Current Branch to Here',
        disabled: git.detached ? 'No branch is checked out' : null,
        action: () => {
          askResetTo(commit);
        },
      },
      {
        label: 'Revert Commit',
        action: () => {
          done(git.revert(commit.hash));
        },
      },
      '-',
      {
        label: 'New Branch',
        action: () => {
          askNewBranch(commit.hash);
        },
      },
    ],
    x,
    y,
  );
}

/* has the log open this menu on a commit */
export const mountCommits = (): void => {
  offerOnCommit(commitMenu);
};
