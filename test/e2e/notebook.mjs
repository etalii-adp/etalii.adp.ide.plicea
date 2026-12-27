/* The Jupyter Notebook Editor in a browser (etalii.adp spec 123): node test/e2e/notebook.mjs

   The example notebook opens as its column of cells, its Markdown and its stored outputs, with the HTML table in a
   frame of its own; the keys of Jupyter's command mode add a cell below (B), take a cell into typing (Enter) and out
   of it (Escape), remove it (D D) and bring it back (Z), make it Markdown (M), and Undo takes the last change back;
   what was typed is in the notebook's text. It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, quiet, row, shownText } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
let failed = 0;
const assert = (ok, message) => {
  if (!ok) {
    throw new Error(message);
  }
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
  for (const level of ['Data analysis', 'Notebooks']) {
    await expand(page, level);
  }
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

await test('a cell dragged from the Toolbox or by its handle lands where the line shows', async page => {
  await opened(page);
  await counted(page, 6);
  const middleOf = async locator => {
    const box = await locator.boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  /* the gap between the first and the second cell */
  const gap = async () => {
    const one = await cells(page).nth(0).boundingBox();
    const two = await cells(page).nth(1).boundingBox();
    return { x: one.x + one.width / 2, y: (one.y + one.height + two.y) / 2 };
  };
  /* the second cell, dragged by its handle, before the first: both in sight, as a drag does not scroll */
  await page.locator('#doc .jn-column').evaluate(column => (column.scrollTop = 0));
  const second = await cells(page).nth(1).boundingBox();
  const first = await cells(page).nth(0).boundingBox();
  await page.mouse.move(second.x + 200, second.y + 10);
  const handle = await middleOf(cells(page).nth(1).locator('.jn-handle'));
  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  await page.mouse.move(handle.x + 10, handle.y - 5, { steps: 5 });
  await page.mouse.move(first.x + 200, first.y + 5, { steps: 10 });
  await page.locator('#doc .jn-cell.jn-land').waitFor();
  assert((await cells(page).nth(0).getAttribute('class')).includes('jn-land'), 'the line is not before the first cell');
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector('#doc .jn-cell')?.classList.contains('jn-code'));
  assert((await page.locator('#doc .jn-land, #doc .jn-land-after').count()) === 0, 'the line stays after the drop');

  /* a raw cell from the Toolbox, between the first and the second cell, once the move is written: the Toolbox takes
     a drop only for the document it was offered for, and a document written anew offers again */
  await quiet(page);
  if (!/\bon\b/.test((await page.locator('[data-tw="toolbox"]').getAttribute('class')) ?? '')) {
    await page.locator('[data-tw="toolbox"]').click();
  }
  const entry = page.locator('#toolbox [data-entry="cell:raw"]');
  const from = await middleOf(entry);
  const to = await gap();
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x - 40, from.y, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.locator('#doc .jn-cell.jn-land').waitFor();
  assert(
    (await cells(page).nth(1).getAttribute('class')).includes('jn-land'),
    'the line is not before the second cell',
  );
  await page.mouse.up();
  await counted(page, 7);
  assert((await cells(page).nth(1).getAttribute('class')).includes('jn-raw'), 'the raw cell did not land second');
  assert((await page.locator('#doc .jn-land, #doc .jn-land-after').count()) === 0, 'the line stays after the drop');
});

/* the prompts of the code cells, as [n]: */
const prompts = page => page.$$eval('#doc .jn-cell.jn-code .jn-prompt', all => all.map(one => one.textContent.trim()));
/* runs every cell and waits until the last one ran; answers how long it took */
const ranAll = async (page, within) => {
  const from = Date.now();
  await page.locator('#doc .jn-run-button[aria-label="Run All Cells"]').click();
  await page.waitForFunction(
    () =>
      document.querySelector('#doc .jn-status')?.dataset.status === 'idle' &&
      !document.querySelector('#doc .jn-queued'),
    undefined,
    { timeout: within },
  );
  return Date.now() - from;
};

await test('notebook: run in the page', async page => {
  await opened(page);
  await counted(page, 6);
  assert((await page.locator('#doc .jn-status').getAttribute('data-status')) === 'none', 'nothing runs on opening');
  /* what the notebook saved its last run printed, which a run in the page prints again: its data are made with a seed */
  const kinds = () =>
    page.$$eval('#doc .jn-cell.jn-code', all =>
      all.map(one => [...one.querySelectorAll('.jn-output-list > *')].map(output => output.className).join(' ')),
    );
  const savedKinds = await kinds();
  const printed = () =>
    page.$$eval('#doc .jn-cell.jn-code', all =>
      [all[0], all[3]].map(one => one.querySelector('.jn-outputs')?.textContent),
    );
  const saved = await printed();
  /* SC-006: the example runs to its end in under 30 s the first time, Python and its packages loaded */
  const first = await ranAll(page, 30_000);
  assert(
    (await prompts(page)).join(' ') === '[1]: [2]: [3]: [4]:',
    `the counts of the first run: ${await prompts(page)}`,
  );
  const again = await printed();
  assert(again[1].includes('Mean error over all hours'), `the last cell's output: ${again[1]}`);
  assert(
    JSON.stringify(again) === JSON.stringify(saved),
    `what was printed: ${again} where the notebook saved ${saved}`,
  );
  assert(
    JSON.stringify(await kinds()) === JSON.stringify(savedKinds),
    `the outputs of the cells: ${JSON.stringify(await kinds())} where the notebook saved ${JSON.stringify(savedKinds)}`,
  );
  assert((await page.locator('#doc .jn-cell.jn-code').nth(1).locator('.jn-outputs iframe').count()) === 1, 'the table');
  assert((await page.locator('#doc .jn-cell.jn-code').nth(2).locator('.jn-outputs img').count()) === 1, 'the chart');
  assert((await page.locator('#doc .jn-timed').count()) === 4, 'how long each cell took is shown');
  /* and under 5 s the second time */
  const second = await ranAll(page, 5_000);
  assert(
    (await prompts(page)).join(' ') === '[5]: [6]: [7]: [8]:',
    `the counts of the second run: ${await prompts(page)}`,
  );
  console.log(`  first run ${first} ms, second ${second} ms`);
  /* each cell's outputs are one step of Undo */
  await page.locator('#doc .jn-column').focus();
  await page.keyboard.press('ControlOrMeta+z');
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('#doc .jn-cell.jn-code .jn-prompt')]
        .map(one => one.textContent.trim())
        .join(' ') === '[5]: [6]: [7]: [4]:',
  );
});

