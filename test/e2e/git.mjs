/* The changes of a clone and committing them, in a browser on the program with git in a terminal beside it (user
   story 5; FR-027 to FR-029, FR-035, FR-036, SC-005): node test/e2e/git.mjs [name]. What git in a terminal did shows
   in the Commit part, and what the Commit part did is what git in a terminal says. */
import { chmod, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { expand, row } from './page.mjs';
import { assert, cloneOfExample, equal, filesUnder, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

/* within how long a change shows (SC-005) */
const SOON = 1000;

const DOCUMENT = 'documentation/architecture-overview.md';
const SQL = 'ingestion/pipelines/customer-sync/transform.sql';
const NOTE = 'documentation/release-notes.md';

/* a program of its own with a clone of the example open in the IDE and the Commit part showing; the clone says who
   commits, as the git of a person does */
async function atlas(another, errors) {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, 'atlas-platform');
  clone.git('config', 'user.name', 'Dana Lee');
  clone.git('config', 'user.email', 'dana@example.test');
  const page = await newPage(await another(), errors);
  await inIde(page, program, clone.folder);
  await part(page, 'commit');
  await page.locator('[data-panel="commit"] .cm-l').first().waitFor();
  return { program, clone, page };
}
const text = (clone, path) => readFile(join(clone.folder, path), 'utf8');
const add = async (clone, path, more) => writeFile(join(clone.folder, path), (await text(clone, path)) + more);
/* what git says changed, as the lines of git status */
const status = clone => clone.git('status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean);
const commits = clone => Number(clone.git('rev-list', '--count', 'HEAD').trim());

const commit = page => page.locator('[data-panel="commit"]');
/* shows a part of the left side, which has one at a time */
const part = async (page, id) => {
  if (!(await page.locator(`[data-panel="${id}"]`).isVisible()))
    await page.locator(`[data-tw="${id}"]`).first().click();
};
/* the rows of the Commit part in their order: a changelist by its name and how many files it has, an item by its
   name, and a file by its name, the colour of its state and whether it is ticked */
const shown = page =>
  commit(page)
    .locator('.cm-l, .cm-g, .cm-f')
    .evaluateAll(rows =>
      rows.map(one => {
        if (one.matches('.cm-l'))
          return `${one.matches('.on') ? '*' : ''}${one.querySelector('span').textContent} (${one.querySelector('small').textContent})`;
        if (one.matches('.cm-g')) return '  ' + one.querySelector('[data-open]').textContent;
        const name = one.querySelector('.nm');
        return `    [${one.querySelector('input').checked ? 'x' : ' '}] ${name.textContent} ${name.className.replace(/.* v/, '')}`;
      }),
    );
/* waits until the Commit part shows what is expected */
async function shows(page, expected, what, within = SOON) {
  const until = Date.now() + within;
  for (;;) {
    const now = await shown(page);
    if (JSON.stringify(now) === JSON.stringify(expected)) return;
    if (Date.now() > until) equal(now, expected, `${what}, within ${within} ms`);
    await new Promise(next => setTimeout(next, 25));
  }
}
const file = (page, name) => commit(page).locator('.cm-f', { has: page.locator(`.nm:text-is("${name}")`) });
const list = (page, name) => commit(page).locator('.cm-l', { has: page.locator(`span:text-is("${name}")`) });
const menuItem = (page, name) =>
  page.locator('.menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) }).last();
const said = page => page.locator('body > .toast span').first();
const confirm = page => page.locator('.dlg .btn.pri').click();

await test('what git did in a terminal shows, and a commit takes the ticked files and no other', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    await shows(page, ['*Changes (0 files)'], 'the Commit part of a clone with no change');

    /* somebody changes two files and writes a new one, in an editor of their own */
    await add(clone, DOCUMENT, '\nA line more.\n');
    await add(clone, SQL, '\n-- checked\n');
    await writeFile(join(clone.folder, NOTE), '# Release notes\n');
    await shows(
      page,
      [
        '*Changes (2 files)',
        '  Architecture overview',
        '    [x] architecture-overview.md M',
        '  Customer sync',
        '    [x] transform.sql M',
        'Unversioned Files (1 file)',
        '  Documentation',
        '    [ ] release-notes.md U',
      ],
      'the changes somebody made beside the IDE',
    );
    /* the name of a changed item has the colour of its state in the Explorer as well */
    await part(page, 'explorer');
    await expand(page, 'Atlas Platform');
    await expand(page, 'Documentation');
    assert(
      await row(page, 'Architecture overview').locator('.nm.vM').count(),
      'A changed item is not blue in the Explorer.',
    );
    await part(page, 'commit');

    /* one change is left out, the new file is taken with the commit */
    await file(page, 'transform.sql').locator('input').click();
    await file(page, 'release-notes.md').locator('input').click();
    await page.fill('#cm-msg', 'Describe the release\n\nWith a line more in the overview.');
    await page.click('#cm-go');
    await said(page).filter({ hasText: 'Committed 2 files to main' }).waitFor();
    equal(
      clone.git('log', '-1', '--format=%an|%s|%b').trim(),
      'Dana Lee|Describe the release|With a line more in the overview.',
      'the commit as git in a terminal reads it',
    );
    equal(
      clone.git('show', '--name-status', '--format=', 'HEAD').trim().split('\n'),
      [`M\t${DOCUMENT}`, `A\t${NOTE}`],
      'the files of the commit',
    );
    equal(status(clone), [` M ${SQL}`], 'what git says is left after the commit');
    await shows(
      page,
      ['*Changes (1 file)', '  Customer sync', '    [ ] transform.sql M'],
      'what is left in the Commit part: the file that was left out stays out',
    );
    equal(await page.inputValue('#cm-msg'), '', 'the message after a commit');

    /* a commit made in a terminal shows as well */
    clone.git('commit', '--quiet', '-am', 'Check the transformation');
    await shows(page, ['*Changes (0 files)'], 'the Commit part after a commit in a terminal');

    /* "Amend": the last commit gets another message, which starts from the one it has */
    await page.check('#cm-amend');
    equal(await page.inputValue('#cm-msg'), 'Check the transformation', 'the message an amended commit starts from');
    const before = commits(clone);
    await page.fill('#cm-msg', 'Check the transformation of customers');
    await page.click('#cm-go');
    await said(page).filter({ hasText: 'Amended the last commit on main' }).waitFor();
    equal(clone.git('log', '-1', '--format=%s').trim(), 'Check the transformation of customers', 'the amended commit');
    equal(commits(clone), before, 'how many commits there are after an amended one');
    assert(!(await page.isChecked('#cm-amend')), 'Amend stays ticked after the commit it was asked for.');

    /* the messages committed with are there to choose from, the last one first */
    await page.click('#cm-recent');
    equal(
      await page.locator('.menu > .mi > span:not(.lead)').allTextContents(),
      ['Check the transformation of customers', 'Describe the release'],
      'the recent messages',
    );
    await menuItem(page, 'Describe the release').click();
    equal(
      await page.inputValue('#cm-msg'),
      'Describe the release\n\nWith a line more in the overview.',
      'the message that was chosen from the recent ones',
    );
  } finally {
    await program.stop();
  }
});

await test('changelists are the person\'s own, "Rollback…" takes the named files back, and a hook that refuses is quoted', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    const document = await text(clone, DOCUMENT);
    await add(clone, DOCUMENT, '\nA line more.\n');
    await add(clone, SQL, '\n-- checked\n');
    await file(page, 'transform.sql').waitFor();

    /* a changelist of its own for one of the two changes */
    await page.click('#cm-newlist');
    await page.fill('#cl-n', 'Later');
    await confirm(page);
    await list(page, 'Later').waitFor();
    await file(page, 'transform.sql').click({ button: 'right' });
    await menuItem(page, 'Move to Another Changelist').hover();
    await menuItem(page, 'Later').click();
    await shows(
      page,
      [
        '*Changes (1 file)',
        '  Architecture overview',
        '    [x] architecture-overview.md M',
        'Later (1 file)',
        '  Customer sync',
        '    [ ] transform.sql M',
      ],
      'the changes in two changelists',
    );
    /* a changelist is nothing of git: it is kept in the data folder, and the clone has no file more */
    equal(status(clone), [` M ${DOCUMENT}`, ` M ${SQL}`], 'what git says with a changelist more');
    const kept = (await filesUnder(program.data)).filter(path => path.endsWith('changelists.yaml'));
    equal(kept.length, 1, 'how many files hold changelists');
    assert((await readFile(kept[0], 'utf8')).includes('Later'), 'The changelist is not kept in the data folder.');
    /* a name that is taken is refused in words */
    await page.click('#cm-newlist');
    await page.fill('#cl-n', 'later');
    await confirm(page);
    await said(page).filter({ hasText: 'There is a changelist called later already.' }).waitFor();

    /* a hook of the clone refuses: what it says is shown, and nothing is committed */
    const hook = join(clone.folder, '.git', 'hooks', 'pre-commit');
    await writeFile(hook, '#!/bin/sh\necho "The overview needs a reviewer." >&2\necho "Ask Lee." >&2\nexit 1\n');
    await chmod(hook, 0o755);
    const before = commits(clone);
    await page.fill('#cm-msg', 'A line more');
    await page.click('#cm-go');
    await said(page).filter({ hasText: 'The overview needs a reviewer.' }).waitFor();
    assert((await said(page).textContent()).includes('Ask Lee.'), 'Not every line of the hook is shown.');
    equal(commits(clone), before, 'how many commits there are after a hook refused');
    equal(status(clone), [` M ${DOCUMENT}`, ` M ${SQL}`], 'what git says after a hook refused');
    await writeFile(hook, '#!/bin/sh\nexit 0\n');

    /* "Rollback…" lists the ticked files; the change of the one is taken back and the other stays */
    await page.click('#cm-rollback');
    equal(
      await page.locator('.dlg .cm-rb .nm').allTextContents(),
      ['architecture-overview.md'],
      'the files the rollback dialog lists',
    );
    await confirm(page);
    await said(page).filter({ hasText: 'Rolled back local changes in Architecture overview' }).waitFor();
    equal(await text(clone, DOCUMENT), document, 'the file after its rollback');
    equal(status(clone), [` M ${SQL}`], 'what git says after the rollback of one file');
    await shows(
      page,
      ['*Changes (0 files)', 'Later (1 file)', '  Customer sync', '    [ ] transform.sql M'],
      'the Commit part after the rollback',
    );

    /* the changelist that is not the active one can go; its file is in the active one then */
    await list(page, 'Later').click({ button: 'right' });
    await menuItem(page, 'Delete Changelist').click();
    await shows(
      page,
      ['*Changes (1 file)', '  Customer sync', '    [x] transform.sql M'],
      'the Commit part after its changelist was deleted',
    );
    /* and the Explorer asks the same dialog */
    await part(page, 'explorer');
    await expand(page, 'Atlas Platform');
    await expand(page, 'Ingestion');
    await expand(page, 'Pipelines');
    await row(page, 'Customer sync').click({ button: 'right' });
    await menuItem(page, 'Git').hover();
    await menuItem(page, 'Rollback…').click();
    await confirm(page);
    await part(page, 'commit');
    await shows(page, ['*Changes (0 files)'], 'the Commit part after the last change was rolled back');
    equal(status(clone), [], 'what git says after every change was rolled back');
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of the changes and the commit'));
