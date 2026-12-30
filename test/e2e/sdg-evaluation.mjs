/* The SDG evaluation in the online version of Plicea, on the example of Atlas: the Ring with a goal opened to its
   targets and a section opened to its passages, the Mapping with what the agent proposed accepted in the Properties and
   for several passages at once, the Document with its marks and notes, the Text of the file, and two people who work on
   one evaluation at the same time (spec 102), through the tests' signalling relay on the loopback.
   node test/e2e/sdg-evaluation.mjs */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, pageDrawn, row } from './page.mjs';
import { serve } from './serve.mjs';
import { startRelay } from '../support/relay.mjs';

const NAME = 'Energy resolution and the SDGs';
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
  const context = await browser.newContext({ viewport: { width: 1700, height: 1300 } });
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
      fail(what);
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
    console.log(`ok    sdg evaluation: ${name}`);
  } catch (e) {
    failed++;
    errors.length = 0;
    console.log(`FAIL  sdg evaluation: ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
    await host.screenshot({ path: `/tmp/sdg-fail-${failed}.png` });
    await ana.screenshot({ path: `/tmp/sdg-fail-${failed}-guest.png` });
  }
}

const view = (page, name) => page.locator(`#dm button[data-dm="${name}"]`).click();
const count = (page, what) => page.locator(`#doc ${what}`).count();
const undo = page => page.keyboard.press('ControlOrMeta+z');
/* a button of the Properties */
const action = (page, says) => page.locator('#place-right-bottom button', { hasText: says }).first();
const proposedCells = page => count(page, '.sdg-cell.proposed[data-el^="v:"]');

const [host, ana] = [await pageOf(), await pageOf()];

await test('the example opens on the Ring: the 17 goals around the sections of the document', async () => {
  await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await pageDrawn(host);
  await expand(host, 'Documentation');
  await row(host, NAME).dblclick();
  await host.locator('#doc .sdg-ring').waitFor();
  same(await count(host, '.sdg-number'), 17, 'the goals');
  await until(async () => (await count(host, '.sdg-card')) > 1, 'no sections in the middle');
  same(await count(host, '.sdg-legend'), 1, 'the legend');
});

await test('a goal opens to its targets, and a section to its passages', async () => {
  const closed = await count(host, '.sdg-label');
  await host.locator('#doc .sdg-number[data-element="g:7"]').click();
  await until(async () => (await count(host, '.sdg-label')) > closed, 'goal 7 shows no more targets');
  same(await count(host, '.sdg-hit[data-el="t:7.2"]'), 1, 'target 7.2');
  /* the ring has turned to its new angles before a card is pressed */
  await host.waitForTimeout(700);
  const sections = await count(host, '.sdg-card');
  await host.locator('#doc .sdg-card').first().dblclick();
  await until(async () => (await count(host, '.sdg-card[data-el^="p:"]')) > 0, 'a section shows no passages');
  same(await host.locator('.sdg-step').count(), 1, 'the steps of the way back');
  await host.locator('#cv-up').click();
  await until(
    async () => (await count(host, '.sdg-card')) === sections,
    `the way back shows ${await count(host, '.sdg-card')} sections, not ${sections}`,
  );
});

await test('Tensions shows how two targets work on each other', async () => {
  await host.locator('#sdg-tensions').click();
  await until(async () => (await count(host, '.sdg-tension')) > 0, 'no tension is drawn');
  await host.locator('#doc .sdg-tension circle').first().click();
  await action(host, 'Accept 1 Proposed').waitFor();
  await host.locator('#sdg-tensions').click();
  await until(async () => (await count(host, '.sdg-tension')) === 0, 'the tensions stay');
});

await test('the Mapping accepts what the agent proposed, one verdict and then those of several passages', async () => {
  await view(host, 'mapping');
  await host.locator('#doc .sdg-map').waitFor();
  await until(async () => (await count(host, '.sdg-row.passage')) > 20, 'the passages are no rows');
  const proposed = await proposedCells(host);
  await host.locator('#doc .sdg-cell.proposed[data-el^="v:"]').first().click();
  await action(host, 'Accept 1 Proposed').click();
  await until(async () => (await proposedCells(host)) === proposed - 1, 'the verdict stays proposed');
  await undo(host);
  await until(async () => (await proposedCells(host)) === proposed, 'undo does not bring the proposal back');
  await host.locator('#doc .sdg-row.passage input').nth(1).click();
  await host.locator('#doc .sdg-row.passage input').nth(2).click();
  await host.locator('#doc .sdg-bulk .btn.pri').click();
  await until(async () => (await proposedCells(host)) < proposed, 'the passages stay proposed');
  await undo(host);
  await until(async () => (await proposedCells(host)) === proposed, 'undo does not bring the proposals back');
});

await test('the Document shows the passages where they stand, and the Text the file', async () => {
  await view(host, 'document');
  await host.locator('#doc .sdg-paper').first().waitFor();
  await until(async () => (await count(host, '.sdg-note')) > 20, 'the margin holds no notes');
  await host.locator('#doc .sdg-note').first().click();
  await host.locator('#place-right-bottom').getByText('Passage', { exact: true }).first().waitFor();
  await view(host, 'text');
  await until(
    async () => (await host.locator('#doc').innerText()).includes('passages:'),
    'the text of the file does not show',
  );
  await view(host, 'mapping');
  await host.locator('#doc .sdg-map').waitFor();
});

await test('a search in the Mapping stays after a passage far down was sought from the Document', async () => {
  await view(host, 'document');
  await host.locator('#doc .sdg-note').last().click();
  await view(host, 'mapping');
  await host.locator('#doc .sdg-map').waitFor();
  await host.waitForTimeout(600);
  const search = host.getByLabel('Search the passages');
  await search.pressSequentially('Less money', { delay: 120 });
  await host.waitForTimeout(800);
  same(await search.inputValue(), 'Less money', 'the search');
  await search.fill('');
  await until(async () => (await count(host, '.sdg-row.passage')) > 10, 'the passages do not come back');
});

await test('two people accept two verdicts at the same moment, and both see all of it', async () => {
  await host.locator('#doc .sdg-row.passage').first().click({ button: 'right' });
  await host.locator('body > .menu .mi', { hasText: 'Collaborate' }).click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  const link = await host.locator('#co-running .co-address').first().inputValue();
  await host.locator('.dlg button[data-x]').click();
  await ana.goto(link);
  await ana.locator('#co-name').fill('Ana');
  await ana.locator('#joinForm button.pri').click();
  /* a guest works in the Ring, the host in the Mapping */
  await ana.locator('#doc .sdg-ring').waitFor({ timeout: 20000 });
  await until(async () => (await count(ana, '.sdg-card')) > 1, 'a guest sees no sections');
  await ana.locator('#doc .sdg-number[data-element="g:7"]').click();
  await ana.locator('#doc .sdg-hit[data-el="t:7.1"]').waitFor();
  await ana.waitForTimeout(800);
  const proposed = await proposedCells(host);
  await Promise.all([
    (async () => {
      await host.locator('#doc .sdg-cell.proposed[data-el^="v:"]').last().click();
      await action(host, 'Accept 1 Proposed').click();
    })(),
    (async () => {
      /* every verdict on a target at once */
      await ana.locator('#doc .sdg-hit[data-el="t:7.1"]').click({ force: true });
      await action(ana, /Accept \d+ Proposed/).click();
    })(),
  ]);
  await until(async () => (await proposedCells(host)) <= proposed - 2, 'not both changes reach the host');
  /* the file says who accepted what */
  await view(host, 'text');
  const text = async () => (await host.locator('#doc').innerText()).replace(/\u00a0/g, ' ');
  await until(async () => (await text()).includes('accepted: Ana'), 'the file does not say what the guest accepted');
  if (!/accepted: "?(?!Ana)\w/.test(await text())) {
    fail('the file does not say what the host accepted');
  }
});

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'sdg evaluation: all passed');
process.exit(failed ? 1 : 0);
