/* NATO Vector Graphics data of a clone in a browser on the program: node test/e2e/nvg.mjs [name] (etalii.adp spec 117).
   The overlay of the Atlas Platform opens on its map with its symbols drawn as pictures, shows its elements as a table,
   and what is wrong in its file is in Problems at its line. */
import '../git-settings.mjs';
import { writeFile } from 'node:fs/promises';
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

test('the overlay opens on its map with its symbols as pictures, and as a table of its elements', async (another, errors) => {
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
    await page.locator('#dm [data-dm="table"]').click();
    await page.locator('#doc #nvg-elements').waitFor();
    equal(await page.locator('#doc #nvg-elements tbody tr').count(), 9, 'the elements of the table');
    await page.locator('#doc #nvg-elements tbody tr', { hasText: 'Repair crew East' }).waitFor();
    await page.locator('#doc #nvg-elements tbody tr', { hasText: 'Engineer' }).count();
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

test('what is wrong in the file is in Problems at its line', async (another, errors) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    const text = (await import('node:fs/promises')).readFile;
    const was = await text(join(clone.folder, NVG), 'utf8');
    await writeFile(join(clone.folder, NVG), was.replace('x="5.1182"', 'x="east"'));
    if (await page.locator('[data-panel="problems"]').isHidden()) await page.locator('[data-tw="problems"]').click();
    const problem = page.locator('[data-panel="problems"]', { hasText: 'LongitudeType' });
    await problem.waitFor({ timeout: 15000 });
    await page
      .locator('[data-panel="problems"]', { hasText: /line 5|:5\b|5:/ })
      .first()
      .waitFor({ timeout: 5000 });
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of NATO Vector Graphics data of a clone in a browser'));
