/* The changes of a clone, committing them, the shelf, "Update Project" and "Push Commits", in a browser on the program
   with git in a terminal beside it (user story 5; FR-027 to FR-032, FR-035, FR-036, SC-005): node test/e2e/git.mjs
   [name]. What git in a terminal did shows in the Commit part, and what the Commit part did is what git in a terminal
   says. */
import { chmod, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { expand, row } from './page.mjs';
import { assert, cloneOfExample, equal, filesUnder, gitIn, inIde, newPage, runner, startProgram } from './program.mjs';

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
          return `${one.matches('.on') ? '*' : ''}${one.querySelector(':scope > span:not(.tw)').textContent} (${one.querySelector('small').textContent})`;
        if (one.matches('.cm-g')) return '  ' + one.querySelector(':scope > span:not(.tw)').textContent;
        const name = one.querySelector('.nm');
        return `    [${one.querySelector('input').checked ? 'x' : ' '}] ${name.textContent} ${name.className.replace(/.* v/, '')}`;
      }),
    );
/* the rows of the Shelf tab in their order: a shelved change by its name and what is said of it in grey, a file by
   its name, the colour of its state and its folder, and what is under "Recently Deleted" further in */
const shelf = page =>
  commit(page)
    .locator('.sf-s, .sf-d, .sf-f')
    .evaluateAll(rows =>
      rows.map(one => {
        const under = one.matches('.sf-u') ? '  ' : '';
        if (one.matches('.sf-d')) return 'Recently Deleted';
        if (one.matches('.sf-s'))
          return `${under}${one.querySelector(':scope > span:not(.tw)').textContent} (${one.querySelector('small').textContent})`;
        const name = one.querySelector('.nm');
        return `${under}  ${name.textContent} ${name.className.replace(/.* v/, '')} ${one.querySelector('small').textContent}`;
      }),
    );
/* waits until the Commit part shows what is expected, or its Shelf tab where that is what is read */
async function shows(page, expected, what, within = SOON, read = shown) {
  const until = Date.now() + within;
  for (;;) {
    const now = await read(page);
    if (JSON.stringify(now) === JSON.stringify(expected)) return;
    if (Date.now() > until) equal(now, expected, `${what}, within ${within} ms`);
    await new Promise(next => setTimeout(next, 25));
  }
}
const shelves = (page, expected, what) => shows(page, expected, what, SOON, shelf);
const shelved = (page, name) => commit(page).locator('.sf-s', { has: page.locator(`span:text-is("${name}")`) });
const shelvedFile = (page, name) => commit(page).locator('.sf-f', { has: page.locator(`.nm:text-is("${name}")`) });
const file = (page, name) => commit(page).locator('.cm-f', { has: page.locator(`.nm:text-is("${name}")`) });
const list = (page, name) => commit(page).locator('.cm-l', { has: page.locator(`span:text-is("${name}")`) });
const menuItem = (page, name) =>
  page.locator('.menu > .mi:visible', { has: page.locator(`:scope > span:text-is("${name}")`) }).last();
const said = page => page.locator('body > .toast span').first();
const confirm = page => page.locator('.dlg .btn.pri').click();
/* the name of the row that is selected, or nothing */
const selected = page =>
  commit(page)
    .locator('.sel')
    .evaluateAll(rows => rows.map(one => one.querySelector(':scope > span:not(.tw)').textContent).join());
