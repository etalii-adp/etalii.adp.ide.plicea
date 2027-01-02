/* The Target audience personas diagram in the online version of Plicea. On a new, empty one everything is made from
   scratch as a person does: from the Toolbox, by drawing an opinion, and in the panel of descriptions, whose entries
   are everything of a sort's, with a question before one is taken away from more than one; each is undone and done
   again. On the example of Atlas the panel is made wider and folded, and two people work on one diagram at the same time
   (spec 102), through the tests' signaling relay on the loopback.
   node test/e2e/target-audience-personas.mjs [folder to put pictures in] */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { chooseNew, errorsTo, expand, pageDrawn, quiet, row, typed } from './page.mjs';
import { serve } from './serve.mjs';
import { startRelay } from '../support/relay.mjs';

const [pictures] = process.argv.slice(2);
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
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, reducedMotion: 'reduce' });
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
const [host, ana] = [await pageOf(), await pageOf()];
const shot = async name => {
  if (pictures) {
    await host.screenshot({ path: resolve(pictures, `${name}.png`) });
  }
};
let picture = 0;
async function test(name, run) {
  picture += 1;
  try {
    await run();
    if (errors.length) {
      fail(errors.splice(0).join('; '));
    }
    console.log(`ok    target audience personas: ${name}`);
  } catch (e) {
    failed++;
    errors.length = 0;
    console.log(
      `FAIL  target audience personas: ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`,
    );
  }
  await shot(picture);
}

