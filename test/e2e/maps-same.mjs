/* The maps of the examples beside the online version (spec 097, phase 3): node test/e2e/maps-same.mjs [name]. Each map view,
   each GeoJSON data and the mind map of the examples is opened in the online version and in a real workspace on a clone, and
   what the document area draws of it is compared element for element. A difference names the document, the element
   and what each of the two draws there. The tiles of a map are answered here, the same to both. */
import '../git-settings.mjs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { expand, row } from './page.mjs';
import { assert, cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';
import { serve } from './serve.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);
const site = await serve(resolve('dist/pages'));

/* how long a document may take to be drawn the same in both */
const DRAWN = 5000;
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
/* a page that gets its tiles from this test */
async function pageWithTiles(another, errors) {
  const page = await newPage(await another(), errors);
  await page.route('https://tile.openstreetmap.org/**', route =>
    route.fulfill({ contentType: 'image/png', body: PIXEL }),
  );
  return page;
}
const drawn = page => page.waitForFunction(() => document.documentElement.classList.contains('ready'));
/* the online version with the Atlas example, which is the project it opens with */
async function onlineOfAtlas(another, errors) {
  const page = await pageWithTiles(another, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await drawn(page);
  return page;
}
/* the online version with a copy of the knowledge management example, which the wizard makes */
async function onlineOfCharging(another, errors) {
  const page = await pageWithTiles(another, errors);
  await page.goto(site.url + 'projects/index.html?backend=browser');
  await drawn(page);
  await page.locator('#pj-new').click();
  await page.waitForURL(/\/wizard\//);
  await drawn(page);
  await page.locator('[data-example="knowledge"]').dblclick();
  await page.locator('.wz [data-next]').click();
  /* where its repository goes: Not now (spec 106) */
  await page.locator('.wz [data-next]').click();
  await page.waitForURL(/ide/);
  await drawn(page);
  /* the examples of the online version hold the knowledge example already, so its copy is named with a number after it
     (etalii.adp spec 109): its root is opened by the name it has */
  const root = (await page.locator('#tree .row .nm').first().innerText()).trim();
  await expand(page, root);
  return page;
}
/* a real workspace: a program of its own with a clone of an example open in the IDE */
async function workspaceOf(another, errors, example) {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, example);
  const page = await pageWithTiles(another, errors);
  await inIde(page, program, clone.folder);
  return { program, clone, page };
}
/* opens a document from the Explorer, under the rows that lead to it */
async function openDocument(page, name, under) {
  for (const level of under) {
    await expand(page, level);
  }
  await row(page, name).dblclick();
  await page.locator('#tabs .on', { hasText: name }).waitFor();
  await page.locator('#doc .tool').waitFor();
}
/* What the document area draws, element for element: each element with its name, its classes, the attributes that say
   what it is and where it is drawn, and the text that is its own. */
const elements = page =>
  page.evaluate(() => {
    const SAID = [
      'data-el',
      'data-f',
      'd',
      'points',
      'x',
      'y',
      'x1',
      'y1',
      'x2',
      'y2',
      'cx',
      'cy',
      'r',
      'rx',
      'ry',
      'width',
      'height',
      'transform',
      'viewBox',
      'style',
      'src',
      'href',
      'title',
      'aria-label',
      'value',
      'type',
      'disabled',
      'colspan',
    ];
    return [...document.querySelectorAll('#doc *')].map(element => {
      const own = [...element.childNodes]
        .filter(node => node.nodeType === Node.TEXT_NODE)
        .map(node => node.textContent.trim())
        .filter(Boolean)
        .join(' ');
      const said = SAID.filter(name => element.hasAttribute(name))
        .map(name => `${name}="${element.getAttribute(name)}"`)
        .join(' ');
      const field = element.matches('input, textarea, select') ? ` holds "${element.value}"` : '';
      return `<${element.localName}${element.getAttribute('class') ? ` class="${element.getAttribute('class')}"` : ''}${said ? ' ' + said : ''}>${own}${field}`;
    });
  });
/* the first element two drawings differ in, as words */
function difference(real, example) {
  const at = real.findIndex((element, index) => element !== example[index]);
  if (at < 0 && real.length === example.length) {
    return '';
  }
  const index = at < 0 ? Math.min(real.length, example.length) : at;
  return `element ${index + 1} of ${real.length} and ${example.length}: a real workspace draws ${real[index] ?? 'nothing'} where the online version draws ${example[index] ?? 'nothing'}`;
}
/* waits until both draw the same, and says where they differ when they do not; two pages that have drawn only the
   first element of a map so far are the same too, so both are waited for until they draw more (FEW) */
const FEW = 20;
async function same(name, page, inBrowser) {
  const until = Date.now() + DRAWN;
  for (;;) {
    const [real, example] = [await elements(page), await elements(inBrowser)];
    const differs = difference(real, example);
    if (!differs && real.length > FEW) {
      return real;
    }
    assert(
      Date.now() < until,
      `${name} is not drawn as in the online version within ${DRAWN} ms, at ${differs || `${real.length} elements on both`}`,
    );
    await page.waitForTimeout(100);
  }
}

const ATLAS = [
  ['Grid map', 'Data analysis', 'Maps'],
  ['Open outages', 'Data analysis', 'Maps'],
  ['Loaded transformers', 'Data analysis', 'Maps'],
  ['Around Lage Weide', 'Data analysis', 'Maps'],
  ['Regions', 'Data analysis', 'Map data'],
  ['Substations', 'Data analysis', 'Map data'],
  ['Feeders', 'Data analysis', 'Map data'],
  ['Transformers', 'Data analysis', 'Map data'],
  ['Outages', 'Data analysis', 'Map data'],
];

await test('each of the four map views and the five GeoJSON data of the Atlas example is drawn in a real workspace as in the online version, element for element', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await workspaceOf(another, errors, 'atlas-platform');
  try {
    const inBrowser = await onlineOfAtlas(another, errors);
    await expand(page, 'Atlas Platform');
    for (const [name, ...under] of ATLAS) {
      await openDocument(page, name, under);
      await openDocument(inBrowser, name, under);
      const real = await same(name, page, inBrowser);
      assert(real.length > FEW, `${name} draws ${real.length} elements.`);
      assert(!real.some(element => element.includes('class="code"')), `${name} shows as text.`);
    }
    equal(
      clone.git('status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean),
      [],
      'what git says changed after every map was opened beside the online version',
    );
  } finally {
    await program.stop();
  }
});

await test('the mind map of the Smart Charging Strategy example is drawn in a real workspace as in the online version, element for element', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await workspaceOf(another, errors, 'smart-charging-strategy');
  try {
    const inBrowser = await onlineOfCharging(another, errors);
    await expand(page, 'Smart Charging Strategy');
    await openDocument(page, 'Charging options', ['Explore']);
    await openDocument(inBrowser, 'Charging options', ['Explore']);
    const real = await same('Charging options', page, inBrowser);
    assert(real.length > FEW, `Charging options draws ${real.length} elements.`);
    assert(!real.some(element => element.includes('class="code"')), 'Charging options shows as text.');
    equal(
      clone.git('status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean),
      [],
      'what git says changed after the mind map was opened beside the online version',
    );
  } finally {
    await program.stop();
  }
});

await site.close();
await browser.close();
process.exit(done('tests of the maps of the examples beside the online version'));
