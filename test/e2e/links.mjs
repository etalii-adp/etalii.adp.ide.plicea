/* The links of the Atlas example in a browser on the program (user story 7; FR-026, FR-038 to FR-040, SC-003):
   node test/e2e/links.mjs [name]. The example is in a repository as it is in this one, beside the components its four
   links lead to, on the branch they name. Each link shows what it leads to as the showcase has it, read-only and with
   where it comes from; nothing is written into the repository and nothing is cloned beside the project; a link is made
   with "Link Repository…" and taken away again; and a root that is changed by hand to a folder that is not there is an
   error with nothing under the link, which leaves when the file is put right. */
import { cp, readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { expand, row } from './page.mjs';
import { assert, committed, equal, inIde, moments, newPage, runner, startProgram } from './program.mjs';
import { serve } from './serve.mjs';
import { kindsOf, openEveryRow, rowsOf, settled } from './tree.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);
const site = await serve(resolve('dist'));

/* where the examples are in the repository they are kept in, which the links of the example name */
const EXAMPLES = 'hosts/_experiments/hosted/examples';
const PROJECT = `${EXAMPLES}/atlas-platform`;
/* the branch the links of the example follow */
const BRANCH = 'develop';
/* the links of the example, each with the folder it leads to */
const LINKS = {
  'Live outage map': 'outage-map',
  'Design system': 'design-system',
  'Identity and access': 'identity-access',
  'Audit logging': 'audit-logging',
};
/* what a real workspace does not show of the showcase: an element that is kept inside the file of its model */
const INSIDE = ['Entity type'];
/* within how long a change in a terminal shows (SC-006) */
const SOON = 2000;

/* an item as it is compared: how deep it is, its name, its kind, its icon in its colour, and the branch of a link */
const line = (item, kind) => `${item.depth} ${item.name} | ${kind} | ${item.colour} ${item.icon} | ${item.link}`;
const menuItem = (page, name) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) }).first();
const properties = page => page.locator('[data-panel="properties"]');
const problems = page => page.locator('[data-panel="problems"] .prb > button');

/* a program of its own, with the example open in a repository that holds the components beside it */
async function atlas(another, errors) {
  const program = await startProgram();
  const repository = join(program.home, 'adp');
  for (const name of ['atlas-platform', 'components'])
    await cp(join('examples', name), join(repository, EXAMPLES, name), { recursive: true });
  const git = committed(repository);
  git('branch', BRANCH);
  const page = await newPage(await another(), errors);
  await inIde(page, program, repository, {}, PROJECT);
  return { program, repository, folder: join(repository, PROJECT), git, page };
}

await test('the four links of the example show what they lead to, as the showcase has it, and nothing is written', async ({
  another,
  errors,
}) => {
  const { program, repository, git, page } = await atlas(another, errors);
  try {
    const before = await moments(repository);
    await openEveryRow(page);
    const real = await rowsOf(page);
    const realKinds = await kindsOf(page, real);

    const showcase = await newPage(await another(), errors);
    await showcase.goto(site.url + 'ide/index.html?backend=browser');
    await showcase.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await openEveryRow(showcase);
    const shown = await rowsOf(showcase);
    const shownKinds = await kindsOf(showcase, shown);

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
      `The project lacks ${JSON.stringify(missing)} and has ${JSON.stringify(more)} beside the showcase.`,
    );
    equal(found, expected, 'the order of the items');

    /* nothing is wrong, nothing in the repository was touched, and what was cloned is in the data folder alone */
    await page.locator('[data-tw="problems"]').first().click();
    await settled(page);
    equal(await problems(page).count(), 0, 'how many problems there are');
    equal(git('status', '--porcelain', '--ignored'), '', 'what git says changed after looking at everything');
    equal(await moments(repository), before, 'when each file was last changed');
    equal((await readdir(repository)).sort(), ['.git', 'hosts'], 'what the repository holds');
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
    for (const said of ['This repository', `${EXAMPLES}/components/design-system`, 'Items inside are read-only'])
      assert((await sheet.textContent()).includes(said), `The Properties of the link do not say: ${said}`);
    equal(await sheet.locator('#p-ref').inputValue(), BRANCH, 'the branch the link follows');

    /* an item under it: its text shows and is not typed in, it is not renamed, and it says where it is from */
    await row(page, 'Theme tokens').click();
    await page.locator('#doc .code').waitFor();
    equal(await page.locator('#doc .code.editing').count(), 0, 'whether the text under a link can be typed in');
    assert(
      (await page.locator('#doc .code').textContent()).length > 20,
      'The document under a link does not show its text.',
    );
    for (const said of ['This repository', `${EXAMPLES}/components/design-system`, 'Read-only, from Design system'])
      assert(
        (await sheet.textContent()).includes(said),
        `The Properties of an item under the link do not say: ${said}`,
      );
    await row(page, 'Theme tokens').click({ button: 'right' });
    const rename = menuItem(page, 'Rename…');
    assert(await rename.evaluate(one => one.classList.contains('dis')), 'An item under a link can be renamed.');
    assert(
      (await rename.textContent()).includes(`Read-only, from Design system @ ${BRANCH}`),
      `Rename… says of an item under a link: ${await rename.textContent()}`,
    );
    await page.keyboard.press('Escape');
    equal(git('status', '--porcelain'), '', 'what git says changed after looking at a link');

    /* "Link Repository…" asks for the repository, the root folder, a name and the branch or tag */
    await row(page, 'Components').click({ button: 'right' });
    await menuItem(page, 'Link Repository…').click();
    await page.fill('#lr-u', '.');
    await page.fill('#lr-f', `${EXAMPLES}/components/nowhere`);
    await page.fill('#lr-n', 'Audit trail');
    await page.fill('#lr-r', '');
    await page.click('.dlg .btn.pri');
    /* one that leads nowhere is not made, and why is said */
    await page
      .locator('.toast', { hasText: `This repository has no folder ${EXAMPLES}/components/nowhere.` })
      .waitFor();
    equal(git('status', '--porcelain'), '', 'what git says changed after a link that was refused');

    await row(page, 'Components').click({ button: 'right' });
    await menuItem(page, 'Link Repository…').click();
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
    assert(
      await row(page, 'Design system').evaluate(one => one.classList.contains('dis')),
      'A link that cannot be followed does not show as disabled.',
    );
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

await browser.close();
await site.close();
process.exit(done('tests of the links of the example in a browser'));
