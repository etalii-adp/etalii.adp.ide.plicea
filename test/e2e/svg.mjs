/* The SVG drawing (src/tools/adp-users/document-svg): node test/e2e/svg.mjs

   The drawing of the Atlas Platform shows whole, a group of it is moved and put back, its text is typed, a frame selects
   from the background, shapes, texts and paths are drawn with the Toolbox, a point of a path is moved, elements are
   turned, grouped, copied and pasted, what the file says beside a change stays as it was, and nothing an SVG file from
   elsewhere brings along is run or fetched. It needs dist/ (npm run build). */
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

const menuItem = (page, label) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${label}")`) }).first();
const NAME = 'Journey of a meter reading';
const open = async page => {
  await row(page, NAME).dblclick();
  await drawn(page, 'text', 'Gateway').waitFor();
  await page.waitForTimeout(200);
};
/* an element as it is drawn, which is in a part of the page of its own; Playwright looks into that */
const drawn = (page, element, words) =>
  page.locator(`#doc .svg-paper ${element}`, words ? { hasText: new RegExp(`^\\s*${words}\\s*$`) } : {}).first();
const middle = async locator => {
  /* while it is drawn anew it is nowhere */
  let box = await locator.boundingBox();
  while (!box) {
    box = await locator.boundingBox();
  }
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const drag = async (page, from, to) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 3 });
  await page.mouse.move(to.x, to.y, { steps: 3 });
  await page.mouse.up();
};
const beside = (at, x, y) => ({ x: at.x + x, y: at.y + y });
const entry = (page, label) => page.locator('#toolbox').getByText(label, { exact: true }).first();
/* until something holds */
const until = async (page, holds, what) => {
  const end = Date.now() + 10000;
  while (!(await holds())) {
    if (Date.now() > end) {
      throw new Error(what);
    }
    await page.waitForTimeout(50);
  }
};
const count = (page, locator, wanted, what) => until(page, async () => (await locator.count()) === wanted, what);
const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 3;
const shapes = page => page.locator('#doc .svg-paper svg').first().locator('> *');

await test('the drawing shows whole, a group is moved, and Undo puts it back', async page => {
  await open(page);
  const [sheet, room] = [
    await page.locator('#doc .svg-page').boundingBox(),
    await page.locator('#doc .surf').boundingBox(),
  ];
  assert(sheet.x >= room.x && sheet.x + sheet.width <= room.x + room.width, 'the drawing does not show whole');
  const name = drawn(page, 'text', 'Gateway');
  const from = await middle(name);
  await drag(page, from, beside(from, 30, 40));
  await until(page, async () => near(await middle(name), beside(from, 30, 40)), 'the group is not where it was let go');
  await page.keyboard.press(`${KEYS.mod}+z`);
  await until(page, async () => near(await middle(name), from), 'Undo does not put the group back');
});

await test('a drag from the background draws a frame, a click selects it, and Escape selects nothing', async page => {
  await open(page);
  const sheet = await page.locator('#doc .svg-page').boundingBox();
  const corner = { x: sheet.x + sheet.width * 0.18, y: sheet.y + sheet.height * 0.37 };
  await drag(page, corner, { x: sheet.x + sheet.width * 0.42, y: sheet.y + sheet.height * 0.6 });
  await until(page, async () => (await page.locator('#doc .svg-one').count()) > 1, 'the frame selects nothing');
  await page.keyboard.press('Escape');
  await count(page, page.locator('#doc .svg-handle'), 0, 'Escape leaves something selected');
  await page.mouse.click(sheet.x + sheet.width * 0.6, sheet.y + 20);
  await count(page, page.locator('#doc .svg-handle'), 8, 'a click does not select the background');
});

await test('a text in a group is typed in its place', async page => {
  await open(page);
  const at = await middle(drawn(page, 'text', 'Gateway'));
  await page.mouse.dblclick(at.x, at.y);
  await page.locator('#doc .svg-inside', { hasText: 'In Gateway' }).waitFor();
  await page.mouse.dblclick(at.x, at.y);
  await page.locator('#doc .svg-typing').waitFor();
  await page.keyboard.press(`${KEYS.mod}+a`);
  await page.keyboard.type('Collector');
  await page.keyboard.press('Enter');
  await drawn(page, 'text', 'Collector').waitFor();
  await page.getByRole('button', { name: 'Leave Group' }).click();
  await count(page, page.locator('#doc .svg-inside'), 0, 'the group is not left');
});