/* the files a rollback dialog lists, each with whether it is ticked */
const rolled = page =>
  page
    .locator('.dlg .cm-rb .cm-f')
    .evaluateAll(rows =>
      rows.map(one => `[${one.querySelector('input').checked ? 'x' : ' '}] ${one.querySelector('.nm').textContent}`),
    );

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
        '    [ ] architecture-overview.md M',
        '  Customer sync',
        '    [ ] transform.sql M',
        'Unversioned Files (1 file)',
        '  Documentation',
        '    [ ] release-notes.md U',
      ],
      'the changes somebody made beside the IDE, of which none is ticked',
    );
    /* the name of a changed item has the colour of its state in the Explorer as well */
    await part(page, 'explorer');
    await expand(page, 'Atlas Platform');
    await expand(page, 'Documentation');
    assert(
      await row(page, 'Architecture overview').locator('.nm.vM').count(),
      'A changed item is not blue in the Explorer.',
    );
    /* "Commit…" by its key shows the Commit part with the files of the active changelist ticked, and the message
       ready to be typed */
    await page.keyboard.press('Control+k');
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
      'what "Commit…" ticks',
    );
    equal(await page.evaluate(() => document.activeElement?.id), 'cm-msg', 'what has the keyboard after "Commit…"');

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

    /* a click on a row selects it and ticks nothing; the space bar ticks the selected row, and the arrows go from
       row to row and close and open one */
    await file(page, 'transform.sql').locator('.nm').click();
    equal(await selected(page), 'transform.sql', 'the row a click selects');
    assert(!(await file(page, 'transform.sql').locator('input').isChecked()), 'A click on a row ticked it.');
    await page.keyboard.press('Space');
    assert(await file(page, 'transform.sql').locator('input').isChecked(), 'The space bar did not tick the row.');
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowUp');
    equal(await selected(page), 'Customer sync', 'the row the arrow up goes to');
    await page.keyboard.press('ArrowLeft');
    await shows(page, ['*Changes (1 file)', '  Customer sync'], 'the rows with the item closed');
    await page.keyboard.press('ArrowRight');
    await shows(
      page,
      ['*Changes (1 file)', '  Customer sync', '    [ ] transform.sql M'],
      'the rows with the item opened again',
    );
    /* the toolbar closes every row and opens every row */
    await page.click('#cm-collapse');
    await shows(page, ['*Changes (1 file)'], 'the rows after "Collapse All"');
    await page.click('#cm-expand');
    await shows(
      page,
      ['*Changes (1 file)', '  Customer sync', '    [ ] transform.sql M'],
      'the rows after "Expand All"',
    );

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
    await list(page, 'Changes').click({ button: 'right' });
    await menuItem(page, 'New Changelist…').click();
    await page.fill('#cl-n', 'Soon');
    await confirm(page);
    await list(page, 'Soon').waitFor();
    /* "Edit Changelist…" by its key, on the row that is selected */
    await list(page, 'Soon').locator('span', { hasText: 'Soon' }).click();
    await page.keyboard.press('F2');
    equal(await page.inputValue('#cl-n'), 'Soon', 'the name "Edit Changelist…" starts from');
    await page.fill('#cl-n', 'Later');
    await confirm(page);
    await list(page, 'Later').waitFor();
    /* "Move to Another Changelist…" asks which one, and starts from the other one there is */
    await file(page, 'transform.sql').click({ button: 'right' });
    await menuItem(page, 'Move to Another Changelist…').click();
    equal(await page.inputValue('#mv-n'), 'Later', 'the changelist the dialog starts from');
    await confirm(page);
    await shows(
      page,
      [
        '*Changes (1 file)',
        '  Architecture overview',
        '    [ ] architecture-overview.md M',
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
    await list(page, 'Changes').click({ button: 'right' });
    await menuItem(page, 'New Changelist…').click();
    await page.fill('#cl-n', 'later');
    await confirm(page);
    await said(page).filter({ hasText: 'There is a changelist called later already.' }).waitFor();

    /* a hook of the clone refuses: what it says is shown, and nothing is committed */
    const hook = join(clone.folder, '.git', 'hooks', 'pre-commit');
    await writeFile(hook, '#!/bin/sh\necho "The overview needs a reviewer." >&2\necho "Ask Lee." >&2\nexit 1\n');
    await chmod(hook, 0o755);
    const before = commits(clone);
    assert(await page.isDisabled('#cm-go'), 'A commit is offered with no file ticked.');
    await page.keyboard.press('Control+k');
    await page.fill('#cm-msg', 'A line more');
    await page.click('#cm-go');
    await said(page).filter({ hasText: 'The overview needs a reviewer.' }).waitFor();
    assert((await said(page).textContent()).includes('Ask Lee.'), 'Not every line of the hook is shown.');
    equal(commits(clone), before, 'how many commits there are after a hook refused');
    equal(status(clone), [` M ${DOCUMENT}`, ` M ${SQL}`], 'what git says after a hook refused');
    await writeFile(hook, '#!/bin/sh\nexit 0\n');

    /* "Rollback…" lists every change with the selected one ticked, counts what is ticked, and is left with "Close";
       the change of the one is taken back and the other stays */
    await file(page, 'architecture-overview.md').locator('.nm').click();
    await page.click('#cm-rollback');
    equal(
      await rolled(page),
      ['[x] architecture-overview.md', '[ ] transform.sql'],
      'the files the rollback dialog lists',
    );
    equal(await page.locator('.dlg .cm-count').textContent(), '1 modified', 'what the rollback dialog counts');
    assert(await page.isDisabled('#rb-del'), 'Deleting added files is offered where none is ticked.');
    equal(await page.locator('.dlg .btn[data-x]').textContent(), 'Close', 'the button that leaves the dialog');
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
      ['*Changes (1 file)', '  Customer sync', '    [ ] transform.sql M'],
      'the Commit part after its changelist was deleted',
    );

    /* a file that was added and never committed is deleted where "Delete local copies of added files" is ticked */
    await writeFile(join(clone.folder, NOTE), '# Release notes\n');
    clone.git('add', NOTE);
    await commit(page).locator('.cm-f .nm.vA:text-is("release-notes.md")').waitFor();
    await file(page, 'release-notes.md').click({ button: 'right' });
    await menuItem(page, 'Rollback…').click();
    equal(await rolled(page), ['[x] release-notes.md', '[ ] transform.sql'], 'the files of the second rollback');
    equal(await page.locator('.dlg .cm-count').textContent(), '1 added', 'what the second rollback counts');
    await page.check('#rb-del');
    await confirm(page);
    await shows(
      page,
      ['*Changes (1 file)', '  Customer sync', '    [ ] transform.sql M'],
      'the Commit part after the added file was rolled back',
    );
    equal(status(clone), [` M ${SQL}`], 'what git says after an added file was rolled back and deleted');

    /* the Explorer asks for a commit of an item with its files ticked, and asks the same rollback dialog */
    await part(page, 'explorer');
    await expand(page, 'Atlas Platform');
    await expand(page, 'Ingestion');
    await expand(page, 'Pipelines');
    await row(page, 'Customer sync').click({ button: 'right' });
    await menuItem(page, 'Git').hover();
    await menuItem(page, 'Commit…').click();
    await shows(
      page,
      ['*Changes (1 file)', '  Customer sync', '    [x] transform.sql M'],
      'what "Commit…" on an item ticks',
    );
    await part(page, 'explorer');
    await row(page, 'Customer sync').click({ button: 'right' });
    await menuItem(page, 'Git').hover();
    await menuItem(page, 'Rollback…').click();
    equal(await rolled(page), ['[x] transform.sql'], 'the files the rollback from the Explorer ticks');
    await confirm(page);
    await part(page, 'commit');
    await shows(page, ['*Changes (0 files)'], 'the Commit part after the last change was rolled back');
    equal(status(clone), [], 'what git says after every change was rolled back');
  } finally {
    await program.stop();
  }
});

