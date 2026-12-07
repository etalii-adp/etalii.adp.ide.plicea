/* The title bar (menus, project and branch widgets, update and push, run, settings) and the status bar. */
import { h } from 'preact';
import { $, draw } from '../dom';
import { hostings } from '../collaborate/hosted';
import { ico } from '../icons.tsx';
import { go } from '../nav';
import { dialog, menu, menuAt, toast, type MenuEntry } from '../popups';
import { setTheme, setVar } from '../prefs';
import { personal, visit, visitsClone } from '../../../storage';
import { PAGES } from './layered';
import { openSettings } from './settings';
import { fullScreen, isFullScreen } from './browser';
import { toggleAnimated } from './canvas';
import { PANELS, panelIds, resetLayout, show, toggle } from './docks';
import { linkRepo, movable, move, newItemMenu, rename } from './explorer';
import { askNewBranch, openBranches } from './branches';
import { askCommit, rollbackSelected } from './commit';
import { editEntries, editKey } from './edits';
import { askPush, askUpdate, updateProject } from './git';
import { KEYS, pressed } from './keys';
import { KINDS } from './kinds';
import { binary, crumbsOf, linkedRepos, modeOf, ofKind, path, readOfKind, lockedWhy, ROOT, tabOf } from './model';
import { levelOf, openDoc, pick } from './open';
import { portal } from './portal';
import { askManageRemotes, noRemoteWarning } from './remotes';
import { repaint, repaintEverything } from './repaint';
import { Avatar, BranchLabel, CommitCount, Menus, ProjectLabel, RunLabel, Status } from './titlebar.tsx';
import type { Item } from './types';
import { next } from './views';
import { keep, settle, state } from './state';
import { act, inTurn, project, refused, storage } from './storage';
import { saveTyped } from './tools/code';
import { goingEntries } from './tools/merge';

const search = (): void => {
  show('explorer');
  $('#ex-q').focus();
};
/* what the Git commands answer shows where the branch does: the log, the title bar and the status bar */
const git = (command: Promise<{ message: string }>): void => {
  void act(command).then(done => {
    if (done) repaint('git', 'title', 'status');
  });
};
const fetched = (): void => git(project.git.fetch());
/* takes the last change back, or does it again; what was selected or open and is gone gives way to what is there. A
   text that was typed in and not saved yet is saved first, so that it is the last change, and it has its turn after
   the edits that are on their way, which are the changes before it. */
/* the collaboration whose steps Undo takes back in a document: of a shared document, but not of the canvas of a shared
   area or group, whose changes are the project's */
const sharedSteps = (item: Item | null) => (item && !item.children ? hostings.of(item) : undefined);
const undo = (again = false): void => {
  /* while a shared document shows, the host's own steps in it are taken back by its collaboration (spec 102) */
  const sharing = sharedSteps(state.document);
  if (sharing) {
    void sharing.collaboration.hostUndo(again, state.document?.id).then(why => {
      if (why) toast(why);
      repaintEverything();
    });
    return;
  }
  void saveTyped()
    .then(() => inTurn(() => act(again ? project.history.redo() : project.history.undo())))
    .then(done => {
      if (done) {
        settle();
        repaintEverything();
      }
    });
};
/* what Undo and Redo take back and make again: in a shared document the host's own steps there, otherwise the
   project's */
const undoLabels = (): { undo: string; redo: string } =>
  sharedSteps(state.document)?.collaboration.hostLabels(state.document?.id) ?? {
    undo: project.history.undoLabel,
    redo: project.history.redoLabel,
  };
const signOut = (): void => {
  void hostings.stopAll();
  /* a page with a sign-in of its own shows that one; the others go to the login page */
  if (portal.signedOut) return void storage.identity.signOut().then(portal.signedOut, portal.signedOut);
  void storage.identity.signOut().catch(() => undefined);
  go('login');
};
/* "Start Over…" of the showcase on a clone (etalii.adp spec 105, FR-021): asks first, since what the visitor did is gone
   after it, then opens the published version afresh */
