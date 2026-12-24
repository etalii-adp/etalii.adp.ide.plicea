/* Collaborate on a Spec Kit item (spec 102, applied to etalii.adp spec 112): a host and a guest, each in a browser
   context of its own, connected through the tests' signalling relay on the loopback. In the online version the host starts
   collaborating from the context menu of the designer; the guest joins and reads the same project, its features,
   specification and tasks, from what the host sent; a box the host's page cannot save is one the guest cannot tick
   either. On the program, with a clone of the example, a task the guest ticks is saved in the host's tasks.md and
   shows at the host, and one the host ticks shows at the guest. node test/e2e/spec-kit-collaborate.mjs; it needs
   dist/pages/ and dist/workspace/ (npm run build). */
import '../git-settings.mjs';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, row } from './page.mjs';
import { serve } from './serve.mjs';
import { cloneOfExample, inIde, startProgram } from './program.mjs';
import { startRelay } from '../support/relay.mjs';

const ITEM = 'Feature specs';
const relay = await startRelay();
const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
const errors = [];
let failed = 0;
const fail = message => {
  throw new Error(message);
};

/* bypassCSP: the program lets a page reach signalling relays at wss: addresses alone, and the tests' relay on the
   loopback is a ws: one */
async function pageOf(size, bypassCSP = false) {
  const context = await browser.newContext({ viewport: size, reducedMotion: 'reduce', bypassCSP });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  return page;
}
const menuItem = (page, text) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${text}")`) }).first();
const view = (page, name) => page.locator(`#doc-over [data-view="${name}"]`).click();
const tileOf = async (page, name) => (await page.locator(`#doc .sk-tile[data-tile="${name}"] b`).innerText()).trim();
const feature = async (page, folder) => {
  await view(page, 'features');
  await page.locator(`#doc .sk-card[data-feature="${folder}"]`).click();
  await page.locator(`#doc .sk-detail[data-open="${folder}"]`).waitFor();
};
const tab = (page, name) => page.locator('#doc .sk-docbar [role="tab"]', { hasText: name }).first().click();
/* the boxes of the tasks a page shows: ticked or not, by task */
const boxesOf = page =>
  page
    .locator('#doc .sk-task')
    .evaluateAll(list => list.map(one => `${one.dataset.task}:${one.querySelector('input').checked ? 'x' : ' '}`));
async function until(check, what, within = 6000) {
  const end = Date.now() + within;
  while (!(await check())) {
    if (Date.now() > end) {
      fail(typeof what === 'function' ? await what() : what);
    }
    await new Promise(done => setTimeout(done, 100));
  }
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
    console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
  }
}

