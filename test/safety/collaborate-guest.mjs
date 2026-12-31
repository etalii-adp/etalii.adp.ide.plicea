/* A guest that does not keep the rules (spec 102, US6, SC-006): node test/safety/collaborate-guest.mjs. A host in the
   online version shares one drawing through the tests' relay on the loopback. A page that speaks to the host straight
   through the channel (collaborate-hostile.ts) sends what a guest page would never send: changes and Undo while it
   may only look, a join with a code that is no link's, changes that cannot be read, and messages of no kind the host
   knows. Each is refused, and the host's files and history are as they were. A guest that kept the rules and left
   keeps nothing of the drawing in its browser. */
import { build } from 'esbuild';
import { toolSources } from '../../scripts/tools.mjs';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, row } from '../e2e/page.mjs';
import { serve } from '../e2e/serve.mjs';
import { roomOf } from '../e2e/scribbles-walk.mjs';
import { startRelay } from '../support/relay.mjs';

/* a few words of the drawing that the guest is shown, to look for after it left */
const OF_THE_DRAWING = 'from the meter to the portal';

const relay = await startRelay();
const site = await serve(resolve('dist/pages'));
const hostileDir = await mkdtemp(join(tmpdir(), 'adp-hostile-'));
await build({
  /* a module is read by its name as its .ts file, a template only by its extension (README, Templates) */
  resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
  entryPoints: [resolve('test/safety/collaborate-hostile.ts')],
  bundle: true,
  plugins: [toolSources()],
  format: 'esm',
  outfile: join(hostileDir, 'hostile.js'),
  logLevel: 'error',
});
await writeFile(
  join(hostileDir, 'index.html'),
  '<!doctype html><meta charset="utf-8"><script type="module" src="hostile.js"></script>',
);
const hostilePages = await serve(hostileDir);
const browser = await chromium.launch();
const errors = [];
let failed = 0;

async function probe(name, run) {
  try {
    await run();
    if (errors.length) {
      throw new Error(errors.splice(0).join('; '));
    }
    console.log(`ok    ${name}`);
  } catch (e) {
    failed++;
    errors.length = 0;
    console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
  }
}
const fail = what => {
  throw new Error(what);
};
async function until(check, what, within = 5000) {
  const end = Date.now() + within;
  while (!(await check())) {
    if (Date.now() > end) {
      fail(what);
    }
    await new Promise(done => setTimeout(done, 100));
  }
}
const settle = () => new Promise(done => setTimeout(done, 1500));
async function pageOf(size = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport: size, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  return page;
}

/* everything a page's browser keeps, in its storage in the browser and its local storage: a digest of each thing, and
   whether one of them says the words of the drawing. Only that leaves the page: the examples it keeps are too large
   together for the one message that Playwright reads as text. */
const keptAt = page =>
  page.evaluate(async words => {
    const all = [];
    let saysWords = false;
    const bytesOf = value =>
      value instanceof ArrayBuffer
        ? new Uint8Array(value)
        : ArrayBuffer.isView(value)
          ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
          : undefined;
    const keep = async (where, what) => {
      const text =
        typeof what === 'string'
          ? what
          : String(
              JSON.stringify(what, (_, value) => {
                const bytes = bytesOf(value);
                return bytes ? `bytes ${new TextDecoder('latin1').decode(bytes)}` : value;
              }),
            );
      saysWords ||= text.includes(words);
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
      all.push(`${where} ${[...digest].map(byte => byte.toString(16).padStart(2, '0')).join('')}`);
    };
    for (const { name } of await indexedDB.databases()) {
      const database = await new Promise((done, failed) => {
        const request = indexedDB.open(name);
        request.onsuccess = () => {
          done(request.result);
        };
        request.onerror = () => {
          failed(request.error);
        };
      });
      for (const store of database.objectStoreNames) {
        const read = database.transaction(store).objectStore(store);
        const [keys, values] = await Promise.all(
          [read.getAllKeys(), read.getAll()].map(
            request =>
              new Promise(
                done =>
                  (request.onsuccess = () => {
                    done(request.result);
                  }),
              ),
          ),
        );
        for (const [i, key] of keys.entries()) {
          await keep(JSON.stringify([name, store, key]), values[i]);
        }
      }
      database.close();
    }
    for (let i = 0; i < localStorage.length; i++) {
      await keep(localStorage.key(i), localStorage.getItem(localStorage.key(i)));
    }
    return { all: all.sort().join('\n'), saysWords };
  }, OF_THE_DRAWING);