await test('the shelf sets changes aside and brings them back, whole or file by file, with a conflict where it must', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    const document = await text(clone, DOCUMENT);
    const sql = await text(clone, SQL);
    await add(clone, DOCUMENT, '\nA line more.\n');
    await add(clone, SQL, '\n-- checked\n');
    await writeFile(join(clone.folder, NOTE), '# Release notes\n');
    await file(page, 'release-notes.md').waitFor();
    assert(!(await page.locator('#cm-tab-shelf').count()), 'The tab "Shelf" is there with nothing shelved.');

    /* "Shelve Silently" sets the changes of the selected changelist aside under its name: the files are as the last
       commit has them, and git knows of no stash and of no file more */
    await list(page, 'Changes').locator('span', { hasText: 'Changes' }).click();
    await page.click('#cm-shelve');
    await said(page).filter({ hasText: 'Shelved 2 files as Changes' }).waitFor();
    equal([await text(clone, DOCUMENT), await text(clone, SQL)], [document, sql], 'the files after they were shelved');
    equal(status(clone), [`?? ${NOTE}`], 'what git says after two files were shelved');
    equal(clone.git('stash', 'list'), '', 'the stashes of the clone');
    /* (the item a new file is listed under is the folder it is in until the hierarchy has it as an item of its own) */
    await shows(
      page,
      ['*Changes (0 files)', 'Unversioned Files (1 file)', '    [ ] release-notes.md U'],
      'the Commit part after two files were shelved',
      SOON,
      async () => (await shown(page)).filter(line => !/^ {2}\S/.test(line)),
    );
    /* it is kept in the data folder, as a patch per file */
    const kept = await filesUnder(program.data);
    equal(
      [kept.filter(path => path.endsWith('shelf.yaml')).length, kept.filter(path => path.endsWith('.patch')).length],
      [1, 2],
      'the files that hold the shelf',
    );

    /* the tab "Shelf" is there from then on: a shelved change with how many files it has and when it was made, and
       its files with their folders once it is opened */
    await page.click('#cm-tab-shelf');
    await shelves(page, ['Changes (2 files, moments ago)'], 'the Shelf tab with one shelved change');
    await shelved(page, 'Changes').locator('.tw').click();
    await shelves(
      page,
      [
        'Changes (2 files, moments ago)',
        '  architecture-overview.md M documentation',
        '  transform.sql M ingestion/pipelines/customer-sync',
      ],
      'the files of the shelved change',
    );

    /* "Shelve Changes…" asks which changes and under what name; a file git does not track is no file any more */
    await page.click('#cm-tab-commit');
    await file(page, 'release-notes.md').click({ button: 'right' });
    await menuItem(page, 'Shelve Changes…').click();
    equal(await rolled(page), ['[x] release-notes.md'], 'the files "Shelve Changes…" lists');
    equal(await page.inputValue('#sh-n'), 'Changes', 'the name "Shelve Changes…" starts from');
    await page.fill('#sh-n', 'Notes');
    await confirm(page);
    await said(page).filter({ hasText: 'Shelved 1 file as Notes' }).waitFor();
    assert(!(await filesUnder(clone.folder)).some(path => path.endsWith('release-notes.md')), 'The new file stayed.');
    equal(status(clone), [], 'what git says with everything shelved');
    await shows(page, ['*Changes (0 files)'], 'the Commit part with everything shelved');

    /* "Unshelve…" of one file asks the changelist, here a new one, and takes the file off the shelf */
    await page.click('#cm-tab-shelf');
    await shelvedFile(page, 'transform.sql').click({ button: 'right' });
    await menuItem(page, 'Unshelve…').click();
    equal(await page.inputValue('#us-n'), 'Changes', 'the changelist "Unshelve…" starts from');
    assert(await page.isChecked('#us-rm'), 'What came back stays on the shelf unless somebody says otherwise.');
    await page.fill('#us-n', 'Later');
    await confirm(page);
    await said(page).filter({ hasText: 'Unshelved 1 file' }).waitFor();
    equal(await text(clone, SQL), sql + '\n-- checked\n', 'the file that came back');
    equal(status(clone), [`M  ${SQL}`], 'what git says after one file came back');
    await shelves(
      page,
      ['Notes (1 file, moments ago)', 'Changes (1 file, moments ago)', '  architecture-overview.md M documentation'],
      'the Shelf tab after one file came back',
    );
    await page.click('#cm-tab-commit');
    await shows(
      page,
      ['*Changes (0 files)', 'Later (1 file)', '  Customer sync', '    [ ] transform.sql M'],
      'the changelist the file came back into',
    );

    /* "Unshelve Silently" of the selected shelved change: its file is back, as an added one, and it is listed under
       "Recently Deleted", from where it is restored */
    await page.click('#cm-tab-shelf');
    assert(await page.isDisabled('#sf-unshelve'), '"Unshelve Silently" is offered with no row selected.');
    await shelved(page, 'Notes').locator('span', { hasText: 'Notes' }).click();
    await page.click('#sf-unshelve');
    await shelves(
      page,
      ['Changes (1 file, moments ago)', '  architecture-overview.md M documentation', 'Recently Deleted'],
      'the Shelf tab after a shelved change came back whole',
    );
    equal(await text(clone, NOTE), '# Release notes\n', 'the new file that came back');
    equal(status(clone), [`A  ${NOTE}`, `M  ${SQL}`], 'what git says after the new file came back');
    await commit(page).locator('.sf-d .tw').click();
    await shelves(
      page,
      [
        'Changes (1 file, moments ago)',
        '  architecture-overview.md M documentation',
        'Recently Deleted',
        '  Notes (1 file, moments ago)',
      ],
      'what is under "Recently Deleted"',
    );
    await shelved(page, 'Notes').click({ button: 'right' });
    await menuItem(page, 'Restore').click();
    await shelves(
      page,
      ['Notes (1 file, moments ago)', 'Changes (1 file, moments ago)', '  architecture-overview.md M documentation'],
      'the Shelf tab after a shelved change was restored',
    );
    /* "Delete…" by its key lists it as deleted again, and from there it is deleted for good, which is asked first */
    await shelved(page, 'Notes').locator('span', { hasText: 'Notes' }).click();
    await page.keyboard.press('Delete');
    await shelved(page, 'Notes').and(page.locator('.sf-u')).waitFor();
    await shelved(page, 'Notes').click({ button: 'right' });
    await menuItem(page, 'Delete…').click();
    equal(await page.locator('.dlg h2').textContent(), 'Delete Shelved Changes', 'what is asked');
    await confirm(page);
    await shelves(
      page,
      ['Changes (1 file, moments ago)', '  architecture-overview.md M documentation'],
      'the Shelf tab after a shelved change was deleted for good',
    );
    equal(
      (await filesUnder(program.data)).filter(path => path.endsWith('.patch')).length,
      1,
      'the patches that are left',
    );

    /* somebody commits another change of the same lines meanwhile: "Unshelve…" by its key merges, and says where
       the conflict is */
    await add(clone, DOCUMENT, '\nAnother line.\n');
    clone.git('commit', '--quiet', '-m', 'Another line', '--', DOCUMENT);
    await shelved(page, 'Changes').locator('span', { hasText: 'Changes' }).click();
    await page.keyboard.press('Control+Shift+U');
    await confirm(page);
    await said(page)
      .filter({ hasText: `Unshelved 1 file, with conflicts in ${DOCUMENT}` })
      .waitFor();
    const merged = await text(clone, DOCUMENT);
    assert(
      merged.includes('<<<<<<<') && merged.includes('A line more.') && merged.includes('Another line.'),
      'The file does not hold both changes with the conflict between them.',
    );
    await page.click('#cm-tab-commit');
    await commit(page).locator('.cm-f .nm.vC:text-is("architecture-overview.md")').waitFor();
  } finally {
    await program.stop();
  }
});

/* the commits "Update Info" lists, and the files beside them: each by its name, the colour of its state and its
   folder */
const cameIn = page =>
  page.locator('#g-up-rows .g-row').evaluateAll(rows => rows.map(one => one.querySelector('.msg').textContent));
const updated = page =>
  page.locator('#g-up-files .sf-f').evaluateAll(rows =>
    rows.map(one => {
      const name = one.querySelector('.nm');
      return `${name.textContent} ${name.className.replace(/.* v/, '')} ${one.querySelector('small').textContent}`;
    }),
  );
/* the buttons of the dialog that is open, in their order */
const buttons = page => page.locator('.dlg .acts .btn').allTextContents();
/* A remote the clone follows, and a clone of that remote somebody else works in: `there` is git in the remote,
   `theirs` git in their clone, and `pushed` commits a file there, on top of what the remote has, and pushes it. */
function followed(program, clone) {
  const remote = join(program.home, 'remote.git');
  clone.git('init', '--quiet', '--bare', '--initial-branch=main', remote);
  clone.git('remote', 'add', 'origin', remote);
  clone.git('-c', 'push.negotiate=false', 'push', '--quiet', '--set-upstream', 'origin', 'main');
  const other = join(program.home, 'other');
  clone.git('clone', '--quiet', remote, other);
  const theirs = gitIn(other);
  const pushed = async (path, content, message) => {
    theirs('pull', '--quiet', '--ff-only');
    await writeFile(join(other, path), content);
    theirs('add', '--', path);
    theirs('commit', '--quiet', '-m', message);
    theirs('push', '--quiet');
  };
  return { there: gitIn(remote), theirs, pushed };
}

