/* The designers of a solution and of a project in .NET, Node.js, Python and Rust line up: node
   test/e2e/code-designers-look.mjs

   It opens a solution and a project of each language of the Atlas Platform in the online version and measures every
   page of their designers, in a wide window and in a narrow one: every field starts where the page's fields start,
   every tick at the start of its field, each cell of a list and of the rows that add to it at one column's edge, and
   every button of a list in the last column, all as wide and ending on one line.

   It needs dist/ (npm run build) and exits with 0 when all of them do. */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, row, viewAs } from './page.mjs';
import { serve } from './serve.mjs';

const CODE = 'Applications';
const DESIGNERS = [
  { files: true, paths: [['Grid Loss Explorer'], ['Grid Loss Explorer', 'src', 'Atlas.Grid.Viewer']] },
  {
    paths: [
      ['Outage Dashboard', 'atlas-outages'],
      ['Outage Dashboard', 'Packages', 'outage-service'],
    ],
  },
  { files: true, paths: [['Load Forecast Studio'], ['Load Forecast Studio', 'applications', 'forecast-studio']] },
  {
    paths: [
      ['Smart Meter Hub', 'atlas-meters'],
      ['Smart Meter Hub', 'Crates', 'meter-service'],
    ],
  },
];
const WIDTHS = [1500, 900];

/* what is out of line on the page that shows, in words */
const outOfLine = tool => {
  const wrong = [];
  const box = element => element.getBoundingClientRect();
  const same = (what, elements, edge) => {
    const at = [...new Set(elements.map(one => Math.round(box(one)[edge])))];
    if (at.length > 1) {
      wrong.push(`${what}: ${edge} at ${at.join(', ')}`);
    }
  };
  const form = tool.querySelector('.form');
  same('the headings, labels and lists', [...form.querySelectorAll('h3, .fl > span, .cd-list')], 'left');
  same('the fields', [...form.querySelectorAll('.fl > :not(span)')], 'left');
  same('the fields', [...form.querySelectorAll('.fl > .in')], 'right');
  const buttons = [...form.querySelectorAll('.cd-list tr > td:last-child > .btn, .cd-add > .btn')];
  same('the buttons', buttons, 'left');
  same('the buttons', buttons, 'right');
  for (const list of form.querySelectorAll('.cd-list')) {
    const rows = [...list.querySelectorAll('tr, .cd-add')];
    const edges = new Set(
      getComputedStyle(rows[0])
        .gridTemplateColumns.split(' ')
        .reduce((starts, width) => [...starts, starts.at(-1) + Number.parseFloat(width) + 10], [box(rows[0]).left])
        .map(Math.round),
    );
    for (const cell of rows.flatMap(one => [...one.children])) {
      const inside = cell.querySelector(':scope > .in, :scope > .btn') ?? cell;
      if (!edges.has(Math.round(box(inside).left))) {
        wrong.push(`"${inside.getAttribute('aria-label') ?? inside.textContent}" starts at no column of its list`);
      }
      if (inside.scrollWidth > inside.clientWidth + 1 && inside.matches('.btn')) {
        wrong.push(`"${inside.textContent}" does not fit its button`);
      }
    }
  }
  return wrong;
};

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
const errors = [];
let pages = 0;

const measure = async ({ files, paths }) => {
  const context = await browser.newContext({ viewport: { width: WIDTHS[0], height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  await page.goto(site.url + 'projects/index.html?backend=browser');
  await page.locator('.pj-row', { hasText: 'Atlas Platform' }).first().dblclick();
  await page.locator('#tree .row .nm', { hasText: 'Atlas Platform' }).first().waitFor();
  await expand(page, CODE);
  for (const path of paths) {
    const name = path.at(-1);
    if (files) {
      await viewAs(page, path[0], 'File System');
    }
    for (const folder of path.slice(0, -1)) {
      await expand(page, folder);
    }
    await row(page, name).dblclick();
    await page.locator('#tabs .on', { hasText: name }).waitFor();
    const tabs = page.locator('#doc .tool.cd > .tabs .tab');
    await tabs.first().waitFor();
    for (let at = 0; at < (await tabs.count()); at++) {
      await tabs.nth(at).click();
      const title = (await tabs.nth(at).innerText()).trim();
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        const wrong = await page.locator('#doc .tool.cd').evaluate(outOfLine);
        errors.push(...wrong.map(one => `${name}, ${title}, ${width} wide: ${one}`));
        pages++;
      }
      await page.setViewportSize({ width: WIDTHS[0], height: 900 });
    }
  }
  await context.close();
};

try {
  await Promise.all(DESIGNERS.map(measure));
} catch (error) {
  errors.push(String(error.message).split('\n').slice(0, 6).join('\n'));
}
await browser.close();
await site.close();

if (errors.length) {
  console.log(`FAIL  the designers of solutions and projects do not line up\n      ${errors.join('\n      ')}`);
  process.exit(1);
}
console.log(`ok    the designers of solutions and projects line up: ${pages} pages measured`);
