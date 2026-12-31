/* Starts the desktop app as it was packaged (src/desktop/, npm run dist there) and checks that it starts the program on a
   folder, opens the program's set-up in its window, and stops the program again when it is closed. The data and settings
   of the program go to a folder of the test's own, so the computer's are not touched.

   node test/desktop/smoke.mjs <the app's executable>
   node test/desktop/smoke.mjs <Electron's executable> --app <folder of the app>   the app as the npm package
   @etalii/adp-plicea-desktop starts it, unpackaged (test/npm/smoke.mjs) */
import { _electron as electron } from 'playwright';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const executable = process.argv[2];
if (!executable) {
  console.error('Usage: node test/desktop/smoke.mjs <the executable of the packaged app> [--app <folder of the app>]');
  process.exit(2);
}
/* the folder of an app that Electron starts unpackaged, named before the folder it starts on */
const at = process.argv.indexOf('--app');
const appFolder = at > 0 ? [process.argv[at + 1]] : [];
const scratch = await mkdtemp(join(tmpdir(), 'plicea-desktop-'));
const folder = await mkdtemp(join(scratch, 'folder-'));
const fail = message => {
  console.error(`FAIL ${message}`);
  process.exitCode = 1;
};

let app;
try {
  app = await electron.launch({
    executablePath: executable,
    /* the sandbox of Chromium cannot start as root, as on a runner in a container */
    args: [...appFolder, folder, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      PLICEA_DATA_FOLDER: join(scratch, 'data'),
      PLICEA_SETTINGS_FOLDER: join(scratch, 'settings'),
      XDG_DATA_HOME: join(scratch, 'xdg-data'),
      XDG_CONFIG_HOME: join(scratch, 'xdg-config'),
    },
    timeout: 60_000,
  });
  const window = await app.firstWindow({ timeout: 60_000 });
  await window.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\/admin\//, { timeout: 60_000 });
  const address = new URL(window.url());
  await window.waitForLoadState('load');
  const title = await window.title();
  if (!title.includes('Plicea')) {
    fail(`the window's title is "${title}", not one of Plicea`);
  } else {
    console.log(`ok the window shows the set-up of the program at ${address.origin}${address.pathname} ("${title}")`);
  }
  /* the page knows it runs in the app, so that its menus have the app's commands (src/core/client/portal/ide/app/app.ts) */
  const commands = await window.evaluate(() => typeof window.pliceaApp?.run);
  if (commands !== 'function') {
    fail('the page has no pliceaApp to ask the app for its commands');
  } else {
    console.log('ok the page can ask the app for its commands');
  }
  /* on Windows and Linux the window has no title bar: the system's window buttons are over the page, and the page has
     a strip that moves the window (src/desktop/preload.cjs) */
  if (process.platform !== 'darwin') {
    const overlay = await window.evaluate(() => navigator.windowControlsOverlay?.visible === true);
    if (!overlay) {
      fail('the window has a title bar of its own, where the page should be its title bar');
    } else {
      console.log('ok the window has no title bar and its buttons are drawn over the page');
    }
    /* the set-up shows a form, not the IDE: a strip of the app's own along the top moves the window */
    const region = await window.evaluate(() => {
      const strip = document.querySelector('.plicea-drag');
      if (!strip?.getClientRects().length) {
        return 'missing';
      }
      const style = getComputedStyle(strip);
      return style.getPropertyValue('-webkit-app-region') || style.getPropertyValue('app-region');
    });
    if (region !== 'drag') {
      fail(`the strip along the top of the set-up is "${region}", not a region that moves the window`);
    } else {
      console.log('ok a strip along the top of the set-up moves the window');
    }
    if (process.env.SMOKE_SCREENSHOT) {
      await window.screenshot({ path: process.env.SMOKE_SCREENSHOT });
    }
  }
  const answered = await fetch(`${address.origin}/admin/`).then(
    response => response.status,
    () => 0,
  );
  if (answered !== 200) {
    fail(`the program answered ${answered} at ${address.origin}/admin/`);
  } else {
    console.log('ok the program answers its administration portal');
  }
  /* the app is quit as a person quits it, so that what stops the program is the app and not this test: the program is
     a process of its own, which outlives the app where the app does not stop it */
  await app.evaluate(({ app }) => app.quit());
  let stopped = false;
  for (let i = 0; i < 50 && !stopped; i++) {
    stopped = await fetch(`${address.origin}/admin/`).then(
      () => false,
      () => true,
    );
    if (!stopped) {
      await new Promise(done => setTimeout(done, 200));
    }
  }
  if (!stopped) {
    fail('the program still answers after the app was quit');
  } else {
    console.log('ok the program stops with the app');
  }
} catch (error) {
  fail(error instanceof Error ? error.stack : String(error));
} finally {
  /* an app that does not quit is let go of after ten seconds, so the test ends and says what failed */
  if (app) {
    await Promise.race([app.close().catch(() => undefined), new Promise(done => setTimeout(done, 10_000).unref())]);
  }
  await rm(scratch, { recursive: true, force: true });
}
