/* The dependencies of a program in a browser on the program: node test/e2e/dependencies.mjs [name]. On the Atlas
   Platform's Grid Operator Console the way Dependencies shows what its .dependencies.adp keeps, once: a choice of the
   options fades what it leaves out, the levels show the interfaces and the classes, the legend is a layer that opens from
   its icon, and a card that is moved stays there, in the file. Nothing is read of the source, which needs the .NET SDK
   (net-dependencies.test.ts); that of the Outage Dashboard, in TypeScript, is read again with Refresh. It needs dist/ (npm run build). */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { parse } from 'yaml';
import { expand, watchSpark } from './page.mjs';
import { assert, cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const FILE = '../grid-operator-console/.dependencies.adp';
const card = (page, name) => page.locator('#doc .dp-card', { has: page.locator(`.dp-name:text-is("${name}")`) });
const sizeOf = page =>
  page.locator('#doc .dp-plane').evaluate(one => ({ width: one.offsetWidth, height: one.offsetHeight }));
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
    const ors = page.locator('#doc .dp-or', { hasText: /^or$/ });
    assert((await ors.count()) > 0, 'an or between what the program chooses from');
    const whole = await sizeOf(page);
    await page.locator('.dp-options .dp-idle input').uncheck();
    await card(page, 'HttpOutageSource').waitFor({ state: 'detached' });
    /* what is left lies closer together, and there is nothing to choose from any more */
    equal(await ors.count(), 0, 'the ors once what is not used is left out');
    const close = await sizeOf(page);
    assert(close.height < whole.height && close.width <= whole.width, 'what is left takes less room');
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

    const curved = () => page.locator('#doc .dp-lines path:not(.dp-tip)[d*="C"]').count();
    equal(await curved(), 0, 'the lines that curve before a card is moved');
    const box = await card(page, 'CommandRunner').boundingBox();
    await page.mouse.move(box.x + 20, box.y + 8);
    await page.mouse.down();
    await page.mouse.move(box.x + 20, box.y + 90, { steps: 6 });
    await page.mouse.up();
    /* moved on at once, before the file that the first move is written to was read again: both moves count */
    await page.mouse.down();
    await page.mouse.move(box.x + 60, box.y + 90, { steps: 2 });
    await page.mouse.up();
    const aside = async () => Math.round((await card(page, 'CommandRunner').boundingBox()).x - box.x);
    const left = () => card(page, 'CommandRunner').evaluate(one => one.offsetLeft);
    for (let tries = 0; tries < 80 && (await placesOnDisk(clone))[0].x !== (await left()); tries++) {
      await new Promise(settled => setTimeout(settled, 100));
    }
    const places = await placesOnDisk(clone);
    equal([await aside(), places[0].x], [40, await left()], 'how far aside the card is, and where the file has it');
    equal(
      places.map(one => [one.level, one.card.includes('CommandRunner')]),
      [['both', true]],
      'what the file keeps of the move',
    );
    equal(await curved(), 0, 'the lines that curve once a card is moved');
    equal(Object.values(places[0].used).sort(), ['No', 'file'], 'the choice it is moved in');

    /* a note comes from the Toolbox, is typed in and shows in the Properties, and the file keeps it beside the cards */
    await page.locator('#place-right-top').getByText('Note', { exact: true }).dblclick();
    await page.locator('#doc .nheld .note.on').dblclick();
    await page.locator('#doc .nheld textarea:focus').waitFor();
    await page.keyboard.type('Why **two** journals?');
    await page.keyboard.press('Escape');
    await page.locator('#doc .nheld .note', { hasText: 'Why two journals?' }).waitFor();
    await page.getByText('Written in', { exact: true }).waitFor();
    const noted = async () =>
      parse(await readFile(join(clone.folder, FILE), 'utf8')).freeNotes?.map(one => one.text) ?? [];
    for (let tries = 0; tries < 80 && (await noted())[0] !== 'Why **two** journals?'; tries++) {
      await new Promise(settled => setTimeout(settled, 100));
    }
    equal(await noted(), ['Why **two** journals?'], 'the notes the file keeps');
    if (process.env.SHOT) {
      await page.screenshot({ path: process.env.SHOT });
    }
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
    const sparkWithin = await watchSpark(page, '#dp-refresh');
    await page.locator('#dp-refresh').click();
    await card(page, 'ConsoleRequestLog').waitFor();
    equal(await sparkWithin(), true, 'the spark stays within the button of Refresh');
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
