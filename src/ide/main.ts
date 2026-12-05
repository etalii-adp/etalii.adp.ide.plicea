/* Starts the IDE page: opens the storage, wires every part, says which function draws which part, and draws them all
   once. */
import { addIcons } from '../common/icons';
import { go, pageReady } from '../common/nav';
import { startStored } from '../common/away';
import { startPage } from '../common/page';
import { agentFollowsSelection, mountAgent, renderAgent } from './agent';
import { ownTheBrowser } from './browser';
import { renderCommit } from './commit';
import { mountBranches } from './branches';
import { mountCommits } from './commits';
import { layout, mountDocks } from './docks';
import { markSelected, mountDocumentArea, renderEditor } from './document-area';
import { mountExplorer, renderExplorer } from './explorer';
import { renderGit } from './git';
import { readLevels } from './levels';
import { bindModel, readLinkedRepos, ROOT } from './model';
import { renderProblems } from './problems';
import { mountProps, renderProps, showArrivedInProps } from './properties';
import { paints, paintsArrived, repaint, repaintArrived, repaintForeign } from './repaint';
import { PLACES_OF } from './places';
import { bindState, keep, settle, state } from './state';
import { openStorage, project, storage } from './storage';
import { mountTitlebar, renderStatus, renderTitle } from './titlebar';
import { saveTyped } from './tools/code';

async function start(): Promise<void> {
  startPage();
  ownTheBrowser();
  /* without a project to open, the project overview is the place to be */
  if (!(await openStorage())) {
    go('projects');
    return;
  }
  addIcons(storage.catalogue.icons.drawings);
  bindModel();
  /* what the window kept was read with the project; the levels it shows and the linked repositories are read beside
     the items the stores name */
  bindState();
  await Promise.all([readLevels(), readLinkedRepos(), project.settled()]);
  mountDocks();
  mountExplorer();
  mountDocumentArea();
  mountProps();
  mountAgent();
  mountTitlebar();
  mountCommits();
  mountBranches();
  paints(
    {
      explorer: renderExplorer,
      editor: renderEditor,
      properties: renderProps,
      status: renderStatus,
      title: renderTitle,
      problems: renderProblems,
      commit: renderCommit,
      git: renderGit,
      agent: renderAgent,
      marks: markSelected,
    },
    () => {
      keep();
      agentFollowsSelection();
    },
  );

  addEventListener('resize', () => state.fitCanvas?.(true));
  /* the window's state is kept at once when the page is left */
  addEventListener('pagehide', () => project.workbench.keepNow());
  /* and a text that was typed in is saved */
  addEventListener('pagehide', () => void saveTyped());
  /* what somebody else changed shows as it is now */
  storage.onForeign(() => {
    settle();
    repaintForeign();
  });
  /* an item a part named, or what it searched for, is there: the parts are drawn with it */
  paintsArrived(showArrivedInProps);
  project.solution.onAsked(() => {
    settle();
    repaintArrived();
  });
  /* a document or a file a part asked for is there: the parts that show it are drawn again */
  project.content.onArrive(() => {
    repaint('editor');
    showArrivedInProps();
  });

  /* a narrow window starts with fewer tool windows open */
  if (innerWidth < 1000) for (const place of PLACES_OF.right) state.active[place] = null;
  if (innerWidth < 700) for (const place of [...PLACES_OF.left, ...PLACES_OF.bottom]) state.active[place] = null;
  if (!state.tabs.length) state.tabs = [ROOT];

  repaint('title', 'problems', 'commit', 'git', 'agent');
  layout();
  repaint('explorer', 'properties', 'status', 'editor');
  pageReady();
}

startStored(start);
