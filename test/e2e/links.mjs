/* The links of the Atlas example in a browser on the program (user story 7; FR-026, FR-038 to FR-040, SC-003):
   node test/e2e/links.mjs [name]. The example is in a repository as it is in this one, beside the components its four
   links lead to, on the branch they name. Each link shows what it leads to as the online version has it, read-only and with
   where it comes from; nothing is written into the repository and nothing is cloned beside the project; a link is made
   with "Link Repository" and taken away again; a root that is changed by hand to a folder that is not there is an
   error with nothing under the link, which leaves when the file is put right; and each linked repository is a root of
   its own in the git views (FR-041): in the Branches popup, in the log and in "Update Project". */
import '../git-settings.mjs';
import { appendFile, readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { copyOwn } from '../../scripts/own-files.mjs';
import { expand, pageDrawn, row } from './page.mjs';
import {
  APPLICATIONS,
  assert,
  committed,
  equal,
  inIde,
  moments,
  newPage,
  runner,
  startProgram,
  withoutApplications,
} from './program.mjs';
import { serve } from './serve.mjs';
import { kindsOf, openEveryRow, rowsOf, settled } from './tree.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);
const site = await serve(resolve('dist/pages'));

/* where the examples are in the repository they are kept in, which the links of the example name */
const EXAMPLES = 'examples';
const PROJECT = `${EXAMPLES}/atlas-platform`;
/* the branch the links of the example follow */
const BRANCH = 'develop';
/* the links of the example that follow it, each with the folder it leads to; the Live outage map is read as it is
   checked out, so that a person can change it (etalii.adp spec 124) */
const LINKS = {
  'Design system': 'design-system',
  'Identity and access': 'identity-access',
  'Audit logging': 'audit-logging',
};
/* what a real workspace does not show of the online version: an element that is kept inside the file of its model */
const INSIDE = ['Entity type'];
/* within how long a change in a terminal shows (SC-006) */
const SOON = 2000;

/* an item as it is compared: how deep it is, its name, its kind, its icon in its color, and the branch of a link */
const line = (item, kind) => `${item.depth} ${item.name} | ${kind} | ${item.color} ${item.icon} | ${item.link}`;
const menuItem = (page, name) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) }).first();
const properties = page => page.locator('[data-panel="properties"]');
const problems = page => page.locator('[data-panel="problems"] .prb > button');

/* a program of its own, with the example open in a repository that holds the components beside it */
async function atlas(another, errors, { applications = true } = {}) {
  const program = await startProgram();
  const repository = join(program.home, 'adp');
  for (const name of ['atlas-platform', 'components', ...APPLICATIONS]) {
    await copyOwn(join('examples', name), join(repository, EXAMPLES, name));
  }
  if (!applications) {
    await withoutApplications(join(repository, PROJECT), APPLICATIONS);
    /* the git views are looked at with every link at the branch */
    const link = join(repository, PROJECT, 'components/outage-map/.adp');
    await writeFile(link, (await readFile(link, 'utf8')).replace('\n  root:', `\n  ref: ${BRANCH}\n  root:`));
  }
  const git = committed(repository);
  git('branch', BRANCH);
  const page = await newPage(await another(), errors);
  await inIde(page, program, repository, {}, PROJECT);
  return { program, repository, folder: join(repository, PROJECT), git, page };
}

