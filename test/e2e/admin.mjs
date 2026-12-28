/* The administration portal with its administrator signed in, in a browser on the program (spec 101, user story 4):
   node test/e2e/admin.mjs [name]. The data folder shows in the shell the IDE page is drawn by: the Explorer with its
   two views, a level as the table of what it holds and as the text of its .adp, the Properties, the Commit and the
   Git tool windows. A change is one of git until it is committed, by the administrator; Undo takes it back; what a
   user changes of its own shows as a change; and two windows see each other's change. Every password is made for
   this run and typed only into the program on this computer. */
import '../git-settings.mjs';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { expand, row } from './page.mjs';
import {
  ADMIN,
  adminOpen,
  assert,
  connection,
  equal,
  menuEntry,
  newPage,
  newPassword,
  onPage,
  runner,
  signIn,
  startProgram,
} from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);
/* how long a change may take to show, in milliseconds (SC-005) */
const SOON = 2000;
/* within how long a commit that was asked for is in the repository, also where git starts slowly */
const COMMITTED = 15_000;

const program = await startProgram();
const folder = join(program.data, 'data');
const git = (...args) => execFileSync('git', args, { cwd: folder, encoding: 'utf8' }).trim();
/* three users, each made at the user portal with the start code */
const people = ['Dana Fox', 'Lee Park', 'Sam Rivers'].map(name => ({
  name,
  email: name.split(' ')[0].toLowerCase() + '@example.test',
  password: newPassword(),
}));
for (const person of people) {
  const made = await connection(program);
  const signed = await made.wire.call(made.Identity.method.createAccount, {
    ...person,
    startCode: program.startCode,
  });
  person.session = signed.session;
  made.wire.close();
}

/* a window of the administration portal with the administrator signed in and "Users" open in the Explorer */
async function signedIn(another, errors) {
  const page = await newPage(await another(), errors);
  await page.goto(program.admin);
  await onPage(page, 'admin');
  await page.fill('#lg-email', ADMIN.name);
  await page.fill('#lg-pw', ADMIN.password);
  await page.click('#loginForm [type=submit]');
  equal(await adminOpen(page), folder, 'the data folder the shell says it shows');
  await expand(page, 'Administration');
  await expand(page, 'Users');
  await row(page, people[0].name).waitFor();
  return page;
}
/* the names of the rows of the Explorer, in their order */
const rows = page => page.locator('#tree .row .nm').allTextContents();
/* the Commit tool window, and the files it lists, each with the colour of its state */
const commit = page => page.locator('[data-panel="commit"]');
const changed = page =>
  commit(page)
    .locator('.cm-f .nm')
    .evaluateAll(names => names.map(name => `${name.textContent} ${name.className.replace(/.* v/, '')}`));
/* waits until what is read is what is expected */
async function becomes(read, expected, what, within = SOON) {
  const until = Date.now() + within;
  for (;;) {
    const now = await read();
    if (JSON.stringify(now) === JSON.stringify(expected)) {
      return;
    }
    if (Date.now() > until) {
      equal(now, expected, `${what}, within ${within} ms`);
    }
    await new Promise(next => setTimeout(next, 25));
  }
}
/* puts the Commit tool window under the Explorer, so that both show at once */
/* The Commit window, at the left bottom. Where the window of an earlier test was left is kept for the administrator, and
   once it is read the place the window is at is no place to move it to: the entry is disabled and the menu stays. */
const showCommit = async page => {
  await page.locator('.stripe [data-tw="commit"]').click({ button: 'right' });
  const entry = page.locator('body > .menu > .mi', { has: page.locator(':scope > span:text-is("Left Bottom")') });
  if (await entry.evaluate(item => item.classList.contains('dis'))) {
    await page.keyboard.press('Escape');
    await page.locator('body > .menu').waitFor({ state: 'detached' });
    if (!(await commit(page).isVisible())) {
      await page.locator('.stripe [data-tw="commit"]').click();
    }
  } else {
    await entry.click();
  }
  await commit(page).waitFor();
};
/* the name of what is selected, typed into the Properties */
/* an entry of the menu of an item in the Explorer */
const fromMenu = async (page, name, entry) => {
  if (name === 'Users' && entry === 'New User') {
    await row(page, 'Users').click({ button: 'right' });
  } else {
    await row(page, name).click({ button: 'right' });
  }
  await page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${entry}")`) }).click();
};
/* waits for what the page says in passing */
const said = (page, words) =>
  page
    .locator('body > .toast span, [data-panel="problems"] .prb > button > span', { hasText: words })
    .first()
    .waitFor({ state: 'attached' });
