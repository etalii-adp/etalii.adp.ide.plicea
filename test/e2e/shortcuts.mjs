/* The keyboard shortcuts work where the focus is, the same way everywhere (keys.ts, Peter 2026-12-19): node
   test/e2e/shortcuts.mjs

   A key runs the line of the menu of what has the focus that shows it, and otherwise the IDE's own command. On a causal
   loop diagram F2 renames what is selected, Delete deletes it and Ctrl+Z takes that back; after Undo drew the diagram
   anew and the focus fell to the page, Ctrl+A still selects every variable of the diagram, and Shift+F10 opens the menu
   of what is selected. A key typed into a field is the field's. In the Explorer F2 renames the item that is selected;
   Shift twice and Ctrl+Shift+F search from wherever the focus is. It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, row } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
const errors = [];
let failed = 0;
const fail = message => {
  throw new Error(message);
};
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const page = await context.newPage();
page.setDefaultTimeout(8000);
errorsTo(page, errors, /Failed to load resource|WebSocket connection/);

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
    console.log(`FAIL  ${name}: ${e.message}`);
  }
}
/* waits for a condition of the page, and says what is wrong where it does not come */
const until = (what, condition, arg) => page.waitForFunction(condition, arg, { timeout: 4000 }).catch(() => fail(what));
const focused = () =>
  page.evaluate(() => {
    const at = document.activeElement;
    return at
      ? `${at.tagName.toLowerCase()}${at.id ? '#' + at.id : ''}${[...at.classList].map(one => '.' + one).join('')}`
      : '';
  });
const variables = page.locator('#doc .km-loops .kn');
const chosen = page.locator('#doc .km-loops .kn.on');

await page.goto(`${site.url}ide/index.html?backend=browser`);
await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
await expand(page, 'Documentation');
await row(page, 'Data quality dynamics').dblclick();
await page.locator('#doc .km-loops').waitFor();
await page.locator('#dg-fit').click();
const all = await variables.count();

await test('causal loop: F2 renames the variable that is selected', async () => {
  await variables.first().click();
  await page.keyboard.press('F2');
  await page
    .locator('#doc .km-edit')
    .waitFor({ timeout: 3000 })
    .catch(async () => fail(`F2 opens no field, the focus is on ${await focused()}`));
  await page.keyboard.press('Escape');
});

await test('causal loop: a key typed into a field is the field’s', async () => {
  await variables.first().click();
  await page.keyboard.press('F2');
  await page.locator('#doc .km-edit').waitFor();
  await page.keyboard.press('ControlOrMeta+a');
  if ((await chosen.count()) > 1) {
    fail(`Ctrl+A in a field selected ${await chosen.count()} variables`);
  }
  const whole = await page
    .locator('#doc .km-edit')
    .evaluate(
      field => field.selectionStart === 0 && field.selectionEnd === field.value.length && field.value.length > 0,
    );
  if (!whole) {
    fail('Ctrl+A in a field does not select its text');
  }
  await page.keyboard.press('Escape');
});

await test('causal loop: Delete deletes and Ctrl+Z takes it back', async () => {
  await variables.first().click();
  await page.keyboard.press('Delete');
  await until('Delete deletes no variable', n => document.querySelectorAll('#doc .km-loops .kn').length === n, all - 1);
  await page.keyboard.press('ControlOrMeta+z');
  await until('Ctrl+Z takes no deletion back', n => document.querySelectorAll('#doc .km-loops .kn').length === n, all);
});

await test('causal loop: the keys still work where the focus fell to the page', async () => {
  await page.evaluate(() => {
    document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined;
  });
  await page.keyboard.press('ControlOrMeta+a');
  await until(
    `Ctrl+A selects ${await chosen.count()} of ${all} variables with the focus on the page`,
    n => document.querySelectorAll('#doc .km-loops .kn.on').length === n,
    all,
  );
  await page.keyboard.press('Escape');
});

await test('causal loop: Shift+F10 opens the menu of what is selected', async () => {
  await variables.first().click();
  await page.keyboard.press('Shift+F10');
  await page
    .locator('body > .menu')
    .waitFor({ timeout: 3000 })
    .catch(() => fail('Shift+F10 opens no menu'));
  await page.keyboard.press('Escape');
  await page.locator('body > .menu').waitFor({ state: 'detached' });
});

await test('Explorer: F2 renames the item that is selected', async () => {
  await row(page, 'Data quality dynamics').click();
  await page.keyboard.press('F2');
  await page
    .locator('#rn')
    .waitFor({ timeout: 3000 })
    .catch(async () => fail(`F2 in the Explorer opens no field, the focus is on ${await focused()}`));
  await page.keyboard.press('Escape');
});

await test('Shift twice and Ctrl+Shift+F search, wherever the focus is', async () => {
  await variables.first().click();
  await page.keyboard.press('Shift');
  await page.keyboard.press('Shift');
  await until('Shift twice puts the focus in no search', () => document.activeElement?.id === 'ex-q');
  await page.keyboard.press('Escape');
  await variables.first().click();
  await page.keyboard.press('ControlOrMeta+Shift+f');
  await until('Ctrl+Shift+F puts the focus in no search', () => document.activeElement?.id === 'ex-q');
  await page.keyboard.press('Escape');
});

await browser.close();
await site.close?.();
if (failed) {
  console.log(`shortcuts: ${failed} failed`);
  process.exit(1);
}
console.log('shortcuts: all passed');