await test('the links of the example show what they lead to, as the online version has it, and nothing is written', async ({
  another,
  errors,
}) => {
  const { program, repository, git, page } = await atlas(another, errors);
  try {
    const before = await moments(repository);
    await openEveryRow(page);
    const real = await rowsOf(page);
    const realKinds = await kindsOf(page, real);

    const inBrowser = await newPage(await another(), errors);
    await inBrowser.goto(site.url + 'ide/index.html?backend=browser');
    await pageDrawn(inBrowser);
    await openEveryRow(inBrowser);
    const shown = await rowsOf(inBrowser);
    const shownKinds = await kindsOf(inBrowser, shown);

    const expected = shown.flatMap((item, at) => (INSIDE.includes(shownKinds[at]) ? [] : line(item, shownKinds[at])));
    const found = real.map((item, at) => line(item, realKinds[at]));
    /* each link is there with the branch it follows, and holds something */
    for (const name of Object.keys(LINKS)) {
      const at = real.findIndex(item => item.name === name && item.link === BRANCH);
      assert(at >= 0, `${name} is no link that follows ${BRANCH}.`);
      assert(real[at + 1]?.depth === real[at].depth + 1, `Nothing shows under ${name}.`);
    }
    const missing = expected.filter(one => !found.includes(one));
    const more = found.filter(one => !expected.includes(one));
    assert(
      !missing.length && !more.length,
      `The project lacks ${JSON.stringify(missing)} and has ${JSON.stringify(more)} beside the online version.`,
    );
    equal(found, expected, 'the order of the items');
    /* the online version's git views know its links as the program's do, so its log is filtered by repository as well (etalii.adp spec 109) */
    equal(
      [await inBrowser.locator('#g-fb').count(), await inBrowser.locator('#g-fr').count()],
      [1, await page.locator('#g-fr').count()],
      'the filters of the log of the online version: of the branch, and of the repository',
    );

    /* nothing is wrong, nothing in the repository was touched, and what was cloned is in the data folder alone */
    await page.locator('[data-tw="problems"]').first().click();
    await settled(page);
    equal(await problems(page).count(), 0, 'how many problems there are');
    equal(git('status', '--porcelain', '--ignored'), '', 'what git says changed after looking at everything');
    equal(await moments(repository), before, 'when each file was last changed');
    equal((await readdir(repository)).sort(), ['.git', 'examples'], 'what the repository holds');
    equal(git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1, 'the work trees of the repository');
    const clones = await readdir(join(program.data, 'links'));
    equal(clones.length, 1, 'how many repositories the program cloned');
    equal(await readdir(join(program.data, 'links', clones[0], 'trees')), [BRANCH], 'the work trees of that clone');
  } finally {
    await program.stop();
  }
});

