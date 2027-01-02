/* The ADP settings language (etalii.adp spec 126, story 3), as a person meets it on the Atlas Platform, in the online
   version and in the program: the .adp of a folder is opened as text, the status bar names its language, a key its
   kind does not keep is listed in the Problems as found by "ADP settings" while it is typed, underlined where it is
   and said under the pointer, and leaves when it is taken out, a key is described and completed, what the schema of
   its kind does not allow is found in the saved file by the service too, and switching the checking off in Settings >
   Tools stops it. Its language service is part of Plicea, so nothing is installed for either. It needs dist/ (npm run
   build): node test/e2e/language-adp.mjs. With SHOT=<folder> it keeps a picture there. */
import '../git-settings.mjs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, pageDrawn, restOn, row, viewAs } from './page.mjs';
import { cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';
import { serve } from './serve.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

/* the status bar's entry of the language, once it says exactly this */
const status = (page, says) => page.locator(`#st-language:text-is("${says}")`);
const WRONG = 'colorful: true\n';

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
  const told = page.locator('[data-panel="problems"] .prb > button', { hasText: 'Property colorful is not allowed.' });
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

  /* it is underlined where it is, and said where the pointer rests on it */
  const field = page.locator('#doc .code textarea');
  const mark = page.locator('#doc .code .marks i.error');
  await mark.waitFor();
  equal(await mark.evaluate(one => one.textContent.length), WRONG.indexOf(':'), 'how many letters are underlined');
  const said = page.locator('body > .code-help.said');
  await restOn(page, mark, said.locator('.found.error', { hasText: 'Property colorful is not allowed.' }));
  /* a key its kind keeps is described by what its schema says of it */
  const kind = page.locator('#doc .code .lines > div', { hasText: /^kind:/ });
  await restOn(page, kind, said.locator('pre', { hasText: 'The kind of an element' }), { x: 70 });
  const key = await kind.boundingBox();
  await page.mouse.move(key.x + 500, key.y + 300);
  await said.waitFor({ state: 'detached' });

  /* what can be written shows while a key is typed, narrowed to what was typed, and Enter puts it in as one Undo */
  await field.focus();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('sho');
  const offered = page.locator('body > .code-help.offered');
  await offered.locator('[role="option"].on', { hasText: 'showAllFiles' }).waitFor();
  equal(await offered.locator('[role="option"]').count(), 1, 'only what begins as was typed');
  await page.keyboard.press('Enter');
  await offered.waitFor({ state: 'detached' });
  equal((await field.inputValue()).endsWith(`${WRONG}showAllFiles: `), true, 'what Enter put in');
  await page.keyboard.press('Control+z');
  equal((await field.inputValue()).endsWith(`${WRONG}sho`), true, 'one Undo takes it back');
  /* what Undo put back is selected, so one Backspace takes it out */
  await page.keyboard.press('Backspace');
  equal((await field.inputValue()).endsWith(`}\n${WRONG}`), true, 'what was typed is out, and nothing else');
  await offered.waitFor({ state: 'detached' });

  /* nothing is offered that its language service does not offer: where a name is defined and used */
  await page.keyboard.press('Alt+F7');
  await page.keyboard.press('Control+b');
  await field.click({ button: 'right', position: { x: 20, y: 70 } });
  await page.locator('body > .menu .mi', { hasText: 'Show Description' }).waitFor();
  equal(await page.locator('body > .menu .mi.dis', { hasText: 'Go to Definition' }).count(), 1, 'no definitions');
  equal(await page.locator('body > .menu .mi.dis', { hasText: 'Find Usages' }).count(), 1, 'no usages');
  equal(await page.locator('body > .code-help').count(), 0, 'nothing shows for a key of what is not offered');
  await page.keyboard.press('Escape');

  /* its menu says how it is */
  await page.locator('#st-language').click();
  await page.locator('body > .menu .mi', { hasText: 'Its language service runs.' }).waitFor();
  await page.keyboard.press('Escape');

  /* taken out again, the finding leaves */
  await page.locator('#doc .code textarea').focus();
  await page.keyboard.press('Control+End');
  for (const letter of WRONG) {
    await page.keyboard.press('Backspace');
  }
  await told.waitFor({ state: 'detached' });

  /* switched off, a key that is wrong is no longer found */
  await page.keyboard.press('Control+Alt+s');
  await page.locator('.st-page[data-page="Tools"]').click();
  const fold = page.locator('.st-row[data-key="tools.language-adp"] .st-fold');
  if ((await fold.getAttribute('aria-expanded')) !== 'true') {
    await fold.click();
  }
  await page.locator('[id="st-toolSettings.language-adp.on"]').uncheck();
  await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
  await page.locator('#settings').waitFor({ state: 'detached' });
  await status(page, 'ADP settings language: off').waitFor();

  /* what the schema of its kind does not allow is found in the saved file without it, by the check the service makes of
     every .adp of the project, in the online version as well */
  const checked = page.locator('[data-panel="problems"] .prb > button', { hasText: 'accepts[0] must match pattern' });
  const text = await field.inputValue();
  await field.fill(text.replace(/^accepts: .*$/m, 'accepts: [nonsense]'));
  await checked.waitFor();
  await field.fill(text);
  await checked.waitFor({ state: 'detached' });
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
    await pageDrawn(page);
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
