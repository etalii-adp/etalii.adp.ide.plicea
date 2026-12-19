/* The prompt queue in a browser (etalii.adp spec 111, T023): node test/e2e/prompt-queue.mjs

   The Atlas Platform's queue opens in its Designer view, with the fields of its header and a row for each entry with
   its state, its type and its prompt. Rows are selected with a click, Ctrl-click, Shift-click and Ctrl+A; the context
   menu copies one prompt as it is and several as numbered requests under the copy preamble, and Copy + Set state to
   "Processing" changes the states of what it copied in one step of Undo; a state is set from the icon; an entry is
   added, typed in and deleted; entries move with Alt+arrows; the tabs All, Prepared, Processing and Processed and the
   search keep the rows they match, say how many show, act on those alone, and are there again after a reload, never in
   the file; the Type column is made wider by dragging its border, and keeps its width after a reload, and its header sorts the rows by type. Each
   change writes the lines of what changed alone, as the Text view shows. It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, row, shownText, typed } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
let failed = 0;
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
const same = (actual, expected, what) =>
  assert(
    JSON.stringify(actual) === JSON.stringify(expected),
    `${what}: ${JSON.stringify(actual)} is not ${JSON.stringify(expected)}`,
  );

async function test(name, body) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  if (process.env.SLOW) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SLOW) });
  }
  globalThis.__page = page;
  globalThis.__logs = [];
  await context.addInitScript(() => {
    const show = (dir, data) => {
      if (!(data instanceof Uint8Array)) return;
      let t = '';
      for (const b of data) t += b >= 32 && b < 127 ? String.fromCharCode(b) : '.';
      if (dir === 'out') {
        const m = t.match(/adp\.storage\.v1\.([A-Za-z]+\/[A-Za-z]+)/);
        if (m && !/Workbench/.test(m[1])) console.log('CALL ' + Math.round(performance.now()) + ' ' + m[1]);
      } else if (/Solution|Levels|Changed|Event/i.test(t.slice(0, 200)))
        console.log('EVT ' + Math.round(performance.now()) + ' ' + t.replace(/\.{3,}/g, '~').slice(0, 120));
      const wb = /Workbench/i.test(t);
      if (wb || (dir === 'in' && window.__wb > 0)) {
        window.__wb = wb ? 3 : window.__wb - 1;
        console.log(
          'PORT ' + dir + ' ' + Math.round(performance.now()) + ' ' + t.replace(/\.{3,}/g, '~').slice(0, 400),
        );
      }
    };
    const send = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (data, ...rest) {
      show('out', data);
      if (!this.__seen) {
        this.__seen = true;
        this.addEventListener('message', event => show('in', event.data));
      }
      return send.call(this, data, ...rest);
    };
    addEventListener('pagehide', () => console.log('PAGEHIDE ' + Math.round(performance.now())));
  });
  page.on('console', m => globalThis.__logs.push(m.type() + ': ' + m.text().slice(0, 260)));
  page.on('framenavigated', f => f === page.mainFrame() && globalThis.__logs.push('nav ' + f.url()));
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  try {
    await body(page);
    assert(!errors.length, errors.join('\n'));
    console.log(`ok - ${name}`);
  } catch (error) {
    failed++;
    try {
      const d = await page.evaluate(() =>
        JSON.stringify({
          url: location.href,
          cls: document.documentElement.className,
          wait: document.documentElement.getAttribute('data-storage-waiting'),
          doc: (document.querySelector('#doc')?.outerHTML ?? 'NO #doc').slice(0, 600),
          dm: [...document.querySelectorAll('#dm button')].map(
            b => b.dataset.dm + (b.classList.contains('on') ? '*' : ''),
          ),
          body: document.body.innerText.slice(0, 500),
        }),
      );
      console.log('FAIL DIAG ' + d.replace(/\n/g, ' '));
      console.log(
        'FAIL CONSOLE ' + JSON.stringify(globalThis.__logs.filter(x => !/CALL|EVT|PORT in/.test(x)).slice(-150)),
      );
    } catch (e) {
      console.log('FAIL DIAG failed', e.message);
    }
    console.log(
      `not ok - ${name}\n  ${String(error?.stack ?? error)
        .split('\n')
        .join('\n  ')}`,
    );
  } finally {
    await context.close();
  }
}

const QUEUE = 'Next for the agent';
const menuItem = (page, text) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${text}")`) }).first();
const subItem = (page, text) =>
  page.locator('body > .menu .menu .mi', { has: page.locator(`:scope > span:text-is("${text}")`) }).first();
const opened = async page => {
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await expand(page, 'AI');
  await expand(page, 'Prompts');
  await page.evaluate(() => console.log('MARK click ' + Math.round(performance.now())));
  await row(page, QUEUE).click();
  await page.locator('#doc .pq-row[data-at]').first().waitFor();
  await page.evaluate(() => console.log('MARK shown ' + Math.round(performance.now())));
};
const entry = (page, at) => page.locator(`#doc .pq-row[data-at="${at}"]`);
/* the entries as the view shows them: their state and their type */
const rows = page =>
  page
    .locator('#doc .pq-row[data-at]')
    .evaluateAll(list => list.map(one => `${one.dataset.state} ${one.querySelector('.pq-type').value}`));