const startOver = (): void =>
  dialog(
    'Start Over',
    'Everything you changed in the showcase, your commits and branches included, is removed from this browser, and the newest published version is taken again.',
    'Start Over',
    () => {
      toast('Taking the published version again…');
      void storage.startOver().then(() => location.reload());
    },
  );
/* the showcase's administration portal is signed in by the showcase itself, and has nothing to sign out of (spec 105,
   FR-023); every other page of it signs out as the program's do (amendment 1, FR-036) */
const signsOut = (): boolean => !(visitsClone() && portal.single);
/* Sign Out, and Start Over in the showcase on a clone (FR-021) */
const leaving = (): MenuEntry[] => [
  ...(storage.canStartOver ? [{ label: 'Start Over…', action: startOver }] : []),
  ...(signsOut() ? [{ label: 'Sign Out', action: signOut }] : []),
];

/* the commands of Git that more than one menu has, each written once; a menu adds an icon where it shows one */
const GIT = {
  update: {
    label: 'Update Project…',
    get shortcut() {
      return KEYS.update;
    },
    action: updateProject,
  },
  commit: {
    label: 'Commit…',
    get shortcut() {
      return KEYS.commit;
    },
    action: () => askCommit(),
  },
  push: {
    label: 'Push…',
    get shortcut() {
      return KEYS.push;
    },
    action: askPush,
  },
  fetch: { label: 'Fetch', action: fetched },
} satisfies Record<string, MenuEntry>;
/* the settings as a menu has them, under the name it gives them */
const settings = (label: string): MenuEntry => ({
  label,
  get shortcut() {
    return KEYS.settings;
  },
  action: () => openSettings(),
});

/* the commands for what is selected in the document that shows, where it takes them: under a line of their own, and
   nothing where it takes none */
const selectionEdits = (): MenuEntry[] => {
  const entries = editEntries(['cut', 'copy', 'paste', 'duplicate', 'selectAll']);
  return entries.length ? ['-', ...entries] : [];
};

