/* Plicea as a desktop app: the program of a real workspace (dist/workspace/adp-workspace.mjs), started by Electron as
   Node.js on a folder of the person's computer, and its pages in a window of their own in place of the browser. The
   program is the one `npm run service` starts, unchanged: it keeps its data where it always does, asks for its start
   code where it always does, and the app only reads what it says on its output to know where to open the window. */
import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell, clipboard } from 'electron';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import * as updates from './updates.mjs';
import { letBookmarksFrame } from './framing.mjs';

/* where the program is: beside the app once it is installed, in the folder program/ beside this file in the npm package
   @etalii/adp-plicea-desktop (src/npm/), in the build of the folder above while it is developed */
const PROGRAM = app.isPackaged
  ? join(process.resourcesPath, 'program', 'adp-workspace.mjs')
  : existsSync(join(import.meta.dirname, 'program', 'adp-workspace.mjs'))
    ? join(import.meta.dirname, 'program', 'adp-workspace.mjs')
    : join(import.meta.dirname, '../..', 'dist', 'workspace', 'adp-workspace.mjs');
/* The tools that can be taken out of Plicea, a folder each, which the program takes from there (--tools), so that a
   tool whose folder was removed does not run once it starts again (Peter, 2026-12-21): beside the program once the app
   is installed (after-pack.mjs), and, started from a clone (npm run application), the packages the build made of the
   clone's src/tools, which run.mjs builds again where src/tools changed. The npm package has them inside the program. */
const BUILT_TOOLS = join(import.meta.dirname, '../..', 'dist', 'pages', 'tools', 'packages');
const TOOLS = app.isPackaged
  ? join(process.resourcesPath, 'tools')
  : PROGRAM === join(import.meta.dirname, '../..', 'dist', 'workspace', 'adp-workspace.mjs')
    ? BUILT_TOOLS
    : null;
/* Plicea's logo, for the window, the taskbar and the Dock where the app is not installed: run from a clone (npm run
   application) or from the npm package, Electron would show its own. An installed app has the logo from its installer. */
const ICON = join(import.meta.dirname, 'build', 'icon.png');
const OWN_ICON = !app.isPackaged && existsSync(ICON);
/* what the app remembers between starts: the folder it was last started on */
const REMEMBERED = () => join(app.getPath('userData'), 'desktop.json');

let program = null;
let window = null;
/* what the program said of itself: the user portal, the administration portal, the start code, the project */
let said = {};
/* everything it wrote, for the person to read where it does not start */
let output = '';

function remembered() {
  try {
    return JSON.parse(readFileSync(REMEMBERED(), 'utf8'));
  } catch {
    return {};
  }
}

function remember(values) {
  mkdirSync(app.getPath('userData'), { recursive: true });
  writeFileSync(REMEMBERED(), JSON.stringify({ ...remembered(), ...values }, null, 2));
}

/* a folder named where the app is started (Plicea <folder>, or "Open with"), which wins over the one remembered */
const named = process.argv
  .slice(app.isPackaged ? 1 : 2)
  .find(argument => !argument.startsWith('-') && existsSync(argument));

/* the folder the program is started on: the one chosen last, else the person's documents, where it lists the
   projects, else their home folder */
function folderToOpen() {
  const folder = remembered().folder;
  if (folder && existsSync(folder)) {
    return folder;
  }
  const documents = app.getPath('documents');
  return existsSync(documents) ? documents : app.getPath('home');
}

/* Reads one line of the banner (src/service/main.ts, banner and setUpBanner): "  Open        http://…" and the like. */
function read(line) {
  const match = /^\s{2}(Open|Admin|Set up|Users|Project|Start code|Version)\s{2,}(?!\s)(.+)$/.exec(line);
  if (!match) {
    return;
  }
  const [, key, value] = match;
  if (key === 'Start code') {
    said.startCode = value.split(/\s/)[0];
  } else {
    said[key] = value.trim();
  }
}

/* the address the window opens first: the set-up while the program is not set up, else the sign-in, each with the
   start code after the #, which the page takes out of the address at once (src/service/main.ts, firstAddress) */
function firstAddress() {
  if (said['Set up']) {
    return `${said['Set up']}#code=${said.startCode}`;
  }
  return `${said.Open}login/#code=${said.startCode}`;
}