const drawnOf = page =>
  page
    .locator('#sc-plane [data-el]')
    .evaluateAll(list => [...new Set(list.map(element => element.dataset.el))].sort().join(' '));
/* what the host shows of its own Undo, from the Edit menu */
async function undoLabelOf(page) {
  await page.locator('#menus [data-m="Edit"]').click();
  const line = page.locator('body > .menu > .mi').first();
  const label = `${await line.innerText()} ${(await line.getAttribute('class')) ?? ''}`;
  await page.keyboard.press('Escape');
  return label.replace(/\s+/g, ' ');
}

/* starts a collaboration of "Platform sketch" at the host, for people who may do what access says; answers the link */
async function share(host, access) {
  const room = await roomOf(host);
  await host.mouse.click(room.x + room.width - 40, room.y + 30, { button: 'right' });
  await host.locator('body > .menu .mi', { hasText: /^Collaborat/ }).click();
  if (await host.locator('#co-running').count()) {
    await host.locator('.dlg button.oth', { hasText: 'Stop Collaborating' }).click();
    await host.locator('.dlg').waitFor({ state: 'detached' });
    await host.mouse.click(room.x + room.width - 40, room.y + 30, { button: 'right' });
    await host.locator('body > .menu .mi', { hasText: 'Collaborate' }).click();
  }
  await host.locator('#co-a').selectOption(access);
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  const link = await host.locator('#co-running .co-address').first().inputValue();
  await host.locator('.dlg button[data-x]').click();
  return link;
}
/* a page that joins with a link's code and answers what it was told, from now on */
async function hostile(link, join = true) {
  const page = await pageOf({ width: 400, height: 300 });
  await page.goto(hostilePages.url);
  await page.waitForFunction(() => 'hostile' in window);
  await page.evaluate(
    ([hash, url, joining]) => window.hostile.start(hash, url, joining),
    [new URL(link).hash, relay.url, join],
  );
  return page;
}
const heardOf = page => page.evaluate(() => window.hostile.heard.map(({ t, code }) => (code ? `${t}:${code}` : t)));
const send = (page, message) => page.evaluate(sent => window.hostile.send(sent), message);
/* a change of the drawing that adds a copy of its first object, from the text the host sent */
const addingOf = page =>
  page.evaluate(() => {
    const document = window.hostile.heard.find(message => message.t === 'welcome')?.document ?? '';
    const line = document.split('\n').find(each => each.startsWith('  - { id: '));
    return { set: [line.replace(/id: [0-9a-z]{10}/, 'id: zzzzzzzzzz')], remove: [], label: 'Draw' };
  });

const host = await pageOf();
await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
await host.waitForFunction(() => document.documentElement.classList.contains('ready'));
await expand(host, 'Documentation');
await row(host, 'Platform sketch').dblclick();
await host.locator('#doc #sc-surface').waitFor();

await probe(
  'a guest that may only look: its changes, Undo and Redo are refused, and nothing at the host changes',
  async () => {
    const link = await share(host, 'look');
    await settle();
    const kept = (await keptAt(host)).all;
    const drawn = await drawnOf(host);
    const undo = await undoLabelOf(host);
    const page = await hostile(link);
    await until(async () => (await heardOf(page)).includes('welcome'), 'the host does not welcome a guest with a link');
    await send(page, { v: 1, t: 'patch', id: 1, patch: await addingOf(page) });
    await send(page, { v: 1, t: 'undo' });
    await send(page, { v: 1, t: 'redo' });
    await until(
      async () => (await heardOf(page)).filter(each => each === 'refused:look').length === 3,
      `the change, Undo and Redo of a guest that may only look are not each refused: ${(await heardOf(page)).join(' ')}`,
    );
    await settle();
    if ((await drawnOf(host)) !== drawn) {
      fail('the drawing at the host changed');
    }
    if ((await keptAt(host)).all !== kept) {
      fail("the host's files changed");
    }
    if ((await undoLabelOf(host)) !== undo) {
      fail("the host's history changed");
    }
    await page.context().close();
  },
);