const picked = page =>
  page.locator('#doc .pq-row.on[data-at]').evaluateAll(list => list.map(one => Number(one.dataset.at)));
const clipboard = page => page.evaluate(() => navigator.clipboard.readText());
const settled = (page, check, what) =>
  page.waitForFunction(check).catch(() => {
    throw new Error(`${what} did not happen`);
  });
/* the text of the queue as its Text view shows it, and back to the Designer view */
const textOf = async page => {
  await page.evaluate(() => console.log('MARK textOf ' + Math.round(performance.now())));
  /* what was just changed is on its way to the storage, which the Text view reads: the page says while it waits for
     an answer (etalii.adp spec 109) */
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-storage-waiting'));
  await page.locator('#dm button[data-dm="text"]').click();
  await page.locator('#doc .code').waitFor();
  const text = await shownText(page);
  await page.locator('#dm button[data-dm="designer"]').click();
  await page.locator('#doc .pq-row[data-at]').first().waitFor();
  return text;
};
const STARTING = ['processed Fix', 'processing Docs', 'prepared Feature', 'prepared Test', 'prepared '];

await test('the queue opens with its header and a row for each entry, in its states', async page => {
  await opened(page);
  same(await rows(page), STARTING, 'the rows');
  /* the header shows its title line alone until it is unfolded, and folds again */
  same(await page.locator('#doc .pq-head [data-field]').count(), 0, 'the fields of a folded header');
  await page.locator('#doc .pq-head [data-fold]').click();
  same(await page.locator('#doc .pq-head [data-fold]').getAttribute('aria-expanded'), 'true', 'the unfolded header');
  same(
    await page.locator('#doc .pq-head [data-field="target"]').inputValue(),
    'Claude Code in the Atlas Platform repository',
    'the target',
  );
  same(await page.locator('#doc .pq-title').inputValue(), 'Next for the agent', 'the title');
  await page.locator('#doc .pq-head [data-fold]').click();
  same(await page.locator('#doc .pq-head [data-field]').count(), 0, 'the fields of a header folded again');
  same((await page.locator('#doc [data-count]').innerText()).trim(), '5 entries', 'the count');
  same(
    await page.locator('#doc .pq-state').evaluateAll(list => list.map(one => one.getAttribute('aria-label'))),
    ['Processed', 'Processing', 'Prepared', 'Prepared', 'Prepared'],
    'the names of the states',
  );
});

