/* The title bar (menus, project and branch widgets, update and push, run, settings) and the status bar. */
import { ignored } from '../../../log';
import { h } from 'preact';
import { $, $maybe, draw } from '../dom';
import { sharing } from './sharing';
import { ico } from '../symbols';
import { go } from '../nav';
import { dialog, menu, menuAt, toast, type MenuEntry } from '../popups';
import { setTheme, setVar } from '../prefs';
import { personal, visit } from '../../../storage';
import { visitsClone } from '../connect';
import { PAGES } from './layered';
import { openSettings } from './settings';
import { fullScreen, isFullScreen } from './browser';
import { toggleAnimated } from './canvas';
import { isShown, PANELS, panelIds, resetLayout, show, toggle } from './docks';
import { linkRepo, movable, move, newItemMenu, rename, saveAsEntry } from './explorer';
import { EDITS, editEntries } from './edits';
import { KEYS, keyScope, listenKeys } from '../keys';
import { KINDS } from './kinds';
import { binary, crumbsOf, linkedRepos, modeOf, path, pathIn, lockedWhy, rootItem, tabOf } from './model';
import { levelOf, openDoc, pick } from './open';
import { pagePortal } from './portal';
import { gitPart, languagePart, linksPart } from './given-parts';
import { openAbout } from './about';
import { withApp } from './app';
import { followUpdates } from './app-updates';
import { Avatar, BranchLabel, Menus, ProjectLabel, Status } from './titlebar.tsx';
import { openRuns, runChosen, showRuns, stopChosen } from './runs';
/* what the update and push buttons say, as the Git tool window says it too */
import { SyncCount } from '../tool/shared/sync-count.tsx';
import { next, viewOf } from './views';
import { undo, undoLabels } from './undo';
import { problemsPart } from './given-parts';
import { own, state } from './state';
import { act, openedProject, refused, pageStorage, turnsWaiting } from './storage';
import { goingEntries } from './tools/merge';
import {
  canFix,
  canNavigate,
  canNavigateBack,
  canRename,
  contextActionsAtCursor,
  navigate,
  navigateBack,
  renameAtCursor,
} from './tools/code-help';
import { editorTabsEntries, oneGroup } from './splits';

/* what this module keeps for itself and draws from; the part that draws it reads it */
const mine = own();

const search = (): void => {
  show('explorer');
  $('#ex-q').focus();
};
/* what the Git commands answer shows where the branch does, the log, the title bar and the status bar, as git's
   store tells them */
const git = (command: Promise<{ message: string }>): void => {
  void act(command);
};
const fetched = (): void => {
  git(openedProject().git.fetch());
};
const signOut = (): void => {
  sharing().stopAll();
  /* a page with a sign-in of its own shows that one; the others go to the login page */
  if (pagePortal().signedOut) {
    return void pageStorage().identity.signOut().then(pagePortal().signedOut, pagePortal().signedOut);
  }
  /* the login page shows once the sign-in ended, so that it does not load with the old token and lead on again */
  void pageStorage()
    .identity.signOut()
    .catch(ignored('client/common/ide/titlebar'))
    .finally(() => {
      go('login');
    });
};
/* "Start Over" of the online version on a clone (etalii.adp spec 105, FR-021): asks first, since what the visitor did is gone
   after it, then opens the published version afresh */
const startOver = (): void => {
  dialog(
    'Start Over',
    'Everything you changed in the online version, your commits and branches included, is removed from this browser, and the newest published version is taken again.',
    'Start Over',
    () => {
      toast('Taking the published version again…');
      void pageStorage()
        .startOver()
        .then(() => {
          location.reload();
        });
    },
  );
};
/* the online version's administration portal is signed in by the online version itself, and has nothing to sign out of (spec 105,
   FR-023); every other page of it signs out as the program's do (amendment 1, FR-036) */
const signsOut = (): boolean => !(visitsClone() && pagePortal().single);
/* Sign Out, and Start Over in the online version on a clone (FR-021) */
const leaving = (): MenuEntry[] => [
  ...(pageStorage().canStartOver ? [{ label: 'Start Over', action: startOver }] : []),
  ...(signsOut() ? [{ label: 'Sign Out', action: signOut }] : []),
];

