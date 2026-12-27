/* Collaborate on a map view and on GeoJSON data (spec 102, applied to both): a host in the online version and a guest, each in
   a browser context of its own, connected through the tests' signalling relay on the loopback. A right click on the map
   offers Collaborate; the guest joins and sees the map with every feature the host sees, the GeoJSON data of the layers
   among the items it can open; a point the guest draws on the map goes into the data of the layer it marked and shows
   at the host; each sees the other's pointer and what the other selected; the guest's Undo takes its point back. The
   same holds for GeoJSON data opened on its own. node test/e2e/map-collaborate.mjs */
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
/* the tiles are a pixel each, so that no test reaches OpenStreetMap */
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function pageOf(size) {
  const context = await browser.newContext({ viewport: size, reducedMotion: 'reduce' });
  await context.route('https://tile.openstreetmap.org/**', route =>
    route.fulfill({ contentType: 'image/png', body: PIXEL }),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  return page;
}
const toolbox = async page => {
  if (await page.locator('[data-panel="toolbox"]').isHidden()) {
    await page.locator('[data-tw="toolbox"]').click();
  }
  await page.locator('#toolbox').waitFor();
};
async function until(check, what, within = 5000) {
  const end = Date.now() + within;
  while (!(await check())) {
    if (Date.now() > end) {
      fail(typeof what === 'function' ? await what() : what);
    }
    await new Promise(done => setTimeout(done, 100));
  }
}
/* the features a page draws on its map, by what they are called as elements */
const featuresOf = page =>
  page.locator('#doc .gm-map [data-el^="f"]').evaluateAll(list => [...new Set(list.map(one => one.dataset.el))].sort());
const alike = what =>
  until(
    async () => JSON.stringify(await featuresOf(host)) === JSON.stringify(await featuresOf(ana)),
    async () =>
      `${what}: ${(await featuresOf(host)).length} at the host, ${(await featuresOf(ana)).length} at the guest`,
  );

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
          ?.screenshot({ path: `${process.env.SHOTS}/map-${name.slice(5, 30).replace(/\W/g, '-')}-${who}.png` })
          .catch(() => undefined);
      }
    }
    console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
  }
}

