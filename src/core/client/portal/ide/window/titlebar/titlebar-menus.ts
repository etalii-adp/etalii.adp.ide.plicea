/* The menus of the title bar. */
import { type MenuEntry, menu } from '../../../dialogs/popups';
import { KEYS } from '../../../keys/default-keys';
import { openSettings } from '../../dialogs/settings/open-settings';
import { editEntries } from '../../edits';
import { gitPart, linksPart } from '../given-parts';
import { newItemMenu } from '../../tree/explorer/render-explorer';
import { linkRepo, movable, move, rename } from '../../tree/explorer';
import { act, openedProject, turnsWaiting } from '../../storage';
import { lockedWhy, rootItem } from '../../model';
import { saveAsEntry } from '../../tree/explorer/adopt-entries';
import { state } from '../../state';
import { go } from '../../../nav';
import { GIT, leaving, search } from './titlebar-git';
import { undo, undoLabels } from '../../undo';
import { PANELS, isShown, panelIds, resetLayout, show, toggle } from '../docks';
import { next } from '../../documents/views';
import { toggleAnimated } from '../../canvases/canvas';
import { fullScreen, isFullScreen } from '../../app/browser';
import { openDoc, pick } from '../../open';
import {
  canFix,
  canNavigate,
  canNavigateBack,
  canRename,
  contextActionsAtCursor,
  navigate,
  navigateBack,
  renameAtCursor,
} from '../../tools/code-help';
import { goingEntries } from '../../tools/compare/merge';
import { personal } from '../../../../../storage';
import { $, draw } from '../../../dom';
import { editorTabsEntries, oneGroup } from '../../documents/splits';
import { openSwitcher } from '../../documents/switcher';
import { sharing } from '../../sharing';
import { pagePortal } from '../portal';
import { PAGES } from '../../dialogs/layered/setting';
import { openAbout } from '../../app/about';
import { withApp } from '../../app/app';
import { h } from 'preact';
import { BranchLabel } from '../titlebar.tsx';
import { SyncCount } from '../../../tool/kit/together/sync-count.tsx';

/* the settings as a menu has them, under the name it gives them */
export const settings = (label: string): MenuEntry => ({
  label,
  get shortcut() {
    return KEYS.settings;
  },
  action: () => {
    openSettings();
  },
});

/* the commands for what is selected in the document that shows, where it takes them: under a line of their own, and
   nothing where it takes none */
const selectionEdits = (): MenuEntry[] => {
  const entries = editEntries(['cut', 'copy', 'paste', 'duplicate', 'selectAll']);
  return entries.length ? ['-', ...entries] : [];
};

/* what linking items of several documents adds to the Edit menu, where the page was given the part that links them
   (ide-links) */
const linking = (): MenuEntry[] => linksPart()?.editEntries() ?? [];

