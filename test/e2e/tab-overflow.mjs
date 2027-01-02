/* The arrow at the end of a row of tabs whose tabs do not fit, as IntelliJ's and Rider's rows of editor tabs have it
   (Peter, 2026-12-19): node test/e2e/tab-overflow.mjs

   With few documents open the row of the open documents has no arrow. Opened until they do not fit, the row ends in an
   arrow; a click on it lists the tabs that are hidden, each with its icon, and choosing one shows its document and
   scrolls the row to its tab. A press elsewhere closes the list, and so does Escape. A split document area has an arrow
   on each group's row that needs one. It needs dist/ (npm run build). */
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
  const context = await browser.newContext({ viewport: { width: 1100, height: 800 }, reducedMotion: 'reduce' });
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

/* the names of the Explorer's rows */
const names = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('#tree .row')]
      .map(line => line.querySelector('.nm')?.textContent.trim() ?? '')
      .filter(Boolean),
  );
/* opens items from the Explorer, one after the other, until the row of the open documents does not hold them all */
async function overflow(page) {
  for (const name of await names(page)) {
    await row(page, name).click();
    await page.locator('#tabs .tab.on .tab-name', { hasText: name }).first().waitFor();
    if (await page.locator('#tabs .tabs-more').count()) {
      return;
    }
  }
  throw new Error('the open documents never filled their row');
}
/* the tabs of the active row that do not show whole, by name */
const hiddenNames = page =>
  page.evaluate(() => {
    const strip = document.querySelector('#tabs');
    const room = strip.getBoundingClientRect();
    const end = Math.min(room.right, strip.querySelector('.tabs-more').getBoundingClientRect().left);
    return [...strip.querySelectorAll('.tab')]
      .filter(tab => {
        const at = tab.getBoundingClientRect();
        return at.left < room.left - 1 || at.right > end + 1;
      })
      .map(tab => tab.querySelector('.tab-name').textContent);
  });
const listed = page => page.locator('body > .hidden-tabs > .mi').allInnerTexts();

await test('a row whose tabs fit has no arrow', async page => {
  await row(page, 'Ingestion').click();
  await page.locator('#tabs .tab.on .tab-name', { hasText: 'Ingestion' }).waitFor();
  await page.locator('#tabs .tab.on').click({ button: 'right' });
  await page.locator('body > .menu > .mi', { hasText: 'Close Other Tabs' }).click();
  await page.waitForFunction(() => document.querySelectorAll('#tabs .tab').length === 1);
  assert((await page.locator('#tabs .tabs-more').count()) === 0, 'no arrow while the tabs fit');
});

await test('the arrow lists the hidden tabs, and choosing one shows it', async page => {
  await overflow(page);
  const arrow = page.locator('#tabs .tabs-more');
  assert((await arrow.getAttribute('title')) === 'Show Hidden Tabs', 'the arrow says what it does');
  /* the arrow stays at the row's right end */
  const [strip, at] = await Promise.all([page.locator('#tabs').boundingBox(), arrow.boundingBox()]);
  assert(Math.abs(strip.x + strip.width - (at.x + at.width)) <= 1, 'the arrow is at the right end of the row');
  /* Pressed where it is, as a person does: a click of Playwright's scrolls the row to the arrow first, and the row goes
     back to its chosen tab a moment later, so the list and the row were compared at two places of the row whenever the
     computer was busy. */
  await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  await page.locator('body > .hidden-tabs').waitFor();
  const hidden = await hiddenNames(page);
  assert(hidden.length > 0, 'some tabs are hidden');
  const lines = await listed(page);
  assert(lines.join('|') === hidden.join('|'), `the list is the hidden tabs: ${lines} against ${hidden}`);
  assert(
    (await page.locator('body > .hidden-tabs > .mi .lead svg').count()) === lines.length,
    'every line has its tab icon',
  );
  const first = hidden[0];
  await page.locator('body > .hidden-tabs > .mi', { hasText: first }).first().click();
  await page.locator('#tabs .tab.on .tab-name', { hasText: first }).first().waitFor();
  assert((await page.locator('body > .hidden-tabs').count()) === 0, 'choosing closes the list');
  assert(!(await hiddenNames(page)).includes(first), 'the row scrolled to the chosen tab');
});

await test('a press elsewhere and Escape close the list', async page => {
  await overflow(page);
  const arrow = page.locator('#tabs .tabs-more');
  await arrow.click();
  await page.locator('body > .hidden-tabs').waitFor();
  await page.mouse.click(600, 500);
  assert((await page.locator('body > .hidden-tabs').count()) === 0, 'a press elsewhere closes the list');
  await arrow.click();
  await page.locator('body > .hidden-tabs').waitFor();
  await page.keyboard.press('Escape');
  assert((await page.locator('body > .hidden-tabs').count()) === 0, 'Escape closes the list');
  await arrow.click();
  await page.locator('body > .hidden-tabs').waitFor();
  await arrow.click();
  assert((await page.locator('body > .hidden-tabs').count()) === 0, 'a second click on the arrow closes the list');
});

await test('each group of a split document area has its own arrow', async page => {
  await overflow(page);
  await page.locator('#tabs .tab.on').click({ button: 'right' });
  await page.locator('body > .menu > .mi', { hasText: 'Split Right' }).first().click();
  await page.waitForFunction(() => document.querySelectorAll('#editors .ed-group').length === 2);
  const groups = page.locator('#editors .ed-group');
  /* the group at the left, which is not the active one, keeps its tabs and the arrow that lists the hidden ones */
  const left = groups.first();
  await left.locator('.tabs-more').waitFor();
  await left.locator('.tabs-more').click();
  assert((await listed(page)).length > 0, 'the left group lists its hidden tabs');
  await page.keyboard.press('Escape');
  /* each row keeps its arrow in sight, where the group leaves it no room for a tab as well */
  for (const group of [left, groups.nth(1)]) {
    const [strip, arrow] = await Promise.all([
      group.locator('.tabs').boundingBox(),
      group.locator('.tabs-more').boundingBox(),
    ]);
    assert(arrow && arrow.width > 0 && arrow.x >= strip.x - 1, 'the arrow shows in its row');
  }
});

await browser.close();
await site.close();
if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
