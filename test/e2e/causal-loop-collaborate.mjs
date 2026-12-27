/* The causal loop diagram's context menus, and Collaborate on it (spec 102, applied to the causal loop diagram): a
   right click on a variable, on a loop and beside them opens a menu of the diagram's own and never the browser's; a
   host in the online version and a guest, each in a browser context of its own, connected through the tests' signalling
   relay on the loopback. The guest joins and sees the diagram as the host has it; a variable the guest adds and names
   and a variable the host renames show at the other; each sees the other's pointer and marked variable; Undo of the
   guest takes back its own variable and keeps the host's work. node test/e2e/causal-loop-collaborate.mjs */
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

async function pageOf(size) {
  const context = await browser.newContext({ viewport: size, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  return page;
}
/* the names of the variables and loops a page draws, in the order they are drawn */
const namesOf = page =>
  page.locator('#doc .km-loops [data-el]').evaluateAll(list => list.map(one => one.textContent.trim()));
async function until(check, what, within = 5000) {
  const end = Date.now() + within;
  while (!(await check())) {
    if (Date.now() > end) {
      fail(typeof what === 'function' ? await what() : what);
    }
    await new Promise(done => setTimeout(done, 100));
  }
}
const alike = (what, pages = [host, ana]) =>
  until(
    async () => {
      const [one, other] = await Promise.all(pages.map(namesOf));
      return JSON.stringify(one) === JSON.stringify(other);
    },
    async () => `${what}: ${(await Promise.all(pages.map(namesOf))).map(names => names.join(', ')).join(' | ')}`,
  );
const variable = (page, name) => page.locator('#doc .km-loops .kn', { hasText: name }).first();
/* a right click at a point: the menu of the diagram opens, with the entries asked for, and not the browser's */
async function menuAt(page, at, entries, where) {
  /* the listener is in place before the click, and what it heard is read after it: a click that came first is never
     waited for */
  await page.evaluate(() => {
    window.wasPrevented = undefined;
    addEventListener('contextmenu', event => setTimeout(() => (window.wasPrevented = event.defaultPrevented)), {
      once: true,
    });
  });
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page
    .waitForFunction(() => window.wasPrevented !== undefined, null, { timeout: 2000 })
    .catch(() => fail(`a right click ${where} reaches no context menu event`));
  if (!(await page.evaluate(() => window.wasPrevented))) {
    fail(`the browser's own menu opens ${where}`);
  }
  const menu = page.locator('body > .menu');
  await menu.waitFor({ timeout: 2000 }).catch(() => fail(`no context menu opens ${where}`));
  const text = await menu.innerText();
  for (const entry of entries) {
    if (!text.includes(entry)) {
      fail(`the context menu ${where} has no ${entry}: ${text}`);
    }
  }
  return menu;
}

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
          ?.screenshot({
            path: `${process.env.SHOTS}/causal-loop-${name.slice(13, 33).replace(/\W/g, '-')}-${who}.png`,
          })
          .catch(() => undefined);
      }
    }
    console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
  }
}

const host = await pageOf({ width: 1440, height: 900 });
let ana;
let link;

await test('causal loop: a right click on a variable, on a loop and beside them opens the menu of the diagram', async () => {
  await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await host.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await expand(host, 'Documentation');
  await row(host, 'Data quality dynamics').dblclick();
  await host.locator('#doc .km-loops').waitFor();
  /* the whole diagram shows, larger than its room as it is */
  await host.locator('#dg-fit').click();
  await host.waitForTimeout(300);
  const first = await host.locator('#doc .km-loops .kn').first().boundingBox();
  let menu = await menuAt(
    host,
    { x: first.x + first.width / 2, y: first.y + first.height / 2 },
    ['Rename', 'Causes', 'Delete', 'Collaborate'],
    'on a variable',
  );
  await host.keyboard.press('Escape');
  await menu.waitFor({ state: 'detached' });
  const loop = await host.locator('#doc .km-loops .km-loop').first().boundingBox();
  menu = await menuAt(
    host,
    { x: loop.x + loop.width / 2, y: loop.y + 8 },
    ['Rename', 'Type', 'Delete', 'Collaborate'],
    'on a loop',
  );
  await host.keyboard.press('Escape');
  await menu.waitFor({ state: 'detached' });
  const room = await host.locator('#doc .surf').boundingBox();
  const before = (await namesOf(host)).length;
  menu = await menuAt(
    host,
    { x: room.x + 12, y: room.y + room.height - 12 },
    ['Add Variable', 'Add Reinforcing Loop', 'Add Balancing Loop', 'Collaborate'],
    'beside the diagram',
  );
  await menu.locator('.mi', { hasText: 'Add Variable' }).click();
  await host.locator('#doc .km-loops .km-edit').fill('Added from the menu');
  await host.keyboard.press('Enter');
  await until(async () => (await namesOf(host)).includes('Added from the menu'), 'the menu adds no variable');
  if ((await namesOf(host)).length !== before + 1) {
    fail('the menu did not add one variable');
  }
  await variable(host, 'Added from the menu').click();
  await host.keyboard.press('Delete');
  await until(async () => (await namesOf(host)).length === before, 'Delete does not take the variable away');
});

