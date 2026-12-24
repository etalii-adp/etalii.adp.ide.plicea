/* The image (src/tools/adp-users/document-image): node test/e2e/image.mjs

   The inspection of a substation of the Atlas Platform, a JPEG file, is drawn on, moved, cropped and turned, which is
   written into that file and stays after the page was left; Undo leads back to what was drawn; it is saved as a file of
   each format, each of which is then shown as it was saved; another picture takes the place of a new one; and a guest
   sees the picture and draws on it. It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, KEYS, quiet, row } from './page.mjs';
import { serve } from './serve.mjs';
import { startRelay } from '../support/relay.mjs';

const relay = await startRelay();
const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
let failed = 0;
const assert = (ok, message) => {
  if (!ok) {
    throw new Error(message);
  }
};

async function test(name, body) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) {
    return;
  }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  try {
    await page.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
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

const ready = page => page.locator('#doc .im-room[data-ready]').waitFor();
const open = async page => {
  await row(page, 'Substation inspection').dblclick();
  await ready(page);
};
const menuItem = (page, label) => page.locator('body > .menu > .mi', { hasText: new RegExp(`^\\s*${label}`) }).first();
const says = (page, size) => page.locator('.im-says', { hasText: size }).waitFor();
const subject = (page, title) => page.locator('[data-panel="properties"]', { hasText: title }).waitFor();
const paper = page => page.locator('#doc .im-paper').boundingBox();
/* a drag from one place of the picture as it shows to another, each a share of it */
const drag = async (page, from, to) => {
  const { x, y, width, height } = await paper(page);
  await page.mouse.move(x + from[0] * width, y + from[1] * height);
  await page.mouse.down();
  await page.mouse.move(x + to[0] * width, y + to[1] * height, { steps: 6 });
  await page.mouse.up();
};
const way = async (page, key) => {
  await page.locator('#doc .im-room').focus();
  await page.keyboard.press(key);
};
/* the colour of the picture as it shows at a share of it */
const colourAt = async (page, across, down) => {
  const { x, y, width, height } = await paper(page);
  const png = await page.screenshot({
    clip: { x: Math.round(x + across * width), y: Math.round(y + down * height), width: 1, height: 1 },
  });
  return page.evaluate(async from => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${from}`;
    await picture.decode();
    const canvas = document.createElement('canvas');
    const on = canvas.getContext('2d');
    on.drawImage(picture, 0, 0);
    return [...on.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }, png.toString('base64'));
};
const near = (a, b) => a.every((part, at) => Math.abs(part - b[at]) < 24);
const until = async (page, holds, what) => {
  const end = Date.now() + 10000;
  while (!(await holds())) {
    if (Date.now() > end) {
      throw new Error(what);
    }
    await page.waitForTimeout(100);
  }
};
const RED = [229, 50, 45];
const newImage = async page => {
  await row(page, 'Documentation').click({ button: 'right' });
  await menuItem(page, 'New').hover();
  await page.locator('.menu .menu .mi', { hasText: /^\s*Image\s*$/ }).click();
  await page.locator('#tabs .on', { hasText: 'New Image' }).waitFor();
  await page.keyboard.press('Enter');
  await ready(page);
};
const replace = (page, file) => page.locator('#doc .im-file').setInputFiles(file);

await test('a rectangle is drawn, filled, moved with the pointer and the keys, and taken away', async page => {
  await open(page);
  await says(page, '1200 × 700');
  await way(page, 'r');
  await drag(page, [0.4, 0.1], [0.5, 0.3]);
  await subject(page, 'Rectangle');
  await page.locator('[data-panel="properties"] input[type=checkbox]').first().click();
  await until(page, async () => near(await colourAt(page, 0.43, 0.22), RED), 'the rectangle is not filled');
  await drag(page, [0.42, 0.2], [0.22, 0.2]);
  await until(page, async () => near(await colourAt(page, 0.23, 0.22), RED), 'the rectangle did not move');
  assert(!near(await colourAt(page, 0.46, 0.22), RED), 'the rectangle is still where it was');
  await page.keyboard.press(`${KEYS.mod}+z`);
  await until(page, async () => near(await colourAt(page, 0.43, 0.22), RED), 'Undo did not take the move back');
  await page.keyboard.press('Delete');
  await until(page, async () => !near(await colourAt(page, 0.43, 0.22), RED), 'the rectangle is still there');
});

await test('what is drawn is in the picture file, and there once the page is opened again', async page => {
  await open(page);
  await way(page, 'r');
  await drag(page, [0.4, 0.1], [0.5, 0.3]);
  await subject(page, 'Rectangle');
  await page.locator('[data-panel="properties"] input[type=checkbox]').first().click();
  await until(page, async () => near(await colourAt(page, 0.43, 0.22), RED), 'the rectangle is not filled');
  /* the change is in the storage a moment after it shows */
  await page.waitForTimeout(1500);
  await page.reload();
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await ready(page);
  await until(page, async () => near(await colourAt(page, 0.43, 0.22), RED), 'the picture file is as it was');
  /* it is part of the picture now, as in every picture file */
  await drag(page, [0.42, 0.2], [0.22, 0.2]);
  await page.waitForTimeout(300);
  assert(near(await colourAt(page, 0.43, 0.22), RED), 'what is in the file is still an object of its own');
});

await test('a text is typed on the picture, and typed in again', async page => {
  await open(page);
  await way(page, 't');
  const { x, y, width, height } = await paper(page);
  await page.mouse.click(x + 0.42 * width, y + 0.15 * height);
  await page.keyboard.type('Control room');
  await page.mouse.click(x + 0.6 * width, y + 0.05 * height);
  await subject(page, 'Control room');
  await page.keyboard.press('F2');
  await page.keyboard.type('Switch room');
  await page.keyboard.press('Escape');
  await subject(page, 'Switch room');
});

await test('it is cropped, turned and mirrored, and Remove Crop shows all of it again', async page => {
  await open(page);
  await way(page, 'c');
  await says(page, '1200 × 700');
  await drag(page, [0.25, 0.25], [0.75, 0.75]);
  await says(page, /^(59|60)\d × (34|35)\d$/);
  await page.getByTitle('Turn right').click();
  await says(page, /^(34|35)\d × (59|60)\d$/);
  await page.getByTitle('Mirror left and right').click();
  await page.getByRole('button', { name: 'Remove Crop' }).click();
  await says(page, '700 × 1200');
  for (let undone = 0; undone < 4; undone++) {
    await page.keyboard.press(`${KEYS.mod}+z`);
  }
  await says(page, '1200 × 700');
});

/* a GIF file of two pictures of 8 by 8, red and blue, one after the other */
const MOVING = Buffer.from(
  'R0lGODlhCAAIAIEAAP8AAAAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAMgAAACwAAAAACAAIAAAIDwABCBxIsKDBgwgTKkwYEAAh+QQBMgABACwAAAAACAAIAIEAAP8AAAAAAAAAAAAIDwABCBxIsKDBgwgTKkwYEAA7',
  'base64',
);

await test('it is saved as a file of each format, which is shown as it was saved', async page => {
  await open(page);
  const there = await colourAt(page, 0.02, 0.4);
  for (const [format, name] of [
    ['PNG', 'Substation inspection.png'],
    ['JPEG', 'Substation inspection.jpg'],
    ['BMP', 'Substation inspection.bmp'],
    ['GIF', 'Substation inspection.gif'],
  ]) {
    await page.getByRole('button', { name: 'Save Image As' }).click();
    await menuItem(page, format).click();
    await page.locator('.toast', { hasText: `Saved as ${name}` }).waitFor();
  }
  /* each is an image of its own beside it, which shows what was saved */
  const saved = page.locator('#tree .row', { has: page.locator('.nm:text-is("Substation inspection")') });
  await until(page, async () => (await saved.count()) === 5, 'the saved files are no images');
  const formats = [];
  for (let n = 1; n < 5; n++) {
    await saved.nth(n).dblclick();
    await page.waitForTimeout(400);
    await ready(page);
    await says(page, '1200 × 700');
    await until(page, async () => near(await colourAt(page, 0.02, 0.4), there), 'it is not as it was saved');
    formats.push(/a (\w+) file/.exec(await page.locator('.im-says').getAttribute('title'))?.[1]);
  }
  assert(formats.sort().join() === 'BMP,GIF,JPEG,PNG', `the files are ${formats.join()}`);
});

await test('another picture takes the place of a new one, in the format of its file', async page => {
  await newImage(page);
  await says(page, '1280 × 800');
  await replace(page, { name: 'moving.gif', mimeType: 'image/gif', buffer: MOVING });
  await says(page, '8 × 8');
  await until(page, async () => near(await colourAt(page, 0.5, 0.5), [255, 0, 0]), 'the picture is not shown');
  assert((await page.locator('.im-says').getAttribute('title')).includes('PNG'), 'the file is no PNG file any more');
  /* it is one still picture there, which is worked with as any other */
  await page.getByTitle('Turn right').click();
  await page.waitForTimeout(1000);
  await page.reload();
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await says(page, '8 × 8');
  assert((await page.locator('.im-says').getAttribute('title')).includes('PNG'), 'a change made it another format');
  assert(!(await page.getByTitle('Turn right').isDisabled()), 'it cannot be changed');
});

await test('a file that is no picture is refused in the Problems', async page => {
  await newImage(page);
  await replace(page, { name: 'letter.png', mimeType: 'image/png', buffer: Buffer.from('Dear all') });
  await page.getByText('letter.png is no PNG, JPEG, BMP or GIF picture').first().waitFor({ state: 'attached' });
  await says(page, '1280 × 800');
});

await test('a guest sees the picture, and what the guest draws on it reaches the host', async page => {
  await open(page);
  await page.locator('#doc .im-room').click({ button: 'right', position: { x: 60, y: 200 } });
  await menuItem(page, 'Collaborate').click();
  await page.locator('.dlg button.pri', { hasText: 'Start' }).click();
  const link = await page.locator('#co-running .co-address').first().inputValue();
  await page.locator('.dlg button[data-x]').click();
  const guest = await page.context().newPage();
  const errors = [];
  errorsTo(guest, errors, /Failed to load resource|WebSocket connection/);
  await guest.goto(link);
  await guest.locator('#co-name').fill('Ana');
  await guest.locator('#joinForm button.pri').click();
  await ready(guest);
  await says(guest, '1200 × 700');
  await way(guest, 'r');
  await drag(guest, [0.1, 0.5], [0.2, 0.7]);
  await subject(guest, 'Rectangle');
  await page.bringToFront();
  await until(page, async () => near(await colourAt(page, 0.1, 0.6), RED), 'the host does not see what the guest drew');
  assert(!errors.length, errors.join('\n'));
});

await browser.close();
await site.close?.();
await relay.close?.();
process.exit(failed ? 1 : 0);
