/* The Socio-technical configuration in the online version of Plicea, on the example of Atlas: it opens whole; choosing
   an element outlines its sections and ghosts nothing; the Show panel searches, is made larger and closed; a state is
   changed and undone; an element dragged to another wheel is shared; a topic is added, named and taken away; and two
   people work on one configuration at the same time (spec 102), through the tests' signaling relay on the loopback.
   node test/e2e/socio-technical-configuration.mjs */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, pageDrawn, row } from './page.mjs';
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
const same = (now, wanted, what) => {
  if (now !== wanted) {
    fail(`${what}: ${now}, not ${wanted}`);
  }
};

async function pageOf() {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  /* the public relays are not used here; a refused connection to one is no error of the page */
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  return page;
}
async function until(check, what, within = 6000) {
  const end = Date.now() + within;
  while (!(await check())) {
    if (Date.now() > end) {
      fail(typeof what === 'string' ? what : await what());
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
    console.log(`ok    socio-technical configuration: ${name}`);
  } catch (e) {
    failed++;
    errors.length = 0;
    console.log(
      `FAIL  socio-technical configuration: ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`,
    );
  }
}

const named = (page, name) => page.locator('#doc .stc .stc-ce', { hasText: name }).first();
const pill = (page, name) => page.locator('#doc .stc .stc-tp', { hasText: name }).first();
const middle = async locator => {
  const box = await locator.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const count = (page, selector) => page.locator(`#doc ${selector}`).count();
const countIs = (page, selector, wanted, what) =>
  until(
    async () => (await count(page, selector)) === wanted,
    async () => `${what}: ${await count(page, selector)}, not ${wanted}`,
  );
async function drag(page, from, to) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
}
const undo = page => page.keyboard.press('ControlOrMeta+z');
const redo = page => page.keyboard.press('ControlOrMeta+Shift+z');
/* the number on the bridge between two topics */
const shared = async (page, one, other) =>
  Number(
    await page
      .locator(`#doc .stc-bn[title^="${one} and ${other} share"], #doc .stc-bn[title^="${other} and ${one} share"]`)
      .innerText(),
  );
/* the middle of the wheel of a topic: the place of its middle ring */
const wheelOf = async (page, name) => {
  const at = await pill(page, name).getAttribute('data-el');
  return middle(page.locator(`#doc [data-wheel="${at.slice(2)}"]`));
};
const TOPICS = 6;
const BRIDGES = 15;

const [host, ana] = [await pageOf(), await pageOf()];

await test('the example opens whole, a wheel for every topic and a bridge for every two that share something', async () => {
  await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await pageDrawn(host);
  await expand(host, 'Documentation');
  await row(host, 'The electric home').dblclick();
  await pill(host, 'Heat pump').waitFor();
  same(await count(host, '.stc-tp'), TOPICS, 'wheels');
  same(await count(host, '.stc-bn'), BRIDGES, 'bridges');
  same(await shared(host, 'Rooftop solar', 'Home battery'), 15, 'what the roof and the battery share');
  const [room, first, last] = [
    await host.locator('#doc .surf').boundingBox(),
    await pill(host, 'Induction cooking').boundingBox(),
    await pill(host, 'Home battery').boundingBox(),
  ];
  same(first.y > room.y && last.y + last.height < room.y + room.height, true, 'every wheel is in sight');
});

await test('choosing an element outlines its section in every wheel that has it, and ghosts nothing', async () => {
  await named(host, 'Inverter').click();
  await countIs(host, '.stc-lit', 2, 'outlined sections of an element two topics share');
  same(await count(host, '.stc-bridge.on'), 1, 'lit bridges');
  same(await count(host, '.stc .gh'), 0, 'ghosted parts');
  await host.locator('#doc .stc-bn[title^="Rooftop solar and Home battery"]').click();
  await until(async () => (await count(host, '.stc-lit')) > 2, 'a chosen bridge outlines no sections');
  same(await count(host, '.stc-bridge.on'), 1, 'lit bridges with a bridge chosen');
});

await test('the Show panel ghosts by what is searched for, is made larger by its corner and closed', async () => {
  await host.locator('#doc .stc-show-open').click();
  await host.locator('#doc .stc-find').fill('inverter');
  await until(async () => (await count(host, '.stc-ce.gh')) > 0, 'a search ghosts nothing');
  same((await count(host, '.stc-ce:not(.gh)')) > 0, true, 'elements that stay');
  same(await host.locator('#doc .stc-ce.gh', { hasText: 'Inverter' }).count(), 0, 'ghosted elements that match');
  same(await count(host, '.stc-bn'), BRIDGES, 'bridges while something is searched for');
  await host.locator('#doc .stc-show .btn', { hasText: 'Clear' }).click();
  await countIs(host, '.stc-ce.gh', 0, 'ghosted elements once the search is cleared');
  const before = await host.locator('#doc .stc-show').boundingBox();
  const corner = await middle(host.locator('#doc .stc-corner'));
  await drag(host, corner, { x: corner.x + 60, y: corner.y - 40 });
  const after = await host.locator('#doc .stc-show').boundingBox();
  same(after.width > before.width + 40 && after.height > before.height + 20, true, 'the panel is larger');
  await host.locator('#doc .stc-show header .ib').click();
  await host.locator('#doc .stc-show-open').waitFor();
});

await test('the state of an element is changed from its menu, and undo and redo as well', async () => {
  const needed = () => count(host, '.stc-ce.need');
  const was = await needed();
  await named(host, 'Inverter').click({ button: 'right' });
  await host.locator('body > .menu .mi', { hasText: 'State' }).hover();
  await host.locator('.menu .mi').getByText('Needed, Not in Place', { exact: false }).click();
  await until(async () => (await needed()) === was + 2, 'the state does not change');
  await host.locator('#doc .surf').focus();
  await undo(host);
  await until(async () => (await needed()) === was, 'undo does not bring the state back');
  await redo(host);
  await until(async () => (await needed()) === was + 2, 'redo does not change it again');
  await undo(host);
});

await test('an element dragged to another wheel is shared with that topic', async () => {
  const was = await shared(host, 'Heat pump', 'Induction cooking');
  await host.locator('#doc .stc-tp', { hasText: 'Heat pump' }).click();
  const one = host.locator('#doc .stc-ce[data-topic]', { hasText: 'A well insulated house' }).first();
  await drag(host, await middle(one), await wheelOf(host, 'Induction cooking'));
  await until(
    async () => (await shared(host, 'Heat pump', 'Induction cooking')) === was + 1,
    'the two share no more than before',
  );
  await host.locator('#doc .surf').focus();
  await undo(host);
  await until(async () => (await shared(host, 'Heat pump', 'Induction cooking')) === was, 'undo does not take it back');
});

await test('a topic is added from the Toolbox with a wheel of its own, named, and taken away again', async () => {
  await host.locator('#place-right-top').getByText('Topic', { exact: true }).dblclick();
  await pill(host, 'New topic').waitFor();
  same(await count(host, '.stc-tp'), TOPICS + 1, 'wheels');
  await pill(host, 'New topic').dblclick();
  await host.locator('#doc .stc-edit').waitFor();
  await host.keyboard.press('ControlOrMeta+a');
  await host.keyboard.type('Electric boiler');
  await host.keyboard.press('Enter');
  await pill(host, 'Electric boiler').waitFor();
  await pill(host, 'Electric boiler').click();
  await host.keyboard.press('Delete');
  await countIs(host, '.stc-tp', TOPICS, 'wheels after Delete');
});

await test('two people work on one configuration at the same time', async () => {
  await host.locator('#doc .surf').click({ button: 'right', position: { x: 12, y: 60 } });
  await host.locator('body > .menu .mi', { hasText: 'Collaborate' }).click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  const link = await host.locator('#co-running .co-address').first().inputValue();
  await host.locator('.dlg button[data-x]').click();
  await ana.goto(link);
  await ana.locator('#co-name').fill('Ana');
  await ana.locator('#joinForm button.pri').click();
  await pill(ana, 'Heat pump').waitFor();
  const rename = async (page, was, name) => {
    await pill(page, was).click();
    await page.locator(`#doc .stc-tp.on`, { hasText: was }).waitFor();
    await page.keyboard.press('F2');
    await page.locator('#doc .stc-edit').waitFor();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(name, { delay: 40 });
    await page.keyboard.press('Enter');
  };
  await Promise.all([rename(host, 'Heat pump', 'Heating'), rename(ana, 'Smart meter', 'Metering')]);
  for (const page of [host, ana]) {
    await pill(page, 'Heating').waitFor();
    await pill(page, 'Metering').waitFor();
  }
  same(await count(ana, '.stc-bn'), await count(host, '.stc-bn'), 'bridges');
});

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'socio-technical configuration: all passed');
process.exit(failed ? 1 : 0);
