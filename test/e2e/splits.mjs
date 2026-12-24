/* The document area split into groups of tabs, as a JetBrains IDE splits its editor (Peter, 2026-12-19): node
   test/e2e/splits.mjs

   Split Right from a tab's menu puts the document in a new group at the right, which is the active one; a press in
   the other group makes that one active, and the Explorer opens in the active group. A tab dragged to the bottom of a
   group splits it there and leaves its own group; the last tab of a group closes the group. Shift+Enter in the
   Explorer opens in the group at the right, Ctrl+\ splits right, Unsplit All brings every tab into one group, and the
   window keeps its groups when it is opened again. It needs dist/ (npm run build). */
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
/* the groups of the document area: for each, the names of its tabs, the one that shows, and whether it is active */
const groups = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('#editors .ed-group')].map(group => ({
      tabs: [...group.querySelectorAll('.open-documents .tab .tab-name')].map(name => name.textContent),
      on: group.querySelector('.open-documents .tab.on .tab-name')?.textContent ?? null,
      active: group.classList.contains('active'),
      ids: group.querySelector('.doc')?.id === 'doc' && !!group.querySelector('#tabs'),
    })),
  );
/* waits until the groups are as many as that, and answers them */
async function groupsAre(page, count) {
  await page.waitForFunction(n => document.querySelectorAll('#editors .ed-group').length === n, count);
  return groups(page);
}
/* how the groups stand side by side or one above the other: the side of every split, from the outside in */
const sides = page =>
  page.evaluate(() => [...document.querySelectorAll('#editors .ed-split')].map(split => split.dataset.side));
/* opens an item from the Explorer in the active group */
async function open(page, name) {
  await row(page, name).click();
  await page.locator('#tabs .tab.on .tab-name', { hasText: name }).waitFor();
}
async function splitRight(page, name) {
  await page.locator('#tabs .tab', { hasText: name }).click({ button: 'right' });
  await menuItem(page, 'Split Right').click();
}

await test('Split Right puts the document in a new active group at the right', async page => {
  await open(page, 'Ingestion');
  await splitRight(page, 'Ingestion');
  const [left, right] = await groupsAre(page, 2);
  assert((await sides(page)).join() === 'right', 'the groups stand side by side');
  assert(left.tabs.includes('Ingestion') && left.on === 'Ingestion' && !left.active, 'the left group keeps it');
  assert(right.tabs.join() === 'Ingestion' && right.active && right.ids, 'the right group shows it and is active');
  const [one, other] = await page
    .locator('#editors .ed-group')
    .evaluateAll(all => all.map(g => g.getBoundingClientRect()));
  assert(Math.abs(one.width - other.width) < 8 && one.right <= other.left + 4, 'each takes half, side by side');
});

await test('a press in a group makes it the active one, and the Explorer opens in it', async page => {
  await open(page, 'Ingestion');
  await splitRight(page, 'Ingestion');
  await groupsAre(page, 2);
  const box = await page.locator('#editors .ed-group').first().locator('.doc').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height - 30);
  await page.waitForFunction(() => document.querySelector('#editors .ed-group')?.classList.contains('active'));
  await open(page, 'Ontology');
  const [left, right] = await groups(page);
  assert(left.on === 'Ontology' && left.active && left.ids, 'the left group opened it and has the ids');
  assert(right.on === 'Ingestion' && !right.tabs.includes('Ontology'), 'the right group shows what it showed');
});

await test('a tab dragged to the bottom of a group splits it there; the last tab of a group closes it', async page => {
  await open(page, 'Ingestion');
  await open(page, 'Ontology');
  const tab = await page.locator('#tabs .tab', { hasText: 'Ontology' }).boundingBox();
  const doc = await page.locator('#doc').boundingBox();
  await page.mouse.move(tab.x + tab.width / 2, tab.y + tab.height / 2);
  await page.mouse.down();
  await page.mouse.move(doc.x + doc.width / 2, doc.y + doc.height / 2, { steps: 5 });
  await page.mouse.move(doc.x + doc.width / 2, doc.y + doc.height - 20, { steps: 5 });
  await page.locator('.ed-drop').waitFor();
  await page.mouse.up();
  const [top, bottom] = await groupsAre(page, 2);
  assert((await sides(page)).join() === 'down', 'the groups stand one above the other');
  assert(!top.tabs.includes('Ontology') && top.on === 'Ingestion', 'the tab left its group');
  assert(bottom.tabs.join() === 'Ontology' && bottom.active, 'the new group below has it and is active');
  assert(!(await page.locator('.ed-drop').count()), 'the mark of the drop is gone');
  await page.locator('#tabs .tab', { hasText: 'Ontology' }).locator('.x').click();
  const [only] = await groupsAre(page, 1);
  assert(only.active && only.ids && only.on === 'Ingestion', 'the group above is all there is, and active');
});

