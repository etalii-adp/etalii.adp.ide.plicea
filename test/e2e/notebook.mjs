/* The Jupyter Notebook Editor in a browser (etalii.adp spec 123): node test/e2e/notebook.mjs

   The example notebook opens as its column of cells, its Markdown and its stored outputs, with the HTML table in a
   frame of its own; the keys of Jupyter's command mode add a cell below (B), take a cell into typing (Enter) and out
   of it (Escape), remove it (D D) and bring it back (Z), make it Markdown (M), and Undo takes the last change back;
   what was typed is in the notebook's text. It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, row, shownText } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
let failed = 0;
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};

async function test(name, body) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  try {
    await body(page);
    assert(!errors.length, errors.join('\n'));
    console.log(`ok - ${name}`);
  } catch (error) {
    failed++;
    console.log(
      `not ok - ${name}\n  ${String(error?.stack ?? error)
        .split('\n')
        .join('\n  ')}`,
    );
  } finally {
    await context.close();
  }
}

const ready = page => page.waitForFunction(() => document.documentElement.classList.contains('ready'));
const cells = page => page.locator('#doc .jn-cell');
const opened = async page => {
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  for (const level of ['Data analysis', 'Notebooks']) await expand(page, level);
  await row(page, 'Forecast error analysis').click();
  await page.locator('#doc .jn-column').waitFor();
};
/* the cell count, once it is the one expected */
const counted = (page, count) =>
  page.waitForFunction(n => document.querySelectorAll('#doc .jn-cell').length === n, count);
/* the notebook's text as its Text view shows it, and back to the cells */
const textOf = async page => {
  await page.locator('#dm button[data-dm="text"]').click();
  await page.locator('#doc .code').waitFor();
  const text = await shownText(page);
  await page.locator('#dm button[data-dm="designer"]').click();
  await page.locator('#doc .jn-column').waitFor();
  return text;
};

await test('the example notebook shows its cells, its Markdown and its stored outputs', async page => {
  await opened(page);
  await counted(page, 6);
  assert(
    (await page.locator('#doc .jn-md .mdv-h').first().textContent()).includes('Forecast error analysis'),
    'heading',
  );
  assert(await page.locator('#doc .jn-outputs').first().isVisible(), 'outputs are shown');
  assert((await page.locator('#doc .jn-outputs iframe').count()) >= 1, 'the HTML table is in a frame');
  assert((await page.locator('#doc .jn-outputs img').count()) >= 1, 'the chart is shown');
  assert((await page.locator('#doc .jn-toc-entry').count()) >= 2, 'the headings are listed');
});

await test('the keys of command mode add, type, remove, bring back and retype a cell, and Undo takes it back', async page => {
  await opened(page);
  await counted(page, 6);
  await cells(page).nth(1).locator('.jn-prompt').click();
  await page.keyboard.press('b');
  await counted(page, 7);
  await page.keyboard.press('Enter');
  await page.locator('#doc textarea.jn-typed').waitFor();
  await page.keyboard.type('answer = 42');
  await page.keyboard.press('Escape');
  await page.locator('#doc textarea.jn-typed').waitFor({ state: 'detached' });
  await page.waitForTimeout(300);
  assert((await textOf(page)).includes('answer = 42'), 'what was typed is in the notebook');

  await cells(page).nth(2).locator('.jn-prompt').click();
  await page.keyboard.press('d');
  await page.keyboard.press('d');
  await counted(page, 6);
  await page.keyboard.press('z');
  await counted(page, 7);
  assert((await cells(page).nth(2).textContent()).includes('answer = 42'), 'the cell came back where it was');

  await cells(page).nth(2).locator('.jn-prompt').click();
  await page.keyboard.press('m');
  await page.waitForFunction(() => document.querySelectorAll('#doc .jn-cell')[2]?.querySelector('.jn-md'));
  await page.keyboard.press('ControlOrMeta+z');
  await page.waitForFunction(() => !document.querySelectorAll('#doc .jn-cell')[2]?.querySelector('.jn-md'));
});

await browser.close();
await site.close();
if (failed) process.exit(1);
