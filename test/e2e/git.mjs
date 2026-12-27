/* The changes of a clone, committing them, the shelf, "Update Project", "Push Commits", the branches and the log, in a
   browser on the program with git in a terminal beside it (user story 5; FR-027 to FR-036, SC-005, SC-008): node
   test/e2e/git.mjs [name]. What git in a terminal did shows in the IDE, and what the IDE did is what git in a terminal
   says. */
import '../git-settings.mjs';
import { execFileSync } from 'node:child_process';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { GUIDE, makeConflicting, makeWithRemote, NOTES, PLAN } from '../git/make.mjs';
import { expand, KEYS, row } from './page.mjs';
import { assert, cloneOfExample, equal, filesUnder, gitIn, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

/* within how long what a git action changed shows (SC-017 of spec 096) */
const SOON = 2000;
/* within how long a push that is refused, updates and goes again says so: three times the remote is asked, and no
   criterion states a time for it */
const AFTER_AN_UPDATE = 20000;

const DOCUMENT = 'documentation/architecture-overview.md';
const SQL = 'ingestion/pipelines/customer-sync/transform.sql';
const NOTE = 'documentation/release-notes.md';

/* a program of its own with a clone of the example open in the IDE and the Commit part showing; the clone says who
   commits, as the git of a person does. before is what was done in the clone before the IDE opened it. */
async function atlas(another, errors, before = () => Promise.resolve()) {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, 'atlas-platform', { alone: true });
  clone.git('config', 'user.name', 'Dana Lee');
  clone.git('config', 'user.email', 'dana@example.test');
  await before(clone);
  const page = await newPage(await another(), errors);
  await inIde(page, program, clone.folder);
  await part(page, 'commit');
  await page.locator('[data-panel="commit"] .cm-l').first().waitFor();
  return { program, clone, page };
}
/* The marks of a local branch beside the log that say how many commits it has to take in and to push, in both themes,
   each beside the title bar's mark of the same way (the arrow of "Update Project" or of "Push"): the shape of its
   arrow, its colour and its count. The Git tool window shows while they are read, and the Commit part after. */
async function syncMarks(page, branch) {
  await part(page, 'git');
  const mark = way => page.locator(`#g-br [data-b="${branch}"] .g-${way}`);
  await Promise.race([mark('ahead').waitFor(), mark('behind').waitFor()]);
  const marks = await page.evaluate(branch => {
    const root = document.documentElement;
    const was = root.dataset.theme;
    const of = one =>
      one && {
        arrow: one.querySelector('svg.i').innerHTML,
        colour: getComputedStyle(one.querySelector('svg.i')).color,
        count: one.querySelector('b').textContent,
      };
    const themes = {};
    for (const theme of ['dark', 'light']) {
      root.dataset.theme = theme;
      const row = document.querySelector(`#g-br [data-b="${branch}"]`);
      themes[theme] = {
        behind: of(row.querySelector('.g-behind')),
        ahead: of(row.querySelector('.g-ahead')),
        update: of(document.querySelector('#w-pull')),
        push: of(document.querySelector('#w-push')),
      };
    }
    if (was === undefined) {
      delete root.dataset.theme;
    } else {
      root.dataset.theme = was;
    }
    return themes;
  }, branch);
  await part(page, 'commit');
  return marks;
}
const text = (clone, path) => readFile(join(clone.folder, path), 'utf8');
const add = async (clone, path, more) => writeFile(join(clone.folder, path), (await text(clone, path)) + more);
/* what git says changed, as the lines of git status */
const status = clone => clone.git('status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean);
const commits = clone => Number(clone.git('rev-list', '--count', 'HEAD').trim());

const commit = page => page.locator('[data-panel="commit"]');
/* shows a part of the left side, which has one at a time */
const part = async (page, id) => {
  if (!(await page.locator(`[data-panel="${id}"]`).isVisible())) {
    await page.locator(`[data-tw="${id}"]`).first().click();
  }
};
/* the rows of the Commit part in their order: a changelist by its name and how many files it has, an item by its
   name, and a file by its name, the colour of its state and whether it is ticked */
const shown = page =>
  commit(page)
    .locator('.cm-l, .cm-g, .cm-f')
    .evaluateAll(rows =>
      rows.map(one => {
        if (one.matches('.cm-l')) {
          return `${one.matches('.on') ? '*' : ''}${one.querySelector(':scope > span:not(.tw)').textContent} (${one.querySelector('small').textContent})`;
        }
        if (one.matches('.cm-g')) {
          return '  ' + one.querySelector(':scope > span:not(.tw)').textContent;
        }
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
        if (one.matches('.sf-d')) {
          return 'Recently Deleted';
        }
        if (one.matches('.sf-s')) {
          return `${under}${one.querySelector(':scope > span:not(.tw)').textContent} (${one.querySelector('small').textContent})`;
        }
        const name = one.querySelector('.nm');
        return `${under}  ${name.textContent} ${name.className.replace(/.* v/, '')} ${one.querySelector('small').textContent}`;
      }),
    );
/* waits until the Commit part shows what is expected, or its Shelf tab where that is what is read */
async function shows(page, expected, what, within = SOON, read = shown) {
  const until = Date.now() + within;
  for (;;) {
    const now = await read(page);
    if (JSON.stringify(now) === JSON.stringify(expected)) {
      return;
    }
    if (Date.now() > until) {
      equal(now, expected, `${what}, within ${within} ms`);
    }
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
/* what the page said: a notice, or a failure in the Problems (src/core/client/common/ide/failed.ts) */
const said = page => {
  const all = page.locator('body > .toast span, [data-panel="problems"] .prb > button > span');
  return {
    filter: which => {
      const one = all.filter(which).first();
      /* a row of the Problems is there while its tool window is shut */
      return {
        waitFor: (options = {}) => one.waitFor({ state: 'attached', ...options }),
        textContent: () => one.textContent(),
      };
    },
  };
};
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

/* What is kept of the settings of the people that belong to no project: one line of each person's own file in the
   data folder (spec 101), and no file in the system's settings folder any more. */
async function settingsOfPeople(program) {
  equal(
    (await filesUnder(program.settings)).filter(path => path.endsWith('settings.yaml')),
    [],
    'the settings files in the settings folder of the system',
  );
  const users = join(program.data, 'data', 'users');
  const lines = [];
  for (const file of (await filesUnder(users)).filter(path =>
    /^[^/\\]+[/\\]\.adp$/.test(path.slice(users.length + 1)),
  )) {
    lines.push(...(await readFile(file, 'utf8')).split('\n').filter(line => line.startsWith('settings:')));
  }
  return lines;
}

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
        '  release-notes',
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
    /* "Commit" by its key shows the Commit part with the files of the active changelist ticked, and the message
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
        '  release-notes',
        '    [ ] release-notes.md U',
      ],
      'what "Commit" ticks',
    );
    equal(await page.evaluate(() => document.activeElement?.id), 'cm-msg', 'what has the keyboard after "Commit"');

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

await test('changelists are the person\'s own, "Rollback" takes the named files back, and a hook that refuses is quoted', async ({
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
    await menuItem(page, 'New Changelist').click();
    await page.fill('#cl-n', 'Soon');
    await confirm(page);
    await list(page, 'Soon').waitFor();
    /* "Edit Changelist" by its key, on the row that is selected */
    await list(page, 'Soon').locator('span', { hasText: 'Soon' }).click();
    await page.keyboard.press('F2');
    equal(await page.inputValue('#cl-n'), 'Soon', 'the name "Edit Changelist" starts from');
    await page.fill('#cl-n', 'Later');
    await confirm(page);
    await list(page, 'Later').waitFor();
    /* "Move to Another Changelist" asks which one, and starts from the other one there is */
    await file(page, 'transform.sql').click({ button: 'right' });
    await menuItem(page, 'Move to Another Changelist').click();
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
    await menuItem(page, 'New Changelist').click();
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
    assert(
      (await said(page).filter({ hasText: 'The overview needs a reviewer.' }).textContent()).includes('Ask Lee.'),
      'Not every line of the hook is shown.',
    );
    equal(commits(clone), before, 'how many commits there are after a hook refused');
    equal(status(clone), [` M ${DOCUMENT}`, ` M ${SQL}`], 'what git says after a hook refused');
    await writeFile(hook, '#!/bin/sh\nexit 0\n');

    /* "Rollback" lists every change with the selected one ticked, counts what is ticked, and is left with "Close";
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
    await menuItem(page, 'Rollback').click();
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
    await menuItem(page, 'Commit').click();
    await shows(
      page,
      ['*Changes (1 file)', '  Customer sync', '    [x] transform.sql M'],
      'what "Commit" on an item ticks',
    );
    await part(page, 'explorer');
    await row(page, 'Customer sync').click({ button: 'right' });
    await menuItem(page, 'Git').hover();
    await menuItem(page, 'Rollback').click();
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

    /* "Shelve Changes" asks which changes and under what name; a file git does not track is no file any more */
    await page.click('#cm-tab-commit');
    await file(page, 'release-notes.md').click({ button: 'right' });
    await menuItem(page, 'Shelve Changes').click();
    equal(await rolled(page), ['[x] release-notes.md'], 'the files "Shelve Changes" lists');
    equal(await page.inputValue('#sh-n'), 'Changes', 'the name "Shelve Changes" starts from');
    await page.fill('#sh-n', 'Notes');
    await confirm(page);
    await said(page).filter({ hasText: 'Shelved 1 file as Notes' }).waitFor();
    assert(!(await filesUnder(clone.folder)).some(path => path.endsWith('release-notes.md')), 'The new file stayed.');
    equal(status(clone), [], 'what git says with everything shelved');
    await shows(page, ['*Changes (0 files)'], 'the Commit part with everything shelved');

    /* "Unshelve" of one file asks the changelist, here a new one, and takes the file off the shelf */
    await page.click('#cm-tab-shelf');
    await shelvedFile(page, 'transform.sql').click({ button: 'right' });
    await menuItem(page, 'Unshelve').click();
    equal(await page.inputValue('#us-n'), 'Changes', 'the changelist "Unshelve" starts from');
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
    /* "Delete" by its key lists it as deleted again, and from there it is deleted for good, which is asked first */
    await shelved(page, 'Notes').locator('span', { hasText: 'Notes' }).click();
    await page.keyboard.press('Delete');
    await shelved(page, 'Notes').and(page.locator('.sf-u')).waitFor();
    await shelved(page, 'Notes').click({ button: 'right' });
    await menuItem(page, 'Delete').click();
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

    /* somebody commits another change of the same lines meanwhile: "Unshelve" by its key merges, and says where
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
    /* "Conflicts" opens for it, though the repository is in the middle of nothing */
    await page.locator('.dlg.cf #cf-files tbody tr', { hasText: 'architecture-overview.md' }).waitFor();
    equal(
      await page.locator('.dlg.cf .cf-w').innerText(),
      '1 file in conflict',
      'what "Conflicts" says after an unshelve',
    );
    await page.click('#cf-close');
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
    /* beside the log, the branch says it with the same arrow in the same colour, in both themes */
    for (const [theme, marks] of Object.entries(await syncMarks(page, 'main'))) {
      equal(marks.behind, { ...marks.update, count: '2' }, `the mark of main's commits to take in, ${theme}`);
      equal(marks.ahead, null, `a mark of main's commits to push, ${theme}`);
    }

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
    const settings = await settingsOfPeople(program);
    equal(settings.length, 1, 'the files that hold the settings of the person');
    assert(/\bupdate: merge\b/.test(settings[0]), 'The settings do not say how to update: ' + settings[0]);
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
    const same = (branch, what) => {
      equal(there('rev-parse', branch), clone.git('rev-parse', branch), what);
    };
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
    /* beside the log, the branch says it with the same arrow in the same colour, in both themes */
    for (const [theme, marks] of Object.entries(await syncMarks(page, 'main'))) {
      equal(marks.ahead, { ...marks.push, count: '1' }, `the mark of main's commits to push, ${theme}`);
      equal(marks.behind, null, `a mark of main's commits to take in, ${theme}`);
    }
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
    await said(page).filter({ hasText: 'Pushed 1 commit to origin/main' }).waitFor({ timeout: AFTER_AN_UPDATE });
    same('main', 'main on the remote after the update and the push');
    equal(clone.git('log', '-1', '--format=%P').trim().split(' ').length, 1, 'the parents of the commit that went');
    equal(await text(clone, 'documentation/theirs.md'), '# Theirs\n', 'what came in');
    const settings = await settingsOfPeople(program);
    assert(
      /\bpushRejected: rebase\b/.test(settings[0] ?? ''),
      'The settings do not say how a rejected push updates: ' + settings[0],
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
    await said(page).filter({ hasText: 'Pushed 2 commits to origin/main' }).waitFor({ timeout: AFTER_AN_UPDATE });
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
    /* the refusal is a failure in the Problems, whose button takes the step again: the person opens the Problems */
    const again = page.locator('[data-panel="problems"] .prb .act', { hasText: 'Push' });
    await again.waitFor({ state: 'attached' });
    if (!(await again.isVisible())) {
      await page.locator('#status [data-tw="problems"]').click();
    }
    await again.click();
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

    /* "Commit and Push" commits, and shows what goes out before it goes */
    await add(clone, SQL, '\n-- two\n');
    await shows(page, ['*Changes (1 file)', '  Customer sync', '    [ ] transform.sql M'], 'a change to commit');
    await file(page, 'transform.sql').locator('input').click();
    await page.fill('#cm-msg', 'Two');
    await page.click('#cm-push');
    await page.locator('.dlg.wide').waitFor();
    equal(clone.git('log', '-1', '--format=%s').trim(), 'Two', 'the commit "Commit and Push" made');
    equal((await going(page)).commits, ['Two'], 'what goes out after "Commit and Push"');
    equal(there('log', '-1', '--format=%s', 'features/one').trim(), 'One, amended', 'what the remote has until then');
    await pushNow(page).click();
    await said(page).filter({ hasText: 'Pushed 1 commit to origin/features/one' }).waitFor();
    same('features/one', 'the branch on the remote after "Commit and Push"');
  } finally {
    await program.stop();
  }
});

/* Opens the Branches popup from the title bar, where it is not open. */
const popup = async page => {
  if (!(await page.locator('.menu.branches').count())) {
    await page.click('#w-branch');
  }
  await page.locator('.menu.branches').waitFor();
};
/* What the popup lists under its commands: a heading, a folder with a slash behind its name, and a branch or a tag,
   each as far in as its folders are, with a star before the branch that is checked out and, behind a branch, how many
   commits it has to take in and to push. */
const listed = page =>
  page.locator('.menu.branches').evaluate(menu =>
    [...menu.children].flatMap(one => {
      if (one.matches('.mhead')) {
        return [one.textContent];
      }
      if (!one.matches('.mi[data-k]')) {
        return [];
      }
      const indent = '  '.repeat(1 + (Number.parseInt(one.style.paddingLeft || '8', 10) - 8) / 16);
      const name = one.querySelector(':scope > span:not(.lead):not(.mi-hint)').textContent;
      if (one.matches('.br-folder')) {
        return [`${indent}${name}/`];
      }
      const hint = one.querySelector(':scope > .mi-hint')?.textContent;
      const ticked = one.querySelector(':scope > .lead path')?.getAttribute('d')?.startsWith('M2.500 8.500L6 12');
      return [`${indent}${ticked ? '*' : ''}${name}${hint ? ' ' + hint : ''}`];
    }),
  );
const lists = async (page, expected, what) => {
  await popup(page);
  const deadline = Date.now() + SOON;
  for (;;) {
    const now = await listed(page);
    if (JSON.stringify(now) === JSON.stringify(expected)) {
      return;
    }
    if (Date.now() > deadline) {
      equal(now, expected, what);
      return;
    }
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
      ['Update Project', 'Commit', 'Push', 'Fetch', 'New Branch', 'Checkout Tag or Revision'],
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
    equal(await command(page, 'Checkout Tag or Revision').count(), 1, 'the command that was searched for');
    await page.fill('#br-q', 'nowhere');
    equal(await page.locator('.menu.branches > .mhead').allTextContents(), ['Nothing found'], 'a text nothing holds');
    await page.fill('#br-q', '');

    /* "New Branch": made where the branch is, and checked out */
    await command(page, 'New Branch').click();
    equal(await page.locator('.dlg h2').textContent(), 'Create New Branch', 'what "New Branch" asks under');
    assert(await page.locator('#nb-co').isChecked(), '"Checkout branch" is not ticked.');
    equal(await buttons(page), ['Cancel', 'Create'], 'the buttons of "New Branch"');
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
        "New Branch from 'main'",
        "Compare with 'features/one'",
        "Rebase 'features/one' onto 'main'",
        "Merge 'main' into 'features/one'",
        'Update',
        'Push',
        'Rename',
        'Delete',
      ],
      'what a branch offers',
    );
    equal(
      await entry(page, 'local/main', 'Push').getAttribute('title'),
      'Check it out first',
      'why a branch that is not checked out is not pushed',
    );
    equal(
      await offered(page, 'local/features/one'),
      ["New Branch from 'features/one'", 'Update', 'Push', 'Rename'],
      'what the branch that is checked out offers',
    );
    equal(await entry(page, 'local/features/one', 'Push').getAttribute('title'), null, 'why it would not be pushed');
    equal(
      await offered(page, 'remote/origin/main'),
      [
        'Checkout',
        "New Branch from 'origin/main'",
        "Compare with 'features/one'",
        "Rebase 'features/one' onto 'origin/main'",
        "Merge 'origin/main' into 'features/one'",
      ],
      'what a branch of the remote offers',
    );
    equal(await offered(page, 'tags/v1'), ['Checkout'], 'what a tag offers');

    /* a branch from another one, at the commit that one is at, which is not checked out where that is not asked */
    await on(page, 'remote/origin/main', "New Branch from 'origin/main'");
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

    /* "Rename" starts from the name it has */
    await on(page, 'local/spike', 'Rename');
    equal(
      [await page.locator('.dlg h2').textContent(), await page.locator('#rb-n').inputValue()],
      ['Rename Branch spike', 'spike'],
      'what "Rename" asks',
    );
    /* the name it has is no new name: git is asked nothing */
    await confirm(page);
    await page.waitForTimeout(400);
    equal(
      await page.locator('body > .toast, [data-panel="problems"] .prb > button', { hasText: 'Renamed' }).count(),
      0,
      'what a rename to the same name says',
    );
    await on(page, 'local/spike', 'Rename');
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

    /* "Checkout Tag or Revision": a tag, with no branch then, and what needs a branch says so */
    await popup(page);
    await command(page, 'Checkout Tag or Revision').click();
    equal(await page.locator('.dlg h2').textContent(), 'Checkout', 'what "Checkout Tag or Revision" asks under');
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
    await command(page, 'Checkout Tag or Revision').click();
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

/* ---- the log ---- */
const APART = 'documentation/apart.md';
const LATER = ['documentation/later-one.md', 'documentation/later-two.md'];
const MINUTE = 60_000;
const DAY = 24 * 60;
const started = Date.now();
/* git in a clone as a person, so many minutes before the test started: the order of a history does not depend on how
   fast it was made */
const as =
  (clone, name, minutes) =>
  (...args) => {
    const date = new Date(started - minutes * MINUTE).toISOString();
    return execFileSync(
      'git',
      [
        '-c',
        `user.name=${name}`,
        '-c',
        `user.email=${name.split(' ')[0].toLowerCase()}@example.test`,
        '-c',
        'core.autocrlf=false',
        ...args,
      ],
      { cwd: clone.folder, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } },
    );
  };
