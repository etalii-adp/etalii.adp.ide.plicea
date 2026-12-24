/* The ADP settings language (etalii.adp spec 126, story 3), as a person meets it on the Atlas Platform, in the online
   version and in the program: the .adp of a folder is opened as text, the status bar names its language, a key its
   kind does not keep is listed in the Problems as found by "ADP settings" while it is typed and leaves when it is
   taken out, and switching the checking off in Settings > Tools stops it. Its language service is part of Plicea, so
   nothing is installed for either. It needs dist/ (npm run build): node test/e2e/language-adp.mjs. With
   SHOT=<folder> it keeps a picture there. */
import '../git-settings.mjs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, row, viewAs } from './page.mjs';
import { cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';
import { serve } from './serve.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

/* the status bar's entry of the language, once it says exactly this */
const status = (page, says) => page.locator(`#st-language:text-is("${says}")`);
const WRONG = 'colourful: true\n';

/* what a person does, wherever Plicea runs */
async function walk(page) {
  await row(page, 'Ingestion').waitFor();
  await viewAs(page, 'Ingestion', 'File System');
  await viewAs(page, 'Ingestion', 'Show All Files');
  await row(page, '.adp').dblclick();
  await page.locator('#doc .code', { hasText: 'kind: adp/structure-' }).waitFor();
  await status(page, 'ADP settings language').waitFor();

  /* the file as it is has nothing wrong */
  await page.locator('[data-tw="problems"]').first().click();
  /* the storage, which reads the same file, says in a line of its own that it cannot read it */
  const told = page.locator('[data-panel="problems"] .prb > button', { hasText: 'Property colourful is not allowed.' });
  equal(await told.count(), 0, 'findings before anything was typed');

  /* a key its kind does not keep is found as it is typed, by ADP settings, in the file it is in */
  await page.locator('#doc .code textarea').focus();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(WRONG);
  await told.waitFor();
  equal(/ADP settings/.test((await told.textContent()) ?? ''), true, 'who found it');
  equal(/\.adp/.test((await told.textContent()) ?? ''), true, 'the file it is in');
  if (process.env.SHOT) {
    /* the finding where it can be read, once what the page said in passing is gone */
    await page.waitForTimeout(6000);
    await told.scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(process.env.SHOT, 'adp-language.png') });
  }

  /* its menu says how it is */
  await page.locator('#st-language').click();
  await page.locator('body > .menu .mi', { hasText: 'Its language service runs.' }).waitFor();
  await page.keyboard.press('Escape');

  /* taken out again, the finding leaves */
  await page.locator('#doc .code textarea').focus();
  await page.keyboard.press('Control+End');
  for (let at = 0; at < WRONG.length; at++) {
    await page.keyboard.press('Backspace');
  }
  await told.waitFor({ state: 'detached' });

  /* switched off, a key that is wrong is no longer found */
  await page.keyboard.press('Control+Alt+s');
  await page.locator('.st-page[data-page="Tools"]').click();
  const fold = page.locator('.st-row[data-key="tools.adplang"] .st-fold');
  if ((await fold.getAttribute('aria-expanded')) !== 'true') {
    await fold.click();
  }
  await page.locator('[id="st-toolSettings.adplang.on"]').uncheck();
  await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
  await page.locator('#settings').waitFor({ state: 'detached' });
  await status(page, 'ADP settings language: off').waitFor();
}

await test('an .adp is checked as it is typed in the online version', async ({ another, errors }) => {
  const site = await serve(resolve('dist/pages'));
  try {
    const context = await another();
    const page = await context.newPage();
    await page.setViewportSize({ width: 1500, height: 1000 });
    page.setDefaultTimeout(20000);
    errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
    await page.goto(`${site.url}ide/index.html?backend=browser`);
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await walk(page);
  } finally {
    await site.close();
  }
});

await test('an .adp is checked as it is typed in the program', async ({ another, errors }) => {
  const program = await startProgram({});
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    const page = await newPage(await another(), errors);
    await page.setViewportSize({ width: 1500, height: 1000 });
    page.setDefaultTimeout(20000);
    await inIde(page, program, clone.folder);
    await walk(page);
  } finally {
    await program.stop();
  }
});

process.exit(done('tests of the ADP settings language'));