const part = (page, name) => page.locator('#doc .tap-part', { hasText: name }).first();
const middle = async locator => {
  const box = (await locator.boundingBox()) ?? fail('it does not show');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
/* where something is once it has stopped moving: the Toolbox is drawn again when what is chosen changes, and a person
   waits for that before taking something from it */
const settled = async locator => {
  let last = await middle(locator);
  await until(async () => {
    await new Promise(done => setTimeout(done, 150));
    const now = await middle(locator);
    const still = now.x === last.x && now.y === last.y;
    last = now;
    return still;
  }, 'it keeps moving');
  return last;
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
/* undoes and does again what the diagram is given, wherever the cursor was */
const key = async (page, pressed) => {
  await page.locator('#doc .surf').focus();
  await page.keyboard.press(pressed);
};
const undo = page => key(page, 'ControlOrMeta+z');
const redo = page => key(page, 'ControlOrMeta+Shift+z');
const toolbox = host.locator('#place-right-top').getByText.bind(host.locator('#place-right-top'));
/* the name of what was just added or drawn is typed: what was drawn waits for it, and F2 asks it of what was added */
const names = async (page, name) => {
  const added = page
    .locator('#doc .tap-part.on', { hasText: /^New / })
    .or(page.locator('#doc .tap-opinion.unnamed.on'));
  await page.locator('#doc .tap-edit').or(added).first().waitFor();
  if (!(await page.locator('#doc .tap-edit').count())) {
    await key(page, 'F2');
  }
  await page.locator('#doc .tap-edit').waitFor();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  await part(page, name).waitFor();
};
const select = async (page, name) => {
  await part(page, name).click();
  await page.locator('#doc .tap-part.on', { hasText: name }).waitFor();
};
const field = (page, entry, of) => page.locator('#doc .tap-panel').getByLabel(`${entry} of ${of}`, { exact: true });
const writes = async (page, entry, of, text) => {
  await field(page, entry, of).fill(text);
  await field(page, entry, of).blur();
};
const addsEntry = async (sorts, name) => {
  await host.getByLabel(`New entry for all ${sorts}`).fill(name);
  await host.keyboard.press('Enter');
  await host.getByLabel(`Entry ${name}`, { exact: true }).waitFor();
};

await test('a new, empty diagram says how to begin', async () => {
  await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await pageDrawn(host);
  await row(host, 'Documentation').click({ button: 'right' });
  await chooseNew(host, 'Search');
  await host.locator('#ap-q').fill('personas');
  await host.locator('.apick .ap-kind', { hasText: 'Target audience personas diagram' }).first().click();
  await typed(host, 'Who the park is for');
  await host.keyboard.press('Enter');
  await row(host, 'Who the park is for').dblclick();
  await host.locator('#doc .tap').waitFor();
  /* what a new one starts with is taken away, as a person who begins anew does */
  await countIs(host, '.tap-persona', 3, 'personas a new one starts with');
  await shot('new');
  await key(host, 'ControlOrMeta+a');
  await host.keyboard.press('Delete');
  await countIs(host, '.tap-part', 0, 'parts after all were taken away');
  await host.locator('#doc .tap-hint').waitFor();
});

await test('a topic, personas and an opinion come from the Toolbox, by a double-click and by dragging', async () => {
  await toolbox('Topic', { exact: true }).last().dblclick();
  await names(host, 'A park by the river');
  const on = await host.locator('#doc .surf').boundingBox();
  const to = { x: on.x + 140, y: on.y + 160 };
  /* dragged once the storage wrote the topic and its name: a drag over a page that is drawn again is let go */
  await quiet(host);
  await drag(host, await settled(toolbox('Persona', { exact: true }).last()), to);
  await countIs(host, '.tap-persona', 1, 'personas after one was dropped');
  const at = await middle(host.locator('#doc .tap-persona .tap-picture'));
  same(Math.hypot(at.x - to.x, at.y - to.y) < 60, true, 'the persona is where it was dropped');
  await names(host, 'Walks the dog');
  await toolbox('Opinion', { exact: true }).last().dblclick();
  await countIs(host, '.tap-opinion', 1, 'opinions');
  await names(host, 'Cannot wait');
  await undo(host);
  await redo(host);
  await part(host, 'Cannot wait').waitFor();
});

await test('opinions are drawn: from the dot of a part, to the empty canvas, and with the tool for it', async () => {
  const anchor = name => part(host, name).locator('.tap-anchor');
  const on = await host.locator('#doc .surf').boundingBox();
  await part(host, 'A park by the river').hover();
  await drag(host, await middle(anchor('A park by the river')), { x: on.x + 160, y: on.y + on.height - 160 });
  await countIs(host, '.tap-persona', 2, 'personas after an opinion was drawn to the empty canvas');
  await countIs(host, '.tap-opinion', 2, 'opinions after it');
  await names(host, 'Drives to work');
  await toolbox('Topic', { exact: true }).last().dblclick();
  await names(host, 'A road through it');
  await host.keyboard.press('Escape');
  await toolbox('Draw an opinion', { exact: true }).click();
  const of = name => middle(part(host, name).locator('.tap-picture,.tap-icon'));
  await drag(host, await of('Drives to work'), await of('A road through it'));
  await countIs(host, '.tap-opinion', 3, 'opinions after one was drawn with the tool');
  /* what cannot be joined is refused, with why */
  for (const [from, to] of [
    ['Drives to work', 'A road through it'],
    ['Walks the dog', 'Drives to work'],
    ['A park by the river', 'A road through it'],
  ]) {
    await host.keyboard.press('Escape');
    await toolbox('Draw an opinion', { exact: true }).click();
    await drag(host, await of(from), await of(to));
    await host.locator('#doc .tap-refused').waitFor();
    same(await count(host, '.tap-opinion'), 3, `opinions after ${from} to ${to}`);
  }
  await toolbox('Select', { exact: true }).click();
  await select(host, 'Walks the dog');
  await countIs(host, '.tap-refused', 0, 'refusals once something else is done');
});

await test('an entry is for everything of a sort, and is asked about before it is taken away from more than one', async () => {
  await select(host, 'Walks the dog');
  await addsEntry('personas', 'Wishes');
  await writes(host, 'Wishes', 'Walks the dog', 'Grass, and no cars.');
  await select(host, 'Drives to work');
  await writes(host, 'Wishes', 'Drives to work', 'Ten minutes less.');
  await select(host, 'A park by the river');
  await host.getByLabel('New entry for all topics').waitFor();
  same(await host.getByLabel('Entry Wishes', { exact: true }).count(), 0, 'entries of personas at a topic');
  await select(host, 'Walks the dog');
  same(await field(host, 'Wishes', 'Walks the dog').inputValue(), 'Grass, and no cars.', 'what was written');
  const remove = host.getByLabel('Remove the entry Wishes', { exact: true });
  await remove.click();
  await shot('asks');
  await host.locator('.dlg').getByRole('button', { name: 'Cancel' }).click();
  await remove.waitFor();
  await remove.click();
  await host.locator('.dlg').getByRole('button', { name: 'Remove from all 2' }).click();
  await remove.waitFor({ state: 'detached' });
  await select(host, 'Drives to work');
  same(await remove.count(), 0, 'entries left at the other persona');
  await undo(host);
  await until(
    async () => (await field(host, 'Wishes', 'Drives to work').inputValue()) === 'Ten minutes less.',
    'undo does not bring what was written back',
  );
});

await test('a name of an entry is changed for all, and the color and icon of a topic in the Properties', async () => {
  await host.getByLabel('Entry Wishes', { exact: true }).fill('What they want');
  await host.keyboard.press('Enter');
  await select(host, 'Walks the dog');
  await field(host, 'What they want', 'Walks the dog').waitFor();
  await select(host, 'A park by the river');
  await host.locator('#panels, #place-right-bottom').getByTitle('Green', { exact: true }).first().click();
  await host.locator('#doc .tap-topic.c-green', { hasText: 'A park by the river' }).waitFor();
});

await test('the panel of descriptions is made wider by its edge, folded, and is as it was left', async () => {
  await expand(host, 'Documentation');
  await row(host, 'Who the meter readings are for').dblclick();
  await part(host, 'Sees a spy in the hall').waitFor();
  await host.getByRole('button', { name: 'Fit', exact: true }).click();
  await countIs(host, '.tap-part', 33, 'parts');
  await select(host, 'Sees a spy in the hall');
  const panel = host.locator('#doc .tap-panel');
  const was = await panel.boundingBox();
  const edge = await middle(host.locator('#tap-sash'));
  await drag(host, edge, { x: edge.x - 90, y: edge.y });
  await until(async () => Math.abs((await panel.boundingBox()).width - was.width - 90) < 4, 'it is not 90 wider');
  await host.getByLabel('Hide the descriptions').click();
  await host.locator('#doc .tap-panel.closed').waitFor();
  await shot('folded');
  await host.locator('#doc .tap-panel.closed button').click();
  await until(async () => Math.abs((await panel.boundingBox()).width - was.width - 90) < 4, 'it is not as wide again');
});

await test('the filter beside the breadcrumbs fades what it does not find and what has nothing to do with it', async () => {
  const filter = host.locator('#crumb-side').getByLabel('Filter the topics, personas and opinions');
  await host.locator('#doc .surf').click({ position: { x: 300, y: 20 } });
  await filter.fill('solar');
  /* a persona, its four opinions and the four topics they are on */
  await countIs(host, '.tap-part:not(.faded)', 9, 'parts the filter keeps');
  await countIs(host, '.tap-line.faded', 16, 'lines it fades');
  await shot('filtered');
  await filter.press('Backspace');
  same(await filter.inputValue(), 'sola', 'a key in the filter changes only the filter');
  await countIs(host, '.tap-part', 33, 'parts while it filters');
  await filter.fill('');
  await countIs(host, '.faded', 0, 'faded without a filter');
});

await test('two people write, add and move at the same moment, and both see all of it', async () => {
  await part(host, 'Has solar panels').click({ button: 'right' });
  await host.locator('body > .menu .mi', { hasText: 'Collaborate' }).click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  const link = await host.locator('#co-running .co-address').first().inputValue();
  await host.locator('.dlg button[data-x]').click();
  await ana.goto(link);
  await ana.locator('#co-name').fill('Ana');
  await ana.locator('#joinForm button.pri').click();
  await part(ana, 'Has solar panels').waitFor();
  await select(host, 'Keeps things private');
  await select(ana, 'Counts every euro');
  await Promise.all([
    writes(host, 'Goals', 'Keeps things private', 'To be asked first.'),
    writes(ana, 'Goals', 'Counts every euro', 'To know the bill beforehand.'),
  ]);
  await addsEntry('personas', 'Age');
  await ana.getByLabel('Entry Age', { exact: true }).waitFor();
  await writes(ana, 'Age', 'Counts every euro', '34');
  await select(host, 'Counts every euro');
  await until(
    async () => (await field(host, 'Age', 'Counts every euro').inputValue()) === '34',
    'the age is not shared',
  );
  same(await field(host, 'Goals', 'Counts every euro').inputValue(), 'To know the bill beforehand.', 'what Ana wrote');
  await select(ana, 'Keeps things private');
  same(await field(ana, 'Goals', 'Keeps things private').inputValue(), 'To be asked first.', 'what the host wrote');
});

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'target audience personas: all passed');
process.exit(failed ? 1 : 0);
