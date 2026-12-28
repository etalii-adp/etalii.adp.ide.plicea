/* What a diagram whose elements stand where a person places them does beside that, in the Wardley map, the technology
   radar and the hype cycle graph (kit/diagram.ts, kit/controls/named-elements.ts): the menu of an element and of the
   diagram, a name typed in its place by a double click and by F2, and what the others who share it do (spec 102): the
   marked element, the pointer and the rename of each show at the other. A host in the online version and a guest, each
   in a browser context of its own, connected through the tests' signalling relay on the loopback. It needs dist/ (npm
   run build). node test/e2e/placed-diagrams-collaborate.mjs, with ONLY=<words> for the diagrams of some names */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, pageDrawn, row } from './page.mjs';
import { serve } from './serve.mjs';
import { startRelay } from '../support/relay.mjs';

/* each diagram: the folder and the item it is in, the plane it is drawn on, and what of an element is pressed */
const DIAGRAMS = [
  { name: 'Wardley map', folder: 'Decide', item: 'Charging value chain', plane: '.km-wardley', element: '0' },
  { name: 'technology radar', folder: 'Explore', item: 'Global technology radar', plane: '.km-hype', element: '0' },
  { name: 'hype cycle graph', folder: 'Explore', item: 'Technology hype cycle', plane: '.km-graph', element: 't.0' },
];

const relay = await startRelay();
const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
let failed = 0;

async function until(holds, what) {
  const end = Date.now() + 10000;
  while (!(await holds())) {
    if (Date.now() > end) {
      throw new Error(what);
    }
    await new Promise(done => setTimeout(done, 50));
  }
}
/* a copy of the knowledge management example, which the wizard makes, open in the IDE with the tests' relay */
async function openCharging(page) {
  await page.goto(`${site.url}projects/index.html?backend=browser`);
  await pageDrawn(page);
  await page.locator('#pj-new').click();
  await page.waitForURL(/\/wizard\//);
  await pageDrawn(page);
  await page.locator('[data-example="knowledge"]').dblclick();
  await page.locator('.wz [data-next]').click();
  await page.locator('.wz [data-next]').click();
  await page.waitForURL(/ide/);
  await pageDrawn(page);
  const at = new URL(page.url());
  at.searchParams.set('collaborate-relay', relay.url);
  await page.goto(at.href);
  await pageDrawn(page);
  await expand(page, (await page.locator('#tree .row .nm').first().innerText()).trim());
}
const menuOf = page => page.locator('body > .menu');

async function test({ name, folder, item, plane, element }) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) {
    return;
  }
  const errors = [];
  const contexts = [];
  const pageOf = async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    contexts.push(context);
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
    return page;
  };
  const host = await pageOf();
  const guest = await pageOf();
  const drawn = page => page.locator(`#doc ${plane}`);
  const one = page => drawn(page).locator(`[data-el="${element}"]`);
  const says = (page, text) => async () => (await drawn(page).textContent()).includes(text);
  try {
    await openCharging(host);
    await expand(host, folder);
    await row(host, item).dblclick();
    await one(host).waitFor();

    /* a double click types the name in its place, and Escape leaves it as it was */
    await one(host).dblclick();
    await drawn(host).locator('input').fill('Never kept');
    await host.keyboard.press('Escape');
    await drawn(host).locator('input').waitFor({ state: 'detached' });
    if (await says(host, 'Never kept')()) {
      throw new Error('Escape keeps the name that was typed');
    }

    /* the menu of an element, and Collaborate in it */
    await one(host).click({ button: 'right' });
    const entries = await menuOf(host).innerText();
    for (const entry of ['Rename', 'Delete', 'Link', 'Collaborate']) {
      if (!entries.includes(entry)) {
        throw new Error(`the menu of an element has no ${entry}: ${entries}`);
      }
    }
    await menuOf(host).locator('.mi', { hasText: 'Collaborate' }).click();
    await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
    const link = await host.locator('#co-running .co-address').first().inputValue();
    await host.locator('.dlg button[data-x]').click();
    await guest.goto(link);
    await guest.locator('#co-name').fill('Ana');
    await guest.locator('#joinForm button.pri').click();
    await one(guest).waitFor();
    await until(
      async () => (await host.locator('#co-row').getAttribute('data-count')) === '2',
      'the host does not show two people',
    );

    /* what the host marks and where its pointer is show at the guest */
    await one(host).click();
    await until(
      async () => (await guest.locator('#co-others .co-frame').count()) === 1,
      "the guest does not see the host's marked element",
    );
    await until(
      async () => (await guest.locator('#co-others .co-pointer').count()) === 1,
      "the guest does not see the host's pointer",
    );

    /* the guest renames by F2, which the host sees, and Delete of the host takes the element away at the guest */
    await one(guest).click();
    await guest.keyboard.press('F2');
    await drawn(guest).locator('input').fill('Named by Ana');
    await guest.keyboard.press('Enter');
    await until(says(host, 'Named by Ana'), 'the rename of the guest does not show at the host');
    await one(host).click();
    await host.keyboard.press('Delete');
    await until(async () => !(await says(guest, 'Named by Ana')()), 'what the host deletes stays at the guest');

    /* beside every element the menu is the diagram's */
    const room = await host.locator('#doc .surf').boundingBox();
    await host.mouse.click(room.x + 12, room.y + room.height - 12, { button: 'right' });
    if (!(await menuOf(host).innerText()).includes('Collaborating')) {
      throw new Error('the menu beside the diagram does not say that it is shared');
    }
    if (errors.length) {
      throw new Error(errors.join('; '));
    }
    console.log(`ok    ${name}`);
  } catch (error) {
    failed++;
    if (process.env.SHOTS) {
      await host.screenshot({ path: `${process.env.SHOTS}/placed-${name.replaceAll(' ', '-')}.png` });
      await guest.screenshot({ path: `${process.env.SHOTS}/placed-${name.replaceAll(' ', '-')}-guest.png` });
    }
    console.log(`FAIL  ${name}\n      ${String(error.message).split('\n').slice(0, 6).join('\n      ')}`);
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
}

for (const diagram of DIAGRAMS) {
  await test(diagram);
}
await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'placed diagrams collaborate: all passed');
process.exit(failed ? 1 : 0);
