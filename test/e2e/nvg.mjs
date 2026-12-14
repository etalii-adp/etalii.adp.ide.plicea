/* NATO Vector Graphics data of a clone in a browser on the program: node test/e2e/nvg.mjs [name] (etalii.adp spec 117).
   The overlay of the Atlas Platform opens on its map with its symbols drawn as pictures, shows its elements as a table,
   and what is wrong in its file is in Problems at its line. */
import '../git-settings.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { expand, row } from './page.mjs';
import { assert, cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const NVG = 'data-analysis/map-data/outage-response.nvg';
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function atlas(another, errors) {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, 'atlas-platform');
  const page = await newPage(await another(), errors);
  await page.route('https://*.openstreetmap.org/**', route => route.fulfill({ contentType: 'image/png', body: PIXEL }));
  await page.route('https://*.opentopomap.org/**', route => route.fulfill({ contentType: 'image/png', body: PIXEL }));
  await inIde(page, program, clone.folder);
  return { program, clone, page };
}
const openOverlay = async page => {
  await expand(page, 'Data analysis');
  await expand(page, 'Map data');
  await row(page, 'Outage response').dblclick();
  await page.locator('#tabs .on', { hasText: 'Outage response' }).waitFor();
  await page.locator('#doc .tool').waitFor();
};

/* waits up to 10 s for what holds, and fails with what it was */
const until = async (page, what, holds) => {
  for (let wait = 0; wait < 100 && !(await holds()); wait++) await page.waitForTimeout(100);
  assert(await holds(), what);
};

await test('the overlay opens on its map with its symbols as pictures, and as a table of its elements', async ({
  another,
  errors,
}) => {
  const { program, page } = await atlas(another, errors);
  try {
    await openOverlay(page);
    await page.locator('#doc .gm-map').waitFor();
    /* the six units are drawn by mil-sym-ts once it is loaded */
    await page.locator('#doc .gm-point.gm-marked img.gm-mark').nth(5).waitFor({ timeout: 15000 });
    equal(await page.locator('#doc .gm-point.gm-marked').count(), 6, 'the points drawn as symbols');
    const size = await page
      .locator('#doc .gm-mark')
      .first()
      .evaluate(img => img.naturalWidth);
    assert(size > 0, 'a symbol is a picture that was drawn');
    await page.locator('#doc .gm-area').first().waitFor();
    /* the tactical graphics are drawn as mil-sym-ts draws them, over their own places */
    await page.locator('#doc .gm-figured path.gm-fig').first().waitFor({ timeout: 15000 });
    /* the points are the items another document links (data-item, their uri) */
    assert((await page.locator('#doc .gm-point[data-item^="urn:"]').count()) >= 6, 'the points carry their uri');
    /* pointing at a symbol says what it stands for, as mil-sym-ts names it */
    await until(page, 'the name of a symbol in its title', async () =>
      /^Repair crew East: \S/.test(
        (await page.locator('#doc .gm-point.gm-marked[title^="Repair crew East"]').getAttribute('title')) ?? '',
      ),
    );
    await page.locator('#dm [data-dm="table"]').click();
    await page.locator('#doc #nvg-elements').waitFor();
    equal(await page.locator('#doc #nvg-elements tbody tr').count(), 9, 'the elements of the table');
    await page.locator('#doc #nvg-elements tbody tr', { hasText: 'Repair crew East' }).waitFor();
    /* and the table says what each symbol stands for */
    equal(await page.locator('#doc #nvg-elements thead th').nth(4).textContent(), 'Stands for', 'the column of names');
    const standsFor = page.locator('#doc #nvg-elements tbody tr', { hasText: 'Repair crew East' }).locator('td').nth(4);
    await until(
      page,
      'what the symbol stands for in the table',
      async () => (await standsFor.textContent())?.trim() !== '',
    );
    /* an element is linked with an item of another document from its context menu (ide-links) */
    await page.locator('#doc #nvg-elements tbody tr', { hasText: 'Repair crew East' }).click({ button: 'right' });
    await page
      .locator('body > .menu > .mi', { has: page.locator(':scope > span:text-is("Link")') })
      .first()
      .waitFor();
    await page.keyboard.press('Escape');
  } finally {
    await program.stop();
  }
});