await test('Shift+Enter in the Explorer opens in the group at the right, and Ctrl+\\ splits right', async page => {
  await open(page, 'Ingestion');
  await row(page, 'Ontology').click();
  await page.keyboard.press('Shift+Enter');
  let [left, right] = await groupsAre(page, 2);
  assert(right.active && right.on === 'Ontology', 'a new group at the right opened it');
  await page.locator('#editors .ed-group').first().locator('.tab', { hasText: 'Ingestion' }).click();
  await row(page, 'Schemas').click();
  await page.keyboard.press('Shift+Enter');
  [left, right] = await groupsAre(page, 2);
  assert(right.active && right.on === 'Schemas' && right.tabs.includes('Ontology'), 'the group at the right opened it');
  await page.locator('#doc').click({ position: { x: 40, y: 200 } });
  await page.keyboard.press('Control+Backslash');
  await groupsAre(page, 3);
  assert((await sides(page)).join() === 'right,right', 'three groups side by side');
});

await test('Unsplit All brings every tab into one group, and the window keeps its groups', async page => {
  await open(page, 'Ingestion');
  await splitRight(page, 'Ingestion');
  await open(page, 'Ontology');
  await groupsAre(page, 2);
  /* the window is kept a moment after it changed */
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
  const [left, right] = await groupsAre(page, 2);
  assert(left.tabs.includes('Ingestion') && !left.active, 'the left group came back');
  assert(right.active && right.on === 'Ontology' && right.ids, 'the right group came back as the active one');
  await page.locator('#menus button', { hasText: /^Window$/ }).click();
  await menuItem(page, 'Editor Tabs').click();
  await menuItem(page, 'Editor Tabs')
    .locator('.menu > .mi', { has: page.locator(':scope > span:text-is("Unsplit All")') })
    .first()
    .click();
  const [only] = await groupsAre(page, 1);
  assert(only.active && only.on === 'Ontology' && only.tabs.includes('Ingestion'), 'one group with every tab');
  assert(!(await sides(page)).length, 'no split is left');
});

await test("the splitter between groups looks like the docks' splitters, and dragging it gives one group more room", async page => {
  await open(page, 'Ingestion');
  await splitRight(page, 'Ingestion');
  await groupsAre(page, 2);
  /* the same bar as between the Explorer and the document area (Peter, 2026-12-19): its size, its cursor, nothing
     drawn until it is hovered, and the line under it is the border of the part at its right */
  /* in the dark theme, where the editor's background is the docks' border colour */
  await page.emulateMedia({ colorScheme: 'dark' });
  const looks = await page.evaluate(() => {
    const of = element => {
      const style = getComputedStyle(element);
      return [style.width, style.cursor, style.backgroundColor, style.opacity, style.zIndex].join(' ');
    };
    const bar = document.querySelector('#editors .ed-splitter');
    return {
      bar: of(bar),
      dock: of(document.querySelector('.split[data-split="left"]')),
      /* a thin line that shows on the editor's background, in either theme (Peter, 2026-12-19) */
      line: [
        getComputedStyle(bar.nextElementSibling).borderLeftWidth,
        getComputedStyle(bar.nextElementSibling).borderLeftColor,
      ],
      editor: getComputedStyle(document.querySelector('#editors')).backgroundColor,
    };
  });
  assert(looks.bar === looks.dock, `the splitter looks like ${looks.bar}, the docks' like ${looks.dock}`);
  assert(looks.line[0] === '1px', `the line between the groups is ${looks.line[0]} wide`);
  assert(looks.line[1] !== looks.editor, `the line between the groups is the editor's own colour, ${looks.editor}`);
  const bar = await page.locator('#editors .ed-splitter').boundingBox();
  const width = () =>
    page
      .locator('#editors .ed-group')
      .first()
      .evaluate(group => group.offsetWidth);
  const was = await width();
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width / 2 - 120, bar.y + bar.height / 2, { steps: 6 });
  await page.mouse.up();
  const now = await width();
  assert(Math.abs(was - 120 - now) < 8, `the left group went from ${was} px to ${now} px, not 120 px narrower`);
});

await browser.close();
await site.close();
process.exit(failed ? 1 : 0);