await test('what a link brings is read-only and says where it comes from, and a link is made and taken away', async ({
  another,
  errors,
}) => {
  const { program, repository, folder, git, page } = await atlas(another, errors);
  try {
    await expand(page, 'Atlas Platform');
    await expand(page, 'Components');
    await expand(page, 'Design system');

    /* the link itself: what it follows, and that what is inside is read-only */
    await row(page, 'Design system').click();
    const sheet = properties(page);
    await sheet.getByText('Linked repository').waitFor();
    for (const said of ['This repository', `${EXAMPLES}/components/design-system`, 'Items inside are read-only']) {
      assert((await sheet.textContent()).includes(said), `The Properties of the link do not say: ${said}`);
    }
    equal(await sheet.locator('#p-ref').inputValue(), BRANCH, 'the branch the link follows');

    /* an item under it: its tool shows it and lets nothing be changed, it is not renamed, and it says where it is from */
    await row(page, 'Theme tokens').click();
    const fields = page.locator('#doc .form :is(input, select, textarea)');
    await fields.first().waitFor();
    equal(
      await page.locator('#doc .form :is(input, select, textarea):enabled').count(),
      0,
      'the fields under a link that can be typed in',
    );
    assert((await fields.count()) > 3, 'The document under a link does not show its fields.');
    for (const said of ['This repository', `${EXAMPLES}/components/design-system`, 'Read-only, from Design system']) {
      assert(
        (await sheet.textContent()).includes(said),
        `The Properties of an item under the link do not say: ${said}`,
      );
    }
    await row(page, 'Theme tokens').click({ button: 'right' });
    const rename = menuItem(page, 'Rename');
    assert(await rename.evaluate(one => one.classList.contains('dis')), 'An item under a link can be renamed.');
    /* the line keeps its key at its end, and says why it is out of use in its title */
    assert(
      ((await rename.getAttribute('title')) ?? '').includes(`Read-only, from Design system @ ${BRANCH}`),
      `Rename says of an item under a link: ${await rename.getAttribute('title')}`,
    );
    await page.keyboard.press('Escape');
    equal(git('status', '--porcelain'), '', 'what git says changed after looking at a link');

    /* "Link Repository" asks for the repository, the root folder, a name and the branch or tag */
    await row(page, 'Components').click({ button: 'right' });
    await menuItem(page, 'Link Repository').click();
    await page.fill('#lr-u', '.');
    await page.fill('#lr-f', `${EXAMPLES}/components/nowhere`);
    await page.fill('#lr-n', 'Audit trail');
    await page.fill('#lr-r', '');
    await page.click('.dlg .btn.pri');
    /* one that leads nowhere is not made, and why is said */
    await page
      .locator('.toast, [data-panel="problems"] .prb > button', {
        hasText: `This repository has no folder ${EXAMPLES}/components/nowhere.`,
      })
      .waitFor({ state: 'attached' });
    equal(git('status', '--porcelain'), '', 'what git says changed after a link that was refused');

    await row(page, 'Components').click({ button: 'right' });
    await menuItem(page, 'Link Repository').click();
    await page.fill('#lr-u', '.');
    await page.fill('#lr-f', `${EXAMPLES}/components/audit-logging`);
    await page.fill('#lr-n', 'Audit trail');
    await page.fill('#lr-r', '');
    await page.click('.dlg .btn.pri');
    await row(page, 'Audit trail').waitFor();
    equal(
      await readFile(join(folder, 'components', 'audit-trail', '.adp'), 'utf8').then(text =>
        text.split('\n').slice(2).join('\n'),
      ),
      [
        'name: "Audit trail"',
        'kind: adp/structure-link@0.0.1',
        'link:',
        '  repository: "."',
        `  root: ${EXAMPLES}/components/audit-logging`,
        '',
      ].join('\n'),
      'the file of the link that was made',
    );
    equal(
      git('status', '--porcelain').split('\n').filter(Boolean).sort(),
      [` M ${PROJECT}/components/.adp`, `?? ${PROJECT}/components/audit-trail/`],
      'what git says changed after a link was made',
    );
    /* it is read as the folder is checked out, so what somebody writes there shows under it */
    await row(page, 'Audit trail').click();
    await sheet.getByText('Linked repository').waitFor();
    equal(await sheet.locator('#p-ref').inputValue(), '', 'the branch of a link that names none');
    assert(
      (await sheet.locator('#p-ref option:checked').textContent()) === 'As it is checked out',
      'The Properties do not say that the link is read as it is checked out.',
    );
    const under = await readdir(join(repository, EXAMPLES, 'components', 'audit-logging'), { withFileTypes: true });
    assert(under.length > 2, 'The component the link leads to holds nothing to show.');

    /* and it is taken away as it was made: the folder of the link and its line, and nothing of what it led to */
    await row(page, 'Audit trail').click({ button: 'right' });
    await menuItem(page, 'Unlink Repository').click();
    await row(page, 'Audit trail').waitFor({ state: 'detached' });
    equal(git('status', '--porcelain'), '', 'what git says changed after the link was taken away');
  } finally {
    await program.stop();
  }
});