await test('"Update Project" asks how, takes in what the remote has with the local changes kept, and shows what came in', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    const { pushed } = followed(program, clone);
    const head = () => clone.git('rev-parse', 'HEAD').trim();
    const sql = await text(clone, SQL);

    /* they push a change and a new file; here a file is changed and not committed */
    await pushed(DOCUMENT, (await text(clone, DOCUMENT)) + '\nTheirs.\n', 'A line of theirs');
    await pushed('documentation/theirs.md', '# Theirs\n', 'A page of theirs');
    await add(clone, SQL, '\n-- checked\n');
    await shows(
      page,
      ['*Changes (1 file)', '  Customer sync', '    [ ] transform.sql M'],
      'the change that is not committed',
    );

    /* "Fetch" asks the remote and takes nothing in: the arrow says how many commits there are to take in */
    await page.click('#w-fetch');
    await said(page).filter({ hasText: 'Fetched. origin/main has 2 commits to take in.' }).waitFor();
    equal((await page.locator('#w-pull').textContent()).trim(), '2', 'what the arrow of the update says');

    /* the arrow asks how: merge is chosen, nothing is remembered, and a reset is offered apart from the two */
    const was = head();
    await page.click('#w-pull');
    equal(await page.locator('.dlg h2').textContent(), 'Update Project', 'what is asked');
    equal(await buttons(page), ['Reset to the Remote Branch', 'Cancel', 'OK'], 'the buttons of "Update Project"');
    equal(
      [await page.isChecked('#up-merge'), await page.isChecked('#up-rebase'), await page.isChecked('#up-dont')],
      [true, false, false],
      'what "Update Project" has chosen when it opens',
    );
    await page.check('#up-rebase');
    await confirm(page);
    await said(page).filter({ hasText: '2 files updated in 2 commits' }).waitFor();
    assert(head() !== was, 'The branch is where it was.');
    equal(clone.git('rev-parse', 'main'), clone.git('rev-parse', 'origin/main'), 'the branch after the update');
    assert((await text(clone, DOCUMENT)).endsWith('\nTheirs.\n'), 'The file they changed is as it was.');
    equal(await text(clone, 'documentation/theirs.md'), '# Theirs\n', 'the file they added');
    /* the change that was not committed is back, and the shelf it was on meanwhile is listed as deleted */
    equal(await text(clone, SQL), sql + '\n-- checked\n', 'the change that was not committed');
    await shows(
      page,
      ['*Changes (1 file)', '  Customer sync', '    [ ] transform.sql M'],
      'the change that was not committed, back in its changelist',
    );
    await page.click('#cm-tab-shelf');
    await commit(page).locator('.sf-d .tw').click();
    const aside = await shelf(page);
    assert(
      aside.length === 2 &&
        aside[0] === 'Recently Deleted' &&
        /^ {2}Uncommitted changes before Update at \d+ \w+ \d{4}, \d\d:\d\d \[Changes\] \(1 file, moments ago\)$/.test(
          aside[1],
        ),
      'The shelf the update left is not listed as deleted: ' + JSON.stringify(aside),
    );
    await page.click('#cm-tab-commit');

    /* "Update Info" shows what came in, the newest first, and the files that are another now */
    await page.locator('#g-tab-update.on').waitFor();
    assert(
      /^Update Info: \d+ \w+ \d{4}, \d\d:\d\d$/.test(await page.locator('#g-tab-update').textContent()),
      'The tab does not say when the update was.',
    );
    equal(await cameIn(page), ['A page of theirs', 'A line of theirs'], 'the commits that came in');
    equal(
      await updated(page),
      ['architecture-overview.md M documentation', 'theirs.md A documentation'],
      'the files that are another now',
    );
    equal(
      await page.locator('#g-up-files h6').textContent(),
      '2 files updated in 2 commits',
      'what "Update Info" says of it',
    );
    /* the log is beside it, and "Update Info" goes when it is closed */
    await page.click('#g-tab-log');
    await page.locator('#g-br').waitFor();
    await page.click('#g-tab-close');
    await page.locator('#g-br').waitFor();
    equal(await page.locator('#g-tab-update').count(), 0, 'the tabs after "Update Info" was closed');

    /* a commit of one's own, and one more of theirs: merged this time, and not asked again from then on */
    clone.git('commit', '--quiet', '-m', 'Checked', '--', SQL);
    await pushed('documentation/theirs.md', '# Theirs\n\nMore.\n', 'More of theirs');
    await page.keyboard.press('Control+t');
    equal(await page.locator('.dlg h2').textContent(), 'Update Project', 'what the key asks');
    assert(await page.isChecked('#up-rebase'), 'What was chosen the last time is not chosen.');
    await page.check('#up-merge');
    await page.check('#up-dont');
    await confirm(page);
    await said(page).filter({ hasText: '1 file updated in 1 commit' }).waitFor();
    equal(clone.git('log', '-1', '--format=%P').trim().split(' ').length, 2, 'the parents of the merge commit');
    const settings = (await filesUnder(program.settings)).filter(path => path.endsWith('settings.yaml'));
    equal(settings.length, 1, 'the files that hold the settings of the person');
    assert(/^update: merge$/m.test(await readFile(settings[0], 'utf8')), 'The settings do not say how to update.');
    await page.click('#g-tab-close');

    await pushed('documentation/theirs.md', '# Theirs\n\nMore, and\n', 'Still more of theirs');
    await pushed('documentation/theirs.md', '# Theirs\n\nMore, and more.\n', 'And still more');
    await page.click('#w-pull');
    await said(page).filter({ hasText: '1 file updated in 2 commits' }).waitFor();
    equal(await page.locator('.dlg').count(), 0, 'the dialogs of an update that is not asked about');
    equal(await text(clone, 'documentation/theirs.md'), '# Theirs\n\nMore, and more.\n', 'what came in');

    /* the Git menu says how it updates, and asks again from there; "Reset to the Remote Branch" asks once more, with
       how many commits that are */
    await page.locator('#menus button', { hasText: 'Git' }).click();
    await menuItem(page, 'Update Method').click();
    assert(await menuItem(page, 'Merge').locator('.lead svg').count(), 'The Git menu does not say that it merges.');
    await menuItem(page, 'Ask Every Time').click();
    await page.click('#w-pull');
    await page.locator('.dlg .btn.oth').click();
    equal(await page.locator('.dlg h2').textContent(), 'Reset to the Remote Branch', 'what a reset asks');
    const ahead = Number(clone.git('rev-list', '--count', 'origin/main..main').trim());
    assert(ahead === 3, `The branch has ${ahead} commits of its own, where it has a commit and two merges.`);
    assert(
      (await page.locator('.dlg p').textContent()).startsWith(
        'main will be as origin/main has it. 3 commits that were not pushed will be gone',
      ),
      'The reset does not say what will be gone: ' + (await page.locator('.dlg p').textContent()),
    );
    equal(await buttons(page), ['Cancel', 'Reset'], 'the buttons of the reset');
    await confirm(page);
    await said(page)
      .filter({ hasText: 'main is as origin/main has it: 3 commits that were not pushed are gone' })
      .waitFor();
    equal(clone.git('rev-parse', 'main'), clone.git('rev-parse', 'origin/main'), 'the branch after the reset');
    equal(await text(clone, SQL), sql, 'the file of the commit that is gone');

    /* a branch that follows none says what is missing */
    clone.git('switch', '--quiet', '-c', 'solo');
    await page.locator('#w-branch', { hasText: 'solo' }).waitFor();
    await page.click('#w-pull');
    await confirm(page);
    await said(page)
      .filter({ hasText: 'solo follows no branch of a remote, so there is nothing to update it from.' })
      .waitFor();
  } finally {
    await program.stop();
  }
});

/* What "Push Commits" lists: the line of the branch and where it goes, the commits under it, and beside them the
   folders with how many files each holds and their files, each by its name and the colour of its state. */
