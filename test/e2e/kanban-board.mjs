/* The Kanban board in the online version of Plicea. On a new one items, columns and swimlanes come from the Toolbox, and
   the place they are dropped at lights up while they are dragged; cards, columns and swimlanes are dragged elsewhere,
   and each is undone and done again. On the example of Atlas the tags are found beside the breadcrumbs, an item is
   opened and written in, and two people work on one board at the same time (spec 102), through the tests' signaling
   relay on the loopback.
   node test/e2e/kanban-board.mjs [folder to put pictures in] */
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
    console.log(`ok    kanban board: ${name}`);
  } catch (e) {
    failed++;
    errors.length = 0;
    console.log(`FAIL  kanban board: ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
  }
  await shot(picture);
}

const card = (page, title) => page.locator('#doc .kb-cell .kb-card', { hasText: title }).first();
const head = (page, name) => page.locator('#doc .kb-heads .kb-head', { hasText: name }).first();
const lane = (page, name) => page.locator('#doc .kb-row', { has: page.locator('.kb-lane', { hasText: name }) });
const columnId = (page, name) => head(page, name).getAttribute('data-head');
/* the place of a column, in a swimlane where one is named */
const cell = async (page, column, of) =>
  (of ? lane(page, of) : page.locator('#doc')).locator(`.kb-cell[data-column="${await columnId(page, column)}"]`);
const middle = async (locator, high = 0.5) => {
  const box = (await locator.boundingBox()) ?? fail('it does not show');
  return { x: box.x + box.width / 2, y: box.y + box.height * high };
};
const countIs = (page, selector, wanted, what) =>
  until(
    async () => (await page.locator(`#doc ${selector}`).count()) === wanted,
    async () => `${what}: ${await page.locator(`#doc ${selector}`).count()}, not ${wanted}`,
  );
const namesOf = (locator, selector) => locator.locator(selector).allInnerTexts();
const namesAre = (locator, selector, wanted, what) =>
  until(
    async () => (await namesOf(locator, selector)).join(', ') === wanted,
    async () => `${what}: ${(await namesOf(locator, selector)).join(', ')}, not ${wanted}`,
  );
/* drags from one place to another, and says what shows just before it is let go */
async function drag(page, from, to, over = () => Promise.resolve()) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await over();
  await page.mouse.up();
}
const key = async (page, pressed) => {
  await page.locator('#doc .kb-room').focus();
  await page.keyboard.press(pressed);
};
const undo = page => key(page, 'ControlOrMeta+z');
const redo = page => key(page, 'ControlOrMeta+Shift+z');
const toolbox = host.locator('#place-right-top').getByText.bind(host.locator('#place-right-top'));
const names = async (page, name) => {
  await page
    .locator('#doc .kb-edit')
    .or(page.locator('#doc .on', { hasText: /^New / }))
    .first()
    .waitFor();
  if (!(await page.locator('#doc .kb-edit').count())) {
    await key(page, 'F2');
  }
  await page.locator('#doc .kb-edit').waitFor();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  await page.locator('#doc .kb-edit').waitFor({ state: 'detached' });
  await quiet(page);
};

await test('a new board has three columns, and says what to do with them', async () => {
  await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await pageDrawn(host);
  await row(host, 'Documentation').click({ button: 'right' });
  await chooseNew(host, 'Search');
  await host.locator('#ap-q').fill('kanban');
  await host.locator('.apick .ap-kind', { hasText: 'Kanban board' }).first().click();
  await typed(host, 'Paint the shed');
  await host.keyboard.press('Enter');
  await row(host, 'Paint the shed').dblclick();
  await countIs(host, '.kb-head', 3, 'columns');
  await countIs(host, '.kb-cell .kb-card', 2, 'items');
  await quiet(host);
});

await test('an item is dropped from the Toolbox where the board says it comes', async () => {
  const doing = await cell(host, 'Doing');
  const to = await middle(card(host, 'Drag me to Done'), 0.2);
  await drag(host, await middle(toolbox('Item', { exact: true }).last()), to, async () => {
    await doing.and(host.locator('.here')).waitFor();
    same(await doing.locator('.kb-slot').first().locator('.kb-drop').count(), 1, 'the line before the first card');
    await shot('drop');
  });
  await countIs(host, '.kb-drop, .here', 0, 'what lights up once it is dropped');
  await names(host, 'Buy the paint');
  await namesAre(doing, '.kb-title', 'Buy the paint, Drag me to Done', 'the items of Doing');
});

await test('a column and a swimlane are dropped between others, and what was there stays', async () => {
  const before = await head(host, 'Done').boundingBox();
  await drag(
    host,
    await middle(toolbox('Column', { exact: true }).last()),
    { x: before.x + 20, y: before.y + 15 },
    () => host.locator('#doc .kb-at.before', { hasText: 'Done' }).waitFor(),
  );
  await names(host, 'Drying');
  await namesAre(host, '#doc .kb-head .kb-name', 'To do, Doing, Drying, Done', 'the columns');
  await toolbox('Swimlane', { exact: true }).last().dblclick();
  await names(host, 'Roof');
  await toolbox('Swimlane', { exact: true }).last().dblclick();
  await names(host, 'Walls');
  await namesAre(host, '#doc .kb-lane .kb-name', 'Roof, Walls, No swimlane', 'the swimlanes');
});

