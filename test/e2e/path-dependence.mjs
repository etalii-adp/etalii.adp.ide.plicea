/* The Path dependency graph in the online version of Plicea, on the example of Atlas: a value that is changed in the
   Properties leads the main path elsewhere, and undo brings it back; what happened changes the icon of the door; paths
   are drawn: a first one on the empty graph, one on from a step and an alternative from a door; an icon is picked; the
   legend is made larger and closed; and two people work on one graph at the same time (spec 102), through the tests'
   signaling relay on the loopback.
   node test/e2e/path-dependence.mjs */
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
    console.log(`ok    path dependency graph: ${name}`);
  } catch (e) {
    failed++;
    errors.length = 0;
    console.log(
      `FAIL  path dependency graph: ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`,
    );
  }
}

const named = (page, name) => page.locator('#doc .pdg .kn', { hasText: name }).first();
/* selects what has a name, and waits until it shows so: a key goes to what is selected */
const select = async (page, name) => {
  await named(page, name).click();
  await page.locator('#doc .pdg .kn.on', { hasText: name }).waitFor();
};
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
/* the door of the way that leads to a step */
const door = (page, to) => page.locator(`#doc .pdg-door[title*="→ ${to}"]`);
const step = (page, name) => page.locator('#doc .pdg-step', { has: page.locator('.kn', { hasText: name }) }).first();
const onMain = (page, name) => step(page, name).evaluate(one => one.classList.contains('main'));
const mainIs = (page, name, wanted, what) => until(async () => (await onMain(page, name)) === wanted, what);
const STEPS = 23;
const WAYS = 22;

const [host, ana] = [await pageOf(), await pageOf()];

await test('the example opens as a graph whose main path is the one that was taken', async () => {
  await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await pageDrawn(host);
  await expand(host, 'Documentation');
  await row(host, 'How keyboards got their keys').dblclick();
  await named(host, 'Dvorak').waitFor();
  /* it opens in the last of its ways, the Visualization; the tests after this one are on the Diagram, but for its own */
  same(
    (await host.locator('#dm [data-dm]').evaluateAll(all => all.map(one => one.dataset.dm))).join(),
    'text,diagram,visualization',
    'the ways it shows',
  );
  same(await count(host, '.pdg.flow'), 1, 'graphs shown as a visualization');
  await host.getByRole('button', { name: 'Diagram', exact: true }).click();
  await host.locator('#doc .pdg:not(.flow)').waitFor();
  same(await count(host, '.pdg-step'), STEPS, 'steps');
  same(await count(host, '.pdg-door'), WAYS, 'doors');
  same(await count(host, '.pdg-door.main'), 7, 'doors of the main path');
  same(await count(host, '.pdg-door.differs'), 0, 'doors where the values say something else');
  await host.getByRole('button', { name: 'Fit', exact: true }).click();
});

await test('a value that is changed in the Properties leads the main path elsewhere, and undo and redo as well', async () => {
  await door(host, 'The layout follows the person').click();
  await host.locator('input[type=range]').nth(1).fill('20');
  await mainIs(host, 'The layout follows the person', true, 'the main path does not turn to the other future');
  await mainIs(host, 'Lessons go on as before', false, 'the main path still leads where it did');
  await host.locator('#doc .surf').focus();
  await undo(host);
  await mainIs(host, 'Lessons go on as before', true, 'undo does not lead it back');
  await redo(host);
  await mainIs(host, 'The layout follows the person', true, 'redo does not lead it there again');
  await undo(host);
  await mainIs(host, 'Lessons go on as before', true, 'undo does not lead it back');
});

