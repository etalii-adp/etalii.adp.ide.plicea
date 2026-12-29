/* The title bar (menus, project and branch widgets, update and push, run, settings) and the status bar. */
import { openedProject, pageStorage, refused } from '../storage';
import { $, $maybe, draw } from '../../dom';
import { h } from 'preact';
import { Avatar, Menus, ProjectLabel } from './titlebar.tsx';
import { settings, shownMenus } from './titlebar/titlebar-menus';
import { type MenuEntry, menu, menuAt } from '../../dialogs/popups';
import { gitPart } from './given-parts';
import { ico } from '../../symbols';
import { followUpdates } from '../app/app-updates';
import { openSettings } from '../dialogs/settings/open-settings';
import { PAGES } from '../dialogs/layered/setting';
import { pagePortal } from './portal';
import { go } from '../../nav';
import { visit } from '../../../../storage';
import { GIT, fetched, mine, search, signOut, signsOut } from './titlebar/titlebar-git';
import { openRuns, runChosen, showRuns, stopChosen } from '../app/runs';
import { setTheme, setVar } from '../../prefs';
import { resetLayout } from './docks';
import { keyScope, listenKeys, withShift } from '../../keys';
import { EDITS, editEntries } from '../edits';
import { KEYS } from '../../keys/default-keys';
import { undo } from '../undo';
import { openSwitcher } from '../documents/switcher';
import { present } from '../../../../platform/present';

/* true while an answer of the storage takes long enough to say so */
let waiting = false;
/* what the status bar says of the storage, when it is not simply there */
export const storageNote = (): string =>
  pageStorage().state === 'offline'
    ? 'Storage offline'
    : pageStorage().state === 'connecting'
      ? 'Connecting to the storage…'
      : waiting
        ? 'Waiting for the storage…'
        : pageStorage().notice;

/* What of the title bar follows the tools the page has, drawn when they change (shell.ts): the menus, and the branch,
   Update Project, Push and Fetch, which are git's: without a tool that holds git's window they are not there. */
export function showOfTools(): void {
  draw(
    $('#menus'),
    h(Menus, {
      names: Object.keys(shownMenus()),
      open: (name, button) => {
        menuAt(button, present(shownMenus()[name], 'shownMenus()[name]'));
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
  $('#w-proj').onclick = event => {
    if (!pagePortal().single) {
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
    }
  };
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
    global: event => [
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
      /* the Switcher stays open while the keys it was asked for with are held, so it is told of the press */
      {
        label: 'Switcher',
        shortcut: KEYS.switcher,
        action: () => {
          openSwitcher(true, event);
        },
      },
      ...Object.values(shownMenus())
        .flat()
        .filter(entry => !(entry && entry !== '-' && 'label' in entry && ['Rename', 'Move'].includes(entry.label))),
      { label: 'Rollback', shortcut: KEYS.rollback, action: () => gitPart()?.rollbackSelected() },
      /* last, so that a command that has these keys of its own goes before */
      {
        label: 'Switcher Backwards',
        shortcut: withShift(KEYS.switcher),
        action: () => {
          openSwitcher(false, event);
        },
      },
    ],
    open: (entries, x, y) => {
      menu(entries as MenuEntry[], x, y);
    },
    blocked: () => !!$maybe('.veil'),
    popup: () => !!$maybe('body > .menu'),
  });
}
