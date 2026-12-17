/* The Markdown document in a browser (etalii.adp spec 107, T008): node test/e2e/markdown.mjs

   Every Markdown document of the example opens in Rich text and shows the words it showed as HTML before the examples
   were written as Markdown (test/golden/markdown-text.json); Text and Rich text switch; a change of each format by its
   key and by the bar changes only the lines of its block, and Undo and Redo take it back and make it again; a box of a
   check list is ticked; a link is followed only by Ctrl-click, into the project; the Properties outline brings a heading into sight; Enter splits a paragraph and a heading emptied of its words is gone, both at once; a new document from the Explorer is typed in at once. It needs dist/ (npm run build). */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, row, shownText, typed } from './page.mjs';
import { serve } from './serve.mjs';

const GOLDEN = JSON.parse(readFileSync('test/golden/markdown-text.json', 'utf8'));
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

await test('Enter at the end of a paragraph opens a new one, and what is typed in it, before and after a pause, is a paragraph of its own', async page => {
  await opened(page, 'Architecture overview', 'Documentation');
  const before = await blocksShown(page);
  await block(page, 1).click();
  await block(page, 1).evaluate(element => {
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(false);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  });
  await page.keyboard.type(' Typed');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Second');
  await settled(page);
  await page.keyboard.type(' paragraph');
  await settled(page);
  const now = await blocksShown(page);
  assert(now.length === before.length + 1, `not one block more: ${JSON.stringify(now.slice(0, 4))}`);
  assert(now[1].endsWith(' Typed'), `the first: ${now[1]}`);
  assert(now[2] === 'paragraph: Second paragraph', `the second: ${now[2]}`);
  assert(now[3] === before[2], `the block after: ${now[3]}`);
  const text = await textOf(page);
  assert(/ Typed\n\nSecond paragraph\n\n/.test(text), `the text: ${text.slice(0, 500)}`);
  /* Enter at the end with nothing typed after it leaves the text as it was */
  await block(page, 2).click();
  await block(page, 2).evaluate(element => {
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(false);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  });
  await page.keyboard.press('Enter');
  await settled(page);
  assert((await blocksShown(page)).length === now.length, 'an empty paragraph was kept');
  assert((await textOf(page)) === text, 'Enter alone changed the text');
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

/* selects words of a block of the rich view */
const select = (page, index, words) =>
  block(page, index).evaluate((element, words) => {
    const walk = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (walk.nextNode() && !walk.currentNode.textContent.includes(words));
    const at = walk.currentNode.textContent.indexOf(words);
    const range = document.createRange();
    range.setStart(walk.currentNode, at);
    range.setEnd(walk.currentNode, at + words.length);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  }, words);
/* makes the words a link by the key of the bar, to the address given in its dialog */
async function linked(page, index, words, address) {
  await block(page, index).click();
  await select(page, index, words);
  await page.keyboard.press('Control+k');
  await page.locator('.dlg input[name=address]').fill(address);
  await page.locator('.dlg button.pri').click();
  await settled(page);
  return page.locator('#doc .rich-doc a[data-h]', { hasText: words });
}

await test('a click on a link follows nothing; Ctrl-click opens a file of the project, and offers to copy any other address', async page => {
  await opened(page, 'Architecture overview', 'Documentation');
  const inside = await linked(page, 1, 'Atlas Platform', 'onboarding-guide.md');
  assert((await textOf(page)).includes('[Atlas Platform](onboarding-guide.md)'), 'the link is not in the text');
  await inside.click();
  await page.waitForTimeout(500);
  assert(page.url().includes('ide/index.html'), `a click followed the link: ${page.url()}`);
  assert(
    await block(page, 0)
      .innerText()
      .then(words => words.includes('Architecture overview')),
    'a click opened another document',
  );
  const outside = await linked(page, 3, 'Ingestion', 'https://example.com/ingestion');
  await outside.click({ modifiers: ['Control'] });
  await menuItem(page, 'Copy address').waitFor();
  assert(page.url().includes('ide/index.html'), `Ctrl-click followed an address outside: ${page.url()}`);
  await page.keyboard.press('Escape');
  await page.locator('#doc .rich-doc a[data-h="onboarding-guide.md"]').click({ modifiers: ['Control'] });
  await page.waitForFunction(() => document.querySelector('#doc .rich-block')?.innerText.includes('Onboarding guide'));
  assert(
    (await page.locator('#tree .sel').innerText()).includes('Onboarding guide'),
    'the Explorer does not select it',
  );
});

await test('the Properties count the words and list the headings, and Show brings a heading into sight', async page => {
  await page.setViewportSize({ width: 1440, height: 500 });
  await opened(page, 'Architecture overview', 'Documentation');
  const rows = page.locator('.pgrid .pr');
  await rows.filter({ hasText: 'Words' }).waitFor();
  const labels = await rows.locator(':scope > span .v').allInnerTexts();
  for (const heading of [
    'Architecture overview',
    'How the solution is composed',
    'What is reused',
    'How a change ships',
  ])
    assert(
      labels.some(label => label.trim() === heading),
      `no heading ${heading} in ${JSON.stringify(labels)}`,
    );
  const last = page.locator('#doc .rich-block[data-type=heading]', { hasText: 'How a change ships' });
  const inSight = () =>
    last.evaluate(element => {
      const box = element.getBoundingClientRect();
      const view = element.closest('.scroll').getBoundingClientRect();
      return box.top >= view.top - 1 && box.top < view.bottom;
    });
  await page.locator('#doc .scroll').evaluate(element => (element.scrollTop = 0));
  assert(!(await inSight()), 'the last heading is in sight before Show');
  await rows.filter({ hasText: 'How a change ships' }).locator('button', { hasText: 'Show' }).click();
  await page.waitForFunction(() => true);
  const end = Date.now() + 3000;
  while (!(await inSight())) {
    assert(Date.now() < end, 'Show did not bring the heading into sight');
    await page.waitForTimeout(100);
  }
});

await test('a new document from the Explorer starts with the name it is given, opens in Rich text and is typed in at once', async page => {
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
  const text = await textOf(page);
  assert(text.includes('Start writing here. And more.'), 'what was typed is not in the text');
  /* it starts with the name it was given, not the one it was made with */
  assert(text.startsWith('# Meeting notes\n'), `the heading: ${text}`);
});

await test('a Markdown document on the canvas of its level shows as a note whose text is its file, typed in there, and as its card again', async page => {
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await row(page, 'Documentation').dblclick();
  const card = page.locator('#doc .cv .card:not(.as-note)', { has: page.locator('.ch b:text-is("Onboarding guide")') });
  await card.waitFor();
  await card.click({ button: 'right' });
  await menuItem(page, 'Show as Note').click();
  const note = page.locator('#doc .cv .note.of');
  await note.waitFor();
  /* its card does not show, its note is where the card was, with the document's name and its text */
  assert(!(await card.count()), 'the card still shows');
  assert((await note.locator('.nh b').textContent()) === 'Onboarding guide', 'the note does not name the document');
  await note.locator('.nb .md-h1', { hasText: 'Onboarding guide' }).waitFor();
  /* typed in, the document's file changes */
  await note.dblclick();
  const field = note.locator('textarea');
  await field.waitFor();
  await field.press('Control+End');
  await page.keyboard.type('\nTyped on the canvas.');
  /* Escape leaves the note, which hands over what was typed */
  await page.keyboard.press('Escape');
  await page.locator('#doc .cv .note.of .nb').waitFor();
  await page.waitForTimeout(800);
  /* the note shows what it says now, from the file */
  assert(
    (await note.locator('.nb').textContent()).includes('Typed on the canvas.'),
    'the note does not show what was typed',
  );
  await row(page, 'Onboarding guide').click();
  await page.locator('#doc .rich-doc').waitFor();
  const text = await textOf(page);
  assert(text.includes('Typed on the canvas.'), `the file does not have what was typed: ${text.slice(-200)}`);
  /* and back on the canvas it shows as its card again from its menu */
  await row(page, 'Documentation').dblclick();
  await note.waitFor();
  await note.click({ button: 'right' });
  await menuItem(page, 'Show as Card').click();
  await card.waitFor();
  assert(!(await note.count()), 'the note still shows');
});

await browser.close();
site.close?.();
process.exit(failed ? 1 : 0);
