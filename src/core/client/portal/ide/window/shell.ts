/* Mounts the shell both portals are drawn by (spec 101, FR-039): opens the storage and the project the page said
   (portal.ts), and registers every part, which draws it once and again whenever what it read changed. */
import { followLayers } from '../dialogs/layered/apply-layered';
import { followLooks } from '../documents/looks';
import { addIcons } from '../../symbols';
import { layout, leaveGone, mountDocks } from './docks';
import { markSelected, mountDocumentArea, renderDisabledLine, renderTabs } from '../documents/document-area';
import { renderEditor } from '../documents/document-area/decide';
import { mountExplorer, renderExplorer } from '../tree/explorer/render-explorer';
import { readLevels } from '../tree/levels';
import { bindModel, readLinkedRepos, rootItem } from '../model';
import { PLACES_OF } from './places';
import { bindState, pageChanged, settle, state, toolChanged, update } from '../state';
import { arrived, part, type Part, readsStore, storeChanged } from './parts';
import { effect, untracked } from '@preact/signals-core';
import { openStorage, openedProject, refused, pageStorage } from '../storage';
import { pagePortal } from './portal';
import type { PagePart } from '../../../contract/page-parts';
import { kindsAre, pageParts } from './given-parts';
import { kindsOn } from '../kinds';
import { startParts } from './page-parts';
import { mountTitlebar, showOfTools } from './titlebar';
import { renderStatus } from './titlebar/render-status';
import { renderTitle } from './titlebar/titlebar-menus';
import { saveTyped } from '../tools/code';
import { conflictsFollow } from '../tools/compare/merge';
import { dropSkeleton, showSkeleton } from './skeleton';
import { mountWindowDocuments } from '../documents/window-documents';
import { followSpace } from '../../tool/kit/controls/select/held-select';

/* A part of the page: it reads the stores it names, what every part shows (state.ts pageChanged), and what it draws
   reads besides; it is drawn again when any of that changed. */
function shown(name: Part, stores: readonly string[], draw: () => void): () => void {
  return part(name, () => {
    void state.redrawn.page;
    readsStore(...stores);
    draw();
  });
}

/* What the parts the tools add have on the page now, each with how it is taken away */
const onPage = new Map<PagePart, () => void>();
/* Puts what the tools' parts draw on the page, and takes away what a part drew that is on the page no more: the parts
   come and go with the tools they are for, as when git storage or the last tool that debugs is switched off or on in
   Settings > Tools (Peter, 2026-12-23). Answers whether that changed anything. */
function followParts(): boolean {
  const now = new Set(pageParts());
  const gone = [...onPage].filter(([one]) => !now.has(one));
  const come = [...now].filter(one => !onPage.has(one));
  for (const [one, takeAway] of gone) {
    takeAway();
    onPage.delete(one);
  }
  for (const one of come) {
    const stops: Array<() => void> = [];
    onPage.set(one, () => {
      for (const stop of stops) {
        stop();
      }
    });
    if (one.follows) {
      const follows = one.follows;
      stops.push(
        effect(() => {
          void state.selected;
          void state.inspected;
          untracked(follows);
        }),
      );
    }
    /* a page without one of the tool windows a part draws draws nothing of it */
    for (const drawn of one.drawn ?? []) {
      if (pagePortal().panels.includes(drawn.window)) {
        stops.push(shown(drawn.window, drawn.stores, drawn.draw));
      }
    }
  }
  return !!gone.length || !!come.length;
}

