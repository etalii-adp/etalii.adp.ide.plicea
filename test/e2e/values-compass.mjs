/* The Values Compass in the online version of Plicea, on the example of Atlas: the next two values are asked and
   answered, asked again and skipped, with undo and redo; an arrow is drawn from one value to another; values come from
   the Toolbox; the most valued are thought through as virtues; and two people work on one compass at the same time
   (spec 102), through the tests' signalling relay on the loopback.
   node test/e2e/values-compass.mjs */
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
    console.log(`ok    values compass: ${name}`);
  } catch (e) {
    failed++;
    errors.length = 0;
    console.log(`FAIL  values compass: ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
  }
}

const named = (page, name) => page.locator('#doc .vc .kn', { hasText: name }).first();
/* selects what has a name, and waits until it shows so: a key goes to what is selected */
const select = async (page, name) => {
  await named(page, name).click();
  await page.locator('#doc .vc .kn.on', { hasText: name }).waitFor();
};
const middle = async locator => {
  const box = await locator.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const count = (page, selector) => page.locator(`#doc ${selector}`).count();
const panel = page => page.locator('#doc .vc-panel');
async function drag(page, from, to) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
}
const undo = page => page.keyboard.press('ControlOrMeta+z');
const redo = page => page.keyboard.press('ControlOrMeta+Shift+z');
/* how many of the comparisons are answered, as the status bar says it */
const answered = async page => Number(/(\d+) of \d+ comparisons/.exec(await page.locator('#status').innerText())?.[1]);
const answeredIs = (page, wanted, what) =>
  until(
    async () => (await answered(page)) === wanted,
    async () => `${what}: ${await answered(page)} answered, not ${wanted}`,
  );
/* two values that answer a question were not pressed too soon after another */
const settle = page => page.waitForTimeout(300);

const [host, ana] = [await pageOf(), await pageOf()];

await test('the example opens as a compass, with the next question above it and the contradiction in red', async () => {
  await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await host.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await expand(host, 'Documentation');
  await row(host, 'What guides our team').dblclick();
  await named(host, 'Privacy').waitFor();
  same(await count(host, '.vc-value'), 7, 'values');
  same(await count(host, '.vc-comparison.against'), 3, 'comparisons that contradict each other');
  same(await panel(host).locator('h2').innerText(), 'Which matters more to you?', 'the panel asks');
  same(await panel(host).locator('[data-answer]').count(), 5, 'answers');
  await answeredIs(host, 17, 'as it opens');
});

await test('an answer is recorded and the next pair asked; Back asks it again, Skip leaves it, and undo and redo work', async () => {
  const asked = () => panel(host).locator('.vc-degrees > b').allInnerTexts();
  const first = (await asked()).join();
  await panel(host).locator('[data-answer=more]').click();
  await answeredIs(host, 18, 'after an answer');
  await until(async () => (await asked()).join() !== first, 'the next pair is not asked');
  await settle(host);
  await panel(host).getByRole('button', { name: 'Back' }).click();
  await until(async () => (await asked()).join() === first, 'Back does not ask the pair again');
  await panel(host).getByRole('button', { name: 'Skip' }).click();
  await until(async () => (await asked()).join() !== first, 'Skip stays at the pair');
  await answeredIs(host, 18, 'after an answered pair was skipped');
  await host.locator('#doc .surf').focus();
  await undo(host);
  await answeredIs(host, 17, 'after undo');
  await redo(host);
  await answeredIs(host, 18, 'after redo');
  await undo(host);
  await answeredIs(host, 17, 'after undo');
});

await test('every pair that is left is answered, and what is left then is what was skipped and what contradicts itself', async () => {
  for (let wanted = 18; wanted <= 20; wanted++) {
    await panel(host).locator('[data-answer=equal]').click();
    await answeredIs(host, wanted, 'after an answer');
    await settle(host);
  }
  await panel(host).getByText('Every two values were compared').waitFor();
  const contradiction = panel(host).locator('.vc-again').first();
  const says = await contradiction.locator('span').innerText();
  await contradiction.getByRole('button').click();
  await panel(host).getByText('Asked again').waitFor();
  await settle(host);
  /* what matters more by now is asked at the left; the other way about ends the contradiction */
  await panel(host).locator('[data-answer=less]').click();
  await panel(host).getByText('Every two values were compared').waitFor();
  await until(async () => (await panel(host).getByText(says).count()) === 0, 'the contradiction stays as it was');
  await host.locator('#doc .surf').focus();
  for (let step = 0; step < 4; step++) {
    await undo(host);
  }
  await answeredIs(host, 17, 'after undo of all of it');
});

await test('a value that is dragged to another says that the other matters more, which the Properties change', async () => {
  await select(host, 'Craftsmanship');
  await drag(
    host,
    await middle(host.locator('#doc .vc-value', { hasText: 'Craftsmanship' }).locator('.vc-anchor')),
    await middle(named(host, 'Speed')),
  );
  await answeredIs(host, 18, 'after an arrow is drawn');
  same(await host.locator('.pg-head b').innerText(), 'Speed and Craftsmanship', 'the Properties show');
  await host.locator('#doc .surf').focus();
  await undo(host);
  await answeredIs(host, 17, 'after undo');
});

await test('the Toolbox adds a value of its own and a common one, one is named, and Delete takes it away', async () => {
  const toolbox = host.locator('#place-right-top');
  await toolbox.getByText('Courage', { exact: true }).dblclick();
  await named(host, 'Courage').waitFor();
  await toolbox.getByText('Value', { exact: true }).dblclick();
  await select(host, 'New value');
  await host.keyboard.press('F2');
  await host.locator('#doc .vc-edit').waitFor();
  await host.keyboard.press('ControlOrMeta+a');
  await host.keyboard.type('Humour');
  await host.keyboard.press('Enter');
  await named(host, 'Humour').waitFor();
  same(await count(host, '.vc-value'), 9, 'values');
  for (const name of ['Humour', 'Courage']) {
    await select(host, name);
    await host.keyboard.press('Delete');
    await named(host, name).waitFor({ state: 'detached' });
  }
});

await test('the most valued are thought through as virtues, and what is written stays where fewer are', async () => {
  await host.locator('#vc-reflect').click();
  const title = () => panel(host).locator('h2').innerText();
  const first = await title();
  await panel(host).getByRole('button', { name: 'Next' }).click();
  await panel(host).getByRole('button', { name: 'Next' }).click();
  const third = await title();
  if (first === third) {
    fail('Next stays at the same value');
  }
  await panel(host).locator('textarea[name=example]').fill('We said it out loud.');
  await panel(host).getByRole('button', { name: 'Reflect on fewer values' }).click();
  await until(async () => (await title()) !== third, 'fewer values are not fewer');
  await panel(host).getByRole('button', { name: 'Reflect on more values' }).click();
  await until(async () => (await panel(host).getByText('of the 3 most valued').count()) === 1, 'more are not more');
  await until(async () => (await title()) === third, 'the value is not back');
  same(await panel(host).locator('textarea[name=example]').inputValue(), 'We said it out loud.', 'what was written');
  await host.locator('#vc-compare').click();
});

await test('two people answer and name at the same moment, and both see all of it', async () => {
  await named(host, 'Privacy').click({ button: 'right' });
  await host.locator('body > .menu .mi', { hasText: 'Collaborate' }).click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  const link = await host.locator('#co-running .co-address').first().inputValue();
  await host.locator('.dlg button[data-x]').click();
  await ana.goto(link);
  await ana.locator('#co-name').fill('Ana');
  await ana.locator('#joinForm button.pri').click();
  await named(ana, 'Privacy').waitFor();
  await Promise.all([
    panel(host).locator('[data-answer=more]').click(),
    (async () => {
      await select(ana, 'Learning');
      await ana.keyboard.press('F2');
      await ana.locator('#doc .vc-edit').waitFor();
      await ana.keyboard.press('ControlOrMeta+a');
      await ana.keyboard.type('Curiosity', { delay: 40 });
      await ana.keyboard.press('Enter');
    })(),
  ]);
  for (const page of [host, ana]) {
    await answeredIs(page, 18, 'after an answer of one of them');
    await named(page, 'Curiosity').waitFor();
  }
  await panel(ana).locator('[data-answer=equal]').click();
  for (const page of [host, ana]) {
    await answeredIs(page, 19, 'after an answer of the other');
  }
  same(
    await ana.locator('#doc .vc-ranking ol').innerText(),
    await host.locator('#doc .vc-ranking ol').innerText(),
    'the ranking',
  );
});

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'values compass: all passed');
process.exit(failed ? 1 : 0);
