/* The Agent tool window shown as a document of the document area (Peter, 2026-12-19): node test/e2e/agent-document.mjs

   "Document panel" in the menu of the Agent's button on its stripe, and in the menu of the three dots of its header,
   shows it as a tab of the document area, without its header: where a document has its ways (Text, Canvas, ...) it
   has "Chat" and "History", and "New conversation" is an icon beside the breadcrumbs. Another document takes its place and its tab brings it back, with what
   is selected kept; the window keeps it there when it is opened again, and a place of the menu takes it back to the
   docks. It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, row } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
let failed = 0;
const assert = (ok, message) => {
  if (!ok) {
    throw new Error(message);
  }
};

async function test(name, body) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  try {
    await page.goto(site.url + 'ide/index.html?backend=browser');
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await row(page, 'Ingestion').waitFor();
    await body(page);
    assert(!errors.length, errors.join('\n'));
    console.log(`ok - ${name}`);
  } catch (error) {
    failed++;
    console.log(
      `not ok - ${name}\n  ${String(error?.stack ?? error)
        .split('\n')
        .join('\n  ')}`,
    );
  } finally {
    await context.close();
  }
}

const menuItem = (page, text) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${text}")`) }).first();
const stripeButton = page => page.locator('[data-tw="agent"]');
/* what the document area of the active group shows of the Agent: its tab, whether it is the one on, whether the tool
   window is in it, the buttons where a document has its ways, and whether the tool window is in a place of the docks */
const shown = page =>
  page.evaluate(() => {
    const panel = document.querySelector('[data-panel="agent"]');
    return {
      tab: [...document.querySelectorAll('#tabs .tab .tab-name')].some(name => name.textContent === 'Agent'),
      on: document.querySelector('#tabs .tab.on .tab-name')?.textContent === 'Agent',
      inDoc: !!panel && document.querySelector('#doc').contains(panel) && !panel.hidden,
      header: !!panel && getComputedStyle(panel.querySelector('.ph')).display !== 'none',
      buttons: [...document.querySelectorAll('#dm button')].map(button => button.textContent),
      side: [...document.querySelectorAll('#crumb-side [data-wb]')].map(button => button.title),
      ways: document.querySelectorAll('#dm [data-dm]').length,
      docked: !!panel?.closest('.dock-g'),
    };
  });
async function toDocument(page, from) {
  if (from === 'stripe') {
    await stripeButton(page).click({ button: 'right' });
  } else {
    await page.locator('[data-panel="agent"] [data-pm]').click();
  }
  await menuItem(page, 'Document panel').click();
  await page.waitForFunction(() => document.querySelector('#tabs .tab.on .tab-name')?.textContent === 'Agent');
}

await test('Document panel of the stripe button shows the Agent as a document, with Chat and History', async page => {
  const before = await shown(page);
  assert(!before.tab && !before.inDoc, 'the Agent starts among the docks');
  await toDocument(page, 'stripe');
  const now = await shown(page);
  assert(now.tab && now.on && now.inDoc && !now.docked, 'the Agent is the document that shows: ' + JSON.stringify(now));
  assert(!now.header, 'it shows no header of a tool window');
  assert(now.buttons.join() === 'Chat,History' && !now.ways, 'its buttons: ' + now.buttons.join());
  assert(now.side.join() === 'New conversation', 'beside the breadcrumbs: ' + now.side.join());
  assert(await page.locator('#dm button.on', { hasText: 'Chat' }).count(), 'Chat is on');
  assert(await stripeButton(page).evaluate(button => button.classList.contains('on')), 'its stripe button is on');
  await page.locator('#dm button', { hasText: 'History' }).click();
  await page.locator('#doc .ag-list').waitFor();
  assert(await page.locator('#dm button.on', { hasText: 'History' }).count(), 'History is on');
  await page.locator('#dm button', { hasText: 'Chat' }).click();
  await page.locator('#doc .ag-hello').waitFor();
  assert(await page.locator('#dm button.on', { hasText: 'Chat' }).count(), 'Chat is on again');
  await page.locator('#dm button', { hasText: 'History' }).click();
  await page.locator('#doc .ag-list').waitFor();
  await page.locator('#crumb-side [data-wb="New conversation"]').click();
  await page.locator('#doc .ag-hello').waitFor();
  assert(await page.locator('#dm button.on', { hasText: 'Chat' }).count(), 'a new conversation is a chat');
});