/* a guest joins at a link with a name, and waits for the map */
async function join(at, name) {
  const page = await pageOf({ width: 1200, height: 800 });
  await page.goto(at);
  await page.locator('#co-name').fill(name);
  await page.locator('#joinForm button.pri').click();
  await page.locator('#doc .gm-map, #doc #gd-features').first().waitFor({ timeout: 6000 });
  /* GeoJSON data opens as its table at a guest, as it does the first time anywhere: its map is a click away */
  if (await page.locator('#doc #gd-features').isVisible()) {
    await page.locator('#dm [data-dm="map"]').click();
  }
  await page.locator('#doc .gm-map .gm-point').first().waitFor();
  return page;
}
/* starts a collaboration from a right click on the map, and answers its link */
async function start(page) {
  const room = await page.locator('#doc .gm-map').boundingBox();
  await page.mouse.click(room.x + 40, room.y + room.height / 2, { button: 'right' });
  await page.locator('body > .menu .mi', { hasText: 'Collaborate' }).click();
  await page.locator('.dlg button.pri', { hasText: 'Start' }).click();
  const link = await page.locator('#co-running .co-address').first().inputValue();
  if (!/\/collaborate\/\?collaborate-relay=[^#]+#v1\./.test(link)) {
    fail(`the link is not one of the shared view: ${link}`);
  }
  await page.locator('.dlg button[data-x]').click();
  return link;
}
async function stop(page) {
  const room = await page.locator('#doc .gm-map').boundingBox();
  await page.mouse.click(room.x + 40, room.y + room.height / 2, { button: 'right' });
  await page.locator('body > .menu .mi', { hasText: 'Collaborating' }).click();
  await page.locator('.dlg button.oth', { hasText: 'Stop collaborating' }).click();
}

const host = await pageOf({ width: 1440, height: 900 });
let ana;
let link;

await test('maps: the host starts collaborating on a map view from the context menu of its map', async () => {
  await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await host.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await expand(host, 'Data analysis');
  await expand(host, 'Maps');
  await row(host, 'Loaded transformers').dblclick();
  await host.locator('#doc .gm-map .gm-point').first().waitFor();
  link = await start(host);
});

await test('maps: a guest joins and sees the map as the host has it, with the data of its layers among its items', async () => {
  ana = await join(link, 'Ana');
  await alike('the map at the guest');
  await until(
    async () => (await host.locator('#co-row').getAttribute('data-count')) === '2',
    'the host does not show two people',
  );
  /* the data of the layers can be opened, the items above them cannot */
  await ana.locator('[data-panel="explorer"]').waitFor();
  await expand(ana, 'Map data');
  for (const name of ['Loaded transformers', 'Substations']) {
    await row(ana, name)
      .waitFor({ timeout: 3000 })
      .catch(() => fail(`the guest's Explorer has no ${name}`));
  }
});

await test("maps: the others' pointers and what they selected show on the map", async () => {
  await host.locator('#doc .gm-map .gm-point').first().click();
  await until(
    async () => (await ana.locator('#doc .gm-others .co-frame').count()) === 1,
    "the guest does not see the host's marked feature",
  );
  const room = await ana.locator('#doc .gm-map').boundingBox();
  await ana.mouse.move(room.x + room.width / 2, room.y + room.height / 2, { steps: 3 });
  await ana.mouse.move(room.x + room.width / 2 + 30, room.y + room.height / 2 + 20, { steps: 3 });
  await until(
    async () => (await host.locator('#doc .gm-others .co-pointer').count()) === 1,
    "the host does not see the guest's pointer",
  );
});

let had;
await test('maps: a point the guest draws goes into the data of the layer it marked and shows at the host, and its Undo takes it back', async () => {
  had = await featuresOf(host);
  const layer = ana.locator('#doc #gm-layers .gm-layer', { hasText: 'Substations' });
  await layer.locator('.gm-called').click();
  await toolbox(ana);
  await ana.locator('#toolbox [data-way="point"]').click();
  const room = await ana.locator('#doc .gm-map').boundingBox();
  await ana.mouse.click(room.x + 140, room.y + room.height - 140);
  await until(
    async () => (await featuresOf(host)).length === had.length + 1,
    "the guest's point does not show at the host",
  );
  await alike('after the guest drew a point');
  await ana.locator('#toolbox [data-way="select"]').click();
  await ana.keyboard.press('ControlOrMeta+z');
  await until(
    async () => (await featuresOf(host)).length === had.length,
    "the guest's Undo does not take its point back",
  );
  await alike("after the guest's Undo");
});

await test('maps: stopping ends it for the guest', async () => {
  await stop(host);
  await until(
    async () => (await ana.locator('#co-step').textContent())?.includes('The host ended the collaboration'),
    'the guest is not told that the collaboration ended',
  );
  await ana.context().close();
});

await test('maps: GeoJSON data opened on its own is shared, and a point the guest draws shows at the host', async () => {
  await expand(host, 'Map data');
  await row(host, 'Substations').dblclick();
  await host.locator('#dm [data-dm="map"]').click();
  await host.locator('#doc .gm-map .gm-point').first().waitFor();
  link = await start(host);
  ana = await join(link, 'Ben');
  await alike('the data at the guest');
  had = await featuresOf(host);
  await toolbox(ana);
  await ana.locator('#toolbox [data-way="point"]').click();
  const room = await ana.locator('#doc .gm-map').boundingBox();
  await ana.mouse.click(room.x + 140, room.y + room.height - 140);
  await until(
    async () => (await featuresOf(host)).length === had.length + 1,
    "the guest's point does not show at the host",
  );
  await alike('after the guest drew a point');
  await stop(host);
});

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'map collaborate: all passed');
process.exit(failed ? 1 : 0);