/* False when there is no project to open: the page says where to go then. */
export async function startShell(): Promise<boolean> {
  /* every part shows the shape of what it will show while the project is opened and read */
  showSkeleton();
  followSpace();
  if (!(await openStorage())) {
    return false;
  }
  addIcons(pageStorage().catalogue.icons.drawings);
  kindsAre(kindsOn);
  bindModel();
  /* what the window kept was read with the project; the levels it shows and the linked repositories are read beside
     the items the stores name */
  bindState();
  /* the look of the page and the keys of the commands follow what the levels of the settings say */
  followLayers();
  /* and the colors of the texts what the settings of their languages say */
  followLooks();
  await Promise.all([readLevels(), readLinkedRepos(), openedProject().settled()]);
  /* the code of the tools of what shows first is here before it is drawn; a tool a part asks for later comes then,
     and what shows is drawn again with it (etalii.adp spec 116, part I) */
  pagePortal().onToolArrived?.(() => {
    toolChanged();
    pageChanged();
  });
  const first = [...state.tabs, state.document].flatMap(item => [item, ...(item.children ?? [])]);
  await pagePortal().loadKinds?.(first.map(item => item.kind));
  /* from here to the end nothing waits, so the parts take the skeleton's place before the page is painted again */
  dropSkeleton();
  /* what the tools add to the page, started before any part asks them: git storage's windows and commands (etalii.adp
     spec 113) */
  startParts();
  mountDocks();
  mountExplorer();
  mountDocumentArea();
  mountWindowDocuments();
  mountTitlebar();
  addEventListener('resize', () => state.fitCanvas?.(true));
  /* the window's state is kept at once when the page is left */
  addEventListener('pagehide', () => {
    openedProject().workbench.keepNow();
  });
  /* and a text that was typed in is saved */
  addEventListener('pagehide', () => void saveTyped());
  /* what somebody else changed shows as it is now: what is selected, open or in a tab and is gone gives way */
  pageStorage().onForeign(settle);
  /* an item a part named, or what it searched for, is there: the parts that went without it are drawn with it */
  openedProject().solution.onAsked(() => {
    settle();
    arrived();
  });
  /* a document or a file a part asked for is there */
  openedProject().content.onArrive(arrived);

  /* a narrow window starts with fewer tool windows open */
  if (innerWidth < 1000) {
    for (const place of PLACES_OF.right) {
      update('active', all => void (all[place] = null));
    }
  }
  if (innerWidth < 700) {
    for (const place of [...PLACES_OF.left, ...PLACES_OF.bottom]) {
      update('active', all => void (all[place] = null));
    }
  }
  if (!state.tabs.length) {
    state.tabs = [rootItem()];
  }

  layout();
  /* What a store took, the page's own change as well, draws the parts that read that store (contracts/window-state.md);
     "Conflicts" shows the files that are in conflict now, and a part that follows the selection (the Agent tool window of
     ide-agent asks of what is selected) follows it */
  pageStorage().onApplied(storeChanged);
  effect(() => {
    readsStore('Git');
    untracked(conflictsFollow);
  });
  /* the Explorer shows the hierarchy, what git says of each item, its errors and the levels' settings (etalii.adp spec 109, T044) */
  shown('explorer', ['Solution', 'Git', 'Status', 'Levels', 'Admin'], () => {
    renderExplorer();
  });
  /* the bars say where the repository is, what the storage does and what runs (T047) */
  shown('title', ['Git', 'Status', 'Solution'], () => {
    renderTitle();
  });
  /* and the status bar says how the level of what is selected is shown, which the Levels keep */
  shown('status', ['Git', 'Status', 'Solution', 'Levels'], () => {
    renderStatus();
  });
  /* the tool windows the tools draw: the Properties (ide-properties, T046), the Agent (ide-agent, T049), the Problems (ide-problems, T048) and git storage's Commit and Git tool windows
     (T049, etalii.adp spec 113). Which there are follows the tools: when one is switched off or on the page is told
     (layered.ts), and the docks, their stripes and the title bar are laid out with the windows there are then. */
  followParts();
  effect(() => {
    void state.redrawn.page;
    untracked(() => {
      if (followParts()) {
        leaveGone();
        layout();
        showOfTools();
      }
    });
  });
  /* the document area shows the open item in its tool, and marks what is selected in it without drawing the open item
     again; it reads what the Properties show, so it is drawn after them (T045), and the layouts of the levels, so a
     card placed after an earlier drawing shows where it was placed. The administration portal's own store (its users,
     and the sizes that are counted while it shows) is read by the Explorer, the document area and the Properties */
  shown('editor', ['Content', 'Solution', 'Levels', 'Admin'], () => {
    renderEditor();
  });
  /* the line over the open document that says an error of its file disables it: what is wrong in the files is told
     by itself, as of a large project once they were looked at (Status) */
  shown('disabled', ['Status', 'Solution'], renderDisabledLine);
  /* the tabs say which items are open and whether each is changed, as git says, without the open tool being drawn
     again for that */
  shown('tabs', ['Git', 'Solution'], renderTabs);
  shown('marks', [], markSelected);
  /* What git says is not waited for above. The parts that read it are drawn when it is there; what else marks an item
     as changed, as a card of the canvas, is drawn once more for it. */
  const without = !openedProject().git.known;
  void openedProject().gitRead.then(() => {
    if (without) {
      pageChanged();
    }
  }, refused);
  return true;
}