/* A history of 110 commits by three people: a hundred of a month ago with a tag at the last of them, and from there
   the branch that is checked out, a branch that is merged into it, and three that are not: one from before the merge,
   one from the branch that is merged, and one from the tag. The merge has a commit of its own branch between it and
   the commit it brought in, so that its line has a commit to keep clear of. */
async function history(clone) {
  as(clone, 'A test', 40 * DAY)(
    'commit',
    '--amend',
    '--quiet',
    '--no-edit',
    '--date',
    new Date(started - 40 * DAY * MINUTE).toISOString(),
  );
  for (let step = 1; step <= 100; step++) {
    as(clone, 'A test', 30 * DAY - step)('commit', '--quiet', '--allow-empty', '-m', `Step ${step}`);
  }
  clone.git('tag', 'v1');
  const priya = minutes => as(clone, 'Priya Nair', minutes);
  const dana = minutes => as(clone, 'Dana Lee', minutes);
  clone.git('switch', '--quiet', '-c', 'features/side');
  await add(clone, SQL, '\n-- side\n');
  priya(50)('commit', '--quiet', '-m', 'Side one', '--', SQL);
  await add(clone, DOCUMENT, '\nSide.\n');
  priya(40)('commit', '--quiet', '-m', 'Side two', '-m', 'Explains the lanes.\nIn two lines.', '--', DOCUMENT);
  clone.git('switch', '--quiet', '-c', 'features/later');
  for (const name of LATER) {
    await writeFile(join(clone.folder, name), '# Later\n');
  }
  clone.git('add', '--', ...LATER);
  priya(6)('commit', '--quiet', '-m', 'Later', '--', ...LATER);
  clone.git('switch', '--quiet', 'main');
  await writeFile(join(clone.folder, NOTE), '# Release notes\n');
  clone.git('add', '--', NOTE);
  dana(47)('commit', '--quiet', '-m', 'Main zero', '--', NOTE);
  clone.git('switch', '--quiet', '-c', 'features/apart');
  await writeFile(join(clone.folder, APART), '# Apart\n');
  clone.git('add', '--', APART);
  priya(10)('commit', '--quiet', '-m', 'Apart', '--', APART);
  clone.git('switch', '--quiet', 'main');
  await add(clone, NOTE, '\nOne.\n');
  dana(35)('commit', '--quiet', '-m', 'Main one', '--', NOTE);
  dana(30)('merge', '--quiet', '--no-ff', '-m', "Merge branch 'features/side'", 'features/side');
  await add(clone, NOTE, '\nTwo.\n');
  dana(20)('commit', '--quiet', '-m', 'Main two', '--', NOTE);
  clone.git('switch', '--quiet', '-c', 'features/latest', 'v1');
  as(clone, 'A test', 5)('commit', '--quiet', '--allow-empty', '-m', 'Latest');
  clone.git('switch', '--quiet', 'main');
}
/* what git in a terminal says of its log, a line to a commit */
const told = (clone, ...args) =>
  clone
    .git('log', ...args)
    .split('\n')
    .filter(Boolean);
const two = number => String(number).padStart(2, '0');
/* a moment as the details of a commit say it in full */
const inFull = at =>
  `${at.getDate()} ${at.toLocaleString('en-US', { month: 'short' })} ${at.getFullYear()}, ${two(at.getHours())}:${two(at.getMinutes())}`;
/* a moment of today or yesterday as a row of the log says it */
const lately = at =>
  `${at.toDateString() === new Date().toDateString() ? 'Today' : 'Yesterday'} ${two(at.getHours())}:${two(at.getMinutes())}`;
/* the commits the log shows, by the first line of their message */
const logged = page => page.locator('#g-rows .g-row .msg').allTextContents();
const logs = (page, expected, what) => shows(page, expected, what, 2 * SOON, logged);
const logRow = (page, subject) =>
  page.locator('#g-rows .g-row', { has: page.locator(`.msg:text-is("${subject}")`) }).first();
/* the labels of a commit of the log */
const labelsOf = (page, subject) => logRow(page, subject).locator('.lbl').allTextContents();
/* what can be done from a commit, as its menu offers it */
const fromCommit = async (page, subject, name) => {
  await logRow(page, subject).click({ button: 'right' });
  await menuItem(page, name).click();
};
/* The branches beside the log, as far as "Linked repositories": a heading, a folder with a slash behind its name, and
   a branch or a tag as far in as its folders are, with an arrow before the one the log is kept to and behind it what
   is said of it in grey. */
const beside = page =>
  page.locator('#g-br').evaluate(list => {
    const rows = [];
    for (const one of list.children) {
      if (one.matches('h5')) {
        if (one.textContent === 'Linked repositories') {
          break;
        }
        rows.push(one.textContent);
      } else {
        const note = one.querySelector('.ref')?.textContent;
        rows.push(
          '  '.repeat(1 + Number(one.style.getPropertyValue('--d'))) +
            (one.matches('.sel') ? '>' : '') +
            one.querySelector('.nm').textContent +
            (one.matches('.g-fold') ? '/' : '') +
            (note ? ' ' + note : ''),
        );
      }
    }
    return rows;
  });
/* The graph as it shows: how many dots it has in how many lanes, how many lines, how many of those end at no dot or
   at a dot that is not below the one they start at, how many times the straight part of a line goes through a dot
   that is not one of its ends, and whether all of it is inside the room the rows leave for it. */
const graph = page =>
  page.locator('#g-rows').evaluate(rows => {
    const svg = rows.querySelector('svg');
    if (!svg) {
      return { dots: 0, lanes: 0, lines: 0, open: 0, through: 0, inside: true };
    }
    const dots = [...svg.querySelectorAll('circle')].map(c => [
      Number(c.getAttribute('cx')),
      Number(c.getAttribute('cy')),
    ]);
    const at = (x, y) => dots.findIndex(dot => dot[0] === x && dot[1] === y);
    let [open, through, right] = [0, 0, Math.max(...dots.map(dot => dot[0] + 4))];
    const paths = [...svg.querySelectorAll('path')];
    for (const path of paths) {
      const steps = [...path.getAttribute('d').matchAll(/([MLC])([^MLC]*)/g)].map(([, step, numbers]) => [
        step,
        ...numbers.trim().split(/[ ,]+/).map(Number),
      ]);
      const [from, to] = [at(steps[0][1], steps[0][2]), at(steps.at(-1).at(-2), steps.at(-1).at(-1))];
      if (from < 0 || to <= from) {
        open++;
      }
      let [x, y] = [steps[0][1], steps[0][2]];
      for (const step of steps.slice(1)) {
        const [toX, toY] = step.slice(-2);
        right = Math.max(right, ...step.slice(1).filter((_, nth) => nth % 2 === 0));
        if (step[0] === 'L') {
          through += dots.filter(
            (dot, nth) => nth !== from && nth !== to && dot[0] === toX && dot[1] >= Math.min(y, toY) && dot[1] <= toY,
          ).length;
        }
        [x, y] = [toX, toY];
      }
    }
    const width = Number(svg.getAttribute('width'));
    return {
      dots: dots.length,
      lanes: new Set(dots.map(dot => dot[0])).size,
      lines: paths.length,
      open,
      through,
      inside: right <= width && Number.parseFloat(getComputedStyle(rows.querySelector('.g-row')).paddingLeft) >= width,
    };
  });
/* the commit whose details show: the first line of its message, the rest of it, what is said of it in a line, when it
   was made in full, the branches that have it, and its files, each under the item it is of */
const details = page =>
  page.locator('#g-det').evaluate(pane => ({
    subject: pane.querySelector('h6')?.textContent ?? '',
    body: pane.querySelector('.g-body')?.textContent ?? '',
    line: pane.querySelector('p:not(.g-in)')?.textContent ?? '',
    at: pane.querySelector('p time')?.title ?? '',
    branches: pane.querySelector('.g-in')?.textContent ?? '',
    files: [...pane.querySelectorAll(':scope > div')].map(one =>
      one.matches('.g-file')
        ? `  ${one.querySelector('.nm').textContent} ${one.querySelector('.nm').className.replace(/.* v/, '')} ${one.querySelector('small').textContent}`
        : one.querySelector('.nm').textContent,
    ),
  }));
const detailsAre = async (page, expected, what) => {
  const until = Date.now() + 2 * SOON;
  for (;;) {
    const now = await details(page);
    if (JSON.stringify(now) === JSON.stringify(expected)) {
      return;
    }
    if (Date.now() > until) {
      equal(now, expected, what);
    }
    await page.waitForTimeout(25);
  }
};