await test('the Visualization draws the same graph as one thing that grows, and everything is edited in it too', async () => {
  const shows = name => host.getByRole('button', { name, exact: true }).click();
  await shows('Visualization');
  await host.locator('#doc .pdg.flow').waitFor();
  await host.getByRole('button', { name: 'Fit', exact: true }).click();
  same(await count(host, '.pdg-step'), STEPS, 'steps');
  same(await count(host, '.pdg-door'), WAYS, 'doors');
  const fill = await host
    .locator('#doc .pdg-branch.opens .pdg-grown')
    .first()
    .evaluate(one => getComputedStyle(one).fill);
  same(fill.startsWith('url('), true, 'a branch is drawn in its colors');
  /* a value leads the main path elsewhere here as well */
  await door(host, 'The layout follows the person').click();
  await host.locator('input[type=range]').nth(1).fill('20');
  await mainIs(host, 'The layout follows the person', true, 'the main path does not turn in the Visualization');
  await host.locator('#doc .surf').focus();
  await undo(host);
  await mainIs(host, 'Lessons go on as before', true, 'undo does not lead it back');
  /* a step that is dragged stays under the pointer */
  const from = await middle(named(host, 'Dvorak'));
  await drag(host, from, { x: from.x + 40, y: from.y + 30 });
  const to = await middle(named(host, 'Dvorak'));
  same(Math.abs(to.x - from.x - 40) < 3 && Math.abs(to.y - from.y - 30) < 3, true, 'the step is where it was let go');
  await undo(host);
  /* a path is drawn from a step */
  await host.keyboard.press('r');
  const start = await middle(named(host, 'Colemak'));
  await drag(host, start, { x: start.x + 20, y: start.y + 90 });
  await countIs(host, '.pdg-step', STEPS + 1, 'steps once a path was drawn');
  await host.keyboard.press('Escape');
  await host.locator('#doc .surf').focus();
  await undo(host);
  await countIs(host, '.pdg-step', STEPS, 'steps after undo');
  await host.keyboard.press('v');
  /* a note is where the same note is in the Diagram: as far from a step, in the measure of each */
  await host.locator('#place-right-top').getByText('Note', { exact: true }).last().dblclick();
  const note = host.locator('#doc .nheld .note');
  await note.waitFor();
  const held = await middle(note);
  const placeOf = name =>
    host.locator('.props, #panels, #place-right-bottom').getByLabel(name, { exact: true }).first().inputValue();
  const place = async () => [await placeOf('X'), await placeOf('Y')].join();
  const added = await place();
  await drag(host, { x: held.x, y: held.y + 20 }, { x: held.x + 50, y: held.y - 20 });
  await until(async () => (await place()) !== added, 'a drag does not move the note');
  const was = await place();
  await shows('Diagram');
  await host.locator('#doc .pdg:not(.flow)').waitFor();
  await note.waitFor();
  await note.click();
  same(await place(), was, 'the place of the note in the Diagram');
  await host.keyboard.press('Delete');
  await countIs(host, '.nheld .note', 0, 'notes after Delete');
  await host.getByRole('button', { name: 'Fit', exact: true }).click();
});

await test('every answer to what happened has a door of its own, and one the values do not explain has a dot', async () => {
  const drawn = new Set();
  const answer = async (label, happened) => {
    await door(host, 'Dvorak').click({ button: 'right' });
    await host.locator('body > .menu .mi', { hasText: 'What Happened' }).hover();
    await host.locator('.menu .mi').getByText(label, { exact: true }).click();
    await host.locator(`#doc .pdg-door[title*="→ Dvorak"][data-happened=${happened}]`).waitFor();
    drawn.add(await door(host, 'Dvorak').locator('.pdg-leaf').innerHTML());
  };
  await answer('Never Opened', 'shut');
  await answer('Nobody Tried It', 'untried');
  await answer('Not Known Yet', 'unknown');
  await answer('Opened a Little', 'ajar');
  await answer('Opened', 'opened');
  same(drawn.size, 5, 'different doors');
  await countIs(host, '.pdg-door.differs', 1, 'doors where the values say something else');
  await host.locator('#doc .surf').focus();
  for (let back = 0; back < 5; back++) {
    await undo(host);
  }
  await countIs(host, '.pdg-door.differs', 0, 'doors with a dot after undo');
});