await test('rows are selected with a click, Ctrl-click, Shift-click, Ctrl+A and Escape', async page => {
  await opened(page);
  await entry(page, 1).locator('.pq-grip').click();
  same(await picked(page), [1], 'after a click');
  await entry(page, 3)
    .locator('.pq-grip')
    .click({ modifiers: ['Control'] });
  same(await picked(page), [1, 3], 'after Ctrl-click');
  await entry(page, 4)
    .locator('.pq-grip')
    .click({ modifiers: ['Shift'] });
  same(await picked(page), [3, 4], 'after Shift-click');
  await page.keyboard.press('Control+a');
  same(await picked(page), [0, 1, 2, 3, 4], 'after Ctrl+A');
  await page.keyboard.press('Escape');
  same(await picked(page), [], 'after Escape');
});

await test('Copy puts one prompt as it is, and several under the preamble, numbered with their types', async page => {
  await opened(page);
  await entry(page, 0).locator('.pq-grip').click({ button: 'right' });
  await menuItem(page, 'Copy').click();
  same(await clipboard(page), 'Correct the spelling of "outage" on the start page of the portal.', 'one prompt');
  await entry(page, 1).locator('.pq-grip').click();
  await entry(page, 4)
    .locator('.pq-grip')
    .click({ modifiers: ['Control'] });
  await entry(page, 4).locator('.pq-grip').click({ button: 'right' });
  await menuItem(page, 'Copy').click();
  same(
    await clipboard(page),
    'Work on these one after another, and open one pull request for each.\n\n## 1. Docs\n\nDescribe the new outage map in the README: what it shows, where its data comes from and how often it refreshes.\n\n## 2.\n\nExplain in two sentences why the nightly import took twice as long yesterday.\n',
    'two prompts',
  );
  await page
    .locator('.toast, [data-panel="problems"] .prb > button', { hasText: 'Copied 2 prompts' })
    .waitFor({ state: 'attached' });
  same(await rows(page), STARTING, 'the states after Copy');
});

await test('Copy + Set state to "Processing" changes the states as one step of Undo, and only their lines', async page => {
  await opened(page);
  const before = await textOf(page);
  await entry(page, 2).locator('.pq-grip').click();
  await entry(page, 3)
    .locator('.pq-grip')
    .click({ modifiers: ['Control'] });
  await entry(page, 3).locator('.pq-grip').click({ button: 'right' });
  await page.locator('body > .menu > .mi', { hasText: 'Copy + Set state to' }).click();
  await settled(
    page,
    () => document.querySelector('#doc .pq-row[data-at="3"]')?.dataset.state === 'processing',
    'the state of Test',
  );
  same(
    (await clipboard(page)).split('\n').filter(line => line.startsWith('## ')),
    ['## 1. Feature', '## 2. Test'],
    'what was copied',
  );
  same(
    await rows(page),
    ['processed Fix', 'processing Docs', 'processing Feature', 'processing Test', 'prepared '],
    'the states',
  );
  const after = await textOf(page);
  const [was, is] = [before.split('\n'), after.split('\n')];
  same(is.length, was.length, 'the lines of the file');
  same(
    is.filter((line, i) => line !== was[i]),
    ['- [ ] **Feature** (processing)', '- [ ] **Test** (processing)'],
    'the lines that changed',
  );
  await page.locator('#doc .pq').focus();
  await page.keyboard.press('Control+z');
  await settled(page, () => document.querySelector('#doc .pq-row[data-at="2"]')?.dataset.state === 'prepared', 'Undo');
  same(await rows(page), STARTING, 'the states after Undo');
});

