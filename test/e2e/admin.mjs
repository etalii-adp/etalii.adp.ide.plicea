/* The administration portal with its administrator signed in, in a browser on the program (spec 101, user story 4):
   node test/e2e/admin.mjs [name]. The data folder shows in the shell the IDE page is drawn by: the Explorer with its
   two views, a level as the table of what it holds and as the text of its .adp, the Properties, the Commit and the
   Git tool windows. A change is one of git until it is committed, by the administrator; Undo takes it back; what a
   user changes of its own shows as a change; and two windows see each other's change. Every password is made for
   this run and typed only into the program on this computer. */
import '../git-settings.mjs';
import { execFileSync } from 'node:child_process';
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
  startProgram,
} from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);
/* how long a change may take to show, in milliseconds (SC-005) */
const SOON = 2000;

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
    if (JSON.stringify(now) === JSON.stringify(expected)) return;
    if (Date.now() > until) equal(now, expected, `${what}, within ${within} ms`);
    await new Promise(next => setTimeout(next, 25));
  }
}
/* puts the Commit tool window under the Explorer, so that both show at once */
const showCommit = async page => {
  await page.locator('.stripe [data-tw="commit"]').click({ button: 'right' });
  await page.locator('body > .menu > .mi', { has: page.locator(':scope > span:text-is("Left Bottom")') }).click();
  await commit(page).waitFor();
};
/* the name of what is selected, typed into the Properties */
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
    ['File', 'Edit', 'View', 'Navigate', 'Git', 'Window', 'Help'],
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
  equal(
    await page.locator('#doc tbody tr td:first-child').allTextContents(),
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
  equal(
    await page.locator('#doc thead th').allTextContents(),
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
  await becomes(async () => (await changed(page)).some(line => /^\.adp /.test(line)), true, 'the change in Commit');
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
  for (const box of await commit(page).locator('.cm-f input').all()) await box.setChecked(true);
  await page.fill('#cm-msg', 'Sam has a new name');
  await page.click('#cm-go');
  await becomes(() => Number(git('rev-list', '--count', 'HEAD')), before + 1, 'the commits after the commit');
  equal(git('log', '-1', '--format=%an|%s'), `${ADMIN.name}|Sam has a new name`, 'the commit as git reads it');
  equal(git('status', '--porcelain'), '', 'what is left to commit');
  await becomes(() => changed(page), [], 'the Commit tool window after the commit');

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
});

await browser.close();
await program.stop();
process.exit(done('tests of the administration portal'));
