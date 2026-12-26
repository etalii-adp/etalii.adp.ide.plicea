/* Collaborate on a Markdown document and an HTML document (etalii.adp spec 107, phase 3): a host in the online version and a
   guest, each in a browser context of its own, connected through the tests' signalling relay on the loopback. The
   host starts from the Collaborate button of the bar; the guest joins and sees the document as the host has it; a word
   the guest types shows at the host and one the host types at the guest, and two people typing in different blocks at
   once both keep what they typed, fifty characters each typed in one paragraph at once are all kept, and the guest's Undo takes back only its own; each sees the other's caret, with its name; the host deleting the paragraph a guest's caret is in leaves both alike and the guest typing on; a guest who may only look cannot type, and is told why; and the host's own text keeps all that was typed.
   node test/e2e/text-collaborate.mjs (needs dist/, npm run build) */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { asText, collaborateOn, errorsTo, expand, row, shownText } from './page.mjs';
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
async function until(check, what, within = 6000) {
  const end = Date.now() + within;
  while (!(await check())) {
    if (Date.now() > end) {
      fail(typeof what === 'function' ? await what() : what);
    }
    await new Promise(done => setTimeout(done, 100));
  }
}
/* the words of the blocks a page shows, one to a block */
const wordsOf = page =>
  page
    .locator('#doc .rich-doc .rich-block')
    .evaluateAll(list => list.map(one => (one.querySelector('img, .rich-alt') ? '(picture)' : one.innerText.trim())));
const alike = (what, pages) =>
  until(
    async () => {
      const [one, other] = await Promise.all(pages.map(wordsOf));
      return JSON.stringify(one) === JSON.stringify(other);
    },
    async () => {
      const [one, other] = await Promise.all(pages.map(wordsOf));
      const at = one.findIndex((words, index) => words !== other[index]);
      return `${what}: block ${at} of ${one.length} and ${other.length}: ${JSON.stringify(one[at])} | ${JSON.stringify(other[at])}`;
    },
  );
const shows = (page, words) =>
  until(async () => (await wordsOf(page)).some(one => one.includes(words)), `no "${words}"`);
/* types at the end of a block, and waits until the change was written: the caret is put after the block's last word,
   where End would only reach the end of the line it is on */
async function typeIn(page, index, words) {
  const block = page.locator('#doc .rich-block').nth(index);
  await block.click();
  await block.evaluate(element => {
    const walk = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let last = null;
    while (walk.nextNode()) {
      if (
        walk.currentNode.textContent.trim() &&
        !walk.currentNode.parentElement.closest('[contenteditable="false"], .rich-keep')
      ) {
        last = walk.currentNode;
      }
    }
    if (last) {
      getSelection().collapse(last, last.textContent.length);
    }
  });
  await page.keyboard.type(words);
  await page.waitForTimeout(1000);
}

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
    console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
  }
}

