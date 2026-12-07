/* Plicea as a desktop app: the program of a real workspace (dist-workspace/adp-workspace.mjs), started by Electron as
   Node.js on a folder of the person's computer, and its pages in a window of their own in place of the browser. The
   program is the one `npm run workspace` starts, unchanged: it keeps its data where it always does, asks for its start
   code where it always does, and the app only reads what it says on its output to know where to open the window. */
const { app, BrowserWindow, dialog, ipcMain, Menu, shell, clipboard } = require('electron');
const { spawn, spawnSync } = require('node:child_process');
const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join, resolve } = require('node:path');

/* where the program is: beside the app once it is installed, in the build of the folder above while it is developed */
const PROGRAM = app.isPackaged
  ? join(process.resourcesPath, 'program', 'adp-workspace.mjs')
  : join(__dirname, '..', 'dist-workspace', 'adp-workspace.mjs');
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
  if (folder && existsSync(folder)) return folder;
  const documents = app.getPath('documents');
  return existsSync(documents) ? documents : app.getPath('home');
}

/* the program reads and writes clones with the git of the computer, so without git it cannot start */
function hasGit() {
  const found = spawnSync('git', ['--version'], { stdio: 'ignore', windowsHide: true });
  return !found.error && found.status === 0;
}

/* Reads one line of the banner (src/service/workspace/main.ts, banner and setUpBanner): "  Open        http://…" and the like. */
function read(line) {
  const match = /^\s{2}(Open|Admin|Set up|Users|Project|Start code)\s{2,}(.+)$/.exec(line);
  if (!match) return;
  const [, key, value] = match;
  if (key === 'Start code') said.startCode = value.split(/\s/)[0];
  else said[key] = value.trim();
}

/* the address the window opens first: the set-up while the program is not set up, else the sign-in, each with the
   start code after the #, which the page takes out of the address at once (src/service/workspace/main.ts, firstAddress) */
function firstAddress() {
  if (said['Set up']) return `${said['Set up']}#code=${said.startCode}`;
  return `${said.Open}login/#code=${said.startCode}`;
}

/* Starts the program on a folder and resolves once it said where it is, or rejects with what it said instead. */
function startProgram(folder) {
  said = {};
  output = '';
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [PROGRAM, folder, '--no-open'], {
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
        if (!started && /Stop with Ctrl\+C/.test(line)) {
          started = true;
          resolve();
        }
      }
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('error', error => {
      if (!started) reject(error);
    });
    child.on('exit', code => {
      if (program === child) program = null;
      if (!started) reject(new Error(`The program stopped (${code}) before it started.`));
      else if (!app.isQuitting && window && !window.isDestroyed())
        dialog.showMessageBox(window, {
          type: 'error',
          message: 'Plicea stopped.',
          detail: output.slice(-4000),
        });
    });
  });
}