await test('paths are drawn: on from a step, an alternative from a door, and a first one on the empty graph', async () => {
  const on = await host.locator('#doc .surf').boundingBox();
  const free = { x: on.x + 90, y: on.y + 40 };
  await host.locator('#place-right-top').getByText('Draw a path', { exact: true }).click();
  await drag(host, await middle(named(host, 'QWERTZ')), await middle(named(host, 'DHIATENSOR')));
  await countIs(host, '.pdg-door', WAYS + 1, 'doors after a path between two steps');
  same(await count(host, '.pdg-step'), STEPS, 'steps');
  await drag(host, await middle(door(host, 'QWERTZ')), free);
  await host.locator('#doc .pdg-edit').waitFor();
  await host.keyboard.type('Another order');
  await host.keyboard.press('Enter');
  await named(host, 'Another order').waitFor();
  await door(host, 'Another order').waitFor();
  same(
    (await door(host, 'Another order').getAttribute('title')).split(' → ')[0],
    'QWERTY sells well',
    'the alternative begins at',
  );
  await drag(host, { x: free.x + 180, y: free.y }, { x: free.x + 320, y: free.y });
  await host.locator('#doc .pdg-edit').waitFor();
  await host.keyboard.press('Escape');
  await countIs(host, '.pdg-step', STEPS + 3, 'steps after a path on the empty graph');
  await countIs(host, '.pdg-door', WAYS + 3, 'doors after it');
  await host.locator('#place-right-top').getByText('Select', { exact: true }).click();
  await select(host, 'Another order');
  await host.keyboard.press('Delete');
  await countIs(host, '.pdg-step', STEPS + 2, 'steps after Delete');
});

await test('a step is given an icon of the symbols of Plicea in the Properties', async () => {
  await select(host, 'Colemak');
  same(await step(host, 'Colemak').locator('svg').count(), 0, 'icons before');
  await host.getByRole('button', { name: 'Add icon' }).click();
  await host.locator('#ip-q').fill('rocket');
  await host.keyboard.press('Enter');
  await until(async () => (await step(host, 'Colemak').locator('svg').count()) === 1, 'the step has no icon');
});

await test('the legend is opened, made larger by its corner and closed', async () => {
  await host.locator('#doc .pdg-legend-open').click();
  const legend = host.locator('#doc .pdg-legend');
  const was = await legend.boundingBox();
  const corner = await middle(host.locator('#doc .pdg-corner'));
  await drag(host, corner, { x: corner.x + 60, y: corner.y - 50 });
  const now = await legend.boundingBox();
  same([now.width - was.width, now.height - was.height].map(Math.round).join(), '60,50', 'it grew by');
  await host.getByRole('button', { name: 'Close the legend' }).click();
  await legend.waitFor({ state: 'detached' });
});

await test('two people change two parts at the same moment, and both see all of it', async () => {
  await named(host, 'QWERTZ').click({ button: 'right' });
  await host.locator('body > .menu .mi', { hasText: 'Collaborate' }).click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  const link = await host.locator('#co-running .co-address').first().inputValue();
  await host.locator('.dlg button[data-x]').click();
  await ana.goto(link);
  await ana.locator('#co-name').fill('Ana');
  await ana.locator('#joinForm button.pri').click();
  await named(ana, 'QWERTZ').waitFor();
  const rename = async (page, was, name) => {
    await select(page, was);
    await page.keyboard.press('F2');
    await page.locator('#doc .pdg-edit').waitFor();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(name, { delay: 40 });
    await page.keyboard.press('Enter');
  };
  await Promise.all([rename(host, 'QWERTZ', 'Z and Y change'), rename(ana, 'DHIATENSOR', 'Ten letters')]);
  for (const page of [host, ana]) {
    await named(page, 'Z and Y change').waitFor();
    await named(page, 'Ten letters').waitFor();
  }
  same(await count(ana, '.pdg-door.main'), await count(host, '.pdg-door.main'), 'doors of the main path');
});

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'path dependency graph: all passed');
process.exit(failed ? 1 : 0);
