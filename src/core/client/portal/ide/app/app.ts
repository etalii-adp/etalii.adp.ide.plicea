/* What the desktop app adds to the menus of the title bar, where the page runs in it and nowhere else: what the app
   alone can do (open a folder, restart the program, the start code, quit), each where a menu of the shell has the
   like of it. The app gives the page pliceaApp (src/desktop/preload.cjs) and does each command itself (src/desktop/main.mjs);
   in a browser there is none, and the menus are the shell's. */
import type { MenuEntry } from '../../dialogs/popups';
import { pagePortal } from '../window/portal';

/* the commands of the app, by the names src/desktop/main.mjs knows them by */
type Command =
  | 'openFolder'
  | 'restart'
  | 'adminPortal'
  | 'openInBrowser'
  | 'startCode'
  | 'output'
  | 'developerTools'
  | 'reload'
  | 'source'
  | 'quit'
  | 'checkUpdates'
  | 'installUpdate'
  | 'whatsNew';

/* what the app knows of a newer version of Plicea (src/desktop/updates.mjs) */
export interface UpdateState {
  state: 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'failed';
  current: string;
  version?: string | undefined;
  url?: string;
  preview?: boolean;
  installs?: boolean;
  percent?: number;
  reason?: string;
  failed?: string;
}

interface PliceaApp {
  run: (command: Command) => void;
  platform: string;
  update: () => Promise<UpdateState | undefined>;
  onUpdate: (told: (state: UpdateState) => void) => void;
  updateEvery: (minutes: number) => void;
  /* why a file or folder was not shown in the file manager or opened, or nothing (src/desktop/main.mjs) */
  reveal: (path: string) => Promise<string>;
  openPath: (path: string) => Promise<string>;
}

export const app = (): PliceaApp | undefined => (window as { pliceaApp?: PliceaApp }).pliceaApp;

/* whether the person asked to look for a newer version, so that what is found, or that nothing is, is said once */
let asked = false;
export const askedForUpdates = (): boolean => {
  const was = asked;
  asked = false;
  return was;
};
export const checkForUpdates = (): void => {
  asked = true;
  app()?.run('checkUpdates');
};

/* whether the page runs in the desktop app */
export const inApp = (): boolean => !!app();

const command = (label: string, name: Command, icon: string): MenuEntry => ({
  label,
  icon,
  action: () => app()?.run(name),
});

/* What the computer's file manager is called, as an IDE names it in Open In: Explorer on Windows, Finder on a Mac, and
   File Manager elsewhere. */
const fileManager = (platform: string): string =>
  platform === 'win32' ? 'Explorer' : platform === 'darwin' ? 'Finder' : 'File Manager';

/* Open In of an item, or of a file or folder of the File System view, where the page runs in the desktop app and
   nowhere else (Peter, 2026-12-15): the file manager with it selected, and the program the computer opens it with, as IntelliJ has
   them. What the app answers it did not do is said in the Problems. */
export function openIn(path: string, failed: (why: string) => void): MenuEntry[] {
  const own = app();
  if (!own) {
    return [];
  }
  const said = (answer: Promise<string>): void =>
    void answer.then(
      why => {
        if (why) {
          failed(why);
        }
      },
      (error: unknown) => {
        failed(error instanceof Error ? error.message : String(error));
      },
    );
  return [
    {
      label: 'Open In',
      icon: 'folder',
      submenu: [
        {
          label: fileManager(own.platform),
          action: () => {
            said(own.reveal(path));
          },
        },
        {
          label: 'Open in Associated Application',
          action: () => {
            said(own.openPath(path));
          },
        },
      ],
    },
  ];
}

/* the menus with the app's commands in them, where the page runs in the app */
export function withApp(menus: Record<string, MenuEntry[]>): Record<string, MenuEntry[]> {
  const own = app();
  if (!own) {
    return menus;
  }
  const mac = own.platform === 'darwin';
  const at = (name: string): MenuEntry[] => menus[name] ?? (menus[name] = []);
  /* File: the folder next to the project, the portals and the browser next to Close Project, Quit at the end; the
     administration portal has Open User Portal of its own */
  const file = at('File');
  const project = file.findIndex(
    entry => !!entry && typeof entry === 'object' && 'label' in entry && entry.label.startsWith('Open Project'),
  );
  file.splice(
    project < 0 ? 0 : project + 1,
    0,
    command('Open Folder', 'openFolder', 'folder'),
    command('Restart Program', 'restart', 'play'),
  );
  file.push(
    '-',
    ...(pagePortal().administration ? [] : [command('Open Administration Portal', 'adminPortal', 'shield')]),
    command('Open in Browser', 'openInBrowser', 'globe'),
    '-',
    command(mac ? 'Quit Plicea' : 'Exit', 'quit', 'x'),
  );
  /* View: what a browser has and the app has no bar for */
  at('View').push('-', command('Reload Page', 'reload', 'fetch'), command('Developer Tools', 'developerTools', 'code'));
  /* Help: Check for Updates right above About, as an IDE has it; what the program said when it started at the top */
  const help = at('Help');
  const about = help.findIndex(
    entry => !!entry && typeof entry === 'object' && 'label' in entry && entry.label.startsWith('About '),
  );
  help.splice(about < 0 ? help.length : about, 0, {
    label: 'Check for Updates',
    icon: 'update',
    action: checkForUpdates,
  });
  at('Help').unshift(
    command('Start Code and Addresses', 'startCode', 'lock'),
    command('Program Output', 'output', 'server'),
    '-',
  );
  at('Help').push('-', command('Source and Issues', 'source', 'branch'));
  return menus;
}