await test('a cell typed in runs with Shift+Enter, and an error stops Run All', async page => {
  await opened(page);
  await counted(page, 6);
  await cells(page).nth(5).locator('.jn-prompt').click();
  await page.keyboard.press('b');
  await counted(page, 7);
  await page.keyboard.press('Enter');
  await page.locator('#doc textarea.jn-typed').waitFor();
  await page.keyboard.type('print(6 * 7)');
  await page.keyboard.press('Shift+Enter');
  await page.waitForFunction(
    () => document.querySelectorAll('#doc .jn-cell')[6]?.querySelector('.jn-outputs')?.textContent.includes('42'),
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForFunction(
    () => document.querySelectorAll('#doc .jn-cell')[6]?.querySelector('.jn-prompt')?.textContent.trim() === '[1]:',
  );
  /* Shift+Enter chose the cell below, a new one where there was none */
  await counted(page, 8);

  /* a cell that fails stops Run All: the cells after it are not run */
  await cells(page).nth(1).locator('.jn-prompt').click();
  await page.keyboard.press('Enter');
  await page.locator('#doc textarea.jn-typed').waitFor();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('raise ValueError("stop here")');
  await page.keyboard.press('Escape');
  await page.locator('#doc textarea.jn-typed').waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.querySelectorAll('#doc .jn-cell')[1]?.textContent.includes('stop here'));
  await ranAll(page, 15_000);
  const failedOutput = await cells(page).nth(1).locator('.jn-outputs').textContent();
  assert(failedOutput.includes('ValueError') && failedOutput.includes('stop here'), `the error: ${failedOutput}`);
  const after = (await prompts(page)).slice(1);
  assert(after.join(' ') === '[2]: [3]: [4]: [1]: [ ]:', `the cells after the error kept their counts: ${after}`);
});

/* FR-063, SC-005: a person new to Plicea opens the Science area's notebook in the online version, runs it with nothing
   installed and gets what it saved (FR-066), changes a cell and runs it, follows its link to a sheet of the area, and
   the Problems say nothing of it */
await test('notebook: first use', async page => {
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await expand(page, 'Science');
  await row(page, 'Charging load on the depot feeder').click();
  await page.locator('#doc .jn-column').waitFor();
  await counted(page, 9);
  const code = page.locator('#doc .jn-cell.jn-code');
  const outputsOf = () => code.evaluateAll(all => all.map(one => one.querySelector('.jn-outputs')?.textContent ?? ''));
  const saved = await outputsOf();
  assert(saved[0].includes('Highest net load: 410 kW'), `what the notebook saved: ${saved[0]}`);
  await ranAll(page, 45_000);
  const again = await outputsOf();
  /* the run stops at the cell that raises, as the notebook saved it */
  assert(
    (await prompts(page)).join(' ') === '[1]: [2]: [3]: [4]: [5]:',
    `the counts of the run: ${await prompts(page)}`,
  );
  for (const at of [0, 3, 4]) {
    assert(again[at] === saved[at], `cell ${at + 1} gave ${again[at]} where the notebook saved ${saved[at]}`);
  }
  assert((await code.nth(1).locator('.jn-outputs iframe').count()) === 1, 'the table');
  assert((await code.nth(2).locator('.jn-outputs img').count()) === 1, 'the chart');

  /* a larger transformer, and the check passes */
  await code.nth(4).locator('.jn-prompt').click();
  await page.keyboard.press('Enter');
  await page.locator('#doc textarea.jn-typed').waitFor();
  await page.keyboard.press('ControlOrMeta+Home');
  await page.keyboard.press('End');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Backspace');
  }
  await page.keyboard.type('500');
  await page.keyboard.press('Shift+Enter');
  await page.waitForFunction(
    () =>
      document
        .querySelectorAll('#doc .jn-cell.jn-code')[4]
        ?.querySelector('.jn-outputs')
        ?.textContent.includes('431 kVA of 500'),
    undefined,
    { timeout: 15_000 },
  );

  await page.locator('[data-tw="problems"]').first().click();
  await page.waitForTimeout(500);
  const found = await page.locator('[data-panel="problems"] .prb', { hasText: 'Charging load' }).count();
  assert(found === 0, `the Problems list ${found} findings of the notebook`);

  /* its link opens the sheet it names */
  await page.locator('#doc .jn-md a', { hasText: 'Losses on a feeder' }).click();
  await page.locator('#doc .jn-column').waitFor({ state: 'detached' });
});

await browser.close();
await site.close();
if (failed) {
  process.exit(1);
}