/* starts collaborating on the document the host has open, and answers the link; may: whether guests may change it */
async function started(host, may = true) {
  await collaborateOn(host);
  if (!may) {
    await host.locator('#co-a').selectOption('look');
  }
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  const link = await host.locator('#co-running .co-address').first().inputValue();
  if (!/\/collaborate\/\?collaborate-relay=[^#]+#v1\./.test(link)) {
    fail(`the link is not one of the shared view: ${link}`);
  }
  await host.locator('.dlg button[data-x]').click();
  return link;
}
async function joined(link, name) {
  const guest = await pageOf({ width: 1200, height: 800 });
  await guest.goto(link);
  await guest.locator('#co-name').fill(name);
  await guest.locator('#joinForm button.pri').click();
  await guest.locator('#doc .rich-doc').waitFor({ timeout: 6000 });
  return guest;
}
async function stopped(host, guest) {
  await collaborateOn(host);
  await host.locator('.dlg button.oth', { hasText: 'Stop collaborating' }).click();
  await until(
    async () => (await guest.locator('#co-step').textContent())?.includes('The host ended the collaboration'),
    'the guest is not told that the collaboration ended',
  );
  await guest.context().close();
}

/* the document, and the two blocks of words typed in: an HTML document's second block is its banner picture */
for (const [kind, name, [a, b]] of [
  ['Markdown', 'Architecture overview', [0, 1]],
  ['HTML', 'Release notes', [0, 2]],
].filter(([kind]) => !process.env.ONLY || kind === process.env.ONLY)) {
  const host = await pageOf({ width: 1440, height: 900 });
  let ana;
  let link;

  await test(`${kind}: the host starts collaborating from the bar, and a guest sees the document as the host has it`, async () => {
    await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
    await host.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await expand(host, 'Documentation');
    await row(host, name).click();
    await host.locator('#doc .rich-doc').waitFor();
    link = await started(host);
    ana = await joined(link, 'Ana');
    await alike('the document at the guest', [host, ana]);
    await until(
      async () => (await host.locator('#co-row').getAttribute('data-count')) === '2',
      'the host does not show two people',
    );
  });

  await test(`${kind}: a word the guest types shows at the host, and one the host types at the guest`, async () => {
    await typeIn(ana, b, ' Typed by Ana.');
    await shows(host, 'Typed by Ana.');
    await typeIn(host, b, ' Typed by the host.');
    await shows(ana, 'Typed by the host.');
    await alike('after both typed', [host, ana]);
  });

  await test(`${kind}: each sees the other's caret, with its name`, async () => {
    await ana.locator('#doc .rich-block').nth(b).click();
    await until(
      async () => (await host.locator('#doc .rich-caret[data-name="Ana"]').count()) === 1,
      "the host does not see the guest's caret",
    );
    await host.locator('#doc .rich-block').nth(a).click();
    await until(
      async () => (await ana.locator('#doc .rich-caret').count()) === 1,
      "the guest does not see the host's caret",
    );
  });

  await test(`${kind}: two people typing in different blocks at once both keep what they typed`, async () => {
    await Promise.all([typeIn(host, a, ' Host at once.'), typeIn(ana, b, ' Ana at once.')]);
    for (const [who, page] of [
      ['host', host],
      ['guest', ana],
    ]) {
      await shows(page, 'Host at once.').catch(e => fail(`at the ${who}: ${e.message}`));
      await shows(page, 'Ana at once.').catch(async e =>
        fail(
          `at the ${who}: ${e.message}: ${JSON.stringify(await wordsOf(page)).slice(0, 300)}; at the guest: ${JSON.stringify(await wordsOf(ana)).slice(0, 300)}`,
        ),
      );
    }
    await alike('after typing at once', [host, ana]);
  });

  await test(`${kind}: fifty characters each typed in one paragraph at once are all kept, at both`, async () => {
    const mine = 'Ana types these fifty characters in at the end ok.';
    const theirs = 'The host types fifty characters here at the same.';
    await Promise.all([typeIn(host, b, ` ${theirs}`), typeIn(ana, b, ` ${mine}`)]);
    for (const page of [host, ana]) {
      for (const words of [mine, theirs]) {
        await shows(page, words);
      }
    }
    await alike('after typing in one paragraph at once', [host, ana]);
  });

  await test(`${kind}: the guest's Undo takes back its own words and keeps the host's`, async () => {
    const was = (await wordsOf(host))[b];
    await ana.locator('body').click({ position: { x: 5, y: 5 } });
    await ana.keyboard.press('Control+z');
    await until(
      async () => !(await wordsOf(host)).some(one => one.includes('Ana types these fifty')),
      async () =>
        `the guest's Undo does not take its words back at the host: ${JSON.stringify(await wordsOf(host)).slice(0, 400)}`,
    );
    /* the paragraph is as it was with Ana's last words taken out, and the host's beside them kept */
    const now = (await wordsOf(host))[b];
    if (now !== was.replace(/\s?Ana types these fifty characters in at the end ok\./, '')) {
      fail(`the guest's Undo did more than take its words back: ${JSON.stringify(was)} became ${JSON.stringify(now)}`);
    }
    if (!(await wordsOf(host)).some(one => one.includes('Host at once.'))) {
      fail("the guest's Undo took the host's words");
    }
    await alike("after the guest's Undo", [host, ana]);
  });

  let gone;
  await test(`${kind}: the host deletes the paragraph the guest's caret is in, and both stay alike while the guest types on`, async () => {
    /* a paragraph below the two typed in, with words of its own and no picture */
    const words = await wordsOf(host);
    const c = words.findIndex(
      (one, index) => index > Math.max(a, b) && one.length > 20 && !one.includes('\n') && one !== '(picture)',
    );
    if (c < 0) {
      fail(`no paragraph to delete: ${JSON.stringify(words).slice(0, 300)}`);
    }
    gone = words[c];
    await ana.locator('#doc .rich-block').nth(c).click();
    await until(
      async () => (await host.locator('#doc .rich-caret[data-name="Ana"]').count()) === 1,
      "the host does not see the guest's caret",
    );
    await host.locator('#doc .rich-block').nth(c).click({ clickCount: 3 });
    await host.keyboard.press('Backspace');
    await host.locator('body').click({ position: { x: 5, y: 5 } });
    for (const page of [host, ana]) {
      await until(
        async () => !(await wordsOf(page)).includes(gone),
        async () => `the deleted paragraph is still shown: ${JSON.stringify(await wordsOf(page)).slice(0, 300)}`,
      );
    }
    await alike('after the host deleted the paragraph the guest was in', [host, ana]);
    await typeIn(ana, b, ' Ana after the delete.');
    await shows(host, 'Ana after the delete.');
    await alike('after the guest typed on', [host, ana]);
  });

  await test(`${kind}: a guest who may only look cannot type, and is told why`, async () => {
    await stopped(host, ana);
    link = await started(host, false);
    const ben = await joined(link, 'Ben');
    await alike('the document at the looking guest', [host, ben]);
    const before = await wordsOf(host);
    await ben.locator('#doc .rich-block').nth(b).click();
    await ben.keyboard.type(' Not allowed.');
    await ben.waitForTimeout(1200);
    if ((await wordsOf(host)).some(one => one.includes('Not allowed.'))) {
      fail("the looking guest's words reach the host");
    }
    if (JSON.stringify(await wordsOf(host)) !== JSON.stringify(before)) {
      fail('the host document changed');
    }
    const why = await ben.locator('.rich-locked').innerText();
    if (!why.includes('look at this document')) {
      fail(`the looking guest is not told why: ${why}`);
    }
    await stopped(host, ben);
  });

  await test(`${kind}: the host's own text afterwards keeps all that was typed, and not the deleted paragraph`, async () => {
    await asText(host);
    await until(
      async () => (await shownText(host)).includes('Ana after the delete.'),
      async () => `the host's text: ${(await shownText(host)).slice(0, 400)}`,
    );
    const text = await shownText(host);
    for (const words of [
      'Typed by Ana.',
      'Typed by the host.',
      'Host at once.',
      'Ana at once.',
      'The host types fifty characters here at the same.',
      'Ana after the delete.',
    ]) {
      if (!text.includes(words)) {
        fail(`the host's text lacks "${words}": ${JSON.stringify(text.slice(0, 600))}`);
      }
    }
    if (text.includes('Ana types these fifty')) {
      fail("the host's text keeps the words the guest's Undo took back");
    }
    const piece = gone?.slice(0, 30);
    if (piece && text.includes(piece)) {
      fail(`the host's text keeps the deleted paragraph: ${piece}`);
    }
  });
  await host.context().close();
}

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'text collaborate: all passed');
process.exit(failed ? 1 : 0);
