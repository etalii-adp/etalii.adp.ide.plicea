/* The context menus of the Explorer that name files (Peter, 2026-12-15), where Plicea runs in a browser as at plicea.net
   and in the desktop app: node test/e2e/file-menus.mjs

   Rename gives an item another name and leaves its file as it is; Rename File gives the file another name on disk and
   leaves the item's name as it is; New > File makes an empty file in the folder of the File System view, above what
   the level takes of the tools; and Open In shows a file or a folder in the computer's file manager, or opens it with
   the program the computer opens it with, in the desktop app and nowhere else. It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, pageDrawn, row, typed } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
const YAML = 'smart-meter-readings.source.yaml';
let failed = 0;
const assert = (ok, message) => {
  if (!ok) {
    throw new Error(message);
  }
};

/* the online version in a page of its own; setUp runs before the page's scripts, as the desktop app's do */
async function test(name, body, setUp = () => undefined) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await context.addInitScript(setUp);
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  try {
    await page.goto(site.url + 'ide/index.html?backend=browser');
    await pageDrawn(page);
    await body(page);
    assert(!errors.length, errors.join('\n'));
    console.log(`ok - ${name}`);
  } catch (error) {
    failed++;
    console.log(
      `not ok - ${name}\n  ${String(error?.stack ?? error)
        .split('\n')
        .join(' | ')}`,
    );
  } finally {
    await context.close();
  }
}

const menuItem = (page, text) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${text}")`) }).first();
const subItem = (page, parent, text) =>
  menuItem(page, parent)
    .locator('.menu > .mi', { has: page.locator(`:scope > span:text-is("${text}")`) })
    .first();
/* the labels of the submenu of an entry of a context menu, in their order */
const subLabels = async (page, parent) => {
  await menuItem(page, parent).click();
  return menuItem(page, parent).locator(':scope > .menu > .mi > span:not(.lead)').allTextContents();
};
/* the File System view of the project, with the sources of the ingestion open */
async function fileSystem(page) {
  await page.locator('#tree .row').first().click({ button: 'right' });
  await menuItem(page, 'View As').click();
  await subItem(page, 'View As', 'File System').click();
  await row(page, 'sources').waitFor();
  await expand(page, 'sources');
}
/* a name typed in the dialog that asks for one, over what it holds */
async function named(page, name) {
  const field = page.locator('.dlg #fn-n');
  await field.waitFor();
  await field.fill(name);
  await page.click('.dlg .btn.pri');
}

await test('New > File makes an empty file in a folder, and Rename File gives it another name', async page => {
  await fileSystem(page);
  await row(page, 'sources').click({ button: 'right' });
  await menuItem(page, 'New').click();
  await subItem(page, 'New', 'File').click();
  await named(page, 'notes.txt');
  await row(page, 'notes.txt').waitFor();
  await row(page, 'notes.txt').click({ button: 'right' });
  await menuItem(page, 'Rename File').click();
  const field = page.locator('.dlg #fn-n');
  assert((await field.inputValue()) === 'notes.txt', `the dialog holds ${await field.inputValue()}`);
  /* the part before the ending is chosen, as an IDE has it */
  const chosen = await field.evaluate(input => [input.selectionStart, input.selectionEnd]);
  assert(JSON.stringify(chosen) === '[0,5]', `${chosen} is chosen`);
  await named(page, 'remarks.txt');
  await row(page, 'remarks.txt').waitFor();
  assert(!(await row(page, 'notes.txt').count()), 'notes.txt is still there');
  /* what Plicea keeps keeps its name */
  await row(page, '.adp').first().click({ button: 'right' });
  assert(
    (await menuItem(page, 'Rename File').getAttribute('class')).includes('dis') ||
      (await menuItem(page, 'Rename File').getAttribute('aria-disabled')) === 'true',
    'Rename File is offered for .adp',
  );
});

await test('the New menu of a level in the File System view offers a file above the tools it takes', async page => {
  await fileSystem(page);
  await page.locator('#tree .row').first().click({ button: 'right' });
  const labels = await subLabels(page, 'New');
  assert(labels[0] === 'File' && labels.length > 1, `New offers ${labels.join(', ')}`);
  await page.keyboard.press('Escape');
  /* the logical view offers the tools alone */
  await page.locator('#tree .row').first().click({ button: 'right' });
  await menuItem(page, 'View As').click();
  await subItem(page, 'View As', 'Logical Structure').click();
  await row(page, 'Ingestion').waitFor();
  await page.locator('#tree .row').first().click({ button: 'right' });
  assert(!(await subLabels(page, 'New')).includes('File'), 'the logical view offers a plain file');
});

