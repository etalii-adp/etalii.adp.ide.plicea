/* Collaborate on a cascading dependency graph (spec 102, applied to that graph): a host in the online version and a
   guest, each in a browser context of its own, connected through the tests' signalling relay on the loopback. An
   element that one is naming stays the one it names while the other takes away one before it, and elements that both
   add and name at the same moment each get the name typed for them. node test/e2e/cascading-collaborate.mjs */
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

async function pageOf() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  /* the public relays are not used here; a refused connection to one is no error of the page */
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  return page;
}
/* the names of the elements a page draws, by their ids */
const namesOf = page =>
  page
    .locator('#doc .cdg .kx')
    .evaluateAll(list =>
      Object.fromEntries(
        list
          .map(one => [one.dataset.item, one.querySelector('input')?.defaultValue ?? one.textContent.trim()])
          .sort(([one], [other]) => one.localeCompare(other)),
      ),
    );
const element = (page, name) => page.locator('#doc .cdg .kn', { hasText: name }).first();
const fieldOf = page => page.locator('#doc .cdg-edit');
async function until(check, what, within = 5000) {
  const end = Date.now() + within;
  while (!(await check())) {
    if (Date.now() > end) {
      fail(await what());
    }
    await new Promise(done => setTimeout(done, 100));
  }
}
/* waits until both pages draw these names, by the ids of the elements */
const both = (wanted, when) =>
  until(
    async () => (await Promise.all([host, ana].map(namesOf))).every(now => wanted(now)),
    async () =>
      `${when}: ${(await Promise.all([host, ana].map(namesOf))).map(now => Object.values(now).join(', ')).join(' | ')}`,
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
    console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
  }
}

const [host, ana] = [await pageOf(), await pageOf()];

await test('cascading dependency graph: a guest joins and sees the graph as the host has it', async () => {
  await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await host.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await expand(host, 'Quality');
  await row(host, 'Outage impact').dblclick();
  await element(host, 'Cloud region').click({ button: 'right' });
  await host.locator('body > .menu .mi', { hasText: 'Collaborate' }).click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  const link = await host.locator('#co-running .co-address').first().inputValue();
  await host.locator('.dlg button[data-x]').click();
  await ana.goto(link);
  await ana.locator('#co-name').fill('Ana');
  await ana.locator('#joinForm button.pri').click();
  await element(ana, 'Cloud region').waitFor();
  const wanted = JSON.stringify(await namesOf(host));
  await both(now => JSON.stringify(now) === wanted, 'after the guest joined');
});

await test('cascading dependency graph: an element the host is naming stays the one it names while the guest takes away one before it', async () => {
  const before = await namesOf(host);
  await element(host, 'Grid topology').click();
  await host.keyboard.press('F2');
  await fieldOf(host).fill('Named by the host');
  await element(ana, 'Cloud region').click();
  await ana.keyboard.press('Delete');
  await until(
    async () => !Object.values(await namesOf(host)).includes('Cloud region'),
    () => "the guest's delete does not show at the host",
  );
  const typed = await fieldOf(host).inputValue();
  if (typed !== 'Named by the host') {
    fail(`the field of the host says ${typed}`);
  }
  await host.keyboard.press('Enter');
  const wanted = JSON.stringify(
    Object.fromEntries(
      Object.entries(before)
        .filter(([, name]) => name !== 'Cloud region')
        .map(([id, name]) => [id, name === 'Grid topology' ? 'Named by the host' : name]),
    ),
  );
  await both(now => JSON.stringify(now) === wanted, 'after the host named an element');
});

await test('cascading dependency graph: two people who add and name an element at the same moment each name their own', async () => {
  const before = await namesOf(host);
  for (const round of [1, 2, 3]) {
    const names = [`Host ${round}`, `Ana ${round}`];
    await Promise.all(
      [host, ana].map(async (page, i) => {
        await element(page, ['My usage', 'Weather enrichment'][i]).click();
        await page.keyboard.press('Tab');
        await fieldOf(page).waitFor();
        await page.keyboard.type(names[i], { delay: 60 });
        await page.keyboard.press('Enter');
      }),
    );
    await both(
      now => names.every(name => Object.values(now).filter(one => one === name).length === 1),
      `round ${round} of two elements named at once`,
    );
  }
  await both(
    now =>
      Object.keys(now).length === Object.keys(before).length + 6 &&
      Object.entries(before).every(([id, name]) => now[id] === name),
    'the elements that were there are no longer named as they were',
  );
});

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'cascading dependency graph collaborate: all passed');
process.exit(failed ? 1 : 0);
