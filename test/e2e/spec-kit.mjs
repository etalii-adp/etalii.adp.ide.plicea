/* The GitHub Spec Kit designer in a browser (etalii.adp spec 112, T018): node test/e2e/spec-kit.mjs

   The example's Spec Kit item opens on its Overview with the counts of its features and tasks; Features lists every
   feature with its stage; a feature opens on its tabs, its spec reads as Markdown and its Tasks tab lists its tasks by
   phase; Copy prompt puts the task and where it is on the clipboard; the online version, which writes no file, lets no box
   be ticked and says why (ticking is tested on real files in spec-kit-real.test.ts); the Constitution reads. It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, row } from './page.mjs';
import { serve } from './serve.mjs';

const ITEM = 'Feature specs';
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
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: site.url });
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
const opened = async page => {
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await row(page, ITEM).click();
  await page.locator('#doc .sk-tiles').waitFor();
  /* the tasks of the features are read after the features themselves, and a feature's stage follows from them */
  await page.waitForFunction(
    () => document.querySelector('#doc .sk-tile[data-tile="tasks"] b')?.textContent.trim() !== '0/0',
  );
};
const view = (page, name) => page.locator(`#doc-over [data-view="${name}"]`).click();
const feature = async (page, folder) => {
  await view(page, 'features');
  await page.locator(`#doc .sk-card[data-feature="${folder}"]`).click();
  await page.locator(`#doc .sk-detail[data-open="${folder}"]`).waitFor();
};
const tab = (page, name) => page.locator('#doc .sk-docbar [role="tab"]', { hasText: name }).first().click();
const menuItem = (page, text) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${text}")`) }).first();
const tileOf = async (page, name) => (await page.locator(`#doc .sk-tile[data-tile="${name}"] b`).innerText()).trim();

await test('the Overview counts the features and the tasks of the example', async page => {
  await opened(page);
  assert((await tileOf(page, 'features')) === '4', `features: ${await tileOf(page, 'features')}`);
  assert((await tileOf(page, 'tasks')) === '9/13', `tasks: ${await tileOf(page, 'tasks')}`);
  assert((await page.locator('#doc .sk-card').count()) === 4, 'four latest features');
});

await test('Features shows each feature at its stage', async page => {
  await opened(page);
  await view(page, 'features');
  const stages = await page
    .locator('#doc .sk-card')
    .evaluateAll(cards =>
      Object.fromEntries(
        cards.map(card => [card.dataset.feature, card.querySelector('[data-stage]')?.getAttribute('data-stage')]),
      ),
    );
  const wanted = {
    'specs/001-outage-map': 'done',
    'specs/002-tariff-classes': 'implementing',
    'specs/003-load-forecast-backtest': 'planned',
    'specs/004-meter-alerts': 'specified',
  };
  for (const [folder, stage] of Object.entries(wanted)) {
    assert(stages[folder] === stage, `${folder} is ${stages[folder]}, not ${stage}: ${JSON.stringify(stages)}`);
  }
});

await test('a feature reads its spec, and its Tasks tab lists the tasks by phase', async page => {
  await opened(page);
  await feature(page, 'specs/002-tariff-classes');
  await page.locator('#doc .sk-reading .mdv-h').first().waitFor();
  await tab(page, 'Tasks');
  await page.locator('#doc .sk-task').first().waitFor();
  assert((await page.locator('#doc .sk-task').count()) === 7, 'seven tasks');
  assert((await page.locator('#doc .sk-phase').count()) >= 2, 'tasks by phase');
});

await test('Copy prompt puts the task and its feature on the clipboard', async page => {
  await opened(page);
  await feature(page, 'specs/002-tariff-classes');
  await tab(page, 'Tasks');
  const task = page.locator('#doc .sk-task').last();
  const id = await task.getAttribute('data-task');
  await task.locator('.sk-task-text').click({ button: 'right' });
  await menuItem(page, 'Copy prompt').click();
  await page.waitForTimeout(300);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert(copied.startsWith(`Implement task ${id} of the Spec Kit feature specs/002-tariff-classes/`), copied);
  assert(copied.includes(`\n\n${id} `), copied);
});

await test('a task is ticked in the online version as on a computer, and Mark done is offered', async page => {
  await opened(page);
  await feature(page, 'specs/002-tariff-classes');
  await tab(page, 'Tasks');
  await page.locator('#doc .sk-task').first().waitFor();
  /* ticking writes one character of tasks.md (spec-kit-real.test.ts); the online version is the program on the examples
     (etalii.adp spec 109), so its boxes are ticked as a project's on a person's computer are */
  const boxes = page.locator('#doc .sk-task input[type="checkbox"]');
  assert((await boxes.count()) === 7, 'a box a task');
  for (const box of await boxes.all()) {
    assert(await box.isEnabled(), 'a box can be ticked');
  }
  assert((await page.locator('#doc .sk-kept').count()) === 0, 'nothing says the boxes cannot be ticked');
  const open = page.locator('#doc .sk-task input[type="checkbox"]:not(:checked)');
  const before = await open.count();
  assert(before > 0, 'a task of the example is open');
  await open.first().click();
  await page.waitForFunction(
    left => document.querySelectorAll('#doc .sk-task input[type="checkbox"]:not(:checked)').length === left,
    before - 1,
  );
  await page.locator('#doc .sk-task .sk-task-text').last().click({ button: 'right' });
  assert((await menuItem(page, 'Mark done').count()) === 1, 'Mark done is in the menu');
  await page.keyboard.press('Escape');
});

await test('the Constitution reads', async page => {
  await opened(page);
  await view(page, 'constitution');
  await page.locator('#doc .sk-reading .mdv-h').first().waitFor();
});

await site.close?.();
await browser.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
