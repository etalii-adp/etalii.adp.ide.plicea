/* The dependencies of a program in a browser on the program: node test/e2e/dependencies.mjs [name]. On the Atlas
   Platform's Grid Operator Console the way Dependencies shows what its .dependencies.adp keeps, once: a choice of the
   options fades what it leaves out, the levels show the interfaces and the classes, the legend is a layer that opens from
   its icon, and a card that is moved stays there, in the file. Nothing is read of the source, which needs the .NET SDK
   (net-dependencies.test.ts); that of the Outage Dashboard, in TypeScript, is read again with Refresh. It needs dist/ (npm run build). */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { parse } from 'yaml';
import { expand } from './page.mjs';
import { assert, cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const FILE = '../grid-operator-console/.dependencies.adp';
const card = (page, name) => page.locator('#doc .dp-card', { has: page.locator(`.dp-name:text-is("${name}")`) });
async function placesOnDisk(clone) {
  for (let tries = 0; tries < 80; tries++) {
    const { places } = parse(await readFile(join(clone.folder, FILE), 'utf8'));
    if (places.length) {
      return places;
    }
    await new Promise(settled => setTimeout(settled, 100));
  }
  throw new Error('the card that was moved is not in the file');
}

await test('the dependencies show by the choices and the level, and a card that is moved stays there', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    const page = await newPage(await another(), errors);
    await inIde(page, program, clone.folder);
    await expand(page, 'Applications');
    await page
      .locator('#tree .row', { has: page.locator('.nm:text-is("Grid Operator Console")') })
      .last()
      .dblclick();
    await page
      .locator('button', { hasText: /^Dependencies$/ })
      .first()
      .click();
    await card(page, 'CommandRunner').waitFor();
    equal(await page.locator('#doc .surf').count(), 1, 'the canvases');
    equal(await page.locator('#doc .dp-card.off').count(), 0, 'the faded cards before a choice');

    await page.locator('#dp-options').click();
    await page.locator('.dp-options [data-switch="Journal"] button', { hasText: /^file$/ }).click();
    await page.locator('#doc .dp-card.off').waitFor();
    equal(await page.locator('#doc .dp-card.off .dp-name').allInnerTexts(), ['NoJournal'], 'the faded cards');
    /* the options stay open for another choice, and what is faded can be left out */
    await page.locator('.dp-options [data-switch="Live"] button', { hasText: /^No$/ }).click();
    await page.locator('.dp-options .dp-idle input').uncheck();
    await card(page, 'HttpOutageSource').waitFor({ state: 'detached' });
    equal(await page.locator('#doc .dp-card.off').count(), 0, 'the faded cards once they are left out');
    await page.keyboard.press('Escape');
    equal(await page.locator('#dp-options').innerText(), 'Live: no, Journal: file', 'what is chosen');

    await page.locator('[data-level="classes"]').click();
    await page.locator('#doc .dp-frame').first().waitFor({ state: 'detached' });
    await page.locator('[data-level="both"]').click();
    await page.locator('#doc .dp-frame').first().waitFor();

    await page.locator('#doc .dp-legend-open').click();
    await page.locator('#doc .dp-legend', { hasText: 'Unknown' }).waitFor();
    await page.locator('#doc .dp-legend button').first().click();
    await page.locator('#doc .dp-legend-open').waitFor();

    const box = await card(page, 'CommandRunner').boundingBox();
    await page.mouse.move(box.x + 20, box.y + 8);
    await page.mouse.down();
    await page.mouse.move(box.x + 20, box.y + 90, { steps: 6 });
    await page.mouse.up();
    const places = await placesOnDisk(clone);
    equal(
      places.map(one => [one.level, one.card.includes('CommandRunner')]),
      [['both', true]],
      'what the file keeps of the move',
    );
  } finally {
    await program.stop();
  }
});

await test('a TypeScript program is read again with Refresh, and its file kept anew', async ({ another, errors }) => {
  const program = await startProgram();
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    const kept = join(clone.folder, '../outage-dashboard/.dependencies.adp');
    /* a file that lacks a class, as one that was read before the class was written */
    const whole = await readFile(kept, 'utf8');
    await writeFile(
      kept,
      whole.replace(/^.*label: ConsoleRequestLog.*\n/m, '').replace(/^.*service: \S+[.]RequestLog,.*\n/m, ''),
    );
    const page = await newPage(await another(), errors);
    await inIde(page, program, clone.folder);
    await expand(page, 'Applications');
    await page
      .locator('#tree .row', { has: page.locator('.nm:text-is("Outage Dashboard")') })
      .last()
      .dblclick();
    await page
      .locator('button', { hasText: /^Dependencies$/ })
      .first()
      .click();
    await card(page, 'OutageDashboard').waitFor();
    equal(await card(page, 'ConsoleRequestLog').count(), 0, 'the class that was not read');
    await page.locator('#dp-refresh').click();
    await card(page, 'ConsoleRequestLog').waitFor();
    for (let tries = 0; tries < 80 && !(await readFile(kept, 'utf8')).includes('label: ConsoleRequestLog'); tries++) {
      await new Promise(settled => setTimeout(settled, 100));
    }
    assert((await readFile(kept, 'utf8')).includes('label: ConsoleRequestLog'), 'the file holds the class read again');
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('dependencies walks'));