/* Starts the program on a folder and resolves once it said where it is, or rejects with what it said instead. */
function startProgram(folder) {
  said = {};
  output = '';
  return new Promise((resolve, reject) => {
    const tools = TOOLS && existsSync(TOOLS) ? ['--tools', TOOLS] : [];
    /* started from a clone, Reload of Settings > Tools builds them again from its src/tools first */
    if (tools.length && TOOLS === BUILT_TOOLS) {
      tools.push('--tools-from', join(import.meta.dirname, '../..'));
    }
    const child = spawn(process.execPath, [PROGRAM, folder, '--no-open', ...tools], {
      cwd: folder,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    program = child;
    let pending = '';
    let started = false;
    const take = chunk => {
      const text = chunk.toString('utf8');
      output += text;
      pending += text;
      const lines = pending.split(/\r?\n/);
      pending = lines.pop();
      for (const line of lines) {
        read(line);
        if (!started && line.includes('Stop with Ctrl+C')) {
          started = true;
          resolve();
        }
      }
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('error', error => {
      if (!started) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
    child.on('exit', code => {
      if (program === child) {
        program = null;
      }
      if (!started) {
        reject(new Error(`The program stopped (${code}) before it started.`));
      } else if (!app.isQuitting && window && !window.isDestroyed()) {
        dialog.showMessageBox(window, {
          type: 'error',
          message: 'Plicea stopped.',
          detail: output.slice(-4000),
        });
      }
    });
  });
}

function stopProgram() {
  const child = program;
  program = null;
  if (child && child.exitCode === null) {
    child.kill();
  }
}

/* an address of the program itself, whichever of its two portals; everything else opens in the person's browser */
function isOwn(url) {
  try {
    const { hostname, protocol } = new URL(url);
    return protocol === 'http:' && (hostname === '127.0.0.1' || hostname === 'localhost');
  } catch {
    return false;
  }
}

/* On Windows and Linux the window has no title bar of its own: Plicea's own header is the title bar, as in IntelliJ,
   with the system's window buttons drawn over its right end (Window Controls Overlay). The header's empty space moves
   the window, a double click on it maximises it, and snapping is the system's. macOS keeps its title bar, since its
   window buttons would sit on the left end of the header, where its menus are. */
const OVERLAY = process.platform === 'win32' || process.platform === 'linux';
/* the height of the window buttons: the header of the IDE is 40 pixels with its border at the bottom */
const OVERLAY_HEIGHT = 39;
/* What the app adds to every page while the window has no title bar, as a style sheet of the app's own, which no
   Content-Security-Policy of a page refuses (preload.cjs adds the strip and the button it styles):
   - the IDE's header (.titlebar) moves the window, except what is in it, and keeps the window buttons' width free;
   - a page without that header (sign-in, projects, set-up) gets a strip along its top that moves the window.
   The app's commands (Open Folder, the start code) are in the menus of the IDE and the administration portal. */
const DESKTOP_CSS = `
.titlebar { -webkit-app-region: drag; padding-right: calc(100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw)) !important; }
.titlebar > :not(.sp) { -webkit-app-region: no-drag; }
.plicea-drag { position: fixed; top: 0; left: env(titlebar-area-x, 0px); width: env(titlebar-area-width, 100vw); height: env(titlebar-area-height, 39px); z-index: 2147483000; -webkit-app-region: drag; pointer-events: none; }
.plicea-drag[hidden] { display: none; }
`;

function createWindow() {
  window = new BrowserWindow({
    width: 1440,
    height: 900,
    title: 'Plicea',
    backgroundColor: '#14201b',
    ...(OWN_ICON ? { icon: ICON } : {}),
    autoHideMenuBar: process.platform !== 'darwin',
    ...(OVERLAY
      ? {
          titleBarStyle: 'hidden',
          titleBarOverlay: { color: '#1e1f22', symbolColor: '#dfe1e5', height: OVERLAY_HEIGHT },
        }
      : {}),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: join(import.meta.dirname, 'preload.cjs'),
      additionalArguments: OVERLAY ? ['--plicea-overlay'] : [],
    },
  });
  if (OVERLAY) {
    window.webContents.on('dom-ready', () => window?.webContents.insertCSS(DESKTOP_CSS));
  }
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isOwn(url)) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (isOwn(url)) {
      return;
    }
    event.preventDefault();
    shell.openExternal(url);
  });
  window.on('closed', () => {
    window = null;
  });
}

/* the window buttons take the colours of the header under them, in either theme (preload.cjs says them) */
ipcMain.on('plicea:colours', (event, colours) => {
  const owner = BrowserWindow.fromWebContents(event.sender);
  const hex = /^#[0-9a-f]{6}$/i;
  if (!OVERLAY || !owner || !hex.test(colours?.color) || !hex.test(colours?.symbolColor)) {
    return;
  }
  owner.setTitleBarOverlay({ color: colours.color, symbolColor: colours.symbolColor, height: OVERLAY_HEIGHT });
});
/* the commands of the app that the menus of the page ask for (src/core/client/common/ide/app.ts), by their names */
const COMMANDS = {
  openFolder: () => chooseFolder(),
  restart: () => open(folderToOpen()),
  adminPortal: () => {
    go(said.Admin ?? said['Set up']);
  },
  openInBrowser: () => window && shell.openExternal(window.webContents.getURL()),
  startCode: () => {
    showStartCode();
  },
  output: () => {
    showOutput();
  },
  reload: () => window?.webContents.reload(),
  developerTools: () => window?.webContents.toggleDevTools(),
  source: () => shell.openExternal(SOURCE),
  quit: () => app.quit(),
  checkUpdates: () => updates.check(),
  installUpdate: () => {
    updates.install();
  },
  whatsNew: () => {
    updates.whatsNew();
  },
};
/* what is known of a newer version, for the page's settings button and menus (updates.mjs) */
const sayUpdate = state => window?.webContents.send('plicea:update', state);
ipcMain.handle('plicea:update', event => (event.sender === window?.webContents ? updates.state() : undefined));
/* how often to look for a newer version, from the Updates page of the Settings; the app keeps it for its next start */
ipcMain.on('plicea:update-every', (event, minutes) => {
  const each = Number(minutes);
  if (event.sender !== window?.webContents || !Number.isFinite(each) || each < 0) {
    return;
  }
  if (remembered().updateMinutes !== each) {
    remember({ updateMinutes: each });
  }
  updates.every(each);
});
/* Open In of the File System view (src/core/client/common/ide/app.ts, openIn): a file or folder of a project on this
   computer, by its whole path, shown selected in the file manager, as an IDE's Open In > Explorer does, or opened with
   the program the computer opens it with. Each answers why it was not done, in words, or nothing. */
function onDisk(event, path) {
  if (!window || event.sender !== window.webContents) {
    return { why: 'Only the window of Plicea asks for that.' };
  }
  const given = String(path ?? '');
  if (!given || !isAbsolute(given)) {
    return { why: `${given || 'That'} is not a whole path on this computer.` };
  }
  const whole = resolve(given);
  if (!existsSync(whole)) {
    return { why: `${whole} is not on this computer.` };
  }
  return { whole };
}
ipcMain.handle('plicea:reveal', (event, path) => {
  const { why, whole } = onDisk(event, path);
  if (why) {
    return why;
  }
  shell.showItemInFolder(whole);
  return '';
});
ipcMain.handle('plicea:open-path', async (event, path) => {
  const { why, whole } = onDisk(event, path);
  if (why) {
    return why;
  }
  const failed = await shell.openPath(whole);
  return failed ? `${whole} could not be opened: ${failed}` : '';
});
ipcMain.on('plicea:run', (event, command) => {
  if (!window || event.sender !== window.webContents || !Object.hasOwn(COMMANDS, command)) {
    return;
  }
  COMMANDS[command]();
});

/* Starts the program on a folder and shows its first page; where it does not start, says why. */
async function open(folder) {
  stopProgram();
  try {
    await startProgram(folder);
  } catch (error) {
    await dialog.showMessageBox({
      type: 'error',
      message: 'Plicea could not start.',
      detail: `${error.message}\n\n${output.slice(-4000)}`,
    });
    return false;
  }
  remember({ folder });
  if (!window) {
    createWindow();
  }
  await window.loadURL(firstAddress());
  window.setTitle(said.Project ? `Plicea · ${said.Project}` : 'Plicea');
  return true;
}

async function chooseFolder() {
  const chosen = await dialog.showOpenDialog(window ?? undefined, {
    title: 'Open a folder in a clone of a git repository',
    defaultPath: folderToOpen(),
    properties: ['openDirectory', 'createDirectory'],
  });
  if (chosen.canceled || !chosen.filePaths[0]) {
    return;
  }
  /* a folder it does not start on leaves the person where they were */
  const before = folderToOpen();
  if (!(await open(chosen.filePaths[0])) && before !== chosen.filePaths[0]) {
    await open(before);
  }
}

function showStartCode() {
  const detail = [
    `Start code: ${said.startCode ?? 'not known yet'}`,
    said.Open || said.Users ? `User portal: ${said.Open ?? said.Users}` : '',
    said.Admin || said['Set up'] ? `Administration portal: ${said.Admin ?? said['Set up']}` : '',
    said.Project ? `Project: ${said.Project}` : '',
    `Version: ${said.Version ?? app.getVersion()}`,
  ]
    .filter(Boolean)
    .concat(
      '',
      'The start code is asked for when the portal is set up, an account is made or a password is set. It is new at every start.',
    )
    .join('\n');
  dialog
    .showMessageBox(window ?? undefined, {
      type: 'info',
      message: 'Plicea',
      detail,
      buttons: ['OK', 'Copy Start Code'],
    })
    .then(({ response }) => {
      if (response === 1 && said.startCode) {
        clipboard.writeText(said.startCode);
      }
    });
}

function showOutput() {
  dialog.showMessageBox(window ?? undefined, { message: 'Output', detail: output.slice(-8000) });
}

const SOURCE = 'https://github.com/etalii-adp/etalii.adp.ide.plicea';
const GETTING_STARTED = 'https://plicea.net/docs/getting-started/';

function go(address) {
  if (address && window) {
    window.loadURL(address);
  }
}

function buildMenu() {
  const mac = process.platform === 'darwin';
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(mac ? [{ role: 'appMenu' }] : []),
      {
        label: 'File',
        submenu: [
          { label: 'Open Folder', accelerator: 'CmdOrCtrl+Shift+O', click: () => chooseFolder() },
          { label: 'Restart Program', click: () => open(folderToOpen()) },
          { type: 'separator' },
          {
            label: 'User Portal',
            click: () => {
              go(said.Open ?? said.Users);
            },
          },
          {
            label: 'Administration Portal',
            click: () => {
              go(said.Admin ?? said['Set up']);
            },
          },
          { label: 'Open in Browser', click: () => window && shell.openExternal(window.webContents.getURL()) },
          { type: 'separator' },
          mac ? { role: 'close' } : { role: 'quit' },
        ],
      },
      { role: 'editMenu' },
      { role: 'viewMenu' },
      { role: 'windowMenu' },
      {
        role: 'help',
        submenu: [
          {
            label: 'Start Code and Addresses',
            click: () => {
              showStartCode();
            },
          },
          {
            label: 'Program Output',
            click: () => {
              showOutput();
            },
          },
          { label: 'Check for Updates', click: () => updates.check() },
          { type: 'separator' },
          { label: 'Getting Started', click: () => shell.openExternal(GETTING_STARTED) },
          { label: 'Source and Issues', click: () => shell.openExternal(SOURCE) },
        ],
      },
    ]),
  );
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!window) {
      return;
    }
    if (window.isMinimized()) {
      window.restore();
    }
    window.focus();
  });
  app.on('before-quit', () => {
    app.isQuitting = true;
    stopProgram();
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(async () => {
    if (OWN_ICON && process.platform === 'darwin') {
      app.dock?.setIcon(ICON);
    }
    buildMenu();
    /* a website bookmark shows a website that refuses to be framed elsewhere (framing.mjs) */
    letBookmarksFrame(session.defaultSession, () => window);
    if (!existsSync(PROGRAM)) {
      await dialog.showMessageBox({
        type: 'error',
        message: 'The program of Plicea is missing.',
        detail: `${PROGRAM} is not there. Build it with "npm run build" in the folder above.`,
      });
      app.quit();
      return;
    }
    if (!(await open(named ? resolve(named) : folderToOpen()))) {
      app.quit();
    }
    updates.start(sayUpdate, remembered().updateMinutes ?? 15);
  });
}