const rename = async (page, name) => {
  await page.fill('#p-name', name);
  await page.locator('#p-name').blur();
};

await test('the data folder shows in the layout of the IDE page, without the Agent and without a canvas', async ({
  another,
  errors,
}) => {
  const page = await signedIn(another, errors);
  equal(
    await page.locator('.stripe [data-tw]').evaluateAll(buttons => buttons.map(button => button.title)),
    ['Explorer', 'Commit', 'Git', 'Toolbox', 'Problems', 'Properties'],
    'the tool windows',
  );
  equal(
    await page.locator('#menus [data-m]').allTextContents(),
    ['File', 'Edit', 'View', 'Navigate', 'Users', 'Git', 'Window', 'Help'],
    'the menus',
  );
  /* the logical view: the users under "Users", by their names */
  equal(await rows(page), ['Administration', 'Users', ...people.map(person => person.name)], 'the Explorer');

  /* a level opens as the table of what it holds, and shows as the text of its .adp too; it has no canvas */
  await row(page, 'Users').click();
  equal(
    await page.locator('#dm [data-dm]').evaluateAll(buttons => buttons.map(button => button.dataset.dm)),
    ['text', 'table'],
    'the ways "Users" shows in',
  );
  await becomes(
    () => page.locator('#doc tbody tr td:first-child').allTextContents(),
    people.map(person => person.name),
    'the table of "Users"',
  );
  /* a user's .adp as Text: what the file holds, and nothing that authenticates */
  await row(page, people[0].name).click();
  await page.locator('#dm [data-dm="text"]').click();
  const file = git('ls-files', '--others', '--cached', 'users')
    .split('\n')
    .find(path => /dana[^/]*\/\.adp$/.test(path));
  const text = await readFile(join(folder, file), 'utf8');
  await becomes(async () => (await page.locator('#doc').innerText()).trim(), text.trim(), 'the text of a user');
  assert(text.includes(`name: "${people[0].name}"`), 'The .adp of a user does not name it.');
  assert(!/hash|salt|session|password/i.test(text), 'The .adp of a user holds what authenticates.');

  /* the file system view: the folders and files of the data folder as they are on the disk */
  await row(page, 'Administration').click();
  await page.selectOption('#p-mode', 'files');
  await row(page, 'users').waitFor();
  await expand(page, 'users');
  await row(page, file.split('/')[1]).waitFor();
  equal((await rows(page)).slice(0, 2), ['Administration', 'users'], 'the Explorer as the file system');
  await page.selectOption('#p-mode', 'logical');
  await row(page, 'Users').waitFor();
});

await test('"Users" is a table of every user with what is known of it, searched beside the breadcrumbs', async ({
  another,
  errors,
}) => {
  const page = await signedIn(another, errors);
  await row(page, 'Users').click();
  const cells = () =>
    page
      .locator('#doc tbody tr')
      .evaluateAll(lines => lines.map(line => [...line.querySelectorAll('td')].map(cell => cell.textContent.trim())));
  /* the table's own code is loaded when it is first opened, so the columns are waited for */
  await becomes(
    () => page.locator('#doc thead th').allTextContents(),
    ['Name', 'Email', 'State', 'Made', 'Last sign-in', 'Workspaces', 'Repositories'],
    'the columns',
  );
  /* each made an account, which signed it in; each has the workspace every user starts with */
  await becomes(
    async () =>
      (await cells()).map(([name, email, state, , seen, workspaces, repositories]) => [
        name,
        email,
        state,
        seen !== 'Never',
        workspaces,
        repositories,
      ]),
    people.map(person => [person.name, person.email, 'Active', true, '1', '0']),
    'the rows',
  );
  /* the administrator is no user, and is in no row */
  assert(!(await page.locator('#doc tbody').innerText()).includes(ADMIN.name), 'The administrator is a row.');

  /* the field beside the breadcrumbs keeps the rows that hold what is typed, in a name or an email */
  await page.fill('#crumb-side input', 'LEE@');
  await becomes(async () => (await cells()).map(cell => cell[0]), ['Lee Park'], 'the rows that hold "LEE@"');
  await page.fill('#crumb-side input', 'nobody of that name');
  await becomes(() => page.locator('#doc .au-none').innerText(), 'No user holds what is searched for.', 'no row');
  await page.fill('#crumb-side input', '');

  /* a row that is clicked is selected: the Properties show the user, and the table stays */
  await page.locator('#doc tbody tr', { hasText: 'Sam Rivers' }).click();
  await becomes(() => page.inputValue('#p-name'), 'Sam Rivers', 'the user the Properties show');
  equal(await page.locator('#doc tbody tr.on td:first-child').innerText(), 'Sam Rivers', 'the row that is marked');
  equal(await page.locator('#tabs .tab.on, #tabs .on').first().innerText(), 'Users', 'the document that shows');
});