await test('the log shows the commits of the repository a part at a time with their graph, is kept to a branch, a person, a time and a text, and a commit is read, cherry-picked, reverted, reset to and checked out', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors, history);
  try {
    const at = name => clone.git('rev-parse', name).trim();
    const short = name => clone.git('rev-parse', '--short', name).trim();
    const current = () => clone.git('branch', '--show-current').trim();
    const madeAt = hash => new Date(clone.git('log', '-1', '--format=%aI', hash).trim());
    const sql = await text(clone, SQL);
    const everything = told(clone, '--all', '--date-order', '--format=%s');
    equal(everything.length, 110, 'the commits of the history');
    const [apart, sideTwo, sideOne, mainOne, mainTwo, merge, latest] = [
      'features/apart',
      'features/side',
      'features/side~1',
      'main~2',
      'main',
      'main~1',
      'features/latest',
    ].map(at);
    await part(page, 'git');

    /* the first part of the log: the newest hundred commits as git in a terminal orders them, each with who made it
       when, and the lines of the graph: one to every parent, clear of the commits it passes, of which one goes on to
       what is not read yet */
    await logs(page, everything.slice(0, 100), 'the first part of the log');
    equal(
      await page.locator('#g-rows .g-row .who').allTextContents(),
      told(clone, '--all', '--date-order', '--format=%an').slice(0, 100),
      'who made the commits of the first part',
    );
    equal(
      await logRow(page, 'Side two').locator('.when').textContent(),
      lately(madeAt(sideTwo)),
      'when a commit of the first part was made',
    );
    equal(
      await graph(page),
      { dots: 100, lanes: 4, lines: 101, open: 1, through: 0, inside: true },
      'the graph of the first part',
    );
    equal(
      [await labelsOf(page, 'Main two'), await labelsOf(page, 'Apart'), await labelsOf(page, 'Step 100')],
      [['HEAD → main'], ['features/apart'], ['v1']],
      'the branches and the tag on their commits',
    );
    equal(
      await beside(page),
      [
        '  HEAD (Current Branch)',
        'Local',
        '  main in sync',
        '  features/',
        '    apart',
        '    later',
        '    latest',
        '    side',
        'Remote',
        'Tags',
        '  v1',
      ],
      'the branches beside the log',
    );

    /* scrolled to its end, the log reads the commits that follow, and every line ends at a commit */
    await page.locator('#g-rows').evaluate(rows => rows.scrollTo(0, rows.scrollHeight));
    await logs(page, everything, 'the whole log, once it was scrolled to the end of its first part');
    equal(
      await graph(page),
      { dots: 110, lanes: 4, lines: 110, open: 0, through: 0, inside: true },
      'the graph of the whole log',
    );
    await page.locator('#g-rows').evaluate(rows => rows.scrollTo(0, 0));

    /* the details are of the newest commit until one is selected: its whole message, who made it when, the branches
       that have it, and its files under the item each is of */
    const line = (hash, name) => ({
      line: `${short(hash)} · ${name} · ${lately(madeAt(hash))}`,
      at: inFull(madeAt(hash)),
    });
    await detailsAre(
      page,
      { subject: 'Latest', body: '', ...line(latest, 'A test'), branches: 'In 1 branch: features/latest', files: [] },
      'the details of the newest commit',
    );
    equal(await page.locator('#g-rows .g-row.on .msg').allTextContents(), ['Latest'], 'the commit that is selected');
    await logRow(page, 'Side two').click();
    await detailsAre(
      page,
      {
        subject: 'Side two',
        body: 'Explains the lanes.\nIn two lines.',
        ...line(sideTwo, 'Priya Nair'),
        branches: 'In 3 branches: features/later, features/side, main',
        files: ['Architecture overview', '  architecture-overview.md M documentation'],
      },
      'the details of a commit that was selected',
    );
    /* the files of a branch that is not checked out are under the folder they are in, the two of them together */
    await logRow(page, 'Later').click();
    await detailsAre(
      page,
      {
        subject: 'Later',
        body: '',
        ...line(at('features/later'), 'Priya Nair'),
        branches: 'In 1 branch: features/later',
        files: ['Documentation', '  later-one.md A documentation', '  later-two.md A documentation'],
      },
      'the details of a commit with two files of one item',
    );
    /* a merge shows what it brought in */
    await logRow(page, "Merge branch 'features/side'").click();
    await detailsAre(
      page,
      {
        subject: "Merge branch 'features/side'",
        body: '',
        ...line(merge, 'Dana Lee'),
        branches: 'In 1 branch: main',
        files: [
          'Architecture overview',
          '  architecture-overview.md M documentation',
          'Customer sync',
          '  transform.sql M ingestion/pipelines/customer-sync',
        ],
      },
      'the details of a merge',
    );

    /* kept to a branch beside the log: the commits it has behind it, and the commit that is selected stays so with
       its details, although it is not one of them */
    await page.locator('#g-br [data-b="features/side"]').click();
    await logs(
      page,
      told(clone, '--date-order', '--format=%s', 'features/side').slice(0, 100),
      'the log kept to a branch',
    );
    equal(
      [
        (await beside(page)).filter(row => row.includes('>')),
        await page.locator('#g-fb b').textContent(),
        await page.locator('#g-rows .g-row.on').count(),
        (await details(page)).subject,
        (await graph(page)).lanes,
      ],
      [['    >side'], 'features/side', 0, "Merge branch 'features/side'", 1],
      'what shows of a log that is kept to a branch',
    );
    await page.locator('#g-br [data-b="features/side"]').click();
    await logs(page, everything.slice(0, 100), 'the log of every branch again');
    equal(await page.locator('#g-fb b').textContent(), 'All', 'what the filter of the branch says of every branch');
    /* "HEAD (Current Branch)" keeps it to what is checked out */
    await page.locator('#g-br [data-b="HEAD"]').click();
    await logs(
      page,
      told(clone, '--date-order', '--format=%s', 'main').slice(0, 100),
      'the log kept to what is checked out',
    );
    equal(
      [(await beside(page)).filter(row => row.includes('>')), await page.locator('#g-fb b').textContent()],
      [['  >HEAD (Current Branch)', '  >main in sync'], 'main'],
      'what shows of a log that is kept to what is checked out',
    );
    await page.click('#g-fb');
    await menuItem(page, 'All branches').click();
    await logs(page, everything.slice(0, 100), 'the log of every branch, from the filter');

    /* kept to a text: in any line of a message, in any case, and the start of a hash; nothing connects such commits */
    await page.fill('#g-q', 'TWO LINES');
    await logs(page, ['Side two'], 'the log kept to a text of the second line of a message');
    equal(
      await graph(page),
      { dots: 1, lanes: 1, lines: 0, open: 0, through: 0, inside: true },
      'the graph of a log that is kept to a text',
    );
    await page.fill('#g-q', 'main ');
    await logs(page, told(clone, '--all', '-i', '--grep=main ', '--format=%s'), 'the log kept to a text');
    await page.fill('#g-q', short(mainOne));
    await logs(page, ['Main one'], 'the log kept to a hash');
    await page.fill('#g-q', 'nowhere');
    await page.locator('#g-rows .hint', { hasText: 'No commits match these filters.' }).waitFor();
    await page.fill('#g-q', '');
    await logs(page, everything.slice(0, 100), 'the log with no text to keep it to');

    /* kept to a person, and to a time */
    /* everyone, me, and every other author of a commit the log showed */
    await page.click('#g-fu');
    const people = await page.locator('.menu > .mi:visible > span:nth-child(2)').allTextContents();
    const authors = new Set(told(clone, '--all', '--format=%an'));
    equal(people.slice(0, 2), ['Everyone', 'Me'], 'the people the log is kept to');
    assert(
      people.slice(2).every(person => authors.has(person) && person !== 'Dana Lee'),
      `the people the log is kept to are not its authors: ${people}`,
    );
    await menuItem(page, 'Me').click();
    await logs(page, told(clone, '--all', '--author=Dana Lee', '--format=%s'), 'the log kept to the person');
    equal(await page.locator('#g-fu b').textContent(), 'Dana Lee', 'what the filter of the person says');
    await page.click('#g-fu');
    await menuItem(page, 'Everyone').click();
    await page.click('#g-fd');
    await menuItem(page, 'Last 24 hours').click();
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    await logs(
      page,
      told(clone, '--all', '--date-order', `--since=${midnight.toISOString()}`, '--format=%s'),
      'the log kept to today',
    );
    equal(await page.locator('#g-fd b').textContent(), 'Last 24 hours', 'what the filter of the time says of a day');
    await page.click('#g-fd');
    await menuItem(page, 'Last 7 days').click();
    await logs(page, everything.slice(0, 9), 'the log kept to seven days');
    equal(await page.locator('#g-fd b').textContent(), 'Last 7 days', 'what the filter of the time says of a week');
    await page.click('#g-fd');
    await menuItem(page, 'Any time').click();
    await logs(page, everything.slice(0, 100), 'the log of any time');
    equal(await page.locator('#g-fd b').textContent(), 'All', 'what the filter of the time says of any time');

    /* what a commit offers, in a JetBrains IDE's words */
    await logRow(page, 'Apart').click({ button: 'right' });
    equal(
      await page.locator('.menu > .mi:visible > span:nth-child(2)').allTextContents(),
      [
        'Copy Revision Number',
        'Cherry-Pick',
        `Checkout Revision '${short(apart)}'`,
        'Compare with Local',
        'Reset Current Branch to Here',
        'Revert Commit',
        'New Branch',
      ],
      'what a commit offers',
    );
    equal(await page.locator('#g-rows .g-row.on .msg').allTextContents(), ['Apart'], 'the commit that was asked about');
    await menuItem(page, 'Copy Revision Number').click();
    await said(page)
      .filter({ hasText: `Copied ${apart}` })
      .waitFor();

    /* "Cherry-Pick": the change of the commit on top of what is checked out, by who made it, with the change that
       is not committed set aside and put back, as an unshelved change is */
    await add(clone, SQL, '\n-- mine\n');
    await fromCommit(page, 'Apart', 'Cherry-Pick');
    await said(page)
      .filter({ hasText: `Cherry-pick successful: ${short(apart)} Apart` })
      .waitFor();
    equal(
      [clone.git('log', '-1', '--format=%s|%an|%cn|%p').trim(), status(clone), await text(clone, SQL)],
      [`Apart|Priya Nair|Dana Lee|${short(mainTwo)}`, [`M  ${SQL}`], sql + '\n-- mine\n'],
      'the commit a cherry-pick made, and the change that was not committed',
    );
    await logs(page, ['Apart', ...everything].slice(0, 100), 'the log after a cherry-pick');
    equal(
      [
        await labelsOf(page, 'Apart'),
        await logRow(page, 'Apart').locator('.who').textContent(),
        await logRow(page, 'Apart').locator('.who').getAttribute('title'),
        await page.locator('#g-rows .g-row.on').getAttribute('data-h'),
      ],
      [['HEAD → main'], 'Priya Nair*', 'Committed by Dana Lee', short(apart)],
      'the commit of the cherry-pick in the log, and the commit that stays selected',
    );
    /* its details say who committed it */
    await logRow(page, 'Apart').click();
    await detailsAre(
      page,
      {
        subject: 'Apart',
        body: '',
        line: `${short('main')} · Priya Nair · ${lately(madeAt(apart))} · committed by Dana Lee`,
        at: inFull(madeAt(apart)),
        branches: 'In 1 branch: main',
        /* the file is there now, and an item of its own */
        files: ['apart', '  apart.md A documentation'],
      },
      'the details of the commit of the cherry-pick',
    );

    /* "Revert Commit": a commit that takes the change back */
    await fromCommit(page, 'Main two', 'Revert Commit');
    await said(page)
      .filter({ hasText: `Revert successful: ${short(mainTwo)} Main two` })
      .waitFor();
    equal(
      [clone.git('log', '-1', '--format=%s|%an').trim(), await text(clone, NOTE), status(clone), commits(clone)],
      ['Revert "Main two"|Dana Lee', '# Release notes\n\nOne.\n', [`M  ${SQL}`], 109],
      'the commit a revert made',
    );
    await logs(page, ['Revert "Main two"', 'Apart', ...everything].slice(0, 100), 'the log after a revert');

    /* "Reset Current Branch to Here" asks how, with mixed chosen. Soft: the branch is at the commit, and what the
       commits after it changed is to be committed */
    await fromCommit(page, 'Main two', 'Reset Current Branch to Here');
    equal(
      [
        await page.locator('.dlg h2').textContent(),
        await page.locator('.dlg p').first().textContent(),
        await page.locator('.dlg .cm-opt b').allTextContents(),
        await page.locator('.dlg input[name="rs-how"]:checked').getAttribute('id'),
        await buttons(page),
      ],
      [
        'Git Reset',
        `main will be at ${short(mainTwo)} Main two. What becomes of the files and of what is to be committed is as chosen here:`,
        ['Soft', 'Mixed', 'Hard'],
        'rs-mixed',
        ['Cancel', 'Reset'],
      ],
      'what "Reset Current Branch to Here" asks',
    );
    await page.check('#rs-soft');
    await confirm(page);
    await said(page)
      .filter({ hasText: `Reset main to ${short(mainTwo)}` })
      .waitFor();
    equal(
      [at('main'), status(clone)],
      [mainTwo, [`A  ${APART}`, `M  ${NOTE}`, `M  ${SQL}`]],
      'the branch and the changes after a soft reset',
    );
    await logs(page, everything.slice(0, 100), 'the log after a soft reset');
    /* mixed, as the dialog opens: the files stay, and nothing is to be committed */
    await fromCommit(page, "Merge branch 'features/side'", 'Reset Current Branch to Here');
    await confirm(page);
    await said(page)
      .filter({ hasText: `Reset main to ${short(merge)}` })
      .waitFor();
    equal(
      [at('main'), status(clone), await text(clone, SQL)],
      [merge, [` M ${SQL}`, `?? ${APART}`], sql + '\n-- mine\n'],
      'the branch and the changes after a mixed reset',
    );
    /* hard: the files are as the commit has them */
    await fromCommit(page, 'Main one', 'Reset Current Branch to Here');
    await page.check('#rs-hard');
    await confirm(page);
    await said(page)
      .filter({ hasText: `Reset main to ${short(mainOne)}` })
      .waitFor();
    equal(
      [at('main'), status(clone), await text(clone, SQL), await text(clone, NOTE)],
      [mainOne, [`?? ${APART}`], sql.replace('\n-- side\n', ''), '# Release notes\n\nOne.\n'],
      'the branch and the files after a hard reset',
    );
    const after = told(clone, '--all', '--date-order', '--format=%s');
    equal(after.length, 108, 'the commits a branch or a tag still has');
    await logs(page, after.slice(0, 100), 'the log after a hard reset');
    equal(await labelsOf(page, 'Main one'), ['HEAD → main'], 'where the branch is in the log');

    /* "New Branch" from a commit; the details of the commit name the branch it is in now */
    await logRow(page, 'Side one').click();
    await page.locator('#g-det .g-in', { hasText: /^In 2 branches: features\/later, features\/side$/ }).waitFor();
    await fromCommit(page, 'Side one', 'New Branch');
    equal(
      await page.locator('.dlg h2').textContent(),
      `Create Branch from ${short(sideOne)}`,
      'what a branch from a commit asks under',
    );
    await page.fill('#nb-n', 'features/from');
    await confirm(page);
    await said(page).filter({ hasText: 'Branch features/from was created' }).waitFor();
    equal([current(), at('features/from')], ['features/from', sideOne], 'the branch that was made at a commit');
    await page
      .locator('#g-det .g-in', { hasText: /^In 3 branches: features\/from, features\/later, features\/side$/ })
      .waitFor();
    /* a commit many branches have names four of them, and all of them where it is pointed at */
    clone.git('branch', 'features/more', 'v1');
    await logRow(page, 'Step 100').click();
    const many = page.locator('#g-det .g-in', {
      hasText: /^In 7 branches: features\/apart, features\/from, features\/later, features\/latest and 3 more$/,
    });
    await many.waitFor();
    equal(
      await many.getAttribute('title'),
      'features/apart, features/from, features/later, features/latest, features/more, features/side, main',
      'the branches a commit is in, all of them',
    );

    /* "Compare with Local" */
    await fromCommit(page, 'Side two', 'Compare with Local');
    await page.locator('#g-tab-compare.on').waitFor();
    equal(
      [
        await page.locator('#g-tab-compare').textContent(),
        await page.locator('#g-cmp-theirs .msg').allTextContents(),
        await page.locator('#g-cmp-ours').textContent(),
        await page.locator('#g-cmp-files .nm').allTextContents(),
      ],
      [`Compare ${short(sideTwo)} with features/from`, ['Side two'], 'No commits', ['architecture-overview.md']],
      'a commit beside what is checked out',
    );
    await page.click('#g-tab-close-compare');

    /* "Checkout Revision": the commit with no branch, where there is no branch to reset */
    const step = short('v1~1');
    await fromCommit(page, 'Step 99', `Checkout Revision '${step}'`);
    await said(page)
      .filter({ hasText: `Checked out ${step}` })
      .waitFor();
    await page.locator('#w-branch', { hasText: step }).waitFor();
    equal([current(), at('HEAD')], ['', at('v1~1')], 'the commit that is checked out');
    await logRow(page, 'Side one').click({ button: 'right' });
    equal(
      await menuItem(page, 'Reset Current Branch to Here').getAttribute('title'),
      'No branch is checked out',
      'why nothing is reset with no branch checked out',
    );
    await page.keyboard.press('Escape');

    /* a commit made in a terminal shows in the log */
    as(clone, 'Priya Nair', 0)('commit', '--quiet', '--allow-empty', '-m', 'From a terminal');
    await logs(page, ['From a terminal', ...after].slice(0, 100), 'the log after a commit in a terminal');
    equal(
      await logRow(page, 'From a terminal').locator('.who').textContent(),
      'Priya Nair',
      'who made the commit in a terminal',
    );

    /* a log that is kept to a branch git in a terminal deletes has no commits, and says so */
    await page.locator('#g-br [data-b="features/more"]').click();
    await logs(
      page,
      told(clone, '--date-order', '--format=%s', 'features/more').slice(0, 100),
      'the log kept to a branch that is deleted next',
    );
    clone.git('branch', '-D', 'features/more');
    await page.locator('#g-rows .hint', { hasText: 'No commits match these filters.' }).waitFor();
    await page.click('#g-fb');
    await menuItem(page, 'All branches').click();
    await logs(page, ['From a terminal', ...after].slice(0, 100), 'the log of every branch after one was deleted');
  } finally {
    await program.stop();
  }
});