/* the menus of the title bar, made when one is opened, so each shows what is true then */
const menus = (): Record<string, MenuEntry[]> => ({
  File: [
    { label: 'New Item…', shortcut: KEYS.newItem, action: () => menu(newItemMenu(), 220, 60) },
    { label: 'Open Project…' },
    { label: 'Link Repository…', action: () => linkRepo(project.solution.suggestedLink.parent ?? ROOT) },
    '-',
    settings('Settings…'),
    '-',
    { label: 'Close Project', action: () => go('projects') },
    ...leaving(),
  ],
  Edit: [
    {
      label: 'Undo',
      shortcut: KEYS.undo,
      disabled: undoLabels().undo ? null : 'Nothing to undo',
      action: () => undo(),
    },
    {
      label: 'Redo',
      shortcut: KEYS.redo,
      disabled: undoLabels().redo ? null : 'Nothing to redo',
      action: () => undo(true),
    },
    ...selectionEdits(),
    '-',
    {
      label: 'Rename…',
      shortcut: KEYS.rename,
      action: () => {
        if (!state.selected.pseudo && !lockedWhy(state.selected)) rename(state.selected);
      },
    },
    {
      label: 'Move…',
      shortcut: KEYS.move,
      action: () => {
        if (movable(state.selected)) void move(state.selected);
      },
    },
    { label: 'Find in Items…', shortcut: KEYS.find, action: search },
  ],
  View: [
    { heading: 'Tool windows' },
    ...panelIds().map(id => ({
      label: PANELS[id][0],
      get checked() {
        return state.active[state.docks[id]] === id;
      },
      action: () => toggle(id),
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
    { label: 'Go to Item by ID…' },
    { label: 'Select Open Document in Explorer', action: () => pick(state.document) },
    {
      label: 'Up One Level',
      action: () => {
        if (state.document.parent) openDoc(state.document.parent);
      },
    },
  ],
  Tools: [
    {
      label: 'Validate Solution',
      action: () => {
        show('problems');
        void act(project.status.validate());
      },
    },
    { label: 'Run Test Suites', action: () => void act(project.status.runTestSuites()) },
    { label: 'Generate Documentation' },
  ],
  Git: [
    ...goingEntries(),
    GIT.commit,
    GIT.push,
    GIT.update,
    GIT.fetch,
    { label: 'Manage Remotes…', action: () => void askManageRemotes('') },
    { label: 'Forget Credentials', action: () => void act(project.git.forgetCredentials()) },
    {
      label: 'Update Method',
      submenu: [
        {
          label: 'Ask Every Time',
          checked: !personal.get().update,
          action: () => personal.set({ update: undefined }),
        },
        { label: 'Merge', checked: personal.get().update === 'merge', action: () => personal.set({ update: 'merge' }) },
        {
          label: 'Rebase',
          checked: personal.get().update === 'rebase',
          action: () => personal.set({ update: 'rebase' }),
        },
        '-',
        { label: 'Update Project With…', action: askUpdate },
      ],
    },
    {
      label: 'On a Rejected Push',
      submenu: [
        {
          label: 'Ask Every Time',
          checked: !personal.get().pushRejected,
          action: () => personal.set({ pushRejected: undefined }),
        },
        {
          label: 'Merge and Push Again',
          checked: personal.get().pushRejected === 'merge',
          action: () => personal.set({ pushRejected: 'merge' }),
        },
        {
          label: 'Rebase and Push Again',
          checked: personal.get().pushRejected === 'rebase',
          action: () => personal.set({ pushRejected: 'rebase' }),
        },
      ],
    },
    '-',
    { label: 'Branches…', action: () => $('#w-branch').click() },
    { label: 'New Branch…', action: () => askNewBranch() },
    { label: 'Show Git Log', action: () => show('git') },
  ],
  Window: [
    { label: 'Restore Default Layout', action: resetLayout },
    {
      label: 'Close All Tabs',
      action: () => {
        state.tabs = [];
        void hostings.stopAll();
        openDoc(ROOT);
      },
    },
  ],
  Help: [
    { label: 'Getting Started' },
    { label: 'Keyboard Shortcuts' },
    { label: 'About Plicea ' + storage.catalogue.product },
  ],
});
/* the menus this page has, in their order: the shell's, or what the page makes of them (portal.ts) */
const shownMenus = (): Record<string, MenuEntry[]> => (portal.menus ? portal.menus(menus()) : menus());

/* draws what the title bar says of git: the branch, and how many commits it is behind and ahead */
export function renderTitle(): void {
  const { branch, behind, ahead, operation } = project.git;
  draw($('#w-branch'), h(BranchLabel, { branch, operation }));
  draw($('#w-pull'), h(CommitCount, { icon: 'update', colour: 'c-blue', count: behind }));
  draw($('#w-push'), h(CommitCount, { icon: 'push', colour: 'c-green', count: ahead }));
}

/* true while an answer of the storage takes long enough to say so */
let waiting = false;
/* what the status bar says of the storage, when it is not simply there */
const storageNote = (): string =>
  storage.state === 'offline'
    ? 'Storage offline'
    : storage.state === 'connecting'
      ? 'Connecting to the storage…'
      : waiting
        ? 'Waiting for the storage…'
        : storage.notice;

/* draws the status bar, for the selected item */
export function renderStatus(): void {
  const item = state.selected;
  const count = (severity: string) => project.status.problems.filter(problem => problem.severity === severity).length;
  const { branch, behind, ahead, fetched: when } = project.git;
  const note = storageNote();
  const tab = tabOf(item);
  const code = tab ? false : item.pseudo ? !item.entries && !binary(item) : KINDS[item.kind].tool === 'code';
  draw(
    $('#status'),
    h(Status, {
      trail: crumbsOf(item)
        .map(crumb => crumb.name)
        .join(' › '),
      path: tab ? '' : path(item),
      id: item.id,
      errors: count('error'),
      warnings: count('warning'),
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
      linked: linkedRepos().length,
      environments: project.status.environments.map(environment => environment.note),
      branch,
      behind,
      ahead,
      fetched: when,
      storage: note ? { text: note, offline: storage.state === 'offline' } : null,
      noRemote: noRemoteWarning(),
      defineRemote: () => void askManageRemotes(),
      toggle,
    }),
  );
}

/* what the run button starts: what a person picked, or what the project starts by itself */
const running = (): Item | null => state.runTarget ?? project.status.defaultRun;

/* fills the title bar's buttons and wires them, with the shortcut that switches between tool and canvas */
export function mountTitlebar(): void {
  const root = document.documentElement;
  const at = (event: MouseEvent): HTMLElement => event.currentTarget as HTMLElement;
  const { info } = project;
  const { user } = storage.identity;
  document.title = `${info.name} · Plicea`;
  draw(
    $('#menus'),
    h(Menus, { names: Object.keys(shownMenus()), open: (name, button) => menuAt(button, shownMenus()[name]) }),
  );
  draw($('#burger'), ico('menu'));
  $('#burger').onclick = event => {
    const all = shownMenus();
    menuAt(at(event), [
      ...Object.keys(all).map(menuName => ({ label: menuName, submenu: all[menuName] })),
      /* a page that shows one project has no other page to go to */
      ...(portal.single
        ? []
        : ([
            '-',
            { heading: 'Go to' },
            { label: 'Start', action: () => go('start') },
            { label: 'Login', action: () => go('login') },
            { label: 'Projects', action: () => go('projects') },
          ] satisfies MenuEntry[])),
    ]);
  };
  /* another project opens in this window, when it can be opened here */
  const open = (id: string): void => {
    storage.projects.open(id).then(() => {
      project.workbench.keepNow();
      visit.set('project', id);
      location.reload();
    }, refused);
  };
  draw($('#w-proj'), h(ProjectLabel, { initials: info.initials, name: info.name }));
  $('#w-proj').onclick = event =>
    !portal.single &&
    menuAt(at(event), [
      { heading: 'Open project' },
      { label: info.name, checked: true },
      { heading: 'Recent' },
      ...storage.projects.list
        .filter(project => project.id !== info.id && !project.asset)
        .slice(0, 2)
        .map(project => ({ label: project.name, action: () => open(project.id) })),
      '-',
      { label: 'All Projects…', action: () => go('projects') },
      { label: 'Close Project', action: () => go('projects') },
    ]);
  $('#w-branch').onclick = event =>
    openBranches(at(event), [
      { ...GIT.update, icon: 'update' },
      { ...GIT.commit, icon: 'commit' },
      { ...GIT.push, icon: 'push' },
      { ...GIT.fetch, icon: 'fetch' },
    ]);
  $('#w-pull').onclick = updateProject;
  $('#w-push').onclick = askPush;
  draw($('#w-fetch'), ico('fetch'));
  $('#w-fetch').onclick = fetched;

  const runButton = (): void => draw($('#w-run'), h(RunLabel, { name: running()?.name ?? 'Nothing to run' }));
  /* what can be started: the items of a kind, under the name of that kind */
  const runs = (kind: string): MenuEntry[] => {
    const items = ofKind(kind);
    return items.length
      ? [
          { heading: KINDS[kind].label + 's' },
          ...items.map(item => ({
            label: item.name,
            checked: running() === item,
            action: () => {
              state.runTarget = item;
              runButton();
              keep();
            },
          })),
        ]
      : [];
  };
  /* a page that shows one project, which is no solution, has nothing to run */
  if (portal.single) $('.runw').style.display = 'none';
  if (!portal.single) runButton();
  /* what can be started is anywhere in the project: it is read before the menu lists it */
  $('#w-run').onclick = async event => {
    const button = at(event);
    await readOfKind('release', 'testsuite');
    menuAt(button, [...runs('release'), ...runs('testsuite')]);
  };
  draw($('#w-go'), ico('play'));
  $('#w-go').onclick = () => {
    const item = running();
    if (item) void act(project.status.run(item, true));
  };
  draw($('#w-search'), ico('search'));
  $('#w-search').onclick = search;

  draw($('#w-gear'), ico('gear'));
  $('#w-gear').onclick = event => {
    const rect = at(event).getBoundingClientRect();
    const theme = root.dataset.theme;
    const style = getComputedStyle(root);
    const fontSize = style.getPropertyValue('--fs').trim();
    const row = style.getPropertyValue('--row').trim();
    const sizes: [string, string][] = [
      ['12px', 'Small'],
      ['13px', 'Default'],
      ['14px', 'Large'],
    ];
    const densities: [string, string][] = [
      ['22px', 'Compact'],
      ['24px', 'Default'],
      ['28px', 'Comfortable'],
    ];
    const themes: MenuEntry[] = [
      { heading: 'Theme' },
      { label: 'Dark', checked: theme === 'dark', action: () => setTheme('dark') },
      { label: 'Light', checked: theme === 'light', action: () => setTheme('light') },
      { label: 'Follow the system', checked: !theme, action: () => setTheme(null) },
    ];
    /* the shared view of a collaboration offers the theme alone (spec 102, FR-008) */
    if (portal.guest) return menu(themes, rect.right - 210, rect.bottom + 3);
    menu(
      [
        ...themes,
        { heading: 'Font size' },
        ...sizes.map(([value, label]) => ({ label, checked: fontSize === value, action: () => setVar('--fs', value) })),
        { heading: 'Density' },
        ...densities.map(([value, label]) => ({ label, checked: row === value, action: () => setVar('--row', value) })),
        '-',
        { label: 'Restore Default Layout', action: resetLayout },
        '-',
        { label: 'Appearance…', action: () => openSettings(PAGES.appearance) },
        { label: 'Keymap…', action: () => openSettings(PAGES.keymap) },
        settings('All Settings…'),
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
        { label: 'Account Settings…', icon: 'user' },
        ...(portal.single ? [] : [{ label: 'Switch Project…', action: () => go('projects') }]),
        ...(signsOut() ? ['-' as const, { label: 'Sign Out', action: signOut }] : []),
      ],
      rect.right - 230,
      rect.bottom + 3,
    );
  };

  storage.onWaiting(on => {
    waiting = on;
    renderStatus();
  });
  storage.onState(renderStatus);
  storage.onNotice(renderStatus);

  /* Alt+C shows the open item in the next of its ways; Ctrl+Z and Ctrl+Y take a change back and do it again, except in a text
     field, where they belong to the typing. The keys of the commands for what is selected in the document that shows
     are that document's while the keys are pressed in it, where it takes them */
  addEventListener('keydown', event => {
    const target = event.target;
    const typing =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLElement && target.isContentEditable);
    const redo = pressed(event, KEYS.redo);
    if (pressed(event, KEYS.flip)) {
      event.preventDefault();
      next();
    } else if (!event.altKey && !typing && target instanceof Element && target.closest('#doc') && editKey(event)) {
      event.preventDefault();
    } else if (pressed(event, KEYS.push)) {
      /* before the key of the commit, which it is with one key more held down */
      event.preventDefault();
      askPush();
    } else if (pressed(event, KEYS.commit)) {
      event.preventDefault();
      askCommit();
    } else if (pressed(event, KEYS.rollback)) {
      event.preventDefault();
      rollbackSelected();
    } else if (!portal.guest && pressed(event, KEYS.settings)) {
      event.preventDefault();
      openSettings();
    } else if (pressed(event, KEYS.update)) {
      event.preventDefault();
      updateProject();
    } else if (!event.altKey && !typing && (redo || pressed(event, KEYS.undo))) {
      event.preventDefault();
      undo(redo || event.shiftKey);
    }
  });
}
