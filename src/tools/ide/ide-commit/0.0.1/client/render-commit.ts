/* Draws the Commit window: its lists, its menus and its message. */
import { mine } from './commit';
import { draw } from '../../../../../core/client/portal/tool/kit';
import { body, project } from '../../../ide-git/0.0.1/client/public';
import { shelfView } from './shelf';
import { Fragment, h } from 'preact';
import { CommitTabs } from './commit-window.tsx';
import { fillCommitPanel } from './render-commit/commit-panel';
import { commitWindow } from './render-commit/commit-shared';
export { askCommit, rollbackSelected } from './render-commit/commit-shared';

/* Draws the Commit window: its changes and changelists, and the shelf once something is shelved. */
export function renderCommit(): void {
  mine.read();
  const panel = body('commit');
  const git = project.git;
  /* the tabs are there once something is shelved, and the Shelf tab for as long as something is */
  if (!git.shelf.length) {
    commitWindow.tab = 'commit';
  }
  const tabs = git.shelf.length
    ? h(CommitTabs, {
        tab: commitWindow.tab,
        pick: to => {
          commitWindow.tab = to;
          mine.changed();
        },
      })
    : null;
  if (commitWindow.tab === 'shelf') {
    draw(panel, h(Fragment, null, tabs, shelfView()));
    return;
  }
  fillCommitPanel({ git, panel, tabs });
}
