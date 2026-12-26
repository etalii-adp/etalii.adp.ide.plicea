/* The reports (src/tools/external/reporting-rdl and reporting-jrxml): node test/e2e/reports.mjs

   The reports of the Atlas Platform show their charts and tables; a new report of either format starts with a chart
   and a table, whose items are moved, resized, copied, removed and typed in, each a step of undo; its data is there to
   edit in the Table view, and its file is the report the format's own programs read. It needs dist/ (npm run build). */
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
  const context = await browser.newContext({ viewport: { width: 1500, height: 950 }, reducedMotion: 'reduce' });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  try {
    await page.goto(site.url + 'ide/index.html?backend=browser');
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await quiet(page);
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

/* until something holds */
const until = async (page, holds, what) => {
  const end = Date.now() + 10000;
  while (!(await holds())) {
    if (Date.now() > end) {
      throw new Error(what);
    }
    await page.waitForTimeout(100);
  }
};
const exactly = label => new RegExp(`^\\s*${label}\\s*$`);
const menuItem = (page, label) => page.locator('.menu .mi', { hasText: label }).last();
const boxes = page => page.locator('#doc .rp-box');
const boxOf = (page, key) => page.locator(`#doc .rp-box[data-el="${key}"]`).boundingBox();
const view = (page, label) =>
  page
    .locator('button, [role=tab]')
    .filter({ hasText: exactly(label) })
    .first();
const says = (page, words) =>
  until(page, async () => (await page.locator('#doc').innerText()).includes(words), `the report does not say ${words}`);

await test('the reports of the example show their charts, tables and texts', async page => {
  await expand(page, 'Data analysis');
  await expand(page, 'Views');
  for (const [name, words] of [
    ['Load forecast overview', 'Peak load by region (MW)'],
    ['Outage heatmap', 'Outages by region and day of the week'],
    ['Data quality monitor', 'Failed checks by source, last 7 days'],
  ]) {
    await row(page, name).dblclick();
    await says(page, words);
    await until(page, async () => (await page.locator('#doc path').count()) > 10, `${name} draws no chart`);
  }
});

for (const [label, start] of [
  ['RDL Report', '<Report'],
  ['JRXML Report', '<jasperReport'],
]) {
  await test(`a new ${label} is drawn, changed and undone`, async page => {
    await row(page, 'Documentation').click({ button: 'right' });
    await menuItem(page, 'Accepted Tools').click();
    await page.keyboard.type(label);
    await page
      .locator('label')
      .filter({ hasText: exactly(label) })
      .first()
      .click();
    await page.keyboard.press('Escape');
    /* the menu has it once the folder says that it takes it */
    const added = page
      .locator('.menu .menu .mi')
      .filter({ hasText: exactly(label) })
      .first();
    await until(
      page,
      async () => {
        await page.keyboard.press('Escape');
        await row(page, 'Documentation').click({ button: 'right' });
        await menuItem(page, /^\s*New/).hover();
        await page.waitForTimeout(300);
        return added.isVisible();
      },
      `the folder takes no ${label}`,
    );
    await added.click();
    await page.locator('input:focus').waitFor();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('Quarter figures');
    await page.keyboard.press('Enter');
    await row(page, 'Quarter figures').dblclick();
    await boxes(page).first().waitFor();

    /* the chart is the highest of the items */
    const items = await boxes(page).evaluateAll(all =>
      all.map(one => ({ key: one.dataset.el, high: one.getBoundingClientRect().height })),
    );
    const { key } = items.sort((a, b) => b.high - a.high)[0];
    const count = items.length;
    const first = await boxOf(page, key);
    const at = async (x, y, wide, what) =>
      until(
        page,
        async () => {
          const now = await boxOf(page, key);
          return (
            now &&
            Math.abs(now.x - first.x - x) < 9 &&
            Math.abs(now.y - first.y - y) < 9 &&
            Math.abs(now.width - first.width - wide) < 9
          );
        },
        what,
      );
    await page.mouse.move(first.x + first.width / 2, first.y + 30);
    await page.mouse.down();
    await page.mouse.move(first.x + first.width / 2 + 20, first.y + 110, { steps: 6 });
    await page.mouse.up();
    await at(20, 80, 0, 'the chart did not move');

    const corner = await page.locator('#doc .rp-handle[data-corner="se"]').boundingBox();
    await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
    await page.mouse.down();
    await page.mouse.move(corner.x - 60, corner.y + 40, { steps: 5 });
    await page.mouse.up();
    await at(20, 80, -62, 'the chart did not get smaller');

    await page.keyboard.press(`${KEYS.mod}+z`);
    await at(20, 80, 0, 'its size was not undone');
    await page.keyboard.press(`${KEYS.mod}+z`);
    await at(0, 0, 0, 'its move was not undone');
    await page.keyboard.press(`${KEYS.mod}+Shift+z`);
    await at(20, 80, 0, 'its move was not done again');
    await page.keyboard.press(`${KEYS.mod}+z`);
    await at(0, 0, 0, 'its move was not undone again');

    const counted = (number, what) => until(page, async () => (await boxes(page).count()) === number, what);
    await page.keyboard.press(`${KEYS.mod}+c`);
    await page.keyboard.press(`${KEYS.mod}+v`);
    await counted(count + 1, 'the copy was not pasted');
    await page.keyboard.press('Delete');
    await counted(count, 'the copy was not removed');

    /* the title is the topmost item */
    const title = await boxes(page).evaluateAll(all => {
      const [top] = all.map(one => one.getBoundingClientRect()).sort((a, b) => a.y - b.y);
      return { x: top.x + 20, y: top.y + top.height / 2 };
    });
    await page.mouse.dblclick(title.x, title.y);
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('Figures of the quarter');
    await page.keyboard.press('Control+Enter');
    await says(page, 'Figures of the quarter');

    await view(page, 'Table').click();
    await page.locator('#doc input, #doc td, #doc [role=gridcell]').first().waitFor();
    await view(page, 'Text').click();
    await says(page, start);
  });
}

await browser.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'All reports work.');
process.exit(failed ? 1 : 0);
