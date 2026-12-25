/* The Python language in the program (etalii.adp spec 126, story 1), as a person meets it on the Reading collector of
   the Atlas Platform: with no ty on the computer the status bar says that Python is not installed, and Settings > Tools
   names what Plicea would download (ty, its version, its publisher, its licence, its size and the host) beside
   Download and install; with a ty named in the settings the panel says which one it is, the status bar says that it
   runs, what it finds in the file that is typed in is listed in the Problems as found by Python and underlined where
   it is, the editor describes and completes names and leads to where they are defined and used, and switching the
   checking off stops it. The ty of this test is a program of the test that speaks the protocol
   (src/tools/ide/ide-language/0.0.1/tests/server.mjs), so it needs Node.js alone: run it after npm run build, as
   node test/e2e/language-python.mjs. With LANGUAGE_PROGRAMS=1 it also presses Download and install, which downloads
   the real ty from files.pythonhosted.org, and takes it away again with Remove. With SHOT=<folder> it keeps pictures
   there. */
import '../git-settings.mjs';
import { existsSync } from 'node:fs';
import { chmod, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { delimiter, join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';
import { errorsTo, expand, restOn, row, viewAs } from './page.mjs';
import { serve } from './serve.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const SERVER = resolve('src/tools/ide/ide-language/0.0.1/tests/server.mjs');
const PROGRAM = '.st-row[data-key="toolOwn.pythonlang.program"]';
/* the status bar's entry of the language, once it says exactly this */
const status = (page, says) => page.locator(`#st-language:text-is("${says}")`);
/* the tab of the document that shows, once it is this one */
const tab = (page, name) => page.locator(`#tabs .tab.on .tab-name:text-is("${name}")`);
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

      /* it is underlined where it is, in the colour of an error, and said where the pointer rests on it */
      const field = page.locator('#doc .code textarea');
      const mark = page.locator('#doc .code .marks i.error');
      await mark.waitFor();
      equal(await mark.evaluate(one => one.textContent.length), 5, 'how many letters are underlined');
      const said = page.locator('body > .code-help.said');
      await restOn(page, mark, said.locator('.found.error', { hasText: 'This is wrong.' }));
      /* with what the language service says of the word there */
      await said.locator('pre', { hasText: 'wrong has 5 letters' }).waitFor();
      const under = await mark.boundingBox();
      await shot(page, 'python-language-described');
      await page.mouse.move(under.x + 300, under.y + 200);
      await said.waitFor({ state: 'detached' });
      await page.locator('#doc .code textarea').focus();
      await page.keyboard.press('Control+Home');
      for (let at = 0; at < '# wrong\n'.length; at++) {
        await page.keyboard.press('Delete');
      }
      await told.waitFor({ state: 'detached' });

      /* a key is drawn on its own turn, whatever the language service is asked: nothing waits for an answer */
      equal(
        await field.evaluate(one => {
          one.focus();
          one.setSelectionRange(0, 0);
          const before = performance.now();
          document.execCommand('insertText', false, 'def zebra_marker\nzeb\n');
          const drawn = document.querySelector('#doc .code .lines')?.textContent?.includes('zeb') ?? false;
          const within = performance.now() - before < 50;
          /* the cursor after what is the start of a name */
          one.setSelectionRange(20, 20);
          return drawn && within;
        }),
        true,
        'what is typed is drawn at once',
      );
      /* what can be written shows while a name is typed, and Enter puts it in as one Undo of the field */
      await page.keyboard.type('r');
      const offered = page.locator('body > .code-help.offered');
      await offered.locator('[role="option"].on', { hasText: 'zebra_marker' }).waitFor();
      await page.keyboard.press('Enter');
      await offered.waitFor({ state: 'detached' });
      equal((await field.inputValue()).startsWith('def zebra_marker\nzebra_marker\n'), true, 'what Enter put in');
      await page.keyboard.press('Control+z');
      equal((await field.inputValue()).startsWith('def zebra_marker\nzebr'), true, 'one Undo takes it back');
      equal((await field.inputValue()).startsWith('def zebra_marker\nzebra'), false, 'one Undo takes all of it back');
      /* asked for with its key, Tab puts it in too, and Escape closes it with nothing put in; Undo left what it
         brought back selected, so the cursor is put after it first */
      await page.keyboard.press('End');
      await page.keyboard.press('Control+Space');
      await offered.waitFor();
      await page.keyboard.press('Escape');
      await offered.waitFor({ state: 'detached' });
      equal((await field.inputValue()).startsWith('def zebra_marker\nzebr'), true, 'Escape puts nothing in');
      await page.keyboard.press('Control+Space');
      await offered.waitFor();
      await page.keyboard.press('Tab');
      equal((await field.inputValue()).startsWith('def zebra_marker\nzebra_marker\n'), true, 'what Tab put in');

      /* what stands at the cursor, by its key */
      await page.keyboard.press('Control+q');
      await page.locator('body > .code-help.said pre', { hasText: 'zebra_marker has 12 letters' }).waitFor();
      await page.keyboard.press('Escape');

      /* Find Usages lists where the name is used, and Enter opens the one that is chosen */
      await page.keyboard.press('Alt+F7');
      const places = page.locator('body > .code-help.places');
      await places.locator('.title', { hasText: 'Usages (2)' }).waitFor();
      equal(await places.locator('[role="option"]').count(), 2, 'the usages');
      equal(/gaps\.py:1/.test((await places.locator('[role="option"]').first().textContent()) ?? ''), true, 'where');
      await shot(page, 'python-language-usages');
      await page.keyboard.press('Enter');
      await places.waitFor({ state: 'detached' });
      await page.waitForFunction(() => document.querySelector('#doc .code textarea')?.selectionStart === 4);

      /* the menu of the field offers them, and no line of it ends in an ellipsis */
      await field.click({ button: 'right', position: { x: 60, y: 30 } });
      const lines = page.locator('body > .menu .mi');
      await lines.filter({ hasText: 'Go to Definition' }).waitFor();
      await lines.filter({ hasText: 'Find Usages' }).waitFor();
      equal(
        (await lines.allTextContents()).some(line => /(\.\.\.|…)\s*$/.test(line)),
        false,
        'no ellipsis',
      );
      await page.keyboard.press('Escape');

      /* Go to Definition leads into the other file, to the name, and Back leads back to where it was asked */
      await row(page, 'store.py').dblclick();
      await tab(page, 'Store').waitFor();
      await field.focus();
      await page.keyboard.press('Control+Home');
      await page.keyboard.type('zebra_marker\n');
      await page.keyboard.press('Control+Home');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Control+b');
      await tab(page, 'Gaps and estimates').waitFor();
      await page.waitForFunction(() => document.querySelector('#doc .code textarea')?.selectionStart === 4);
      await page.keyboard.press('Control+Alt+ArrowLeft');
      await tab(page, 'Store').waitFor();
      await page.waitForFunction(() => document.querySelector('#doc .code textarea')?.selectionStart === 1);
      /* and with Ctrl held, a click on the name leads there as well */
      const box = await field.boundingBox();
      await page.keyboard.down('Control');
      await page.mouse.click(box.x + 30, box.y + 10);
      await page.keyboard.up('Control');
      await tab(page, 'Gaps and estimates').waitFor();

      /* Rename in Code asks the new name beside the old one and lists the files that change; nothing changes when it
         is cancelled, every file changes when it is confirmed, and one Undo takes all of it back (story 8) */
      const listed = await readdir(program.home, { recursive: true });
      const onDisk = async name =>
        readFile(
          join(
            program.home,
            listed.find(one => one.endsWith(join('reading_collector', name)) && !one.includes('.git')),
          ),
          'utf8',
        );
      const renames = async () => {
        await field.focus();
        await field.evaluate(one => one.setSelectionRange(4, 4));
        await page.keyboard.press('Shift+F6');
        await page.locator('.dlg label', { hasText: 'New name for zebra_marker' }).waitFor();
        await page.locator('#rn-n').fill('quagga_marker');
        await page.locator('.dlg button.pri', { hasText: 'Next' }).click();
        await page.locator('.dlg', { hasText: 'Rename zebra_marker to quagga_marker' }).waitFor();
      };
      await renames();
      const changing = page.locator('.dlg .rename-files li');
      equal(await changing.count(), 2, 'the files that change');
      equal(
        (await changing.allTextContents()).map(line => line.replace(/^.*\//, '')),
        ['gaps.py 2 places', 'store.py 1 place'],
        'the places in each',
      );
      await shot(page, 'python-language-rename', page.locator('.dlg'));
      await page.locator('.dlg button', { hasText: 'Cancel' }).click();
      await page.locator('.dlg').waitFor({ state: 'detached' });
      equal((await field.inputValue()).startsWith('def zebra_marker\nzebra_marker\n'), true, 'Cancel changes nothing');
      equal((await onDisk('store.py')).startsWith('zebra_marker\n'), true, 'Cancel changes no other file');
      await renames();
      await page.locator('.dlg button.pri', { hasText: 'Rename' }).click();
      await page.waitForFunction(() =>
        document.querySelector('#doc .code textarea')?.value.startsWith('def quagga_marker\nquagga_marker\n'),
      );
      equal((await onDisk('store.py')).startsWith('quagga_marker\n'), true, 'the other file changed with it');
      await page.locator('#menus button', { hasText: /^Edit$/ }).click();
      const undo = page.locator('body > .menu > .mi', { hasText: /^Undo/ }).first();

      await undo.click();
      await page.waitForFunction(() =>
        document.querySelector('#doc .code textarea')?.value.startsWith('def zebra_marker\nzebra_marker\n'),
      );
      equal((await onDisk('store.py')).startsWith('zebra_marker\n'), true, 'one Undo takes the other file back too');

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

/* In the online version a language whose language service is a program is not served: a Python file opens as it did,
   and the status bar says in one line what its language needs (story 1, scenario 5). Nothing is offered or asked. */
const site = await serve(resolve('dist/pages'));
try {
  await test('in the online version a Python file says that its language needs Plicea on your own computer', async ({
    another,
    errors,
  }) => {
    const page = await (await another()).newPage();
    await page.setViewportSize({ width: 1500, height: 1000 });
    page.setDefaultTimeout(20000);
    errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
    await page.goto(`${site.url}ide/index.html?backend=browser`);
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await row(page, 'Applications').waitFor();
    await expand(page, 'Applications');
    await viewAs(page, 'Reading collector', 'File System');
    await expand(page, 'reading_collector');
    await row(page, 'settings.py').dblclick();
    await page.locator('#doc .code').waitFor();
    const entry = page.locator('#st-language');
    await entry.waitFor();
    equal(await entry.textContent(), 'Python language: needs Plicea on your own computer', 'the status bar');
    await entry.click();
    const lines = page.locator('body > .menu > .mi');
    equal(await lines.count(), 1, 'the lines of its menu');
    equal(
      await lines.first().textContent(),
      'Its language service is a program, which needs Plicea on your own computer.',
      'what the menu says',
    );
    await page.keyboard.press('Escape');
    equal(await page.locator('[data-panel="problems"] .prb', { hasText: 'Python' }).count(), 0, 'findings of it');
  });
} finally {
  await site.close();
}

process.exit(done('tests of the Python language'));