/* the commands of Git that more than one menu has, each written once; a menu adds an icon where it shows one */
const GIT = {
  update: {
    label: 'Update Project',
    get shortcut() {
      return KEYS.update;
    },
    action: () => gitPart()?.update(),
  },
  commit: {
    label: 'Commit',
    get shortcut() {
      return KEYS.commit;
    },
    action: () => gitPart()?.commit(),
  },
  push: {
    label: 'Push',
    get shortcut() {
      return KEYS.push;
    },
    action: () => gitPart()?.push(),
  },
  fetch: { label: 'Fetch', action: fetched },
} satisfies Record<string, MenuEntry>;
/* the settings as a menu has them, under the name it gives them */
const settings = (label: string): MenuEntry => ({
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
const shownMenus = (): Record<string, MenuEntry[]> => withApp(pagePortal().menus?.(ofTools()) ?? ofTools());

/* draws what the title bar says of git: the branch, and how many commits it is behind and ahead */
export function renderTitle(): void {
  const { branch, behind, ahead, operation } = openedProject().git;
  draw($('#w-branch'), h(BranchLabel, { branch, operation }));
  draw($('#w-pull'), h(SyncCount, { way: 'behind', count: behind }));
  draw($('#w-push'), h(SyncCount, { way: 'ahead', count: ahead }));
}

/* true while an answer of the storage takes long enough to say so */
let waiting = false;
/* what the status bar says of the storage, when it is not simply there */
const storageNote = (): string =>
  pageStorage().state === 'offline'
    ? 'Storage offline'
    : pageStorage().state === 'connecting'
      ? 'Connecting to the storage…'
      : waiting
        ? 'Waiting for the storage…'
        : pageStorage().notice;

/* the errors the status bar counted when it was drawn last, and how many times they grew in number since the page
   started: each time, the button that opens the Problems draws the eye again */
let errorsBefore = -1;
let risen = 0;

/* draws the status bar, for the selected item */
export function renderStatus(): void {
  mine.read();
  const item = state.selected;
  const count = (severity: string) =>
    problemsPart()
      .now()
      .filter(problem => problem.severity === severity).length;
  const errors = count('error');
  if (errors > errorsBefore && errorsBefore >= 0) {
    risen++;
  }
  errorsBefore = errors;
  const { branch, behind, ahead, fetched: when } = openedProject().git;
  const note = storageNote();
  const tab = tabOf(item);
  const code = tab ? false : item.pseudo ? !item.entries && !binary(item) : KINDS[item.kind].tool === 'code';
  /* the language of a file whose text shows: one of a tool of text, or one another tool shows as its text now */
  const asText = code || (!tab && !item.pseudo && viewOf(item) === 'text');
  const language = (asText && !tab && languagePart()?.status(pathIn(item))) || null;
  draw(
    $('#status'),
    h(Status, {
      trail: crumbsOf(item)
        .map(crumb => crumb.name)
        .join(' › '),
      path: tab ? '' : path(item),
      id: item.id,
      errors,
      warnings: count('warning'),
      risen,
      view: item.entries
        ? 'Folder'
        : tab
          ? tab
          : item.pseudo
            ? 'File'
            : modeOf(levelOf(item)) === 'files'
              ? 'File System'
              : 'Logical Structure',
      code,
      language: language && {
        text: language.text,
        title: language.title,
        open: (button: HTMLElement) => {
          menuAt(button, language.menu());
        },
      },
      linked: linkedRepos().length,
      environments: openedProject().status.environments.map(environment => environment.note),
      git: !!gitPart(),
      branch,
      behind,
      ahead,
      fetched: when,
      storage: note ? { text: note, offline: pageStorage().state === 'offline' } : null,
      noRemote: gitPart()?.noRemote() ?? '',
      defineRemote: () => gitPart()?.manageRemotes(),
      toggle,
    }),
  );
}

/* What of the title bar follows the tools the page has, drawn when they change (shell.ts): the menus, and the branch,
   Update Project, Push and Fetch, which are git's: without a tool that holds git's window they are not there. */
export function showOfTools(): void {
  draw(
    $('#menus'),
    h(Menus, {
      names: Object.keys(shownMenus()),
      open: (name, button) => {
        menuAt(button, shownMenus()[name]);
      },
    }),
  );
  for (const id of ['#w-branch', '#w-pull', '#w-push', '#w-fetch']) {
    $(id).hidden = !gitPart();
  }
}

/* fills the title bar's buttons and wires them, with the shortcut that switches between tool and canvas */
export function mountTitlebar(): void {
  const root = document.documentElement;
  const at = (event: MouseEvent): HTMLElement => event.currentTarget as HTMLElement;
  const { info } = openedProject();
  const { user } = pageStorage().identity;
  document.title = `${info.name} · Plicea`;
  showOfTools();
  draw($('#burger'), ico('menu'));
  followUpdates(() => {
    openSettings(PAGES.updates);
  });
  $('#burger').onclick = event => {
    const all = shownMenus();
    menuAt(at(event), [
      ...Object.keys(all).map(menuName => ({ label: menuName, submenu: all[menuName] })),
      /* a page that shows one project has no other page to go to */
      ...(pagePortal().single
        ? []
        : ([
            '-',
            { heading: 'Go to' },
            {
              label: 'Start',
              action: () => {
                go('start');
              },
            },
            {
              label: 'Login',
              action: () => {
                go('login');
              },
            },
            {
              label: 'Projects',
              action: () => {
                go('projects');
              },
            },
          ] satisfies MenuEntry[])),
    ]);
  };
  /* another project opens in this window, when it can be opened here */
  const open = (id: string): void => {
    pageStorage()
      .projects.open(id)
      .then(() => {
        openedProject().workbench.keepNow();
        visit.set('project', id);
        location.reload();
      }, refused);
  };
  draw($('#w-proj'), h(ProjectLabel, { initials: info.initials, name: info.name }));
  $('#w-proj').onclick = event =>
    !pagePortal().single &&
    menuAt(at(event), [
      { heading: 'Open project' },
      { label: info.name, checked: true },
      { heading: 'Recent' },
      ...pageStorage()
        .projects.list.filter(project => project.id !== info.id && !project.asset)
        .slice(0, 2)
        .map(project => ({
          label: project.name,
          icon: 'folder',
          action: () => {
            open(project.id);
          },
        })),
      '-',
      {
        label: 'All Projects',
        action: () => {
          go('projects');
        },
      },
      {
        label: 'Close Project',
        action: () => {
          go('projects');
        },
      },
    ]);
  $('#w-branch').onclick = event =>
    gitPart()?.branches(at(event), [
      { ...GIT.update, icon: 'update' },
      { ...GIT.commit, icon: 'commit' },
      { ...GIT.push, icon: 'push' },
      { ...GIT.fetch, icon: 'fetch' },
    ]);
  $('#w-pull').onclick = () => gitPart()?.update();
  $('#w-push').onclick = () => gitPart()?.push();
  draw($('#w-fetch'), ico('fetch'));
  $('#w-fetch').onclick = fetched;

  /* the run widget (runs.ts): a page that shows one project, which is no solution, has nothing to run */
  if (pagePortal().single) {
    $('.runw').style.display = 'none';
  }
  if (!pagePortal().single) {
    showRuns();
  }
  $('#w-run').onclick = event => void openRuns(at(event));
  draw($('#w-go'), ico('play'));
  $('#w-go').onclick = () => void runChosen(false);
  draw($('#w-debug'), ico('bug'));
  $('#w-debug').onclick = () => void runChosen(true);
  draw($('#w-stop'), ico('stop'));
  $('#w-stop').onclick = stopChosen;
  draw($('#w-search'), ico('search'));
  $('#w-search').onclick = search;

  draw($('#w-gear'), ico('gear'));
  $('#w-gear').onclick = event => {
    const rect = at(event).getBoundingClientRect();
    const theme = root.dataset.theme;
    const style = getComputedStyle(root);
    const fontSize = style.getPropertyValue('--fs').trim();
    const row = style.getPropertyValue('--row').trim();
    const sizes: Array<[string, string]> = [
      ['12px', 'Small'],
      ['13px', 'Default'],
      ['14px', 'Large'],
    ];
    const densities: Array<[string, string]> = [
      ['22px', 'Compact'],
      ['24px', 'Default'],
      ['28px', 'Comfortable'],
    ];
    const themes: MenuEntry[] = [
      { heading: 'Theme' },
      {
        label: 'Dark',
        checked: theme === 'dark',
        action: () => {
          setTheme('dark');
        },
      },
      {
        label: 'Light',
        checked: theme === 'light',
        action: () => {
          setTheme('light');
        },
      },
      {
        label: 'Follow the system',
        checked: !theme,
        action: () => {
          setTheme(null);
        },
      },
    ];
    /* the shared view of a collaboration offers the theme alone (spec 102, FR-008) */
    if (pagePortal().guest) {
      menu(themes, rect.right - 210, rect.bottom + 3);
      return;
    }
    menu(
      [
        ...themes,
        { heading: 'Font size' },
        ...sizes.map(([value, label]) => ({
          label,
          checked: fontSize === value,
          action: () => {
            setVar('--fs', value);
          },
        })),
        { heading: 'Density' },
        ...densities.map(([value, label]) => ({
          label,
          checked: row === value,
          action: () => {
            setVar('--row', value);
          },
        })),
        '-',
        { label: 'Restore Default Layout', action: resetLayout },
        '-',
        {
          label: 'Appearance',
          action: () => {
            openSettings(PAGES.appearance);
          },
        },
        {
          label: 'Keymap',
          action: () => {
            openSettings(PAGES.keymap);
          },
        },
        settings('All Settings'),
      ],
      rect.right - 210,
      rect.bottom + 3,
    );
  };
  $('#w-user').title = user.name;
  draw($('#w-user'), h(Avatar, { initials: user.initials }));
  $('#w-user').onclick = event => {
    const rect = at(event).getBoundingClientRect();
    menu(
      [
        { heading: `${user.name} · ${user.email}` },
        { label: 'Account Settings', icon: 'user' },
        ...(pagePortal().single
          ? []
          : [
              {
                label: 'Switch Project',
                action: () => {
                  go('projects');
                },
              },
            ]),
        ...(signsOut() ? ['-' as const, { label: 'Sign Out', action: signOut }] : []),
      ],
      rect.right - 230,
      rect.bottom + 3,
    );
  };

  pageStorage().onWaiting(on => {
    waiting = on;
    mine.changed();
  });
  pageStorage().onState(mine.changed);
  pageStorage().onNotice(mine.changed);

  /* The keys answer where the focus is (keys.ts, listenKeys): the scope that has it first, then the document area with
     the commands it takes for what is selected in the document that shows (edits.ts), and then the IDE's own commands,
     those its menus show beside their keys. Rename and Move of the Edit menu are the Explorer's, whose keys it answers
     itself; Rollback is the Commit window's and the Explorer's, and answers anywhere as it did. */
  /* every group of the document area takes them, as the document area is split into groups (splits.ts) */
  keyScope({ commands: () => editEntries(EDITS.map(([command]) => command)) })($('#editors'));
  listenKeys({
    global: () => [
      /* Undo and Redo ask the history itself, which the Edit menu may not have heard of yet, as right after a change */
      {
        label: 'Undo',
        shortcut: KEYS.undo,
        action: () => {
          undo();
        },
      },
      {
        label: 'Redo',
        shortcut: KEYS.redo,
        action: () => {
          undo(true);
        },
      },
      ...Object.values(shownMenus())
        .flat()
        .filter(entry => !(entry && entry !== '-' && 'label' in entry && ['Rename', 'Move'].includes(entry.label))),
      { label: 'Rollback', shortcut: KEYS.rollback, action: () => gitPart()?.rollbackSelected() },
    ],
    open: (entries, x, y) => {
      menu(entries as MenuEntry[], x, y);
    },
    blocked: () => !!$maybe('.veil'),
    popup: () => !!$maybe('body > .menu'),
  });
}