await test('a state is set from the icon, and from Set state for several rows', async page => {
  await opened(page);
  await entry(page, 4).locator('.pq-state').click();
  await menuItem(page, 'Processed').click();
  await settled(
    page,
    () => document.querySelector('#doc .pq-row[data-at="4"]')?.dataset.state === 'processed',
    'the state',
  );
  await entry(page, 0).locator('.pq-grip').click();
  await entry(page, 1)
    .locator('.pq-grip')
    .click({ modifiers: ['Control'] });
  await entry(page, 1).locator('.pq-grip').click({ button: 'right' });
  await menuItem(page, 'Set state').hover();
  await subItem(page, 'Prepared').click();
  await settled(
    page,
    () => document.querySelector('#doc .pq-row[data-at="0"]')?.dataset.state === 'prepared',
    'Set state',
  );
  same(
    await rows(page),
    ['prepared Fix', 'prepared Docs', 'prepared Feature', 'prepared Test', 'processed '],
    'the states',
  );
});

await test('an entry is added and typed in, moved with Alt+arrows, and deleted with its key', async page => {
  await opened(page);
  await page.locator('#doc #pq-add').click();
  await page.waitForFunction(() => document.activeElement?.matches('#doc .pq-row[data-at="5"] .pq-prompt'));
  await page.keyboard.type('Write the release notes.');
  await entry(page, 5).locator('.pq-type').click();
  await page.keyboard.type('Docs');
  await page.keyboard.press('Enter');
  await settled(
    page,
    () => document.querySelector('#doc .pq-row[data-at="5"] .pq-type')?.value === 'Docs',
    'the new entry',
  );
  const text = await textOf(page);
  assert(
    text.trimEnd().endsWith('- [ ] **Docs**\n  Write the release notes.'),
    `the file ends with the entry:\n${text}`,
  );
  await entry(page, 5).locator('.pq-grip').click();
  await page.keyboard.press('Alt+ArrowUp');
  await settled(
    page,
    () => document.querySelector('#doc .pq-row[data-at="4"] .pq-type')?.value === 'Docs',
    'the move up',
  );
  same(await picked(page), [4], 'the moved entry stays selected');
  /* the move is kept and the document area drew the queue again for it: Delete still deletes */
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-storage-waiting'));
  await page.waitForTimeout(200);
  await page.keyboard.press('Delete');
  await settled(page, () => document.querySelectorAll('#doc .pq-row[data-at]').length === 5, 'the delete');
  same(await rows(page), STARTING, 'the rows after the delete');
});

await test('a prompt shows as Markdown reads, is typed in as its text, and is written as the file nests it', async page => {
  await opened(page);
  /* the Feature prompt: a list and a code block, drawn as such, and no field until it is pressed */
  const feature = entry(page, 2);
  same(await feature.locator('.pq-md .mdv li').count(), 2, 'the items of the list in the prompt');
  same(
    await feature.locator('.pq-md .mdv pre code').innerText(),
    "filter({ region: 'North', severity: 'major' })",
    'the code block',
  );
  same(await feature.locator('textarea.pq-prompt').count(), 0, 'a field before the prompt is pressed');
  await feature.locator('.pq-md').click();
  await settled(
    page,
    () => document.activeElement?.matches('#doc .pq-row[data-at="2"] textarea.pq-prompt'),
    'the field',
  );
  const typed = await feature.locator('textarea.pq-prompt').inputValue();
  assert(
    typed.startsWith('Add a filter to the outage map, with two choices:\n\n- by region'),
    `the text in the field:\n${typed}`,
  );
  await page.keyboard.type('\n\nThen **say** what changed.');
  await feature.locator('.pq-type').click();
  await settled(
    page,
    () => !!document.querySelector('#doc .pq-row[data-at="2"] .pq-md .mdv strong'),
    'the Markdown again',
  );
  same(await feature.locator('.pq-md .mdv strong').innerText(), 'say', 'the bold word');
  const text = await textOf(page);
  assert(
    text.includes('  ```\n\n  Then **say** what changed.\n- [ ] **Test**'),
    `the prompt is written indented under its entry:\n${text}`,
  );
  /* Tab reaches a prompt and opens its field */
  await entry(page, 3).locator('.pq-type').click();
  await page.keyboard.press('Tab');
  await settled(
    page,
    () => document.activeElement?.matches('#doc .pq-row[data-at="3"] textarea.pq-prompt'),
    'the field by Tab',
  );
});

