/* Draws the Git window: its log, its details and its menus. */
import type { IncomingRow, MoreTab } from '../git-shared';
import {
  type Compared as ComparedWith,
  type Outgoing,
  type UpdateWay,
  draw,
  inFull,
} from '../../../../../../core/client/portal/tool/kit';
import { EVERY_ROOT, act, body, diffWithLocal, project, show, update as updateState } from '../reach';
import { filters, folderOf, mine, nameOf, updateInfo } from './ref-rows';
import { closeHistory, history, historyNamed } from '../file-history';
import { type ComponentChild, Fragment, h } from 'preact';
import { plural, whenOf } from '../../../../../../core/storage/text';
import { Compared } from '../git.tsx';
import { GitTabs, UpdateTab } from './git-window.tsx';
import { makeGitList } from './render-git/git-list';
import { fillGitChosen } from './render-git/git-chosen';
import { gitWindow } from './render-git/git-shared';
export { showHistory } from './render-git/git-shared';

/* shows a branch, a tag or a commit beside what is checked out, in a tab of its own */
export function showCompared(ref: string, found: ComparedWith): void {
  gitWindow.compared = { ref, here: project.git.branch, found };
  gitWindow.tab = 'compare';
  show('git');
  mine.changed();
}
/* shows a commit in the log, by its hash or the start of it, with its details */
export function showCommit(hash: string): void {
  const listed = project.git.commits.find(commit => commit.hash.startsWith(hash) || hash.startsWith(commit.hash));
  /* a commit that is asked for by its hash is one of the project's own repository: the log of a linked one does not
     have it */
  updateState('git', log => {
    if (log.root) {
      log.root = EVERY_ROOT;
    }
    log.selected = listed?.hash ?? hash;
    log.selectedOf = '';
  });
  gitWindow.tab = 'log';
  show('git');
  mine.changed();
}
/* shows the log of a linked repository, by the id of its link */
export function showLogOf(root: string): void {
  updateState('git', log => {
    log.root = root;
    log.selected = '';
    log.selectedOf = '';
  });
  gitWindow.tab = 'log';
  show('git');
  mine.changed();
}

/* Takes in what the remote has, and says what came of it. What came in shows in "Update Info". Says whether it
   updated. root names a linked repository that is updated alone. */
export async function update(how: UpdateWay, root = ''): Promise<boolean> {
  const before = project.git.updateInfo;
  const done = await act(project.git.update(how, root));
  if (project.git.updateInfo && project.git.updateInfo !== before) {
    gitWindow.tab = 'update';
    show('git');
  }
  mine.changed();
  return !!done;
}

/* what was compared, as its tab shows it */
function comparison(now: Date): ComponentChild {
  if (!gitWindow.compared) {
    return null;
  }
  const { ref, here, found } = gitWindow.compared;
  const rows = (commits: Outgoing['commits']): IncomingRow[] =>
    commits.map(commit => ({
      hash: commit.hash,
      message: commit.message,
      author: commit.author,
      when: whenOf(commit.at, now),
      inFull: inFull(commit.at),
    }));
  return h(Compared, {
    theirs: rows(found.theirs),
    ours: rows(found.ours),
    onlyTheirs: `Commits that exist only in ${ref}`,
    onlyOurs: `Commits that exist only in ${here}`,
    summary: `${plural(found.files.length, 'file')} differ`,
    files: found.files.map(file => ({ name: nameOf(file.path), folder: folderOf(file.path), vcs: file.vcs })),
    /* a file that differs shows as the other has it beside the file as it is on disk */
    diff: at => {
      const file = found.files[at];
      if (file) {
        diffWithLocal({ path: file.path }, nameOf(file.path), ref);
      }
    },
  });
}

export const offerOnBranch = (actions: typeof gitWindow.offeredOnRef): void => {
  gitWindow.offeredOnRef = actions;
};
export const offerOnCommit = (menu: typeof gitWindow.offered): void => {
  gitWindow.offered = menu;
};

/* The tabs beside the log, which are there while there is something an update brought in, a history of a file, or
   something that was compared; nothing where there is none. A tab that is gone gives way to the log. */
function moreTabs(): ComponentChild {
  const git = project.git;
  /* the tabs are there while there is something an update brought in, or something that was compared */
  const info = git.updateInfo;
  const more: MoreTab[] = [];
  if (info) {
    more.push({
      id: 'update',
      label: h(UpdateTab, { when: inFull(info.at) }),
      closes: 'Close Update Info',
      close: () => {
        git.forgetUpdate();
        mine.changed();
      },
    });
  }
  const historyOf = historyNamed();
  if (historyOf) {
    more.push({
      id: 'history',
      label: historyOf,
      closes: 'Close the history',
      close: () => {
        closeHistory();
        mine.changed();
      },
    });
  }
  if (gitWindow.compared) {
    more.push({
      id: 'compare',
      label: `Compare ${gitWindow.compared.ref} with ${gitWindow.compared.here}`,
      closes: 'Close the comparison',
      close: () => {
        gitWindow.compared = null;
        mine.changed();
      },
    });
  }
  if (!more.some(one => one.id === gitWindow.tab)) {
    gitWindow.tab = 'log';
  }
  return more.length
    ? h(GitTabs, {
        tab: gitWindow.tab,
        more,
        pick: picked => {
          gitWindow.tab = picked;
          mine.changed();
        },
      })
    : null;
}

/* Draws the Git window: its log with its filters, the branches, and the repositories the project links. */
export function renderGit(): void {
  mine.read();
  const log = filters;
  const git = project.git;
  /* until git said something first there is no branch, no log and no linked repository to show, or to keep the log to */
  if (!git.known) {
    draw(body('git'), h('div', { class: 'hint' }, git.unavailable));
    return;
  }
  const commits = git.commits;
  const now = new Date();
  const tabs = moreTabs();
  if (gitWindow.tab === 'update') {
    draw(body('git'), h(Fragment, null, tabs, updateInfo(now)));
    return;
  }
  if (gitWindow.tab === 'compare') {
    draw(body('git'), h(Fragment, null, tabs, comparison(now)));
    return;
  }
  if (gitWindow.tab === 'history') {
    draw(body('git'), h(Fragment, null, tabs, history(now)));
    return;
  }
  const gitList = makeGitList({ git, log, commits });
  fillGitChosen({ log, tabs, git, commits, now }, gitList);
}