await test('Rename gives an item another name and its file keeps its own; Rename File renames the file alone', async page => {
  /* the File System view shows an item by the name of its file */
  await fileSystem(page);
  await row(page, YAML).click();
  await page.keyboard.press('F2');
  const name = page.locator('#rn');
  assert((await name.inputValue()) === 'Smart meter readings', `its name is ${await name.inputValue()}`);
  await name.fill('Meter readings');
  await page.keyboard.press('Enter');
  await name.waitFor({ state: 'detached' });
  /* it keeps its file */
  await row(page, YAML).click({ button: 'right' });
  await menuItem(page, 'Rename File').click();
  const field = page.locator('.dlg #fn-n');
  assert((await field.inputValue()) === YAML, `its file is ${await field.inputValue()}`);
  await named(page, 'meter-readings.source.yaml');
  await row(page, 'meter-readings.source.yaml').waitFor();
  /* and keeps its name */
  await row(page, 'meter-readings.source.yaml').click();
  await page.keyboard.press('F2');
  assert((await name.inputValue()) === 'Meter readings', `its name after Rename File is ${await name.inputValue()}`);
  await page.keyboard.press('Escape');
});

await test('a browser offers no Open In', async page => {
  await fileSystem(page);
  for (const one of ['sources', YAML, '.adp']) {
    await row(page, one).first().click({ button: 'right' });
    await menuItem(page, 'Rename File').waitFor();
    assert(!(await menuItem(page, 'Open In').count()), `a browser offers Open In for ${one}`);
    await page.keyboard.press('Escape');
  }
});

await test(
  'the desktop app opens a file or a folder in the file manager or with its program, and says in the Problems what it could not',
  async page => {
    /* an item of the Logical Structure view has it too, and a level does (Peter, 2027-01-02) */
    for (const one of ['Ingestion', 'Meter readings to Bronze']) {
      await row(page, one).first().click({ button: 'right' });
      await menuItem(page, 'Open In').click();
      await subItem(page, 'Open In', 'Explorer').click();
    }
    const logical = await page.evaluate(() => window.asked.splice(0));
    assert(logical.length === 2, `in the Logical Structure view the app was asked ${JSON.stringify(logical)}`);
    assert(logical[0][1].endsWith('/ingestion'), `then ${logical[0]}`);
    assert(/\/pipelines\/[^/]+$/.test(logical[1][1]), `then ${logical[1]}`);
    await fileSystem(page);
    await row(page, 'sources').click({ button: 'right' });
    const labels = await subLabels(page, 'Open In');
    assert(
      JSON.stringify(labels) === JSON.stringify(['Explorer', 'Open in Associated Application']),
      `Open In offers ${labels.join(', ')}`,
    );
    await subItem(page, 'Open In', 'Explorer').click();
    await row(page, YAML).click({ button: 'right' });
    await menuItem(page, 'Open In').click();
    await subItem(page, 'Open In', 'Open in Associated Application').click();
    const asked = await page.evaluate(() => window.asked);
    assert(asked.length === 2, `the app was asked ${JSON.stringify(asked)}`);
    assert(asked[0][0] === 'reveal' && asked[0][1].endsWith('/ingestion/sources'), `then ${asked[0]}`);
    assert(asked[1][0] === 'open' && asked[1][1].endsWith(`/sources/${YAML}`), `then ${asked[1]}`);
    /* what the app could not do is said in the Problems */
    await page.evaluate(() => (window.refuse = 'It is not on this computer.'));
    await row(page, YAML).click({ button: 'right' });
    await menuItem(page, 'Open In').click();
    await subItem(page, 'Open In', 'Explorer').click();
    await page
      .locator('[data-panel="problems"] .prb, .toast', { hasText: 'It is not on this computer.' })
      .first()
      .waitFor({ state: 'attached' });
  },
  () => {
    window.asked = [];
    window.refuse = '';
    window.pliceaApp = {
      run: () => undefined,
      platform: 'win32',
      update: () => Promise.resolve(),
      onUpdate: () => undefined,
      updateEvery: () => undefined,
      reveal: path => {
        window.asked.push(['reveal', path]);
        return Promise.resolve(window.refuse);
      },
      openPath: path => {
        window.asked.push(['open', path]);
        return Promise.resolve(window.refuse);
      },
    };
  },
);

await browser.close();
site.close?.();
process.exit(failed ? 1 : 0);
