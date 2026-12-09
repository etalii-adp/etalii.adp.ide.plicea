/* What the desktop app adds to the menus of the title bar, where the page runs in it and nowhere else: what the app
   alone can do (open a folder, restart the program, the start code, quit), each where a menu of the shell has the
   like of it. The app gives the page pliceaApp (src/desktop/preload.cjs) and does each command itself (src/desktop/main.cjs);
   in a browser there is none, and the menus are the shell's. */
import type { MenuEntry } from '../popups';
import { portal } from './portal';

/* the commands of the app, by the names src/desktop/main.cjs knows them by */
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

/* what the app knows of a newer version of Plicea (src/desktop/updates.cjs) */
export interface UpdateState {
  state: 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'failed';
  current: string;
  version?: string;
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
}

export const app = (): PliceaApp | undefined => (window as unknown as { pliceaApp?: PliceaApp }).pliceaApp;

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

/* the menus with the app's commands in them, where the page runs in the app */
export function withApp(menus: Record<string, MenuEntry[]>): Record<string, MenuEntry[]> {
  const own = app();
  if (!own) return menus;
  const mac = own.platform === 'darwin';
  const at = (name: string): MenuEntry[] => menus[name] ?? (menus[name] = []);
  /* File: the folder next to the project, the portals and the browser next to Close Project, Quit at the end; the
     administration portal has Open User Portal of its own */
  const file = at('File');
  const project = file.findIndex(
    entry => !!entry && typeof entry === 'object' && 'label' in entry && /^Open Project/.test(entry.label),
  );
  file.splice(
    project < 0 ? 0 : project + 1,
    0,
    command('Open Folder', 'openFolder', 'folder'),
    command('Restart Program', 'restart', 'play'),
  );
  file.push(
    '-',
    ...(portal.administration ? [] : [command('Open Administration Portal', 'adminPortal', 'shield')]),
    command('Open in Browser', 'openInBrowser', 'globe'),
    '-',
    command(mac ? 'Quit Plicea' : 'Exit', 'quit', 'x'),
  );
  /* View: what a browser has and the app has no bar for */
  at('View').push('-', command('Reload Page', 'reload', 'fetch'), command('Developer Tools', 'developerTools', 'code'));
  /* Help: Check for Updates right above About, as an IDE has it; what the program said when it started at the top */
  const help = at('Help');
  const about = help.findIndex(
    entry => !!entry && typeof entry === 'object' && 'label' in entry && /^About /.test(entry.label),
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
