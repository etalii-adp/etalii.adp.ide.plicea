/* The Switcher between the open documents, as a JetBrains IDE has it (Peter, 2026-12-29): node test/e2e/switcher.mjs

   Ctrl+Tab lists the open documents, the one shown last first, with the one before it marked; Tab and Shift+Tab move
   the mark while Ctrl is held, and letting Ctrl go opens the marked document. Escape leaves everything as it was,
   Backspace closes the marked document, and from the Navigate menu the Switcher stays until something is chosen. The
   documents of every group of a split document area are in it, and the Keymap of the Settings gives it another key. It
   needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, pageDrawn, row } from './page.mjs';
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
  page.setDefaultTimeout(8000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  try {
    await page.goto(site.url + 'ide/index.html?backend=browser');
    await pageDrawn(page);
    await row(page, 'Ingestion').waitFor();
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

const menuItem = (page, text) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${text}")`) }).first();
const popup = page => page.locator('body > .menu.switcher');
/* the documents the Switcher lists, and the one that is marked */
const listed = page => page.locator('.switcher .switcher-name').allInnerTexts();
const marked = page => page.locator('.switcher .mi.on .switcher-name').innerText();
const shown = page => page.locator('#tabs .tab.on .tab-name').innerText();
async function shows(page, name) {
  await page.locator('#tabs .tab.on .tab-name', { hasText: name }).waitFor();
  await popup(page).waitFor({ state: 'detached' });
}
async function open(page, ...names) {
  for (const name of names) {
    await row(page, name).click();
    await page.locator('#tabs .tab.on .tab-name', { hasText: name }).waitFor();
  }
}
const equal = (found, expected, what) => {
  assert(String(found) === String(expected), `${what}: ${String(found)}, expected ${String(expected)}`);
};
const THREE = ['Ingestion', 'Documentation', 'Components'];

await test('a short Ctrl+Tab goes back and forth between the last two documents', async page => {
  await open(page, ...THREE);
  await page.keyboard.press('Control+Tab');
  await shows(page, 'Documentation');
  await page.keyboard.press('Control+Tab');
  await shows(page, 'Components');
});

await test('while Ctrl is held Tab and Shift+Tab move the mark, and letting it go opens the document', async page => {
  await open(page, ...THREE);
  await page.keyboard.down('Control');
  await page.keyboard.press('Tab');
  equal((await listed(page)).slice(0, 3), 'Components,Documentation,Ingestion', 'the last shown first');
  equal(await marked(page), 'Documentation', 'the one before is marked');
  await page.keyboard.press('Tab');
  equal(await marked(page), 'Ingestion', 'Tab marks the next');
  await page.keyboard.press('Shift+Tab');
  equal(await marked(page), 'Documentation', 'Shift+Tab marks the one before');
  await page.keyboard.press('ArrowDown');
  equal(await marked(page), 'Ingestion', 'Down marks the next');
  equal(await shown(page), 'Components', 'nothing opens while Ctrl is held');
  if (process.env.SHOT) {
    await page.screenshot({ path: process.env.SHOT });
  }
  await page.keyboard.up('Control');
  await shows(page, 'Ingestion');
});

await test('Ctrl+Shift+Tab starts at the document shown longest ago', async page => {
  await open(page, ...THREE);
  await page.keyboard.down('Control');
  await page.keyboard.press('Shift+Tab');
  equal(await marked(page), (await listed(page)).at(-1), 'the last line is marked');
  await page.keyboard.press('Escape');
  await popup(page).waitFor({ state: 'detached' });
  await page.keyboard.up('Control');
  equal(await shown(page), 'Components', 'Escape opens nothing');
});

await test('Backspace closes the marked document and the Switcher stays', async page => {
  await open(page, ...THREE);
  const before = await page.locator('#tabs .tab').count();
  await page.keyboard.down('Control');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Backspace');
  assert(!(await listed(page)).includes('Documentation'), 'the closed document is still listed');
  equal(await page.locator('#tabs .tab').count(), before - 1, 'the tabs');
  equal(await marked(page), 'Ingestion', 'the next line is marked');
  await page.keyboard.up('Control');
  await shows(page, 'Ingestion');
});

await test('Alt+Q does the same where a browser keeps Ctrl+Tab', async page => {
  await open(page, ...THREE);
  await page.keyboard.down('Alt');
  await page.keyboard.press('q');
  await page.keyboard.press('q');
  equal(await marked(page), 'Ingestion', 'a second Q marks the next');
  await page.keyboard.up('Alt');
  await shows(page, 'Ingestion');
});

await test('from the Navigate menu it stays until something is chosen', async page => {
  await open(page, ...THREE);
  await page.locator('#menus [data-m="Navigate"]').click();
  equal(await menuItem(page, 'Switcher').locator('kbd').innerText(), 'Ctrl+Tab', 'the key the menu shows');
  await menuItem(page, 'Switcher').click();
  await popup(page).waitFor();
  await page.keyboard.press('Control');
  assert(await popup(page).isVisible(), 'letting go a key that was not held closed it');
  await page.locator('.switcher .mi', { hasText: 'Ingestion' }).click();
  await shows(page, 'Ingestion');
  await page.locator('#menus [data-m="Navigate"]').click();
  await menuItem(page, 'Switcher').click();
  await popup(page).waitFor();
  await page.mouse.click(5, 895);
  await popup(page).waitFor({ state: 'detached' });
  equal(await shown(page), 'Ingestion', 'a press elsewhere opens nothing');
});

await test('it goes to a document of another group of a split document area', async page => {
  await open(page, 'Ingestion', 'Documentation');
  await page.keyboard.press('Control+\\');
  await page.waitForFunction(() => document.querySelectorAll('#editors .ed-group').length === 2);
  await open(page, 'Components');
  const active = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('#editors .ed-group')].findIndex(group => group.classList.contains('active')),
    );
  equal(await active(), 1, 'the right group is active');
  await page.keyboard.down('Control');
  await page.keyboard.press('Tab');
  await page.locator('.switcher .mi', { hasText: 'Ingestion' }).waitFor();
  equal(
    await page.locator('.switcher .mi', { hasText: 'Ingestion' }).locator('.mi-hint').innerText(),
    'Group 1',
    'where',
  );
  while ((await marked(page)) !== 'Ingestion') {
    await page.keyboard.press('Tab');
  }
  await page.keyboard.up('Control');
  await shows(page, 'Ingestion');
  equal(await active(), 0, 'the left group is active');
});

await test('the Keymap gives it another key', async page => {
  await open(page, ...THREE);
  await page.locator('#w-gear').click();
  await menuItem(page, 'Keymap').click();
  await page.locator('[id="st-keymap.switcher"]').click();
  await page.keyboard.press('Control+Shift+Tab');
  equal(await page.locator('[id="st-keymap.switcher"]').inputValue(), 'Ctrl+Shift+Tab', 'Tab with Ctrl is recorded');
  await page.keyboard.press('Control+e');
  equal(await page.locator('[id="st-keymap.switcher"]').inputValue(), 'Ctrl+E', 'the recorded key');
  await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
  await page.locator('#settings').waitFor({ state: 'detached' });
  await page.keyboard.press('Control+Tab');
  assert(!(await popup(page).count()), 'the former key still opens it');
  equal(await shown(page), 'Components', 'the former key still switches');
  await page.keyboard.press('Control+e');
  await shows(page, 'Documentation');
});

await browser.close();
await site.close();
process.exit(failed ? 1 : 0);