await test('the tabs and the search keep their rows, act on those alone, and stay out of the file', async page => {
  await opened(page);
  const before = await textOf(page);
  same(
    await page.locator('#doc .pq-states [role="tab"]').evaluateAll(tabs => tabs.map(tab => tab.textContent.trim())),
    ['All5', 'Prepared3', 'Processing1', 'Processed1'],
    'the tabs and their counts',
  );
  same(await page.locator('#doc #pq-filter').count(), 0, 'no filter button');
  await page.locator('#doc [data-tab="prepared"]').click();
  await settled(page, () => document.querySelectorAll('#doc .pq-row[data-at]').length === 3, 'the Prepared tab');
  same((await page.locator('#doc [data-count]').innerText()).trim(), '3 of 5', 'the count');
  await page.locator('#doc .pq').focus();
  await page.keyboard.press('Control+a');
  same(await picked(page), [2, 3, 4], 'Ctrl+A selects what shows');
  await page.locator('#doc [data-tab="processing"]').click();
  await settled(page, () => document.querySelectorAll('#doc .pq-row[data-at]').length === 1, 'the Processing tab');
  same(await page.locator('#doc .pq-row[data-at]').getAttribute('data-state'), 'processing', 'its row');
  await page.locator('#doc [data-tab="processed"]').click();
  await settled(page, () => document.querySelectorAll('#doc .pq-row[data-at]').length === 1, 'the Processed tab');
  same(await page.locator('#doc .pq-row[data-at]').getAttribute('data-state'), 'processed', 'its row');
  await page.locator('#doc [data-tab="prepared"]').click();
  await settled(page, () => document.querySelectorAll('#doc .pq-row[data-at]').length === 3, 'Prepared again');
  /* the view the page reopens a document in is kept a moment after it is chosen, so a reload right after textOf's
     Text and Designer may bring the queue back as Text: what is checked here is the tab, in the Designer view */
  /* drawn, not ready: the page shows itself as ready after 3 s even when it has not drawn the reopened document yet */
  await page.evaluate(() => console.log('MARK reload ' + Math.round(performance.now())));
  await page.reload();
  await page.waitForFunction(() => document.documentElement.classList.contains('drawn'));
  await page.locator('#doc .pq-row[data-at], #doc .code').first().waitFor();
  const designer = page.locator('#dm button[data-dm="designer"]');
  if (!(await designer.evaluate(button => button.classList.contains('on')))) await designer.click();
  await page.locator('#doc .pq-row[data-at]').first().waitFor();
  same((await page.locator('#doc [data-count]').innerText()).trim(), '3 of 5', 'the tab after a reload');
  same(await page.locator('#doc [data-tab="prepared"]').getAttribute('aria-selected'), 'true', 'Prepared chosen');
  await page.locator('#doc #pq-find').click();
  await page.keyboard.type('test');
  await settled(page, () => document.querySelectorAll('#doc .pq-row[data-at]').length === 1, 'the search in a tab');
  await page.locator('#doc [data-tab="all"]').click();
  await page.locator('#doc label.find input').fill('readme');
  await settled(page, () => document.querySelectorAll('#doc .pq-row[data-at]').length === 1, 'the search in All');
  same(await page.locator('#doc .pq-row[data-at]').getAttribute('data-state'), 'processing', 'the row found');
  await page.locator('#doc label.find input').fill('');
  await settled(page, () => document.querySelectorAll('#doc .pq-row[data-at]').length === 5, 'All');
  same(await textOf(page), before, 'the file after the tabs and the search');
});

