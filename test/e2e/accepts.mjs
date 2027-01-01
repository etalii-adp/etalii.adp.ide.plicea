/* The accepted tools of a level (etalii.adp spec 110, contracts/accepts-popup.md): node test/e2e/accepts.mjs

   The context menu of a level opens a popup of the kinds a person may add to it; checking one offers it at once in
   the Explorer's New, Undo takes it back, unchecking a kind the level holds items of says they stay, and the entry is
   disabled on a level read through a link. It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { chooseNew, errorsTo, pageDrawn, row, typed } from './page.mjs';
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
const ACCEPTED = 'Accepted Tools';
const popupOf = async (page, name) => {
  await row(page, name).click({ button: 'right' });
  await menuItem(page, ACCEPTED).click();
  const popup = page.locator('.apick');
  await popup.waitFor();
  return popup;
};
const box = (popup, label) => popup.locator('.ap-kind', { hasText: new RegExp(`^${label}$`) }).locator('input');
/* the kinds the Explorer's New of a level offers */
const offered = async (page, name) => {
  await row(page, name).click({ button: 'right' });
  const item = menuItem(page, 'New');
  await item.hover();
  const labels = await item.locator('.menu .mi').allInnerTexts();
  await page.keyboard.press('Escape');
  return labels;
};
/* whether New of a level offers a kind once what was just changed holds: the change reaches the storage and comes back
   on its own time, and the submenu is drawn after the hover, so it is asked again until it says so or two seconds passed */
const offersSoon = async (page, name, label, wanted) => {
  const until = Date.now() + 2000;
  for (;;) {
    const now = (await offered(page, name)).includes(label);
    if (now === wanted || Date.now() > until) {
      return now;
    }
    await page.waitForTimeout(100);
  }
};

await test('checking a kind offers it in New at once, and Undo takes it back', async page => {
  assert(!(await offered(page, 'Ingestion')).includes('Mind map'), 'A mind map is offered before it is accepted');
  const popup = await popupOf(page, 'Ingestion');
  await page.locator('#ap-q').fill('mind');
  assert((await popup.locator('.ap-kind').count()) === 1, 'the filter keeps one kind');
  await box(popup, 'Mind map').check();
  await page.waitForFunction(() => document.querySelector('.apick input:checked'));
  /* no system tool is listed: what holds them is a rule of the system */
  await page.locator('#ap-q').fill('');
  for (const system of ['Area', 'Group', 'File', 'Link', 'Solution']) {
    assert(!(await box(popup, system).count()), `${system} is listed`);
  }
  await page.keyboard.press('Escape');
  assert(await offersSoon(page, 'Ingestion', 'Mind map', true), 'A mind map is not offered once it is accepted');
  await page.locator('#menus button', { hasText: /^Edit$/ }).click();
  await page.locator('body > .menu > .mi', { hasText: /^Undo/ }).first().click();
  await page.waitForFunction(() => !document.querySelector('body > .menu'));
  assert(!(await offersSoon(page, 'Ingestion', 'Mind map', false)), 'A mind map is still offered after Undo');
});

await test('New nests the tools by what they are for, and adds the one that is chosen', async page => {
  await row(page, 'Documentation').click({ button: 'right' });
  const entry = menuItem(page, 'New');
  await entry.hover();
  const lines = await entry.locator(':scope > .menu > .mi > .lead + span').allTextContents();
  assert(lines[0] === 'Search' && lines.includes('Group'), `New starts with ${lines.join(', ')}`);
  assert(lines.includes('Write and read') && !lines.includes('Markdown document'), `New holds ${lines.join(', ')}`);
  await page.keyboard.press('Escape');
  await row(page, 'Documentation').click({ button: 'right' });
  await chooseNew(page, 'Markdown document');
  await typed(page, 'From a group');
  await page.keyboard.press('Enter');
  await row(page, 'From a group').waitFor();
});

await test('Search of New finds a tool by its name and by what it is for, and Enter adds it', async page => {
  await row(page, 'Documentation').click({ button: 'right' });
  await chooseNew(page, 'Search');
  const popup = page.locator('.apick');
  const lines = popup.locator('.ap-kind');
  const all = await lines.count();
  await page.waitForFunction(() => document.activeElement?.id === 'ap-q');
  /* Enter adds nothing while nothing is typed */
  await page.keyboard.press('Enter');
  assert(await popup.isVisible(), 'Enter in an empty field closed the popup');
  await page.locator('#ap-q').fill('no such tool');
  await popup.locator('.ap-note').waitFor();
  assert((await lines.count()) === 0, 'something is found by no such tool');
  /* the group a tool is in is one of the words it is found by */
  await page.locator('#ap-q').fill('write and read');
  await lines.filter({ hasText: /^Markdown document$/ }).waitFor();
  assert((await lines.count()) < all, 'every tool is for writing');
  await page.locator('#ap-q').fill('markdown doc');
  await page.waitForFunction(() => document.querySelectorAll('.apick .ap-kind').length === 1);
  await page.keyboard.press('Enter');
  await typed(page, 'From the search');
  await page.keyboard.press('Enter');
  await row(page, 'From the search').waitFor();
  assert(!(await popup.count()), 'the popup stays open');
});

await test('Search of New finds a tool the level does not accept yet, apart, and choosing it has the level accept it', async page => {
  await row(page, 'Documentation').click({ button: 'right' });
  await chooseNew(page, 'Search');
  await page.locator('#ap-q').fill('validation procedure');
  const apart = page.locator('.apick section', { hasText: 'Added to Accepted Tools when chosen' });
  await apart.locator('.ap-kind', { hasText: /^Validation procedure$/ }).click();
  await typed(page, 'Found from afar');
  await page.keyboard.press('Enter');
  await row(page, 'Found from afar').waitFor();
  const popup = await popupOf(page, 'Documentation');
  assert(await box(popup, 'Validation procedure').isChecked(), 'Documentation does not accept it now');
  await page.keyboard.press('Escape');
});

await test('unchecking a kind a level holds items of says that they stay', async page => {
  const popup = await popupOf(page, 'Pipelines');
  const pipeline = box(popup, 'Data pipeline');
  assert(await pipeline.isChecked(), 'Pipelines does not accept a data pipeline');
  await pipeline.uncheck();
  const note = popup.locator('.ap-note');
  await note.waitFor();
  const said = await note.innerText();
  assert(/^\d+ data pipeline stay here; new ones can no longer be added$/.test(said), `the note says: ${said}`);
  await page.keyboard.press('Escape');
  await row(page, 'Meter readings to Bronze').waitFor();
});

await test('the entry is disabled on a level read through a link', async page => {
  await row(page, 'Design system').click({ button: 'right' });
  const entry = menuItem(page, ACCEPTED);
  assert(/disabled|dis/.test((await entry.getAttribute('class')) ?? ''), 'the entry is not disabled');
  await page.keyboard.press('Escape');
});

await browser.close();
await site.close?.();
process.exit(failed ? 1 : 0);