await test('Document panel of the three dots, another document in its place, and its tab back', async page => {
  await stripeButton(page).click();
  await page.locator('[data-panel="agent"]:not([hidden])').waitFor();
  await toDocument(page, 'dots');
  await row(page, 'Ingestion').click();
  await page.locator('#tabs .tab.on .tab-name', { hasText: 'Ingestion' }).waitFor();
  let now = await shown(page);
  assert(now.tab && !now.on && !now.inDoc && !now.docked, 'Ingestion took its place: ' + JSON.stringify(now));
  assert(!now.buttons.includes('History') && !now.side.length, 'Ingestion has its own ways, and nothing of the Agent');
  await page.locator('#tabs .tab', { hasText: 'Agent' }).click();
  await page.waitForFunction(() => document.querySelector('#tabs .tab.on .tab-name')?.textContent === 'Agent');
  now = await shown(page);
  assert(now.inDoc && now.buttons.join() === 'Chat,History' && now.side.length === 1, 'its tab brought it back');
  assert(await row(page, 'Ingestion').evaluate(one => one.classList.contains('sel')), 'Ingestion is still selected');
});

await test('the window keeps it as a document, and a place of the menu takes it back to the docks', async page => {
  await toDocument(page, 'stripe');
  /* the window is kept a moment after it changed */
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await page.locator('#tabs .tab', { hasText: 'Agent' }).click();
  await page.waitForFunction(() => document.querySelector('#tabs .tab.on .tab-name')?.textContent === 'Agent');
  assert((await shown(page)).inDoc, 'it came back as a document');
  await stripeButton(page).click({ button: 'right' });
  assert(await menuItem(page, 'Document panel').evaluate(item => item.classList.contains('dis')), 'not offered again');
  await menuItem(page, 'Right Top').click();
  await page.locator('#place-right-top [data-panel="agent"]:not([hidden])').waitFor();
  const now = await shown(page);
  assert(!now.tab && !now.inDoc && now.docked && now.header, 'it is a tool window again: ' + JSON.stringify(now));
});

await test('the Agent is split and moved to another group, never shown twice', async page => {
  await row(page, 'Ingestion').click();
  await page.locator('#tabs .tab.on .tab-name', { hasText: 'Ingestion' }).waitFor();
  await toDocument(page, 'stripe');
  await page.locator('#tabs .tab', { hasText: 'Agent' }).click({ button: 'right' });
  assert(!(await menuItem(page, 'Split Right').count()), 'Split Right would show it twice');
  await menuItem(page, 'Split and Move Right').click();
  await page.waitForFunction(() => document.querySelectorAll('#editors .ed-group').length === 2);
  const groups = await page.evaluate(() =>
    [...document.querySelectorAll('#editors .ed-group')].map(group => ({
      tabs: [...group.querySelectorAll('.open-documents .tab .tab-name')].map(name => name.textContent),
      agent: !!group.querySelector('.doc [data-panel="agent"]'),
      buttons: [...group.querySelectorAll('.seg button')].map(button => button.textContent),
      side: group.querySelectorAll('.side [data-wb]').length,
    })),
  );
  assert(
    !groups[0].tabs.includes('Agent') && !groups[0].agent,
    'the left group let go of it: ' + JSON.stringify(groups),
  );
  assert(!groups[0].buttons.includes('History') && !groups[0].side, 'the left group shows its own document');
  assert(groups[1].tabs.join() === 'Agent' && groups[1].agent, 'the right group shows it');
});

await browser.close();
await site.close();
process.exit(failed ? 1 : 0);
