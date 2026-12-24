/* Another place for an item among those of its own level (Peter, 2026-12-16), where Plicea runs in a browser as at
   plicea.net: node test/e2e/reorder.mjs

   Move Up and Move Down of the Explorer's context menu, and Alt+Shift with an arrow, give an item the place before or
   after the item beside it; a row dragged to the top or the bottom of another goes before or after it, with a line
   where it will go; and the order stays after the page is opened again, because it is the order of the entries of the
   level's .adp. It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, row } from './page.mjs';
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
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await row(page, 'Ingestion').waitFor();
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
/* the names of the rows right under the project's, in their order */
const topLevel = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('#tree .row')]
      .filter(one => /--d:\s*1\b/.test(one.getAttribute('style') ?? ''))
      .map(one => one.querySelector('.nm')?.textContent ?? ''),
  );
/* waits until the rows right under the project's are in this order */
async function inOrder(page, names, what) {
  for (let tries = 0; tries < 80; tries++) {
    if (JSON.stringify(await topLevel(page)) === JSON.stringify(names)) {
      return;
    }
    await page.waitForTimeout(100);
  }
  throw new Error(`${what}: the order is ${(await topLevel(page)).join(', ')}, not ${names.join(', ')}`);
}
const disabled = async entry =>
  (await entry.getAttribute('class')).includes('dis') || (await entry.getAttribute('aria-disabled')) === 'true';

await test('Move Up and Move Down give an item another place in its level, and the first offers no Move Up', async page => {
  const first = await topLevel(page);
  assert(first.length >= 3, `the project holds ${first.join(', ')}`);
  const [a, b, c] = first;
  await row(page, a).click({ button: 'right' });
  assert(await disabled(menuItem(page, 'Move Up')), 'the first item offers Move Up');
  await menuItem(page, 'Move Down').click();
  await inOrder(page, [b, a, c, ...first.slice(3)], 'after Move Down');
  await row(page, c).click({ button: 'right' });
  await menuItem(page, 'Move Up').click();
  await inOrder(page, [b, c, a, ...first.slice(3)], 'after Move Up');
  /* the keys of both */
  await row(page, b).click();
  await page.keyboard.press('Alt+Shift+ArrowDown');
  await inOrder(page, [c, b, a, ...first.slice(3)], 'after Alt+Shift+Down');
  await page.keyboard.press('Alt+Shift+ArrowUp');
  await inOrder(page, [b, c, a, ...first.slice(3)], 'after Alt+Shift+Up');
  /* the order is the project's: it is there when the page opens again */
  await page.reload();
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await row(page, a).waitFor();
  await inOrder(page, [b, c, a, ...first.slice(3)], 'after the page opened again');
});

await test('an item clicked while another one is moved stays selected once the move is answered', async page => {
  const [a, b, c] = await topLevel(page);
  await row(page, c).click({ button: 'right' });
  /* the click comes in the moment the tree shows the move, which is before the move is answered */
  await page.evaluate(name => {
    const named = () =>
      [...document.querySelectorAll('#tree .row')].find(one => one.querySelector('.nm')?.textContent === name);
    const order = () => [...document.querySelectorAll('#tree .row .nm')].map(one => one.textContent).join();
    const before = order();
    const seen = new MutationObserver(() => {
      if (order() === before) {
        return;
      }
      seen.disconnect();
      named().click();
    });
    seen.observe(document.querySelector('#tree'), { childList: true, subtree: true, characterData: true });
  }, a);
  await menuItem(page, 'Move Up').click();
  await page.waitForTimeout(1500);
  const now = await topLevel(page);
  assert(now[1] === c && now[2] === b, `the order is ${now.join(', ')}`);
  const selected = await page.locator('#tree .row.sel .nm').allTextContents();
  assert(selected.join() === a, `${selected.join()} is selected, not ${a}`);
});

await test('a row dragged to the top of another goes before it, with a line where it will go', async page => {
  const first = await topLevel(page);
  const [a, b, c] = first;
  const target = row(page, a);
  const box = await target.boundingBox();
  const data = await page.evaluateHandle(() => new DataTransfer());
  await row(page, c).dispatchEvent('dragstart', { dataTransfer: data });
  const over = { dataTransfer: data, clientX: box.x + 40, clientY: box.y + 2 };
  await target.dispatchEvent('dragover', over);
  assert((await target.getAttribute('class')).includes('drop-before'), 'no line is drawn above the row');
  await target.dispatchEvent('drop', over);
  await inOrder(page, [c, a, b, ...first.slice(3)], 'after the drop');
  assert(!(await page.locator('#tree .row.drop-before, #tree .row.drop-after').count()), 'the line stays');
});

await browser.close();
site.close?.();
process.exit(failed ? 1 : 0);