await test('an element is added from the table and the Toolbox, changed in the Properties and removed', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  const file = () => readFile(join(clone.folder, NVG), 'utf8');
  const rows = () => page.locator('#doc #nvg-elements tbody tr').count();
  try {
    await openOverlay(page);
    await page.locator('#dm [data-dm="table"]').click();
    await page.locator('#doc #nvg-elements').waitFor();
    equal(await rows(), 9, 'the elements at first');
    /* the button under the table adds a point, which is marked, and the Properties change its label */
    await page.locator('#doc #nvg-new').click();
    await until(page, 'the point added', async () => (await rows()) === 10);
    if (await page.locator('[data-panel="properties"]').isHidden())
      await page.locator('[data-tw="properties"]').click();
    const label = page.locator('[data-panel="properties"] [data-f="Label"]').first();
    await label.fill('Checkpoint Alpha');
    await label.press('Enter');
    await page.locator('#doc #nvg-elements tbody tr', { hasText: 'Checkpoint Alpha' }).waitFor();
    await until(page, 'the label in the file', async () => /<point [^>]*label="Checkpoint Alpha"/.test(await file()));
    assert(/<point [^>]*uri="urn:plicea:[0-9a-z]{10}"[^>]*label="Checkpoint Alpha"/.test(await file()), 'a uri');
    /* the symbol is found by what it stands for, among every symbol of its standard, in a list that is searched */
    const symbolField = page.locator('[data-panel="properties"] button[data-f="Symbol"]').first();
    await symbolField.waitFor({ timeout: 15000 });
    await symbolField.click();
    await page.locator('[data-panel="properties"] [data-seek="Symbol"]').fill('infantry');
    const first = await page
      .locator('[data-panel="properties"] .pseek-list [role="option"]')
      .first()
      .getAttribute('data-value');
    assert(/^S[A-Z-]{14}$/.test(first ?? ''), `an APP-6B symbol found: ${first}`);
    await page.locator('[data-panel="properties"] [data-seek="Symbol"]').press('Enter');
    await until(page, 'the symbol found in the file', async () =>
      new RegExp(`<point [^>]*label="Checkpoint Alpha"[^>]*symbol="app6b:${first}"`).test(await file()),
    );
    /* each part of its code is a row of its own: the affiliation made hostile, the echelon a company */
    await page.locator('[data-panel="properties"] select[data-f="Affiliation"]').selectOption('H');
    await until(page, 'a hostile symbol', async () =>
      new RegExp(`<point [^>]*label="Checkpoint Alpha"[^>]*symbol="app6b:SH`).test(await file()),
    );
    await page.locator('[data-panel="properties"] select[data-f="Echelon"]').selectOption('E');
    await until(page, 'a company', async () =>
      /<point [^>]*label="Checkpoint Alpha"[^>]*symbol="app6b:SH[A-Z-]{9}E---"/.test(await file()),
    );
    /* the country is found by its name */
    await page.locator('[data-panel="properties"] button[data-f="Country code"]').click();
    await page.locator('[data-panel="properties"] [data-seek="Country code"]').fill('Netherlands (NL)');
    await page.locator('[data-panel="properties"] [data-seek="Country code"]').press('Enter');
    await until(page, 'its country', async () =>
      /<point [^>]*label="Checkpoint Alpha"[^>]*symbol="app6b:SH[A-Z-]{9}ENL-"/.test(await file()),
    );
    /* a symbol of the Toolbox adds a point with that symbol */
    if (!/\bon\b/.test((await page.locator('[data-tw="toolbox"]').getAttribute('class')) ?? ''))
      await page.locator('[data-tw="toolbox"]').click();
    await page.locator('#toolbox [data-entry="medical"]').dblclick();
    await until(page, 'the medical unit added', async () => (await rows()) === 11);
    await until(page, 'its symbol in the file', async () => (await file()).includes('app6b:SFGPUSM--------'));
    /* the symbols of the symbol set are in groups by what they are, and the field finds a tactical graphic, which is
       added as a line of as many places as it takes */
    await page.locator('#toolbox', { hasText: 'Land units' }).waitFor({ timeout: 15000 });
    await page.locator('#tx-q').fill('boundary');
    await page.locator('#toolbox [data-entry="s:GFGPGLB--------"]').dblclick();
    await until(page, 'the boundary added', async () => (await rows()) === 12);
    await until(page, 'a line with its symbol', async () =>
      /<polyline [^>]*points="[^"]+ [^"]+"[^>]*symbol="app6b:GFGPGLB--------"/.test(await file()),
    );
    await page.locator('#tx-q').fill('');
    /* the Properties remove what is marked */
    await page.locator('#doc #nvg-elements tbody tr', { hasText: 'Checkpoint Alpha' }).click();
    await page.locator('[data-panel="properties"] [data-act="Remove this element"]').click();
    await until(page, 'the point removed', async () => (await rows()) === 11);
    assert(!(await file()).includes('Checkpoint Alpha'), 'the point is gone from the file');
    assert((await file()).includes('<?xml'), 'the rest of the file stays');
    /* a way to draw chosen while the table shows shows the map, where a click draws a point */
    const points = async () => ((await file()).match(/<point /g) ?? []).length;
    const before = await points();
    await page.locator('#toolbox [data-way="point"]').click();
    await page.locator('#doc .gm-map').waitFor();
    const room = await page.locator('#doc .gm-map').boundingBox();
    await page.mouse.click(room.x + room.width / 2 + 40, room.y + room.height / 2 + 30);
    await until(page, 'the point drawn on the map', async () => (await points()) === before + 1);
  } finally {
    await program.stop();
  }
});

