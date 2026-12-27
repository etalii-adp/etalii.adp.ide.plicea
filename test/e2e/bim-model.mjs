/* The BIM Model (src/tools/external/construction-bim-ifc):
   node test/e2e/bim-model.mjs

   The operations building of the Atlas Platform, an IFC file: its storeys and elements at the left and on the plan; a
   parameter changes what follows it, and Undo takes that back; a wall is drawn on the plan, a door is put in it, and
   the wall is removed with its door; an element is moved by its numbers and copied to another storey; and a model in
   ifcXML is opened and changed the same way. Nothing here looks at what the 3D view draws: a browser without WebGL
   still shows the plan, the rows and the Properties.
   It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, KEYS, quiet, row } from './page.mjs';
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
  if (process.env.ONLY && !name.includes(process.env.ONLY)) {
    return;
  }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  /* a browser without a graphics card says how it draws, which is no error of the page */
  errorsTo(page, errors, /Failed to load resource|WebGL|GPU stall|GL Driver/);
  try {
    await page.goto(`${site.url}ide/index.html?backend=browser`);
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await quiet(page);
    await page.locator('#tree .row').first().waitFor();
    await expand(page, 'Digital twin');
    await body(page);
    assert(!errors.length, errors.join('\n'));
    console.log(`ok - ${name}`);
  } catch (error) {
    failed++;
    console.log(
      `not ok - ${name}\n  ${String(error?.stack ?? error)
        .split('\n')
        .join(' | ')}\n  the page said: ${errors.join(' | ') || 'nothing'}`,
    );
  } finally {
    await context.close();
  }
}

const open = async (page, name) => {
  await row(page, name).dblclick();
  await page.locator('#doc .bim-plan[data-ready]').waitFor();
  await page.locator('#doc .bim-room[data-ready]').waitFor();
  await page.locator('#crumb-side select[aria-label="Views"]').selectOption('plan');
  await quiet(page);
};
const rows = (page, name) => page.locator('#doc .bim-row', { has: page.getByText(name, { exact: true }) });
const drawn = page => page.locator('#doc .bim-paper [data-el]');
const tab = (page, label) => page.locator('#doc .bim-outline').getByRole('tab', { name: label }).click();
const field = (page, label) =>
  page.locator('[data-panel="properties"]').locator(`input[aria-label^="${label}"], input[data-f^="${label}"]`).first();
const menuItem = (page, label) => page.locator('body > .menu > .mi', { hasText: new RegExp(`^\\s*${label}`) }).first();
/* until something holds */
const until = async (page, holds, what) => {
  const end = Date.now() + 10000;
  while (!(await holds())) {
    if (Date.now() > end) {
      throw new Error(what);
    }
    await page.waitForTimeout(50);
  }
};
const type = async (page, label, value) => {
  await field(page, label).fill(value);
  await field(page, label).press('Enter');
  await quiet(page);
};
/* clicks on the plan, at a place in metres */
const at = async (page, x, y) => {
  const paper = page.locator('#doc .bim-paper');
  const box = await paper.boundingBox();
  const [k, left, top] = await paper.evaluate(one => [one.dataset.k, one.dataset.x, one.dataset.y].map(Number));
  const [px, py] = [box.x + left + x * k, box.y + top - y * k];
  await page.mouse.move(px - 2, py);
  await page.mouse.move(px, py);
  await page.mouse.click(px, py);
  await page.waitForTimeout(100);
};

await test('the Toolbox and the Properties show the icon the Explorer has for a document', async page => {
  await open(page, 'Operations building');
  /* the first drawing of a row is the arrow that folds it */
  const explorer = await row(page, 'Operations building').locator('svg.i').last().innerHTML();
  for (const head of ['.tx-for', '.pg-head']) {
    const shown = await page.locator(`${head} svg.i`).first().innerHTML();
    assert(shown === explorer, `${head} draws ${shown} and the Explorer ${explorer}`);
  }
});

await test('a parameter changes everything that follows it, and Undo takes that back', async page => {
  await open(page, 'Operations building');
  await rows(page, 'Offices').getByText('at 3.6 m').waitFor();
  await tab(page, 'Parameters');
  await rows(page, 'FloorHeight').click();
  await type(page, 'Value', '4');
  await tab(page, 'Model');
  await rows(page, 'Offices').getByText('at 4 m').waitFor();
  await rows(page, 'Roof').first().getByText('at 8 m').waitFor();
  await rows(page, 'Corridor wall').getByText('15.84 × 3.75 m').waitFor();
  await rows(page, 'Corridor wall').click();
  await rows(page, 'Corridor wall').focus();
  await page.keyboard.press(`${KEYS.mod}+z`);
  await rows(page, 'Offices').getByText('at 3.6 m').waitFor();
  await rows(page, 'Corridor wall').getByText('15.84 × 3.35 m').waitFor();
});

await test('a wall is drawn on the plan with a door in it, and is removed with its door', async page => {
  await open(page, 'Operations building');
  const before = await drawn(page).count();
  await page.locator('#doc .bim-paper').hover();
  await page.mouse.wheel(0, 500);
  await quiet(page);
  await page.locator('#toolbox').getByText('Wall', { exact: true }).click();
  await at(page, 2, -4);
  await at(page, 8, -4);
  await until(page, async () => (await drawn(page).count()) === before + 1, 'no wall was drawn');
  await page.keyboard.press('Escape');
  await page.keyboard.press('d');
  await at(page, 5, -4);
  await until(page, async () => (await drawn(page).count()) === before + 2, 'no door was put in the wall');
  await page.keyboard.press('Escape');
  await at(page, 3, -4);
  await until(page, async () => (await field(page, 'Length').inputValue()) === '6', 'the wall is not six metres long');
  await page.keyboard.press('Delete');
  await until(page, async () => (await drawn(page).count()) === before, 'the wall or its door is still there');
});

await test('an element is moved by its numbers and copied to another storey from its menu', async page => {
  await open(page, 'Operations building');
  await rows(page, 'Operator desk 1').click();
  await type(page, 'X', '2.5');
  await rows(page, 'Operator desk 1').click({ button: 'right' });
  await menuItem(page, 'Copy to Storey').hover();
  await page.locator('.menu').getByText('Offices', { exact: true }).locator('visible=true').click();
  await until(
    page,
    async () => (await page.locator('#doc .bim-row', { hasText: 'Operator desk' }).count()) === 4,
    'the desk was not copied',
  );
  await rows(page, 'Operator desk 4').waitFor();
  await until(page, async () => (await field(page, 'X').inputValue()) === '2.5', 'the copy stands elsewhere');
});

await test('a model in ifcXML is changed as one in STEP is', async page => {
  await open(page, 'Cable house');
  await tab(page, 'Parameters');
  await rows(page, 'Height').click();
  await type(page, 'Value', '3');
  await tab(page, 'Model');
  await rows(page, 'South wall').getByText('5 × 3 m').waitFor();
});

await browser.close();
await site.close();
console.log(failed ? `${failed} failed` : 'bim-model: all passed');
process.exit(failed ? 1 : 0);