await test('causal loop: the host starts collaborating from the context menu of the diagram', async () => {
  await host.locator('#doc .km-loops .kn').first().click({ button: 'right' });
  await host.locator('body > .menu .mi', { hasText: 'Collaborate' }).click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  link = await host.locator('#co-running .co-address').first().inputValue();
  if (!/\/collaborate\/\?collaborate-relay=[^#]+#v1\./.test(link)) {
    fail(`the link is not one of the shared view: ${link}`);
  }
  await host.locator('.dlg button[data-x]').click();
});

await test('causal loop: a guest joins and sees the diagram as the host has it', async () => {
  ana = await pageOf({ width: 1200, height: 800 });
  await ana.goto(link);
  await ana.locator('#co-name').fill('Ana');
  await ana.locator('#joinForm button.pri').click();
  await ana.locator('#doc .km-loops').waitFor({ timeout: 5000 });
  await alike('the diagram at the guest');
  await until(
    async () => (await host.locator('#co-row').getAttribute('data-count')) === '2',
    'the host does not show two people',
  );
});

await test("causal loop: the others' pointers and marked variables show", async () => {
  await host.locator('#doc .km-loops .kn').first().click();
  await until(
    async () => (await ana.locator('#co-others .co-frame').count()) === 1,
    "the guest does not see the host's marked variable",
  );
  /* a point the guest sees: the diagram is wider than its window, and its first variable is out of view, where a
     pointer that leaves the window is told as gone and the host rightly shows none */
  const [plane, room] = await Promise.all([
    ana.locator('#doc .km-loops').boundingBox(),
    ana.locator('#doc .surf').boundingBox(),
  ]);
  const left = Math.max(plane.x, room.x);
  const top = Math.max(plane.y, room.y);
  const right = Math.min(plane.x + plane.width, room.x + room.width);
  const bottom = Math.min(plane.y + plane.height, room.y + room.height);
  await ana.mouse.move((left + right) / 2 - 40, (top + bottom) / 2 - 40);
  await ana.mouse.move((left + right) / 2, (top + bottom) / 2, { steps: 3 });
  await until(
    async () => (await host.locator('#co-others .co-pointer').count()) === 1,
    "the host does not see the guest's pointer",
  );
});

let before;
await test('causal loop: a variable the guest adds and names shows at the host, and a rename of the host at the guest', async () => {
  before = await namesOf(host);
  const room = await ana.locator('#doc .surf').boundingBox();
  await ana.mouse.click(room.x + 12, room.y + room.height - 12, { button: 'right' });
  await ana.locator('body > .menu .mi', { hasText: 'Add Variable' }).click();
  await ana.locator('#doc .km-loops .km-edit').fill('From Ana');
  await ana.keyboard.press('Enter');
  await until(async () => (await namesOf(host)).includes('From Ana'), "the guest's variable does not show at the host");
  await alike('after the guest added a variable');
  await variable(host, before[0]).click();
  await host.keyboard.press('F2');
  await host.locator('#doc .km-loops .km-edit').fill('Renamed by the host');
  await host.keyboard.press('Enter');
  await until(
    async () => (await namesOf(ana)).includes('Renamed by the host'),
    'the rename does not show at the guest',
  );
  await alike('after the host renamed');
});

await test("causal loop: the guest's Undo takes back its own variable and keeps the host's work", async () => {
  await variable(ana, 'Renamed by the host').click();
  await ana.keyboard.press('ControlOrMeta+z');
  await until(
    async () => !(await namesOf(host)).includes('From Ana') && (await namesOf(host)).includes('New variable'),
    "the guest's first Undo does not take its naming back",
  );
  await ana.keyboard.press('ControlOrMeta+z');
  await until(
    async () => !(await namesOf(host)).includes('New variable'),
    "the guest's second Undo does not take its variable back",
  );
  if (!(await namesOf(host)).includes('Renamed by the host')) {
    fail("the guest's Undo took back the host's rename");
  }
  await alike('after the guest took back its variable');
  if ((await namesOf(host)).length !== before.length) {
    fail(`the host has ${(await namesOf(host)).length}, ${before.length} before`);
  }
});

await test('causal loop: stopping ends it for the guest', async () => {
  await host.locator('#doc .km-loops .kn').first().click({ button: 'right' });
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
console.log(failed ? `${failed} failed` : 'causal loop collaborate: all passed');
process.exit(failed ? 1 : 0);
