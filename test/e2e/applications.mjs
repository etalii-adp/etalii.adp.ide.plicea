/* The applications of the Atlas example as repositories of their own, in a browser on the program: node
   test/e2e/applications.mjs [name]. The New Project wizard makes a copy of the example with each application as a
   repository beside it, committed and without a remote, which Atlas links. A file of one is changed as a file of the
   project is, the Commit window has the changes of each repository apart, and a commit of an application is in its
   repository and in no other. An application starts as Logical Structure, and shows the files of its folder where a
   person chooses that. With SHOT=<folder> it keeps pictures. It needs dist/ (npm run build). */
import '../git-settings.mjs';
import { appendFile, mkdir, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { expand, opened, quiet, row, typed, viewAs } from './page.mjs';
import {
  createAccount,
  equal,
  gitIn,
  newPage,
  newPassword,
  onPage,
  open,
  ready,
  runner,
  startProgram,
} from './program.mjs';

const { SHOT } = process.env;
if (SHOT) {
  await mkdir(SHOT, { recursive: true });
}
const shot = (page, name) => (SHOT ? page.screenshot({ path: join(SHOT, `${name}.png`) }) : undefined);
const APPLICATIONS = [
  'grid-loss-explorer',
  'grid-operator-console',
  'load-forecast-studio',
  'outage-dashboard',
  'reading-collector',
  'smart-meter-hub',
];
/* what git says changed, once it is what is expected: a file is written a moment after it is typed in */
async function changed(git, expected, what) {
  let now;
  for (let tries = 0; tries < 100; tries++) {
    now = git('status', '--porcelain').split('\n').filter(Boolean);
    if (JSON.stringify(now) === JSON.stringify(expected)) {
      return;
    }
    await new Promise(settled => setTimeout(settled, 100));
  }
  equal(now, expected, what);
}

const browser = await chromium.launch();
const { test, done } = runner(browser);

/* the rows of the Commit part in their order: a repository and a changelist by its name and how many files it holds, an
   item and a file by its name, each as far in as it shows */
const rowsOfCommit = panel =>
  panel.locator('.cm-r, .cm-l, .cm-g, .cm-f').evaluateAll(rows =>
    rows.map(one => {
      const under = one.matches('.cm-u') ? '  ' : '';
      const name = one.querySelector(':scope > span:not(.tw)').textContent;
      if (one.matches('.cm-r')) {
        return `${name} (${one.querySelector('small').textContent})`;
      }
      if (one.matches('.cm-l')) {
        return `${under}${name} (${one.querySelector('small').textContent})`;
      }
      return under + (one.matches('.cm-g') ? '  ' : '    ') + name;
    }),
  );

await test('a copy of Atlas has its applications as repositories beside it, and a change in one is committed there', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    const page = await newPage(await another(), errors);
    await page.setViewportSize({ width: 1500, height: 950 });
    await open(page, program, 'login/');
    await onPage(page, 'login');
    await createAccount(page, {
      name: 'Dana Lee',
      email: 'dana@example.test',
      password: newPassword(),
      code: program.startCode,
    });
    await onPage(page, 'projects');
    await open(page, program, 'wizard/');
    await ready(page);
    await page.locator('[data-example="atlas"]').click();
    const next = page.locator('.wz [data-next]');
    while ((await page.locator('.wz-step.on').evaluate(step => step.lastChild.textContent)) !== 'Name and location') {
      await next.click();
    }
    const folder = join(program.home, 'work', 'our-atlas');
    await page.locator('#wz-name').fill('Our Atlas');
    await page.locator('#wz-path').fill(folder);
    await next.click();
    await next.click();
    await onPage(page, 'ide');

    /* the repositories on disk */
    equal(
      (await readdir(join(folder, '..'))).sort(),
      [...APPLICATIONS, 'our-atlas'].sort(),
      'the folders that are made',
    );
    const gitOf = name => gitIn(join(folder, '..', name));
    for (const name of APPLICATIONS) {
      equal(gitOf(name)('log', '--format=%s').trim(), 'First commit', `the commits of ${name}`);
      equal(
        gitOf(name)('status', '--porcelain') + gitOf(name)('remote'),
        '',
        `what is changed in ${name}, and its remotes`,
      );
    }

    /* the project itself is committed, so that what is changed after it is all there is */
    const atlas = gitIn(folder);
    atlas('add', '.');
    atlas('commit', '--quiet', '-m', 'Our Atlas');
    for (const name of ['our-atlas', 'reading-collector']) {
      for (const [key, value] of [
        ['user.name', 'Dana Lee'],
        ['user.email', 'dana@example.test'],
      ]) {
        gitOf(name)('config', key, value);
      }
    }

    /* a file of the application and one of the project are changed in the IDE */
    await expand(page, 'Applications');
    await expand(page, 'Reading collector');
    await shot(page, '1-explorer');
    /* A linked repository starts as Logical Structure, and so does a project in one, though each wraps its folder. A
       person has it as files, as Logical Structure and as files again. */
    await row(page, 'Collector').waitFor();
    equal(await row(page, 'README.md').count(), 0, 'the files that show before anybody chose a view');
    await expand(page, 'Grid Loss Explorer');
    await expand(page, 'Source');
    await expand(page, 'Atlas.Grid');
    await quiet(page);
    equal(await row(page, 'Atlas.Grid.csproj').count(), 0, 'the files that show of a project in a linked repository');
    await viewAs(page, 'Reading collector', 'File System');
    await row(page, 'README.md').waitFor();
    await viewAs(page, 'Reading collector', 'Logical Structure');
    await row(page, 'Collector').waitFor();
    equal(await row(page, 'README.md').count(), 0, 'the files that show in the Logical Structure');
    await viewAs(page, 'Reading collector', 'File System');
    await row(page, 'README.md').waitFor();
    await row(page, 'README.md').dblclick();
    await opened(page, 'collector').click({ position: { x: 300, y: 30 } });
    await typed(page, 'Changed under the link. ');
    await changed(gitOf('reading-collector'), [' M README.md'], 'what is changed in the application');
    equal(atlas('status', '--porcelain'), '', 'what is changed in the project');

    if (!(await page.locator('[data-panel="commit"]').isVisible())) {
      await page.locator('[data-tw="commit"]').first().click();
    }
    const panel = page.locator('[data-panel="commit"]');
    await panel.locator('.cm-f', { hasText: 'README.md' }).waitFor();
    /* with more than one repository each is a row by its name, and what is changed in it is under that row */
    equal(
      await rowsOfCommit(panel),
      [
        'Our Atlas (0 files)',
        '  Changes (0 files)',
        'Reading collector (1 file)',
        '  Changes (1 file)',
        '    Reading collector',
        '      README.md',
      ],
      'the rows of the Commit part with two repositories',
    );
    await panel.locator('.cm-r', { hasText: 'Reading collector' }).locator('.tw').click();
    equal(
      await rowsOfCommit(panel),
      ['Our Atlas (0 files)', '  Changes (0 files)', 'Reading collector (1 file)'],
      'the rows with the repository closed',
    );
    /* The first change of a file adds its rows and leaves the others alone: each keeps its own element, where the
       elements were handed from row to row and the arrow of every row that was closed was seen to turn (Peter,
       2026-12-25). */
    const kept = () =>
      panel.locator('.cm-r, .cm-l, .cm-g, .cm-f').evaluateAll(rows =>
        rows.map(one => {
          const name = one.querySelector(':scope > span:not(.tw)').textContent;
          const was = one.dataset.was ?? 'new';
          one.dataset.was = name;
          return `${name}: ${was}`;
        }),
      );
    await kept();
    const first = 'our-atlas/ai/behavior-models/readme.md';
    await appendFile(join(folder, first), 'Changed for the first time.\n');
    await panel.locator('.cm-f', { hasText: 'readme.md' }).waitFor();
    equal(
      (await kept()).filter(one => !one.endsWith(': new')),
      ['Our Atlas: Our Atlas', 'Changes: Changes', 'Reading collector: Reading collector'],
      'the rows that were there before a file of the project was changed, each with what its element showed',
    );
    atlas('checkout', '--quiet', '--', first);
    await panel.locator('.cm-f', { hasText: 'readme.md' }).waitFor({ state: 'detached' });
    await panel.locator('.cm-r', { hasText: 'Reading collector' }).locator('.tw').click();
    await panel.locator('.cm-f', { hasText: 'README.md' }).waitFor();
    await shot(page, '2-commit');
    await panel.locator('textarea').first().fill('Say more of the collector');
    await panel.locator('.cm-f', { hasText: 'README.md' }).locator('input').check();
    await shot(page, '3-message');
    await panel.getByRole('button', { name: 'Commit', exact: true }).click();
    await changed(gitOf('reading-collector'), [], 'what is left to commit in the application');
    /* one repository with a change is one repository to show: its changelists are under nothing again */
    await panel.locator('.cm-l').first().waitFor();
    await panel.locator('.cm-r').first().waitFor({ state: 'detached' });
    equal(await rowsOfCommit(panel), ['Changes (0 files)'], 'the rows of the Commit part with one repository');
    equal(
      gitOf('reading-collector')('log', '--format=%s').trim().split('\n'),
      ['Say more of the collector', 'First commit'],
      'the commits of the application',
    );
    equal(atlas('log', '--format=%s').trim(), 'Our Atlas', 'the commits of the project');
    equal(
      (await readFile(join(folder, '../reading-collector/README.md'), 'utf8')).includes('Changed under'),
      true,
      'what was written in the file of the application',
    );
    await page.locator('[data-tw="git"]').first().click();
    await shot(page, '4-git');
  } catch (error) {
    for (const context of browser.contexts()) {
      for (const page of context.pages()) {
        await shot(page, 'failed');
      }
    }
    throw error;
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of the applications beside a project'));