await test('a card is dragged to another column and swimlane, several go together, and it is undone', async () => {
  const to = await cell(host, 'Drying', 'Walls');
  await drag(host, await middle(card(host, 'Buy the paint'), 0.2), await middle(to), async () => {
    await to.and(host.locator('.here')).waitFor();
    await host.locator('.kb-flying').waitFor();
    await shot('drag');
  });
  await namesAre(to, '.kb-title', 'Buy the paint', 'the place it was let go');
  await undo(host);
  await namesAre(to, '.kb-title', '', 'the place once it is undone');
  await redo(host);
  await namesAre(to, '.kb-title', 'Buy the paint', 'the place once it is done again');
  /* Escape gives a drag up: the card stays, and nothing is dropped once the pointer is let go */
  await drag(
    host,
    await middle(card(host, 'Buy the paint'), 0.2),
    await middle(await cell(host, 'Done', 'Roof')),
    async () => {
      await host.locator('.kb-flying').waitFor();
      await host.keyboard.press('Escape');
      await host.locator('.kb-flying').waitFor({ state: 'detached' });
    },
  );
  await namesAre(to, '.kb-title', 'Buy the paint', 'the place after a drag that was given up');
  await card(host, 'Drag me to Done').click({ position: { x: 20, y: 12 } });
  await card(host, 'Write down').click({ position: { x: 20, y: 12 }, modifiers: ['Shift'] });
  await countIs(host, '.kb-card.on', 2, 'selected items');
  const done = await cell(host, 'Done', 'Roof');
  await drag(host, await middle(card(host, 'Write down'), 0.1), await middle(done));
  await until(async () => (await done.locator('.kb-card').count()) === 2, 'the two did not go together');
});

await test('a column and a swimlane are dragged among the others', async () => {
  const first = await head(host, 'To do').boundingBox();
  await drag(host, await middle(head(host, 'Drying')), { x: first.x + 10, y: first.y + 15 });
  await namesAre(host, '#doc .kb-head .kb-name', 'Drying, To do, Doing, Done', 'the columns');
  const roof = await host.locator('#doc .kb-lane', { hasText: 'Roof' }).boundingBox();
  await drag(host, await middle(host.locator('#doc .kb-lane', { hasText: 'Walls' })), {
    x: roof.x + 50,
    y: roof.y + 3,
  });
  await namesAre(host, '#doc .kb-lane .kb-name', 'Walls, Roof', 'the swimlanes');
});

await test('a double-click in an empty place adds an item there, and the keys move it on', async () => {
  const place = await cell(host, 'To do', 'Roof');
  await place.dblclick();
  await names(host, 'Borrow a ladder');
  await namesAre(place, '.kb-title', 'Borrow a ladder', 'the place');
  await key(host, 'Alt+Shift+ArrowRight');
  await namesAre(await cell(host, 'Doing', 'Roof'), '.kb-title', 'Borrow a ladder', 'the place beside it');
  await key(host, 'ArrowRight');
  await until(async () => /Done|down/.test(await host.locator('#doc .kb-card.on').innerText()), 'no card beside it');
});

await test('a column that is deleted leaves its items to the one beside it', async () => {
  await head(host, 'Doing').click({ button: 'right' });
  await host.locator('body > .menu .mi', { hasText: 'Delete' }).click();
  await namesAre(host, '#doc .kb-head .kb-name', 'Drying, To do, Done', 'the columns');
  await namesAre(await cell(host, 'To do', 'Roof'), '.kb-title', 'Borrow a ladder', 'the column beside it');
});

await test('tags and people are found beside the breadcrumbs, and on a card', async () => {
  await expand(host, 'Documentation');
  await row(host, 'Smarter meter readings').dblclick();
  await card(host, 'Renew the certificates').waitFor();
  await countIs(host, '.kb-cell .kb-card', 14, 'items');
  const field = host.locator('#crumb-side .kb-find input');
  await field.click();
  await host.locator('.kb-marks').waitFor();
  await shot('tags');
  await host.keyboard.type('#up');
  await until(async () => (await host.locator('.kb-mark-row').count()) === 1, 'the list does not narrow');
  await host.keyboard.press('ArrowDown');
  await host.keyboard.press('Enter');
  await countIs(host, '.kb-cell .kb-card', 3, 'items tagged upkeep');
  await host.keyboard.press('Escape');
  await host.keyboard.press('Escape');
  await countIs(host, '.kb-cell .kb-card', 14, 'items once nothing is searched for');
  await card(host, 'Renew the certificates').locator('.kb-who').click();
  await countIs(host, '.kb-cell .kb-card', 4, 'items of Jonas');
  await shot('found');
  await card(host, 'Renew the certificates').locator('.kb-who').click();
  await countIs(host, '.kb-cell .kb-card', 14, 'items once Jonas is not searched for');
});

