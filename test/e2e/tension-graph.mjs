/* The Tension graph in the online version of Plicea, on the example of Atlas: a value is decided by dragging its knob
   and taken back with undo, a party dragged to a value wishes something of it, a value comes from the Toolbox, what is
   let go moves without changing the document until it is kept, an attempt is kept and looked at; and two people work on
   one graph at the same time (spec 102), through the tests' signaling relay on the loopback.
   node test/e2e/tension-graph.mjs */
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
    console.log(`ok    tension graph: ${name}`);
  } catch (e) {
    failed++;
    errors.length = 0;
    console.log(`FAIL  tension graph: ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
  }
}

const named = (page, name) => page.locator('#doc .tg .kn', { hasText: name }).first();
/* selects what has a name, and waits until it shows so: a key goes to what is selected */
const select = async (page, name) => {
  await named(page, name).click();
  await page.locator('#doc .tg .kn.on', { hasText: name }).waitFor();
};
const middle = async locator => {
  const box = await locator.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
/* the knob of the value with a name, and where that is set, as its tooltip says it */
const knob = async (page, name) => {
  const id = await page.locator('#doc .tg .tg-named', { hasText: name }).first().getAttribute('data-item');
  return page.locator(`#doc .tg-knob[data-knob="${id}"]`);
};
const settingOf = async (page, name) =>
  Number(/: (\d+),/.exec(await (await knob(page, name)).locator('title').textContent())?.[1]);
const count = (page, selector) => page.locator(`#doc ${selector}`).count();
async function drag(page, from, to) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
}
const undo = page => page.keyboard.press('ControlOrMeta+z');
const redo = page => page.keyboard.press('ControlOrMeta+Shift+z');

const [host, ana] = [await pageOf(), await pageOf()];

await test('the example opens as a wheel, with who is left out', async () => {
  await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await host.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await expand(host, 'Documentation');
  await row(host, 'What the meters may tell').dblclick();
  await named(host, 'Households').waitFor();
  same(await count(host, '.tg-knob'), 6, 'values');
  same(await count(host, '.tg-party'), 6, 'parties');
  same(await count(host, '.tg-attempt'), 4, 'attempts');
});

await test('a knob that is dragged decides its value, and undo and redo take that back and do it again', async () => {
  const was = await settingOf(host, 'Who may see them');
  const from = await middle(await knob(host, 'Who may see them'));
  const hub = await middle(host.locator('#doc .tg-hub'));
  await drag(host, from, { x: from.x + (from.x - hub.x) * 0.5, y: from.y + (from.y - hub.y) * 0.5 });
  await until(async () => (await settingOf(host, 'Who may see them')) > was + 10, 'the value is not set further out');
  const set = await settingOf(host, 'Who may see them');
  await until(
    async () => (await knob(host, 'Who may see them')).evaluate(one => one.classList.contains('decided')),
    'the value is not decided',
  );
  await named(host, 'Who may see them').click();
  await undo(host);
  await until(async () => (await settingOf(host, 'Who may see them')) === was, 'undo does not put the value back');
  await redo(host);
  await until(async () => (await settingOf(host, 'Who may see them')) === set, 'redo does not set the value again');
  await undo(host);
});

await test('a party that is dragged to a value wishes something of it, which the Properties change', async () => {
  const wishes = await count(host, '.tg-wants');
  await drag(host, await middle(named(host, 'Finance')), await middle(named(host, 'How long they are kept')));
  await until(async () => (await count(host, '.tg-wants')) === wishes + 1, 'there is no new wish');
  same(await host.locator('.pg-head b').innerText(), 'Finance: How long they are kept', 'the Properties show');
  await host.locator('input[type=range]').first().fill('5');
  await until(
    async () =>
      (await host.locator('#doc .tg-grip title').allTextContents()).some(one => one.startsWith('Finance wants 5:')),
    'the slider of the Properties does not change the wish',
  );
  await host.locator('#doc .surf').focus();
  await undo(host);
  await undo(host);
  await until(async () => (await count(host, '.tg-wants')) === wishes, 'undo does not take the wish away');
});

await test('the Toolbox adds a value, which is named, and Delete takes it away', async () => {
  await host.locator('#place-right-top').getByText('Value', { exact: true }).dblclick();
  await select(host, 'New value');
  await host.keyboard.press('F2');
  await host.locator('#doc .tg-edit').waitFor();
  await host.keyboard.press('ControlOrMeta+a');
  await host.keyboard.type('Noise');
  await host.keyboard.press('Enter');
  await named(host, 'Noise').waitFor();
  same(await count(host, '.tg-knob'), 7, 'values');
  await select(host, 'Noise');
  await host.keyboard.press('Delete');
  await until(async () => (await count(host, '.tg-knob')) === 6, 'Delete does not take the value away');
});

