/* Mounts the shell both portals are drawn by (spec 101, FR-039): opens the storage and the project the page said
   (portal.ts), and registers every part, which draws it once and again whenever what it read changed. */
import { followLayers } from './layered';
import { addIcons } from '../icons';
import { agentFollowsSelection, mountAgent, renderAgent } from './agent';
import { renderCommit } from './commit';
import { mountBranches } from './branches';
import { mountCommits } from './commits';
import { layout, mountDocks } from './docks';
import { markSelected, mountDocumentArea, renderEditor, renderTabs } from './document-area';
import { mountExplorer, renderExplorer } from './explorer';
import { renderGit } from './git';
import { noticeGit } from './git-missing';
import { readLevels } from './levels';
import { bindModel, readLinkedRepos, ROOT } from './model';
import { PLACES_OF } from './places';
import { portal } from './portal';
import { renderProblems } from './problems';
import { renderProps } from './properties';
import { bindState, settle, state, update } from './state';
import { arrived, part, type Part, readsStore, storeChanged } from './parts';
import { effect, untracked } from '@preact/signals-core';
import { openStorage, project, storage } from './storage';
import { mountTitlebar, renderStatus, renderTitle } from './titlebar';
import { provideToolHost } from './tool-host';
import { saveTyped } from './tools/code';
import { conflictsFollow } from './tools/merge';
import { dropSkeleton, showSkeleton } from './skeleton';

/* A part of the page: it reads the stores it names, what every part shows (state.ts pageChanged), and what it draws
   reads besides; it is drawn again when any of that changed. */
function shown(name: Part, stores: readonly string[], draw: () => void): void {
  part(name, () => {
    void state.redrawn.page;
    readsStore(...stores);
    draw();
  });
}

/* False when there is no project to open: the page says where to go then. */
export async function startShell(): Promise<boolean> {
  provideToolHost();
  /* every part shows the shape of what it will show while the project is opened and read */
  showSkeleton();
  if (!(await openStorage())) return false;
  /* a page without the Agent tool window mounts and draws nothing of it */
  const agent = portal.panels.includes('agent');
  addIcons(storage.catalogue.icons.drawings);
  bindModel();
  /* what the window kept was read with the project; the levels it shows and the linked repositories are read beside
     the items the stores name */
  bindState();
  /* the look of the page and the keys of the commands follow what the levels of the settings say */
  followLayers();
  await Promise.all([readLevels(), readLinkedRepos(), project.settled()]);
  /* from here to the end nothing waits, so the parts take the skeleton's place before the page is painted again */
  dropSkeleton();
  mountDocks();
  mountExplorer();
  mountDocumentArea();
  if (agent) mountAgent();
  mountTitlebar();
  mountCommits();
  mountBranches();
  addEventListener('resize', () => state.fitCanvas?.(true));
  /* the window's state is kept at once when the page is left */
  addEventListener('pagehide', () => project.workbench.keepNow());
  /* and a text that was typed in is saved */
  addEventListener('pagehide', () => void saveTyped());
  /* what somebody else changed shows as it is now: what is selected, open or in a tab and is gone gives way */
  storage.onForeign(settle);
  /* an item a part named, or what it searched for, is there: the parts that went without it are drawn with it */
  project.solution.onAsked(() => {
    settle();
    arrived();
  });
  /* a document or a file a part asked for is there */
  project.content.onArrive(arrived);

  /* a narrow window starts with fewer tool windows open */
  if (innerWidth < 1000) for (const place of PLACES_OF.right) update('active', all => void (all[place] = null));
  if (innerWidth < 700)
    for (const place of [...PLACES_OF.left, ...PLACES_OF.bottom]) update('active', all => void (all[place] = null));
  if (!state.tabs.length) state.tabs = [ROOT];

  layout();
  /* What a store took, the page's own change as well, draws the parts that read that store (contracts/window-state.md);
     "Conflicts" shows the files that are in conflict now, and the Agent tool window asks of what is selected */
  storage.onApplied(storeChanged);
  effect(() => {
    readsStore('Git');
    untracked(conflictsFollow);
  });
  if (agent)
    effect(() => {
      void state.selected;
      untracked(agentFollowsSelection);
    });
  /* the Explorer shows the hierarchy, what git says of each item and the levels' settings (etalii.adp spec 109, T044) */
  shown('explorer', ['Solution', 'Git', 'Levels', 'Admin'], () => {
    renderExplorer();
  });
  /* the bars say where the repository is, what the storage does and what runs (T047) */
  shown('title', ['Git', 'Status', 'Solution'], () => {
    renderTitle();
  });
  shown('status', ['Git', 'Status', 'Solution'], () => {
    renderStatus();
  });
  /* the Problems name what is wrong in the hierarchy and its documents, the Commit tool window the changed files (T048) */
  shown('problems', ['Solution', 'Content', 'Git'], () => {
    renderProblems();
  });
  shown('commit', ['Git', 'Solution'], () => {
    renderCommit();
  });
  /* the Git tool window shows the log and the branches, the Agent tool window its conversations (T049) */
  shown('git', ['Git', 'Solution'], () => {
    renderGit();
    noticeGit();
  });
  if (agent)
    shown('agent', ['Agent', 'Solution'], () => {
      renderAgent();
    });
  /* the Properties show the sheet of what is selected, or of the part of a tool that was picked (T046) */
  shown('properties', ['Solution', 'Git', 'Content', 'Levels', 'Admin'], () => {
    renderProps();
  });
  /* the document area shows the open item in its tool, and marks what is selected in it without drawing the open item
     again; it reads what the Properties show, so it is drawn after them (T045), and the layouts of the levels, so a
     card placed after an earlier drawing shows where it was placed. The administration portal's own store (its users,
     and the sizes that are counted while it shows) is read by the Explorer, the document area and the Properties */
  shown('editor', ['Content', 'Solution', 'Levels', 'Admin'], () => {
    renderEditor();
  });
  /* the tabs say which items are open and whether each is changed, as git says, without the open tool being drawn
     again for that */
  shown('tabs', ['Git', 'Solution'], renderTabs);
  shown('marks', [], markSelected);
  return true;
}