await test('an item opens with all of its description, whose steps are ticked and whose text is written', async () => {
  const shown = card(host, 'Show today and tomorrow').locator('.kb-text');
  const { height, line } = await shown.evaluate(el => ({
    height: el.clientHeight,
    line: Number.parseFloat(getComputedStyle(el).lineHeight),
  }));
  same(Math.round(height / line), 3, 'lines of the description on the card');
  await card(host, 'Show today and tomorrow').dblclick({ position: { x: 20, y: 12 } });
  const opened = host.locator('.kb-popup .kb-opened');
  await opened.locator('strong', { hasText: 'when is it cheap?' }).waitFor();
  await shot('opened');
  same(await opened.locator('input[type=checkbox]:checked').count(), 1, 'steps that are ticked');
  await opened.locator('input[type=checkbox]').nth(1).click();
  await until(async () => (await opened.locator('input[type=checkbox]:checked').count()) === 2, 'it is not ticked');
  await opened.locator('.kb-reading strong').click();
  await opened.locator('.kb-writing').press('ControlOrMeta+a');
  await host.keyboard.type('Only **this**.');
  await host.keyboard.press('ControlOrMeta+Enter');
  await opened.locator('strong', { hasText: 'this' }).waitFor();
  await until(async () => (await shown.innerText()) === 'Only this.', 'the card shows another text');
  await opened.getByLabel('Tags').fill('portal, night');
  await opened.getByLabel('Tags').press('Enter');
  await card(host, 'Show today and tomorrow').locator('.kb-tag', { hasText: 'night' }).waitFor();
  /* its corner makes it larger, which is no press beside it */
  const popup = host.locator('.kb-popup');
  const was = await popup.boundingBox();
  const corner = { x: was.x + was.width - 4, y: was.y + was.height - 4 };
  await drag(host, corner, { x: corner.x + 60, y: corner.y + 40 });
  await until(async () => (await popup.boundingBox()).width > was.width + 20, 'it is not larger');
  /* Escape leaves what is typed in the description, and closes the popup once nothing is */
  await opened.locator('.kb-reading strong').click();
  await host.keyboard.type('Not this. ');
  await host.keyboard.press('Escape');
  await opened.locator('.kb-writing').waitFor({ state: 'detached' });
  await host.keyboard.press('Escape');
  await popup.waitFor({ state: 'detached' });
  same(await shown.innerText(), 'Only this.', 'the card after a text that was left');
  await key(host, 'Enter');
  await opened.waitFor();
  await host.mouse.click(8, 500);
  await popup.waitFor({ state: 'detached' });
});

await test('the Properties change the item that is selected, and the card follows', async () => {
  const properties = host.locator('.pgrid');
  const description = properties.getByLabel('Description');
  await description.fill('From the **Properties**.');
  await description.press('Tab');
  const shown = card(host, 'Show today and tomorrow').locator('.kb-text');
  await until(async () => (await shown.innerText()) === 'From the Properties.', 'the card shows another text');
  await properties.getByLabel('Assigned to').fill('Mei Tanaka');
  await properties.getByLabel('Assigned to').press('Tab');
  await card(host, 'Show today and tomorrow').getByLabel('Mei Tanaka').waitFor();
});

await test('two people move and write at the same moment, and both see all of it', async () => {
  await card(host, 'Renew the certificates').click({ button: 'right', position: { x: 20, y: 12 } });
  await host.locator('body > .menu .mi', { hasText: 'Collaborate' }).click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  const link = await host.locator('#co-running .co-address').first().inputValue();
  await host.locator('.dlg button[data-x]').click();
  await ana.goto(link);
  await ana.locator('#co-name').fill('Ana');
  await ana.locator('#joinForm button.pri').click();
  await card(ana, 'Renew the certificates').waitFor();
  const [there, here] = [
    await cell(ana, 'Done', 'A price for every hour'),
    await cell(host, 'Ready', 'Readings every 15 minutes'),
  ];
  /* the whole board is in view for both, and scrolled to its beginning */
  for (const page of [host, ana]) {
    await page.locator('#doc .kb-room').evaluate(room => {
      room.scrollTo(0, 0);
    });
  }
  await Promise.all([
    drag(ana, await middle(card(ana, 'Explain a negative price'), 0.15), await middle(there, 0.9)),
    drag(host, await middle(card(host, 'Keep the raw readings'), 0.15), await middle(here, 0.9)),
  ]);
  for (const page of [host, ana]) {
    await (await cell(page, 'Done', 'A price for every hour')).getByText('Explain a negative price').waitFor();
    await (await cell(page, 'Ready', 'Readings every 15 minutes')).getByText('Keep the raw readings').waitFor();
  }
  await host.locator('#doc .kb-card.theirs', { hasText: 'Explain a negative price' }).waitFor();
});

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'kanban board: all passed');
process.exit(failed ? 1 : 0);
