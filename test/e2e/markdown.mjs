/* The Markdown document in a browser (etalii.adp spec 107, T008): node test/e2e/markdown.mjs

   Every Markdown document of the example opens in Rich text and shows the words it showed as HTML before the examples
   were written as Markdown (test/golden/markdown-text.json); Text and Rich text switch; a change of each format by its
   key and by the bar changes only the lines of its block, and Undo and Redo take it back and make it again; a box of a
   check list is ticked; a link is followed only by Ctrl-click, into the project; the Properties outline brings a heading into sight; Enter splits a paragraph and a heading emptied of its words is gone, both at once; the arrow keys go on from a block into the one beside it, and Enter is what each kind of block takes it for (a line of code, the cell below, a paragraph of the quote, the end of a list); a new document from the Explorer is typed in at once. It needs dist/ (npm run build). */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { allKept, errorsTo, expand, pageDrawn, quiet, row, shownText, typed } from './page.mjs';
import { serve } from './serve.mjs';

const GOLDEN = JSON.parse(readFileSync('test/golden/markdown-text.json', 'utf8'));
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

const menuItem = (page, text) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${text}")`) }).first();
const ready = pageDrawn;
const opened = async (page, name, ...levels) => {
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  for (const level of levels) {
    await expand(page, level);
  }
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
/* waits until a change was written: the rich view writes a moment after the last key, and is drawn again with what
   was written. A key pressed while it is lands in a block that is gone. */
const settled = async page => {
  await page.waitForTimeout(1000);
  await allKept(page);
};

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
    while (walk.nextNode() && !walk.currentNode.textContent.includes('of the grid')) {
      /* on to the text that has it */
    }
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
    while (walk.nextNode() && !walk.currentNode.textContent.includes(words)) {
      /* on to the text that has them */
    }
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

/* a document of every kind of block, written in the Text view */
const KINDS = `# Title

A first paragraph that is long enough to take several lines of the page, so that the caret has lines to go through in one block before it comes to the edge of that block and has to go on in the next one, as a person expects of the arrow keys in any text they read and type in.

## Heading two

- item one
- item two

> quoted line

\`\`\`js
const a = 1;
const b = 2;
\`\`\`

| A | B |
| --- | --- |
| 1 | 2 |
| 3 | 4 |

---

Last paragraph.
`;
const withKinds = async page => {
  await opened(page, 'Onboarding guide', 'Documentation');
  await page.locator('#dm button[data-dm="text"]').click();
  await page.locator('#doc .code').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(KINDS);
  await settled(page);
  await page.locator('#dm button[data-dm="rich"]').click();
  await page.locator('#doc .rich-doc').waitFor();
};
/* where the caret is: the number of its block, what the block is, and the place in the block's words */
const caretAt = page =>
  page.evaluate(() => {
    const selection = getSelection();
    const node = selection.anchorNode;
    const found = (node instanceof Element ? node : node?.parentElement)?.closest('.rich-block');
    if (!found) {
      return 'nowhere';
    }
    const range = document.createRange();
    range.setStart(found, 0);
    range.setEnd(node, selection.anchorOffset);
    return `${found.dataset.b} ${found.dataset.type} ${range.toString().length}`;
  });
const press = async (page, ...keys) => {
  for (const key of keys) {
    await page.keyboard.press(key);
  }
};

await test('the arrow keys go on from a block into the one beside it, through every kind of block and past a rule', async page => {
  await withKinds(page);
  const before = await textOf(page);
  await block(page, 0).click();
  await page.keyboard.press('Home');
  const down = [];
  for (let at = 0; at < 16; at++) {
    await page.keyboard.press('ArrowDown');
    down.push((await caretAt(page)).split(' ').slice(0, 2).join(' '));
  }
  const passed = [...new Set(down)].join(', ');
  assert(
    passed === '1 paragraph, 2 heading, 3 list, 4 quote, 5 code, 6 table, 8 paragraph',
    `Down from the title goes through: ${passed}`,
  );
  /* the long paragraph is gone through a line at a time, and each row of the table is stopped at */
  assert(down.filter(at => at === '1 paragraph').length >= 3, `Down stops in the long paragraph: ${down}`);
  assert(down.filter(at => at === '6 table').length === 3, `Down stops in the table: ${down}`);
  const up = [];
  for (let at = 0; at < 16; at++) {
    await page.keyboard.press('ArrowUp');
    up.push((await caretAt(page)).split(' ')[0]);
  }
  assert([...new Set(up)].join('') === '6543210', `Up from the last paragraph goes through: ${[...new Set(up)]}`);
  await block(page, 0).click();
  await press(page, 'End', 'ArrowRight');
  assert((await caretAt(page)) === '1 paragraph 0', `Right at the end of the title: ${await caretAt(page)}`);
  await page.keyboard.press('ArrowLeft');
  assert((await caretAt(page)) === '0 heading 5', `Left at the start of the paragraph: ${await caretAt(page)}`);
  /* a key that only moved the caret wrote nothing */
  await settled(page);
  assert((await textOf(page)) === before, 'the arrow keys changed the text');
});

await test('Enter before the first word of a heading opens a paragraph above it, and a paragraph Enter opened is typed in after a pause too', async page => {
  await withKinds(page);
  await block(page, 2).click();
  await press(page, 'Home', 'Enter');
  await page.keyboard.type('Above');
  await settled(page);
  await block(page, 0).click();
  await press(page, 'End', 'Enter');
  await settled(page);
  await page.keyboard.type('Below');
  await settled(page);
  const text = await textOf(page);
  assert(
    text.startsWith('# Title\n\nBelow\n\nA first paragraph'),
    `after the title: ${JSON.stringify(text.slice(0, 40))}`,
  );
  assert(
    text.includes('\n\nAbove\n\n## Heading two\n\n- item one'),
    `before the heading: ${JSON.stringify(text.slice(290, 360))}`,
  );
  /* Shift+Enter leaves a heading the one line it is */
  await block(page, 0).click();
  await press(page, 'Home', 'ArrowRight', 'Shift+Enter');
  await page.keyboard.type('x');
  await settled(page);
  assert((await textOf(page)).startsWith('# Txitle\n'), 'Shift+Enter broke the heading in two lines');
});

await test('Enter is a line of code in a code block, and the cell below in a table, with a new row below the last', async page => {
  await withKinds(page);
  await block(page, 5).click();
  await press(page, 'Control+Home', 'End', 'Enter');
  await page.keyboard.type('const between = 0;');
  await press(page, 'Control+End', 'Enter');
  await page.keyboard.type('const c = 3;');
  await settled(page);
  let text = await textOf(page);
  assert(
    text.includes('```js\nconst a = 1;\nconst between = 0;\nconst b = 2;\nconst c = 3;\n```\n'),
    `the code: ${JSON.stringify(text.slice(text.indexOf('```js'), text.indexOf('| A')))}`,
  );
  await block(page, 6).locator('th').first().click();
  await page.keyboard.press('Enter');
  await page.keyboard.type('!');
  await press(page, 'Enter', 'Enter');
  await page.keyboard.type('5');
  await press(page, 'Shift+Enter');
  await page.keyboard.type('5');
  await settled(page);
  text = await textOf(page);
  assert(
    text.includes('| A | B |\n| --- | --- |\n| 1! | 2 |\n| 3 | 4 |\n| 55 |  |\n\n---'),
    `the table: ${JSON.stringify(text.slice(text.indexOf('| A'), text.indexOf('Last')))}`,
  );
});

await test('Enter in a quote is a paragraph of the quote, and in a paragraph or an item of no words it ends the quote or the list', async page => {
  await withKinds(page);
  await block(page, 4).click();
  await press(page, 'End', 'Enter');
  await page.keyboard.type('quoted too');
  await press(page, 'Enter', 'Enter');
  await page.keyboard.type('After the quote');
  await settled(page);
  await block(page, 3).locator('li').nth(1).click();
  await press(page, 'End', 'Enter', 'Enter');
  await page.keyboard.type('After the list');
  await settled(page);
  const text = await textOf(page);
  assert(
    text.includes(
      '- item one\n- item two\n\nAfter the list\n\n> quoted line\n>\n> quoted too\n\nAfter the quote\n\n```js',
    ),
    `the list and the quote: ${JSON.stringify(text.slice(text.indexOf('- item'), text.indexOf('```js')))}`,
  );
  /* each paragraph shows once: the block it was typed in does not keep it beside the block it became */
  const shown = await page.locator('#doc .rich-doc').innerText();
  assert(shown.split('After the list').length === 2, 'the paragraph after the list shows twice');
  assert(shown.split('After the quote').length === 2, 'the paragraph after the quote shows twice');
});

await test('Undo and Redo while typing show each step at once, and the caret goes on where the step ended', async page => {
  await opened(page, 'Architecture overview', 'Documentation');
  const paragraph = block(page, 1);
  await paragraph.click();
  await page.keyboard.press('Control+End');
  const start = await paragraph.innerText();
  for (const word of [' one', ' two', ' three']) {
    await page.keyboard.type(word);
    await settled(page);
  }
  const shows = async (keys, end, why) => {
    await page.keyboard.press(keys);
    await page
      .waitForFunction(
        ([index, text]) => document.querySelectorAll('#doc .rich-block')[index]?.innerText === text,
        [1, start + end],
      )
      .catch(() => undefined);
    const shown = await paragraph.innerText();
    assert(shown === start + end, `${why}: the paragraph ends in ${JSON.stringify(shown.slice(start.length - 8))}`);
    const at = await caretAt(page);
    assert(at === `1 paragraph ${shown.length}`, `${why}: the caret is at ${at}, of ${shown.length}`);
  };
  await shows('Control+z', ' one two', 'the first Undo');
  await shows('Control+z', ' one', 'the second Undo');
  await shows('Control+y', ' one two', 'Redo');
  /* what is typed after a Redo goes on at its end, and an Undo before the pause that ends a change takes it back */
  await page.keyboard.type(' four');
  await shows('Control+z', ' one two', 'Undo straight after typing');
  await shows('Control+y', ' one two four', 'Redo of it');
  await settled(page);
  const line = (await textOf(page)).split('\n').find(text => text.endsWith(' one two four'));
  assert(line, 'the text does not hold what the paragraph shows');
});

await test('words typed after a table show once, as the paragraph they are, and the keys after them go on from there', async page => {
  await withKinds(page);
  await block(page, 6).click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' After the table');
  await page.keyboard.press('ArrowDown');
  await settled(page);
  let shown = await page.locator('#doc .rich-doc').innerText();
  assert(
    shown.split('After the table').length === 2,
    `the words show ${shown.split('After the table').length - 1} times`,
  );
  assert((await block(page, 7).innerText()).trim() === 'After the table', 'the words are not a block of their own');
  const text = await textOf(page);
  assert(
    text.includes('| 3 | 4 |\n\nAfter the table\n\n---'),
    `the text: ${JSON.stringify(text.slice(text.indexOf('| 3')))}`,
  );
  /* a paragraph Enter opened, typed in and left by Down at once: what is typed next is where Down went */
  await block(page, 0).click();
  await press(page, 'End', 'Enter');
  await page.keyboard.type('Opened');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.type('Next ');
  await settled(page);
  shown = await page.locator('#doc .rich-doc').innerText();
  assert(shown.split('Opened').length === 2, 'the opened paragraph shows twice');
  const lines = (await textOf(page)).split('\n');
  assert(
    lines[2] === 'Opened' && lines[4].startsWith('A first') && lines[4].includes('Next '),
    `what was typed after Down is not in the paragraph below: ${JSON.stringify(lines.slice(0, 5).join('\n').slice(0, 70))}`,
  );
});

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
  ]) {
    assert(
      labels.some(label => label.trim() === heading),
      `no heading ${heading} in ${JSON.stringify(labels)}`,
    );
  }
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
  /* the document is new: what the storage tells of it draws it again */
  await quiet(page, 20000);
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
  await allKept(page);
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
