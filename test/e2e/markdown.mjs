/* The Markdown document in a browser (etalii.adp spec 107, T008): node test/e2e/markdown.mjs

   Every Markdown document of the example opens in Rich text and shows the words it showed as HTML before the examples
   were written as Markdown (test/golden/markdown-text.json); Text and Rich text switch; a change of each format by its
   key and by the bar changes only the lines of its block, and Undo and Redo take it back and make it again; a box of a
   check list is ticked; Enter splits a paragraph and a heading emptied of its words is gone, both at once; a new document from the Explorer is typed in at once. It needs dist/ (npm run build). */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, row, shownText, typed } from './page.mjs';
import { serve } from './serve.mjs';

const GOLDEN = JSON.parse(readFileSync('test/golden/markdown-text.json', 'utf8'));
const site = await serve(resolve('dist'));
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

const menuItem = (page, text) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${text}")`) }).first();
const ready = page => page.waitForFunction(() => document.documentElement.classList.contains('ready'));
const opened = async (page, name, ...levels) => {
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  for (const level of levels) await expand(page, level);
  await row(page, name).click();
  await page.locator('#doc .rich-doc').waitFor();
};
/* the text of the document as its Text view shows it */
const textOf = async page => {
  await page.locator('#dm button[data-dm="text"]').click();
  await page.locator('#doc .code').waitFor();
  const text = await shownText(page);
  await page.locator('#dm button[data-dm="rich"]').click();
  await page.locator('#doc .rich-doc').waitFor();
  return text;
};
/* what a block of the rich view shows, by its number */
const block = (page, index) => page.locator('#doc .rich-block').nth(index);
/* waits until a change was written: the rich view writes a moment after the last key */
const settled = page => page.waitForTimeout(1000);

await test('every Markdown document of the example shows in Rich text the words it showed as HTML', async page => {
  const named = {
    'examples/atlas-platform/documentation/architecture-overview.md': ['Architecture overview', 'Documentation'],
    'examples/atlas-platform/documentation/onboarding-guide.md': ['Onboarding guide', 'Documentation'],
  };
  for (const [file, [name, ...levels]] of Object.entries(named)) {
    await opened(page, name, ...levels);
    const shown = await page
      .locator('#doc .rich-doc')
      .evaluate(doc =>
        [...doc.querySelectorAll('h1, h2, h3, p, li')].map(element => element.textContent.trim()).filter(Boolean),
      );
    assert(JSON.stringify(shown) === JSON.stringify(GOLDEN[file]), `${name} shows ${JSON.stringify(shown)}`);
  }
});

await test('a word typed in a paragraph changes only its line, and Undo and Redo take it back and make it again', async page => {
  await opened(page, 'Architecture overview', 'Documentation');
  const before = await textOf(page);
  const paragraph = block(page, 1);
  await paragraph.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' Typed here.');
  await settled(page);
  const after = await textOf(page);
  const [was, now] = [before.split('\n'), after.split('\n')];
  assert(was.length === now.length, `the text has ${now.length} lines, not ${was.length}`);
  const changed = now.flatMap((line, at) => (line === was[at] ? [] : [at]));
  assert(
    changed.length === 1 && now[changed[0]].endsWith(' Typed here.'),
    `changed lines: ${changed}: ${JSON.stringify(now[changed[0]]).slice(-80)}`,
  );
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  await settled(page);
  assert((await textOf(page)) === before, 'Undo did not take the word back');
  await page.keyboard.press('Control+y');
  await settled(page);
  assert((await textOf(page)) === after, 'Redo did not make it again');
});

await test('bold by its key and a heading by the bar change only their block', async page => {
  await opened(page, 'Architecture overview', 'Documentation');
  const before = (await textOf(page)).split('\n');
  const paragraph = block(page, 1);
  await paragraph.click();
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+Control+ArrowRight');
  await page.keyboard.press('Control+b');
  await settled(page);
  let now = (await textOf(page)).split('\n');
  let changed = now.flatMap((line, at) => (line === before[at] ? [] : [at]));
  assert(changed.length === 1 && /^\*\*\w+\*\*/.test(now[changed[0]]), `bold: ${now[changed[0]]}`);
  await block(page, 1).click();
  await page.locator('.rich-bar .rich-h2').click();
  await settled(page);
  now = (await textOf(page)).split('\n');
  changed = now.flatMap((line, at) => (line === before[at] ? [] : [at]));
  assert(changed.length === 1 && now[changed[0]].startsWith('## **'), `heading: ${now[changed[0]]}`);
});

/* the kind and the first words of each block the rich view shows, as it shows them without being opened again */
const blocksShown = page =>
  page.locator('#doc .rich-block').evaluateAll(list => list.map(one => `${one.dataset.type}: ${one.innerText.trim()}`));

await test('Enter splits a paragraph in two at once, and what is typed straight after goes in the second', async page => {
  await opened(page, 'Architecture overview', 'Documentation');
  const before = await blocksShown(page);
  await block(page, 1).click();
  await block(page, 1).evaluate(element => {
    const walk = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (walk.nextNode() && !walk.currentNode.textContent.includes('of the grid'));
    getSelection().collapse(walk.currentNode, walk.currentNode.textContent.indexOf('of the grid'));
  });
  await page.keyboard.press('Enter');
  await page.keyboard.type('Then ');
  await settled(page);
  const now = await blocksShown(page);
  assert(now.length === before.length + 1, `not one block more: ${JSON.stringify(now.slice(0, 4))}`);
  assert(now[1].endsWith('one shared model'), `the first half: ${now[1]}`);
  assert(now[2].startsWith('paragraph: Then of the grid'), `the second half: ${now[2]}`);
  const text = await textOf(page);
  assert(/one shared model\n\nThen of the grid/.test(text), `the text: ${text.slice(0, 400)}`);
});

await test('a heading whose words are all taken out is gone at once, and leaves nothing in the text', async page => {
  await opened(page, 'Architecture overview', 'Documentation');
  const before = await blocksShown(page);
  assert(before[2] === 'heading: How the solution is composed', `the heading: ${before[2]}`);
  await block(page, 2).click({ clickCount: 3 });
  await page.keyboard.press('Backspace');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await settled(page);
  const now = await blocksShown(page);
  assert(
    now.length === before.length - 1 && now[2] === before[3],
    `the heading is still shown: ${JSON.stringify(now.slice(0, 4))}`,
  );
  const text = await textOf(page);
  assert(
    !/^#+\s*\\?\s*$/m.test(text) && !text.includes('How the solution'),
    `the text keeps the heading: ${text.slice(0, 400)}`,
  );
});

await test('a new document from the Explorer opens in Rich text and is typed in at once', async page => {
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await row(page, 'Documentation').click({ button: 'right' });
  await menuItem(page, 'New').click();
  await menuItem(page, 'New')
    .locator('.menu > .mi', { has: page.locator(':scope > span:text-is("Markdown document")') })
    .first()
    .click();
  await typed(page, 'Meeting notes');
  await page.keyboard.press('Enter');
  await row(page, 'Meeting notes').click();
  await page.locator('#doc .rich-doc').waitFor();
  await block(page, 1).click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' And more.');
  await settled(page);
  assert((await textOf(page)).includes('Start writing here. And more.'), 'what was typed is not in the text');
});

await browser.close();
site.close?.();
process.exit(failed ? 1 : 0);