await test('the Type column is made wider and narrower by dragging its border, and keeps its width', async page => {
  await opened(page);
  const before = await textOf(page);
  const width = () =>
    page.locator('#doc .pq-row[data-at="0"] .pq-type').evaluate(field => field.getBoundingClientRect().width);
  const was = await width();
  const border = await page.locator('#doc .pq-cols .pq-size').boundingBox();
  const x = border.x + border.width / 2;
  const y = border.y + border.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y, { steps: 4 });
  await page.mouse.move(x + 120, y, { steps: 4 });
  await page.mouse.up();
  const wider = await width();
  assert(Math.abs(wider - (was + 120)) <= 4, `the column is 120 pixels wider: ${was} became ${wider}`);
  await page.evaluate(() => console.log('MARK reload ' + Math.round(performance.now())));
  await page.reload();
  await page.waitForFunction(() => document.documentElement.classList.contains('drawn'));
  await page.locator('#doc .pq-row[data-at], #doc .code').first().waitFor();
  const designer = page.locator('#dm button[data-dm="designer"]');
  if (!(await designer.evaluate(button => button.classList.contains('on')))) await designer.click();
  await page.locator('#doc .pq-row[data-at]').first().waitFor();
  assert(Math.abs((await width()) - wider) <= 1, 'the width after a reload');
  await page.locator('#doc .pq-cols .pq-size').dblclick();
  assert(Math.abs((await width()) - was) <= 1, 'a double click gives the first width back');
  same(await textOf(page), before, 'the file after resizing');
});

await test('the Type header sorts the rows by type, ascending, descending and as in the file, keeps it after a reload, and leaves the file alone', async page => {
  await opened(page);
  const before = await textOf(page);
  const types = () =>
    page.locator('#doc .pq-row[data-at] .pq-type').evaluateAll(fields => fields.map(field => field.value));
  const sort = page.locator('#doc .pq-cols .pq-sort');
  same(await types(), ['Fix', 'Docs', 'Feature', 'Test', ''], 'as in the file');
  await sort.click();
  same(await types(), ['Docs', 'Feature', 'Fix', 'Test', ''], 'ascending, with no type last');
  same(await sort.getAttribute('data-sort'), 'asc', 'ascending says so');
  await sort.click();
  same(await types(), ['Test', 'Fix', 'Feature', 'Docs', ''], 'descending, with no type last');
  await page.locator('#doc [data-tab="prepared"]').click();
  same(await types(), ['Test', 'Feature', ''], 'sorted within a tab');
  await page.locator('#doc [data-tab="all"]').click();
  same(await page.locator('#doc .pq-grip').first().getAttribute('draggable'), 'false', 'sorted rows are not dragged');
  /* the view the page reopens a document in is kept a moment after it is chosen, so a reload right after textOf's
     Text and Designer may bring the queue back as Text: what is checked here is the sort, in the Designer view */
  /* drawn, not ready: the page shows itself as ready after 3 s even when it has not drawn the reopened document yet */
  await page.evaluate(() => console.log('MARK reload ' + Math.round(performance.now())));
  await page.reload();
  await page.waitForFunction(() => document.documentElement.classList.contains('drawn'));
  await page.locator('#doc .pq-row[data-at], #doc .code').first().waitFor();
  const designer = page.locator('#dm button[data-dm="designer"]');
  if (!(await designer.evaluate(button => button.classList.contains('on')))) await designer.click();
  await page.locator('#doc .pq-row[data-at]').first().waitFor();
  same(await types(), ['Test', 'Fix', 'Feature', 'Docs', ''], 'descending after a reload');
  await sort.click();
  same(await types(), ['Fix', 'Docs', 'Feature', 'Test', ''], 'as in the file again');
  same(await sort.getAttribute('data-sort'), 'none', 'no sort says so');
  same(await textOf(page), before, 'the file after sorting');
});

/* T026: a person new to Plicea, from the start of the online version: they find the example queue in the Explorer, add an
   entry and type it, copy it with its state set to Processing from its context menu, and find it marked; and a queue
   they start themselves says what to do first */
