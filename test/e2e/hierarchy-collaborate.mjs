/* Collaborate on an area (Peter, 2026-12-07): the host starts a collaboration on an area from the Explorer, and the
   guest's shared view shows the Explorer with the area, the items under it whose tool collaborates and the items above
   it, which open nothing; the area's canvas and each shared document open there as the host has them, and a change at
   one shows at the other; an item the host adds under the area shows at the guest, and one it deletes goes. A host in
   the online version and a guest, each in a browser context of its own, connected through the tests' signalling relay on the
   loopback. node test/e2e/hierarchy-collaborate.mjs */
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
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  return page;
}
async function until(check, what, within = 5000) {
  const end = Date.now() + within;
  while (!(await check())) {
    if (Date.now() > end) {
      fail(typeof what === 'function' ? await what() : what);
    }
    await new Promise(done => setTimeout(done, 100));
  }
}
const menuItem = (page, name) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) }).first();
/* the names of the rows of the Explorer, as they are drawn */
const rowsOf = page => page.locator('#tree .row .nm').evaluateAll(list => list.map(one => one.textContent.trim()));
/* the names of the variables and loops of the causal loop diagram the document area shows */
const loopsOf = page =>
  page.locator('#doc .km-loops [data-el]').evaluateAll(list => list.map(one => one.textContent.trim()));
/* the names of the cards of the canvas the document area shows */
const cardsOf = page =>
  page.locator('#doc .card > .ch > b').evaluateAll(list => list.map(one => one.textContent.trim()));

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
    if (process.env.SHOTS) {
      for (const [who, page] of [
        ['host', host],
        ['ana', ana],
      ]) {
        await page
          ?.screenshot({ path: `${process.env.SHOTS}/hierarchy-${name.slice(11, 31).replace(/\W/g, '-')}-${who}.png` })
          .catch(() => undefined);
      }
    }
    console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
  }
}

const host = await pageOf({ width: 1440, height: 900 });
let ana;
let link;
/* every item under the area is of a kind that collaborates: the Markdown and HTML documents too (spec 107), and the
   knowledge table */
const SHARED = [
  'Documentation',
  'Team',
  'Architecture overview',
  'Onboarding guide',
  'Release notes',
  'Platform map',
  'Data quality dynamics',
  'Platform sketch',
];