const going = async page => ({
  line: (await page.locator('.push-l').textContent()).replace(/\s+/g, ' ').trim(),
  commits: await page.locator('.push-r').allTextContents(),
  files: await page.locator('#push-files > div').evaluateAll(rows =>
    rows.map(one => {
      const name = one.querySelector('.nm');
      return one.matches('.push-d')
        ? `${name.textContent} (${one.querySelector('small').textContent})`
        : `  ${name.textContent} ${name.className.replace(/.* v/, '')}`;
    }),
  ),
});
/* the button of "Push Commits" that pushes, and the arrow beside it */
const pushNow = page => page.locator('.dlg .btn.pri.split');
const underArrow = page => page.locator('.dlg .more .mi');

await test('"Push Commits" shows what goes out before it goes, a push that is rejected updates and goes again, and "Force Push" asks once more', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    const { there, pushed } = followed(program, clone);
    const same = (branch, what) => equal(there('rev-parse', branch), clone.git('rev-parse', branch), what);
    const ahead = count => page.locator('#w-push', { hasText: String(count) }).waitFor();

    /* nothing to push: the dialog says where a push would go, and there is nothing to confirm */
    await page.click('#w-push');
    equal(await page.locator('.dlg h2').textContent(), 'Push Commits to Atlas Platform', 'what the arrow opens');
    equal(
      await going(page),
      { line: 'main → origin : main', commits: [], files: [] },
      'what goes out of a clone as its remote has it',
    );
    assert(await pushNow(page).isDisabled(), 'A push of nothing is offered.');
    await page.locator('.dlg [data-x]').click();

    /* two commits here, the newer with a new file: the arrow says how many, and Ctrl+Shift+K shows them, the newest
       first, with the files of all of them folder by folder */
    await add(clone, SQL, '\n-- checked\n');
    clone.git('commit', '--quiet', '-m', 'Checked', '--', SQL);
    await add(clone, DOCUMENT, '\nA line more.\n');
    await writeFile(join(clone.folder, NOTE), '# Release notes\n');
    clone.git('add', '--', DOCUMENT, NOTE);
    clone.git('commit', '--quiet', '-m', 'Notes\n\nWith a line more.');
    await ahead(2);
    await page.keyboard.press('Control+Shift+K');
    await page.locator('.dlg.wide').waitFor();
    equal(
      await going(page),
      {
        line: 'main → origin : main',
        commits: ['Notes', 'Checked'],
        files: [
          'documentation (2 files)',
          '  architecture-overview.md M',
          '  release-notes.md A',
          'ingestion/pipelines/customer-sync (1 file)',
          '  transform.sql M',
        ],
      },
      'what goes out',
    );
    /* a commit that is chosen shows its own files */
    await page.locator('.push-r', { hasText: 'Checked' }).click();
    equal(
      (await going(page)).files,
      ['ingestion/pipelines/customer-sync (1 file)', '  transform.sql M'],
      'the files of the commit that is chosen',
    );
    /* "Force Push" is under the arrow, and is not offered for main, which nobody writes over */
    await page.locator('.dlg [data-m]').click();
    equal(await underArrow(page).locator('span').nth(1).textContent(), 'Force Push', 'what is under the arrow');
    equal(await underArrow(page).getAttribute('title'), 'main is protected', 'why main is not force pushed');
    await underArrow(page).click();
    equal(await page.locator('.dlg h2').textContent(), 'Push Commits to Atlas Platform', 'the dialog after that');
    equal(there('rev-parse', 'main') === clone.git('rev-parse', 'main'), false, 'whether anything went out');
    await pushNow(page).click();
    await said(page).filter({ hasText: 'Pushed 2 commits to origin/main' }).waitFor();
    same('main', 'main on the remote after the push');
    equal((await page.locator('#w-push').textContent()).trim(), '', 'what the arrow of the push says after it');

    /* somebody pushed meanwhile: the push is rejected, and "Push Rejected" offers to take theirs in first */
    await pushed('documentation/theirs.md', '# Theirs\n', 'A page of theirs');
    await add(clone, SQL, '\n-- again\n');
    clone.git('commit', '--quiet', '-m', 'Again', '--', SQL);
    await ahead(1);
    await page.click('#w-push');
    await pushNow(page).click();
    await page.locator('.dlg h2', { hasText: 'Push Rejected' }).waitFor();
    equal(
      await page.locator('.dlg p').textContent(),
      'Push of main was rejected: origin/main has 1 commit that is not here. Remote changes need to be merged before pushing.',
      'what "Push Rejected" says',
    );
    equal(await buttons(page), ['Rebase', 'Cancel', 'Merge'], 'the buttons of "Push Rejected"');
    /* rebase, and remember it: theirs comes in, the push goes again, and no merge commit is made */
    await page.check('#pr-remember');
    await page.locator('.dlg .btn.oth').click();
    await said(page).filter({ hasText: 'Pushed 1 commit to origin/main' }).waitFor();
    same('main', 'main on the remote after the update and the push');
    equal(clone.git('log', '-1', '--format=%P').trim().split(' ').length, 1, 'the parents of the commit that went');
    equal(await text(clone, 'documentation/theirs.md'), '# Theirs\n', 'what came in');
    const settings = (await filesUnder(program.settings)).filter(path => path.endsWith('settings.yaml'));
    assert(
      /^pushRejected: rebase$/m.test(await readFile(settings[0], 'utf8')),
      'The settings do not say how a rejected push updates.',
    );
    await page.click('#g-tab-close');

    /* the next push that is rejected asks nothing */
    await pushed('documentation/theirs.md', '# Theirs\n\nMore.\n', 'More of theirs');
    await add(clone, SQL, '\n-- once more\n');
    clone.git('commit', '--quiet', '-m', 'Once more', '--', SQL);
    await add(clone, SQL, '\n-- and again\n');
    clone.git('commit', '--quiet', '-m', 'And again', '--', SQL);
    await ahead(2);
    await page.click('#w-push');
    await pushNow(page).click();
    await said(page).filter({ hasText: 'Pushed 2 commits to origin/main' }).waitFor();
    equal(await page.locator('.dlg').count(), 0, 'the dialogs of a rejected push that is not asked about');
    same('main', 'main on the remote after the push that asked nothing');
    await page.click('#g-tab-close');
    /* the Git menu says so, and makes it ask again */
    await page.locator('#menus button', { hasText: 'Git' }).click();
    await menuItem(page, 'On a Rejected Push').click();
    assert(
      await menuItem(page, 'Rebase and Push Again').locator('.lead svg').count(),
      'The Git menu does not say that a rejected push rebases.',
    );
    await menuItem(page, 'Ask Every Time').click();

    /* a branch the remote does not have: an update says that it follows none and offers the push, which says that
       the branch is new there, makes it, and has the branch follow it */
    clone.git('switch', '--quiet', '-c', 'features/one');
    await page.locator('#w-branch', { hasText: 'features/one' }).waitFor();
    await add(clone, SQL, '\n-- one\n');
    clone.git('commit', '--quiet', '-m', 'One', '--', SQL);
    await page.click('#w-pull');
    await confirm(page);
    await page.locator('body > .toast button', { hasText: 'Push…' }).click();
    await page.locator('.dlg.wide').waitFor();
    equal(
      [(await going(page)).line, (await going(page)).commits],
      ['features/one → origin : features/one New', ['One']],
      'what goes out of a branch the remote does not have',
    );
    await pushNow(page).click();
    await said(page).filter({ hasText: 'Pushed features/one to new branch origin/features/one' }).waitFor();
    same('features/one', 'the branch the push made');
    equal(
      clone.git('rev-parse', '--abbrev-ref', 'features/one@{upstream}').trim(),
      'origin/features/one',
      'what the branch follows',
    );

    /* a commit that went out is amended: "Force Push" asks once more, and writes over what the remote has */
    clone.git('commit', '--quiet', '--amend', '-m', 'One, amended');
    await ahead(1);
    await page.click('#w-push');
    await page.locator('.dlg [data-m]').click();
    equal(await underArrow(page).getAttribute('title'), null, "why a branch of one's own is not force pushed");
    await underArrow(page).click();
    equal(await page.locator('.dlg h2').textContent(), 'Force Push', 'what "Force Push" asks under');
    assert(
      (await page.locator('.dlg p').textContent()).startsWith(
        'features/one will be force pushed to origin/features/one, which writes over the commits the remote has',
      ),
      '"Force Push" does not say what it writes over: ' + (await page.locator('.dlg p').textContent()),
    );
    equal(await buttons(page), ['Cancel', 'Force Push'], 'the buttons of "Force Push"');
    await confirm(page);
    await said(page).filter({ hasText: 'Force pushed features/one to origin/features/one' }).waitFor();
    same('features/one', 'the branch on the remote after the force push');
    equal(there('log', '-1', '--format=%s', 'features/one').trim(), 'One, amended', 'the commit the remote has now');

    /* "Commit and Push…" commits, and shows what goes out before it goes */
    await add(clone, SQL, '\n-- two\n');
    await shows(page, ['*Changes (1 file)', '  Customer sync', '    [ ] transform.sql M'], 'a change to commit');
    await file(page, 'transform.sql').locator('input').click();
    await page.fill('#cm-msg', 'Two');
    await page.click('#cm-push');
    await page.locator('.dlg.wide').waitFor();
    equal(clone.git('log', '-1', '--format=%s').trim(), 'Two', 'the commit "Commit and Push…" made');
    equal((await going(page)).commits, ['Two'], 'what goes out after "Commit and Push…"');
    equal(there('log', '-1', '--format=%s', 'features/one').trim(), 'One, amended', 'what the remote has until then');
    await pushNow(page).click();
    await said(page).filter({ hasText: 'Pushed 1 commit to origin/features/one' }).waitFor();
    same('features/one', 'the branch on the remote after "Commit and Push…"');
  } finally {
    await program.stop();
  }
});

