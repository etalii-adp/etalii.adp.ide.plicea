/* Collaborate on a mind map (spec 102, applied to the mind map): a host in the online version and a guest, each in a browser
   context of its own, connected through the tests' signalling relay on the loopback. The guest joins and sees the mind
   map as the host has it; a branch the guest adds and names, a node the host moves and a node the host renames show
   at the other; each sees the other's pointer and marked node; Undo of the guest takes back its own branch and keeps
   the host's work. node test/e2e/mind-map-collaborate.mjs */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, pageDrawn, quiet, row } from './page.mjs';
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
  /* the public relays are not used here; a refused connection to one is no error of the page */
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  return page;
}
/* the texts of the nodes a page draws, in the order they are drawn */
const textsOf = page => page.locator('#doc .km-mind .kn').evaluateAll(list => list.map(node => node.textContent));
/* the texts of the branches of the central topic, in their order: the nodes whose path is r.N */
const branchesOf = page =>
  page.locator('#doc .km-mind .kn').evaluateAll(list =>
    list
      .filter(node => /^r\.\d+$/.test(node.dataset.el))
      .sort((one, other) => Number(one.dataset.el.slice(2)) - Number(other.dataset.el.slice(2)))
      .map(node => node.textContent),
  );
async function until(check, what, within = 5000) {
  const end = Date.now() + within;
  while (!(await check())) {
    if (Date.now() > end) {
      fail(typeof what === 'function' ? await what() : what);
    }
    await new Promise(done => setTimeout(done, 100));
  }
}
/* waits until both pages draw the same nodes */
const alike = (what, pages = [host, ana]) =>
  until(
    async () => {
      const [one, other] = await Promise.all(pages.map(textsOf));
      return JSON.stringify(one) === JSON.stringify(other);
    },
    async () => `${what}: ${(await Promise.all(pages.map(textsOf))).map(texts => texts.join(', ')).join(' | ')}`,
  );
const node = (page, text) => page.locator('#doc .km-mind .kn', { hasText: text }).first();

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
          ?.screenshot({ path: `${process.env.SHOTS}/mind-map-${name.slice(14, 34).replace(/\W/g, '-')}-${who}.png` })
          .catch(() => undefined);
      }
    }
    console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
  }
}

const host = await pageOf({ width: 1440, height: 900 });
let ana;
let link;