/* starts collaborating from the designer's context menu, and gives the link */
async function share(host) {
  const box = await host.locator('#doc .sk .scroll').boundingBox();
  await host.mouse.click(box.x + box.width - 40, box.y + box.height - 30, { button: 'right' });
  await menuItem(host, 'Collaborate').click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  const link = await host.locator('#co-running .co-address').first().inputValue();
  if (!/\/collaborate\/\?collaborate-relay=[^#]+#v1\./.test(link)) {
    fail(`the link is not one of the shared view: ${link}`);
  }
  await host.locator('.dlg button[data-x]').click();
  return link;
}
async function joined(link) {
  const guest = await pageOf({ width: 1200, height: 800 });
  await guest.goto(link);
  await guest.locator('#co-name').fill('Ana');
  await guest.locator('#joinForm button.pri').click();
  await guest.locator('#doc .sk-tiles').waitFor({ timeout: 8000 });
  return guest;
}

await test('spec kit: in the online version a guest reads the project the host shares, and a task the guest ticks shows at the host', async () => {
  const host = await pageOf({ width: 1440, height: 900 });
  await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await host.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await row(host, ITEM).click();
  await host.locator('#doc .sk-tiles').waitFor();
  const link = await share(host);
  const ana = await joined(link);
  await until(
    async () => (await tileOf(ana, 'features')) === '4' && (await tileOf(ana, 'tasks')) === '9/13',
    async () => `the guest counts ${await tileOf(ana, 'features')} features and ${await tileOf(ana, 'tasks')} tasks`,
  );
  await until(
    async () => (await host.locator('#co-row').getAttribute('data-count')) === '2',
    'the host does not show two people',
  );
  await feature(ana, 'specs/002-tariff-classes');
  await tab(ana, 'Specification');
  await ana.locator('#doc .sk-detail h1, #doc .sk-detail h2').first().waitFor();
  /* the online version saves a tick as the program does (etalii.adp spec 109): the guest's shows at the host */
  for (const page of [host, ana]) {
    if (page === host) {
      await feature(page, 'specs/002-tariff-classes');
    }
    await tab(page, 'Tasks');
    await page.locator('#doc .sk-task').first().waitFor();
  }
  const open = (await boxesOf(host)).filter(one => one.endsWith(' ')).map(one => one.split(':')[0]);
  if (!open.length) {
    fail('the feature has no open task');
  }
  await ana.locator(`#doc .sk-task[data-task="${open[0]}"] input`).click();
  await until(
    async () => (await boxesOf(host)).includes(`${open[0]}:x`),
    async () => `the guest's tick does not show at the host: ${(await boxesOf(host)).join(' ')}`,
  );
  await host.context().close();
  await ana.context().close();
});

await test('spec kit: on the program a task the guest ticks is saved at the host, and one the host ticks shows at the guest', async () => {
  const program = await startProgram();
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    const host = await pageOf({ width: 1440, height: 900 }, true);
    await inIde(host, program, clone.folder);
    const address = new URL(host.url());
    address.searchParams.set('collaborate-relay', relay.url);
    await host.goto(address.href);
    await host.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await expand(host, 'Atlas Platform');
    await row(host, ITEM).click();
    await host.locator('#doc .sk-tiles').waitFor();
    /* the program's links open the shared view at plicea.net: the same page, served here */
    const shared = new URL(await share(host));
    const ana = await joined(`${site.url}collaborate/${shared.search}${shared.hash}`);
    await until(async () => (await tileOf(ana, 'tasks')) === '9/13', 'the guest does not count the tasks');
    for (const page of [host, ana]) {
      await feature(page, 'specs/002-tariff-classes');
      await tab(page, 'Tasks');
      await page.locator('#doc .sk-task').first().waitFor();
    }
    const start = await boxesOf(host);
    const open = start.filter(one => one.endsWith(' ')).map(one => one.split(':')[0]);
    if (open.length < 2) {
      fail(`the feature has ${open.length} open tasks`);
    }
    /* the guest ticks the first open task: the host's file has it, and the host shows it */
    await ana.locator(`#doc .sk-task[data-task="${open[0]}"] input`).click();
    await until(
      async () => (await boxesOf(host)).includes(`${open[0]}:x`),
      async () => `the guest's tick does not show at the host: ${(await boxesOf(host)).join(' ')}`,
    );
    const file = await readFile(join(clone.folder, 'specs/002-tariff-classes/tasks.md'), 'utf8');
    if (!new RegExp(`^- \\[[xX]\\] ${open[0]}\\b`, 'm').test(file)) {
      fail(`tasks.md does not have ${open[0]} ticked`);
    }
    /* the host ticks the second: the guest shows it, and keeps the first */
    await host.locator(`#doc .sk-task[data-task="${open[1]}"] input`).click();
    await until(
      async () => {
        const boxes = await boxesOf(ana);
        return boxes.includes(`${open[0]}:x`) && boxes.includes(`${open[1]}:x`);
      },
      async () => `the host's tick does not show at the guest: ${(await boxesOf(ana)).join(' ')}`,
    );
    await host.context().close();
    await ana.context().close();
  } finally {
    await program.stop();
  }
});

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'spec kit collaborate: all passed');
process.exit(failed ? 1 : 0);
