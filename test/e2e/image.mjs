/* The image (src/tools/adp-users/document-image): node test/e2e/image.mjs

   The inspection of a substation of the Atlas Platform is drawn on, moved, cropped, turned and saved as a file of each
   format, each of which is then shown as it was saved; an animated GIF moves until something is done to it; a new image
   takes a picture file from the computer; and a guest, whose page has no picture file, sees what is drawn and draws on
   it. It needs dist/ (npm run build). */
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
  if (!ok) throw new Error(message);
};

async function test(name, body) {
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
    if (Date.now() > end) throw new Error(what);
    await page.waitForTimeout(100);
  }
};
const RED = [229, 50, 45];
const newImage = async (page, file) => {
  await row(page, 'Documentation').click({ button: 'right' });
  await menuItem(page, 'New').hover();
  await page.locator('.menu .menu .mi', { hasText: /^\s*Image\s*$/ }).click();
  await page.locator('#tabs .on', { hasText: 'New Image' }).waitFor();
  await page.keyboard.press('Enter');
  await page.locator('#doc .im-add input').setInputFiles(file);
  await ready(page);
};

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
  await says(page, /^(63|64)\d × (39|40)\d$/);
  await page.getByTitle('Turn right').click();
  await says(page, /^(39|40)\d × (63|64)\d$/);
  await page.getByTitle('Mirror left and right').click();
  await page.getByRole('button', { name: 'Remove Crop' }).click();
  await says(page, '800 × 1280');
});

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
  await page.locator('#doc .im-room').click({ button: 'right', position: { x: 60, y: 200 } });
  await menuItem(page, 'Choose Another Image').click();
  for (const ending of ['png', 'jpg', 'bmp', 'gif']) {
    await page.locator('#doc .im-files button', { hasText: `Substation inspection.${ending}` }).waitFor();
  }
  /* the image itself is cropped: a saved file is shown by a new one */
  await row(page, 'Documentation').click({ button: 'right' });
  await menuItem(page, 'New').hover();
  await page.locator('.menu .menu .mi', { hasText: /^\s*Image\s*$/ }).click();
  await page.locator('#tabs .on', { hasText: 'New Image' }).waitFor();
  await page.keyboard.press('Enter');
  for (const ending of ['png', 'jpg', 'bmp', 'gif']) {
    await page.locator('#doc .im-files button', { hasText: `Substation inspection.${ending}` }).click();
    await ready(page);
    await says(page, '1200 × 700');
    await until(
      page,
      async () => near(await colourAt(page, 0.02, 0.4), there),
      `the ${ending} file does not look as the image did`,
    );
    await page.locator('#doc .im-room').click({ button: 'right', position: { x: 60, y: 200 } });
    await menuItem(page, 'Choose Another Image').click();
  }
});

/* a GIF file of two pictures of 8 by 8, red and blue, one after the other */
const MOVING = Buffer.from(
  'R0lGODlhCAAIAIEAAP8AAAAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAMgAAACwAAAAACAAIAAAIDwABCBxIsKDBgwgTKkwYEAAh+QQBMgABACwAAAAACAAIAIEAAP8AAAAAAAAAAAAIDwABCBxIsKDBgwgTKkwYEAA7',
  'base64',
);

await test('an animated GIF moves until something is done to it', async page => {
  await newImage(page, { name: 'moving.gif', mimeType: 'image/gif', buffer: MOVING });
  await says(page, '8 × 8');
  await page.locator('#doc .im-paper img').waitFor();
  await page.getByTitle('Turn right').click();
  await page.locator('#doc .im-paper img').waitFor({ state: 'detached' });
});

await test('a file that is no picture is refused in the Problems', async page => {
  await row(page, 'Documentation').click({ button: 'right' });
  await menuItem(page, 'New').hover();
  await page.locator('.menu .menu .mi', { hasText: /^\s*Image\s*$/ }).click();
  await page.locator('#tabs .on', { hasText: 'New Image' }).waitFor();
  await page.keyboard.press('Enter');
  await page
    .locator('#doc .im-add input')
    .setInputFiles({ name: 'letter.png', mimeType: 'image/png', buffer: Buffer.from('Dear all') });
  await page.getByText('letter.png is no PNG, JPEG, BMP or GIF picture').first().waitFor({ state: 'attached' });
});

await test('a guest sees what is drawn, without the picture, and what the guest draws reaches the host', async page => {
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
  await guest.locator('.im-note').waitFor();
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
