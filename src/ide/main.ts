/* Starts the IDE page: opens the storage, wires every part, says which function draws which part, and draws them all
   once. */
import { addIcons } from '../common/icons';
import { go, pageReady } from '../common/nav';
import { startStored } from '../common/away';
import { startPage } from '../common/page';
import { agentFollowsSelection, mountAgent, renderAgent } from '../common/ide/agent';
import { ownTheBrowser } from '../common/ide/browser';
import { renderCommit } from '../common/ide/commit';
import { mountBranches } from '../common/ide/branches';
import { mountCommits } from '../common/ide/commits';
import { layout, mountDocks } from '../common/ide/docks';
import { markSelected, mountDocumentArea, renderEditor } from '../common/ide/document-area';
import { mountExplorer, renderExplorer } from '../common/ide/explorer';
import { renderGit } from '../common/ide/git';
import { readLevels } from '../common/ide/levels';
import { bindModel, readLinkedRepos, ROOT } from '../common/ide/model';
import { renderProblems } from '../common/ide/problems';
import { mountProps, renderProps, showArrivedInProps } from '../common/ide/properties';
import { paints, paintsArrived, repaint, repaintArrived, repaintForeign } from '../common/ide/repaint';
import { PLACES_OF } from '../common/ide/places';
import { says } from '../common/ide/portal';
import { bindState, keep, settle, state } from '../common/ide/state';
import { openStorage, project, storage } from '../common/ide/storage';
import { mountTitlebar, renderStatus, renderTitle } from '../common/ide/titlebar';
import { saveTyped } from '../common/ide/tools/code';
import { LANGUAGES } from '../tools/adp/tools-languages';
import { linkedOf, propertiesOf } from '../tools/adp/tools-properties';
import { READS } from '../tools/adp/tools-reads';
import { keptOf, ownTextOf, showsOf, textFileOf, viewOf } from '../tools/adp/tools-views';

/* what this page is: every tool window, a canvas for a level, the tools of ADP, and the project the visit remembers */
says({
  panels: ['explorer', 'commit', 'properties', 'toolbox', 'problems', 'agent', 'git'],
  canvas: true,
  views: { viewOf, showsOf, keptOf, ownTextOf, textFileOf },
  properties: { linkedOf, propertiesOf },
  languages: LANGUAGES,
  reads: READS,
});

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
