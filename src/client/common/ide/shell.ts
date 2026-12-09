/* Mounts the shell both portals are drawn by (spec 101, FR-039): opens the storage and the project the page said
   (portal.ts), wires every part, says which function draws which part, and draws them all once. */
import { followLayers } from './layered';
import { addIcons } from '../icons';
import { agentFollowsSelection, mountAgent, renderAgent } from './agent';
import { renderCommit } from './commit';
import { mountBranches } from './branches';
import { mountCommits } from './commits';
import { layout, mountDocks } from './docks';
import { markSelected, mountDocumentArea, renderEditor } from './document-area';
import { mountExplorer, renderExplorer } from './explorer';
import { renderGit } from './git';
import { noticeGit } from './git-missing';
import { readLevels } from './levels';
import { bindModel, readLinkedRepos, ROOT } from './model';
import { PLACES_OF } from './places';
import { portal } from './portal';
import { renderProblems } from './problems';
import { mountProps, renderProps, showArrivedInProps } from './properties';
import { paints, paintsArrived, repaint, repaintArrived, repaintForeign } from './repaint';
import { bindState, keep, settle, state, update } from './state';
import { part, readsStore } from './parts';
import { openStorage, project, storage } from './storage';
import { mountTitlebar, renderStatus, renderTitle } from './titlebar';
import { provideToolHost } from './tool-host';
import { saveTyped } from './tools/code';
import { conflictsFollow } from './tools/merge';
import { dropSkeleton, showSkeleton } from './skeleton';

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
  mountProps();
  if (agent) mountAgent();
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
      git: () => {
        renderGit();
        noticeGit();
      },
      agent: agent ? renderAgent : () => undefined,
      marks: markSelected,
    },
    () => {
      keep();
      if (agent) agentFollowsSelection();
      conflictsFollow();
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
  if (innerWidth < 1000) for (const place of PLACES_OF.right) update('active', all => void (all[place] = null));
  if (innerWidth < 700)
    for (const place of [...PLACES_OF.left, ...PLACES_OF.bottom]) update('active', all => void (all[place] = null));
  if (!state.tabs.length) state.tabs = [ROOT];

  layout();
  /* What a store took is drawn by the calls of repaint until they are taken away (T051); a part reads the stores it
     shows already, so that the store's change draws it then: storage.onApplied(storeChanged). */
  /* the Explorer shows the hierarchy, what git says of each item and the levels' settings (etalii.adp spec 109, T044) */
  part('explorer', () => {
    readsStore('Solution', 'Git', 'Levels');
    renderExplorer();
  });
  /* the bars say where the repository is, what the storage does and what runs (T047) */
  part('title', () => {
    readsStore('Git', 'Status', 'Solution');
    renderTitle();
  });
  part('status', () => {
    readsStore('Git', 'Status', 'Solution');
    renderStatus();
  });
  /* the Problems name what is wrong in the hierarchy and its documents, the Commit tool window the changed files (T048) */
  part('problems', () => {
    readsStore('Solution', 'Content', 'Git');
    renderProblems();
  });
  part('commit', () => {
    readsStore('Git');
    renderCommit();
  });
  /* the Git tool window shows the log and the branches, the Agent tool window its conversations (T049) */
  part('git', () => {
    readsStore('Git');
    renderGit();
    noticeGit();
  });
  if (agent)
    part('agent', () => {
      readsStore('Agent', 'Solution');
      renderAgent();
    });
  /* the Properties show the sheet of what is selected, or of the part of a tool that was picked (T046) */
  part('properties', () => {
    readsStore('Solution', 'Git', 'Content', 'Levels');
    renderProps();
  });
  /* the document area shows the open item in its tool, and marks what is selected in it without drawing the open item
     again; it reads what the Properties show, so it is drawn after them (T045) */
  part('editor', () => {
    readsStore('Content', 'Solution');
    renderEditor();
  });
  part('marks', markSelected);
  return true;
}