/* Opens the Branches popup from the title bar, where it is not open. */
const popup = async page => {
  if (!(await page.locator('.menu.branches').count())) await page.click('#w-branch');
  await page.locator('.menu.branches').waitFor();
};
/* What the popup lists under its commands: a heading, a folder with a slash behind its name, and a branch or a tag,
   each as far in as its folders are, with a star before the branch that is checked out and, behind a branch, how many
   commits it has to take in and to push. */
const listed = page =>
  page.locator('.menu.branches').evaluate(menu =>
    [...menu.children].flatMap(one => {
      if (one.matches('.mhead')) return [one.textContent];
      if (!one.matches('.mi[data-k]')) return [];
      const in_ = '  '.repeat(1 + (parseInt(one.style.paddingLeft || '8', 10) - 8) / 16);
      const name = one.querySelector(':scope > span:not(.lead):not(.mi-hint)').textContent;
      if (one.matches('.br-folder')) return [`${in_}${name}/`];
      const hint = one.querySelector(':scope > .mi-hint')?.textContent;
      const ticked = one.querySelector(':scope > .lead path')?.getAttribute('d')?.startsWith('M2.500 8.500L6 12');
      return [`${in_}${ticked ? '*' : ''}${name}${hint ? ' ' + hint : ''}`];
    }),
  );
const lists = async (page, expected, what) => {
  await popup(page);
  const deadline = Date.now() + SOON;
  for (;;) {
    const now = await listed(page);
    if (JSON.stringify(now) === JSON.stringify(expected)) return;
    if (Date.now() > deadline) return equal(now, expected, what);
    await page.waitForTimeout(50);
    /* the popup is drawn when it opens: it is opened again to see what is there now */
    await page.keyboard.press('Escape');
    await popup(page);
  }
};
/* the commands of the popup, above the branches */
const command = (page, name) =>
  page.locator('.menu.branches > .mi:not([data-k])', { has: page.locator(`:scope > span:text-is("${name}")`) });