await test('a new user finds the example queue, adds an entry, copies it with Copy + Set state to "Processing" and finds it marked; a new queue says how to start', async page => {
  const started = Date.now();
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await expand(page, 'AI');
  await expand(page, 'Prompts');
  await row(page, QUEUE).click();
  await page.locator('#doc #pq-add').click();
  await page.waitForFunction(() => document.activeElement?.matches('#doc .pq-row[data-at="5"] .pq-prompt'));
  await page.keyboard.type('Summarise the open pull requests.');
  await entry(page, 5).locator('.pq-type').click();
  await page.keyboard.type('Review');
  await page.keyboard.press('Enter');
  await entry(page, 5).locator('.pq-grip').click({ button: 'right' });
  await page.locator('body > .menu > .mi', { hasText: 'Copy + Set state to' }).click();
  await settled(
    page,
    () => document.querySelector('#doc .pq-row[data-at="5"]')?.dataset.state === 'processing',
    'the new entry marked as Processing',
  );
  same(await clipboard(page), 'Summarise the open pull requests.', 'what was copied');
  same(
    await entry(page, 5).locator('.pq-state').getAttribute('aria-label'),
    'Processing',
    'the state the new entry shows',
  );
  const took = Date.now() - started;
  assert(took < 60000, `the walk took ${took} ms`);
  /* a queue of their own starts empty, and says how to add the first prompt */
  await row(page, 'Prompts').click({ button: 'right' });
  await menuItem(page, 'New').click();
  await menuItem(page, 'New')
    .locator('.menu > .mi', { has: page.locator(':scope > span:text-is("Prompt queue")') })
    .first()
    .click();
  await typed(page, 'Mine');
  await page.keyboard.press('Enter');
  await row(page, 'Mine').click();
  same(
    (await page.locator('#doc [data-hint]').innerText()).trim(),
    'Press Add entry or Ctrl+Enter to add your first prompt',
    'the hint of an empty queue',
  );
  /* the name typed in the Explorer has reached the queue's file: a first entry added before it arrives is drawn once
     more without it when it does, which takes the caret from its prompt */
  await page.waitForFunction(() => document.querySelector('#doc .pq-title')?.value === 'Mine');
  await page.locator('#doc .pq').focus();
  await page.keyboard.press('Control+Enter');
  await page.waitForFunction(() => document.activeElement?.matches('#doc .pq-row[data-at="0"] .pq-prompt'));
  same(await page.locator('#doc [data-hint]').count(), 0, 'the hint once there is an entry');
});

/* the types of the entries as the view shows them, and as the file has them */
const types = page => page.locator('#doc .pq-row[data-at] .pq-type').evaluateAll(list => list.map(one => one.value));
/* an entry with no type has no bold type in its line, so the file names the types that are there */
const typesInFile = async page => [...(await textOf(page)).matchAll(/^- \[.\] \*\*(.*?)\*\*/gm)].map(match => match[1]);
const typesAre = (page, expected, what) =>
  settled(
    page,
    `JSON.stringify([...document.querySelectorAll('#doc .pq-row[data-at] .pq-type')].map(one => one.value)) === ${JSON.stringify(JSON.stringify(expected))}`,
    what,
  );
const TYPES = ['Fix', 'Docs', 'Feature', 'Test', ''];

await test('what a field held when it was left is one step of Undo, and Undo in another field takes it back', async page => {
  await opened(page);
  await entry(page, 2).locator('.pq-type').click();
  await page.keyboard.type('X');
  /* the caret moves to the next entry: the type of the first is handed over as it is left */
  await entry(page, 3).locator('.pq-type').click();
  await page.keyboard.press('Control+z');
  await typesAre(page, TYPES, 'Undo in the next field');
  assert(
    await entry(page, 3)
      .locator('.pq-type')
      .evaluate(field => field === document.activeElement),
    'the caret stays in the field Undo was asked in',
  );
  await page.keyboard.press('Control+y');
  await typesAre(page, ['Fix', 'Docs', 'FeatureX', 'Test', ''], 'Redo in the next field');
  same(
    await typesInFile(page),
    ['Fix', 'Docs', 'FeatureX', 'Test', ''].filter(Boolean),
    'the types in the file after Redo',
  );
});