await test('the administrator adds, locks out, unlocks and deletes a user, and sets a password, from the menus', async ({
  another,
  errors,
}) => {
  const page = await signedIn(another, errors);
  const lee = people[1];
  /* Lee is signed in at the user portal, in a browser of its own */
  const theirs = await newPage(await another(), errors);
  await theirs.goto(program.url + 'login/');
  await onPage(theirs, 'login');
  await signIn(theirs, lee);
  await onPage(theirs, 'projects');

  /* locked out from the menu of the user in the Explorer: the window of the user is at the sign-in within two
     seconds, before anything is committed, and a sign-in is refused with the words of the lock-out */
  const commits = Number(git('rev-list', '--count', 'HEAD'));
  await fromMenu(page, lee.name, 'Lock Out');
  await said(page, `${lee.name} is locked out`);
  await theirs.waitForURL(/\/login\//, { timeout: SOON });
  equal(Number(git('rev-list', '--count', 'HEAD')), commits, 'the commits after a lock-out');
  await onPage(theirs, 'login');
  await signIn(theirs, lee);
  await theirs.waitForSelector('#lg-err.bad:not([hidden])');
  equal(
    await theirs.textContent('#lg-err'),
    'This account is locked out. The administrator of this portal can let it in again.',
    'what a sign-in of a user that is locked out is refused with',
  );
  await row(page, 'Users').click();
  await becomes(
    () => page.locator('#doc tbody tr', { hasText: lee.name }).locator('td').nth(2).innerText(),
    'Locked out',
    'the state of the user in the table',
  );
  /* unlocked from the menu "Users" of the title bar, for the user that is selected */
  await row(page, lee.name).click();
  await menuEntry(page, 'Users', 'Unlock');
  await said(page, `${lee.name} can sign in again`);
  await signIn(theirs, lee);
  await onPage(theirs, 'projects');

  /* a user opens as a form of what is known of it, and the Properties change its state and its email at once */
  await row(page, lee.name).click();
  await page.locator('#dm [data-dm="form"]').click();
  equal(
    await page.locator('#dm [data-dm]').evaluateAll(buttons => buttons.map(button => button.dataset.dm)),
    ['text', 'table', 'form'],
    'the ways a user shows in',
  );
  await becomes(
    async () => [
      await page.innerText('#au-name'),
      await page.innerText('#au-email'),
      await page.innerText('#au-state'),
    ],
    [lee.name, lee.email, 'Active'],
    'the form of a user',
  );
  /* the window of the administrator is told of a sign-in, which changes no file */
  await becomes(() => page.innerText('#au-open'), '1', 'the open sign-ins of a user that is signed in once');
  await page.selectOption('[data-panel="properties"] [data-f="State"]', 'Locked out');
  await said(page, `${lee.name} is locked out`);
  await becomes(() => page.innerText('#au-state'), 'Locked out', 'the state in the form');
  await page.selectOption('[data-panel="properties"] [data-f="State"]', 'Active');
  await said(page, `${lee.name} can sign in again`);
  lee.email = 'lee.park@example.test';
  await page.fill('[data-panel="properties"] [data-f="Email"]', lee.email);
  await page.locator('[data-panel="properties"] [data-f="Email"]').blur();
  await becomes(() => page.innerText('#au-email'), lee.email, 'the email in the form');
  await theirs.goto(program.url + 'login/');
  await onPage(theirs, 'login');
  await signIn(theirs, lee);
  await onPage(theirs, 'projects');

  /* a new user, who signs in at the user portal with what the administrator typed */
  const eli = { name: 'Eli Roth', email: 'eli@example.test', password: newPassword() };
  await menuEntry(page, 'Users', 'New User');
  await page.fill('#nu-name', eli.name);
  await page.fill('#nu-email', eli.email);
  await page.fill('#nu-pw', eli.password);
  await page.click('.dlg .btn.pri');
  await said(page, `Added ${eli.name}`);
  await row(page, eli.name).waitFor();
  const signs = async person => {
    const wire = await connection(program);
    const signed = await wire.wire
      .call(wire.Identity.method.signIn, { email: person.email, password: person.password })
      .then(
        () => true,
        error => error.message,
      );
    wire.wire.close();
    return signed;
  };
  equal(await signs(eli), true, 'the sign-in of the new user');
  /* an email another user has is refused in words, and nobody is added */
  await fromMenu(page, 'Users', 'New User');
  await page.fill('#nu-name', 'Eli the second');
  await page.fill('#nu-email', eli.email.toUpperCase());
  await page.fill('#nu-pw', newPassword());
  await page.click('.dlg .btn.pri');
  await said(page, `A user has the email ${eli.email.toUpperCase()} already.`);
  assert(!(await rows(page)).includes('Eli the second'), 'A user with an email that is taken was added.');

  /* a password set by the administrator: the old one is refused, the new one signs in */
  const old = eli.password;
  eli.password = newPassword();
  await fromMenu(page, eli.name, 'Set Password');
  await page.fill('#sp-pw', eli.password);
  await page.click('.dlg .btn.pri');
  await said(page, `${eli.name} has a new password`);
  equal(await signs({ ...eli, password: old }), 'The email or the password is not right.', 'the old password');
  equal(await signs(eli), true, 'the new password');
  await fromMenu(page, eli.name, 'End Sign-ins');
  /* the sign-in before the new password ended with it: the one after it is the one there is */
  await said(page, `Ended 1 sign-in of ${eli.name}`);

  /* deleted with its data kept: it says what the user has, the user is under "Without a user", and signs in no more */
  const folderOf = name => join(folder, 'users', name.toLowerCase().replaceAll(' ', '-'));
  await fromMenu(page, eli.name, 'Delete');
  equal(
    await page.innerText('#du-who'),
    `${eli.name} (${eli.email}) has 1 workspace and 0 repositories. The user can no longer sign in.`,
    'what the dialog says of the user',
  );
  assert(!(await page.isChecked('#du-data')), 'The data of a user is deleted unless asked otherwise.');
  await page.click('.dlg .btn.pri');
  await said(page, `Deleted ${eli.name}; its data is kept`);
  await row(page, 'Without a user').waitFor();
  await expand(page, 'Without a user');
  await row(page, eli.name).waitFor();
  assert(!existsSync(folderOf(eli.name)), 'The folder of a user that was deleted is still among the users.');
  assert(existsSync(join(folder, 'former', 'eli-roth')), 'The data of a user that was deleted and kept is gone.');
  equal(await signs(eli), 'This account is no user of this portal any more.', 'the sign-in of a deleted user');

  /* deleted with its data: the dialog says that it cannot be brought back, and the folder is gone from the disk */
  const kim = { name: 'Kim Tran' };
  await menuEntry(page, 'Users', 'New User');
  await page.fill('#nu-name', kim.name);
  await page.fill('#nu-email', 'kim@example.test');
  await page.fill('#nu-pw', newPassword());
  await page.click('.dlg .btn.pri');
  await said(page, `Added ${kim.name}`);
  assert(existsSync(folderOf(kim.name)), 'A new user has no folder.');
  await fromMenu(page, kim.name, 'Delete');
  await page.check('#du-data');
  equal(
    await page.innerText('#du-says'),
    'The workspaces and repositories are deleted from the disk. They cannot be brought back.',
    'what the dialog says once the data goes too',
  );
  await page.click('.dlg .btn.pri');
  await said(page, `Deleted ${kim.name} and its data`);
  await becomes(() => existsSync(folderOf(kim.name)), false, 'the folder of the user on the disk');
  assert(!existsSync(join(folder, 'former', 'kim-tran')), 'The data of a user that was deleted with it is kept.');
  await becomes(async () => (await rows(page)).includes(kim.name), false, 'the user in the Explorer');
});

await test('a name changed in the Properties is a change until the administrator commits it, and Undo takes it back', async ({
  another,
  errors,
}) => {
  const page = await signedIn(another, errors);
  const second = await signedIn(another, errors);
  /* the Commit tool window beside the Explorer; the folders of the three users are new to git */
  await showCommit(page);
  const before = Number(git('rev-list', '--count', 'HEAD'));

  await row(page, 'Sam Rivers').click();
  await rename(page, 'Sam Rivers-Hale');
  await row(page, 'Sam Rivers-Hale').waitFor();
  /* it shows in the Commit tool window within two seconds, and in the other window */
  await becomes(async () => (await changed(page)).some(line => line.startsWith('.adp ')), true, 'the change in Commit');
  await row(second, 'Sam Rivers-Hale').waitFor({ timeout: SOON });
  equal(Number(git('rev-list', '--count', 'HEAD')), before, 'the commits before anybody committed');

  /* Undo takes it back, on the disk and in both windows */
  await menuEntry(page, 'Edit', 'Undo');
  await row(page, 'Sam Rivers').waitFor();
  await row(second, 'Sam Rivers').waitFor({ timeout: SOON });
  assert(!(await rows(page)).includes('Sam Rivers-Hale'), 'The name that was taken back still shows.');

  /* changed again and committed with a message: the commit is the administrator's */
  await row(page, 'Sam Rivers').click();
  await rename(page, 'Sam Rivers-Hale');
  await row(page, 'Sam Rivers-Hale').waitFor();
  await page.keyboard.press('Control+k');
  await page.locator('#cm-msg').waitFor();
  for (const box of await commit(page).locator('.cm-f input').all()) {
    await box.setChecked(true);
  }
  await page.fill('#cm-msg', 'Sam has a new name');
  await page.click('#cm-go');
  /* the commit is git's work, a few starts of git one after the other: it is waited for, and held to no two seconds */
  await becomes(
    () => Number(git('rev-list', '--count', 'HEAD')),
    before + 1,
    'the commits after the commit',
    COMMITTED,
  );
  equal(git('log', '-1', '--format=%an|%s'), `${ADMIN.name}|Sam has a new name`, 'the commit as git reads it');
  /* git moves the branch before it writes its index of what is committed: what is left is read once the commit is
     done, when the Commit tool window says so, and not in between */
  await becomes(() => changed(page), [], 'the Commit tool window after the commit');
  equal(git('status', '--porcelain'), '', 'what is left to commit');

  /* the other window names what it changes, and this one sees it */
  await row(second, 'Lee Park').click();
  await rename(second, 'Lee Park-Jones');
  await row(page, 'Lee Park-Jones').waitFor({ timeout: SOON });
  await becomes(async () => (await changed(page)).length > 0, true, 'the change of the other window in Commit');

  /* what a user changes of its own at the user portal is a change here */
  const filesBefore = git('status', '--porcelain').split('\n').filter(Boolean).length;
  const dana = await connection(program, people[0].session);
  await dana.wire.call(dana.Identity.method.setSettings, { settings: { theme: 'light' } });
  dana.wire.close();
  await becomes(
    () => git('status', '--porcelain').split('\n').filter(Boolean).length,
    filesBefore + 1,
    'the files git says changed after a user changed a setting',
  );
  await becomes(async () => (await changed(page)).length, filesBefore + 1, 'the files the Commit tool window lists');
  /* and the form of the user says the setting */
  await row(page, people[0].name).click();
  /* the window shows a user in the way it was last shown in, which an earlier test left as Text */
  await page.locator('#dm [data-dm="form"]').click();
  await becomes(
    () => page.locator('#doc .fl', { hasText: 'theme' }).locator('.au-fact').innerText(),
    'light',
    'the setting in the form of the user',
  );
});

await test('a workspace is the table of its repositories, a repository a form of its git details, each with its size', async ({
  another,
  errors,
}) => {
  /* Dana has two workspaces and three repositories; one has a commit and a remote whose address holds a token */
  const dana = people[0];
  const mine = await connection(program, dana.session);
  const create = async (name, workspaceId = '') =>
    (
      await mine.wire.call(mine.Projects.method.create, {
        name,
        sizeId: 'web',
        optionIds: [],
        recipeIds: ['docs'],
        workspaceId,
      })
    ).project.repository;
  const shop = await create('Web Shop');
  await create('Field Notes');
  const research = (await mine.wire.call(mine.Projects.method.createWorkspace, { name: 'Research' })).workspaces.find(
    workspace => workspace.name === 'Research',
  );
  const lab = await create('Lab', research.id);
  mine.wire.close();
  const inShop = (...args) => execFileSync('git', args, { cwd: shop, encoding: 'utf8' }).trim();
  const token = 'tkn-' + newPassword();
  inShop('remote', 'add', 'origin', `https://dana:${token}@example.test/shop.git`);
  inShop('add', '-A');
  inShop('-c', 'user.name=Dana Fox', '-c', 'user.email=dana@example.test', 'commit', '-m', 'The shop');

  const page = await signedIn(another, errors);
  await showCommit(page);
  await expand(page, dana.name);
  await row(page, 'Research').waitFor();
  const status = () => git('status', '--porcelain');
  const before = status();

  /* a workspace: its repositories, what is checked out in each, and its last commit */
  await row(page, 'Default').click();
  const line = name => page.locator('#doc tbody tr', { hasText: name });
  const cell = (name, at) => line(name).locator('td').nth(at).innerText();
  await becomes(
    () => page.locator('#doc tbody tr td:first-child').allInnerTexts(),
    ['web-shop', 'field-notes'],
    'the repositories of the workspace',
  );
  await becomes(
    async () => (await cell('web-shop', 2)).startsWith('The shop · Dana Fox, '),
    true,
    'the last commit, with who made it and when',
  );
  await becomes(() => cell('field-notes', 2), 'No commit yet', 'a repository without a commit');
  equal(await cell('web-shop', 3), 'Not calculated', 'a size nobody asked for');
  /* its size is counted when it is asked for, in the row; it shows with its files, and is no change of git */
  await line('web-shop').locator('[data-count]').click();
  await becomes(
    async () => /^[\d.]+ (bytes|KB|MB) in [\d,]+ files?$/.test(await cell('web-shop', 3)),
    true,
    'the size',
  );
  await line('web-shop').click();
  await becomes(
    async () => /Counted/.test(await page.locator('[data-panel="properties"] .pb').innerText()),
    true,
    'when it was counted, in the Properties',
  );
  /* the workspace is counted from the menu of its item, with everything in it */
  await fromMenu(page, 'Default', 'Calculate Size');
  await row(page, 'Default').click();
  await becomes(
    async () =>
      /Size\s+[\d.]+ (bytes|KB|MB) in [\d,]+ files/.test(
        await page.locator('[data-panel="properties"] .pb').innerText(),
      ),
    true,
    'the size of the workspace in the Properties',
  );
  equal(status(), before, 'what git says changed after sizes were counted');

  /* a repository: what git says of it, with the address of its remote without what signs in */
  await expand(page, 'Default');
  await row(page, 'web-shop').click();
  await becomes(() => page.innerText('#ar-subject'), 'The shop', 'the last commit of the repository');
  equal(await page.innerText('#ar-author'), 'Dana Fox', 'who made it');
  equal(await page.innerText('#ar-changed'), '0', 'its changed files');
  const form = await page.locator('#doc').innerText();
  assert(form.includes('example.test/shop.git'), 'The address of the remote does not show: ' + form);
  assert(!form.includes(token), 'The token of the address of a remote shows.');
  assert(/[\d.]+ (bytes|KB|MB) in [\d,]+ files/.test(await page.innerText('#ar-size')), 'The size is not in the form.');
  /* nothing of what the repository holds is an element of the Explorer */
  assert(!(await row(page, 'web-shop').locator('.tw svg').count()), 'A repository opens into what it holds.');

  /* a repository is deleted for good, asked once more with what goes */
  assert(existsSync(lab), 'A repository has no folder.');
  await expand(page, 'Research');
  await fromMenu(page, 'lab', 'Delete');
  equal(
    await page.innerText('#dd-goes'),
    `The repository lab of ${dana.name}, with everything in its folder.`,
    'what goes with a repository',
  );
  assert(/cannot be brought back/.test(await page.innerText('#dd-says')), 'It does not say that it cannot be undone.');
  await page.click('.dlg .btn.pri');
  await said(page, 'Deleted lab');
  await becomes(() => existsSync(lab), false, 'the folder of the repository');
  await becomes(async () => (await rows(page)).includes('lab'), false, 'the repository in the Explorer');
  /* and so is a workspace */
  await fromMenu(page, 'Research', 'Delete');
  equal(
    await page.innerText('#dd-goes'),
    `The workspace Research of ${dana.name}, with 0 repositories and everything in them.`,
    'what goes with a workspace',
  );
  await page.click('.dlg .btn.pri');
  await said(page, 'Deleted Research');
  await becomes(async () => (await rows(page)).includes('Research'), false, 'the workspace in the Explorer');
  assert(existsSync(shop), 'A repository of another workspace went with it.');
});

await browser.close();
await program.stop();
process.exit(done('tests of the administration portal'));