await test('mind map: the host starts collaborating from the context menu of the mind map', async () => {
  await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await pageDrawn(host);
  await expand(host, 'Documentation');
  await row(host, 'Platform map').dblclick();
  await host.locator('#doc .km-mind').waitFor();
  await host.locator('#doc .km-mind .kn[data-el="r"]').click({ button: 'right' });
  await host.locator('body > .menu .mi', { hasText: 'Collaborate' }).click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  link = await host.locator('#co-running .co-address').first().inputValue();
  if (!/\/collaborate\/\?collaborate-relay=[^#]+#v1\./.test(link)) {
    fail(`the link is not one of the shared view: ${link}`);
  }
  await host.locator('.dlg button[data-x]').click();
});

await test('mind map: a guest joins within five seconds and sees the mind map as the host has it', async () => {
  ana = await pageOf({ width: 1200, height: 800 });
  await ana.goto(link);
  await ana.locator('#co-name').fill('Ana');
  await ana.locator('#joinForm button.pri').click();
  await ana.locator('#doc .km-mind').waitFor({ timeout: 5000 });
  await alike('the mind map at the guest');
  await until(
    async () => (await host.locator('#co-row').getAttribute('data-count')) === '2',
    'the host does not show two people',
  );
  await until(
    async () => (await ana.locator('#co-row').getAttribute('data-count')) === '2',
    'the guest does not show two people',
  );
});

await test("mind map: the others' pointers and marked nodes show", async () => {
  const [first] = await branchesOf(host);
  await node(host, first).click();
  await until(
    async () => (await ana.locator('#co-others .co-frame').count()) === 1,
    "the guest does not see the host's marked node",
  );
  const topic = await ana.locator('#doc .km-mind .kn[data-el="r"]').boundingBox();
  await ana.mouse.move(topic.x + topic.width / 2, topic.y - 30, { steps: 3 });
  await until(
    async () => (await host.locator('#co-others .co-pointer').count()) === 1,
    "the host does not see the guest's pointer",
  );
  if (process.env.SHOTS) {
    await ana.screenshot({ path: `${process.env.SHOTS}/mind-map-presence-ana.png` });
    await host.screenshot({ path: `${process.env.SHOTS}/mind-map-presence-host.png` });
  }
});

let before;
await test('mind map: a branch the guest adds and names shows at the host', async () => {
  before = await textsOf(host);
  const [first] = await branchesOf(ana);
  await node(ana, first).click();
  await ana.keyboard.press('Insert');
  await ana.locator('#doc .km-edit').fill('From Ana');
  await ana.keyboard.press('Enter');
  await until(async () => (await textsOf(host)).includes('From Ana'), "the guest's branch does not show at the host");
  await alike('after the guest added a branch');
});

await test("mind map: the host's move and rename show at the guest", async () => {
  const branches = await branchesOf(host);
  /* the guest's branch is drawn at the host while its change is still being written there: the keys are for the node
     that is marked once that is over */
  await quiet(host, 20000);
  await node(host, branches[1]).click();
  await host.locator('#doc .km-mind .kn.on', { hasText: branches[1] }).waitFor();
  await host.keyboard.press('Alt+Shift+ArrowUp');
  await until(
    async () => (await branchesOf(ana))[0] === branches[1],
    async () => `the move does not show at the guest: ${(await branchesOf(ana)).join(', ')}`,
  );
  await host.keyboard.press('F2');
  await host.locator('#doc .km-edit').fill('Renamed by the host');
  await host.keyboard.press('Enter');
  await until(
    async () => (await textsOf(ana)).includes('Renamed by the host'),
    'the rename does not show at the guest',
  );
  await alike('after the host moved and renamed');
});

/* the field a page types a name in, once it is open on a node that says what is given */
const fieldOf = page => page.locator('#doc .km-edit');

await test('mind map: a branch the host is naming stays the one it names while the guest takes away one before it', async () => {
  const branches = await branchesOf(host);
  const [first, last] = [branches[0], branches.at(-1)];
  await node(host, last).click();
  await host.keyboard.press('F2');
  await fieldOf(host).fill('Named by the host');
  await node(ana, first).click();
  await ana.keyboard.press('Delete');
  await until(async () => !(await branchesOf(host)).includes(first), "the guest's delete does not show at the host");
  const typed = await fieldOf(host).inputValue();
  if (typed !== 'Named by the host') {
    fail(`the field of the host says ${typed}`);
  }
  await host.keyboard.press('Enter');
  const wanted = JSON.stringify([...branches.slice(1, -1), 'Named by the host']);
  await until(
    async () => JSON.stringify(await branchesOf(ana)) === wanted,
    async () => `the branches are ${(await branchesOf(ana)).join(', ')}, not ${wanted}`,
  );
  /* both as they were, for what follows */
  await host.keyboard.press('ControlOrMeta+z');
  await ana.keyboard.press('ControlOrMeta+z');
  await until(
    async () => JSON.stringify(await branchesOf(host)) === JSON.stringify(branches),
    async () => `Undo leaves ${(await branchesOf(host)).join(', ')}`,
  );
  await alike('after the host named a branch while the guest took one away');
});

await test('mind map: two people who add and name a branch at the same moment each name their own', async () => {
  const branches = await branchesOf(host);
  for (const round of [1, 2, 3]) {
    const names = [`Host ${round}`, `Ana ${round}`];
    await Promise.all(
      [host, ana].map(async (page, i) => {
        await page.locator('#doc .km-mind .kn[data-el="r"]').click();
        await page.keyboard.press('Tab');
        await fieldOf(page).waitFor();
        await page.keyboard.type(names[i], { delay: 60 });
        await page.keyboard.press('Enter');
      }),
    );
    await until(
      async () => {
        const now = await branchesOf(host);
        return names.every(name => now.filter(text => text === name).length === 1) && !now.includes('New branch');
      },
      async () => `round ${round}: the branches are ${(await branchesOf(host)).join(', ')}`,
    );
    await alike(`round ${round} of two branches named at once`);
  }
  const kept = (await branchesOf(host)).filter(text => !/^(Host|Ana) \d$/.test(text));
  if (JSON.stringify(kept) !== JSON.stringify(branches)) {
    fail(`the other branches are ${kept.join(', ')}, ${branches.join(', ')} before`);
  }
  for (const page of [host, ana]) {
    for (let step = 0; step < 6; step++) {
      await page.keyboard.press('ControlOrMeta+z');
      await new Promise(done => setTimeout(done, 150));
    }
  }
  await until(
    async () => JSON.stringify(await branchesOf(host)) === JSON.stringify(branches),
    async () => `Undo leaves ${(await branchesOf(host)).join(', ')}`,
  );
});

await test("mind map: the guest's Undo takes back its own branch and keeps the host's work", async () => {
  /* adding the branch and naming it are two steps, as they are on a mind map that is not shared */
  await node(ana, 'Renamed by the host').click();
  await ana.keyboard.press('ControlOrMeta+z');
  await until(
    async () => !(await textsOf(host)).includes('From Ana') && (await textsOf(host)).includes('New branch'),
    "the guest's first Undo does not take its naming back",
  );
  await ana.keyboard.press('ControlOrMeta+z');
  await until(
    async () => !(await textsOf(host)).includes('New branch'),
    "the guest's second Undo does not take its branch back",
  );
  if (!(await textsOf(host)).includes('Renamed by the host')) {
    fail("the guest's Undo took back the host's rename");
  }
  await alike('after the guest took back its branch');
  if ((await textsOf(host)).length !== before.length) {
    fail(`the host has ${(await textsOf(host)).length} nodes, ${before.length} before`);
  }
});

await test('mind map: stopping ends it for the guest', async () => {
  await host.locator('#doc .km-mind .kn[data-el="r"]').click({ button: 'right' });
  await host.locator('body > .menu .mi', { hasText: 'Collaborating' }).click();
  await host.locator('.dlg button.oth', { hasText: 'Stop collaborating' }).click();
  await until(
    async () => (await ana.locator('#co-step').textContent())?.includes('The host ended the collaboration'),
    'the guest is not told that the collaboration ended',
  );
});

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'mind map collaborate: all passed');
process.exit(failed ? 1 : 0);