/* so many commits on top of what a clone has, made at once, a second apart */
function manyCommits(clone, count) {
  const first = Math.floor(Date.now() / 1000) - count;
  let stream = '';
  for (let step = 1; step <= count; step++) {
    const who = `A test <test@example.test> ${first + step} +0000`;
    const message = `Step ${step}`;
    stream +=
      `commit refs/heads/main\nauthor ${who}\ncommitter ${who}\ndata ${Buffer.byteLength(message)}\n${message}\n` +
      (step === 1 ? `from ${clone.git('rev-parse', 'HEAD').trim()}\n` : '') +
      '\n';
  }
  execFileSync('git', ['fast-import', '--quiet'], { cwd: clone.folder, input: stream });
}

/* the tab of the document area that shows, and what a difference viewer shows: what both sides are called, how many
   differences it says there are, and its lines, each with its number on both sides, its text, and what it is */
const tabShown = page => page.locator('#tabs .on').first().innerText();
/* the row of views of what shows: each button as its view, with a star where it is on, what it says and how many
   icons it has */
const viewsShown = page =>
  page
    .locator('#dm button')
    .evaluateAll(all =>
      all.map(
        one =>
          `${one.dataset.dm}${one.classList.contains('on') ? '*' : ''} ${one.textContent.trim()} ${one.querySelectorAll('svg').length}`,
      ),
    );
const difference = page =>
  page.locator('#doc .diff').evaluate(viewer => ({
    sides: [...viewer.querySelectorAll('thead th')].map(one => one.textContent),
    count: viewer.querySelector('#df-count').textContent,
    lines: [...viewer.querySelectorAll('tbody tr')].map(row => {
      const cells = [...row.children];
      const kind = cell => (cell.className.split(' ')[1] ?? '').replace('none', '');
      const at = row.matches('.at') ? ' <' : '';
      if (cells.length === 3) {
        const [before, after, words] = cells;
        return `${before.textContent || '-'} ${after.textContent || '-'} ${words.textContent}${kind(words) ? ` [${kind(words)}]` : ''}${at}`;
      }
      const [was, before, after, is] = cells;
      const what = kind(was) || kind(is);
      return `${before.textContent || '-'} ${was.textContent} | ${after.textContent || '-'} ${is.textContent}${what ? ` [${what}]` : ''}${at}`;
    }),
  }));
const differs = (page, expected, what) => shows(page, expected, what, 2 * SOON, difference);

await test('the difference of a file is a tab of the editor, side by side and unified, with its differences counted and gone through, and it follows the file', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors, async clone => {
    await writeFile(join(clone.folder, NOTE), '# Release notes\n\nOne.\nTwo!\nThree.\nFour.\n');
    clone.git('add', '--', NOTE);
    as(clone, 'Dana Lee', 30)('commit', '--quiet', '-m', 'Notes', '--', NOTE);
  });
  try {
    const head = clone.git('rev-parse', '--short=7', 'HEAD').trim();
    await writeFile(join(clone.folder, NOTE), '# Release notes\n\nFirst.\nTwo!\nFour.\nFive.\n');
    await file(page, 'release-notes.md').waitFor();
    /* "Show Diff" of a file that is not committed: what is checked out beside the file as it is on disk */
    await file(page, 'release-notes.md').click({ button: 'right' });
    await menuItem(page, 'Show Diff').click();
    equal(await tabShown(page), 'Diff: release-notes.md', 'the tab of a difference');
    equal(await viewsShown(page), ['compare* Compare 1'], 'the row of views of a difference');
    const side = [
      '1 # Release notes | 1 # Release notes',
      '2  | 2 ',
      '3 One. | 3 First. [changed]',
      '4 Two! | 4 Two!',
      '5 Three. | -  [deleted]',
      '6 Four. | 5 Four.',
      '-  | 6 Five. [added]',
    ];
    await differs(
      page,
      { sides: [head, 'Current version'], count: '3 differences', lines: side },
      'a difference side by side',
    );
    /* a changed line is blue, an added one green and a deleted one grey */
    const colourOf = (kind, token) =>
      page.evaluate(
        ([kind, token]) => {
          const probe = document.body.appendChild(document.createElement('i'));
          probe.style.background = `color-mix(in srgb, var(--${token}) 18%, transparent)`;
          const expected = getComputedStyle(probe).backgroundColor;
          probe.remove();
          return getComputedStyle(document.querySelector(`#doc .diff td.tx.${kind}`)).backgroundColor === expected;
        },
        [kind, token],
      );
    for (const [kind, token] of [
      ['changed', 'blue'],
      ['added', 'green'],
    ]) {
      assert(await colourOf(kind, token), `a line that is ${kind} is ${token}`);
    }
    /* the arrows go to the next difference and to the one before it, round and round */
    const at = async () => (await difference(page)).lines.filter(line => line.endsWith(' <'));
    await page.click('#df-next');
    equal(await at(), ['3 One. | 3 First. [changed] <'], 'the first difference');
    await page.click('#df-next');
    equal(await at(), ['5 Three. | -  [deleted] <'], 'the next difference');
    await page.click('#df-prev');
    await page.click('#df-prev');
    equal(await at(), ['-  | 6 Five. [added] <'], 'the difference before the first is the last');
    /* the same as one text */
    await page.selectOption('#df-view', 'unified');
    await differs(
      page,
      {
        sides: [`${head} → Current version`],
        count: '3 differences',
        lines: [
          '1 1 # Release notes',
          '2 2 ',
          '3 - One. [deleted]',
          '- 3 First. [added]',
          '4 4 Two!',
          '5 - Three. [deleted]',
          '6 5 Four.',
          '- 6 Five. [added] <',
        ],
      },
      'a difference as one text',
    );
    await page.selectOption('#df-view', 'side');
    /* the file is written again in a terminal: the difference is that of the file as it is now */
    await writeFile(join(clone.folder, NOTE), '# Release notes\n\nOne.\nTwo!\nThree.\nFour.\nFive.\n');
    await differs(
      page,
      {
        sides: [head, 'Current version'],
        count: '1 difference',
        lines: [
          '1 # Release notes | 1 # Release notes',
          '2  | 2 ',
          '3 One. | 3 One.',
          '4 Two! | 4 Two!',
          '5 Three. | 5 Three.',
          '6 Four. | 6 Four.',
          '-  | 7 Five. [added]',
        ],
      },
      'the difference after the file was written again',
    );
    /* what changed within a line is marked word by word, in a deeper blue, as JetBrains and GitHub do; a line that has
       nothing left of what it said is not */
    await writeFile(join(clone.folder, NOTE), '# Release notes\n\nFirst.\nTwo and a half!\nThree.\nFour.\nFive.\n');
    const words = page => page.locator('#doc .diff td.tx .cw').allTextContents();
    await shows(page, [' and a half'], 'the words that changed within a line', 2 * SOON, words);
    equal(
      await page.evaluate(() => {
        const [line, word] = ['#doc .diff td.tx.changed', '#doc .diff td.tx.changed .cw'].map(
          select => getComputedStyle(document.querySelector(select)).backgroundColor,
        );
        return line !== word && word !== 'rgba(0, 0, 0, 0)';
      }),
      true,
      'the words that changed are of a deeper shade than their line',
    );
    await page.selectOption('#df-view', 'unified');
    await shows(page, [' and a half'], 'the words that changed, unified', 2 * SOON, words);
    await page.selectOption('#df-view', 'side');
    await writeFile(join(clone.folder, NOTE), '# Release notes\n\nOne.\nTwo!\nThree.\nFour.\nFive.\n');
    await shows(page, [], 'no words marked once the file is as it was', 2 * SOON, words);
    /* a double click on the file is "Show Diff" too, and shows the tab that is there */
    await page.locator('#tabs .tab').first().click();
    assert((await tabShown(page)) !== 'Diff: release-notes.md', 'another tab shows before the double click');
    await file(page, 'release-notes.md').dblclick();
    equal(await tabShown(page), 'Diff: release-notes.md', 'the tab after a double click');
    equal(await page.locator('#tabs .tab', { hasText: 'Diff: release-notes.md' }).count(), 1, 'the tabs of it');
    /* the button over the changes is "Show Diff" of the file that is selected, and so is its key */
    await page.locator('#tabs .tab').first().click();
    await page.click('#cm-diff');
    equal(await tabShown(page), 'Diff: release-notes.md', 'the tab after the button over the changes');
    await page.locator('#tabs .tab').first().click();
    await file(page, 'release-notes.md').click();
    await page.keyboard.press('Control+d');
    equal(await tabShown(page), 'Diff: release-notes.md', 'the tab after the key of "Show Diff"');
    await list(page, 'Changes').click();
    assert(await page.locator('#cm-diff').isDisabled(), 'the button is for a file, and a changelist is none');
    /* a file git does not track has nothing before, and a file that is deleted nothing after */
    await writeFile(join(clone.folder, APART), '# Apart\n');
    await file(page, 'apart.md').dblclick();
    await differs(
      page,
      {
        sides: [`${head} (no such file)`, 'Current version'],
        count: '1 difference',
        lines: ['-  | 1 # Apart [added]'],
      },
      'the difference of a file that is new',
    );
    clone.git('rm', '--quiet', '--', DOCUMENT);
    /* the file is listed under the level it was in once its item is gone with it: git can say that it is deleted a
       moment before the folder is read again, and until then the file is still of its item */
    await shows(
      page,
      [
        '*Changes (2 files)',
        '  Documentation',
        '    [ ] architecture-overview.md D',
        '  release-notes',
        '    [ ] release-notes.md M',
        'Unversioned Files (1 file)',
        '  apart',
        '    [ ] apart.md U',
      ],
      'the Commit part after a file was deleted in a terminal',
      2 * SOON,
    );
    await file(page, 'architecture-overview.md').dblclick();
    await page.locator('#doc .diff thead th', { hasText: 'Current version (no such file)' }).waitFor();
    const gone = await difference(page);
    equal(gone.count, '1 difference', 'the differences of a file that is deleted');
    assert(
      gone.lines.length > 0 && gone.lines.every(line => line.endsWith(' | -  [deleted]')),
      `every line of a file that is deleted is deleted: ${gone.lines.slice(0, 3).join('; ')}`,
    );
  } finally {
    await program.stop();
  }
});

/* the commits a history shows, by the first line of their message and their author */
const historied = page =>
  page
    .locator('#g-hist-rows .g-row')
    .evaluateAll(rows =>
      rows.map(one => `${one.querySelector('.msg').textContent} (${one.querySelector('.who').textContent})`),
    );
const histories = (page, expected, what) => shows(page, expected, what, 2 * SOON, historied);
const historyRow = (page, subject) =>
  page.locator('#g-hist-rows .g-row', { has: page.locator(`.msg:text-is("${subject}")`) });
/* a file of the commit whose details show */
const commitFile = (page, name) => page.locator('#g-det .g-file', { has: page.locator(`.nm:text-is("${name}")`) });
/* an entry of the menu "Git" of a menu that is open */
const gitEntry = async (page, name) => {
  await menuItem(page, 'Git').hover();
  await menuItem(page, name).click();
};
/* what stands beside the lines of the text that shows: the author of the commit that last changed each, and nothing
   beside a line no commit has */
const annotations = page =>
  page
    .locator('#doc .code .blame > *')
    .evaluateAll(lines => lines.map(one => one.querySelector('span')?.textContent ?? ''));

