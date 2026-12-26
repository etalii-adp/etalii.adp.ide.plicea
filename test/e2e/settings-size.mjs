/* The size of the Settings dialog: node test/e2e/settings-size.mjs

   The dialog opens at its size, can be dragged larger from its corner but never smaller than it opened, keeps the size
   chosen when it is opened again, and shows an info tooltip beside its icon, in the dark and in the light theme. It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
let failed = 0;
const assert = (ok, message) => {
  if (!ok) {
    throw new Error(message);
  }
};

for (const theme of ['dark', 'light']) {
  const name = `settings: the dialog is resizable, never smaller than it opened, keeps its size and shows its tooltips beside their icons, in the ${theme} theme`;
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    colorScheme: theme,
  });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  try {
    await page.goto(site.url + 'ide/index.html?backend=browser');
    await page.waitForFunction(() => document.documentElement.classList.contains('drawn'), null, { timeout: 15_000 });
    const size = async () => {
      const box = await page.locator('.dlg.sizable').boundingBox();
      return { width: Math.round(box.width), height: Math.round(box.height) };
    };
    const open = async () => {
      await page.keyboard.press('Control+Alt+s');
      await page.locator('#settings').waitFor();
      /* the opening layout settles */
      await page.waitForFunction(() => document.querySelector('.dlg.sizable')?.classList.contains('sized'));
    };
    /* drags the bottom right corner by so much */
    const drag = async (dx, dy) => {
      const box = await page.locator('.dlg.sizable').boundingBox();
      const x = box.x + box.width - 4;
      const y = box.y + box.height - 4;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 5 });
      await page.mouse.up();
    };
    await open();
    const opened = await size();
    await drag(-200, -150);
    const smaller = await size();
    assert(
      smaller.width === opened.width && smaller.height === opened.height,
      `the dialog got smaller than it opened: ${JSON.stringify(opened)} to ${JSON.stringify(smaller)}`,
    );
    await drag(60, 40);
    const larger = await size();
    assert(larger.width > opened.width && larger.height > opened.height, 'the dialog did not get larger');
    const settingsBox = await page.locator('#settings').boundingBox();
    assert(settingsBox.height > 520, 'the pages did not grow with the dialog');
    await page.keyboard.press('Escape');
    await page.locator('#settings').waitFor({ state: 'detached' });
    await open();
    const again = await size();
    assert(
      Math.abs(again.width - larger.width) <= 2 && Math.abs(again.height - larger.height) <= 2,
      `the size was not kept: ${JSON.stringify(larger)} then ${JSON.stringify(again)}`,
    );
    /* an info tooltip shows beside its icon also once the page under it has scrolled: placed without a unit, it stayed
       where the unscrolled page had put it, out of sight */
    await page.locator('#settings').getByText('Tools', { exact: true }).first().click();
    await page.locator('#settings .st-main').evaluate(main => (main.scrollTop = 400));
    const icon = page.locator('#settings .st-row .st-info').filter({ visible: true }).first();
    await icon.hover();
    const at = await icon.boundingBox();
    const tip = await icon.evaluate(button => {
      const shown = button.parentElement.querySelector('.st-tip').getBoundingClientRect();
      return { top: shown.top, bottom: shown.bottom, left: shown.left };
    });
    assert(
      Math.min(Math.abs(tip.top - (at.y + at.height)), Math.abs(tip.bottom - at.y)) <= 12,
      `the tooltip is not beside its icon: icon at ${JSON.stringify(at)}, tooltip at ${JSON.stringify(tip)}`,
    );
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
await browser.close();
await site.close?.();
process.exit(failed ? 1 : 0);