/* a branch or a tag of the popup by the heading it is under and its whole name, and what can be done with it */
const line = (page, key) => page.locator(`.menu.branches > .mi[data-k="${key}"]`);
const offered = async (page, key) => {
  await popup(page);
  await line(page, key).hover();
  return line(page, key).locator(':scope > .menu > .mi > span:nth-child(2)').allTextContents();
};
const entry = (page, key, name) =>
  line(page, key).locator(':scope > .menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) });
const on = async (page, key, name) => {
  await popup(page);
  await line(page, key).hover();
  await entry(page, key, name).click();
};

await test('the Branches popup lists the branches and the tags under their folders, and a branch is made, renamed, deleted and restored, and a tag, a commit and a branch of the remote are checked out', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    const { there } = followed(program, clone);
    const current = () => clone.git('branch', '--show-current').trim();
    const at = name => clone.git('rev-parse', name).trim();
    const branch = name => page.locator('#w-branch', { hasText: name }).waitFor();
    clone.git('branch', 'features/load', 'main');
    clone.git('tag', 'v1', 'main');
    there('branch', 'features/theirs', 'main');
    clone.git('fetch', '--quiet');
    await add(clone, SQL, '\n-- one\n');
    clone.git('commit', '--quiet', '-m', 'One', '--', SQL);
    await page.locator('#w-push', { hasText: '1' }).waitFor();

    /* what the popup holds: the search field, the commands, and the branches and tags under their folders */
    const remote = ['Remote', '  origin/', '    features/', '      theirs', '    main'];
    await lists(
      page,
      ['Local', '  *main ↑1', '  features/', '    load', ...remote, 'Tags', '  v1'],
      'the popup of a clone with a branch, a tag and a remote',
    );
    assert(
      await page.locator('#br-q').evaluate(field => field === document.activeElement),
      'The search field of the popup does not have the keys.',
    );
    equal(
      await page.locator('.menu.branches > .mi:not([data-k]) > span:nth-child(2)').allTextContents(),
      ['Update Project…', 'Commit…', 'Push…', 'Fetch', 'New Branch…', 'Checkout Tag or Revision…'],
      'the commands of the popup',
    );
    /* a folder closes and opens, and what is searched for shows by its whole name, whatever folder it is in */
    await line(page, 'local/features').click();
    equal(
      (await listed(page)).slice(0, 4),
      ['Local', '  *main ↑1', '  features/', 'Remote'],
      'the popup with a folder closed',
    );
    await page.fill('#br-q', 'LOAD');
    equal(await listed(page), ['Local', '  features/load'], 'the popup kept to a text');
    await page.fill('#br-q', '');
    equal((await listed(page))[3], 'Remote', 'the folder that was closed, after a search');
    await line(page, 'local/features').click();
    equal((await listed(page)).slice(0, 4), ['Local', '  *main ↑1', '  features/', '    load'], 'the folder opened');
    /* a command is searched for as a branch is */
    await page.fill('#br-q', 'LOAD');
    equal(await page.locator('.menu.branches > .mi:not([data-k])').count(), 0, 'the commands kept to that text');
    await page.fill('#br-q', 'tag or');
    equal(await listed(page), [], 'the branches kept to the words of a command');
    equal(await command(page, 'Checkout Tag or Revision…').count(), 1, 'the command that was searched for');
    await page.fill('#br-q', 'nowhere');
    equal(await page.locator('.menu.branches > .mhead').allTextContents(), ['Nothing found'], 'a text nothing holds');
    await page.fill('#br-q', '');

    /* "New Branch…": made where the branch is, and checked out */
    await command(page, 'New Branch…').click();
    equal(await page.locator('.dlg h2').textContent(), 'Create New Branch', 'what "New Branch…" asks under');
    assert(await page.locator('#nb-co').isChecked(), '"Checkout branch" is not ticked.');
    equal(await buttons(page), ['Cancel', 'Create'], 'the buttons of "New Branch…"');
    await page.fill('#nb-n', 'features/one');
    await confirm(page);
    await said(page).filter({ hasText: 'Branch features/one was created' }).waitFor();
    await branch('features/one');
    equal([current(), at('features/one')], ['features/one', at('main')], 'the branch that was made');
    await lists(
      page,
      ['Recent', '  main ↑1', 'Local', '  features/', '    load', '    *one', '  main ↑1', ...remote, 'Tags', '  v1'],
      'the popup on the new branch',
    );

    /* what can be done with a branch, in a JetBrains IDE's words: the one that is checked out, another, one of the
       remote, and a tag */
    equal(
      await offered(page, 'local/main'),
      [
        'Checkout',
        "New Branch from 'main'…",
        "Compare with 'features/one'",
        "Rebase 'features/one' onto 'main'",
        "Merge 'main' into 'features/one'",
        'Update',
        'Push…',
        'Rename…',
        'Delete',
      ],
      'what a branch offers',
    );
    equal(
      await entry(page, 'local/main', 'Push…').getAttribute('title'),
      'Check it out first',
      'why a branch that is not checked out is not pushed',
    );
    equal(
      await offered(page, 'local/features/one'),
      ["New Branch from 'features/one'…", 'Update', 'Push…', 'Rename…'],
      'what the branch that is checked out offers',
    );
    equal(await entry(page, 'local/features/one', 'Push…').getAttribute('title'), null, 'why it would not be pushed');
    equal(
      await offered(page, 'remote/origin/main'),
      [
        'Checkout',
        "New Branch from 'origin/main'…",
        "Compare with 'features/one'",
        "Rebase 'features/one' onto 'origin/main'",
        "Merge 'origin/main' into 'features/one'",
      ],
      'what a branch of the remote offers',
    );
    equal(await offered(page, 'tags/v1'), ['Checkout'], 'what a tag offers');

    /* a branch from another one, at the commit that one is at, which is not checked out where that is not asked */
    await on(page, 'remote/origin/main', "New Branch from 'origin/main'…");
    equal(
      await page.locator('.dlg h2').textContent(),
      'Create Branch from origin/main',
      'what a branch from another asks under',
    );
    await page.fill('#nb-n', 'spike');
    await page.locator('#nb-co').uncheck();
    await confirm(page);
    await said(page).filter({ hasText: 'Branch spike was created' }).waitFor();
    assert(at('origin/main') !== at('main'), 'The branch of the remote is where what is checked out is.');
    equal([current(), at('spike')], ['features/one', at('origin/main')], 'the branch that was made from another');

    /* "Rename…" starts from the name it has */
    await on(page, 'local/spike', 'Rename…');
    equal(
      [await page.locator('.dlg h2').textContent(), await page.locator('#rb-n').inputValue()],
      ['Rename Branch spike', 'spike'],
      'what "Rename…" asks',
    );
    /* the name it has is no new name: git is asked nothing */
    await confirm(page);
    await page.waitForTimeout(400);
    equal(
      await page.locator('body > .toast', { hasText: 'Renamed' }).count(),
      0,
      'what a rename to the same name says',
    );
    await on(page, 'local/spike', 'Rename…');
    await page.fill('#rb-n', 'trial');
    await confirm(page);
    await said(page).filter({ hasText: 'Renamed spike to trial' }).waitFor();
    equal(clone.git('branch', '--list', 'spike', 'trial').trim(), 'trial', 'the branch under its new name');

    /* "Delete" deletes at once, says how many commits no other branch has, and offers "Restore" */
    clone.git('switch', '--quiet', 'trial');
    await add(clone, DOCUMENT, '\nTrial.\n');
    clone.git('commit', '--quiet', '-m', 'Trial', '--', DOCUMENT);
    clone.git('switch', '--quiet', 'features/one');
    const was = at('trial');
    await lists(
      page,
      [
        'Recent',
        '  main ↑1',
        'Local',
        '  features/',
        '    load',
        '    *one',
        '  main ↑1',
        '  trial ↑1',
        ...remote,
        'Tags',
        '  v1',
      ],
      'the popup after git in a terminal checked two branches out',
    );
    await on(page, 'local/trial', 'Delete');
    await said(page).filter({ hasText: 'Deleted branch trial, with 1 commit that was not merged' }).waitFor();
    equal(clone.git('branch', '--list', 'trial').trim(), '', 'the branch that was deleted');
    await page.locator('body > .toast button', { hasText: 'Restore' }).click();
    await said(page).filter({ hasText: 'Branch trial was created' }).waitFor();
    equal(at('trial'), was, 'the branch that was restored');
    /* a branch whose commits another has says nothing of commits */
    await on(page, 'local/features/load', 'Delete');
    await said(page)
      .filter({ hasText: /^Deleted branch features\/load$/ })
      .waitFor();

    /* "Checkout Tag or Revision…": a tag, with no branch then, and what needs a branch says so */
    await popup(page);
    await command(page, 'Checkout Tag or Revision…').click();
    equal(await page.locator('.dlg h2').textContent(), 'Checkout', 'what "Checkout Tag or Revision…" asks under');
    equal(
      await page.locator('#rv-names option').evaluateAll(options => options.map(option => option.value)),
      ['v1', 'origin/features/theirs', 'origin/main'],
      'what it offers to choose from',
    );
    await page.fill('#rv-n', 'v1');
    await confirm(page);
    await said(page).filter({ hasText: 'Checked out v1' }).waitFor();
    await branch('v1');
    equal([current(), at('HEAD')], ['', at('v1')], 'what is checked out with no branch');
    await popup(page);
    assert(!(await listed(page)).some(one => one.includes('*')), 'A branch is ticked where none is checked out.');
    await line(page, 'local/main').hover();
    equal(
      await entry(page, 'local/main', "Merge 'main' into 'v1'").getAttribute('title'),
      'No branch is checked out',
      'why nothing is merged with no branch checked out',
    );
    /* a commit by its hash */
    const hash = clone.git('rev-parse', '--short', 'main').trim();
    await command(page, 'Checkout Tag or Revision…').click();
    await page.fill('#rv-n', hash);
    await confirm(page);
    await said(page)
      .filter({ hasText: `Checked out ${hash}` })
      .waitFor();
    await branch(hash);
    equal([current(), at('HEAD')], ['', at('main')], 'the commit that is checked out');

    /* a branch of the remote is checked out as the branch of its name here, which follows it */
    await on(page, 'remote/origin/features/theirs', 'Checkout');
    await said(page).filter({ hasText: 'Checked out features/theirs' }).waitFor();
    await branch('features/theirs');
    equal(
      [current(), clone.git('rev-parse', '--abbrev-ref', 'features/theirs@{upstream}').trim()],
      ['features/theirs', 'origin/features/theirs'],
      'the branch of the remote, checked out',
    );
    await lists(
      page,
      [
        'Recent',
        '  features/one',
        '  main ↑1',
        'Local',
        '  features/',
        '    one',
        '    *theirs',
        '  main ↑1',
        '  trial',
        ...remote,
        'Tags',
        '  v1',
      ],
      'the popup on the branch of the remote',
    );
  } finally {
    await program.stop();
  }
});

