/* The Python tools in the program, as a person uses them on the Load Forecast Studio of the Atlas Platform: the solution
   is installed with uv, or with pip where there is none, compiled, its tests are run, its web application is run,
   answers, and is stopped, and its command line program is debugged: a breakpoint stops it, the Debug tool window shows
   the call stack and the variables, a step goes on, and Stop leaves no process behind. It installs from pypi.org, so it
   is not among the tests of the Build: run it after npm run build, as node test/e2e/python.mjs. With SHOT=<folder> it
   keeps a picture of each step there. */
import '../git-settings.mjs';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { assert, cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';
import { expand, row, viewAs } from './page.mjs';

/* what installing, testing and debugging a real workspace take, at most */
const LONG = { timeout: 30000 };
const PORT = 8763;
const STUDIO = ['Applications', 'Load Forecast Studio'];
const COMMANDS = '../load-forecast-studio/applications/forecast-cli/src/atlas_forecast_cli/commands.py';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const shot = async (page, name) => {
  if (process.env.SHOT) {
    await page.screenshot({ path: join(process.env.SHOT, `${name}.png`) });
  }
};
/* the processes that run something of a folder */
const processesOf = folder =>
  execFileSync('ps', ['-eo', 'pid,args'], { encoding: 'utf8' })
    .split('\n')
    .filter(line => line.includes(folder) && !line.includes('adp-workspace'));

await test('a Python workspace is installed, compiled, tested, run and debugged', async ({ another, errors }) => {
  const program = await startProgram();
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    const page = await newPage(await another(), errors);
    await page.setViewportSize({ width: 1500, height: 1000 });
    page.setDefaultTimeout(20000);
    await inIde(page, program, clone.folder);
    await expand(page, STUDIO[0]);
    await row(page, STUDIO[1]).dblclick();
    const bar = page.locator('#doc .python-bar');
    const output = page.locator('#doc .python-output');
    const idle = () =>
      page.waitForFunction(() => !document.querySelector('#doc .python-install')?.disabled, null, LONG);
    await bar.waitFor();
    await shot(page, '1-members');

    await page.locator('#doc [role="tab"]', { hasText: 'Output' }).click();
    await bar.locator('.python-install').click();
    await output
      .getByText(/atlas-load/)
      .first()
      .waitFor(LONG);
    await idle();
    await shot(page, '2-installed');

    await bar.locator('.python-compile').click();
    await output.getByText(/Compiled \d+ Python files/).waitFor(LONG);
    await idle();
    await shot(page, '3-compiled');

    /* the web application is run with a port of its own, answers, and is gone once it is stopped */
    const programs = await bar.locator('.python-config option').allTextContents();
    await bar
      .locator('.python-config')
      .selectOption({ index: programs.findIndex(one => /atlas-forecast-studio/.test(one)) });
    await bar.locator('.python-parameters').fill(`--port ${PORT}`);
    await bar.locator('.python-parameters').blur();
    await bar.locator('.python-run').click();
    await output.getByText(`Load Forecast Studio is at http://127.0.0.1:${PORT}`).waitFor(LONG);
    let answer;
    for (let tries = 0; !answer && tries < 50; tries++) {
      answer = await fetch(`http://127.0.0.1:${PORT}/api/areas`).catch(() => undefined);
      if (!answer) {
        await new Promise(settled => setTimeout(settled, 200));
      }
    }
    equal((await answer.json()).length, 4, 'the areas the web application answers');
    await shot(page, '4-running');
    await bar.locator('.python-stop').click();
    await bar.locator('.python-stop').waitFor({ state: 'detached' });
    assert(!(await fetch(`http://127.0.0.1:${PORT}/`).catch(() => undefined)), 'the web application was stopped');

    /* the tests of every project, in the view the example adds */
    await page.locator('button:has-text("Tests")').first().click();
    await page.locator('#doc .pt-row.pt-test').first().waitFor(LONG);
    await shot(page, '5-tests');
    await page.getByRole('button', { name: 'Run All' }).click();
    const counts = page.locator('#doc .pt-counts');
    await counts.filter({ hasText: /76 passed/ }).waitFor(LONG);
    await shot(page, '6-tested');
    assert(/0 failed/.test(await counts.innerText()), 'no test failed');

    /* a breakpoint in the command line program */
    const line =
      (await readFile(join(clone.folder, COMMANDS), 'utf8'))
        .split('\n')
        .findIndex(one => one.includes('plan = plan_charging(')) + 1;
    await viewAs(page, STUDIO[1], 'File System');
    await expand(page, STUDIO[1]);
    for (const folder of ['applications', 'forecast-cli', 'src', 'atlas_forecast_cli']) {
      await expand(page, folder);
    }
    await row(page, 'commands.py').dblclick();
    const at = page.locator('#doc .code.debugs .lines > div').nth(line - 1);
    await at.scrollIntoViewIfNeeded();
    await at.click({ position: { x: 20, y: 10 } });
    await page.locator('#doc .code .lines > div.bp').waitFor();
    await row(page, 'forecast-cli').dblclick();
    await bar.waitFor();
    const own = await bar.locator('.python-config option').allTextContents();
    await bar.locator('.python-config').selectOption({ index: own.findIndex(one => one.startsWith('atlas-forecast')) });
    await bar.locator('.python-parameters').fill('forecast meadow-park --hours 24 --model last-week');
    await bar.locator('.python-parameters').blur();
    await bar.locator('.python-debug').click();
    await page.locator('#doc .code .lines > div.bp-at').waitFor(LONG);
    await page.locator('.dbg-frames .dbg-frame').first().waitFor();
    await page.locator('.dbg-variables .dbg-var', { hasText: 'history' }).first().waitFor();
    await shot(page, '7-stopped');
    assert(processesOf(program.home).length > 0, 'the debugged program runs');
    await page.locator('.dbg-bar [data-step="stepOver"]').click();
    await page.locator('.dbg-variables .dbg-var', { hasText: 'plan' }).first().waitFor();
    await page.locator('.dbg-bar [title="Stop"]').click();
    await page.locator('.dbg-state', { hasText: 'ended' }).waitFor(LONG);
    let left = [];
    for (let tries = 0; tries < 30; tries++) {
      left = processesOf(program.home);
      if (!left.length) {
        break;
      }
      await new Promise(settled => setTimeout(settled, 200));
    }
    equal(left.join('\n'), '', 'the processes a stopped program leaves');
  } catch (error) {
    if (process.env.SHOT) {
      for (const one of browser.contexts()) {
        for (const page of one.pages()) {
          await shot(page, 'failed');
        }
      }
    }
    throw error;
  } finally {
    await program.stop();
  }
});