await test('a file of a commit shows what the commit did to it and is compared with the file on disk, the history of a file is a tab of the Git tool window, and the editor says of each line which commit changed it last', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors, async clone => {
    await writeFile(join(clone.folder, NOTE), '# Release notes\n\nOne.\nTwo.\n');
    clone.git('add', '--', NOTE);
    as(clone, 'Dana Lee', 30)('commit', '--quiet', '-m', 'Notes', '--', NOTE);
    await writeFile(join(clone.folder, NOTE), '# Release notes\n\nOne.\nTwo!\nThree.\n');
    await add(clone, SQL, '\n-- side\n');
    as(clone, 'Priya Nair', 20)('commit', '--quiet', '-m', 'Shout', '-m', 'Louder.', '--', NOTE, SQL);
    await add(clone, NOTE, 'Four.\n');
    as(clone, 'Dana Lee', 10)('commit', '--quiet', '-m', 'More', '--', NOTE);
  });
  try {
    const hash = of => clone.git('rev-parse', '--short=7', of).trim();
    const [notes, shout] = [hash('HEAD~2'), hash('HEAD~1')];
    await part(page, 'git');
    await logRow(page, 'Shout').click();
    await commitFile(page, 'release-notes.md').waitFor();
    equal(
      await page.locator('#g-det .g-file .nm').allTextContents(),
      ['release-notes.md', 'transform.sql'],
      'the files of a commit',
    );
    /* "Show Diff", and a double click: the commit beside its first parent */
    await commitFile(page, 'release-notes.md').dblclick();
    equal(await tabShown(page), 'Diff: release-notes.md', 'the tab of what a commit did to a file');
    await differs(
      page,
      {
        sides: [notes, shout],
        count: '1 difference',
        lines: [
          '1 # Release notes | 1 # Release notes',
          '2  | 2 ',
          '3 One. | 3 One.',
          '4 Two. | 4 Two! [changed]',
          '-  | 5 Three. [added]',
        ],
      },
      'what a commit did to a file',
    );
    /* "Compare with Local": the file as the commit has it beside the file as it is on disk */
    await commitFile(page, 'release-notes.md').click({ button: 'right' });
    equal(
      await page.locator('.menu > .mi > span:nth-child(2)').allTextContents(),
      ['Show Diff', 'Compare with Local', 'Show History'],
      'what a file of a commit offers',
    );
    await menuItem(page, 'Compare with Local').click();
    await differs(
      page,
      {
        sides: [shout, 'Current version'],
        count: '1 difference',
        lines: [
          '1 # Release notes | 1 # Release notes',
          '2  | 2 ',
          '3 One. | 3 One.',
          '4 Two! | 4 Two!',
          '5 Three. | 5 Three.',
          '-  | 6 Four. [added]',
        ],
      },
      'a file of a commit beside the file on disk',
    );
    /* "Compare with Local" of the commit lists the files that differ, and one of them opens as that difference */
    await fromCommit(page, 'Notes', 'Compare with Local');
    await page.locator('#g-tab-compare.on').waitFor();
    await page.locator('#g-cmp-files .g-file', { hasText: 'transform.sql' }).dblclick();
    equal(await tabShown(page), 'Diff: transform.sql', 'the tab of a file that differs from a commit');
    await page.locator('#doc .diff thead th', { hasText: notes }).waitFor();
    equal((await difference(page)).sides, [notes, 'Current version'], 'the sides of a file that differs from a commit');
    await page.click('#g-tab-close-compare');
    /* "Show History": the commits that changed the file, the newest first, as git in a terminal says them */
    await logRow(page, 'Shout').click();
    await commitFile(page, 'release-notes.md').click({ button: 'right' });
    await menuItem(page, 'Show History').click();
    await page.locator('#g-tab-history.on').waitFor();
    equal(await page.locator('#g-tab-history').textContent(), 'History: release-notes.md', 'the tab of a history');
    await histories(page, told(clone, '--format=%s (%an)', '--', NOTE), 'the history of a file');
    equal(
      await historied(page),
      ['More (Dana Lee)', 'Shout (Priya Nair)', 'Notes (Dana Lee)'],
      'the commits that changed a file',
    );
    /* a commit of it shows as it is chosen, and its difference is what it did to the file: the first one added it */
    await historyRow(page, 'Shout').click();
    equal(
      (await page.locator('#g-hist-commit').innerText()).split('\n').filter(Boolean),
      ['Shout', `${shout} · Priya Nair · ${inFull(new Date(started - 20 * MINUTE))}`],
      'the commit of a history that is chosen',
    );
    await historyRow(page, 'Notes').dblclick();
    await differs(
      page,
      {
        sides: ['No such file', notes],
        count: '1 difference',
        lines: ['-  | 1 # Release notes [added]', '-  | 2  [added]', '-  | 3 One. [added]', '-  | 4 Two. [added]'],
      },
      'what the first commit of a file did to it',
    );
    /* a commit that is made in a terminal is in the history */
    await add(clone, NOTE, 'Five.\n');
    as(clone, 'Priya Nair', 1)('commit', '--quiet', '-m', 'Five', '--', NOTE);
    await histories(page, told(clone, '--format=%s (%an)', '--', NOTE), 'the history after a commit in a terminal');
    await page.click('#g-tab-close-history');
    equal(await page.locator('#g-tab-history').count(), 0, 'the tabs after the history was closed');

    /* on a file that is changed: its history, and the commit that last changed each line */
    const committed = clone
      .git('blame', '--line-porcelain', 'HEAD', '--', SQL)
      .split('\n')
      .filter(line => line.startsWith('author '))
      .map(line => line.slice('author '.length));
    assert(committed.at(-1) === 'Priya Nair' && new Set(committed).size === 2, `who changed the lines: ${committed}`);
    await writeFile(join(clone.folder, SQL), '-- not committed\n' + (await text(clone, SQL)));
    await part(page, 'commit');
    await file(page, 'transform.sql').click({ button: 'right' });
    await gitEntry(page, 'Show History');
    await page.locator('#g-tab-history.on').waitFor();
    await histories(page, told(clone, '--format=%s (%an)', '--', SQL), 'the history of a file that is changed');
    await file(page, 'transform.sql').click({ button: 'right' });
    await gitEntry(page, 'Annotate with Git Blame');
    equal(await tabShown(page), 'transform.sql', 'the tab of a file that is annotated');
    /* the line that is not committed has nothing beside it, and every other line the author of its commit; the text
       ends with a line feed, so the editor has an empty line after it */
    await shows(page, ['', ...committed, ''], 'the annotations of a file', 2 * SOON, annotations);
    const last = page.locator('#doc .code .blame button').last();
    equal(await last.getAttribute('title'), `${shout} Shout`, 'what an annotation says where the pointer rests');
    equal(
      await last.locator('time').textContent(),
      inFull(new Date(started - 20 * MINUTE)).split(',')[0],
      'the date of an annotation',
    );
    /* typing a line moves the annotations with the lines they are of */
    await page.locator('#doc .code .typed').focus();
    await page.keyboard.press(KEYS.textStart);
    await page.keyboard.type('-- typed\n');
    await shows(page, ['', '', ...committed, ''], 'the annotations after a line was typed', 2 * SOON, annotations);
    /* a click on an annotation shows its commit in the log */
    await last.click();
    await page.locator('#g-tab-log.on').waitFor();
    equal(await page.locator('#g-rows .g-row.on .msg').textContent(), 'Shout', 'the commit an annotation shows');
    /* "Close Annotations" takes them away, and a right click beside the text brings them back */
    await page.locator('#doc .code .blame button').first().click({ button: 'right' });
    await menuItem(page, 'Close Annotations').click();
    await page.locator('#doc .code .blame').waitFor({ state: 'detached' });
    await page.locator('#doc .code .lines').click({ button: 'right', position: { x: 12, y: 30 } });
    await menuItem(page, 'Annotate with Git Blame').click();
    await shows(page, ['', '', ...committed, ''], 'the annotations that were asked for again', 2 * SOON, annotations);
    /* a file git does not track has no history and no annotations to ask for */
    await writeFile(join(clone.folder, APART), '# Apart\n');
    await file(page, 'apart.md').click({ button: 'right' });
    await menuItem(page, 'Git').hover();
    for (const name of ['Show History', 'Annotate with Git Blame']) {
      assert(
        await menuItem(page, name).evaluate(entry => entry.matches('.dis, [disabled], [aria-disabled="true"]')),
        `"${name}" is not offered on a file that is not committed`,
      );
    }
    await page.keyboard.press('Escape');
    /* the Explorer offers the same on a file */
    await part(page, 'explorer');
    await expand(page, 'Documentation');
    await row(page, 'release-notes').click({ button: 'right' });
    await gitEntry(page, 'Show History');
    await page.locator('#g-tab-history.on').waitFor();
    equal(
      await page.locator('#g-tab-history').textContent(),
      'History: release-notes.md',
      'a history from the Explorer',
    );
    /* "Compare with Branch or Tag": the file as a branch or a tag has it beside the file as it is on disk; both are
       made in a terminal, so the menu has them once the page was told */
    clone.git('branch', 'earlier-notes', 'HEAD~1');
    clone.git('tag', 'first-notes', 'HEAD~3');
    const besides = async name => {
      for (let tries = 0; ; tries++) {
        await row(page, 'release-notes').click({ button: 'right' });
        await menuItem(page, 'Git').hover();
        await menuItem(page, 'Compare with Branch or Tag').hover();
        if (await menuItem(page, name).count()) {
          break;
        }
        assert(tries < 40, `${name}, which was made in a terminal, is not offered`);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(250);
      }
      await menuItem(page, name).click();
    };
    await besides('first-notes');
    await page.locator('#doc .diff thead th:text-is("first-notes")').waitFor();
    equal(await tabShown(page), 'Diff: release-notes.md', 'the tab of a file beside a tag');
    await besides('earlier-notes');
    equal(await tabShown(page), 'Diff: release-notes.md', 'the tab of a file beside a branch');
    await page.locator('#doc .diff thead th:text-is("earlier-notes")').waitFor();
    await page.locator('#doc .diff #df-count:text-is("1 difference")').waitFor();
    equal((await difference(page)).sides, ['earlier-notes', 'Current version'], 'the sides of a file beside a branch');
  } finally {
    await program.stop();
  }
});

await test('a long log that is kept to a text is read on, through thousands of commits, until what has the text shows', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors, clone => {
    manyCommits(clone, 5200);
  });
  try {
    equal(commits(clone), 5201, 'the commits of the long history');
    await part(page, 'git');
    await logs(page, told(clone, '-n', '100', '--format=%s'), 'the first part of a long log');
    /* a log that does not show is not read on: a commit and a change of a terminal reach the page while the Git part
       is closed, and the log has its first part and no more once it shows again */
    await part(page, 'commit');
    await page.locator('[data-tw="git"]').first().click();
    await page.locator('[data-panel="git"]').waitFor({ state: 'hidden' });
    as(clone, 'Priya Nair', 0)('commit', '--quiet', '--allow-empty', '-m', 'While it did not show');
    await add(clone, SQL, '\n-- checked\n');
    await file(page, 'transform.sql').waitFor();
    await new Promise(next => setTimeout(next, 10 * 25));
    await part(page, 'git');
    await logs(page, told(clone, '-n', '100', '--format=%s'), 'the log that did not show while a commit was made');
    /* the first commit of them all is the only one with these words: more commits are before it than are read
       through at a time, and the list has nothing to be scrolled by */
    await page.evaluate(() => {
      window.saidNone = false;
      new MutationObserver(() => {
        if (document.querySelector('#g-rows .hint')) {
          window.saidNone = true;
        }
      }).observe(document.querySelector('[data-panel="git"]'), { childList: true, subtree: true });
    });
    await page.fill('#g-q', 'as it was');
    await logs(page, ['As it was written'], 'the oldest commit of a long log, kept to a text of its message');
    equal(
      await page.evaluate(() => window.saidNone),
      false,
      'whether it said that no commit matches while commits were still read',
    );
    /* a text no commit has says so, once all of them were read */
    await page.fill('#g-q', 'nowhere');
    await page.locator('#g-rows .hint', { hasText: 'No commits match these filters.' }).waitFor();
    await page.fill('#g-q', '');
    await logs(page, told(clone, '-n', '100', '--format=%s'), 'the first part of a long log again');
  } finally {
    await program.stop();
  }
});

/* the dialog "Conflicts": what it says over its files, and its files with what each side did to them, the selected
   ones with a star */
const conflicts = page =>
  page.locator('.dlg.cf').evaluate(dialog => ({
    words: dialog.querySelector('.cf-w').textContent,
    files: [...dialog.querySelectorAll('#cf-files tbody tr')].map(
      one =>
        (one.matches('.sel') ? '*' : ' ') +
        [...one.cells].map(cell => cell.firstElementChild?.textContent ?? cell.textContent).join(' | '),
    ),
  }));
const conflicting = (page, expected, what) => shows(page, expected, what, 2 * SOON, conflicts);
/* The three panes of "Merge": how many changes wait, the lines of each side with what the change they are of is and
   whether it was dealt with on that side, and the result as it can be typed in. */
const panes = page =>
  page.locator('#doc .merge').evaluate(viewer => {
    const side = id =>
      [...viewer.querySelectorAll(`#${id} .mg-c`)].flatMap(block => {
        const kind = ['changed', 'added', 'deleted', 'conflict'].find(one => block.classList.contains(one));
        const waits = !!block.querySelector('.mg-take');
        return [...block.querySelectorAll('.mg-l')].map(
          line =>
            `${line.querySelector('.no').textContent || '-'} ${line.querySelector('.tx').textContent}` +
            (kind ? ` [${kind}${waits ? '' : ', done'}]` : ''),
        );
      });
    return {
      count: viewer.querySelector('#mg-count').textContent,
      yours: side('mg-yours'),
      theirs: side('mg-theirs'),
      result: viewer.querySelector('#mg-text')?.value ?? '',
    };
  });
const merges = (page, expected, what) => shows(page, expected, what, 2 * SOON, panes);
/* the lines of the Problems part that say a file is in conflict */
const inConflict = page =>
  page
    .locator('[data-panel="problems"] .prb > button')
    .evaluateAll(rows => rows.map(one => one.textContent).filter(words => /conflict/i.test(words)).length);
const conflicted = (page, expected, what) => shows(page, expected, what, 2 * SOON, inConflict);
/* what the menu "Git" of the title bar offers at its top, as far as its first separator; a line that is out of use
   says so */