await test('a root that is changed by hand to a folder that is not there is an error, which leaves when it is put right', async ({
  another,
  errors,
}) => {
  const { program, folder, page } = await atlas(another, errors);
  try {
    await page.evaluate(() => (window.neverReloaded = true));
    await expand(page, 'Atlas Platform');
    await expand(page, 'Components');
    await expand(page, 'Design system');
    await row(page, 'Theme tokens').waitFor();
    await page.locator('[data-tw="problems"]').first().click();

    const file = join(folder, 'components', 'design-system', '.adp');
    const was = await readFile(file, 'utf8');
    let started = Date.now();
    await writeFile(file, was.replace('components/design-system', 'components/nowhere'));
    const says = `components/design-system/.adp is a link that cannot be followed. This repository at ${BRANCH} has no folder ${EXAMPLES}/components/nowhere.`;
    await problems(page).filter({ hasText: says }).waitFor();
    assert(Date.now() - started <= SOON, `The error showed after ${Date.now() - started} ms.`);
    /* nothing is under the link, and it shows as disabled */
    await row(page, 'Theme tokens').waitFor({ state: 'detached' });
    equal(await row(page, 'Design system').locator('.tw svg').count(), 0, 'whether the link can be opened');
    await page
      .locator('#tree .row.dis', { has: page.locator('.nm:text-is("Design system")') })
      .waitFor()
      .catch(() => {
        throw new Error('A link that cannot be followed does not show as disabled.');
      });
    equal(await problems(page).count(), 1, 'how many problems there are');
    /* the other links are as they were */
    await expand(page, 'Audit logging');
    assert(
      (await row(page, 'Audit logging').locator('.tw.open').count()) === 1,
      'A link beside the one that is wrong does not open.',
    );

    started = Date.now();
    await writeFile(file, was);
    await problems(page).filter({ hasText: says }).waitFor({ state: 'detached' });
    assert(Date.now() - started <= SOON, `The error left after ${Date.now() - started} ms.`);
    await expand(page, 'Design system');
    await row(page, 'Theme tokens').waitFor();
    equal(await problems(page).count(), 0, 'how many problems are left');
    assert(await page.evaluate(() => window.neverReloaded === true), 'The page was loaded again.');
  } finally {
    await program.stop();
  }
});

/* the linked repositories of the Branches popup, each with the branch its link follows */
const popup = async page => {
  if (!(await page.locator('.menu.branches').count())) {
    await page.click('#w-branch');
  }
  await page.locator('.menu.branches').waitFor();
};
const linkedIn = page =>
  page
    .locator('.menu.branches > .mi[data-k^="linked/"]')
    .evaluateAll(lines =>
      lines.map(
        one =>
          `${one.querySelector(':scope > span:not(.lead):not(.mi-hint)').textContent} ${one.querySelector(':scope > .mi-hint')?.textContent}`,
      ),
    );
const linkedLine = (page, name) =>
  page.locator('.menu.branches > .mi[data-k^="linked/"]', { has: page.locator(`:scope > span:text-is("${name}")`) });
const logged = page => page.locator('#g-rows .g-row .msg').allTextContents();
/* waits until the log shows these commits, by the first line of their message */
const logs = async (page, expected, what) => {
  const deadline = Date.now() + 4 * SOON;
  for (;;) {
    const now = await logged(page);
    if (JSON.stringify(now) === JSON.stringify(expected)) {
      return;
    }
    if (Date.now() > deadline) {
      equal(now, expected, what);
      return;
    }
    await page.waitForTimeout(50);
  }
};
/* keeps the log to a repository, with the filter of the log */
const keptTo = async (page, name) => {
  await page.click('#g-fr');
  await menuItem(page, name).click();
  await page.locator('#g-fr b', { hasText: name }).waitFor();
};
const said = (page, words) =>
  page
    .locator('body > .toast span, [data-panel="problems"] .prb > button > span', { hasText: words })
    .first()
    .waitFor({ state: 'attached' });

