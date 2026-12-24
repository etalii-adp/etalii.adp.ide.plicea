/* The .NET Sonar analysis in a browser on the program: node test/e2e/net-analysis.mjs [name]. On the Atlas Platform's
   Grid Loss Explorer a person who never analysed anything is led from what is missing to a report, reads every page of
   it, narrows the findings, turns the tests off, and sees after a second analysis what is new and what is gone; a build
   that fails says why, and the token is nowhere in what is shown. SonarQube, dotnet and the scanner are answered by the
   test (test/support/sonar-answers.mjs), so the walk needs none of them. It needs dist/ (npm run build). With
   SCREENSHOT=<image.png> it also takes the tool's image for the catalogue (docs/screenshots/readme.md). */
import '../git-settings.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { delimiter, join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { startRelay } from '../support/relay.mjs';
import { standInPrograms, standInSonar, TOKEN } from '../support/sonar-answers.mjs';
import { expand, row } from './page.mjs';
import { serve } from './serve.mjs';
import { cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';

if (process.platform === 'win32') {
  console.log('.NET Sonar analysis walks: the stand-ins of dotnet and the scanner are scripts of a shell, so not here');
  process.exit(0);
}
const browser = await chromium.launch();
const { test, done } = runner(browser);

/* the file the first finding that is looked at is in, which the example itself does not have */
const FOUND_IN = 'src/Atlas.Grid/Import/ReadingImporter.cs';

/* the program with the stand-ins on its PATH, and the solution's Analysis asked for from its context menu */
async function opened(context, errors) {
  const sonar = await standInSonar();
  const { home, stop } = await startProgram();
  await stop();
  const programs = await standInPrograms(home);
  const program = await startProgram({ home, env: { PATH: programs + delimiter + process.env.PATH } });
  const clone = await cloneOfExample(program.home, 'atlas-platform');
  const code = join(clone.folder, '../grid-loss-explorer', FOUND_IN);
  await mkdir(join(code, '..'), { recursive: true });
  await writeFile(code, Array.from({ length: 80 }, (_, at) => `// line ${at + 1} of the importer`).join('\n'));
  const page = await newPage(context, errors);
  await inIde(page, program, clone.folder);
  await expand(page, 'Applications');
  await row(page, 'Grid Loss Explorer').click({ button: 'right' });
  await page.locator('.menu .mi', { hasText: 'Run Analysis' }).click();
  await page.locator('.sa-setup').waitFor();
  return {
    page,
    programs,
    sonar,
    end: async () => {
      await program.stop();
      await sonar.stop();
    },
  };
}
/* the address and the token given in the settings, which the setup leads to, after which everything is there */
async function setUp({ page, sonar }) {
  await page.locator('.sa-setup button', { hasText: 'paste it in the settings' }).click();
  await page.getByLabel('SonarQube server', { exact: true }).fill(sonar.address);
  await page.locator('.st-panel input[type=password]:visible').first().fill(TOKEN);
  await page.keyboard.press('Tab');
  await page.locator('button', { hasText: /^OK$/ }).last().click();
  await page.locator('.sa-setup .btn.pri:enabled').waitFor();
}
const analysed = async page => {
  await page.locator('.sa-run', { hasText: 'Run' }).click();
  await page.locator('.sa-steps').waitFor();
  await page.locator('.sa-steps').waitFor({ state: 'detached' });
};
const to = (page, name) => page.locator('.sa-head [role="tab"]', { hasText: name }).click();
const count = (page, what) => page.locator(what).count();

await test('a person is led from what is missing to a report, and works through it', async ({ another, errors }) => {
  const walk = await opened(await another(), errors);
  const { page, sonar } = walk;
  try {
    /* the programs are there, the server and the token are not, so it cannot run yet */
    await page.locator('.sa-setup', { hasText: '.NET SDK 10.0.116' }).waitFor();
    equal(await page.locator('.sa-setup .btn.pri').isDisabled(), true, 'it runs without a server');
    await setUp(walk);
    await analysed(page);

    /* the overview: every file a block, and a click on what to do first leads to it */
    await page.locator('.sa-overview').waitFor();
    equal((await count(page, '.sa-block:not(.frame)')) > 30, true, 'the files are blocks');
    /* a block says what it has beside itself, not in a corner of the map */
    const block = page.locator('.sa-block:not(.frame)', { hasText: 'ReadingImporter' }).first();
    await block.hover();
    const [tip, of] = [await page.locator('.sa-tip').boundingBox(), await block.boundingBox()];
    equal(
      Math.abs(tip.y - of.y) < 160 && tip.x < of.x + of.width && of.x < tip.x + tip.width,
      true,
      `the tip ${JSON.stringify(tip)} is beside the block ${JSON.stringify(of)}`,
    );
    await page.locator('.sa-todo button', { hasText: 'AHolidayIsCheapAllDay' }).first().click();
    await page.locator('.sa-open', { hasText: 'Values are not within 3 decimal places' }).waitFor();

    /* the findings: narrowed by a severity and by words, one read with its code and its rule */
    await to(page, 'Findings');
    equal(await count(page, '.sa-list .sa-row'), 36, 'the findings');
    await page.locator('.sa-choice', { hasText: 'High' }).click();
    const high = await count(page, '.sa-list .sa-row');
    equal(high > 0 && high < 36, true, `the high ones are ${high}`);
    await page.locator('.sa-chips .lnk', { hasText: 'Clear all' }).click();
    await page.locator('.sa-head input').fill('ReadingImporter');
    const importer = page.locator('.sa-list .sa-row');
    await page.waitForFunction(() => document.querySelectorAll('.sa-list .sa-row').length === 16);
    await importer.first().click();
    await page.locator('.sa-code .on', { hasText: 'of the importer' }).waitFor();
    await page.locator('.sa-details', { hasText: 'Write it another way.' }).waitFor();
    await page.locator('.sa-head input').fill('');

    /* the files, and what the tests cover */
    await to(page, 'Files');
    await page.locator('.sa-block:not(.frame)').first().waitFor();
    await to(page, 'Coverage');
    await page.locator('.sa-right .sa-row').first().click();
    await page.locator('.sa-ranges button').first().waitFor();

    /* what matters is in the Problems */
    await page.locator('[data-tw="problems"]').first().click();
    await page.locator('[data-panel="problems"] .prb', { hasText: 'AHolidayIsCheapAllDay' }).first().waitFor();

    /* without the tests and with a rule put right: no Tests in the report, and it says what is gone */
    sonar.fixed.add('csharpsquid:S2068');
    await page.locator('.sa-with', { hasText: 'Tests' }).locator('input').uncheck();
    await analysed(page);
    await to(page, 'Overview');
    await page.locator('.sa-stats', { hasText: '0 new, 1 gone' }).waitFor();
    await to(page, 'Tests');
    await page.locator('.sa-out', { hasText: 'did not run the tests' }).locator('button').click();
    await page.locator('.sa-entry').first().waitFor();
  } finally {
    await walk.end();
  }
});

await test('a build that fails says why, and the token is never shown', async ({ another, errors }) => {
  const walk = await opened(await another(), errors);
  const { page, programs } = walk;
  try {
    await setUp(walk);
    await writeFile(join(programs, 'broken'), '');
    await analysed(page);
    await page.locator('.sa-failed', { hasText: 'The code does not compile: an error.' }).waitFor();
    if (!(await count(page, '.sa-output'))) {
      await page.locator('.sa-failed .lnk', { hasText: 'output' }).click();
    }
    const output = page.locator('.sa-output');
    await output.locator('text=error CS1002').first().waitFor();
    equal((await output.innerText()).includes('***'), true, 'the token is taken out of what the scanner said');
    equal((await page.content()).includes(TOKEN), false, 'the token is on the page');
    await page.locator('[data-tw="problems"]').first().click();
    await page.locator('[data-panel="problems"] .prb', { hasText: '; expected' }).waitFor();
  } finally {
    await walk.end();
  }
});

/* bypassCSP: the program lets a page reach signalling relays at wss: addresses alone, and the tests' relay on the
   loopback is a ws: one */
await test('a guest of a collaboration looks at the analysis and at the Git History of a project, and runs nothing', async ({
  errors,
}) => {
  const size = { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' };
  const relay = await startRelay();
  const site = await serve(resolve('dist/pages'));
  const context = await browser.newContext({ ...size, bypassCSP: true });
  const theirs = await browser.newContext(size);
  const walk = await opened(context, errors);
  const { page } = walk;
  try {
    await setUp(walk);
    await analysed(page);
    const code = row(page, 'Grid Loss Explorer');
    await code.click({ button: 'right' });
    await page.locator('.menu').getByText('Add Tool', { exact: true }).hover();
    await page.locator('.menu').getByText('Git History', { exact: true }).click();
    const address = new URL(page.url());
    address.searchParams.set('collaborate-relay', relay.url);
    await page.goto(address.href);
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await row(page, 'Applications').click({ button: 'right' });
    await page.locator('.menu .mi', { hasText: /^Collaborate$/ }).click();
    await page.locator('.dlg button.pri', { hasText: 'Start' }).click();
    /* the program's links open the shared view at plicea.net: the same page, served here */
    const link = new URL(await page.locator('#co-running .co-address').first().inputValue());
    const ana = await newPage(theirs, errors);
    await ana.goto(`${site.url}collaborate/${link.search}${link.hash}`);
    await ana.locator('#co-name').fill('Ana');
    await ana.locator('#joinForm button.pri').click();
    await row(ana, 'Grid Loss Explorer').dblclick();
    await ana.locator('button:has-text("Analysis")').first().click();
    await ana.locator('.sa-overview').waitFor();
    equal(await count(ana, '.sa-run, .sa-with'), 0, 'what runs an analysis, at the guest');
    await to(ana, 'Findings');
    equal(await count(ana, '.sa-list .sa-row'), 36, 'the findings at the guest');
    await ana.locator('.sa-list .sa-row', { hasText: 'ReadingImporter' }).first().click();
    await ana.locator('.sa-code .on', { hasText: 'of the importer' }).waitFor();
    await ana.locator('.sa-details', { hasText: 'Write it another way.' }).waitFor();
    await row(ana, 'Grid Loss Explorer').click({ button: 'right' });
    equal(await ana.locator('.menu .mi', { hasText: 'Run Analysis' }).count(), 0, 'Run Analysis at the guest');
    await ana.keyboard.press('Escape');
    await ana.locator('button:has-text("History")').first().click();
    await ana.locator('#doc .gh[data-reading="false"]').waitFor();
    equal(Number.parseInt(await ana.locator('#doc .gh-files').innerText(), 10) > 10, true, 'the files at the guest');
    if (process.env.SHOTS) {
      await ana.screenshot({ path: `${process.env.SHOTS}/guest-history.png` });
    }
  } catch (error) {
    if (process.env.SHOTS) {
      for (const [who, one] of [
        ['host', page],
        ['ana', theirs.pages()[0]],
      ]) {
        await one?.screenshot({ path: `${process.env.SHOTS}/looks-${who}.png` });
      }
    }
    throw error;
  } finally {
    await walk.end();
    await context.close();
    await theirs.close();
    await relay.close();
    await site.close?.();
  }
});

if (process.env.SCREENSHOT) {
  await test('the image of the catalogue', async ({ errors }) => {
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, colorScheme: 'dark' });
    const walk = await opened(context, errors);
    const { page } = walk;
    try {
      await setUp(walk);
      await analysed(page);
      if (await page.getByText('HEAD (Current Branch)').isVisible()) {
        await page.locator('[data-tw="git"]').first().click();
      }
      await page.mouse.move(1598, 998);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: process.env.SCREENSHOT });
    } finally {
      await context.close();
      await walk.end();
    }
  });
}

await browser.close();
process.exit(done('.NET Sonar analysis walks'));
