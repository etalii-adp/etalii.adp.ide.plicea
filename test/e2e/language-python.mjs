/* The Python language in the program (etalii.adp spec 126, story 1), as a person meets it on the Reading collector of
   the Atlas Platform: with no ty on the computer the status bar says that Python is not installed, and Settings > Tools
   names what Plicea would download (ty, its version, its publisher, its licence, its size and the host) beside
   Download and install; with a ty named in the settings the panel says which one it is, the status bar says that it
   runs, what it finds in the file that is typed in is listed in the Problems as found by Python, and switching the
   checking off stops it. The ty of this test is a program of the test that speaks the protocol
   (src/tools/ide/ide-language/0.0.1/tests/server.mjs), so it needs Node.js alone: run it after npm run build, as
   node test/e2e/language-python.mjs. With LANGUAGE_PROGRAMS=1 it also presses Download and install, which downloads
   the real ty from files.pythonhosted.org, and takes it away again with Remove. With SHOT=<folder> it keeps pictures
   there. */
import '../git-settings.mjs';
import { existsSync } from 'node:fs';
import { chmod, mkdir, writeFile } from 'node:fs/promises';
import { delimiter, join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';
import { expand, row, viewAs } from './page.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const SERVER = resolve('src/tools/ide/ide-language/0.0.1/tests/server.mjs');
const PROGRAM = '.st-row[data-key="toolOwn.pythonlang.program"]';
/* the status bar's entry of the language, once it says exactly this */
const status = (page, says) => page.locator(`#st-language:text-is("${says}")`);
const settingsOpen = async page => {
  await page.keyboard.press('Control+Alt+s');
  await page.locator('.st-page[data-page="Tools"]').click();
  const fold = page.locator('.st-row[data-key="tools.pythonlang"] .st-fold');
  if ((await fold.getAttribute('aria-expanded')) !== 'true') {
    await fold.click();
  }
  await page.locator('.st-row[data-key="tools.pythonlang"]').evaluate(one => one.scrollIntoView());
};
const ok = async page => {
  await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
  await page.locator('#settings').waitFor({ state: 'detached' });
};
const shot = async (page, name, of = page) => {
  if (process.env.SHOT) {
    await of.screenshot({ path: join(process.env.SHOT, `${name}.png`) });
  }
};
/* a PATH with no ty on it, whatever the computer of the test has */
const pathWithout = () =>
  (process.env.PATH ?? '')
    .split(delimiter)
    .filter(folder => !existsSync(join(folder, 'ty')))
    .join(delimiter);

/* the ty of the test is a shell script, which Windows does not run */
if (process.platform !== 'win32') {
  await test('Python files are checked by the ty the settings name, and Plicea offers to install it where there is none', async ({
    another,
    errors,
  }) => {
    const program = await startProgram({ env: { PATH: pathWithout() } });
    try {
      /* a ty of the test: it says its version, and serves as the language server of the tests does */
      const bin = join(program.home, 'ty-of-the-test');
      await mkdir(bin);
      await writeFile(
        join(bin, 'ty'),
        `#!/bin/sh\nif [ "$1" = "--version" ]; then echo "ty 1.5.0"; exit 0; fi\nexec "${process.execPath}" "${SERVER}"\n`,
      );
      await chmod(join(bin, 'ty'), 0o755);

      const clone = await cloneOfExample(program.home, 'atlas-platform');
      const page = await newPage(await another(), errors);
      await page.setViewportSize({ width: 1500, height: 1000 });
      page.setDefaultTimeout(20000);
      await inIde(page, program, clone.folder);
      await row(page, 'Applications').waitFor();
      await expand(page, 'Applications');
      await viewAs(page, 'Reading collector', 'File System');
      await expand(page, 'reading_collector');
      await row(page, 'gaps.py').dblclick();
      await page.locator('#doc .code').waitFor();

      /* no ty: the status bar says so, and its menu leads to the settings */
      await status(page, 'Python language: not installed').waitFor();
      await settingsOpen(page);
      const offer = page.locator(`${PROGRAM} .st-found`, { hasText: 'ty is not on the PATH.' });
      await offer.waitFor();
      equal(
        ((await offer.textContent()) ?? '').includes(
          'ty is not on the PATH. Plicea can download ty 1.5.0 by Astral (MIT, 17 MB) from files.pythonhosted.org and install it for Plicea alone.',
        ),
        true,
        'what Plicea offers to download',
      );
      const install = page.locator(`${PROGRAM} .st-fetch`, { hasText: 'Download and install' });
      await install.waitFor();
      equal(await page.locator(`${PROGRAM} .st-remove`).count(), 0, 'nothing to remove before anything was installed');
      await shot(page, 'python-language-settings', page.locator('#settings'));

      if (process.env.LANGUAGE_PROGRAMS === '1') {
        /* the real ty is downloaded, held to its SHA-256 and installed for Plicea alone; the setting takes it */
        await install.click();
        await page.locator(`${PROGRAM} .st-cancel`).waitFor();
        await page.locator(`${PROGRAM} .st-remove`).waitFor({ timeout: 120000 });
        await page.locator(`${PROGRAM} .st-found`, { hasText: /^ty 1\.5\.0, .*programs.*ty-1\.5\.0/ }).waitFor();
        await shot(page, 'python-language-installed', page.locator('#settings'));
        await ok(page);
        await status(page, 'Python language').waitFor({ timeout: 60000 });
        await settingsOpen(page);
        await page.locator(`${PROGRAM} .st-remove`).click();
        await offer.waitFor();
        await ok(page);
        await status(page, 'Python language: not installed').waitFor();
        await settingsOpen(page);
      }

      /* a ty the person names: the panel says which it is before OK, and nothing is offered then */
      await page.locator('.st-levels [data-level="user"]').click();
      const path = page.locator('[id="st-toolOwn.pythonlang.program"]');
      await path.fill(bin);
      await path.press('Tab');
      await page.locator(`${PROGRAM} .st-found`, { hasText: `ty 1.5.0, ${join(bin, 'ty')}` }).waitFor();
      equal(await page.locator(`${PROGRAM} .st-fetch`).count(), 0, 'nothing is offered where ty is there');
      await ok(page);
      await status(page, 'Python language').waitFor();

      /* what it finds in what is typed is listed in the Problems, found by Python, and leaves when it is put right */
      await page.locator('#doc .code textarea').focus();
      await page.keyboard.press('Control+Home');
      await page.keyboard.type('# wrong\n');
      await page.locator('[data-tw="problems"]').first().click();
      const told = page.locator('[data-panel="problems"] .prb > button', { hasText: 'This is wrong.' });
      await told.waitFor();
      equal(/Python/.test((await told.textContent()) ?? ''), true, 'who found it');
      equal(/gaps\.py/.test((await told.textContent()) ?? ''), true, 'the file it is in');
      await shot(page, 'python-language-problems');
      await page.locator('#doc .code textarea').focus();
      await page.keyboard.press('Control+Home');
      for (let at = 0; at < '# wrong\n'.length; at++) {
        await page.keyboard.press('Delete');
      }
      await told.waitFor({ state: 'detached' });

      /* the menu of the status bar says how it is, and restarts it */
      await page.locator('#st-language').click();
      await page.locator('body > .menu .mi', { hasText: 'Its language service runs.' }).waitFor();
      await page.locator('body > .menu .mi', { hasText: 'Restart' }).click();
      await status(page, 'Python language').waitFor();

      /* switched off, it is stopped and says so */
      await settingsOpen(page);
      await page.locator('[id="st-toolSettings.pythonlang.on"]').uncheck();
      await ok(page);
      await status(page, 'Python language: off').waitFor();
    } finally {
      await program.stop();
    }
  });
}

process.exit(done('tests of the Python language'));
