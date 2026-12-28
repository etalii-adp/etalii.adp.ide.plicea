/* The administration portal (spec 101). By what the storage says of the program it shows the set-up, the choice of a
   data folder alone, the sign-in of the administrator, or, signed in, the data folder in the shell the IDE page is
   drawn by: the same layout, tool windows and parts, with the tools of this portal (portal.ts). The administrator's
   name and password are set here, with the start code of the program, before anything of a user is shown. */
import '../given/symbols';
import '../portal/tools-given';
import { givePageTools } from '../portal/page-tools-given';
import { ADMIN_TOOLS, BASE_TOOLS } from '../../loader/client/page-tools';
import { highlight } from '../../../tools/base/library-designers/0.0.1/code/highlight';
import { h, type ComponentChild } from 'preact';
import { $, $$, elementOf } from '../portal/dom';
import { pageReady } from '../portal/nav';
import { startStored } from '../portal/dialogs/away';
import { startPage } from '../portal/page';
import { reason } from '../portal/dialogs/reason';
import { ResetPassword } from '../portal/sign-in/forms.tsx';
import { say } from '../portal/sign-in/say';
import { connect } from '../portal/connect';
import type { MenuEntry } from '../portal/dialogs/popups';
import { ownTheBrowser } from '../portal/ide/app/browser';
import { inApp } from '../portal/ide/app/app';
import { PAGES } from '../portal/ide/dialogs/layered/setting';
import { toolHost } from '../portal/ide/tool-host';
import { says } from '../portal/ide/window/portal';
import { pageChanged } from '../portal/ide/state';
import { startShell } from '../portal/ide/window/shell';
import { pageStorage } from '../portal/ide/storage';
import {
  deleteData,
  lockOut,
  newUser,
  REPOSITORY,
  setEmail,
  unlock,
  USER,
  userEntries,
  USERS,
  usersMenu,
  WORKSPACE,
} from './actions';
import { checkGit, checkGitBefore, gitSettings, noticeAdmin } from './git';
import { FolderForm, SetUpForm, SignInForm } from './setup.tsx';
import { propertiesOf, viewsOf } from '../../loader/client/page-views';

/* the views of this portal's tools, from their packages */
const { viewOf, showsOf, keptOf, ownTextOf, textFileOf, thumbOf, menuOf } = viewsOf(ADMIN_TOOLS);

/* the entries of a menu of the shell that are of a project of the user portal, by what they are called; and the menus
   that hold nothing else */
const OF_PROJECTS = new Set([
  'New Item',
  'Open Project',
  'Link Repository',
  'Close Project',
  'Move',
  /* of an item in the Explorer: what the data folder holds is added, moved and deleted by the actions of this portal */
  'New',
  'Show in Canvas',
  'Delete',
  'Change Icon',
]);
const NO_MENU = new Set(['Tools']);
/* a menu without them, and without a line that is left at an end or beside another */
const without = (entries: MenuEntry[]): MenuEntry[] =>
  entries
    .filter(entry => !entry || entry === '-' || !('label' in entry) || !OF_PROJECTS.has(entry.label))
    .filter((entry, at, left) => entry !== '-' || (at > 0 && at < left.length - 1 && left[at - 1] !== '-'));

const field = (selector: string): HTMLInputElement => $<HTMLInputElement>(selector);
const refuse = (error: unknown): void => {
  say($('#su-msg'), reason(error), 'bad');
};

