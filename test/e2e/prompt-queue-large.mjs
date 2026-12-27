/* A prompt queue of 1,000 entries in a browser (etalii.adp spec 111, T025, SC-004): node test/e2e/prompt-queue-large.mjs

   A queue of 1,000 entries, dropped into the prompts of a clone in the program, opens in its Designer view in under two
   seconds, and a key typed in the type of an entry shows in under 100 ms. It needs dist/pages/ and dist/workspace/ (npm run
   build). */
import '../git-settings.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { expand, row } from './page.mjs';
import { assert, cloneOfExample, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

/* within how long the queue opens, and a key shows (SC-004) */
const OPENS = 2000;
const KEY = 100;
const ENTRIES = 1000;

/* how long a key typed in the field that has the focus takes to show: from the moment the browser had the key, so that
   a page that is busy when it comes counts */
async function keyShown(page) {
  await page.evaluate(() => {
    const field = document.activeElement;
    const before = field.value;
    window.whenShown = new Promise(shown => {
      let start = 0;
      addEventListener('keydown', e => (start = e.timeStamp), { once: true, capture: true });
      const look = () => {
        if (field.value !== before) {
          shown(performance.now() - start);
        } else {
          requestAnimationFrame(look);
        }
      };
      requestAnimationFrame(look);
      setTimeout(() => {
        shown(Infinity);
      }, 3000);
    });
  });
  await page.keyboard.type('x');
  return page.evaluate(() => window.whenShown);
}

await test('a queue of 1,000 entries opens in under two seconds, and a key typed in it shows in under 100 ms', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    const prompts = join(clone.folder, 'ai/prompts');
    const head = (await readFile(join(prompts, 'next-for-the-agent.prompts.md'), 'utf8')).split('## Prompts')[0];
    const entries = Array.from(
      { length: ENTRIES },
      (_, at) => `- [ ] **Type ${at % 7}**\n  Prompt number ${at + 1}, of a few words.\n`,
    );
    await writeFile(join(prompts, 'large.prompts.md'), `${head}## Prompts\n\n${entries.join('')}`);
    const page = await newPage(await another(), errors);
    await inIde(page, program, clone.folder);
    await expand(page, 'Atlas Platform');
    await expand(page, 'AI');
    await expand(page, 'Prompts');
    const which = row(page, 'large');
    await which.waitFor({ timeout: 5000 });
    /* opened: its rows are drawn and it says how many entries it has */
    const started = Date.now();
    await which.click();
    await page.waitForFunction(
      count => document.querySelector('#doc [data-count]')?.textContent.trim() === `${count} entries`,
      ENTRIES,
      { timeout: 10000, polling: 'raf' },
    );
    await page.locator('#doc .pq-row[data-at="0"]').waitFor();
    const opened = Date.now() - started;
    console.log(`      ${ENTRIES} entries opened in ${opened} ms`);
    assert(opened < OPENS, `The queue of ${ENTRIES} entries opened in ${opened} ms.`);
    /* a key: from the press to the letter in the field, timed in the page */
    await page.locator('#doc .pq-row[data-at="0"] .pq-type').click();
    await page.keyboard.press('End');
    for (const when of ['at once', 'after a change was written']) {
      if (when !== 'at once') {
        await page.waitForTimeout(2000);
      }
      const shown = await keyShown(page);
      console.log(`      a key ${when} shown in ${Math.round(shown)} ms`);
      assert(shown < KEY, `A key typed ${when} in the queue of ${ENTRIES} entries showed in ${shown} ms.`);
    }
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of a prompt queue of 1,000 entries'));
