/* The PDF document (src/tools/adp-users/document-pdf): node test/e2e/pdf.mjs

   The policy of the Atlas Platform is drawn with its linked passages, a link icon leads to the variable it is linked
   with and that variable's back to the passage, a sentence is marked with a click and linked from its context menu, words
   are found, the button that leads a level higher stays in its place, and a new document takes a PDF file from the
   computer. It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, KEYS, quiet, row } from './page.mjs';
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
  page.setDefaultTimeout(15000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  try {
    await page.goto(site.url + 'ide/index.html?backend=browser');
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await quiet(page);
    await expand(page, 'Documentation');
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

const open = async page => {
  await row(page, 'Data quality policy').dblclick();
  await page.locator('#doc .pd-sheet canvas').first().waitFor();
  await page.locator('#doc .pd-text span').first().waitFor();
};
const text = (page, words) => page.locator('#doc .pd-text span', { hasText: words }).first();
const marks = page => page.locator('#doc .pd-mark');
const menuItem = (page, label) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${label}")`) }).first();
/* until a locator matches as many elements as expected */
const count = async (page, locator, wanted, what) => {
  const until = Date.now() + 10000;
  for (;;) {
    const now = await locator.count();
    if (now === wanted) {
      return;
    }
    if (Date.now() > until) {
      throw new Error(`${what}: ${now} rather than ${wanted}`);
    }
    await page.waitForTimeout(50);
  }
};

await test('a linked sentence leads to the item it is linked with, and that item back to the sentence', async page => {
  await open(page);
  await count(page, marks(page), 7, 'the passages of the policy');
  await count(page, page.locator('#doc .pd-link'), 7, 'the link icons of the policy');
  await page.locator('#doc .pd-link [data-link-icon]').first().click();
  await page.locator('#tabs .on', { hasText: 'Data quality dynamics' }).waitFor();
  const variable = page.locator('#doc [data-item="511lpmp5pj8iildl5d1ltnvhl"]');
  await variable.locator('[data-link-icon]').click();
  await page.locator('#tabs .on', { hasText: 'Data quality policy' }).waitFor();
  await page.locator('#doc .pd-mark.on[data-item="511lpmp5pj8iildl5d1ltnvhl"]').waitFor();
});

await test('a sentence is marked with a click, a paragraph is linked from its menu, and Delete takes a mark away', async page => {
  await open(page);
  await count(page, marks(page), 7, 'the passages of the policy');
  await page.locator('#doc .pd-room').focus();
  await page.keyboard.press('s');
  await text(page, 'written for the people').hover();
  await page.locator('#doc .pd-hover').first().waitFor();
  await text(page, 'written for the people').click();
  await count(page, marks(page), 8, 'the passages once one is marked');
  await page.locator('#doc .pd-mark.on').waitFor();
  await page.keyboard.press('Delete');
  await count(page, marks(page), 7, 'the passages once it is taken away');
  await text(page, 'Atlas Platform turns meter readings').click({ button: 'right' });
  await menuItem(page, 'Link Paragraph').click();
  await page.getByPlaceholder('Filter items').waitFor();
  await count(page, marks(page), 8, 'the passages once one is linked');
});

await test('the button that leads a level higher is at the top left of the pages, also where the PDF opens scrolled', async page => {
  await open(page);
  /* how far the button is from the top left of the room of the pages */
  const place = () =>
    page.evaluate(() => {
      const [up, room] = ['#cv-up', '#doc .pd-room'].map(one => document.querySelector(one).getBoundingClientRect());
      return `${Math.round(up.left - room.left)}, ${Math.round(up.top - room.top)}`;
    });
  const first = await place();
  /* a little down, where the first page starts: when it is opened again it is there still */
  await page.locator('#doc .pd-room').evaluate(room => {
    room.scrollTop = 16;
  });
  await page.waitForTimeout(200);
  await row(page, 'Data quality dynamics').dblclick();
  await page.locator('#tabs .on', { hasText: 'Data quality dynamics' }).waitFor();
  await open(page);
  const top = await page.locator('#doc .pd-room').evaluate(room => room.scrollTop);
  assert(top > 0, 'the PDF does not open where it was left');
  const again = await place();
  assert(again === first, `the button is at ${again} rather than ${first}`);
});

await test('words are found, and Enter goes to the next place', async page => {
  await open(page);
  await page.locator('#doc .pd-room').focus();
  await page.keyboard.press(`${KEYS.mod}+f`);
  await page.keyboard.type('shared model');
  await page.locator('.pd-count', { hasText: /^1 of \d+$/ }).waitFor();
  await page.keyboard.press('Enter');
  await page.locator('.pd-count', { hasText: /^2 of \d+$/ }).waitFor();
  await page.locator('#doc .pd-found.on').first().waitFor();
});

await test('a new document takes a PDF file from the computer', async page => {
  await row(page, 'Documentation').click({ button: 'right' });
  await menuItem(page, 'New').hover();
  await page.locator('.menu .menu .mi', { hasText: /^\s*PDF document\s*$/ }).click();
  await page.locator('#tabs .on', { hasText: 'New PDF document' }).waitFor();
  await page.keyboard.press('Enter');
  await page
    .locator('#doc .pd-add input')
    .setInputFiles(resolve('examples/atlas-platform/documentation/data-quality-policy.pdf'));
  await page.locator('#doc .pd-sheet canvas').first().waitFor();
  await count(page, page.locator('#doc .pd-sheet'), 3, 'the pages');
  await count(page, marks(page), 0, 'the passages of a new document');
});

await browser.close();
await site.close?.();
process.exit(failed ? 1 : 0);