await test('an influence shows once its value is selected, and an attempt that is selected shows its outline', async () => {
  same(await count(host, '.tg-influences'), 0, 'influences that show while nothing is selected');
  await named(host, 'Forecast error').click();
  await until(async () => (await count(host, '.tg-influences')) === 3, 'the influences of the value do not show');
  await host.locator('#doc .tg-attempt button', { hasText: 'What the law asks' }).click();
  await host.locator('#doc .tg-peek').waitFor();
  await host.locator('#doc .tg-attempt button', { hasText: 'What the law asks' }).click();
});

await test('a graph that is let go moves, and is as it was after Go Back; Keep This keeps where it came to', async () => {
  const was = await settingOf(host, 'How long they are kept');
  const moves = () =>
    until(async () => (await settingOf(host, 'How long they are kept')) !== was, 'nothing moves', 9000);
  await host.locator('#tg-move').click();
  await moves();
  await host.locator('#tg-move').click();
  await host.locator('#tg-back').click();
  await until(async () => (await settingOf(host, 'How long they are kept')) === was, 'Go Back does not bring it back');
  await host.locator('#tg-move').click();
  await moves();
  await host.locator('#tg-move').click();
  await host.locator('#tg-keep-this').click();
  await until(
    async () => (await count(host, '#tg-back')) === 0 && !(await host.locator('#tg-back').count()),
    'still moving',
  );
  const kept = await settingOf(host, 'How long they are kept');
  if (kept === was) {
    fail('Keep This keeps nothing');
  }
  await host.locator('#doc .surf').focus();
  await undo(host);
  await until(async () => (await settingOf(host, 'How long they are kept')) === was, 'it is not one step to undo');
});

await test('two people set two values and name two parties at the same moment, and both see all of it', async () => {
  await named(host, 'Households').click({ button: 'right' });
  await host.locator('body > .menu .mi', { hasText: 'Collaborate' }).click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  const link = await host.locator('#co-running .co-address').first().inputValue();
  await host.locator('.dlg button[data-x]').click();
  await ana.goto(link);
  await ana.locator('#co-name').fill('Ana');
  await ana.locator('#joinForm button.pri').click();
  await named(ana, 'Households').waitFor();
  const step = async (page, value, key) => {
    await select(page, value);
    await page.keyboard.press(key);
    await page.keyboard.press(key);
  };
  const [detail, kept] = [
    await settingOf(host, 'Detail of the readings'),
    await settingOf(host, 'How long they are kept'),
  ];
  await Promise.all([
    step(host, 'Detail of the readings', 'ArrowUp'),
    step(ana, 'How long they are kept', 'ArrowDown'),
  ]);
  const values = async page => [
    await settingOf(page, 'Detail of the readings'),
    await settingOf(page, 'How long they are kept'),
  ];
  for (const page of [host, ana]) {
    await until(
      async () => (await values(page)).join() === [detail + 10, kept - 10].join(),
      async () => `the values are ${(await values(page)).join(' and ')}`,
    );
  }
  const rename = async (page, was, name) => {
    await select(page, was);
    await page.keyboard.press('F2');
    await page.locator('#doc .tg-edit').waitFor();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(name, { delay: 40 });
    await page.keyboard.press('Enter');
  };
  await Promise.all([rename(host, 'Finance', 'Treasury'), rename(ana, 'The city', 'City planning')]);
  for (const page of [host, ana]) {
    await named(page, 'Treasury').waitFor();
    await named(page, 'City planning').waitFor();
  }
  /* a note one adds and types in is there for the other, and gone for both once the other takes it away */
  await host.locator('#place-right-top').getByText('Note', { exact: true }).dblclick();
  await host.locator('#doc .nheld .note').dblclick();
  await host.locator('#doc .nheld textarea:focus').waitFor();
  await host.keyboard.type('Ask the regulator', { delay: 20 });
  await host.keyboard.press('Escape');
  const noteOfAna = ana.locator('#doc .nheld .note', { hasText: 'Ask the regulator' });
  await noteOfAna.click({ position: { x: 60, y: 60 } });
  await ana.locator('#doc .nheld .note.on').waitFor();
  await ana.keyboard.press('Delete');
  for (const page of [host, ana]) {
    await until(async () => !(await page.locator('#doc .nheld .note').count()), 'the note is still there');
  }
  same(
    await ana.locator('#doc .tg-hub').innerText(),
    await host.locator('#doc .tg-hub').innerText(),
    'who is left out',
  );
});

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'tension graph: all passed');
process.exit(failed ? 1 : 0);