const gitMenu = async page => {
  await page.locator('#menus [data-m="Git"]').click();
  const lines = await page.locator('body > .menu').evaluate(menu => {
    const found = [];
    for (const one of menu.children) {
      if (one.matches('.msep')) {
        break;
      }
      if (one.matches('.mi')) {
        found.push(one.querySelector(':scope > span:nth-child(2)').textContent + (one.matches('.dis') ? ' (off)' : ''));
      }
    }
    return found;
  });
  await page.keyboard.press('Escape');
  return lines;
};
const fromGitMenu = async (page, name) => {
  await page.locator('#menus [data-m="Git"]').click();
  await page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) }).click();
};
const operation = page => page.locator('#w-branch .op').allTextContents();

await test('a merge that conflicts opens "Conflicts": a file is taken from a side or merged in three panes, it is an error until it is resolved, and the merge is continued or aborted', async ({
  another,
  errors,
}) => {
  const NOTES = ['# Release notes', '', 'One.', 'Two.', 'Three.', 'Four.', 'Five.'];
  const lines = (...all) => all.map(line => line + '\n').join('');
  const { program, clone, page } = await atlas(another, errors, async clone => {
    const write = (path, words) => writeFile(join(clone.folder, path), words);
    await write(NOTE, lines(...NOTES));
    clone.git('add', '--', NOTE);
    clone.git('commit', '--quiet', '-m', 'Notes', '--', NOTE);
    clone.git('branch', 'features/notes');
    /* yours changes a line of the notes and adds one at their end, and adds a line to two other files */
    await write(NOTE, lines(...NOTES.map(line => (line === 'One.' ? 'One of yours.' : line)), 'Six.'));
    await add(clone, DOCUMENT, '\nA line of yours.\n');
    await add(clone, SQL, '\n-- yours\n');
    clone.git('commit', '--quiet', '-m', 'Yours', '--', NOTE, DOCUMENT, SQL);
    /* theirs changes the same line otherwise and deletes another, and adds another line to the other files */
    clone.git('checkout', '--quiet', 'features/notes');
    await write(
      NOTE,
      lines(...NOTES.filter(line => line !== 'Four.').map(line => (line === 'One.' ? 'One of theirs.' : line))),
    );
    await add(clone, DOCUMENT, '\nA line of theirs.\n');
    await add(clone, SQL, '\n-- theirs\n');
    clone.git('commit', '--quiet', '-m', 'Theirs', '--', NOTE, DOCUMENT, SQL);
    clone.git('checkout', '--quiet', 'main');
  });
  try {
    const USUAL = [
      'Commit',
      'Push',
      'Update Project',
      'Fetch',
      'Manage Remotes',
      'Forget Credentials',
      'Update Method',
      'On a Rejected Push',
    ];
    const yours = lines(...NOTES.map(line => (line === 'One.' ? 'One of yours.' : line)), 'Six.');
    await part(page, 'problems');
    await conflicted(page, 0, 'the files in conflict the Problems part names before anything was merged');
    equal(await gitMenu(page), USUAL, 'the top of the menu "Git" while the repository is in the middle of nothing');
    equal(await operation(page), [], 'what the title bar says the repository is in the middle of, before the merge');

    /* What the Problems part names is read once the merge answered, which is when "Conflicts" opens, and after
       whoever asked for the merge drew: the answer to the page's own call is drawn by the one who called, and the next
       thing the folder tells of would draw every part and hide a part that was left out */
    await page.evaluate(() => {
      const seen = new MutationObserver(() => {
        if (!document.querySelector('#cf-files')) {
          return;
        }
        seen.disconnect();
        setTimeout(() => {
          window.namedAtOnce = [...document.querySelectorAll('[data-panel="problems"] .prb > button')].filter(one =>
            /conflict/i.test(one.textContent),
          ).length;
        });
      });
      seen.observe(document.body, { childList: true, subtree: true });
    });
    /* a merge from the Branches popup that stops at conflicts opens "Conflicts" by itself */
    await on(page, 'local/features/notes', "Merge 'features/notes' into 'main'");
    await conflicting(
      page,
      {
        words: 'Merging: 3 files in conflict',
        files: [
          '*architecture-overview.md | Modified | Modified',
          ' release-notes.md | Modified | Modified',
          ' transform.sql | Modified | Modified',
        ],
      },
      '"Conflicts" after a merge that stopped',
    );
    equal(await operation(page), ['Merging'], 'what the title bar says the repository is in the middle of');
    await conflicted(page, 3, 'the files in conflict the Problems part names');
    equal(
      await page.evaluate(() => window.namedAtOnce),
      3,
      'the files in conflict the Problems part names as soon as the merge answered',
    );

    /* a file more is selected with Ctrl, and "Merge" is for one file */
    equal(await page.locator('#cf-merge').isDisabled(), false, 'whether "Merge" is out of use for one file');
    await page.locator('#cf-files tr', { hasText: 'transform.sql' }).click({ modifiers: [KEYS.mod] });
    equal(
      (await conflicts(page)).files.map(one => one[0]),
      ['*', ' ', '*'],
      'the files that are selected after one more was, with Ctrl',
    );
    equal(await page.locator('#cf-merge').isDisabled(), true, 'whether "Merge" is out of use for two files');
    await page.locator('#cf-files tr', { hasText: 'architecture-overview.md' }).click();
    equal(
      (await conflicts(page)).files.map(one => one[0]),
      ['*', ' ', ' '],
      'the files that are selected after a click',
    );
    /* "Accept Theirs" of the selected file, and "Accept Yours" of another */
    await page.click('#cf-theirs');
    await said(page)
      .filter({ hasText: `Resolved ${DOCUMENT} with theirs` })
      .waitFor();
    const documented = await text(clone, DOCUMENT);
    assert(
      documented.includes('A line of theirs.') &&
        !documented.includes('A line of yours.') &&
        !documented.includes('<<<<'),
      'A file that was accepted from their side is not as they have it.',
    );
    await conflicting(
      page,
      {
        words: 'Merging: 2 files in conflict',
        files: ['*release-notes.md | Modified | Modified', ' transform.sql | Modified | Modified'],
      },
      '"Conflicts" after a file was accepted from their side',
    );
    /* a file that comes into conflict while "Conflicts" is open is there with what each side did to it, as one is
       that git names a moment after the others when a merge stops (record of spec 101, section 6); nobody clicks */
    clone.git('checkout', '--merge', '--', DOCUMENT);
    await conflicting(
      page,
      {
        words: 'Merging: 3 files in conflict',
        files: [
          ' architecture-overview.md | Modified | Modified',
          '*release-notes.md | Modified | Modified',
          ' transform.sql | Modified | Modified',
        ],
      },
      '"Conflicts" after a file came into conflict while it was open',
    );
    await page.locator('#cf-files tr', { hasText: 'architecture-overview.md' }).click();
    await page.click('#cf-theirs');
    await conflicting(
      page,
      {
        words: 'Merging: 2 files in conflict',
        files: ['*release-notes.md | Modified | Modified', ' transform.sql | Modified | Modified'],
      },
      '"Conflicts" after that file was accepted from their side again',
    );
    await page.locator('#cf-files tr', { hasText: 'transform.sql' }).click();
    await page.click('#cf-yours');
    await said(page)
      .filter({ hasText: `Resolved ${SQL} with yours` })
      .waitFor();
    equal(clone.git('diff', 'HEAD', '--', SQL), '', 'what a file that was accepted from your side differs from yours');
    await conflicting(
      page,
      { words: 'Merging: 1 file in conflict', files: ['*release-notes.md | Modified | Modified'] },
      '"Conflicts" after a file was accepted from your side',
    );
    await conflicted(page, 1, 'the files in conflict the Problems part names after two were accepted');

    /* "Merge": yours on the left, the result in the middle, which starts as what both started from, theirs on the
       right */
    await page.click('#cf-merge');
    await page.locator('.dlg.cf').waitFor({ state: 'detached' });
    equal(await tabShown(page), 'Merge: release-notes.md', 'the tab of a file that is merged');
    const left = [
      '1 # Release notes',
      '2 ',
      '3 One of yours. [conflict]',
      '4 Two.',
      '5 Three.',
      '6 Four.',
      '7 Five.',
      '8 Six. [added]',
    ];
    const right = [
      '1 # Release notes',
      '2 ',
      '3 One of theirs. [conflict]',
      '4 Two.',
      '5 Three.',
      '-  [deleted]',
      '6 Five.',
    ];
    await merges(
      page,
      { count: '2 changes. 1 conflict.', yours: left, theirs: right, result: lines(...NOTES) },
      'the three panes of a file in conflict',
    );
    /* under Yours and under Theirs a scrollbar moves both sides across together */
    equal(
      await page
        .locator('#doc .merge .ac-bar')
        .evaluateAll(bars => bars.map(bar => `${bar.closest('.mg-pane').classList[1]}:${bar.dataset.across}`)),
      ['yours:merge', 'theirs:merge'],
      'the scrollbars that move the sides of a merge across',
    );
    /* what one side alone changed is taken without a question, and the conflict stays */
    await page.click('#mg-all');
    const done = (all, ...at) => all.map((line, index) => (at.includes(index) ? line.replace(']', ', done]') : line));
    await merges(
      page,
      {
        count: 'No changes. 1 conflict.',
        yours: done(left, 7),
        theirs: done(right, 5),
        result: lines('# Release notes', '', 'One.', 'Two.', 'Three.', 'Five.', 'Six.'),
      },
      'the three panes after the changes of one side alone were applied',
    );
    /* the conflict takes your side, and theirs is left out */
    await page.click('#mg-yours [data-c="0"] .mg-take');
    await merges(
      page,
      {
        count: 'No changes. 1 conflict.',
        yours: done(left, 2, 7),
        theirs: done(right, 5),
        result: lines('# Release notes', '', 'One of yours.', 'Two.', 'Three.', 'Five.', 'Six.'),
      },
      'the three panes after your side of the conflict was taken',
    );
    await page.click('#mg-theirs [data-c="0"] .mg-skip');
    await merges(
      page,
      {
        count: 'All changes have been processed.',
        yours: done(left, 2, 7),
        theirs: done(right, 2, 5),
        result: lines('# Release notes', '', 'One of yours.', 'Two.', 'Three.', 'Five.', 'Six.'),
      },
      'the three panes after their side of the conflict was left out',
    );
    const typed = lines('# Release notes', '', 'One of yours.', 'Two.', 'Three.', 'Five.', 'Six.', 'Typed here.');
    /* the result is typed in */
    await page.fill('#mg-text', typed);
    await merges(
      page,
      {
        count: 'All changes have been processed.',
        yours: done(left, 2, 7),
        theirs: done(right, 2, 5),
        result: typed,
      },
      'the three panes after a line was typed into the result',
    );
    assert((await text(clone, NOTE)).includes('<<<<<<<'), 'The file was written before "Apply".');

    /* "Apply" writes the result and marks the file as resolved: it is no error any more, and the merge can go on */
    await page.click('#mg-apply');
    await said(page).filter({ hasText: 'All conflicts are resolved.' }).waitFor();
    equal(await text(clone, NOTE), typed, 'the file after "Apply"');
    equal(clone.git('diff', '--name-only', '--diff-filter=U'), '', 'the files git has in conflict after "Apply"');
    assert((await tabShown(page)) !== 'Merge: release-notes.md', 'The tab of a merge stays after "Apply".');
    await conflicted(page, 0, 'the files in conflict the Problems part names after all were resolved');
    equal(await commit(page).locator('.cm-f .nm.vC').count(), 0, 'the files in conflict of the Commit part');
    equal(await commit(page).locator('#cm-conflicts').count(), 0, 'the line "Merge Conflicts" where nothing conflicts');
    equal(
      await gitMenu(page),
      ['Continue Merge', 'Abort Merge'],
      'the top of the menu "Git" in the middle of a merge whose conflicts are resolved',
    );
    /* the message that says so offers to continue */
    equal(await page.locator('body > .toast button').allTextContents(), ['Continue Merge'], 'what the message offers');
    await page.click('body > .toast button');
    await said(page).filter({ hasText: 'The merge is concluded.' }).waitFor();
    equal(clone.git('log', '-1', '--format=%P').trim().split(' ').length, 2, 'the parents of the commit of the merge');
    equal(status(clone), [], 'what is not committed after the merge was concluded');
    equal(await operation(page), [], 'what the title bar says the repository is in the middle of, after the merge');
    equal(await gitMenu(page), USUAL, 'the top of the menu "Git" after the merge was concluded');

    /* a merge in a terminal that stops at a conflict: the Commit part says so over its files, and the menu "Git"
       has what resolves, continues and aborts it; it is not continued while a file is in conflict */
    clone.git('checkout', '--quiet', '-b', 'features/more', 'HEAD~1');
    await add(clone, NOTE, 'More of theirs.\n');
    clone.git('commit', '--quiet', '-m', 'More of theirs', '--', NOTE);
    clone.git('checkout', '--quiet', 'main');
    await add(clone, NOTE, 'More of yours.\n');
    clone.git('commit', '--quiet', '-m', 'More of yours', '--', NOTE);
    let stopped = '';
    try {
      clone.git('merge', '--quiet', 'features/more');
    } catch (error) {
      stopped = String(error.stdout ?? error);
    }
    assert(stopped, 'The merge in a terminal did not stop at a conflict.');
    await commit(page).locator('.cm-f .nm.vC:text-is("release-notes.md")').waitFor();
    equal(await page.locator('.dlg.cf').count(), 0, 'whether "Conflicts" opens for what a terminal did');
    equal(
      await commit(page).locator('#cm-conflicts span').innerText(),
      'Merge Conflicts: 1 file',
      'what the Commit part says over its files',
    );
    /* a runner of the merge queue read the menu with "Resolve Conflicts" alone, the Commit part knowing of the file in
       conflict already: the menu is read once the title bar says the repository is in the middle of a merge */
    await page.locator('#w-branch .op', { hasText: 'Merging' }).waitFor();
    equal(
      await gitMenu(page),
      ['Resolve Conflicts', 'Continue Merge (off)', 'Abort Merge'],
      'the top of the menu "Git" in the middle of a merge with a file in conflict',
    );
    const one = { words: 'Merging: 1 file in conflict', files: ['*release-notes.md | Modified | Modified'] };
    await commit(page).locator('#cm-conflicts button').click();
    await conflicting(page, one, '"Conflicts" from the Commit part');
    await page.click('#cf-close');
    await page.locator('.dlg.cf').waitFor({ state: 'detached' });
    await file(page, 'release-notes.md').dblclick();
    await conflicting(page, one, '"Conflicts" from a double click on a file in conflict');
    await page.keyboard.press('Escape');
    await fromGitMenu(page, 'Resolve Conflicts');
    await conflicting(page, one, '"Conflicts" from the menu "Git"');
    /* "Merge": the arrows go to a change, which is marked in all three panes, and "Apply" asks first while a
       conflict waits */
    await page.locator('#cf-files tbody tr').dblclick();
    await page.locator('#doc .merge #mg-text').waitFor();
    equal(await viewsShown(page), ['resolve* Resolve conflicts 1'], 'the row of views of a merge');
    equal(await page.locator('#doc .merge .at').count(), 0, 'what is marked before a change was gone to');
    await page.click('#mg-next');
    equal(
      await page.locator('#doc .merge .mg-c.at').evaluateAll(all => all.map(one => one.dataset.c)),
      ['0', '0'],
      'the change that is marked on both sides after it was gone to',
    );
    assert((await page.locator('#mg-gutter .at').count()) > 0, 'The lines of the change are not marked in the result.');
    await page.click('#mg-apply');
    equal(await page.locator('.dlg h2').innerText(), 'Apply Changes', 'what "Apply" asks while a conflict waits');
    await page.click('.dlg [data-x]');
    assert((await text(clone, NOTE)).includes('<<<<<<<'), '"Apply" wrote the file before it was confirmed.');
    /* "Cancel": nothing is written */
    await page.click('#mg-all-left');
    await page.click('#mg-cancel');
    await confirm(page);
    assert((await tabShown(page)) !== 'Merge: release-notes.md', 'The tab of a merge stays after "Cancel".');
    assert((await text(clone, NOTE)).includes('<<<<<<<'), 'A merge that was cancelled wrote the file.');
    await conflicted(page, 1, 'the files in conflict the Problems part names after a cancelled merge');

    /* "Abort Merge" asks first, and gives the merge up: everything is as it was before it */
    await fromGitMenu(page, 'Abort Merge');
    await confirm(page);
    await said(page).filter({ hasText: 'The merge is aborted.' }).waitFor();
    equal(status(clone), [], 'what is not committed after the merge was aborted');
    equal(await operation(page), [], 'what the title bar says after the merge was aborted');
    equal(await gitMenu(page), USUAL, 'the top of the menu "Git" after the merge was aborted');
    await conflicted(page, 0, 'the files in conflict the Problems part names after the merge was aborted');
  } finally {
    await program.stop();
  }
});

