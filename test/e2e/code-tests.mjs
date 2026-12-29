/* The Tests view of code in the program, which .NET, Node.js and Rust share (library-code-tests), as Python's does in
   python.mjs: the tests of each show before any ran, by what the language groups them by, and those of Node.js run. Run
   it after npm run build, as node test/e2e/code-tests.mjs. */
import '../git-settings.mjs';
import { chromium } from 'playwright';
import { assert, cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';
import { expand, row } from './page.mjs';

const LONG = { timeout: 15000 };
const SHOWN = [
  { language: '.NET', application: 'Grid Loss Explorer' },
  { language: 'Rust', application: 'Smart Meter Hub', solution: 'atlas-meters' },
  { language: 'Node.js', application: 'Outage Dashboard', solution: 'atlas-outages' },
];

const browser = await chromium.launch();
const { test, done } = runner(browser);

await test('the tests of .NET, Rust and Node.js show in one view, and those of Node.js run', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    const page = await newPage(await another(), errors);
    await page.setViewportSize({ width: 1500, height: 1000 });
    page.setDefaultTimeout(20000);
    await inIde(page, program, clone.folder);
    await expand(page, 'Applications');
    const tests = page.locator('#doc .ct-row.ct-test');
    for (const { language, application, solution } of SHOWN) {
      if (solution) {
        await expand(page, application);
      }
      await row(page, solution ?? application).dblclick();
      await page.getByRole('button', { name: 'Tests', exact: true }).first().click();
      await tests.first().waitFor(LONG);
      assert((await page.locator('#doc .ct-row.ct-group').count()) > 0, `${language} groups its tests`);
      equal(await tests.first().locator('.ct-mark').getAttribute('title'), 'Not run', `a test of ${language}`);
    }
    /* the last that was opened is the one of Node.js */
    const counts = page.locator('#doc .ct-counts');
    await page.getByRole('button', { name: 'Run All' }).click();
    await counts.filter({ hasText: /[1-9]\d* passed/ }).waitFor(LONG);
    assert(/ 0 failed|^\d+ tests\s*\d+ passed\s*0 failed/.test(await counts.innerText()), await counts.innerText());
    await tests.first().click();
    await page.locator('#doc .ct-details .ct-name').waitFor();
    equal(await tests.first().locator('.ct-mark').getAttribute('title'), 'Passed', 'the first test');
  } finally {
    await program.stop();
  }
});

process.exit(done('tests of the Tests view'));
