/* Whether a newer Plicea is out, from the releases of its repository on GitHub: at the start of the app and every so
   many minutes after (the Updates page of the Settings, 15 by default, 0 for only at the start and when asked), and
   when the person asks (Help, Check for Updates). A preview of the app is told of previews too (releases.cjs).

   Where the app can put a new version in its own place, the Windows installer's app and the AppImage, it fetches the
   new version when the person asks for it ("Download Update" of the title bar's Update Plicea button; electron-updater,
   from the files the release carries: latest.yml, latest-linux.yml) and puts it in place when the app is quit or
   restarted for it. Elsewhere (macOS, whose app is not
   signed, the tar.gz, an app started from a clone) it says where the new version is to be downloaded.

   What it knows is a state, which main.cjs sends to the page: idle, checking, none, available, downloading, ready or
   failed, with the version found and where its release is. */
const { appendFileSync } = require('node:fs');
const { join } = require('node:path');
const { app, net, shell } = require('electron');
const { isPreview, newest } = require('./releases.cjs');

const REPOSITORY = 'etalii-adp/etalii.adp.ide.plicea';
const RELEASES = `https://api.github.com/repos/${REPOSITORY}/releases?per_page=50`;
const FIRST_CHECK_AFTER = 10_000;
/* where the files of one release are downloaded from */
const RELEASE_FILES = version => `https://github.com/${REPOSITORY}/releases/download/v${version}`;

let state = { state: 'idle', current: app.getVersion() };
let told = () => {
  /* nothing to do */
};
let timer;
let checking;

const set = next => {
  state = { current: app.getVersion(), ...next };
  told(state);
};

/* the Windows installer's app and the AppImage put a new version in their own place; nothing else can */
const installs = () =>
  app.isPackaged && (process.platform === 'win32' || (process.platform === 'linux' && !!process.env.APPIMAGE));

let updater;
function installer() {
  if (updater !== undefined) {
    return updater;
  }
  try {
    updater = require('electron-updater').autoUpdater;
  } catch {
    updater = null;
    return updater;
  }
  /* every release carries latest*.yml whatever its suffix (package.json, detectUpdateChannel); a preview of the app
     looks at previews as well, and the channel setter allows a downgrade, which is taken back */
  updater.allowPrerelease = isPreview(app.getVersion());
  updater.allowDowngrade = false;
  updater.logger = logger();
  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = true;
  updater.on('download-progress', progress => {
    set({ ...state, state: 'downloading', percent: Math.round(progress.percent ?? 0) });
  });
  /* a release without the files for this app (older than the updater) is downloaded by hand */
  updater.on('update-not-available', () => {
    set({ ...state, state: 'available', installs: false });
  });
  updater.on('update-available', info => {
    log('info', `electron-updater found ${info?.version}`);
  });
  updater.on('update-downloaded', info => {
    set({ ...state, state: 'ready', version: info.version ?? state.version });
  });
  updater.on('error', error => {
    log('error', error);
    set({
      ...state,
      state: 'available',
      installs: false,
      failed: `It could not be installed here: ${error?.message ?? error}`,
    });
  });
  return updater;
}

/* what the updater did, in updates.log of the app's data folder, so that an update that did not happen can be told */
function log(level, ...said) {
  try {
    const line = said.map(one => (one instanceof Error ? (one.stack ?? one.message) : String(one))).join(' ');
    appendFileSync(join(app.getPath('userData'), 'updates.log'), `${new Date().toISOString()} ${level} ${line}\n`);
  } catch {
    /* nowhere to write: the update goes on unlogged */
  }
}
const logger = () => ({
  info: (...said) => {
    log('info', ...said);
  },
  warn: (...said) => {
    log('warn', ...said);
  },
  error: (...said) => {
    log('error', ...said);
  },
  debug: () => {
    /* nothing to do */
  },
});

/* The updater is pointed at the files of the release releases.cjs chose, rather than left to find one on GitHub
   itself: its GitHub provider takes a prerelease only where the tag's label is the updater's channel ("latest"), so
   it found no preview ("No published versions on GitHub"). Every release carries latest.yml and latest-linux.yml. */
function feedOf(own, version) {
  own.setFeedURL({ provider: 'generic', url: RELEASE_FILES(version), channel: 'latest' });
}

async function releases() {
  const answer = await net.fetch(RELEASES, { headers: { Accept: 'application/vnd.github+json' } });
  if (!answer.ok) {
    throw new Error(`GitHub answered ${answer.status}`);
  }
  return answer.json();
}

/* looks once; a look that is under way is the one a second ask waits for */
function check() {
  checking ??= (async () => {
    /* a new version that is fetched or in place stays what is said, and is said again to whoever asked */
    if (state.state === 'downloading' || state.state === 'ready') {
      return void told(state);
    }
    const before = state;
    set({ state: 'checking' });
    try {
      const found = newest(await releases(), app.getVersion());
      if (!found) {
        set({ state: 'none', checked: Date.now() });
        return;
      }
      const { version, url, preview } = found;
      const own = installs() && installer();
      set({ state: 'available', version, url, preview, installs: !!own, checked: Date.now() });
      if (!own) {
        return;
      }
      try {
        /* the updater learns of the version here, and fetches it when it is asked to (download) */
        feedOf(own, version);
        await own.checkForUpdates();
      } catch (error) {
        /* the new version is still there to be downloaded by hand: the dot stays, and the menu offers its release */
        log('error', error);
        set({ ...state, state: 'available', installs: false, failed: String(error?.message ?? error) });
      }
    } catch (error) {
      log('error', error);
      /* a look that failed leaves a newer version that was found before as it was said */
      if (before.version) {
        set(before);
        return;
      }
      set({ state: 'failed', reason: String(error?.message ?? error), checked: Date.now() });
    }
  })().finally(() => {
    checking = undefined;
  });
  return checking;
}

/* how often to look, in minutes; 0 looks only at the start and when asked */
function every(minutes) {
  clearInterval(timer);
  const each = Number(minutes);
  if (Number.isFinite(each) && each > 0) {
    timer = setInterval(check, each * 60_000);
  }
}

/* fetches the new version where the app can put it in place; the state says how far it is, and ready when it is */
async function download() {
  if (state.state !== 'available' || !state.installs || !updater) {
    return;
  }
  set({ ...state, state: 'downloading', percent: 0 });
  try {
    await updater.downloadUpdate();
  } catch (error) {
    log('error', error);
    set({ ...state, state: 'available', installs: false, failed: String(error?.message ?? error) });
  }
}

/* the release of the new version, with what is new in it, in the browser */
function whatsNew() {
  if (state.url) {
    void shell.openExternal(state.url);
  }
}

/* the new version in place where it was fetched, fetched where it can be, else its release in the browser */
function install() {
  if (state.state === 'available' && state.installs && updater) {
    return void download();
  }
  if (state.state === 'ready' && updater) {
    log('info', `installing ${state.version}`);
    app.isQuitting = true;
    /* silent, and the new version started after it */
    updater.quitAndInstall(true, true);
  } else if (state.url) {
    shell.openExternal(state.url);
  }
}

function start(onState, minutes = 15) {
  told = onState;
  every(minutes);
  setTimeout(check, FIRST_CHECK_AFTER).unref?.();
}

module.exports = { check, every, install, start, whatsNew, state: () => state };