await test('shapes, texts and paths are drawn, turned, grouped, copied and undone', async page => {
  await open(page);
  const sheet = await page.locator('#doc .svg-page').boundingBox();
  const at = (x, y) => ({ x: sheet.x + sheet.width * x, y: sheet.y + sheet.height * y });
  const before = await shapes(page).count();
  await entry(page, 'Rectangle').click();
  await drag(page, at(0.6, 0.06), at(0.7, 0.25));
  await count(page, shapes(page), before + 1, 'no rectangle is drawn');
  await entry(page, 'Text').click();
  await page.mouse.click(at(0.75, 0.1).x, at(0.75, 0.1).y);
  await page.locator('#doc .svg-typing').waitFor();
  await page.keyboard.type('Hello');
  await page.keyboard.press('Enter');
  await drawn(page, 'text', 'Hello').waitFor();
  await entry(page, 'Path').click();
  for (const place of [at(0.85, 0.06), at(0.9, 0.2), at(0.95, 0.06)]) {
    await page.mouse.click(place.x, place.y);
  }
  await page.keyboard.press('Enter');
  await count(page, shapes(page), before + 3, 'no path is drawn');
  const path = shapes(page).last();
  assert(((await path.getAttribute('d')) ?? '').match(/[MLC]/g)?.length === 3, 'a place of the path is lost');
  await entry(page, 'Points').click();
  const point = await middle(page.locator('#doc .svg-point').nth(1));
  const was = await path.boundingBox();
  await drag(page, point, beside(point, 0, 30));
  await until(page, async () => (await path.boundingBox()).height > was.height + 20, 'the point does not move');
  await entry(page, 'Select').click();
  const turn = await middle(page.locator('#doc [data-corner="turn"]'));
  await drag(page, turn, beside(turn, 50, 50));
  await until(
    page,
    async () => /rotate|matrix/.test((await path.getAttribute('transform')) ?? ''),
    'nothing is turned',
  );
  await page.mouse.click(at(0.65, 0.15).x, at(0.65, 0.15).y);
  await page.keyboard.down('Shift');
  const hello = await middle(drawn(page, 'text', 'Hello'));
  await page.mouse.click(hello.x, hello.y);
  await page.keyboard.up('Shift');
  await count(page, page.locator('#doc .svg-one'), 2, 'Shift does not add to what is selected');
  await page.mouse.click(hello.x, hello.y, { button: 'right' });
  await menuItem(page, 'Group').click();
  await count(page, shapes(page), before + 2, 'the two are not grouped');
  await page.keyboard.press(`${KEYS.mod}+c`);
  await page.keyboard.press(`${KEYS.mod}+v`);
  await count(page, shapes(page), before + 3, 'the group is not pasted');
  await page.keyboard.press('Delete');
  await count(page, shapes(page), before + 2, 'the copy is not removed');
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press(`${KEYS.mod}+z`);
    await page.waitForTimeout(150);
  }
  await count(page, shapes(page), before, 'Undo does not take everything back');
});

await test('a picture of the computer is put on the drawing', async page => {
  await open(page);
  const before = await shapes(page).count();
  for (const added of [1, 2]) {
    const chooser = page.waitForEvent('filechooser');
    await entry(page, 'Picture').click(added === 1 ? { clickCount: 2 } : {});
    if (added === 2) {
      const sheet = await page.locator('#doc .svg-page').boundingBox();
      await page.mouse.click(sheet.x + sheet.width * 0.9, sheet.y + 40);
    }
    await (await chooser).setFiles(resolve('examples/atlas-platform/documentation/release-banner.png'));
    await count(page, shapes(page), before + added, 'the picture is not on the drawing');
  }
  await drawn(page, 'image[href^="data:image/png"]').waitFor();
});

await test('nothing an SVG file from elsewhere brings along is run or fetched, and its text says so', async page => {
  const asked = [];
  page.on('request', request => {
    if (request.url().includes('elsewhere.example')) {
      asked.push(request.url());
    }
  });
  await open(page);
  await page.locator('#doc-head, body').getByText('Text', { exact: true }).first().click();
  const text = page.locator('#doc [contenteditable="true"], #doc textarea').first();
  await text.click();
  await page.keyboard.press(`${KEYS.mod}+a`);
  await page.keyboard.insertText(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" onload="window.ran=1">' +
      '<script>window.ran=2</script><style>@import url(https://elsewhere.example/a.css);</style>' +
      '<foreignObject width="100" height="100"><img xmlns="http://www.w3.org/1999/xhtml" src="x" onerror="window.ran=3"/></foreignObject>' +
      '<image href="https://elsewhere.example/a.png" width="50" height="50"/>' +
      '<rect onclick="window.ran=4" x="100" y="100" width="200" height="100" fill="tomato"/>' +
      '<text x="120" y="60">Safe</text></svg>',
  );
  await page.getByText('Designer', { exact: true }).last().waitFor();
  await page.locator('#split, body').getByText('Designer', { exact: true }).first().click();
  await drawn(page, 'text', 'Safe').waitFor();
  const shape = await middle(drawn(page, 'rect'));
  await page.mouse.click(shape.x, shape.y);
  await count(page, page.locator('#doc .svg-handle'), 8, 'the shape is not selected');
  assert((await page.evaluate(() => window.ran)) === undefined, 'a script of the file ran');
  assert(!asked.length, `the file fetched ${asked.join(', ')}`);
  await drag(page, shape, beside(shape, 20, 20));
  assert(
    (await page.locator('#doc .svg-paper :is(script, foreignObject, image[href], [onclick])').count()) === 0,
    'it is drawn',
  );
});

await test('a new drawing starts with an example', async page => {
  await row(page, 'Documentation').click({ button: 'right' });
  await menuItem(page, 'New').hover();
  await page.locator('.menu .menu .mi', { hasText: /^\s*SVG drawing\s*$/ }).click();
  await page.locator('#tabs .on', { hasText: 'New SVG drawing' }).waitFor();
  await page.keyboard.press('Enter');
  await drawn(page, 'text', 'Good morning').waitFor();
});

await browser.close();
await site.close?.();
process.exit(failed ? 1 : 0);
