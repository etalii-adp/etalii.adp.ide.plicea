/* A knowledge table's rows that are seen to move while they are dragged, and Collaborate on a knowledge table (spec
   102, applied to the knowledge designer): a host in the online version and a guest, each in a browser context of its own,
   connected through the tests' signalling relay on the loopback. While a row is dragged it is lifted and follows the
   pointer, and the rows between move aside to open the gap it lands in. The host starts collaborating from the context
   menu of the table; the guest joins and sees the table as the host has it; each sees the row the other picked; a
   title the guest changes and a row the host moves show at the other; the view one shows is its own; Undo of the guest
   takes back its own change and keeps the host's. node test/e2e/table-collaborate.mjs */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, row } from './page.mjs';
import { serve } from './serve.mjs';
import { startRelay } from '../support/relay.mjs';

const relay = await startRelay();
const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
const errors = [];
let failed = 0;
const fail = message => {
  throw new Error(message);
};

/* the host moves as a person's browser does; the guest is spared the motion */
async function pageOf(size, reducedMotion = 'no-preference') {
  const context = await browser.newContext({ viewport: size, reducedMotion });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  return page;
}
/* the titles of the rows a page shows, in their order */
const titlesOf = page =>
  page.locator('#doc tbody tr[data-el] .ttl').evaluateAll(list => list.map(field => field.value));
/* the row of a title, by where it stands (the value of a field is no attribute a selector finds) */
const line = async (page, title) => {
  const at = (await titlesOf(page)).indexOf(title);
  if (at < 0) {
    fail(`no row has the title ${title}`);
  }
  return page.locator('#doc tbody tr[data-el]').nth(at);
};
/* the empty part of the table under its rows, where a right click opens the menu of the table */
const under = async page => {
  const box = await page.locator('#doc .km-table .scroll').boundingBox();
  return { x: box.x + 200, y: box.y + box.height - 40 };
};
async function until(check, what, within = 5000) {
  const end = Date.now() + within;
  while (!(await check())) {
    if (Date.now() > end) {
      fail(typeof what === 'function' ? await what() : what);
    }
    await new Promise(done => setTimeout(done, 100));
  }
}
const alike = what =>
  until(
    async () => JSON.stringify(await titlesOf(host)) === JSON.stringify(await titlesOf(ana)),
    async () => `${what}: ${(await titlesOf(host)).join(', ')} | ${(await titlesOf(ana)).join(', ')}`,
  );
/* how far each row is moved from its place, in pixels, by what it is drawn with */
const shiftsOf = page =>
  page.locator('#doc tbody tr[data-el]').evaluateAll(list =>
    list.map(tr => {
      const transform = getComputedStyle(tr).transform;
      return transform === 'none' ? 0 : Math.round(new DOMMatrix(transform).m42);
    }),
  );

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
    if (process.env.SHOTS) {
      for (const [who, page] of [
        ['host', host],
        ['ana', ana],
      ]) {
        await page
          ?.screenshot({ path: `${process.env.SHOTS}/table-${name.slice(7, 27).replace(/\W/g, '-')}-${who}.png` })
          .catch(() => undefined);
      }
    }
    console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
  }
}

const host = await pageOf({ width: 1440, height: 900 });
let ana;
let link;
let start;

await test('table: a row that is dragged is lifted and follows the pointer, the rows between make room, and it lands in the gap', async () => {
  await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await host.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await expand(host, 'Delivery');
  await row(host, 'Release work').dblclick();
  await host.locator('#doc .km-sheet tbody tr[data-el]').first().waitFor();
  start = await titlesOf(host);
  if (start.length < 4) {
    fail(`Release work shows ${start.join(', ')}`);
  }
  const first = await line(host, start[0]);
  await first.hover();
  const handle = await first.locator('.km-handle').boundingBox();
  const third = await (await line(host, start[2])).boundingBox();
  const [x, y] = [handle.x + handle.width / 2, handle.y + handle.height / 2];
  await host.mouse.move(x, y);
  await host.mouse.down();
  await host.mouse.move(x, y + 10, { steps: 2 });
  await host.mouse.move(x, third.y + third.height * 0.75, { steps: 6 });
  /* the rows that move aside slide there */
  await host.waitForTimeout(400);
  /* mid-drag: the first row is lifted and below its place, the second and third are one row higher, the fourth stays */
  const lifted = await host.locator('#doc tbody tr.km-lifted').count();
  if (lifted !== 1) {
    fail(`${lifted} rows are lifted while one is dragged`);
  }
  const shifts = await shiftsOf(host);
  const tall = Math.round(third.height);
  if (!(shifts[0] > tall)) {
    fail(`the dragged row does not follow the pointer: ${shifts.join(', ')}`);
  }
  if (Math.abs(shifts[1] + tall) > 2 || Math.abs(shifts[2] + tall) > 2 || shifts[3] !== 0) {
    fail(`the rows between do not make room for it: ${shifts.join(', ')} with rows ${tall} high`);
  }
  if (process.env.SHOTS) {
    await host.screenshot({ path: `${process.env.SHOTS}/table-row-mid-drag.png` });
  }
  await host.mouse.up();
  const moved = [start[1], start[2], start[0], ...start.slice(3)];
  await until(
    async () => JSON.stringify(await titlesOf(host)) === JSON.stringify(moved),
    async () => `the row did not land after the third: ${(await titlesOf(host)).join(', ')}`,
  );
  if ((await shiftsOf(host)).some(shift => shift !== 0)) {
    fail('a row is still moved once the drag is over');
  }
  if (await host.locator('body > .menu').count()) {
    fail('a handle that was dragged opened its menu');
  }
  /* Undo puts the order back, so that the collaboration starts from the table as the online version holds it */
  await host.evaluate(() => document.activeElement?.blur?.());
  await host.keyboard.press('Control+z');
  await until(
    async () => JSON.stringify(await titlesOf(host)) === JSON.stringify(start),
    'Undo does not put the dragged row back',
  );
});