await test('a checkout with changes in its way asks whether it is smart or forced, and a branch is compared, merged and rebased from the popup', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    const current = () => clone.git('branch', '--show-current').trim();
    const branch = name => page.locator('#w-branch', { hasText: name }).waitFor();
    const sql = await text(clone, SQL);
    const document = await text(clone, DOCUMENT);
    clone.git('switch', '--quiet', '-c', 'features/one');
    await add(clone, SQL, '\n-- one\n');
    clone.git('commit', '--quiet', '-m', 'One', '--', SQL);
    clone.git('switch', '--quiet', 'main');
    await lists(page, ['Local', '  *main', '  features/', '    one'], 'the popup of a clone with a second branch');

    /* a change the checkout writes over nothing of stays, there and back */
    await add(clone, DOCUMENT, '\nMine.\n');
    await on(page, 'local/features/one', 'Checkout');
    await said(page).filter({ hasText: 'Checked out features/one' }).waitFor();
    await branch('features/one');
    equal([current(), await text(clone, DOCUMENT)], ['features/one', document + '\nMine.\n'], 'the change that stays');
    await on(page, 'local/main', 'Checkout');
    await said(page).filter({ hasText: 'Checked out main' }).waitFor();
    await branch('main');

    /* a change to a file the other branch has another of is in the way: the checkout names it and asks */
    await writeFile(join(clone.folder, SQL), '-- mine\n' + sql);
    await shows(
      page,
      [
        '*Changes (2 files)',
        '  Architecture overview',
        '    [ ] architecture-overview.md M',
        '  Customer sync',
        '    [ ] transform.sql M',
      ],
      'the two changes that are not committed',
    );
    await on(page, 'local/features/one', 'Checkout');
    equal(await page.locator('.dlg h2').textContent(), 'Git Checkout Problem', 'what a checkout asks under');
    equal(
      [await page.locator('.dlg p').first().textContent(), await page.locator('#br-way .nm').allTextContents()],
      ['Your local changes to the following file would be overwritten by checkout:', [SQL]],
      'the file that is in the way',
    );
    equal(await buttons(page), ['Force Checkout', "Don't Checkout", 'Smart Checkout'], 'what the checkout offers');
    await page.locator('.dlg [data-x]').click();
    equal([current(), await text(clone, SQL)], ['main', '-- mine\n' + sql], 'a checkout that was not made');

    /* "Smart Checkout": the changes are set aside and put back on the other branch, where both changes are in the file */
    await on(page, 'local/features/one', 'Checkout');
    await confirm(page);
    await said(page).filter({ hasText: 'Checked out features/one' }).waitFor();
    await branch('features/one');
    equal(
      [current(), await text(clone, SQL), await text(clone, DOCUMENT)],
      ['features/one', '-- mine\n' + sql + '\n-- one\n', document + '\nMine.\n'],
      'the files after a smart checkout',
    );

    /* "Force Checkout": the local changes are given up */
    await on(page, 'local/main', 'Checkout');
    await page.locator('.dlg h2', { hasText: 'Git Checkout Problem' }).waitFor();
    await page.locator('.dlg .btn.oth').click();
    await said(page).filter({ hasText: 'Checked out main' }).waitFor();
    await branch('main');
    equal(
      [current(), await text(clone, SQL), await text(clone, DOCUMENT), status(clone)],
      ['main', sql, document, []],
      'the files after a forced checkout',
    );
    await shows(page, ['*Changes (0 files)'], 'the changes after a forced checkout');

    /* "Compare with": a tab of the Git tool window with what each has and the files that differ */
    await on(page, 'local/features/one', "Compare with 'main'");
    await page.locator('#g-tab-compare.on').waitFor();
    equal(
      [
        await page.locator('#g-tab-compare').textContent(),
        await page.locator('.g-cmp h6').allTextContents(),
        await page.locator('#g-cmp-theirs .msg').allTextContents(),
        await page.locator('#g-cmp-ours').textContent(),
        await page.locator('#g-cmp-files .nm').allTextContents(),
      ],
      [
        'Compare features/one with main',
        ['Commits that exist only in features/one', 'Commits that exist only in main', '1 file differ'],
        ['One'],
        'No commits',
        ['transform.sql'],
      ],
      'a branch beside the one that is checked out',
    );
    await page.click('#g-tab-close-compare');
    equal(await page.locator('#g-tab-compare').count(), 0, 'the tabs after the comparison was closed');

    /* "Merge": with a commit of its own on each side there is a merge commit */
    await add(clone, DOCUMENT, '\nMain.\n');
    clone.git('commit', '--quiet', '-m', 'Main', '--', DOCUMENT);
    await on(page, 'local/features/one', "Merge 'features/one' into 'main'");
    await said(page).filter({ hasText: 'Merged features/one into main' }).waitFor();
    equal(
      [clone.git('log', '-1', '--format=%s').trim(), clone.git('log', '-1', '--format=%p').trim().split(' ').length],
      ["Merge branch 'features/one'", 2],
      'the merge commit',
    );
    equal(await text(clone, SQL), sql + '\n-- one\n', 'the file the merge brought in');

    /* "Rebase": the branch's own commit is made again on top of the other */
    clone.git('switch', '--quiet', '-c', 'features/two');
    await writeFile(join(clone.folder, NOTE), '# Release notes\n\nTwo.\n');
    clone.git('add', '--', NOTE);
    clone.git('commit', '--quiet', '-m', 'Two', '--', NOTE);
    clone.git('switch', '--quiet', 'main');
    await add(clone, DOCUMENT, '\nThree.\n');
    clone.git('commit', '--quiet', '-m', 'Three', '--', DOCUMENT);
    await lists(
      page,
      ['Recent', '  features/one', 'Local', '  *main', '  features/', '    one', '    two'],
      'the popup with a third branch',
    );
    await on(page, 'local/features/two', "Rebase 'main' onto 'features/two'");
    await said(page).filter({ hasText: 'Rebased main on features/two' }).waitFor();
    equal(
      [
        clone.git('log', '-2', '--format=%s').trim().split('\n'),
        clone.git('merge-base', 'main', 'features/two').trim(),
      ],
      [['Three', 'Two'], clone.git('rev-parse', 'features/two').trim()],
      'the branch after the rebase',
    );
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of the changes, the commit, the shelf, the update, the push and the branches'));
