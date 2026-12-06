/* Collaborate on a Scribbles document (spec 102, US1 to US3): a host in the showcase and two guests, each in a browser
   context of its own, connected through the tests' signalling relay on the loopback. The guests join within five
   seconds and see the drawing as the host has it; pointers, strokes as they grow, selections and finished gestures
   of each are shown at the others and written in the host's document; Undo and Redo take back one's own steps and
   keep another's work. node test/e2e/collaborate.mjs */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, row } from './page.mjs';
import { serve } from './serve.mjs';
import { chooseWay, drag, fail, roomOf } from './scribbles-walk.mjs';
import { startRelay } from '../support/relay.mjs';

const UNDO = 'ControlOrMeta+z';
const REDO = 'ControlOrMeta+Shift+z';
const relay = await startRelay();
const site = await serve(resolve('dist'));
const browser = await chromium.launch();
const errors = [];
let failed = 0;

async function pageOf(name, size) {
  const context = await browser.newContext({ viewport: size, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  /* the public relays are not used here; a refused connection to one is no error of the page */
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  return page;
}
/* the objects a page draws, by id, sorted */
const drawnOf = page =>
  page.locator('#sc-plane [data-el]').evaluateAll(list => [...new Set(list.map(element => element.dataset.el))].sort());
/* waits until each page draws the objects that are expected, and fails with what each draws where they do not */
async function allDraw(pages, expected, what, within = 5000) {
  const until = Date.now() + within;
  for (;;) {
    const now = await Promise.all(pages.map(drawnOf));
    if (now.every(ids => JSON.stringify(ids) === JSON.stringify(expected))) return;
    if (Date.now() > until)
      fail(`${what}: expected ${expected.join(' ')}, drawn ${now.map(ids => ids.join(' ')).join(' | ')}`);
    await new Promise(done => setTimeout(done, 100));
  }
}
async function until(check, what, within = 5000) {
  const end = Date.now() + within;
  while (!(await check())) {
    if (Date.now() > end) fail(what);
    await new Promise(done => setTimeout(done, 100));
  }
}
/* draws a stroke with the pen and answers its id, once the page holds it */
async function stroke(page, places) {
  const before = await drawnOf(page);
  await drag(page, places);
  let added = [];
  await until(
    async () => (added = (await drawnOf(page)).filter(id => !before.includes(id))).length === 1,
    'the stroke is not drawn',
  );
  return added[0];
}
async function join(link, name) {
  const page = await pageOf(name, { width: 1200, height: 800 });
  await page.goto(link);
  await page.locator('#co-name').fill(name);
  const started = Date.now();
  await page.locator('#joinForm button.pri').click();
  await page.locator('#doc #sc').waitFor({ timeout: 5000 });
  const took = Date.now() - started;
  if (took > 5000) fail(`${name} joined after ${took} ms, not within five seconds (SC-003)`);
  return page;
}

async function test(name, run) {
  try {
    await run();
    if (errors.length) fail(errors.splice(0).join('; '));
    console.log(`ok    ${name}`);
  } catch (e) {
    failed++;
    errors.length = 0;
    console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
  }
}

const host = await pageOf('host', { width: 1440, height: 900 });
let ana;
let ben;
let link;

await test('collaborate: the host starts and gives a link', async () => {
  await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await host.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await expand(host, 'Documentation');
  await row(host, 'Platform sketch').dblclick();
  await host.locator('#doc #sc-surface').waitFor();
  const room = await roomOf(host);
  await host.mouse.click(room.x + room.width - 40, room.y + 30, { button: 'right' });
  await host.locator('body > .menu .mi', { hasText: 'Collaborate…' }).click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  link = await host.locator('#co-running .co-address').first().inputValue();
  if (!/\/collaborate\/\?collaborate-relay=[^#]+#v1\./.test(link))
    fail(`the link is not one of the shared view: ${link}`);
  await host.locator('.dlg button[data-x]').click();
});

await test('collaborate: two guests join within five seconds and see the drawing as the host has it', async () => {
  ana = await join(link, 'Ana');
  ben = await join(link, 'Ben');
  await allDraw([host, ana, ben], await drawnOf(host), 'the drawing at the guests');
  await until(
    async () => (await host.locator('#co-row').getAttribute('data-count')) === '3',
    'the host does not show three people',
  );
  for (const [page, who] of [
    [ana, 'Ana'],
    [ben, 'Ben'],
  ])
    await until(
      async () => (await page.locator('#co-row').getAttribute('data-count')) === '3',
      `${who} does not show three people`,
    );
  /* only the canvas, the Toolbox and the Properties (FR-005) */
  if (await ana.locator('#tree').isVisible()) fail('a guest sees the Explorer');
});

await test('collaborate: pointers move at the others', async () => {
  const room = await roomOf(ana);
  await ana.mouse.move(room.x + 300, room.y + 200, { steps: 4 });
  await until(
    () =>
      host
        .locator('.co-pointer[data-id]')
        .count()
        .then(n => n >= 1),
    'the host does not see the pointer of a guest',
  );
  await until(
    () =>
      ben
        .locator('.co-pointer[data-id]')
        .count()
        .then(n => n >= 1),
    'a guest does not see the pointer of another',
  );
});

await test("collaborate: a stroke grows at the others while drawn, and is written in the host's document", async () => {
  await chooseWay(ana, 'pen');
  const room = await roomOf(ana);
  await ana.mouse.move(room.x + 80, room.y + 300);
  await ana.mouse.down();
  await ana.mouse.move(room.x + 160, room.y + 340, { steps: 4 });
  await ana.mouse.move(room.x + 240, room.y + 310, { steps: 4 });
  await until(
    () =>
      host
        .locator('#co-others .co-live')
        .count()
        .then(n => n === 1),
    'the host does not see the stroke while it is drawn',
  );
  await until(
    () =>
      ben
        .locator('#co-others .co-live')
        .count()
        .then(n => n === 1),
    'a guest does not see the stroke of another while drawn',
  );
  await ana.mouse.up();
  const after = await drawnOf(ana);
  await allDraw([host, ana, ben], after, 'the finished stroke');
  await until(
    () =>
      host
        .locator('#co-others .co-live')
        .count()
        .then(n => n === 0),
    'the growing stroke stays after it was let go',
  );
});

await test('collaborate: the host draws on, and each sees it', async () => {
  const before = await drawnOf(host);
  await chooseWay(host, 'pen');
  const id = await stroke(host, [
    [500, 120],
    [560, 180],
    [640, 140],
  ]);
  await allDraw([host, ana, ben], [...before, id].sort(), 'the stroke of the host');
});

await test('collaborate: a guest draws, and the host and the other guest have it', async () => {
  const before = await drawnOf(ben);
  await chooseWay(ben, 'pen');
  const id = await stroke(ben, [
    [60, 470],
    [140, 520],
    [220, 480],
  ]);
  await allDraw([host, ana, ben], [...before, id].sort(), 'the stroke of a guest');
});

await test('collaborate: a selection is shown as a frame at the others', async () => {
  await chooseWay(ben, 'select');
  const room = await roomOf(ben);
  await ben.mouse.click(room.x + 140, room.y + 520);
  await until(
    () =>
      host
        .locator('.co-frame[data-id]')
        .count()
        .then(n => n >= 1),
    'the host does not see the selection of a guest',
  );
  await ben.keyboard.press('Escape');
});

await test("collaborate: Undo and Redo take back one's own step and keep another's", async () => {
  const before = await drawnOf(host);
  await chooseWay(ana, 'pen');
  const id = await stroke(ana, [
    [300, 600],
    [380, 630],
    [450, 610],
  ]);
  await allDraw([host, ana, ben], [...before, id].sort(), 'the stroke before Undo');
  /* the host draws after it: Ana's Undo takes back Ana's stroke, not the host's */
  const theirs = await stroke(host, [
    [700, 300],
    [760, 340],
    [820, 310],
  ]);
  const all = [...before, id, theirs].sort();
  await allDraw([host, ana, ben], all, "the stroke of the host after the guest's");
  await ana.keyboard.press(UNDO);
  await allDraw(
    [host, ana, ben],
    all.filter(each => each !== id),
    "Undo at a guest: its own stroke gone, the host's kept",
  );
  await ana.keyboard.press(REDO);
  await allDraw([host, ana, ben], all, 'Redo at a guest');
  /* the host's Undo takes back the host's own step */
  await host.keyboard.press(UNDO);
  await allDraw(
    [host, ana, ben],
    all.filter(each => each !== theirs),
    "Undo at the host: its own stroke gone, the guest's kept",
  );
});

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'collaborate: all passed');
process.exit(failed ? 1 : 0);
