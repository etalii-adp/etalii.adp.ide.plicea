/* The types of a TypeScript component as a person sees them (etalii.adp spec 124): they open the example's component,
   which has no error, a line in one of its files changes so that it no longer fits, the canvas and the
   Problems say so, a problem opens the file at its line, and it is gone once the type is as it was. A new component
   has no error either, before and after it is named. With SCREENSHOT=<file> it takes the image of the tool instead, as
   node test/e2e/typescript-component.mjs (docs/screenshots/readme.md). */
import '../git-settings.mjs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { copyOwn } from '../../scripts/own-files.mjs';
import { expand, row } from './page.mjs';
import { assert, committed, equal, inIde, newPage, runner, startProgram } from './program.mjs';

const image = process.env.SCREENSHOT;
/* the compiler starts with the first check, which takes seconds on a runner */
const COMPILED = 60_000;
const NO_ERRORS = 'No errors · TypeScript';
const browser = await chromium.launch();
const { test, done } = runner(browser);

const state = page => page.locator('.types-checked');
const says = (page, words) => state(page).filter({ hasText: words }).waitFor({ timeout: COMPILED });

await test('the type errors of a component are said over its canvas and in the Problems, and go once corrected', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    const repository = join(program.home, 'adp');
    /* the image has every example, so that the Problems lists nothing of the links between them */
    for (const name of image ? [''] : ['atlas-platform', 'components']) {
      await copyOwn(join('examples', name), join(repository, 'examples', name));
    }
    const git = committed(repository);
    if (image) {
      git('branch', 'develop');
    }
    const context = await (image
      ? browser.newContext({ viewport: { width: 1600, height: 1000 }, colorScheme: 'dark' })
      : another());
    const page = await newPage(context, errors);
    await inIde(page, program, repository, {}, 'examples/atlas-platform');

    await expand(page, 'Components');
    await row(page, 'Live outage map').click();
    await says(page, NO_ERRORS);

    /* a file that others read from changes under Plicea, as by an editor outside it */
    const file = join(repository, 'examples/components/outage-map/src/projection.ts');
    const was = await readFile(file, 'utf8');
    const now = was.replace('width / 2, height / 2', "width / 2, 'the middle'");
    assert(now !== was, 'the example has no line to break');
    await writeFile(file, now);
    await says(page, '1 error · TypeScript');
    await state(page).click();
    const problem = page.locator('[data-panel="problems"]').getByText('is not assignable to').first();
    await problem.waitFor();
    if (image) {
      await page.locator('[data-panel="git"]').getByTitle('Hide', { exact: true }).click();
      await page.screenshot({ path: image });
      return;
    }
    await page.locator('.prb > button', { hasText: 'is not assignable to' }).locator('.act').click();
    await page.locator('#tabs .on', { hasText: 'Region projection' }).waitFor();
    const line = await page
      .locator('#doc textarea')
      .evaluate(field => field.value.slice(0, field.selectionStart).split('\n').length);
    equal(line, was.slice(0, was.indexOf('width / 2, height / 2')).split('\n').length, 'the line the file opens at');

    await writeFile(file, was);
    await problem.waitFor({ state: 'detached', timeout: COMPILED });
    await row(page, 'Live outage map').click();
    await says(page, NO_ERRORS);
  } finally {
    await program.stop();
  }
});

if (!image) {
  await test('a new component has no error, before and after it is named', async ({ another, errors }) => {
    const program = await startProgram();
    try {
      const repository = join(program.home, 'adp');
      await copyOwn(join('examples', 'atlas-platform'), join(repository, 'atlas-platform'));
      committed(repository);
      const page = await newPage(await another(), errors);
      await inIde(page, program, join(repository, 'atlas-platform'));
      const folder = join(repository, 'atlas-platform', 'components');
      const before = await readdir(folder);
      await row(page, 'Components').click({ button: 'right' });
      await page.locator('.menu').getByText('New', { exact: true }).hover();
      await page.locator('.menu').getByText('TypeScript component', { exact: true }).click();
      const name = page.locator('#tree input').last();
      await name.fill('Status badge');
      await name.press('Enter');
      await says(page, NO_ERRORS);
      const made = (await readdir(folder)).filter(one => !before.includes(one));
      equal(made, ['status-badge'], 'the folder of the new component');
      assert(
        (await readFile(join(folder, 'status-badge', 'package.json'), 'utf8')).includes('status-badge'),
        'its package has another name',
      );
    } finally {
      await program.stop();
    }
  });
}

process.exit(done('tests of the TypeScript component in a browser'));
