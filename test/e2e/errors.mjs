/* The errors of a project's files in a browser on the program (user story 5; FR-024 to FR-026, SC-009):
   node test/e2e/errors.mjs [name]. A project with one of each error is opened; each is a row of the Problems with its
   files, what it disables shows as disabled in the Explorer and the document area and is not changed, and each leaves
   when it is repaired in a terminal, without a reload. */
import '../git-settings.mjs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { FAULTS, FINE, make, repair } from '../errors/make.mjs';
import { opened, row } from './page.mjs';
import { assert, committed, equal, inIde, newPage, runner, startProgram } from './program.mjs';
import { openEveryRow, settled } from './tree.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);
/* within how long a repair in a terminal shows (SC-006) */
const SOON = 2000;

/* every row of the Explorer by the names from its level down, with whether it shows as disabled */
const explorer = page =>
  page.locator('#tree .row').evaluateAll(rows => {
    const way = [];
    return rows.map(one => {
      const depth = Number(one.style.getPropertyValue('--d'));
      way.length = depth;
      way[depth] = one.querySelector('.nm')?.textContent ?? '';
      return { path: way.slice(1).join(' › '), disabled: one.classList.contains('dis'), why: one.title };
    });
  });
/* the rows of the Problems: what each says, the files it names, and what it offers */
const problems = page =>
  page.locator('[data-panel="problems"] .prb > button').evaluateAll(rows =>
    rows.map(one => ({
      says: one.textContent ?? '',
      files: (one.querySelector('.files')?.textContent ?? '').split(/\s+/).filter(Boolean).sort(),
      offers: one.querySelector('.act')?.textContent ?? null,
    })),
  );
const lineOf = (page, fault) => page.locator('[data-panel="problems"] .prb > button', { hasText: fault.says });

await test('each error is a row of the Problems with its files, disables exactly those, and leaves when it is repaired', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    const folder = join(program.home, 'faults');
    await make(folder);
    committed(folder);
    const page = await newPage(await another(), errors);
    await inIde(page, program, folder);
    /* nothing below reloads the page: this is still there at the end */
    await page.evaluate(() => (window.neverReloaded = true));

    /* the status bar counts them, and the Problems hold a row for each with the files it touches */
    await page.locator('[data-tw="problems"]').first().click();
    await lineOf(page, FAULTS[0]).waitFor();
    const found = await problems(page);
    equal(found.length, FAULTS.length, 'how many problems there are');
    for (const fault of FAULTS) {
      const mine = found.filter(one => one.says.includes(fault.says));
      assert(mine.length === 1, `${mine.length} rows say: ${fault.says}`);
      equal(mine[0].files, [...fault.touches].sort(), `the files of: ${fault.says}`);
      equal(mine[0].offers, fault.asText ? 'Open as Text' : null, `what is offered for: ${fault.says}`);
    }

    /* exactly what the errors touch shows as disabled in the Explorer, each with the error that does it */
    await openEveryRow(page);
    const rows = await explorer(page);
    equal(
      rows
        .filter(one => one.disabled)
        .map(one => one.path)
        .sort(),
      FAULTS.flatMap(fault => fault.rows).sort(),
      'the rows that show as disabled',
    );
    for (const fault of FAULTS) {
      for (const path of fault.rows) {
        assert(
          rows.find(one => one.path === path).why.includes(fault.says),
          `${path} does not say why it is disabled.`,
        );
      }
    }

    /* a disabled document says so above its text, and its name is not changed; one nothing is wrong with is */
    const conflict = FAULTS.find(fault => fault.code === 'conflict');
    await row(page, 'Merged').click();
    await page.locator('#doc-disabled', { hasText: conflict.says }).waitFor();
    await opened(page, '<<<<<<< HEAD').waitFor();
    await page.locator('#tree').press('F2');
    await settled(page);
    assert((await page.locator('#rn').count()) === 0, 'The name of a disabled item can be changed.');
    await row(page, 'Merged').click({ button: 'right' });
    for (const what of ['Rename', 'Move', 'Delete']) {
      assert(
        await page
          .locator('body > .menu > .mi.dis, body > .menu > .mi[aria-disabled="true"]', { hasText: what })
          .count(),
        `${what} is offered for a disabled item.`,
      );
    }
    await page.keyboard.press('Escape');
    await row(page, FINE.name).click();
    await opened(page).waitFor();
    assert((await page.locator('#doc-disabled').count()) === 0, 'A document nothing is wrong with shows as disabled.');
    await page.locator('#tree').press('F2');
    await page.locator('#rn').waitFor();
    await page.keyboard.press('Escape');

    /* what an error offers opens the file it is repaired in, as text */
    const mismatch = FAULTS.find(fault => fault.code === 'id-mismatch');
    await lineOf(page, mismatch).locator('.act').click();
    await page.locator('.tab.on', { hasText: '.adp' }).waitFor();
    await page.locator('#doc .code', { hasText: 'id: mism0000' }).waitFor();
    await page.locator('#doc-disabled', { hasText: mismatch.says }).waitFor();

    /* each is repaired as somebody does it in a terminal, and its row and its marks leave by themselves */
    let left = [...FAULTS];
    for (const fault of FAULTS) {
      const started = Date.now();
      await repair(folder, fault);
      await lineOf(page, fault).waitFor({ state: 'detached' });
      const took = Date.now() - started;
      assert(took <= SOON, `"${fault.says}" left after ${took} ms, later than ${SOON} ms.`);
      left = left.filter(one => one !== fault);
      equal((await problems(page)).length, left.length, `how many problems are left after: ${fault.says}`);
      await settled(page);
      const now = await explorer(page);
      for (const path of fault.rows) {
        assert(!now.some(one => one.path === path && one.disabled), `${path} still shows as disabled.`);
      }
    }
    await openEveryRow(page);
    assert(!(await explorer(page)).some(one => one.disabled), 'Something still shows as disabled.');
    assert((await page.locator('#doc-disabled').count()) === 0, 'The document area still shows something as disabled.');
    assert(await page.evaluate(() => window.neverReloaded === true), 'The page was loaded again on the way.');
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of the errors in a browser'));