await test('each linked repository is a root of its own in the git views: it is listed, its log shows, and it is updated', async ({
  another,
  errors,
}) => {
  const { program, repository, git, page } = await atlas(another, errors, { applications: false });
  try {
    /* in the order the links are in the project's folder */
    const NAMES = ['Audit logging', 'Design system', 'Identity and access', 'Live outage map'];
    const COMPONENT = join(repository, EXAMPLES, 'components', 'design-system');
    /* The branch of the links goes on in the repository: a commit, and the branch brought to it. git keeps when a
       commit was made to the second, and the log of every repository is in the order of that: a commit that is to be
       the newest is made in a second of its own. */
    const goesOn = async (words, message) => {
      await page.waitForTimeout(1100);
      await appendFile(join(COMPONENT, 'theme-tokens.theme.json'), `\n${words}\n`);
      git('commit', '--quiet', '-am', message);
      git('branch', '-f', BRANCH, 'main');
      return git('rev-parse', '--short=7', 'HEAD').trim();
    };

    /* The log is that of every repository in one list, until it is kept to one: here each has the one commit there
       is, as far as it is of the folder that repository is read in, the project's own first. A stripe in the color of
       its repository is on each commit, and says the repository where the pointer is on it. */
    const stripes = () =>
      page
        .locator('#g-rows .g-row')
        .evaluateAll(rows => rows.map(row => row.querySelector('.g-root')?.getAttribute('data-root') ?? ''));
    await logs(page, Array(5).fill('As it was written'), 'the log of every repository');
    equal(
      [await page.locator('#g-fr b').textContent(), await page.locator('#g-fb b').textContent()],
      ['All', 'All'],
      'what the filters of the log say at first',
    );
    equal(await stripes(), ['This project', ...NAMES], 'the repository of each commit');
    const striped = await page
      .locator('#g-rows .g-row .g-root')
      .evaluateAll(all =>
        all.map(one =>
          [getComputedStyle(one).backgroundColor, one.title, one.textContent, one.offsetWidth].join(' | '),
        ),
      );
    equal(new Set(striped.map(one => one.split(' | ')[0])).size, 5, 'how many colors the stripes have');
    equal(
      striped.map(one => one.split(' | ').slice(1).join(' | ')),
      ['This project', ...NAMES].map(name => `${name} |  | 4`),
      'what a stripe says where the pointer is on it, and how wide it is',
    );
    /* a stripe that is clicked has every stripe say its repository, and again has them say it no longer; the commit is
       not selected by it */
    await page.locator('#g-rows .g-row .g-root').nth(2).click();
    equal(
      await page.locator('#g-rows .g-row .g-root.named').allTextContents(),
      ['This project', ...NAMES],
      'the names',
    );
    equal(await page.locator('#g-rows .g-row.on').getAttribute('data-c'), '0', 'the commit that is selected');
    await page.locator('#g-rows .g-row .g-root').nth(2).click();
    equal(await page.locator('#g-rows .g-row .g-root.named').count(), 0, 'how many stripes still say a name');
    /* each repository has its own branches on its commit: what is checked out here, and what its link follows */
    equal(
      await page
        .locator('#g-rows .g-row')
        .evaluateAll(rows => rows.map(row => [...row.querySelectorAll('.lbl')].map(one => one.textContent).join(', '))),
      [`${BRANCH}, HEAD → main`, ...NAMES.map(() => `HEAD → ${BRANCH}, main`)],
      'the branches on the commit of each repository',
    );
    /* A commit is that of its repository, also where another has one by the same hash: its details are the files of
       that repository, and it offers what a commit of that repository does. */
    const own = page.locator('#g-rows .g-row').nth(0);
    const design = page.locator('#g-rows .g-row').nth(2);
    equal(await own.getAttribute('data-h'), await design.getAttribute('data-h'), 'the hash of the two commits');
    await design.click();
    await page.locator('#g-det .g-file .nm', { hasText: 'theme-tokens.theme.json' }).first().waitFor();
    equal(await page.locator('#g-rows .g-row.on').getAttribute('data-c'), '2', 'the commit that is selected');
    await design.click({ button: 'right' });
    equal(
      await page.locator('body > .menu > .mi > span:nth-child(2)').allTextContents(),
      ['Copy Revision Number'],
      'what a commit of a linked repository offers in the log of every repository',
    );
    await page.keyboard.press('Escape');
    await own.click();
    await page.waitForFunction(
      () =>
        document.querySelector('#g-det .g-file') &&
        ![...document.querySelectorAll('#g-det .g-file .nm')].some(
          one => one.textContent === 'theme-tokens.theme.json',
        ),
    );
    await own.click({ button: 'right' });
    await menuItem(page, 'Cherry-Pick').waitFor();
    await page.keyboard.press('Escape');

    /* the Branches popup: under the branches of the project's own repository, each linked one with its branch */
    await popup(page);
    equal(
      await page.locator('.menu.branches > .mhead').allTextContents(),
      ['Local', 'Linked repositories'],
      'the headings of the Branches popup',
    );
    equal(
      await linkedIn(page),
      NAMES.map(one => `${one} ${BRANCH}`),
      'the linked repositories of the Branches popup',
    );
    /* it is read: it is updated and looked at, and nothing else is offered */
    await linkedLine(page, 'Design system').hover();
    equal(
      await linkedLine(page, 'Design system').locator(':scope > .menu > .mi > span:nth-child(2)').allTextContents(),
      ['Update', 'Show in Log'],
      'what a linked repository offers',
    );

    /* its log: the commits of the folder the link leads to, on the branch it follows, with the branches there */
    await linkedLine(page, 'Design system').locator(':scope > .menu > .mi', { hasText: 'Show in Log' }).click();
    await logs(page, ['As it was written'], 'the log of a linked repository');
    equal(
      [await page.locator('#g-fr b').textContent(), await page.locator('#g-fb b').textContent()],
      ['Design system', BRANCH],
      'what the filters of the log say of a linked repository',
    );
    equal(
      await page.locator('#g-rows .g-row .lbl').allTextContents(),
      [`HEAD → ${BRANCH}`, 'main'],
      'the branches on the commit of a linked repository',
    );
    /* its commit shows the files of that folder, under the link; nothing of it is taken into what is checked out */
    await page.locator('#g-det .g-file .nm', { hasText: 'theme-tokens.theme.json' }).first().waitFor();
    await page.locator('#g-rows .g-row').first().click({ button: 'right' });
    equal(
      await page.locator('body > .menu > .mi > span:nth-child(2)').allTextContents(),
      ['Copy Revision Number'],
      'what a commit of a linked repository offers',
    );
    await page.keyboard.press('Escape');

    /* the branch goes on: the link reads where it was, until its repository is updated */
    const second = await goesOn('  ', 'Tokens with room at their end');
    /* the project's own repository has that commit at once, and its branches left the commit its own log shows */
    await keptTo(page, 'This project');
    await page.waitForFunction(
      () => document.querySelector('#g-rows .g-row') && !document.querySelector('#g-rows .g-row .lbl'),
    );
    await keptTo(page, 'Design system');
    await page.locator('#g-rows .g-row .lbl').first().waitFor();
    equal(await logged(page), ['As it was written'], 'the log of a linked repository before it is updated');
    equal(
      await page.locator('#g-rows .g-row .lbl').allTextContents(),
      [`HEAD → ${BRANCH}`, 'main'],
      'the branches of a linked repository before it is updated',
    );
    await popup(page);
    await linkedLine(page, 'Design system').hover();
    await linkedLine(page, 'Design system').locator(':scope > .menu > .mi', { hasText: 'Update' }).click();
    await said(page, `Design system is updated to ${second} of ${BRANCH}`);
    /* what came in shows as an update of the project's own does, and the log has it */
    await page.locator('#g-up-rows .g-row', { hasText: 'Tokens with room at their end' }).waitFor();
    await page.click('#g-tab-log');
    await logs(
      page,
      ['Tokens with room at their end', 'As it was written'],
      'the log of a linked repository after it was updated',
    );
    equal(await page.locator('#g-fr b').textContent(), 'Design system', 'the repository whose log shows');
    /* what that commit did to a file of the linked repository, read there */
    const file = page.locator('#g-det .g-file', { has: page.locator('.nm:text-is("theme-tokens.theme.json")') });
    await file.first().dblclick();
    await page.locator('#tabs .on', { hasText: 'Diff: theme-tokens.theme.json' }).waitFor();
    await page.locator('#doc .diff #df-count', { hasText: /^1 difference$/ }).waitFor();
    await file.first().click({ button: 'right' });
    equal(
      await page.locator('body > .menu > .mi > span:nth-child(2)').allTextContents(),
      ['Show Diff'],
      'what a file of a commit of a linked repository offers',
    );
    await page.keyboard.press('Escape');

    /* the filter of the repository offers all of them, the project's own and each linked one, and leads back */
    await page.click('#g-fr');
    equal(
      await page.locator('body > .menu > .mi > span:nth-child(2)').allTextContents(),
      ['All', 'This project', ...NAMES],
      'the repositories whose log can show',
    );
    /* All of them: the commit that came in is the newest, and the line from it goes to the commit before it of its
       own repository, past those of the others, which are in a lane beside it. */
    await menuItem(page, 'All').click();
    await page.locator('#g-fr b', { hasText: 'All' }).waitFor();
    await logs(
      page,
      ['Tokens with room at their end', ...Array(5).fill('As it was written')],
      'the log of every repository after one was updated',
    );
    equal(
      await stripes(),
      ['Design system', 'This project', 'Audit logging', 'Design system', 'Identity and access', 'Live outage map'],
      'the repository of each commit after one was updated',
    );
    equal(
      await page.locator('#g-rows svg').evaluate(graph => ({
        lines: [...graph.querySelectorAll('path')].map(line => line.getAttribute('d')),
        dots: [...graph.querySelectorAll('circle')].map(dot => dot.getAttribute('cx')),
      })),
      { lines: ['M14 13L14 91'], dots: ['14', '28', '28', '14', '14', '14'] },
      'the graph of the log of every repository',
    );
    /* a branch is one of the project's own repository: the log is kept to that repository with it, and is that of
       every repository again without it */
    await page.click('#g-fb');
    await menuItem(page, 'main').click();
    await page.locator('#g-fr b', { hasText: 'This project' }).waitFor();
    await logs(page, ['As it was written'], 'the log of a branch of the project');
    equal(await page.locator('#g-rows .g-row .g-root').count(), 0, 'how many stripes the log of one repository has');
    await page.click('#g-fb');
    await menuItem(page, 'All Branches').click();
    await page.locator('#g-fr b', { hasText: 'All' }).waitFor();
    await logs(
      page,
      ['Tokens with room at their end', ...Array(5).fill('As it was written')],
      'the log of every repository again',
    );
    await keptTo(page, 'This project');
    await page.locator('#g-fb b', { hasText: 'All' }).waitFor();
    await logs(page, ['As it was written'], "the log of the project's own repository");

    /* "Update Project" updates the linked repositories with the project's own, and says which came in */
    const third = await goesOn(' ', 'Tokens with more room');
    await page.click('#w-pull');
    await page.locator('.dlg h2', { hasText: 'Update Project' }).waitFor();
    await page.click('.dlg .btn.pri');
    await said(
      page,
      `Audit logging, Design system, Identity and access and Live outage map are updated to ${third} of ${BRANCH}. This repository has no remote: there is nothing to update from`,
    );

    /* nothing of it was written into the repository, and nothing was cloned beside the project */
    equal(git('status', '--porcelain', '--ignored'), '', 'what git says changed after the git views were used');
    equal(git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1, 'the work trees of the repository');
    equal((await readdir(repository)).sort(), ['.git', 'examples'], 'what the repository holds');
  } finally {
    await program.stop();
  }
});

await browser.close();
await site.close();
process.exit(done('tests of the links of the example in a browser'));