await probe(
  'a guest that may draw: a join with a wrong code, changes that cannot be read, and messages of no known kind are refused',
  async () => {
    const link = await share(host, 'edit');
    await settle();
    const kept = (await keptAt(host)).all;
    const drawn = await drawnOf(host);
    const undo = await undoLabelOf(host);
    /* a code that is no link's: refused, and the drawing is not sent */
    const wrong = await hostile(link, false);
    await send(wrong, { v: 1, t: 'join', link: 'AAAAAAAAAAAAAAAAAAAAAA', name: 'Mallory' });
    await until(async () => (await heardOf(wrong)).includes('refused:link'), 'a join with a wrong code is not refused');
    /* what is not a join, before any: nothing is answered */
    await send(wrong, { v: 1, t: 'patch', id: 1, patch: { set: [], remove: ['abc'], label: 'x' } });
    await send(wrong, { v: 1, t: 'undo' });
    await settle();
    const toWrong = await heardOf(wrong);
    if (toWrong.includes('welcome') || toWrong.includes('patched')) {
      fail(`a page that did not join is answered: ${toWrong.join(' ')}`);
    }
    await wrong.context().close();
    /* with the link: changes that cannot be read, of another version, and of no known kind */
    const page = await hostile(link);
    await until(async () => (await heardOf(page)).includes('welcome'), 'the host does not welcome a guest with a link');
    for (const message of [
      { v: 1, t: 'patch', id: 2, patch: { set: ['not: an object'], remove: [], label: 'Draw' } },
      { v: 1, t: 'patch', id: 3, patch: { set: ['  - { id: ../../etc, kind: stroke }'], remove: [], label: 'Draw' } },
      { v: 1, t: 'patch', id: 4, patch: 'objects: []' },
      { v: 2, t: 'patch', id: 5, patch: await addingOf(page) },
      { v: 1, t: 'write', path: '/documentation/other.md', text: 'x' },
      { v: 1, t: 'open', document: 'another' },
      'not a message',
    ]) {
      await send(page, message);
    }
    /* the host's Undo is the host's alone: the guest that drew nothing has nothing to undo */
    await send(page, { v: 1, t: 'undo' });
    await until(
      async () => (await heardOf(page)).includes('refused:undo'),
      `an Undo of a guest that did nothing is not refused: ${(await heardOf(page)).join(' ')}`,
    );
    await settle();
    if ((await heardOf(page)).includes('patched')) {
      fail(`a change that cannot be read was carried out: ${(await heardOf(page)).join(' ')}`);
    }
    if ((await drawnOf(host)) !== drawn) {
      fail('the drawing at the host changed');
    }
    if ((await keptAt(host)).all !== kept) {
      fail("the host's files changed");
    }
    if ((await undoLabelOf(host)) !== undo) {
      fail("the host's history changed");
    }
    await page.context().close();
  },
);

await probe('a guest that left keeps nothing of the drawing in its browser', async () => {
  const link = await share(host, 'edit');
  const guest = await pageOf({ width: 1200, height: 800 });
  await guest.goto(link);
  await guest.locator('#co-name').fill('Ana');
  await guest.locator('#joinForm button.pri').click();
  await guest.locator('#doc #sc').waitFor();
  if (!(await guest.locator('#doc').innerText()).includes(OF_THE_DRAWING)) {
    fail('the guest is not shown the drawing');
  }
  /* it leaves for another page of the same site, which then reads what the browser keeps for the site */
  await guest.goto(`${site.url}ide/index.html?backend=memory`);
  await guest.waitForFunction(() => document.documentElement.classList.contains('ready'));
  const kept = await keptAt(guest);
  const cached = await guest.evaluate(async () => (await caches.keys()).length);
  if (kept.saysWords) {
    fail('the guest keeps the drawing in its browser after it left');
  }
  if (cached) {
    fail('the guest keeps caches after it left');
  }
  await guest.context().close();
});

await browser.close();
await relay.close();
await site.close?.();
await hostilePages.close?.();
console.log(failed ? `${failed} failed` : 'collaborate-guest: all refused');
process.exit(failed ? 1 : 0);
