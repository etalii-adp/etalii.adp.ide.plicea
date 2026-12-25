/* The ADP tool language (etalii.adp spec 126, story 7, FR-040), as a person meets it. In the program, on a tool
   description of two files in a repository of the Atlas Platform: the part is opened as its text, the status bar
   names its language, nothing is found in it as it is, a word its language does not take is listed in the Problems as
   found by "ADP tool language" while it is typed and leaves when it is taken out, and Go to Definition leads from a
   name in the part to where the root defines it. In the online version: a description added as a file is checked the
   same, by the same language service, which is downloaded when the first `.atd` file is shown and not before
   (SC-006). The language service is part of Plicea, so nothing is installed. It needs dist/ (npm run build):
   node test/e2e/language-atd.mjs. With SHOT=<folder> it keeps a picture there. */
import '../git-settings.mjs';
import { copyFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, row, viewAs } from './page.mjs';
import { cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';
import { serve } from './serve.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const EXAMPLES = resolve('src/tools/languages/language-atd/0.0.1/tests/examples');
const status = (page, says) => page.locator(`#st-language:text-is("${says}")`);
const tab = (page, name) => page.locator(`#tabs .tab.on .tab-name:text-is("${name}")`);
const field = page => page.locator('#doc .code textarea');
const told = (page, says) => page.locator('[data-panel="problems"] .prb > button', { hasText: says });
const menuItem = (page, text) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${text}")`) }).first();
/* the first build of the language service's tables takes a few seconds */
const SLOW = { timeout: 60000 };

await test('a tool description of two files is checked as it is typed, and a name leads to its definition', async ({
  another,
  errors,
}) => {
  const program = await startProgram({});
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    for (const name of ['mindmap.atd', 'mindmap.notation.atd', 'mindmap.trace.json']) {
      await copyFile(join(EXAMPLES, name), join(program.home, 'smart-meter-hub', name));
    }
    const page = await newPage(await another(), errors);
    await page.setViewportSize({ width: 1500, height: 1000 });
    page.setDefaultTimeout(20000);
    await inIde(page, program, clone.folder);
    await row(page, 'Applications').waitFor();
    await expand(page, 'Applications');
    await viewAs(page, 'Smart Meter Hub', 'File System');
    await row(page, 'mindmap.notation.atd').dblclick();
    await page.locator('#doc .code').waitFor();
    await status(page, 'ADP tool language').waitFor();

    /* a word the language does not take is found while it is typed, by the language, in the file */
    await page.locator('[data-tw="problems"]').first().click();
    await field(page).focus();
    await page.keyboard.press('Control+End');
    await page.keyboard.type('\nnotaword\n');
    const found = told(page, 'Found `notaword`');
    await found.waitFor(SLOW);
    equal(/ADP tool language/.test((await found.textContent()) ?? ''), true, 'who found it');
    equal(/mindmap\.notation\.atd/.test((await found.textContent()) ?? ''), true, 'the file it is in');
    /* nothing else is: the root it is a part of, and what that imports, were read from beside it */
    equal(await told(page, 'ADP tool language').count(), 1, 'the findings of the language');
    await page.locator('#doc .code .marks i.error').first().waitFor();
    if (process.env.SHOT) {
      await found.scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(process.env.SHOT, 'atd-language.png') });
    }
    /* taken out again, the finding leaves */
    for (let at = 0; at < '\nnotaword\n'.length; at++) {
      await page.keyboard.press('Backspace');
    }
    await found.waitFor({ state: 'detached', ...SLOW });

    /* Go to Definition leads from the element type the notation draws to where the root defines it */
    const at = await field(page).evaluate(one => {
      const offset = one.value.indexOf('node Node {') + 'node N'.length;
      one.setSelectionRange(offset, offset);
      return offset;
    });
    equal(at > 6, true, 'the notation draws the element type');
    await page.keyboard.press('Control+b');
    await tab(page, 'mindmap.atd').waitFor(SLOW);
    await page.waitForFunction(() => {
      const one = document.querySelector('#doc .code textarea');
      return !!one && one.value.slice(one.selectionStart).startsWith('Node {');
    });
  } finally {
    await program.stop();
  }
});

const WORKER = /\/language-atd@[^/]+\/worker\.js/;
const site = await serve(resolve('dist/pages'));
try {
  await test('a tool description is checked in the online version, by a language service loaded when it is shown', async ({
    another,
    errors,
  }) => {
    const requests = [];
    const context = await another();
    const page = await context.newPage();
    await page.setViewportSize({ width: 1500, height: 1000 });
    page.setDefaultTimeout(20000);
    errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
    page.on('request', request => requests.push(request.url()));
    await page.goto(`${site.url}ide/index.html?backend=browser`);
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await row(page, 'Documentation').waitFor();
    await page.locator('[data-tw="problems"]').first().click();

    /* a file of the language, added in the File System view */
    await page.locator('#tree .row').first().click({ button: 'right' });
    await menuItem(page, 'View As').click();
    await menuItem(page, 'View As')
      .locator('.menu > .mi', { has: page.locator(':scope > span:text-is("File System")') })
      .first()
      .click();
    await row(page, 'sources').waitFor();
    await row(page, 'sources').click({ button: 'right' });
    await menuItem(page, 'New').click();
    await menuItem(page, 'New')
      .locator('.menu > .mi', { has: page.locator(':scope > span:text-is("File")') })
      .first()
      .click();
    await page.locator('.dlg #fn-n').fill('notes.atd');
    equal(requests.filter(url => WORKER.test(url)).length, 0, 'the language service before a file of it is shown');
    await page.click('.dlg .btn.pri');
    await expand(page, 'sources');
    await row(page, 'notes.atd').dblclick();
    await field(page).waitFor();
    await status(page, 'ADP tool language').waitFor();

    await field(page).focus();
    await page.keyboard.insertText('atd 0.1\neditor example/notes version "0.1.0" {\n  labl "Notes"\n}\n');
    const found = told(page, 'Found `labl`');
    await found.waitFor(SLOW);
    equal(/ADP tool language/.test((await found.textContent()) ?? ''), true, 'who found it');
    equal(requests.filter(url => WORKER.test(url)).length, 1, 'the language service, once a file of it is shown');
    await page.keyboard.press('Control+a');
    await page.keyboard.insertText('atd 0.1\neditor example/notes version "0.1.0" {\n  label "Notes"\n}\n');
    await found.waitFor({ state: 'detached', ...SLOW });
  });
} finally {
  await site.close();
}

process.exit(done('tests of the ADP tool language'));