/* the menus of the title bar, made when one is opened, so each shows what is true then */
const menus = (): Record<string, MenuEntry[]> => ({
  File: [
    {
      label: 'New Item',
      shortcut: KEYS.newItem,
      action: () => {
        menu(newItemMenu(), 220, 60);
      },
    },
    { label: 'Open Project' },
    {
      label: 'Link Repository',
      action: () => {
        linkRepo(openedProject().solution.suggestedLink.parent ?? rootItem());
      },
    },
    /* what is selected in the Explorer, saved to the computer, where the page runs in a browser */
    ...saveAsEntry(state.selected),
    '-',
    settings('Settings'),
    '-',
    {
      label: 'Close Project',
      action: () => {
        go('projects');
      },
    },
    ...leaving(),
  ],
  Edit: [
    {
      label: 'Undo',
      shortcut: KEYS.undo,
      disabled: undoLabels().undo || turnsWaiting() ? null : 'Nothing to undo',
      action: () => {
        undo();
      },
    },
    {
      label: 'Redo',
      shortcut: KEYS.redo,
      disabled: undoLabels().redo ? null : 'Nothing to redo',
      action: () => {
        undo(true);
      },
    },
    ...selectionEdits(),
    '-',
    {
      label: 'Rename',
      shortcut: KEYS.rename,
      action: () => {
        if (!state.selected.pseudo && !lockedWhy(state.selected)) {
          rename(state.selected);
        }
      },
    },
    {
      label: 'Move',
      shortcut: KEYS.move,
      action: () => {
        if (movable(state.selected)) {
          void move(state.selected);
        }
      },
    },
    { label: 'Find in Items', shortcut: KEYS.find, action: search },
    ...linking(),
  ],
  View: [
    { heading: 'Tool windows' },
    ...panelIds().map(id => ({
      label: PANELS[id][0],
      get checked() {
        return isShown(id);
      },
      action: () => {
        toggle(id);
      },
    })),
    '-',
    { label: 'Next View of the Document', shortcut: KEYS.flip, action: next },
    {
      label: 'Animate Moving Between Levels',
      get checked() {
        return state.animated;
      },
      action: toggleAnimated,
    },
    { label: 'Restore Default Layout', action: resetLayout },
    '-',
    {
      label: 'Full Screen',
      shortcut: KEYS.fullScreen,
      get checked() {
        return isFullScreen();
      },
      action: fullScreen,
    },
  ],
  Navigate: [
    { label: 'Search Everywhere', shortcut: KEYS.search, action: search },
    { label: 'Go to Item by ID' },
    {
      label: 'Switcher',
      shortcut: KEYS.switcher,
      action: () => {
        openSwitcher();
      },
    },
    {
      label: 'Select Open Document in Explorer',
      action: () => {
        pick(state.document);
      },
    },
    {
      label: 'Up One Level',
      action: () => {
        if (state.document.parent) {
          openDoc(state.document.parent);
        }
      },
    },
    '-',
    /* of the name at the cursor of the text that is typed in, where its language service offers it (tools/code-help.ts) */
    {
      label: 'Go to Definition',
      shortcut: KEYS.definition,
      disabled: !canNavigate('definition'),
      action: () => {
        navigate('definition');
      },
    },
    {
      label: 'Find Usages',
      shortcut: KEYS.usages,
      disabled: !canNavigate('uses'),
      action: () => {
        navigate('uses');
      },
    },
    { label: 'Rename in Code', shortcut: KEYS.renameName, disabled: !canRename(), action: renameAtCursor },
    {
      label: 'Show Context Actions',
      shortcut: KEYS.contextActions,
      disabled: !canFix(),
      action: contextActionsAtCursor,
    },
    { label: 'Back', shortcut: KEYS.navigateBack, disabled: !canNavigateBack(), action: navigateBack },
  ],
  Tools: [
    {
      label: 'Validate Solution',
      action: () => {
        show('problems');
        void act(openedProject().status.validate());
      },
    },
    { label: 'Run Test Suites', action: () => void act(openedProject().status.runTestSuites()) },
    { label: 'Generate Documentation' },
  ],
  Git: [
    ...goingEntries(),
    GIT.commit,
    GIT.push,
    GIT.update,
    GIT.fetch,
    { label: 'Manage Remotes', action: () => gitPart()?.manageRemotes('') },
    { label: 'Forget Credentials', action: () => void act(openedProject().git.forgetCredentials()) },
    {
      label: 'Update Method',
      submenu: [
        {
          label: 'Ask Every Time',
          checked: !personal.get().update,
          action: () => {
            personal.set({ update: undefined });
          },
        },
        {
          label: 'Merge',
          checked: personal.get().update === 'merge',
          action: () => {
            personal.set({ update: 'merge' });
          },
        },
        {
          label: 'Rebase',
          checked: personal.get().update === 'rebase',
          action: () => {
            personal.set({ update: 'rebase' });
          },
        },
        '-',
        { label: 'Update Project With', action: () => gitPart()?.askUpdate() },
      ],
    },
    {
      label: 'On a Rejected Push',
      submenu: [
        {
          label: 'Ask Every Time',
          checked: !personal.get().pushRejected,
          action: () => {
            personal.set({ pushRejected: undefined });
          },
        },
        {
          label: 'Merge and Push Again',
          checked: personal.get().pushRejected === 'merge',
          action: () => {
            personal.set({ pushRejected: 'merge' });
          },
        },
        {
          label: 'Rebase and Push Again',
          checked: personal.get().pushRejected === 'rebase',
          action: () => {
            personal.set({ pushRejected: 'rebase' });
          },
        },
      ],
    },
    '-',
    {
      label: 'Branches',
      action: () => {
        $('#w-branch').click();
      },
    },
    { label: 'New Branch', action: () => gitPart()?.newBranch() },
    {
      label: 'Show Git Log',
      action: () => {
        show('git');
      },
    },
  ],
  Window: [
    { label: 'Restore Default Layout', action: resetLayout },
    {
      label: 'Close All Tabs',
      action: () => {
        oneGroup();
        state.tabs = [];
        sharing().stopAll();
        openDoc(rootItem());
      },
    },
    !pagePortal().guest && { label: 'Editor Tabs', submenu: editorTabsEntries() },
  ],
  Help: [
    {
      label: 'Getting Started',
      action: () => window.open('https://plicea.net/docs/getting-started/', '_blank', 'noopener'),
    },
    {
      label: 'Keyboard Shortcuts',
      action: () => {
        openSettings(PAGES.keymap);
      },
    },
    { label: 'About Plicea', action: openAbout },
  ],
});
/* the menus this page has, in their order: the shell's, or what the page makes of them (portal.ts), with the desktop
   app's commands where it runs in the app (app.ts) */
/* the menus of the shell, without Git where no tool holds git's window (page-parts.ts) */
const ofTools = (): Record<string, MenuEntry[]> => {
  const all = menus();
  if (!gitPart()) {
    delete all.Git;
  }
  return all;
};
export const shownMenus = (): Record<string, MenuEntry[]> => withApp(pagePortal().menus?.(ofTools()) ?? ofTools());

/* draws what the title bar says of git: the branch, and how many commits it is behind and ahead */
export function renderTitle(): void {
  const { branch, behind, ahead, operation } = openedProject().git;
  draw($('#w-branch'), h(BranchLabel, { branch, operation }));
  draw($('#w-pull'), h(SyncCount, { way: 'behind', count: behind }));
  draw($('#w-push'), h(SyncCount, { way: 'ahead', count: ahead }));
}