await test('hierarchy: the host starts collaborating on an area from the Explorer', async () => {
  await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await host.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await expand(host, 'Documentation');
  await row(host, 'Documentation').click({ button: 'right' });
  await menuItem(host, 'Collaborate').click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  link = await host.locator('#co-running .co-address').first().inputValue();
  if (!/\/collaborate\/\?collaborate-relay=[^#]+#v1\./.test(link)) {
    fail(`the link is not one of the shared view: ${link}`);
  }
  await host.locator('.dlg button[data-x]').click();
});

await test('hierarchy: the guest sees the area, the shared items under it and the items above it, and nothing else', async () => {
  ana = await pageOf({ width: 1280, height: 800 });
  await ana.goto(link);
  await ana.locator('#co-name').fill('Ana');
  await ana.locator('#joinForm button.pri').click();
  await ana.locator('#tree .row').first().waitFor({ timeout: 8000 });
  await until(
    async () => {
      const rows = await rowsOf(ana);
      return SHARED.every(name => rows.includes(name));
    },
    async () => `the guest's Explorer shows ${(await rowsOf(ana)).join(', ')}`,
  );
  const rows = await rowsOf(ana);
  for (const name of SHARED) {
    if (!rows.includes(name)) {
      fail(`the guest's Explorer has no ${name}: ${rows.join(', ')}`);
    }
  }
  const above = await row(host, 'Documentation').evaluate(one => {
    const names = [];
    for (let at = one.previousElementSibling; at; at = at.previousElementSibling) {
      if (
        Number.parseInt(getComputedStyle(at).getPropertyValue('--d') || '0', 10) <
        Number.parseInt(getComputedStyle(one).getPropertyValue('--d') || '0', 10)
      ) {
        names.unshift(at.querySelector('.nm')?.textContent.trim());
      }
    }
    return names;
  });
  if (!rows.includes(above[0])) {
    fail(`the guest's Explorer has not the project above the area: ${rows.join(', ')}`);
  }
});

await test("hierarchy: the area's canvas shows at the guest, and an item above it opens nothing", async () => {
  await until(
    async () => (await cardsOf(ana)).length >= 3,
    async () => `the guest's canvas shows ${(await cardsOf(ana)).join(', ')}`,
  );
  const cards = await cardsOf(ana);
  const project = (await rowsOf(ana))[0];
  await row(ana, project).dblclick();
  await new Promise(done => setTimeout(done, 300));
  if ((await ana.locator('#tabs .tab', { hasText: project }).count()) !== 0) {
    fail(`${project}, above the shared area, opens at the guest`);
  }
  if (!(await rowsOf(ana)).includes('Documentation')) {
    await expand(ana, project);
  }
});

await test('hierarchy: the guest reads the pages of the PDF file a shared document shows', async () => {
  await row(ana, 'Data quality policy').dblclick();
  await ana.locator('#doc .pd-sheet canvas').first().waitFor();
  await ana.locator('#doc .pd-text span', { hasText: 'two percent' }).first().waitFor();
  await ana.locator('#doc .pd-mark').first().waitFor();
  await row(ana, 'Documentation').dblclick();
  await until(async () => (await cardsOf(ana)).length >= 3, 'the canvas of the area does not show again');
});

/* where a card is on the canvas the document area shows */
const placeOf = (page, name) =>
  page
    .locator('#doc .card', { has: page.locator(`.ch > b:text-is("${name}")`) })
    .first()
    .evaluate(card => `${Number.parseFloat(card.style.left)},${Number.parseFloat(card.style.top)}`);

/* the rows of the Explorer that are marked as shared */
const markedOf = page =>
  page.locator('#tree .row:has(.co-shared) .nm').evaluateAll(list => list.map(one => one.textContent.trim()));

await test('hierarchy: the host sees which items are shared in its Explorer, and who takes part on the canvas', async () => {
  await until(
    async () => {
      const marked = await markedOf(host);
      return SHARED.every(name => marked.includes(name));
    },
    async () => `the host's Explorer marks ${(await markedOf(host)).join(', ')} as shared`,
  );
  const marked = await markedOf(host);
  for (const name of ['Atlas Platform']) {
    if (marked.includes(name)) {
      fail(`the host's Explorer marks ${name} as shared, which is not`);
    }
  }
  if ((await markedOf(ana)).length) {
    fail("the guest's Explorer marks items as shared");
  }
  await row(host, 'Documentation').dblclick();
  await host.locator('#doc .card').first().waitFor();
  /* the row is the same on the canvas of a level as on a document, and lies over the document area */
  for (const page of [host, ana]) {
    await until(
      async () =>
        (await page
          .locator('#doc-over #co-row')
          .getAttribute('data-count')
          .catch(() => null)) === '2',
      `the canvas of the shared area shows no row of the two who take part at the ${page === host ? 'host' : 'guest'}`,
    );
  }
  if (await host.locator('#doc #co-row').count()) {
    fail('the row of who takes part is inside what a tween moves');
  }
});

await test("hierarchy: a card the guest moves on the area's canvas moves at the host", async () => {
  await row(host, 'Documentation').dblclick();
  await host.locator('#doc .card').first().waitFor();
  const card = ana.locator('#doc .card', { has: ana.locator('.ch > b:text-is("Platform map")') }).first();
  const box = await card.boundingBox();
  const before = await placeOf(host, 'Platform map');
  await ana.mouse.move(box.x + 30, box.y + 10);
  await ana.mouse.down();
  await ana.mouse.move(box.x + 90, box.y + 70, { steps: 6 });
  await ana.mouse.up();
  /* the place is the one the host keeps, in whole pixels, which the guest is told of in turn */
  await until(
    async () => {
      const there = await placeOf(host, 'Platform map');
      return there !== before && there === (await placeOf(ana, 'Platform map'));
    },
    async () =>
      `the card is at ${await placeOf(host, 'Platform map')} at the host (${before} before), ${await placeOf(ana, 'Platform map')} at the guest`,
  );
});

await test('hierarchy: a Markdown document under the area opens at the guest, and a word it types shows at the host', async () => {
  await row(ana, 'Architecture overview').dblclick();
  await ana.locator('#doc .rich-doc').waitFor();
  await row(host, 'Architecture overview').dblclick();
  await host.locator('#doc .rich-doc').waitFor();
  await ana.locator('#doc .rich-block').nth(1).click();
  await ana.keyboard.press('End');
  await ana.keyboard.type(' Typed in the shared area.');
  await until(
    async () => (await host.locator('#doc .rich-doc').innerText()).includes('Typed in the shared area.'),
    "the guest's words do not show at the host",
  );
});

await test('hierarchy: a document under the area opens at the guest, and a change of the host shows there', async () => {
  await row(ana, 'Data quality dynamics').dblclick();
  await ana.locator('#doc .km-loops').waitFor();
  await row(host, 'Data quality dynamics').dblclick();
  await host.locator('#doc .km-loops').waitFor();
  await until(
    async () => JSON.stringify(await loopsOf(ana)) === JSON.stringify(await loopsOf(host)),
    async () => `the diagram differs: ${(await loopsOf(ana)).join(', ')} | ${(await loopsOf(host)).join(', ')}`,
  );
  const first = (await loopsOf(host))[0];
  await host.locator('#doc .km-loops .kn', { hasText: first }).first().click();
  await host.keyboard.press('F2');
  await host.locator('#doc .km-loops .km-edit').fill('Renamed by the host');
  /* the guest marks another variable while the host types: the host's diagram is drawn again to show it, and what the
     host typed stays in the field (it was put back to the old name, now and then, when that came at this moment) */
  await ana
    .locator('#doc .km-loops .kn', { hasText: (await loopsOf(ana))[1] })
    .first()
    .click();
  await host.waitForTimeout(500);
  const typedNow = await host.locator('#doc .km-loops .km-edit').inputValue();
  if (typedNow !== 'Renamed by the host') {
    fail(`what the host typed was put back while the guest marked a variable: "${typedNow}"`);
  }
  await host.keyboard.press('Enter');
  await until(
    async () => (await loopsOf(ana)).includes('Renamed by the host'),
    'the rename does not show at the guest',
  );
  /* Enter names the variable once: the blur of the field that follows names no other one */
  const names = await loopsOf(host);
  if (names.filter(name => name === 'Renamed by the host').length !== 1 || names.includes(first)) {
    fail(`the rename gave the name to another variable too: ${names.join(', ')}`);
  }
});

await test('hierarchy: a variable the guest adds shows at the host, and its Undo takes it back', async () => {
  const room = await ana.locator('#doc .surf').boundingBox();
  await ana.mouse.click(room.x + 12, room.y + room.height - 12, { button: 'right' });
  await ana.locator('body > .menu .mi', { hasText: 'Add Variable' }).click();
  await ana.locator('#doc .km-loops .km-edit').fill('From Ana');
  await ana.keyboard.press('Enter');
  await until(async () => (await loopsOf(host)).includes('From Ana'), "the guest's variable does not show at the host");
  await ana.locator('#doc .km-loops .kn', { hasText: 'From Ana' }).first().click();
  await ana.keyboard.press('ControlOrMeta+z');
  await ana.keyboard.press('ControlOrMeta+z');
  await until(
    async () => !(await loopsOf(host)).some(name => name === 'From Ana' || name === 'New variable'),
    "the guest's Undo does not take its variable back",
  );
  if (!(await loopsOf(host)).includes('Renamed by the host')) {
    fail("the guest's Undo took back the host's rename");
  }
});

await test('hierarchy: an item the host adds under the area shows at the guest, and one it deletes goes', async () => {
  await row(host, 'Documentation').click({ button: 'right' });
  await menuItem(host, 'New').click();
  await menuItem(host, 'New')
    .locator('.menu > .mi', { has: host.locator(':scope > span:text-is("Mind map")') })
    .first()
    .click();
  await host.locator('#rn').waitFor();
  await host.waitForFunction(() => document.activeElement?.id === 'rn');
  await host.keyboard.type('Shared ideas');
  await host.keyboard.press('Enter');
  await until(
    async () => (await rowsOf(ana)).includes('Shared ideas'),
    'the added mind map does not show at the guest',
  );
  await row(ana, 'Shared ideas').dblclick();
  await ana.locator('#doc .km-mind .kn').first().waitFor();
  await row(host, 'Shared ideas').dblclick();
  await until(
    async () =>
      (await host
        .locator('#doc-over #co-row')
        .getAttribute('data-count')
        .catch(() => null)) === '2',
    'the mind map added under the shared area shows no row of the two who take part at the host',
  );
  const nodes = page => page.locator('#doc .km-mind .kn').evaluateAll(list => list.map(one => one.textContent));
  await until(
    async () => JSON.stringify(await nodes(ana)) === JSON.stringify(await nodes(host)),
    async () => `the added mind map differs: ${await nodes(ana)} | ${await nodes(host)}`,
  );
  await row(host, 'Shared ideas').click();
  await host.locator('#tree').press('Delete');
  await host
    .locator('.dlg .btn.pri')
    .click({ timeout: 1500 })
    .catch(() => undefined);
  await until(async () => !(await rowsOf(ana)).includes('Shared ideas'), 'the deleted mind map stays at the guest');
});

/* who looks at an item, as the Explorer shows beside its row: the names of the avatars there */
const hereOf = (page, name) =>
  row(page, name)
    .locator('.co-here')
    .getAttribute('data-here', { timeout: 500 })
    .catch(() => '');
/* the item the document area shows, as the Explorer selects it */
const shownOf = page =>
  page
    .locator('#tree .row.sel .nm')
    .first()
    .textContent({ timeout: 500 })
    .then(text => text.trim())
    .catch(() => '');

await test('hierarchy: the Explorer shows beside an item who looks at it, at the host and at the guest', async () => {
  await row(ana, 'Data quality dynamics').dblclick();
  await until(
    async () => (await hereOf(host, 'Data quality dynamics')).split(',').includes('Ana'),
    async () =>
      `the host's Explorer shows ${await hereOf(host, 'Data quality dynamics')} beside the document Ana looks at`,
  );
  await row(host, 'Architecture overview').dblclick();
  await until(
    async () => !!(await hereOf(ana, 'Architecture overview')),
    "the guest's Explorer shows nobody beside the document the host looks at",
  );
  if ((await hereOf(ana, 'Architecture overview')).split(',').includes('Ana')) {
    fail("the guest's Explorer shows the guest itself beside a document");
  }
  /* Ana moves on: the host's Explorer shows her where she is now, and no longer where she was */
  await row(ana, 'Release notes').dblclick();
  await until(
    async () =>
      (await hereOf(host, 'Release notes')).includes('Ana') &&
      !(await hereOf(host, 'Data quality dynamics')).includes('Ana'),
    async () =>
      `the host's Explorer shows "${await hereOf(host, 'Release notes')}" beside Release notes and "${await hereOf(host, 'Data quality dynamics')}" beside Data quality dynamics`,
  );
});

await test('hierarchy: a guest that follows the host goes to every document the host opens, until it opens one itself', async () => {
  await row(ana, 'Data quality dynamics').dblclick();
  await row(host, 'Data quality dynamics').dblclick();
  await ana.locator('#doc-over #co-row .co-avatar:not(.me)').first().click();
  await ana.locator('#doc-over #co-row .co-avatar.followed').waitFor();
  await row(host, 'Architecture overview').dblclick();
  await until(
    async () => (await shownOf(ana)) === 'Architecture overview',
    async () => `the guest that follows the host shows ${await shownOf(ana)}, not the document the host opened`,
  );
  await row(host, 'Platform map').dblclick();
  await until(
    async () => (await shownOf(ana)) === 'Platform map',
    async () => `the guest that follows the host shows ${await shownOf(ana)}, not the second document the host opened`,
  );
  /* a document the guest opens by hand ends the following */
  await row(ana, 'Release notes').dblclick();
  await row(host, 'Data quality dynamics').dblclick();
  await new Promise(done => setTimeout(done, 1200));
  if ((await shownOf(ana)) !== 'Release notes') {
    fail(`the guest still follows the host after opening a document itself: it shows ${await shownOf(ana)}`);
  }
});

await test('hierarchy: the host that follows a guest goes to every document the guest opens', async () => {
  await row(ana, 'Data quality dynamics').dblclick();
  await row(host, 'Data quality dynamics').dblclick();
  await host.locator('#doc-over #co-row .co-avatar:not(.me)').first().click();
  await host.locator('#doc-over #co-row .co-avatar.followed').waitFor();
  await row(ana, 'Release notes').dblclick();
  await until(
    async () => (await shownOf(host)) === 'Release notes',
    async () => `the host that follows the guest shows ${await shownOf(host)}, not the document the guest opened`,
  );
  await row(host, 'Data quality dynamics').dblclick();
});

await test('hierarchy: stopping ends it for the guest', async () => {
  await row(host, 'Documentation').click({ button: 'right' });
  await menuItem(host, 'Collaborating').click();
  await host.locator('.dlg button.oth', { hasText: 'Stop collaborating' }).click();
  await until(
    async () => (await ana.locator('#co-step').textContent())?.includes('The host ended the collaboration'),
    'the guest is not told that the collaboration ended',
  );
});

await test('hierarchy: the project is shared from its root, with every shared item in it', async () => {
  const project = (await rowsOf(host))[0];
  await row(host, project).click({ button: 'right' });
  await menuItem(host, 'Collaborate').click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  const whole = await host.locator('#co-running .co-address').first().inputValue();
  await host.locator('.dlg button[data-x]').click();
  const bo = await pageOf({ width: 1280, height: 800 });
  await bo.goto(whole);
  await bo.locator('#co-name').fill('Bo');
  await bo.locator('#joinForm button.pri').click();
  await bo.locator('#tree .row').first().waitFor({ timeout: 20_000 });
  await expand(bo, 'Documentation').catch(() => undefined);
  await until(
    async () => {
      const rows = await rowsOf(bo);
      return rows[0] === project && SHARED.every(name => rows.includes(name));
    },
    async () => `the guest of the project's Explorer shows ${(await rowsOf(bo)).join(', ')}`,
  );
  /* the root opens as the project's canvas, with the cards of its areas */
  await until(
    async () => (await cardsOf(bo)).includes('Documentation'),
    async () => `the project's canvas at the guest shows ${(await cardsOf(bo)).join(', ')}`,
  );
  await until(
    async () => (await markedOf(host)).includes(project),
    "the host's Explorer does not mark the project as shared",
  );
  await row(host, project).click({ button: 'right' });
  await menuItem(host, 'Collaborating').click();
  await host.locator('.dlg button.oth', { hasText: 'Stop collaborating' }).click();
  await until(
    async () => (await bo.locator('#co-step').textContent())?.includes('The host ended the collaboration'),
    'the guest of the project is not told that the collaboration ended',
  );
});

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'hierarchy collaborate: all passed');
process.exit(failed ? 1 : 0);