/* ---- a terminal beside the IDE (FR-028, SC-008) ---- */
/* what became of a file as the two letters of `git status` say it, by the letter the IDE has for it */
const letter = xy => {
  if (xy === '??') {
    return 'U';
  }
  if (xy.includes('U') || xy === 'AA' || xy === 'DD') {
    return 'C';
  }
  if (xy.includes('A')) {
    return 'A';
  }
  if (xy.includes('M')) {
    return 'M';
  }
  throw new Error(`git status says ${xy} of a file, which this test does not read.`);
};
/* how far a branch is from the one it follows, as git says it between square brackets */
const far = words => ({
  ahead: Number(/ahead (\d+)/.exec(words ?? '')?.[1] ?? 0),
  behind: Number(/behind (\d+)/.exec(words ?? '')?.[1] ?? 0),
});
const byName = (one, other) => (one.name < other.name ? -1 : 1);
/* What git in a terminal says of a clone, as somebody reads it there. Of `git status`: the branch, how far it is from
   the branch it follows, the files that changed with what became of each, and whether a merge is under way. Of `git
   branch -vv`: every branch with whether it is checked out, the commit it is at and how far it is from the branch it
   follows. Of `git log`: the commits of every branch, the newest first, each by its hash and the first line of its
   message. `git status` is asked to write nothing: left to itself it brings the index up to date, which the program
   would take for a change of the repository and read its state again, so that the test's own look would be what
   makes the IDE show what it had missed. */
function terminal(clone) {
  const [first, ...changed] = clone
    .git('--no-optional-locks', 'status', '--short', '--branch', '--untracked-files=all')
    .split('\n')
    .filter(Boolean);
  const on = /^## (\S+?)(?:\.\.\.\S+)?(?: \[(.*)\])?$/.exec(first);
  if (!on) {
    throw new Error('git status says of the branch: ' + first);
  }
  const branches = clone
    .git('branch', '-vv')
    .split('\n')
    .filter(Boolean)
    .map(line => {
      const read = /^([* ]) (\S+) +([0-9a-f]+) (?:\[[^\]:]+(?:: ([^\]]*))?\] )?/.exec(line);
      if (!read) {
        throw new Error('git branch -vv says: ' + line);
      }
      return { name: read[2], current: read[1] === '*', at: read[3], ...far(read[4]) };
    });
  return {
    branch: on[1],
    ...far(on[2]),
    merging: /still merging|unmerged paths/.test(clone.git('--no-optional-locks', 'status')),
    files: changed.map(line => `${line.slice(3).split('/').at(-1)} ${letter(line.slice(0, 2))}`).sort(),
    branches: branches.sort(byName),
    log: told(clone, '--all', '--date-order', '-n', '100', '--format=%h %s'),
  };
}
/* What the IDE shows of the same. The title bar: the branch, what its two arrows count, and what the repository is in
   the middle of. The Commit part: its files, each with the letter of its colour. The Branches popup: the branches
   under "Local", each with its star and its arrows. The log: its commits, and on them the labels of the branches,
   which say where each branch is. */
async function inTheIde(page) {
  if (await page.locator('#cm-tab-commit').count()) {
    await page.click('#cm-tab-commit');
  }
  const count = async id => Number((await page.locator(id).textContent()).trim() || 0);
  const files = await commit(page)
    .locator('.cm-f .nm')
    .evaluateAll(names => names.map(one => `${one.textContent} ${one.className.replace(/.* v/, '')}`));
  await popup(page);
  const local = await page.locator('.menu.branches').evaluate(menu => {
    const found = [];
    const folders = [];
    let under = '';
    for (const one of menu.children) {
      if (one.matches('.mhead')) {
        under = one.textContent;
      }
      if (under !== 'Local' || !one.matches('.mi[data-k]')) {
        continue;
      }
      const name = one.querySelector(':scope > span:not(.lead):not(.mi-hint)').textContent;
      folders.length = (Number.parseInt(one.style.paddingLeft || '8', 10) - 8) / 16;
      if (one.matches('.br-folder')) {
        folders.push(name);
        continue;
      }
      const hint = one.querySelector(':scope > .mi-hint')?.textContent ?? '';
      found.push({
        name: [...folders, name].join('/'),
        current: !!one.querySelector(':scope > .lead path')?.getAttribute('d')?.startsWith('M2.500 8.500L6 12'),
        ahead: Number(/↑(\d+)/.exec(hint)?.[1] ?? 0),
        behind: Number(/↓(\d+)/.exec(hint)?.[1] ?? 0),
      });
    }
    return found;
  });
  await page.keyboard.press('Escape');
  const rows = await page.locator('#g-rows .g-row').evaluateAll(all =>
    all.map(one => ({
      at: one.dataset.h,
      subject: one.querySelector('.msg').textContent,
      labels: [...one.querySelectorAll('.lbl')].map(label => label.textContent),
    })),
  );
  return {
    branch: await page.locator('#w-branch > span:not(.op)').textContent(),
    ahead: await count('#w-push'),
    behind: await count('#w-pull'),
    merging: (await operation(page)).includes('Merging'),
    files: files.sort(),
    branches: local
      .map(({ name, current, ahead, behind }) => ({
        name,
        current,
        at: rows.find(row => row.labels.includes(current ? `HEAD → ${name}` : name))?.at,
        ahead,
        behind,
      }))
      .sort(byName),
    log: rows.map(row => `${row.at} ${row.subject}`),
  };
}
/* waits until the IDE shows what git in a terminal says, and fails with both where it does not in time */
async function agrees(page, clone, what) {
  const until = Date.now() + 2 * SOON;
  for (;;) {
    const [typed, shown] = [terminal(clone), await inTheIde(page)];
    if (JSON.stringify(shown) === JSON.stringify(typed)) {
      return typed;
    }
    if (Date.now() > until) {
      equal(shown, typed, `what the IDE shows ${what}, where git in a terminal says otherwise`);
    }
    await page.waitForTimeout(100);
  }
}
/* a program of its own with a repository of test/git/make.mjs open in the IDE, the Commit part and the log showing */
async function made(another, errors, make) {
  const program = await startProgram();
  const repository = await make(join(program.home, 'made'));
  const page = await newPage(await another(), errors);
  await inIde(page, program, repository.clone.folder);
  await part(page, 'commit');
  await page.locator('[data-panel="commit"] .cm-l').first().waitFor();
  await part(page, 'git');
  await page.locator('#g-rows .g-row').first().waitFor();
  return { program, page, ...repository };
}

await test('after each of twenty-one actions of the IDE, of seventeen kinds, git in a terminal says what the IDE shows, and a commit and a branch made in a terminal show in the IDE', async ({
  another,
  errors,
}) => {
  const { program, page, clone, remote, pushed } = await made(another, errors, makeWithRemote);
  try {
    /* an action of the IDE counts, by its kind, once git in a terminal agrees with what the IDE shows after it */
    const done = [];
    const after = async (kind, what) => {
      const both = await agrees(page, clone, 'after ' + what);
      done.push(kind);
      return both;
    };
    const toast = words => said(page).filter({ hasText: words }).waitFor();
    const branch = name => page.locator('#w-branch', { hasText: name }).waitFor();
    const edit = async (path, from, to) => clone.write(path, (await clone.text(path)).replace(from, to));
    const same = what => {
      equal(remote('rev-parse', 'main'), clone.git('rev-parse', 'main'), what);
    };
    const tip = () => clone.git('log', '-1', '--format=%s|%p').trim().split('|');
    await agrees(page, clone, 'of a clone as it is opened');

    /* 1, a commit: changes of two changelists and a file git does not track, all ticked */
    await edit(GUIDE, 'Two.', 'Two, with more.');
    await edit(PLAN, 'Two.', 'Two, as planned.');
    await clone.write('docs/faq.md', '# Questions\n');
    await file(page, 'plan.md').waitFor();
    await list(page, 'Changes').click({ button: 'right' });
    await menuItem(page, 'New Changelist').click();
    await page.fill('#cl-n', 'Later');
    await confirm(page);
    await list(page, 'Later').waitFor();
    await file(page, 'plan.md').click({ button: 'right' });
    await menuItem(page, 'Move to Another Changelist').click();
    await confirm(page);
    await list(page, 'Later').locator('small', { hasText: '1 file' }).waitFor();
    await agrees(page, clone, 'with changes in two changelists and a file git does not track');
    for (const name of ['guide.md', 'plan.md', 'faq.md']) {
      await file(page, name).locator('input').check();
    }
    await page.fill('#cm-msg', 'More in the guide and the plan, and questions');
    await page.click('#cm-go');
    await toast('Committed 3 files to main');
    await after('commit', 'a commit of two changelists and a new file');

    /* 2, an amended commit */
    await page.check('#cm-amend');
    await page.fill('#cm-msg', 'More in the guide and the plan, and the questions people ask');
    await page.click('#cm-go');
    await toast('Amended the last commit on main');
    equal(tip()[0], 'More in the guide and the plan, and the questions people ask', 'the amended commit');
    await after('amend', 'the last commit was amended');

    /* 3 and 4, the shelf: a change is set aside, and brought back */
    await edit(PLAN, 'Seven.', 'Seven, and then some.');
    await file(page, 'plan.md').click({ button: 'right' });
    await menuItem(page, 'Shelve Changes').click();
    await confirm(page);
    await toast('Shelved 1 file as');
    equal(status(clone), [], 'what git says with the change on the shelf');
    await after('shelve', 'a change was shelved');
    await page.click('#cm-tab-shelf');
    await commit(page).locator('.sf-s > span:not(.tw)').first().click();
    await page.click('#sf-unshelve');
    await page.click('#cm-tab-commit');
    await file(page, 'plan.md').waitFor();
    equal(status(clone), [`M  ${PLAN}`], 'what git says with the change back');
    await after('unshelve', 'the shelved change was brought back');

    /* 5, a rollback */
    await file(page, 'plan.md').locator('.nm').click();
    await page.click('#cm-rollback');
    await confirm(page);
    await toast('Rolled back local changes in');
    equal(status(clone), [], 'what git says after the rollback');
    await after('rollback', 'a change was rolled back');

    /* 6 and 7, a new branch from what the remote has, checked out, and a commit on it */
    await on(page, 'remote/origin/main', "New Branch from 'origin/main'");
    await page.fill('#nb-n', 'features/one');
    await confirm(page);
    await toast('Branch features/one was created');
    await branch('features/one');
    await after('new branch', 'a branch was made and checked out');
    await edit(NOTES, 'Three.', 'Three, of one.');
    await file(page, 'notes.md').locator('input').check();
    await page.fill('#cm-msg', 'A note of one');
    await page.click('#cm-go');
    await toast('Committed 1 file to features/one');
    await after('commit', 'a commit on the new branch');

    /* 8 and 9, a checkout, and a merge that makes a commit of its own */
    await on(page, 'local/main', 'Checkout');
    await toast('Checked out main');
    await branch('main');
    await after('checkout', 'a branch was checked out');
    await on(page, 'local/features/one', "Merge 'features/one' into 'main'");
    await toast('Merged features/one into main');
    equal(tip()[1].split(' ').length, 2, 'the parents of the merge commit');
    await after('merge', 'a branch was merged');

    /* 10 and 11, a branch is renamed, and deleted */
    await on(page, 'local/features/one', 'Rename');
    await page.fill('#rb-n', 'features/done');
    await confirm(page);
    await toast('Renamed features/one to features/done');
    await after('rename', 'a branch was renamed');
    await on(page, 'local/features/done', 'Delete');
    await toast('Deleted branch features/done');
    await after('delete', 'a branch was deleted');

    /* 12, a push */
    await page.click('#w-push');
    await page.locator('.dlg.wide').waitFor();
    await pushNow(page).click();
    await toast('Pushed 3 commits to origin/main');
    same('main on the remote after the push');
    await after('push', 'a push');

    /* 13, a fetch of what somebody else pushed meanwhile */
    await pushed('docs/first.md', '# First\n', 'A first page of theirs');
    await pushed('docs/second.md', '# Second\n', 'A second page of theirs');
    await page.click('#w-fetch');
    await toast('Fetched. origin/main has 2 commits to take in.');
    await after('fetch', 'a fetch');

    /* a commit made in a terminal shows in the IDE: in the log, and counted by the arrow of the push */
    await clone.committed(
      NOTES,
      (await clone.text(NOTES)).replace('Five.', 'Five, from a terminal.'),
      'A note from a terminal',
    );
    const typed = await agrees(page, clone, 'after a commit that was made in a terminal');
    equal(
      [typed.ahead, typed.behind, typed.log[0].replace(/^\S+ /, '')],
      [1, 2, 'A note from a terminal'],
      'what both say after a commit that was made in a terminal',
    );
    /* and so does a branch that is made there, which changes no file of the project, and is gone when it is deleted */
    clone.git('branch', 'features/typed', 'HEAD~1');
    const branched = await agrees(page, clone, 'after a branch that was made in a terminal');
    equal(
      branched.branches.map(one => one.name),
      ['features/typed', 'main'],
      'the branches both name after one was made in a terminal',
    );
    clone.git('branch', '--quiet', '-D', 'features/typed');
    await agrees(page, clone, 'after a branch was deleted in a terminal');

    /* 14, an update that merges */
    await page.click('#w-pull');
    await page.check('#up-merge');
    await confirm(page);
    await toast('2 files updated in 2 commits');
    await page.click('#g-tab-close');
    equal(tip()[1].split(' ').length, 2, 'the parents of the commit an update with a merge made');
    await after('update', 'an update that merged');

    /* 15, an update that rebases */
    await pushed('docs/third.md', '# Third\n', 'A third page of theirs');
    await page.click('#w-pull');
    await page.check('#up-rebase');
    await confirm(page);
    await toast('1 file updated in 1 commit');
    await page.click('#g-tab-close');
    equal(
      tip(),
      ['A note from a terminal', remote('rev-parse', '--short', 'main').trim()],
      'the commit a rebase put on top',
    );
    await after('update', 'an update that rebased');

    /* 16, a push that is rejected, takes in what the remote has and goes again */
    await pushed('docs/fourth.md', '# Fourth\n', 'A fourth page of theirs');
    await page.click('#w-push');
    await pushNow(page).click();
    await page.locator('.dlg h2', { hasText: 'Push Rejected' }).waitFor();
    await page.locator('.dlg .btn.oth').click();
    await toast('Pushed 1 commit to origin/main');
    await page.click('#g-tab-close');
    same('main on the remote after the push that was rejected first');
    await after('push', 'a push that was rejected and went again');

    /* 17, 18 and 19, from the log: a commit of another branch is cherry-picked, the commit that made is reverted, and
       the branch is reset to what the remote has */
    await fromCommit(page, 'A page on a branch of theirs', 'Cherry-Pick');
    await toast('Cherry-pick successful:');
    await after('cherry-pick', 'a cherry-pick');
    await fromCommit(page, 'A page on a branch of theirs', 'Revert Commit');
    await toast('Revert successful:');
    equal(tip()[0], 'Revert "A page on a branch of theirs"', 'the commit a revert made');
    await after('revert', 'a revert');
    await fromCommit(page, 'A note from a terminal', 'Reset Current Branch to Here');
    await page.check('#rs-hard');
    await confirm(page);
    await toast('Reset main to');
    same('main after it was reset to what the remote has');
    await after('reset', 'a hard reset');

    /* 20, a branch of the remote is checked out as a branch here, which follows it */
    await on(page, 'remote/origin/features/theirs', 'Checkout');
    await toast('Checked out features/theirs');
    await branch('features/theirs');
    await after('checkout', 'a branch of the remote was checked out');

    /* 21, that branch is rebased on main: from then on it has commits to push and a commit to take in */
    await on(page, 'local/main', "Rebase 'features/theirs' onto 'main'");
    await toast('Rebased features/theirs on main');
    const rebased = await after('rebase', 'a branch was rebased');
    const mine = Number(clone.git('rev-list', '--count', 'origin/features/theirs..HEAD').trim());
    assert(
      mine > 1,
      `The rebased branch has ${mine} commits the remote has not, where it has those of main and its own.`,
    );
    equal(
      rebased.branches.find(one => one.current),
      {
        name: 'features/theirs',
        current: true,
        at: clone.git('rev-parse', '--short', 'HEAD').trim(),
        ahead: mine,
        behind: 1,
      },
      'the branch both say is checked out after the rebase, and how far it is from the branch it follows',
    );

    equal(
      [done.length, new Set(done).size],
      [21, 17],
      'how many actions a terminal agreed after, and of how many kinds',
    );
  } finally {
    await program.stop();
  }
});

