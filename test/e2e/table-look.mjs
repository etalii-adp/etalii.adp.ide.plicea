/* The look of the knowledge table, held to a record (spec 098, FR-028, SC-005):
   node test/e2e/table-look.mjs [--write]

   It opens the four tables of the Smart Charging Strategy example in the online version, in the dark and in the light theme,
   and reads what the browser computed for the parts a table is drawn of: its tabs, a chip, a header, a row, a cell of
   every type the example has, a tag, the row for a new one and the sums. Fonts, colours, spacing and radii, and no
   size that depends on the text or the window. What it reads is compared with test/golden/table-look.json; --write
   writes the record anew, for a change of the look that is meant.

   It needs dist/ (npm run build) and exits with 0 when the look is the record. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, row } from './page.mjs';
import { serve } from './serve.mjs';

const RECORD = resolve('test/golden/table-look.json');
const write = process.argv.includes('--write');

const TABLES = ['Risks', 'Technologies', 'Stakeholders', 'Milestones'];
const THEMES = ['dark', 'light'];
/* the parts of a table, each by the first element that is one */
const PARTS = {
  'the bar of the views': '.km-views',
  'a view': '.km-view:not(.on)',
  'the view that shows': '.km-view.on',
  'the button that adds a view': '#km-view',
  'a chip that says what a view does': '.km-views .chip',
  'the sheet': 'table.km-sheet',
  'a header': 'thead th',
  'a row': 'tbody tr:not(.km-new):not(.km-sums)',
  'a cell': 'tbody tr:not(.km-new):not(.km-sums) td',
  'the title of a row': 'tbody .in.cell.ttl',
  'a text': 'tbody .t-text .in.cell:not(.ttl)',
  'a number': 'tbody .in.cell.num',
  'a date': 'tbody .t-date .in.cell',
  'a checkbox': 'tbody .t-checkbox input',
  'a selection': 'tbody select.km-pick:not(.none)',
  'a tag': 'tbody .t-multipleSelection .pill',
  'a relation': 'tbody .km-rel',
  'a link': 'tbody .kl',
  'the row for a new one': 'tr.km-new td',
  'a sum': 'tr.km-sums td',
};
/* what is read of each part */
const READ = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'lineHeight',
  'letterSpacing',
  'textAlign',
  'textTransform',
  'color',
  'backgroundColor',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'marginTop',
  'marginRight',
  'marginBottom',
  'marginLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'borderTopStyle',
  'borderBottomStyle',
  'borderTopColor',
  'borderRightColor',
  'borderBottomColor',
  'borderLeftColor',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomRightRadius',
  'borderBottomLeftRadius',
  'columnGap',
  'rowGap',
  'opacity',
  'boxShadow',
];

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const page = await context.newPage();
page.setDefaultTimeout(5000);
const errors = [];
errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
const ready = () => page.waitForFunction(() => document.documentElement.classList.contains('ready'));

const look = {};
let failed = '';
try {
  /* a copy of the example, made with the wizard as a person makes one, in the storage in the browser, which keeps it across the pages as the program does */
  await page.goto(site.url + 'projects/index.html?backend=browser');
  await ready();
  await page.locator('#pj-new').click();
  await page.waitForURL(/\/wizard\//);
  await ready();
  await page.locator('.wz').waitFor();
  await page.locator('[data-example="knowledge"]').dblclick();
  await page.locator('.wz [data-next]').click();
  /* where its repository goes: Not now (spec 106) */
  await page.locator('.wz [data-next]').click();
  await page.waitForURL(/ide/);
  await ready();
  await expand(page, 'Knowledge');

  for (const table of TABLES) {
    await row(page, table).dblclick();
    await page.locator('#tabs .on', { hasText: table }).waitFor();
    await page.locator('#doc .tool .km-sheet tbody tr').first().waitFor();
    for (const theme of THEMES) {
      await page.evaluate(name => (document.documentElement.dataset.theme = name), theme);
      const read = await page.locator('#doc .tool').evaluate(
        (tool, { parts, keys }) => {
          const found = {};
          for (const [part, selector] of Object.entries(parts)) {
            const element = tool.querySelector(selector);
            if (!element) {
              continue;
            }
            const style = getComputedStyle(element);
            found[part] = Object.fromEntries(keys.map(key => [key, style[key]]));
          }
          return found;
        },
        { parts: PARTS, keys: READ },
      );
      (look[theme] ??= {})[table] = read;
    }
  }
  await page.evaluate(() => delete document.documentElement.dataset.theme);
  if (errors.length) {
    failed = errors.join('; ');
  }
} catch (error) {
  failed = String(error.message).split('\n').slice(0, 6).join('\n');
}
await browser.close();
await site.close();

if (failed) {
  console.log(`FAIL  the look of the knowledge table could not be read\n      ${failed}`);
  process.exit(1);
}
/* every part is read of at least one table, so a part that is no longer drawn is seen */
const missing = Object.keys(PARTS).filter(part => !TABLES.some(table => look.dark[table][part]));
if (missing.length) {
  console.log(`FAIL  no table of the example draws: ${missing.join(', ')}`);
  process.exit(1);
}
const text = JSON.stringify(look, null, 2) + '\n';
if (write) {
  writeFileSync(RECORD, text);
  console.log(`Written: ${RECORD}`);
  process.exit(0);
}
if (!existsSync(RECORD)) {
  console.log(`FAIL  there is no record of the look: write it with node test/e2e/table-look.mjs --write`);
  process.exit(1);
}
const kept = JSON.parse(readFileSync(RECORD, 'utf8'));
const differs = [];
for (const theme of THEMES) {
  for (const table of TABLES) {
    const [now, was] = [look[theme][table], kept[theme]?.[table] ?? {}];
    for (const part of new Set([...Object.keys(now), ...Object.keys(was)])) {
      for (const key of READ) {
        if (now[part]?.[key] !== was[part]?.[key]) {
          differs.push(
            `${theme}, ${table}, ${part}, ${key}: ${now[part]?.[key] ?? 'not drawn'}, and the record has ${was[part]?.[key] ?? 'none'}`,
          );
        }
      }
    }
  }
}
if (differs.length) {
  console.log(`FAIL  the look of the knowledge table is not the record, in ${differs.length} places`);
  for (const line of differs.slice(0, 20)) {
    console.log(`      ${line}`);
  }
  process.exit(1);
}
const parts = THEMES.length * TABLES.reduce((sum, table) => sum + Object.keys(look.dark[table]).length, 0);
console.log(`ok    the look of the knowledge table is the record: ${parts} parts in ${THEMES.length} themes`);