function stopProgram() {
  const child = program;
  program = null;
  if (child && child.exitCode === null) child.kill();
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
   - a page without that header (sign-in, projects, set-up) gets a strip along its top that moves the window;
   - the button of the app's menu (Open Folder…, the start code), which the window has no menu bar for. */
const DESKTOP_CSS = `
.titlebar { -webkit-app-region: drag; padding-right: calc(8px + 100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw)) !important; }
.titlebar > :not(.sp) { -webkit-app-region: no-drag; }
.plicea-drag { position: fixed; top: 0; left: env(titlebar-area-x, 0px); width: env(titlebar-area-width, 100vw); height: 32px; z-index: 2147483000; display: flex; align-items: center; justify-content: flex-end; padding-right: 4px; box-sizing: border-box; -webkit-app-region: drag; pointer-events: none; }
.plicea-drag[hidden] { display: none; }
.plicea-drag > * { pointer-events: auto; -webkit-app-region: no-drag; }
.plicea-app-menu { flex: none; width: 28px; height: 28px; margin-left: 4px; border: 0; border-radius: 5px; padding: 0; background: transparent; color: inherit; opacity: 0.8; display: inline-flex; align-items: center; justify-content: center; cursor: default; -webkit-app-region: no-drag; }
.plicea-app-menu:hover { opacity: 1; background: var(--hover, rgba(128, 128, 128, 0.2)); }
`;

function createWindow() {
  window = new BrowserWindow({
    width: 1440,
    height: 900,
    title: 'Plicea',
    backgroundColor: '#14201b',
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
      preload: join(__dirname, 'preload.cjs'),
      additionalArguments: OVERLAY ? ['--plicea-overlay'] : [],
    },
  });
  if (OVERLAY) window.webContents.on('dom-ready', () => window?.webContents.insertCSS(DESKTOP_CSS));
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isOwn(url)) return { action: 'allow' };
    shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (isOwn(url)) return;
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
  if (!OVERLAY || !owner || !hex.test(colours?.color) || !hex.test(colours?.symbolColor)) return;
  owner.setTitleBarOverlay({ color: colours.color, symbolColor: colours.symbolColor, height: OVERLAY_HEIGHT });
});
/* the app's menu, from its button in the header, under that button */
ipcMain.on('plicea:menu', (event, at) => {
  const owner = BrowserWindow.fromWebContents(event.sender);
  const menu = Menu.getApplicationMenu();
  if (!owner || !menu) return;
  menu.popup({ window: owner, x: Math.round(at?.x ?? 0), y: Math.round(at?.y ?? 0) });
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
  if (!window) createWindow();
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
  if (chosen.canceled || !chosen.filePaths[0]) return;
  /* a folder it does not start on leaves the person where they were */
  const before = folderToOpen();
  if (!(await open(chosen.filePaths[0])) && before !== chosen.filePaths[0]) await open(before);
}

function showStartCode() {
  const detail = [
    `Start code: ${said.startCode ?? 'not known yet'}`,
    said.Open || said.Users ? `User portal: ${said.Open ?? said.Users}` : '',
    said.Admin || said['Set up'] ? `Administration portal: ${said.Admin ?? said['Set up']}` : '',
    said.Project ? `Project: ${said.Project}` : '',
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
      if (response === 1 && said.startCode) clipboard.writeText(said.startCode);
    });
}

function go(address) {
  if (address && window) window.loadURL(address);
}

function buildMenu() {
  const mac = process.platform === 'darwin';
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(mac ? [{ role: 'appMenu' }] : []),
      {
        label: 'File',
        submenu: [
          { label: 'Open Folder…', accelerator: 'CmdOrCtrl+Shift+O', click: () => chooseFolder() },
          { label: 'Restart Program', click: () => open(folderToOpen()) },
          { type: 'separator' },
          { label: 'User Portal', click: () => go(said.Open ?? said.Users) },
          { label: 'Administration Portal', click: () => go(said.Admin ?? said['Set up']) },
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
          { label: 'Start Code and Addresses…', click: () => showStartCode() },
          {
            label: 'Program Output…',
            click: () => dialog.showMessageBox({ message: 'Output', detail: output.slice(-8000) }),
          },
          { type: 'separator' },
          { label: 'plicea.net', click: () => shell.openExternal('https://plicea.net/') },
          {
            label: 'Source and Issues',
            click: () => shell.openExternal('https://github.com/etalii-adp/etalii.adp.ide.plicea'),
          },
        ],
      },
    ]),
  );
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.on('before-quit', () => {
    app.isQuitting = true;
    stopProgram();
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(async () => {
    buildMenu();
    if (!existsSync(PROGRAM)) {
      await dialog.showMessageBox({
        type: 'error',
        message: 'The program of Plicea is missing.',
        detail: `${PROGRAM} is not there. Build it with "npm run build" in the folder above.`,
      });
      app.quit();
      return;
    }
    if (!hasGit()) {
      const { response } = await dialog.showMessageBox({
        type: 'error',
        message: 'Plicea needs git.',
        detail:
          'Plicea reads and writes clones of git repositories with the git of this computer, and git was not found. Install git 2.38 or newer, then start Plicea again.',
        buttons: ['Get git', 'Close'],
      });
      if (response === 0) await shell.openExternal('https://git-scm.com/downloads');
      app.quit();
      return;
    }
    if (!(await open(named ? resolve(named) : folderToOpen()))) app.quit();
  });
}
