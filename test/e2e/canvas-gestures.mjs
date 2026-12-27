/* What the mouse does on a canvas, the same on every one (gestures.ts, Peter 2026-12-14): node test/e2e/canvas-gestures.mjs

   On a causal loop diagram, a drag with the right button moves the diagram and opens no menu, and a right click that
   did not move opens the diagram's menu; a left drag on the empty diagram draws a frame that selects, and moves the
   diagram once the Canvas page of the Settings dialog says a left drag moves it; the middle button moves nothing. The
   same on the canvas of a level (Documentation). It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, row } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
const errors = [];
let failed = 0;
const fail = message => {
  throw new Error(message);
};
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const page = await context.newPage();
page.setDefaultTimeout(8000);
errorsTo(page, errors, /Failed to load resource|WebSocket connection/);

async function test(name, run) {
  try {
    await run();
    if (errors.length) {
      fail(errors.splice(0).join('; '));
    }
    console.log(`ok    ${name}`);
  } catch (e) {
    failed++;
    errors.length = 0;
    console.log(`FAIL  ${name}: ${e.message}`);
  }
}

/* a drag with a button from one point by so much */
async function dragWith(button, from, dx, dy) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down({ button });
  await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 4 });
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 4 });
  await page.mouse.up({ button });
}
const menuShows = () => page.locator('body > .menu').isVisible();
async function closeMenu() {
  if (await menuShows()) {
    await page.keyboard.press('Escape');
  }
  await page
    .locator('body > .menu')
    .waitFor({ state: 'detached', timeout: 2000 })
    .catch(() => undefined);
}
/* where the first variable of the diagram is on the page */
const firstAt = async () => {
  const box = await page.locator('#doc .km-loops .kn').first().boundingBox();
  return { x: Math.round(box.x), y: Math.round(box.y) };
};
/* a point of the empty diagram: the room's bottom left, beside every variable */
const emptyAt = async () => {
  const room = await page.locator('#doc .surf').boundingBox();
  return { x: room.x + 30, y: room.y + room.height - 60 };
};
const selectedCount = () => page.locator('#doc .km-loops .kn.on').count();

async function setLeftDrag(value) {
  await page.keyboard.press('Control+Alt+s');
  await page.locator('#settings').waitFor();
  await page.locator('.st-page[data-page="Canvas"]').click();
  await page.locator('[data-key="canvas.leftDrag"] select').selectOption(value);
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  await page.locator('#settings').waitFor({ state: 'detached' });
}

await test('causal loop: the right button moves the diagram, and a right click opens its menu', async () => {
  await page.goto(`${site.url}ide/index.html?backend=browser`);
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await expand(page, 'Documentation');
  await row(page, 'Data quality dynamics').dblclick();
  await page.locator('#doc .km-loops').waitFor();
  await page.locator('#dg-fit').click();
  await page.waitForTimeout(300);
  const before = await firstAt();
  await dragWith('right', await emptyAt(), 80, -40);
  const after = await firstAt();
  if (after.x - before.x !== 80 || after.y - before.y !== -40) {
    fail(`a right drag moved the diagram from ${JSON.stringify(before)} to ${JSON.stringify(after)}`);
  }
  await page.waitForTimeout(500);
  if (await menuShows()) {
    fail('a right drag opened the menu');
  }
  await page.mouse.click((await emptyAt()).x, (await emptyAt()).y, { button: 'right' });
  await page
    .locator('body > .menu')
    .waitFor({ timeout: 2000 })
    .catch(() => fail('a right click opens no menu'));
  await closeMenu();
  const still = await firstAt();
  await dragWith('middle', await emptyAt(), 60, 60);
  const now = await firstAt();
  if (now.x !== still.x || now.y !== still.y) {
    fail('the middle button moved the diagram');
  }
});

await test('causal loop: a left drag frames by default, and moves the diagram where the Canvas page says so', async () => {
  await page.keyboard.press('Escape');
  const first = await page.locator('#doc .km-loops .kn').first().boundingBox();
  const from = { x: first.x - 20, y: first.y - 20 };
  const before = await firstAt();
  await dragWith('left', from, first.width + 40, first.height + 40);
  if ((await selectedCount()) < 1) {
    fail('a left drag around a variable selected nothing');
  }
  const framed = await firstAt();
  if (framed.x !== before.x || framed.y !== before.y) {
    fail('a left drag that framed moved the diagram');
  }
  await page.keyboard.press('Escape');
  await setLeftDrag('move');
  await dragWith('left', await emptyAt(), 50, 30);
  const moved = await firstAt();
  if (moved.x - framed.x !== 50 || moved.y - framed.y !== 30) {
    fail(
      `with "moves the canvas" a left drag moved the diagram from ${JSON.stringify(framed)} to ${JSON.stringify(moved)}`,
    );
  }
  await setLeftDrag('frame');
});

await test('the canvas of a level: the right button moves it, and a right click opens its menu', async () => {
  await row(page, 'Documentation').dblclick();
  await page.locator('#doc .cv .card').first().waitFor();
  const cardAt = async () => {
    const box = await page.locator('#doc .cv .card').first().boundingBox();
    return { x: Math.round(box.x), y: Math.round(box.y) };
  };
  const room = await page.locator('#doc .cv').boundingBox();
  const empty = { x: room.x + room.width - 60, y: room.y + room.height - 80 };
  const before = await cardAt();
  await dragWith('right', empty, -70, 30);
  const after = await cardAt();
  if (after.x - before.x !== -70 || after.y - before.y !== 30) {
    fail(`a right drag moved the canvas from ${JSON.stringify(before)} to ${JSON.stringify(after)}`);
  }
  await page.waitForTimeout(500);
  if (await menuShows()) {
    fail('a right drag opened the menu');
  }
  await page.mouse.click(empty.x, empty.y, { button: 'right' });
  await page
    .locator('body > .menu')
    .waitFor({ timeout: 2000 })
    .catch(() => fail('a right click opens no menu'));
  await closeMenu();
});

await browser.close();
await site.close?.();
if (failed) {
  console.log(`canvas gestures: ${failed} failed`);
  process.exit(1);
}
console.log('canvas gestures: all passed');
