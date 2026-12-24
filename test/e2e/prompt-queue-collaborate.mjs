/* Collaborate on a prompt queue (spec 102, applied to etalii.adp spec 111's queue): a host in the online version and a
   guest, each in a browser context of its own, connected through the tests' signalling relay on the loopback. The
   host starts collaborating from the context menu of a row; the guest joins and sees the queue as the host has it;
   each sees the row the other selected; a state the guest sets and a type the host changes show at the other; Undo of
   the guest takes back its own change and keeps the host's; stopping ends it for the guest.
   node test/e2e/prompt-queue-collaborate.mjs */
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
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  return page;
}
/* the entries as a page shows them: their state and their type */
const rowsOf = page =>
  page
    .locator('#doc .pq-row[data-at]')
    .evaluateAll(list => list.map(one => `${one.dataset.state} ${one.querySelector('.pq-type').value}`));
const entry = (page, at) => page.locator(`#doc .pq-row[data-at="${at}"]`);
const menuItem = (page, text) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${text}")`) }).first();
const subItem = (page, text) =>
  page.locator('body > .menu .menu .mi', { has: page.locator(`:scope > span:text-is("${text}")`) }).first();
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
    async () => JSON.stringify(await rowsOf(host)) === JSON.stringify(await rowsOf(ana)),
    async () => `${what}: ${(await rowsOf(host)).join(', ')} | ${(await rowsOf(ana)).join(', ')}`,
  );
const picked = page =>
  page.locator('#doc .pq-row.co-picked').evaluateAll(list => list.map(one => Number(one.dataset.at)));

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

const host = await pageOf({ width: 1440, height: 900 });
let ana;
let link;
let start;

await test('queue: the context menu of a row offers Collaborate, and the host starts collaborating from it', async () => {
  await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await host.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await expand(host, 'AI');
  await expand(host, 'Prompts');
  await row(host, 'Next for the agent').click();
  await entry(host, 0).waitFor();
  start = await rowsOf(host);
  await entry(host, 0).locator('.pq-grip').click({ button: 'right' });
  await menuItem(host, 'Collaborate').click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  link = await host.locator('#co-running .co-address').first().inputValue();
  if (!/\/collaborate\/\?collaborate-relay=[^#]+#v1\./.test(link)) {
    fail(`the link is not one of the shared view: ${link}`);
  }
  await host.locator('.dlg button[data-x]').click();
});

await test('queue: a guest joins and sees the queue as the host has it', async () => {
  ana = await pageOf({ width: 1200, height: 800 });
  await ana.goto(link);
  await ana.locator('#co-name').fill('Ana');
  await ana.locator('#joinForm button.pri').click();
  await entry(ana, 0).waitFor({ timeout: 5000 });
  await alike('the queue at the guest');
  await until(
    async () => (await host.locator('#co-row').getAttribute('data-count')) === '2',
    'the host does not show two people',
  );
});

await test('queue: each sees the row the other selected', async () => {
  await entry(host, 1).locator('.pq-grip').click();
  await until(
    async () => JSON.stringify(await picked(ana)) === '[1]',
    async () => `the guest sees ${JSON.stringify(await picked(ana))} selected by the host, not [1]`,
  );
  await entry(ana, 2).locator('.pq-grip').click();
  await until(
    async () => JSON.stringify(await picked(host)) === '[2]',
    async () => `the host sees ${JSON.stringify(await picked(host))} selected by the guest, not [2]`,
  );
});

await test('queue: a state the guest sets shows at the host, and a type the host changes at the guest', async () => {
  await entry(ana, 2).locator('.pq-grip').click({ button: 'right' });
  await menuItem(ana, 'Set state').hover();
  await subItem(ana, 'Processed').click();
  await until(
    async () => (await rowsOf(host))[2] === `processed ${start[2].split(' ').slice(1).join(' ')}`,
    async () => `the guest's state does not show at the host: ${(await rowsOf(host)).join(', ')}`,
  );
  const type = entry(host, 3).locator('.pq-type');
  await type.fill('Tests by the host');
  await type.press('Enter');
  await until(
    async () => (await rowsOf(ana))[3] === `${start[3].split(' ')[0]} Tests by the host`,
    async () => `the host's type does not show at the guest: ${(await rowsOf(ana)).join(', ')}`,
  );
  await alike('after the guest set a state and the host changed a type');
});

await test("queue: the guest's Undo takes back its own state and keeps the host's type", async () => {
  await ana.evaluate(() => document.activeElement?.blur?.());
  await ana.locator('#doc .pq').focus();
  await ana.keyboard.press('ControlOrMeta+z');
  const expected = [...start];
  expected[3] = `${start[3].split(' ')[0]} Tests by the host`;
  await until(
    async () => JSON.stringify(await rowsOf(host)) === JSON.stringify(expected),
    async () => `the guest's Undo does not leave the host's type alone: ${(await rowsOf(host)).join(', ')}`,
  );
  await alike("after the guest's Undo");
});

await test('queue: stopping ends it for the guest', async () => {
  await entry(host, 0).locator('.pq-grip').click({ button: 'right' });
  await menuItem(host, 'Collaborating').click();
  await host.locator('.dlg button.oth', { hasText: 'Stop collaborating' }).click();
  await until(
    async () => (await ana.locator('#co-step').textContent())?.includes('The host ended the collaboration'),
    'the guest is not told that the collaboration ended',
  );
});

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'prompt queue collaborate: all passed');
process.exit(failed ? 1 : 0);
