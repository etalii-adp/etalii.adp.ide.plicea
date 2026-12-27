/* The HTML document in a browser (etalii.adp spec 107, T017): node test/e2e/html.mjs

   The example's release notes show with their own style, their table, their list, their picture in the document and
   their picture of the project, at each width; the script in them never runs and the picture from the network is not
   fetched; Text and Designer switch; a word typed in a paragraph changes only its line, with the head and the script
   as they were, and Undo and Redo take it back and make it again; a new HTML document is typed in at once. What a
   harmful document does is test/e2e/text-harm.mjs. It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { allKept, errorsTo, expand, pageDrawn, row, shownText, typed } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
let failed = 0;
const assert = (ok, message) => {
  if (!ok) {
    throw new Error(message);
  }
};
/* what the page may fetch: its own files — the fonts of the IDE among them — and the pictures it made itself */
const OWN = url => url.startsWith(site.url) || /^(?:blob|data):/.test(url);

async function test(name, body) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  const fetched = [];
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  page.on('request', request => {
    if (!OWN(request.url())) {
      fetched.push(request.url());
    }
  });
  page.on('dialog', dialog => {
    errors.push(`a dialog came up: ${dialog.message()}`);
    void dialog.dismiss();
  });
  try {
    await body(page);
    assert(!errors.length, errors.join('\n'));
    assert(!fetched.length, `the page fetched ${fetched.join(', ')}`);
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
const ready = pageDrawn;
const RICH = '#doc .rich-doc';
const opened = async (page, name, ...levels) => {
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  for (const level of levels) {
    await expand(page, level);
  }
  await row(page, name).click();
  await page.locator(RICH).waitFor();
};
const view = async (page, way) => {
  await page.locator(`#dm button[data-dm="${way}"]`).click();
  await page.locator(way === 'text' ? '#doc .code' : RICH).waitFor();
};
/* the text of the document as its Text view shows it, back in the view it was in */
const textOf = async (page, back = 'designer') => {
  await view(page, 'text');
  const text = await shownText(page);
  await view(page, back);
  return text;
};
const block = (page, index) => page.locator('#doc .rich-block').nth(index);
/* the rich view writes a moment after the last key, and is drawn again with what was written */
const settled = async page => {
  await page.waitForTimeout(1000);
  await allKept(page);
};
await test('the release notes show with their own style, their pictures and their table, at each width', async page => {
  await opened(page, 'Release notes', 'Documentation');
  const doc = page.locator(RICH);
  const h1 = await doc.locator('h1').evaluate(element => getComputedStyle(element).color);
  assert(h1 === 'rgb(31, 111, 92)', `the heading is ${h1}, not the colour of the document's style`);
  const font = await doc.evaluate(element => getComputedStyle(element).fontFamily);
  assert(/Georgia/.test(font), `the document is in ${font}`);
  await doc.locator('table td', { hasText: 'Ingestion service' }).waitFor();
  assert((await doc.locator('li').count()) === 3, 'the list does not show its three points');
  await doc.locator('img[alt="Atlas Platform banner"][src^="blob:"]').waitFor();
  await doc.locator('img[alt="green"][src^="data:image/png"]').waitFor();
  assert(
    (await doc.locator('img[src^="http"]').count()) === 0,
    'the picture from the network is shown, so it was fetched',
  );
  await doc.locator('.rich-alt', { hasText: 'the live badge' }).waitFor();
  assert(!(await page.title()).includes('never runs'), 'the script of the document ran');
  for (const [name, most] of [
    ['Phone', 360],
    ['Tablet', 620],
    ['Desktop', 880],
  ]) {
    await page.locator('#htmldoc-dev button', { hasText: name }).click();
    await page.waitForFunction(
      most => document.querySelector('#doc .rich-doc').getBoundingClientRect().width <= most + 1,
      most,
    );
  }
});

await test('Text and Designer switch, and a word typed in a paragraph changes only its line', async page => {
  await opened(page, 'Release notes', 'Documentation');
  const before = await textOf(page);
  assert(before.includes('<script>'), 'the Text view does not show the script');
  const paragraph = page.locator('#doc .rich-block', { hasText: 'What changed on the platform' });
  await paragraph.click();
  await page.keyboard.press('Control+Home');
  await page.keyboard.type('Read this. ');
  await settled(page);
  const after = await textOf(page);
  const [was, now] = [before.split('\n'), after.split('\n')];
  assert(was.length === now.length, `the text has ${now.length} lines, not ${was.length}`);
  const changed = now.flatMap((line, at) => (line === was[at] ? [] : [at]));
  assert(
    changed.length === 1 && now[changed[0]].startsWith('<p>Read this. What changed'),
    `changed lines: ${changed}: ${JSON.stringify(now[changed[0]])}`,
  );
  assert(now.slice(0, 20).join('\n') === was.slice(0, 20).join('\n'), 'the head of the document changed');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  await settled(page);
  assert((await textOf(page)) === before, 'Undo did not take the words back');
  await page.keyboard.press('Control+y');
  await settled(page);
  assert((await textOf(page)) === after, 'Redo did not make them again');
});

await test('a paragraph becomes a heading by the bar, and only its line changes', async page => {
  await opened(page, 'Release notes', 'Documentation');
  const before = (await textOf(page)).split('\n');
  await page.locator('#doc .rich-block', { hasText: 'The forecast API moves' }).click();
  await page.locator('.rich-bar .rich-h3').click();
  await settled(page);
  const now = (await textOf(page)).split('\n');
  const changed = now.flatMap((line, at) => (line === before[at] ? [] : [at]));
  assert(changed.length === 1 && now[changed[0]].startsWith('<h3>The forecast API'), `heading: ${now[changed[0]]}`);
});

await test('a new HTML document from the Explorer starts with the name it is given, opens in the Designer and is typed in at once', async page => {
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await row(page, 'Documentation').click({ button: 'right' });
  await menuItem(page, 'New').click();
  await menuItem(page, 'New')
    .locator('.menu > .mi', { has: page.locator(':scope > span:text-is("HTML document")') })
    .first()
    .click();
  await typed(page, 'Status page');
  await page.keyboard.press('Enter');
  await row(page, 'Status page').click();
  await page.locator(RICH).waitFor();
  await page.locator(`${RICH} h1`).waitFor();
  await block(page, 1).click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' And more.');
  await settled(page);
  const text = await textOf(page);
  assert(text.includes(' And more.</p>'), 'what was typed is not in the text');
  /* it starts with the name it was given, not the one it was made with */
  assert(text.includes('<title>Status page</title>') && text.includes('<h1>Status page</h1>'), `the name: ${text}`);
});

await browser.close();
site.close?.();
process.exit(failed ? 1 : 0);