await test('Undo and Redo in a field take back what it holds first, then what other fields handed over', async page => {
  await opened(page);
  await entry(page, 2).locator('.pq-type').click();
  await page.keyboard.type('X');
  await entry(page, 3).locator('.pq-type').click();
  await page.keyboard.type('Y');
  await page.keyboard.press('Control+z');
  await typesAre(page, ['Fix', 'Docs', 'FeatureX', 'Test', ''], 'the first Undo');
  await page.keyboard.press('Control+z');
  await typesAre(page, TYPES, 'the second Undo');
  /* nothing more to take back of this queue: the browser's own history of the typing is not taken back either */
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  same(await types(page), TYPES, 'the types after a third Undo');
  same(await typesInFile(page), TYPES.filter(Boolean), 'the types in the file after Undo');
  await entry(page, 3).locator('.pq-type').click();
  await page.keyboard.press('Control+Shift+z');
  await typesAre(page, ['Fix', 'Docs', 'FeatureX', 'Test', ''], 'the first Redo');
  await page.keyboard.press('Control+y');
  await typesAre(page, ['Fix', 'Docs', 'FeatureX', 'TestY', ''], 'the second Redo');
  same(
    await typesInFile(page),
    ['Fix', 'Docs', 'FeatureX', 'TestY', ''].filter(Boolean),
    'the types in the file after Redo',
  );
});

await test('a prompt typed in is one step of Undo across entries, and so is the title', async page => {
  await opened(page);
  const prompt = at => entry(page, at).locator('.pq-md, textarea.pq-prompt').first();
  const before = await page
    .locator('#doc .pq-row[data-at] .pq-cell')
    .evaluateAll(list => list.map(one => one.innerText));
  await prompt(2).click();
  await page.keyboard.type(' first');
  await prompt(3).click();
  await page.keyboard.type(' second');
  await page.locator('#doc .pq-title').click();
  await page.keyboard.type(' now');
  await page.keyboard.press('Control+z');
  await settled(page, () => document.querySelector('#doc .pq-title')?.value === 'Next for the agent', 'the title back');
  await page.keyboard.press('Control+z');
  await settled(
    page,
    () => !document.querySelector('#doc .pq-row[data-at="3"] .pq-cell')?.innerText.includes('second'),
    'the second prompt back',
  );
  await page.keyboard.press('Control+z');
  await settled(
    page,
    () => !document.querySelector('#doc .pq-row[data-at="2"] .pq-cell')?.innerText.includes('first'),
    'the first prompt back',
  );
  same(
    await page.locator('#doc .pq-row[data-at] .pq-cell').evaluateAll(list => list.map(one => one.innerText)),
    before,
    'the prompts after Undo',
  );
  const text = await textOf(page);
  assert(!/ first| second|agent now/.test(text), `nothing typed is left in the file:\n${text}`);
});

await test('Undo of the Edit menu takes back what a field held when the menu was opened', async page => {
  await opened(page);
  await entry(page, 2).locator('.pq-type').click();
  await page.keyboard.type('X');
  await page.locator('#menus [data-m="Edit"]').click();
  const undo = page.locator('body > .menu > .mi', { has: page.locator(':scope > span:text-is("Undo")') }).first();
  same(await undo.evaluate(line => line.classList.contains('dis')), false, 'Undo is in use');
  await undo.click();
  await typesAre(page, TYPES, 'Undo of the Edit menu');
  same(await typesInFile(page), TYPES.filter(Boolean), 'the types in the file');
});

await browser.close();
await site.close?.();
if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
process.exit(0);
