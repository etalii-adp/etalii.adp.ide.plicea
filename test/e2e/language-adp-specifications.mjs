/* The ADP languages (etalii.adp spec 126, story 7), as a person meets them in the program on a definition of a
   designer in a repository of the Atlas Platform: the file is opened as its text, the status bar names its language,
   a value its language does not take is listed in the Problems as found by "ADP languages" while it is typed and
   leaves when it is taken out, and a key is described by what its language says of it. The language service is part of
   Plicea, so nothing is installed. It needs dist/ (npm run build): node test/e2e/language-adp-specifications.mjs.
   With SHOT=<folder> it keeps a picture there. */
import '../git-settings.mjs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { restOn, row, expand, viewAs } from './page.mjs';
import { cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const status = (page, says) => page.locator(`#st-language:text-is("${says}")`);
const DEFINITION = `{
  "$schema": "https://akmeon.net/ded/schema/0.1/ded.schema.json#/$defs/Definition",
  "ded": "0.1",
  "designer": "etalii/knowledge",
  "name": "Reading list"
}
`;

await test('a definition of a designer is checked as it is typed', async ({ another, errors }) => {
  const program = await startProgram({});
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    await writeFile(join(program.home, 'smart-meter-hub', 'reading-list.ded'), DEFINITION);
    const page = await newPage(await another(), errors);
    await page.setViewportSize({ width: 1500, height: 1000 });
    page.setDefaultTimeout(20000);
    await inIde(page, program, clone.folder);
    await row(page, 'Applications').waitFor();
    await expand(page, 'Applications');
    await viewAs(page, 'Smart Meter Hub', 'File System');
    await row(page, 'reading-list.ded').dblclick();
    await page.locator('#doc .code').waitFor();
    await status(page, 'ADP languages').waitFor();

    /* nothing is wrong in it as it is */
    await page.locator('[data-tw="problems"]').first().click();
    const told = page.locator('[data-panel="problems"] .prb > button', { hasText: 'Incorrect type' });
    equal(await told.count(), 0, 'no finding before anything is typed');

    /* a value the language does not take is found while it is typed, by the language, in the file */
    const field = page.locator('#doc .code textarea');
    await field.focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('End');
    await page.keyboard.type('\n"id": 7,');
    await told.waitFor();
    equal(/ADP languages/.test((await told.textContent()) ?? ''), true, 'who found it');
    equal(/reading-list\.ded/.test((await told.textContent()) ?? ''), true, 'the file it is in');
    await page.locator('#doc .code .marks i.error').first().waitFor();
    if (process.env.SHOT) {
      await page.screenshot({ path: join(process.env.SHOT, 'adp-specifications-language.png') });
    }

    /* a key is described by what its language says of it */
    const said = page.locator('body > .code-help.said');
    const key = page.locator('#doc .code .lines > div', { hasText: /"designer":/ });
    await restOn(page, key, said.locator('pre', { hasText: 'The origin of the designer type' }), { x: 110 });
    const box = await key.boundingBox();
    await page.mouse.move(box.x + 500, box.y + 300);
    await said.waitFor({ state: 'detached' });

    /* taken out again, the finding leaves */
    await field.focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Shift+End');
    await page.keyboard.press('Delete');
    await told.waitFor({ state: 'detached' });
  } finally {
    await program.stop();
  }
});

process.exit(done('tests of the ADP languages'));
