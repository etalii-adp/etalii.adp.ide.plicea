/* The Calendar in the online version of Plicea, on the example of Atlas: the views of a day, a week, a month and a
   year, an entry that is dragged to another day and made longer, one time of an entry that recurs, what is named,
   coloured and dated in the Properties, the search, and the day a week starts on; and two people work on one calendar
   at the same time (spec 102), through the tests' signalling relay on the loopback. The clock of the browser stands
   still at a day of the example, so that the test sees the same days whenever it runs.
   node test/e2e/calendar.mjs */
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
  const context = await browser.newContext({ viewport: { width: 1600, height: 1400 }, timezoneId: 'Europe/Amsterdam' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  /* a day of the example, on which the page runs on from noon: only what day it is, is another */
  await page.clock.install({ time: new Date('2027-01-13T12:00:00+01:00') });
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
    console.log(`ok    calendar: ${name}`);
  } catch (e) {
    failed++;
    errors.length = 0;
    console.log(`FAIL  calendar: ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
    await host.screenshot({ path: `/tmp/cal-fail-${failed}.png` });
  }
}

/* a day as the page counts it, from its date */
const dayOf = date => Date.parse(`${date}T00:00:00Z`) / 86_400_000;
const show = (page, view) => page.locator(`#doc [data-view="${view}"]`).click();
const says = page => page.locator('#doc [data-says]').innerText();
/* what has a title on a day, wherever its bar begins */
const on = (page, title, date) => page.locator(`#doc .cal-entry[data-of="${dayOf(date)}"]`, { hasText: title }).first();
const there = async (page, title, date, what) => {
  await until(async () => (await on(page, title, date).count()) > 0, `${what}: no ${title} on ${date}`);
};
const middle = async locator => {
  const box = await locator.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const dayBox = (page, date) => page.locator(`#doc .cal-day[data-day="${dayOf(date)}"]`).first();
async function drag(page, from, to) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
}
const undo = page => page.keyboard.press('ControlOrMeta+z');
const redo = page => page.keyboard.press('ControlOrMeta+Shift+z');
/* the field of a row of the Properties */
const field = (page, label) => page.locator(`[data-f="${label}"]`).first();

const [host, ana] = [await pageOf(), await pageOf()];

await test('the example opens on the month it is, with what lasts and what recurs', async () => {
  await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await pageDrawn(host);
  await expand(host, 'Documentation');
  await row(host, 'Operations calendar').dblclick();
  await host.locator('#doc .cal-month').waitFor();
  same(await says(host), 'January 2027', 'the month');
  same(await host.locator('#doc .cal-names span').first().innerText(), 'Mon', 'the first day of the week');
  await there(host, 'Security audit', '2027-01-18', 'the month');
  await there(host, 'Data quality review', '2027-01-12', 'the month');
  await there(host, 'Substation inspection', '2027-01-29', 'the month');
});

await test('the views show a week, a day and a year, and go on and back', async () => {
  await show(host, 'week');
  same(await says(host), '11 to 17 January 2027', 'the week');
  same(await host.locator('#doc .cal-column').count(), 7, 'days of a week');
  /* two that overlap stand beside each other */
  const [one, other] = [
    await on(host, 'Data quality review', '2027-01-12').boundingBox(),
    await on(host, 'Load forecast', '2027-01-12').boundingBox(),
  ];
  same(one.x + one.width <= other.x + 1, true, 'what overlaps stands beside each other');
  await host.locator('#doc .cal-on').click();
  same(await says(host), '18 to 24 January 2027', 'the next week');
  await host.locator('#doc .cal-today').click();
  await show(host, 'day');
  same(await says(host), 'Wed 13 January 2027', 'the day');
  await show(host, 'year');
  same(await says(host), '2027', 'the year');
  same(await host.locator('#doc .cal-small').count(), 12, 'months of a year');
  await host.locator('#doc .cal-small-name', { hasText: 'February' }).click();
  same(await says(host), 'February 2027', 'the month a year opens');
  await there(host, 'Release 1.0', '2027-02-16', 'February');
  await host.locator('#doc .cal-today').click();
});

await test('an entry is dragged to another day, and undo and redo take that back and do it again', async () => {
  const from = await middle(on(host, 'Security audit', '2027-01-18'));
  const column = async date => (await middle(dayBox(host, date))).x;
  const start = { x: await column('2027-01-18'), y: from.y };
  await drag(host, start, { x: await column('2027-01-19'), y: from.y });
  await there(host, 'Security audit', '2027-01-19', 'after a drag');
  await undo(host);
  await there(host, 'Security audit', '2027-01-18', 'after undo');
  await redo(host);
  await there(host, 'Security audit', '2027-01-19', 'after redo');
  await undo(host);
  await there(host, 'Security audit', '2027-01-18', 'after undo');
});

await test('one time of an entry that recurs is changed alone, or with every other', async () => {
  const to = async date => ({ x: (await middle(dayBox(host, date))).x, y: (await middle(dayBox(host, date))).y });
  await drag(host, await middle(on(host, 'Substation inspection', '2027-01-29')), await to('2027-01-28'));
  await host.getByText('Change This One', { exact: true }).click();
  await there(host, 'Substation inspection', '2027-01-28', 'the one');
  same(await on(host, 'Substation inspection', '2027-01-29').count(), 0, 'the one it was');
  await host.locator('#doc .cal-on').click();
  await there(host, 'Substation inspection', '2027-02-26', 'the others');
  await host.locator('#doc .cal-back').click();
  await undo(host);
  await there(host, 'Substation inspection', '2027-01-29', 'after undo');
});

await test('a double click adds an entry, which is named, coloured, dated and made to recur in the Properties', async () => {
  /* beside the number of the day, where no entry is */
  const box = await dayBox(host, '2027-01-23').boundingBox();
  await host.mouse.dblclick(box.x + box.width - 20, box.y + 10);
  await host.locator('#doc .cal-edit').waitFor();
  await host.keyboard.press('ControlOrMeta+a');
  await host.keyboard.type('Open house');
  await host.keyboard.press('Enter');
  await there(host, 'Open house', '2027-01-23', 'a new entry');
  await on(host, 'Open house', '2027-01-23').click();
  await until(async () => (await field(host, 'Title').inputValue()) === 'Open house', 'the Properties show another');
  /* the date is typed a digit at a time, of which a year that is half typed changes nothing */
  await field(host, 'Start').click({ position: { x: 10, y: 12 } });
  await host.keyboard.type('01242027');
  await there(host, 'Open house', '2027-01-24', 'a date that is typed');
  await field(host, 'Entire day').click();
  await until(async () => (await field(host, 'Start').getAttribute('type')) === 'datetime-local', 'it has no times');
  await field(host, 'Tags').fill('public, people');
  await field(host, 'Tags').press('Enter');
  await field(host, 'Colour').locator('[data-sw="red"]').click();
  await until(
    async () => (await on(host, 'Open house', '2027-01-24').getAttribute('style'))?.includes('--red'),
    'its colour does not change',
  );
  await field(host, 'Repeats').selectOption({ label: 'Every week' });
  await there(host, 'Open house', '2027-01-31', 'a week after it');
  await field(host, 'Repeats').selectOption({ label: 'Does not repeat' });
  await until(async () => (await on(host, 'Open house', '2027-01-31').count()) === 0, 'it still recurs');
});

await test('a week shows an entry by its hours, where a drag moves it and its end makes it longer', async () => {
  await show(host, 'week');
  await host.locator('#doc .cal-on').click();
  await there(host, 'Open house', '2027-01-24', 'the week');
  const block = on(host, 'Open house', '2027-01-24');
  await block.scrollIntoViewIfNeeded();
  const time = async () => /\d\d:\d\d to \d\d:\d\d/.exec(await block.getAttribute('title'))?.[0];
  same(await time(), '09:00 to 10:00', 'its time');
  let at = await middle(block);
  await drag(host, at, { x: at.x, y: at.y + 46 });
  await until(
    async () => (await time()) === '10:00 to 11:00',
    async () => `a drag makes it ${await time()}`,
  );
  const box = await block.boundingBox();
  at = { x: box.x + box.width / 2, y: box.y + box.height - 2 };
  await drag(host, at, { x: at.x, y: at.y + 46 });
  await until(
    async () => (await time()) === '10:00 to 12:00',
    async () => `its end makes it ${await time()}`,
  );
  await show(host, 'month');
});

await test('a search filters the entries, says when they are, and goes there', async () => {
  const search = host.locator('#doc .cal-bar input');
  await search.fill('release');
  await until(async () => (await host.locator('#doc .cal-entry').count()) === 0, 'what is not searched for shows');
  same(await host.locator('#doc .cal-hit').count(), 1, 'what was found');
  await host.locator('#doc .cal-hit').click();
  same(await says(host), 'February 2027', 'where it goes');
  await there(host, 'Release 1.0', '2027-02-16', 'what was found');
  await search.fill('#people');
  await until(
    async () => (await host.locator('#doc .cal-hit').innerText()).includes('Open house'),
    'a tag finds nothing',
  );
  await search.fill('');
  await host.locator('#doc .cal-found').waitFor({ state: 'detached' });
});

await test('Delete takes an entry away, and the text holds what was made', async () => {
  await host.locator('#doc .cal-today').click();
  await on(host, 'Security audit', '2027-01-18').click();
  await host.locator('#doc .cal-entry.on', { hasText: 'Security audit' }).first().waitFor();
  await host.keyboard.press('Delete');
  await until(async () => (await on(host, 'Security audit', '2027-01-18').count()) === 0, 'it is still there');
  await undo(host);
  await there(host, 'Security audit', '2027-01-18', 'after undo');
  await host.getByRole('button', { name: 'Text', exact: true }).click();
  await until(
    async () => (await host.locator('#doc').innerText()).includes('## Stand-up'),
    'the text of the calendar does not show',
  );
  await host.getByRole('button', { name: 'Designer', exact: true }).click();
  await host.locator('#doc .cal-month').waitFor();
});

await test('a setting has the week start on Sunday', async () => {
  await host.keyboard.press('Control+Alt+s');
  await host.locator('.st-page[data-page="Tools"]').click();
  await host.locator('[aria-label="Open the settings of Calendar"]').click();
  await host.locator('[id="st-toolSettings.knowledge-calendar.weekStart"]').selectOption('sunday');
  await host.locator('.dlg button.pri', { hasText: 'OK' }).click();
  await host.locator('#settings').waitFor({ state: 'detached' });
  await until(
    async () => (await host.locator('#doc .cal-names span').first().innerText()) === 'Sun',
    'the week does not start on Sunday',
  );
});

await test('two people work on two entries at the same moment, and both see all of it', async () => {
  await on(host, 'Security audit', '2027-01-18').click({ button: 'right' });
  await host.locator('body > .menu .mi', { hasText: 'Collaborate' }).click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  const link = await host.locator('#co-running .co-address').first().inputValue();
  await host.locator('.dlg button[data-x]').click();
  await ana.goto(link);
  await ana.locator('#co-name').fill('Ana');
  await ana.locator('#joinForm button.pri').click();
  await there(ana, 'Security audit', '2027-01-18', 'what a guest sees');
  const rename = async (page, was, date, name) => {
    await on(page, was, date).click();
    await page.locator('#doc .cal-entry.on', { hasText: was }).first().waitFor();
    await page.keyboard.press('F2');
    await page.locator('#doc .cal-edit').waitFor();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(name, { delay: 40 });
    await page.keyboard.press('Enter');
  };
  await Promise.all([
    rename(host, 'Security audit', '2027-01-18', 'Audit week'),
    rename(ana, 'Open house', '2027-01-24', 'Open day'),
  ]);
  for (const page of [host, ana]) {
    await there(page, 'Audit week', '2027-01-18', 'what the host named');
    await there(page, 'Open day', '2027-01-24', 'what the guest named');
  }
  await until(
    async () => (await host.locator('#doc .cal-entry.theirs').count()) > 0,
    'what a guest selects does not show',
  );
});

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'calendar: all passed');
process.exit(failed ? 1 : 0);
