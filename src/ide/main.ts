/* Starts the IDE page: opens the storage, wires every part, says which function draws which part, and draws them all
   once. */
import { addIcons } from '../common/icons';
import { go, pageReady } from '../common/nav';
import { startStored } from '../common/away';
import { startPage } from '../common/page';
import { agentFollowsSelection, mountAgent, renderAgent } from './agent';
import { ownTheBrowser } from './browser';
import { renderCommit } from './commit';
import { layout, mountDocks } from './docks';
import { markSelected, mountDocumentArea, renderEditor } from './document-area';
import { mountExplorer, renderExplorer } from './explorer';
import { renderGit } from './git';
import { bindModel, ROOT } from './model';
import { renderProblems } from './problems';
import { mountProps, renderProps, showArrivedInProps } from './properties';
import { paints, repaint, repaintEverything } from './repaint';
import { bindState, keep, settle, state } from './state';
import { openStorage, project, storage } from './storage';
import { mountTitlebar, renderStatus, renderTitle } from './titlebar';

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
  bindState();
  mountDocks();
  mountExplorer();
  mountDocumentArea();
  mountProps();
  mountAgent();
  mountTitlebar();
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
  /* what somebody else changed shows as it is now */
  storage.onForeign(() => {
    settle();
    repaintEverything();
  });
  /* a document or a file a part asked for is there: the parts that show it are drawn again */
  project.content.onArrive(() => {
    repaint('editor');
    showArrivedInProps();
  });

  /* a narrow window starts with fewer tool windows open */
  if (innerWidth < 1000) state.active.right = null;
  if (innerWidth < 700) {
    state.active.left = null;
    state.active.bottom = null;
  }
  if (!state.tabs.length) state.tabs = [ROOT];

  renderTitle();
  renderProblems();
  renderCommit();
  renderGit();
  renderAgent();
  layout();
  renderExplorer();
  renderProps();
  renderStatus();
  renderEditor();
  pageReady();
}

startStored(start);
