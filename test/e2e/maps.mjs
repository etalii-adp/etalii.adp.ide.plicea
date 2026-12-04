/* The map views and the GeoJSON data of a clone in a browser on the program: node test/e2e/maps.mjs [name]. They open
   in their own tools, as in the showcase, and read their files; what is changed in a tool is that change in its file
   and nothing else, a change in a terminal shows, and a file its tool cannot read says so and is repaired as text. */
import '../git-settings.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { expand, row } from './page.mjs';
import { assert, cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

/* within how long a change shows (SC-005) */
const SOON = 1000;
const DATA = 'data-analysis/map-data/transformers.geojson';
const MAP = 'data-analysis/maps/loaded-transformers.gmap';

/* the tiles are not asked of OpenStreetMap in a test: each is answered here, and how it was asked for is kept */
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
/* a program of its own with a clone of the example open in the IDE */
async function atlas(another, errors) {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, 'atlas-platform');
  const page = await newPage(await another(), errors);
  const tiles = [];
  await page.route('https://tile.openstreetmap.org/**', async route => {
    const headers = await route.request().allHeaders();
    tiles.push({ referer: headers.referer, fresh: `${headers['cache-control'] ?? ''} ${headers.pragma ?? ''}`.trim() });
    return route.fulfill({ contentType: 'image/png', body: PIXEL });
  });
  await inIde(page, program, clone.folder);
  return { program, clone, page, tiles };
}
const text = (clone, path) => readFile(join(clone.folder, path), 'utf8');
/* waits until a file of the clone is as somebody expects it */
async function onDisk(clone, path, is, within = 3000) {
  const until = Date.now() + within;
  for (;;) {
    const now = await text(clone, path);
    if (is(now)) return now;
    assert(Date.now() < until, `${path} is not as expected within ${within} ms: ${JSON.stringify(now.slice(-200))}`);
    await new Promise(next => setTimeout(next, 25));
  }
}
const status = clone => clone.git('status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean);
/* the lines git diff takes away and adds, without what it says of the file */
const changedLines = (clone, path) =>
  clone
    .git('diff', '--', path)
    .split('\n')
    .filter(line => /^[-+]/.test(line) && !/^(---|\+\+\+)/.test(line));

const openTool = async (page, name) => {
  await row(page, name).dblclick();
  await page.locator('#tabs .on', { hasText: name }).waitFor();
  await page.locator('#doc .tool').waitFor();
};
const properties = async page => {
  if (await page.locator('[data-panel="properties"]').isHidden()) await page.locator('[data-tw="properties"]').click();
  return page.locator('[data-panel="properties"]');
};
const field = (page, label) => page.locator(`[data-panel="properties"] [data-f="${label}"]`).first();
const typeIn = async (page, label, value) => {
  await field(page, label).fill(value);
  await field(page, label).press('Enter');
};
const mark = (page, element) => page.locator(`#doc [data-el="${element}"]`);
const countOf = (page, selector) => page.locator(`#doc ${selector}`).count();
/* what a map view of the transformers draws */
const drawn = async page =>
  `${await countOf(page, '[data-el^="f.0."]')} loaded, ${await countOf(page, '[data-el^="f.1."]')} other, ${await countOf(page, '.gm-line')} feeders, ${await countOf(page, '[data-el^="f.3."]')} substations`;
const draws = (page, what) =>
  page.waitForFunction(
    async expected => {
      const count = selector => document.querySelectorAll(`#doc ${selector}`).length;
      return (
        `${count('[data-el^="f.0."]')} loaded, ${count('[data-el^="f.1."]')} other, ${count('.gm-line')} feeders, ${count('[data-el^="f.3."]')} substations` ===
        expected
      );
    },
    what,
    { timeout: SOON },
  );

await test('a map view of a clone opens as a map and its data as a table, read from their files, and a change in a tool is that change in its file, which Undo takes back', async ({
  another,
  errors,
}) => {
  const { program, clone, page, tiles } = await atlas(another, errors);
  try {
    /* the level that holds the data stays closed: a map finds the data its layers name wherever it is */
    await expand(page, 'Atlas Platform');
    await expand(page, 'Data analysis');
    await expand(page, 'Maps');
    await openTool(page, 'Loaded transformers');
    await page.locator('#doc .gm-map .gm-point').first().waitFor();
    equal(await drawn(page), '4 loaded, 8 other, 8 feeders, 4 substations', 'what the map draws');
    equal(
      (await page.locator('#doc #gm-layers .gm-called').allInnerTexts()).join(),
      'Transformers at 80 % and more,Other transformers,Feeders,Substations',
      'the layers the map names, in their order',
    );
    await page.waitForFunction(() => document.querySelectorAll('#doc .gm-tiles img').length > 0);
    /* a tile is asked for as the tile usage policy of OpenStreetMap asks it of a page: it says which site asks, by
       the address of the program alone and nothing of the project, and it does not ask for a copy that skips what
       the browser kept. Beside its tiles, a page of the program still tells no other site where it comes from. */
    for (let tries = 0; !tiles.length && tries < 100; tries++) await page.waitForTimeout(20);
    equal(
      [...new Set(tiles.map(tile => tile.referer))].join(),
      `${new URL(page.url()).origin}/`,
      'who asks for a tile',
    );
    equal([...new Set(tiles.map(tile => tile.fresh))].join(), '', 'a tile asked for past what the browser kept');
    equal(
      (await page.request.get(page.url())).headers()['referrer-policy'],
      'no-referrer',
      'what a page of the program tells another site',
    );

    /* from here on it is watched whether the map is ever gone from the document area */
    await page.evaluate(() => {
      window.blank = 0;
      new MutationObserver(() => {
        if (!document.querySelector('#doc .gm-map')) window.blank++;
      }).observe(document.querySelector('#doc'), { childList: true, subtree: true });
    });
    /* the Properties change a layer, and the file of the map is another by that line alone */
    await page.locator('#doc #gm-layer').selectOption({ label: 'Other transformers' });
    await properties(page);
    await field(page, 'Colour').selectOption('green');
    await page.locator('#doc .gm-point.c-green').first().waitFor();
    await onDisk(clone, MAP, now => now.includes('"colour": "green"'));
    equal(changedLines(clone, MAP), ['-      "colour": "muted",', '+      "colour": "green",'], 'what the map changed');
    equal(status(clone), [` M ${MAP}`], 'what git says changed after a layer got another colour');
    /* and the map goes on showing: its own file being written does not blank it */
    equal(await drawn(page), '4 loaded, 8 other, 8 feeders, 4 substations', 'what the map draws after it was written');
    await page.locator('#doc .gm-map').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('Control+z');
    const was = clone.git('show', `HEAD:${MAP}`);
    await onDisk(clone, MAP, now => now === was);
    equal(status(clone), [], 'what git says changed after Undo');
    await page.locator('#doc .gm-point.c-muted').first().waitFor({ timeout: SOON });
    await page.waitForTimeout(300);
    equal(await page.evaluate(() => window.blank), 0, 'how often the map was gone while its own file was written');

    /* the data opens as the table of its features, and a value that is typed is that value in the file */
    await expand(page, 'Map data');
    await openTool(page, 'Transformers');
    await page.locator('#doc #gd-features').waitFor();
    equal(await countOf(page, '#gd-features tbody tr'), 12, 'how many features the table has');
    equal(
      (await page.locator('#doc #gd-features th').allInnerTexts()).join(),
      'Name,Geometry,feeder,rating,load,installed',
      'the columns of the table',
    );
    await mark(page, 'f.t-1003').click();
    await properties(page);
    equal(await field(page, 'rating').inputValue(), '250', 'what the Properties show of a feature');
    await typeIn(page, 'load', '91');
    await page.locator('#doc [data-el="f.t-1003"] td', { hasText: '91' }).waitFor();
    await onDisk(clone, DATA, now => now.includes('"load": 91'));
    equal(changedLines(clone, DATA), ['-        "load": 47,', '+        "load": 91,'], 'what the table changed');
    equal(status(clone), [` M ${DATA}`], 'what git says changed after a value was typed');

    /* the map that is open reads the data again: one transformer more is loaded */
    await page.locator('#tabs .tab', { hasText: 'Loaded transformers' }).click();
    await draws(page, '5 loaded, 7 other, 8 feeders, 4 substations');

    /* and what somebody changes in a terminal shows on the map without a reload */
    const data = await text(clone, DATA);
    await writeFile(join(clone.folder, DATA), data.replace('"load": 91,', '"load": 12,'));
    await draws(page, '4 loaded, 8 other, 8 feeders, 4 substations');
  } finally {
    await program.stop();
  }
});

await test('a map whose file is not what its tool reads says so in the Problems, shows no empty map, and is repaired as text', async ({
  another,
  errors,
}) => {
  const { program, clone, page, tiles } = await atlas(another, errors);
  try {
    await expand(page, 'Atlas Platform');
    await expand(page, 'Data analysis');
    await expand(page, 'Maps');
    await openTool(page, 'Loaded transformers');
    await page.locator('#doc .gm-map .gm-point').first().waitFor();
    const whole = await text(clone, MAP);
    /* somebody leaves half a file behind */
    await writeFile(join(clone.folder, MAP), whole.slice(0, 120));
    await page.locator('#doc #unread').waitFor({ timeout: 2000 });
    equal(await countOf(page, '.gm-map'), 0, 'how many maps show for a file that cannot be read');
    await page.locator('[data-tw="problems"]').first().click();
    const line = page.locator('[data-panel="problems"] .prb > button', {
      hasText: `${MAP} cannot be read by its tool. It is not JSON`,
    });
    await line.waitFor();
    /* the error panel opens the file as text, where it is put right */
    await line.locator('.btn.act', { hasText: 'Open as Text' }).click();
    await page.locator('#doc .code.editing', { hasText: '"layers": [' }).waitFor();
    await page.locator('#doc .code.editing').click();
    await page.keyboard.press('Control+a');
    await page.keyboard.insertText(whole);
    await onDisk(clone, MAP, now => now === whole);
    await line.waitFor({ state: 'detached', timeout: 3000 });
    equal(status(clone), [], 'what git says changed once the file is as it was');
    /* and the map shows again */
    await page.locator('#tabs .tab', { hasText: 'Loaded transformers' }).first().click();
    await page.locator('#doc .gm-map .gm-point').first().waitFor();
    equal(await drawn(page), '4 loaded, 8 other, 8 feeders, 4 substations', 'what the map draws once it is repaired');
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of the maps of a clone in a browser'));