await test('a Python project of its own is installed, compiled, run and tested', async ({ another, errors }) => {
  const program = await startProgram();
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    const page = await newPage(await another(), errors);
    await page.setViewportSize({ width: 1500, height: 1000 });
    page.setDefaultTimeout(20000);
    await inIde(page, program, clone.folder);
    await expand(page, 'Applications');
    await row(page, 'Reading collector').dblclick();
    const bar = page.locator('#doc .python-bar');
    const output = page.locator('#doc .python-output');
    const idle = () =>
      page.waitForFunction(() => !document.querySelector('#doc .python-install')?.disabled, null, LONG);
    await bar.waitFor();
    await shot(page, 'collector-1');
    await page.locator('#doc [role="tab"]', { hasText: 'Output' }).click();
    await bar.locator('.python-install').click();
    await output
      .getByText(/pydantic-settings/)
      .first()
      .waitFor(LONG);
    await idle();
    await bar.locator('.python-compile').click();
    await output.getByText(/Compiled \d+ Python files/).waitFor(LONG);
    await idle();
    await shot(page, 'collector-2-compiled');

    /* run as it is, it collects a day from the head-end system it simulates */
    await bar.locator('.python-run').click();
    await output.getByText('The files are in collected/demo/landing.').waitFor(LONG);
    await idle();
    await shot(page, 'collector-3-run');

    await page.locator('button:has-text("Tests")').first().click();
    await page.locator('#doc .pt-row.pt-test').first().waitFor(LONG);
    await page.getByRole('button', { name: 'Run All' }).click();
    const counts = page.locator('#doc .pt-counts');
    await counts.filter({ hasText: /46 passed/ }).waitFor(LONG);
    assert(/0 failed/.test(await counts.innerText()), 'no test failed');
    await shot(page, 'collector-4-tested');
    equal(clone.git('status', '--porcelain'), '', 'what installing and running write is ignored');
  } catch (error) {
    if (process.env.SHOT) {
      for (const one of browser.contexts()) {
        for (const page of one.pages()) {
          await shot(page, 'collector-failed');
        }
      }
    }
    throw error;
  } finally {
    await program.stop();
  }
});

process.exit(done('tests of the Python tools'));