await test('table: a right click on the table offers Collaborate, and the host starts collaborating from it', async () => {
  const at = await under(host);
  await host.mouse.click(at.x, at.y, { button: 'right' });
  await host.locator('body > .menu .mi', { hasText: 'Collaborate' }).click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  link = await host.locator('#co-running .co-address').first().inputValue();
  if (!/\/collaborate\/\?collaborate-relay=[^#]+#v1\./.test(link)) {
    fail(`the link is not one of the shared view: ${link}`);
  }
  await host.locator('.dlg button[data-x]').click();
});

await test('table: a guest joins and sees the table as the host has it', async () => {
  ana = await pageOf({ width: 1200, height: 800 }, 'reduce');
  await ana.goto(link);
  await ana.locator('#co-name').fill('Ana');
  await ana.locator('#joinForm button.pri').click();
  await ana.locator('#doc .km-sheet tbody tr[data-el]').first().waitFor({ timeout: 5000 });
  await alike('the table at the guest');
  await until(
    async () => (await host.locator('#co-row').getAttribute('data-count')) === '2',
    'the host does not show two people',
  );
});

await test('table: each sees the row the other picked, with the name', async () => {
  await (await line(host, start[1])).locator('.ttl').click();
  const marked = () => ana.locator('#doc tbody tr.co-picked .ttl').evaluateAll(list => list.map(one => one.value));
  await until(
    async () => JSON.stringify(await marked()) === JSON.stringify([start[1]]),
    async () => `the guest sees ${(await marked()).join(', ') || 'no row'} picked, where the host picked ${start[1]}`,
  );
  await (await line(ana, start[2])).locator('.ttl').click();
  await until(
    async () =>
      (
        await host
          .locator('#doc tbody tr.co-picked .co-tag')
          .textContent()
          .catch(() => '')
      )?.includes('Ana'),
    "the host does not see the guest's picked row with the name",
  );
  if (process.env.SHOTS) {
    await host.screenshot({ path: `${process.env.SHOTS}/table-picked-by-guest.png` });
  }
});

await test('table: a title the guest changes shows at the host, and a row the host moves at the guest', async () => {
  const field = (await line(ana, start[0])).locator('.ttl');
  await field.fill('Renamed by Ana');
  await field.press('Enter');
  await until(
    async () => (await titlesOf(host)).includes('Renamed by Ana'),
    "the guest's title does not show at the host",
  );
  await (await line(host, start[2])).hover();
  await (await line(host, start[2])).locator('.km-handle').click();
  await host.locator('body > .menu > .mi', { hasText: 'Move up' }).click();
  await until(
    async () =>
      JSON.stringify(await titlesOf(ana)) === JSON.stringify(['Renamed by Ana', start[2], start[1], ...start.slice(3)]),
    async () => `the host's move does not show at the guest: ${(await titlesOf(ana)).join(', ')}`,
  );
  await alike('after the guest changed a title and the host moved a row');
});

await test('table: the view one shows is its own', async () => {
  const views = await host.locator('#doc .km-view').count();
  if (views < 2) {
    fail('Release work has one view');
  }
  await ana.locator('#doc .km-view').nth(1).click();
  await ana.locator('#doc .km-view.on').nth(0).waitFor();
  await until(
    async () => (await ana.locator('#doc .km-view.on').getAttribute('data-el')) === 'v.1',
    'the guest does not show the other view',
  );
  await new Promise(done => setTimeout(done, 500));
  if ((await host.locator('#doc .km-view.on').getAttribute('data-el')) !== 'v.0') {
    fail('the view the guest shows took the host there too');
  }
  await ana.locator('#doc .km-view').nth(0).click();
  await until(
    async () => (await ana.locator('#doc .km-view.on').getAttribute('data-el')) === 'v.0',
    'the guest does not come back to the first view',
  );
});

await test("table: the guest's Undo takes back its own title and keeps the host's move", async () => {
  await ana.evaluate(() => document.activeElement?.blur?.());
  await ana.keyboard.press('ControlOrMeta+z');
  await until(
    async () =>
      JSON.stringify(await titlesOf(host)) === JSON.stringify([start[0], start[2], start[1], ...start.slice(3)]),
    async () => `the guest's Undo does not leave the host's move alone: ${(await titlesOf(host)).join(', ')}`,
  );
  await alike("after the guest's Undo");
});

await test('table: stopping ends it for the guest', async () => {
  const at = await under(host);
  await host.mouse.click(at.x, at.y, { button: 'right' });
  await host.locator('body > .menu .mi', { hasText: 'Collaborating' }).click();
  await host.locator('.dlg button.oth', { hasText: 'Stop collaborating' }).click();
  await until(
    async () => (await ana.locator('#co-step').textContent())?.includes('The host ended the collaboration'),
    'the guest is not told that the collaboration ended',
  );
});

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'table collaborate: all passed');
process.exit(failed ? 1 : 0);