async function start(): Promise<void> {
  /* a sign-in that ended, here or in another window, shows the administrator's sign-in on this page: the login page
     is the user portal's, and on a port of its own this portal has none */
  let signedOut = (): void => undefined;
  startPage({
    signedOut: () => {
      signedOut();
    },
  });
  /* the shell is in the page beside the steps, and out of sight until it is mounted: hidden before the storage is
     connected, which loads its backend first, so that the IDE's header never shows over the set-up */
  $('#v-ide').hidden = true;
  /* where no program served the page, as in the online version, the storage is in the page and starts from the example data
     folder (FR-050) */
  const { admin, identity } = await connect('administration');
  /* the program opened the browser with its start code after the #, which is taken from the address at once */
  const code = /^#code=([\w-]+)$/.exec(location.hash)?.[1] ?? '';
  if (code) {
    history.replaceState(null, '', location.pathname + location.search);
  }

  const step = $('#ad-step');
  /* every step is drawn as new elements, so that what one step listened to is gone with it */
  const show = (what: ComponentChild): void => {
    step.replaceChildren(elementOf(h('div', null, what)));
  };
  const submitted = (form: string, run: () => void): void => {
    $(form).addEventListener('submit', event => {
      event.preventDefault();
      run();
    });
  };

  /* shows what the state of the program asks for */
  let showing = false;
  async function shown(): Promise<void> {
    showing = true;
    try {
      await Promise.all([admin.load(), identity.load()]);
    } finally {
      showing = false;
    }
    if (admin.state === 'set-up') {
      setUp();
    } else if (!identity.signedIn) {
      signIn();
    } else if (admin.state === 'folder') {
      folder();
    } else {
      await ready();
    }
  }
  /* told while the state is being read, the reading shows what it found */
  signedOut = () => {
    if (mounted) {
      location.reload();
    } else if (!showing) {
      void shown();
    }
  };

  function setUp(): void {
    show(h(SetUpForm, { offered: admin.offeredFolder }));
    field('#su-code').value = code;
    submitted('#setUpForm', () => {
      say($('#su-msg'), '');
      if (field('#su-pw').value !== field('#su-pw2').value) {
        say($('#su-msg'), 'The two passwords are not the same.', 'bad');
        return;
      }
      admin
        .setUp(
          field('#su-name').value,
          field('#su-pw').value,
          field('#su-code').value,
          field('#su-folder').value,
          field('#su-keep').checked,
        )
        .then(shown, refuse);
    });
    field('#su-name').focus();
    void checkGitBefore(admin, () => field('#su-code').value);
  }

  function folder(): void {
    show(h(FolderForm, { offered: admin.offeredFolder, problem: admin.folderProblem }));
    field('#su-code').value = code;
    submitted('#folderForm', () => {
      say($('#su-msg'), '');
      admin.chooseFolder(field('#su-code').value, field('#su-folder').value).then(shown, refuse);
    });
    void checkGitBefore(admin, () => field('#su-code').value);
  }

  function signIn(said = ''): void {
    show([h(SignInForm, null), h(ResetPassword, { email: false })]);
    field('#rs-code').value = code;
    const password = field('#lg-pw');
    const refused = $('#lg-err');
    say(refused, said);
    submitted('#loginForm', () => {
      identity
        .signIn('', field('#lg-email').value.trim(), password.value, field('#lg-keep').checked)
        .then(shown, (error: unknown) => {
          say(refused, reason(error), 'bad');
          password.focus();
          password.select();
        });
    });
    submitted('#resetForm', () => {
      identity.resetPassword(field('#rs-email').value.trim(), field('#rs-code').value, field('#rs-pw').value).then(
        () => {
          signIn('Your new password is set. Sign in with it.');
        },
        (error: unknown) => {
          say($('#rs-msg'), reason(error), 'bad');
        },
      );
    });
    /* the sign-in and the new password are steps of one panel, as on the login page */
    for (const button of $$<HTMLButtonElement>('[data-step]', step)) {
      button.addEventListener('click', () => {
        for (const part of $$('.lg-step', step)) {
          part.hidden = part.id !== button.dataset.step;
        }
        $<HTMLElement>(`#${button.dataset.step} input`).focus();
      });
    }
    field('#lg-email').focus();
  }

  /* Signed in and set up: the shell takes the place of the steps, once. What it shows stays as it is while the
     administrator is signed in; a sign-in that ended loads the page again, which shows the sign-in. */
  let mounted = false;
  async function ready(): Promise<void> {
    if (mounted) {
      return;
    }
    mounted = true;
    says({
      single: true,
      inPage: 'administration',
      /* no Agent: nothing here is asked of one */
      panels: ['explorer', 'commit', 'properties', 'toolbox', 'problems', 'git'],
      canvas: false,
      views: { viewOf, showsOf, keptOf, ownTextOf, textFileOf, thumbOf },
      properties: propertiesOf(ADMIN_TOOLS),
      languages: [],
      highlight,
      reads: {},
      /* the data folder is a repository: git storage's windows show it */
      parts: BASE_TOOLS.parts,
      /* the portal's store as its tools ask it, each call made of the store itself, and what an administrator does to
         an account (contract.ts, HostAdministration) */
      administration: {
        lockOut,
        unlock,
        setEmail,
        get users() {
          return pageStorage().admin.users;
        },
        get sizes() {
          return pageStorage().admin.sizes;
        },
        loadUsers: () => pageStorage().admin.loadUsers(),
        loadSizes: () => pageStorage().admin.loadSizes(),
        calculateSize: id => pageStorage().admin.calculateSize(id),
        stopSize: id => pageStorage().admin.stopSize(id),
        repository: id => pageStorage().admin.repository(id),
      },
      menus: menus => {
        /* the user portal asks for the start code where an account is made: it goes along as it came */
        const userPortal: MenuEntry = {
          label: 'Open User Portal',
          action: () => {
            location.assign(admin.userPortal + 'login/' + (code ? `#code=${code}` : ''));
          },
        };
        const kept = Object.entries(menus)
          .filter(([name]) => !NO_MENU.has(name))
          .map(([name, entries]): [string, MenuEntry[]] => [
            name,
            name === 'File' ? [userPortal, '-', ...without(entries)] : without(entries),
          ]);
        /* what is done with a user, before the menu of git */
        const git = kept.findIndex(([name]) => name === 'Git');
        kept.splice(git < 0 ? kept.length : git, 0, ['Users', usersMenu()]);
        return Object.fromEntries(kept);
      },
      itemMenu: (item, menu) => {
        if (item.pseudo) {
          return menu;
        }
        const own: MenuEntry[] =
          item.kind === USER
            ? userEntries(item)
            : item.kind === USERS
              ? [{ label: 'New User', icon: 'plus', action: newUser }]
              : item.kind === WORKSPACE || item.kind === REPOSITORY
                ? [
                    ...menuOf(item.kind)(item, toolHost),
                    '-',
                    {
                      label: 'Delete',
                      action: () => {
                        deleteData(item);
                      },
                    },
                  ]
                : [];
        return [...own, own.length ? '-' : null, ...without(menu)];
      },
      signedOut: () => {
        location.reload();
      },
      /* the host instance alone, which the administrator sets for every person of the user portal; the tools, the
         workspace, the project and a person's own are the people's of the user portal; and the git the program runs
         for all of them */
      settings: {
        pages: [
          PAGES.appearance,
          PAGES.keymap,
          PAGES.canvas,
          PAGES.agent,
          PAGES.git,
          ...(inApp() ? [PAGES.updates] : []),
        ],
        levels: ['host'],
        sections: () => [gitSettings()],
      },
      /* where git cannot be run, the administrator is offered what sets it right */
      gitMissing: why => {
        noticeAdmin(why);
      },
    });
    ownTheBrowser();
    /* the tools, as their packages say there are, with the views of this portal's own */
    await givePageTools();
    await ADMIN_TOOLS.viewsReady();
    /* the parts measure where they are drawn, so the shell is in sight while it is mounted */
    $('#v-admin').hidden = true;
    $('#v-ide').hidden = false;
    if (!(await startShell())) {
      throw new Error('The data folder cannot be opened.');
    }
    /* what the program knows of the users and of the sizes is read with the page, and kept as it is told */
    await Promise.all([pageStorage().admin.loadUsers(), pageStorage().admin.loadSizes()]);
    pageChanged();
    /* where the data is, on the widget that names what is open */
    $('#w-proj').title = admin.dataFolder;
    /* the administrator is told at once where the program has no git it can run */
    void checkGit();
  }

  await shown();
  pageReady();
}

startStored(start);