await test('in a repository whose branches conflict, git in a terminal says what the IDE shows while the merge is stopped, once its conflict is resolved in the three panes and once it is concluded', async ({
  another,
  errors,
}) => {
  const { program, page, clone } = await made(another, errors, makeConflicting);
  try {
    await agrees(page, clone, 'of a clone as it is opened');

    /* the merge stops: a file in conflict, a file that merged by itself and a new file */
    await on(page, 'local/features/theirs', "Merge 'features/theirs' into 'main'");
    await page.locator('.dlg.cf #cf-files tbody tr', { hasText: 'guide.md' }).waitFor();
    await page.click('#cf-close');
    const stopped = await agrees(page, clone, 'while a merge is stopped at a conflict');
    equal(
      [stopped.merging, stopped.files],
      [true, ['guide.md C', 'plan.md M', 'theirs.md A']],
      'what both say while the merge is stopped',
    );

    /* the conflict is resolved in the three panes: their side of it is taken, and yours is left out */
    await fromGitMenu(page, 'Resolve Conflicts');
    await page.click('#cf-merge');
    await page.locator('#doc .merge #mg-text').waitFor();
    await page.click('#mg-theirs [data-c="0"] .mg-take');
    await page.click('#mg-yours [data-c="0"] .mg-skip');
    await page.click('#mg-apply');
    await said(page).filter({ hasText: 'All conflicts are resolved.' }).waitFor();
    assert((await clone.text(GUIDE)).includes('One, as they have it.'), 'The guide is not as their side has it.');
    const resolved = await agrees(page, clone, 'once the conflict is resolved');
    equal(
      [resolved.merging, resolved.files],
      [true, ['guide.md M', 'plan.md M', 'theirs.md A']],
      'what both say once the conflict is resolved',
    );

    /* the merge is concluded */
    await fromGitMenu(page, 'Continue Merge');
    await said(page).filter({ hasText: 'The merge is concluded.' }).waitFor();
    const concluded = await agrees(page, clone, 'once the merge is concluded');
    equal(
      [concluded.merging, concluded.files, concluded.log[0].replace(/^\S+ /, '')],
      [false, [], "Merge branch 'features/theirs'"],
      'what both say once the merge is concluded',
    );
  } finally {
    await program.stop();
  }
});

await test('a file beside the items is added to .gitignore from the Explorer and removed from it again, and what git ignores shows as ignored, also when a terminal said so', async ({
  another,
  errors,
}) => {
  const SCRATCH = 'documentation/scratch.txt';
  const { program, page, clone } = await atlas(another, errors, async clone => {
    await mkdir(join(clone.folder, 'documentation', 'out'));
    await writeFile(join(clone.folder, SCRATCH), 'scratch\n');
    await writeFile(join(clone.folder, 'documentation', 'out', 'built.txt'), 'built\n');
    await writeFile(join(clone.folder, '.gitignore'), (await text(clone, '.gitignore')) + 'out/\n');
    clone.git('commit', '--quiet', '-m', 'What is built is ignored', '--', '.gitignore');
  });
  try {
    const kept = await text(clone, '.gitignore');
    const ignored = name => row(page, name).evaluate(one => one.classList.contains('ign'));
    /* waits until a row shows as ignored, or as not */
    const showsAs = async (name, so, what) => {
      const until = Date.now() + SOON;
      while ((await ignored(name)) !== so) {
        assert(Date.now() < until, `${what}, within ${SOON} ms`);
        await page.waitForTimeout(25);
      }
    };
    const fromGit = async (name, action) => {
      await row(page, name).click({ button: 'right' });
      await menuItem(page, 'Git').click();
      await menuItem(page, 'Git')
        .locator('.menu > .mi', { has: page.locator(`:scope > span:text-is("${action}")`) })
        .first()
        .click();
    };
    await part(page, 'explorer');
    await expand(page, 'Atlas Platform');
    await expand(page, 'Documentation');
    await row(page, 'Documentation').click({ button: 'right' });
    await menuItem(page, 'View As').click();
    await menuItem(page, 'View As')
      .locator('.menu > .mi', { has: page.locator(':scope > span:text-is("File System")') })
      .first()
      .click();
    await row(page, 'scratch.txt').waitFor();

    /* what git ignores as it was opened: the folder a line of .gitignore names, and what it holds */
    await showsAs('out', true, 'A folder git ignores shows as ignored');
    await expand(page, 'out');
    await showsAs('built.txt', true, 'A file in a folder git ignores shows as ignored');
    equal(await ignored('scratch.txt'), false, 'whether a file git does not track shows as ignored');
    assert(status(clone).includes(`?? ${SCRATCH}`), 'git in a terminal does not say that the file is not tracked.');

    /* "Add to .gitignore": one line for the file, and git in a terminal ignores it */
    await fromGit('scratch.txt', 'Add to .gitignore');
    await showsAs('scratch.txt', true, 'A file that was added to .gitignore shows as ignored');
    equal(await text(clone, '.gitignore'), kept + `/${SCRATCH}\n`, 'the .gitignore after "Add to .gitignore"');
    equal(clone.git('check-ignore', SCRATCH).trim(), SCRATCH, 'what git in a terminal ignores');
    equal(status(clone), [' M .gitignore'], 'what git in a terminal says changed');

    /* a line that names more than the file is not taken out from here, and the page says so */
    await fromGit('built.txt', 'Remove from .gitignore');
    await said(page).filter({ hasText: 'No line of .gitignore names documentation/out/built.txt alone.' }).waitFor();
    equal(await text(clone, '.gitignore'), kept + `/${SCRATCH}\n`, 'the .gitignore after what was refused');

    /* "Remove from .gitignore" takes the line out again */
    await fromGit('scratch.txt', 'Remove from .gitignore');
    await showsAs('scratch.txt', false, 'A file that was removed from .gitignore shows as not ignored');
    equal(await text(clone, '.gitignore'), kept, 'the .gitignore after "Remove from .gitignore"');
    equal(status(clone), [`?? ${SCRATCH}`], 'what git in a terminal says changed after both');

    /* a line somebody wrote in a terminal shows by itself */
    await writeFile(join(clone.folder, '.gitignore'), kept + 'scratch.*\n');
    await showsAs('scratch.txt', true, 'A file a line written in a terminal ignores shows as ignored');
  } finally {
    await program.stop();
  }
});

await test('"Add to VCS" on a file git does not track makes it a change of the active changelist, as git add in a terminal does, and "Delete" takes a new file off the disk', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    await writeFile(join(clone.folder, NOTE), '# Release notes\n');
    await shows(
      page,
      ['*Changes (0 files)', 'Unversioned Files (1 file)', '    [ ] release-notes.md U'],
      'the Commit part with a file git does not track',
      SOON,
      async () => (await shown(page)).filter(line => !/^ {2}\S/.test(line)),
    );
    /* its menu starts with "Add to VCS", and has no "Rollback": there is nothing of it to take back */
    await file(page, 'release-notes.md').click({ button: 'right' });
    equal(
      (await page.locator('body > .menu > .mi > span:nth-child(2)').allTextContents()).slice(0, 2),
      ['Add to VCS', 'Commit File'],
      'the first entries of the menu of a file git does not track',
    );
    await menuItem(page, 'Add to VCS').click();
    await said(page).filter({ hasText: 'Added 1 file to git' }).waitFor();
    await shows(
      page,
      ['*Changes (1 file)', '    [ ] release-notes.md A'],
      'the Commit part after "Add to VCS"',
      SOON,
      async () => (await shown(page)).filter(line => !/^ {2}\S/.test(line)),
    );
    equal(status(clone), [`A  ${NOTE}`], 'what git in a terminal says after "Add to VCS"');
    /* the file is a change like any other: its menu has "Rollback" and no "Add to VCS" */
    await file(page, 'release-notes.md').click({ button: 'right' });
    assert(!(await menuItem(page, 'Add to VCS').count()), 'A file that is added still offers "Add to VCS".');
    assert(await menuItem(page, 'Rollback').count(), 'A file that is added does not offer "Rollback".');
    /* a new file is deleted from disk by "Delete" of its menu, once that is confirmed: git forgets it first */
    await menuItem(page, 'Delete').click();
    equal(await page.locator('.dlg .cm-del li').allTextContents(), ['release-notes.md'], 'the files Delete names');
    await confirm(page);
    await said(page).filter({ hasText: 'Deleted release-notes.md' }).waitFor();
    equal(status(clone), [], 'what git in a terminal says after "Delete" of an added file');
    assert(
      !(await readFile(join(clone.folder, NOTE)).then(
        () => true,
        () => false,
      )),
      'The added file is still on disk after "Delete".',
    );
    /* so is a file git does not track; a file that is changed and was committed has no "Delete" */
    await writeFile(join(clone.folder, NOTE), '# Release notes\n');
    await writeFile(join(clone.folder, DOCUMENT), 'Changed.\n');
    await shows(
      page,
      [
        '*Changes (1 file)',
        '    [ ] architecture-overview.md M',
        'Unversioned Files (1 file)',
        '    [ ] release-notes.md U',
      ],
      'the Commit part with a changed file and one git does not track',
      SOON,
      async () => (await shown(page)).filter(line => !/^ {2}\S/.test(line)),
    );
    await file(page, 'architecture-overview.md').click({ button: 'right' });
    assert(!(await menuItem(page, 'Delete').count()), 'A file that was committed offers "Delete".');
    await page.keyboard.press('Escape');
    await file(page, 'release-notes.md').click({ button: 'right' });
    await menuItem(page, 'Delete').click();
    await confirm(page);
    await shows(
      page,
      ['*Changes (1 file)', '    [ ] architecture-overview.md M'],
      'the Commit part after "Delete" of a file git does not track',
      SOON,
      async () => (await shown(page)).filter(line => !/^ {2}\S/.test(line)),
    );
    equal(status(clone), [` M ${DOCUMENT}`], 'what git in a terminal says after "Delete" of a file it does not track');
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of the changes, the commit, the shelf, the update, the push, the branches and the log'));