await test('the base layer is chosen as for GeoJSON data, beside the zoom and in the Properties, and kept in the .adp', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  const adp = () => readFile(join(clone.folder, 'data-analysis/map-data/.adp'), 'utf8');
  const entry = async () => (await adp()).split('\n').find(line => line.includes('outage-response.nvg')) ?? '';
  try {
    await openOverlay(page);
    await page.locator('#doc .gm-map').waitFor();
    /* the menu beside the zoom, as GeoJSON data has it */
    await page.locator('#gm-base').click();
    await page
      .locator('body > .menu > .mi', { has: page.locator(':scope > span:text-is("OpenTopoMap")') })
      .first()
      .click();
    await page.locator('#doc .gm-tiles[data-base="topo"]').waitFor();
    await until(page, 'the base layer in the entry of the .adp', async () => /\bbase: topo\b/.test(await entry()));
    /* the Properties of the item choose it on the same row as GeoJSON data's, once */
    if (await page.locator('[data-panel="properties"]').isHidden())
      await page.locator('[data-tw="properties"]').click();
    await row(page, 'Outage response').click();
    const base = page.locator('[data-panel="properties"] select[data-f="Base layer"]');
    await base.first().waitFor();
    equal(await base.count(), 1, 'one row of the base layer');
    equal(await base.inputValue(), 'topo', 'the row says what the map shows');
    await base.selectOption('');
    await until(page, 'the base layer taken out of the entry', async () => !/\bbase:/.test(await entry()));
    await page.locator('#doc .gm-tiles[data-base="osm"]').waitFor();
  } finally {
    await program.stop();
  }
});

await test('what is wrong in the file is in Problems at its line', async ({ another, errors }) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    const text = (await import('node:fs/promises')).readFile;
    const was = await text(join(clone.folder, NVG), 'utf8');
    await writeFile(join(clone.folder, NVG), was.replace('x="5.1182"', 'x="east"'));
    if (await page.locator('[data-panel="problems"]').isHidden())
      await page.locator('[data-tw="problems"]').first().click();
    const problem = page.locator('[data-panel="problems"]', { hasText: 'LongitudeType' });
    await problem.waitFor({ timeout: 15000 });
    /* the problem opens the file as text at its line, the one of the longitude that is no number */
    await page.locator('[data-panel="problems"] .prb button', { hasText: 'LongitudeType' }).first().click();
    await until(page, 'the text at the line of the problem', () =>
      page.evaluate(() => {
        const field = document.querySelector('#doc textarea.typed');
        if (!field) return false;
        const line = field.value.slice(0, field.selectionStart).split('\n').length;
        return field.value.split('\n')[line - 1]?.includes('x="east"') ?? false;
      }),
    );
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of NATO Vector Graphics data of a clone in a browser'));
