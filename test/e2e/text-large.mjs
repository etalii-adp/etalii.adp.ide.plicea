/* A very large text document in a browser (etalii.adp spec 107, T017, SC-004): node test/e2e/text-large.mjs

   A Markdown document and an HTML document of 1 MB each, dropped into a level of a clone in the program, open in their
   tool in under two seconds, and a key typed in each shows in under 100 ms. It needs dist/pages/ and dist/workspace/ (npm
   run build). */
import '../git-settings.mjs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { expand, row } from './page.mjs';
import { assert, cloneOfExample, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

/* within how long a document opens, and a key shows (SC-004) */
const OPENS = 2000;
const KEY = 100;
const SIZE = 1024 * 1024;

/* a text of at least SIZE made of the parts of a document, numbered so that no two are alike */
function large(head, part, tail) {
  const parts = [];
  let length = head.length + tail.length;
  for (let at = 1; length < SIZE; at++) {
    const one = part(at);
    parts.push(one);
    length += one.length;
  }
  return head + parts.join('') + tail;
}
const SENTENCE =
  'A sentence of the large document, which says something about the grid and the data that comes from it.';
const MARKDOWN = large(
  '# A large Markdown document\n\n',
  at =>
    `## Part ${at}\n\n${SENTENCE} **Part ${at}** has a [link](https://example.org/${at}) and \`code\`.\n\n- one of part ${at}\n- two of part ${at}\n\n`,
  'The end.\n',
);
const HTML = large(
  '<!DOCTYPE html>\n<html><head><title>A large HTML document</title></head>\n<body>\n<h1>A large HTML document</h1>\n',
  at =>
    `<h2>Part ${at}</h2>\n<p>${SENTENCE} <strong>Part ${at}</strong> has a <a href="https://example.org/${at}">link</a>.</p>\n<ul><li>one of part ${at}</li><li>two of part ${at}</li></ul>\n`,
  '<p>The end.</p>\n</body></html>\n',
);

/* how long a key typed in the block the caret is in takes to show: from the moment the browser had the key, so that a
   page that is busy when it comes counts */
async function keyShown(page) {
  await page.evaluate(() => {
    const at = document.activeElement?.closest('.rich-block') ?? document.querySelectorAll('#doc .rich-block')[2];
    const before = at.textContent;
    window.whenShown = new Promise(done => {
      let start = 0;
      addEventListener('keydown', e => (start = e.timeStamp), { once: true, capture: true });
      const watch = new MutationObserver(() => {
        if (at.textContent === before) {
          return;
        }
        watch.disconnect();
        done(performance.now() - start);
      });
      watch.observe(at, { subtree: true, characterData: true, childList: true });
      setTimeout(() => {
        done(Infinity);
      }, 3000);
    });
  });
  await page.keyboard.type('x');
  return page.evaluate(() => window.whenShown);
}

await test('a Markdown document and an HTML document of 1 MB each open in under two seconds, and a key typed in each shows in under 100 ms', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    await writeFile(join(clone.folder, 'documentation/large-markdown.md'), MARKDOWN);
    await writeFile(join(clone.folder, 'documentation/large-html.html'), HTML);
    const page = await newPage(await another(), errors);
    await inIde(page, program, clone.folder);
    await expand(page, 'Atlas Platform');
    await expand(page, 'Documentation');
    for (const [name, kind] of [
      ['large-markdown', 'markdown'],
      ['large-html', 'document-html'],
    ]) {
      const which = row(page, name);
      await which.waitFor({ timeout: 5000 });
      /* opened: its first blocks are drawn, and can be typed in; the rest is read and drawn a stretch at a time */
      const started = Date.now();
      await which.click();
      await page.locator(`#doc .${kind} .rich-block`).nth(2).waitFor({ timeout: 10000 });
      const opened = Date.now() - started;
      console.log(`      ${kind}: ${(kind === 'markdown' ? MARKDOWN : HTML).length} characters opened in ${opened} ms`);
      assert(opened < OPENS, `The 1 MB ${kind} document opened in ${opened} ms.`);
      /* a key: from the press to the letter in the block, timed in the page */
      const block = page.locator(`#doc .${kind} .rich-block`).nth(2);
      await block.click();
      await page.keyboard.press('End');
      /* a key at once, and one after the change of the first was written and the document read again */
      for (const when of ['at once', 'after a change was written']) {
        if (when !== 'at once') {
          await page.waitForTimeout(2000);
        }
        const shown = await keyShown(page);
        console.log(`      ${kind}: a key ${when} shown in ${Math.round(shown)} ms`);
        assert(shown < KEY, `A key typed ${when} in the 1 MB ${kind} document showed in ${shown} ms.`);
      }
      /* and the whole document is drawn in the end */
      await page.waitForFunction(
        () => (document.querySelector('#doc .rich-doc')?.lastElementChild?.textContent ?? '').includes('The end.'),
        null,
        { timeout: 30000, polling: 100 },
      );
    }
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of a very large text document'));
