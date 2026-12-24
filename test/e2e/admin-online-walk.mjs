/* The administration portal in the online version (spec 101, FR-050; T053): `admin/` of the built pages opens on the example
   data folder with no set-up and no sign-in, on the storage in the page, and what the administrator does there works
   on that data: the two views of the Explorer, a lock-out, a new user, a size and a commit. Nothing is kept: the page
   loaded again shows the example as it was. */
import { expand, row } from './page.mjs';

const SOON = 2000;
const equal = (actual, expected, what) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${what}: ${JSON.stringify(actual)} where ${JSON.stringify(expected)} was expected`);
  }
};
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
const rows = page => page.locator('#tree .row .nm').allTextContents();
const commit = page => page.locator('[data-panel="commit"]');
const entry = (page, name) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) });
const fromMenu = async (page, name, what) => {
  await row(page, name).click({ button: 'right' });
  await entry(page, what).click();
};
const said = (page, words) =>
  page
    .locator('body > .toast span, [data-panel="problems"] .prb > button > span', { hasText: words })
    .first()
    .waitFor({ state: 'attached' });
const cells = page =>
  page
    .locator('#doc tbody tr')
    .evaluateAll(lines => lines.map(line => [...line.querySelectorAll('td')].map(cell => cell.textContent.trim())));

export const USERS = ['Sam Rivera', 'Priya Nair', 'Jonas Weber', 'Mei Tanaka', 'Lena Okafor'];

/* opens the administration portal of the online version: the shell, with the data folder of the example */
export async function openAdmin(page, site) {
  await page.goto(site + 'admin/');
  await page.waitForFunction(() => document.documentElement.classList.contains('drawn'));
  await page.locator('#w-proj[title]').waitFor();
  return page.locator('#w-proj').getAttribute('title');
}

/* Walks the administration portal of the online version: its data folder, users and settings. */
export async function adminOnline(page, site) {
  /* no set-up and no sign-in: the page opens on the data folder, with "Users" as its document */
  /* the program in the page keeps the data folder among the online version's own settings, which Start Over clears */
  equal(await openAdmin(page, site), '/settings/admin-data', 'the data folder the shell says it shows');
  equal(await page.locator('#ad-step form').count(), 0, 'the forms of a set-up or a sign-in');
  equal(
    await page.locator('#menus [data-m]').allTextContents(),
    ['File', 'Edit', 'View', 'Navigate', 'Users', 'Git', 'Window', 'Help'],
    'the menus',
  );
  equal(await rows(page), ['Administration', 'Users', ...USERS], 'the Explorer');
  await becomes(
    async () => (await cells(page)).map(([name, email, state]) => [name, email, state]),
    USERS.map(name => [
      name,
      name.toLowerCase().replace(' ', '.') + '@example.com',
      /* the example's users have no password in the online version: none has an account to sign in with */
      name === 'Mei Tanaka' ? 'Locked out' : 'No password',
    ]),
    'the table of the users',
  );
  /* none of the example's users signed in to the online version */
  equal(
    (await cells(page)).map(line => line[4] === 'Never').filter(Boolean).length,
    USERS.length,
    'users that never signed in',
  );

  /* the two views of the Explorer: the logical one, and the folders and files of the data folder */
  await row(page, 'Administration').click();
  await page.selectOption('#p-mode', 'files');
  await row(page, 'users').waitFor();
  await expand(page, 'users');
  await row(page, 'sam-rivera').waitFor();
  equal((await rows(page)).slice(0, 2), ['Administration', 'users'], 'the Explorer as the file system');
  await page.selectOption('#p-mode', 'logical');
  await row(page, 'Users').waitFor();

  /* the Commit tool window under the Explorer: the example starts with nothing to commit */
  await page.locator('.stripe [data-tw="commit"]').click({ button: 'right' });
  await entry(page, 'Left Bottom').click();
  await commit(page).waitFor();
  equal(await commit(page).locator('.cm-f').count(), 0, 'the files to commit at the start');

  /* a lock-out: said in passing, in the table and in the file of the user, and a change to commit */
  await fromMenu(page, 'Sam Rivera', 'Lock Out');
  await said(page, 'Sam Rivera is locked out');
  await row(page, 'Users').click();
  await becomes(async () => (await cells(page))[0][2], 'Locked out', 'the state of who was locked out');
  await becomes(() => commit(page).locator('.cm-f').count(), 1, 'the files to commit after a lock-out');
  await row(page, 'Sam Rivera').click();
  await page.locator('#dm [data-dm="text"]').click();
  await becomes(
    async () =>
      /account: \{ email: "sam\.rivera@example\.com", state: locked,/.test(await page.locator('#doc').innerText()),
    true,
    'the file of who was locked out',
  );

  /* a new user, with the workspace every user starts with; an email that is taken is refused in words */
  const newUser = async email => {
    await fromMenu(page, 'Users', 'New User');
    await page.fill('#nu-name', 'Noor Haddad');
    await page.fill('#nu-email', email);
    await page.fill('#nu-pw', 'a pass phrase of the online version');
    await page.click('.dlg .btn.pri');
  };
  await newUser('PRIYA.NAIR@example.com');
  await said(page, 'A user has the email PRIYA.NAIR@example.com already.');
  await newUser('noor.haddad@example.com');
  await said(page, 'Added Noor Haddad');
  await row(page, 'Noor Haddad').waitFor();
  equal(await rows(page), ['Administration', 'Users', ...USERS, 'Noor Haddad'], 'the Explorer with the new user');
  await expand(page, 'Noor Haddad');
  await row(page, 'Default').waitFor();

  /* the repositories of a workspace, as the data folder names them: the online version clones none of them, so none is
     checked out and none has a size yet */
  await expand(page, 'Sam Rivera');
  await row(page, 'Shared').click();
  const line = name => page.locator('#doc tbody tr', { hasText: name });
  await line('design-system').waitFor();
  await becomes(
    async () => (await cells(page)).map(([name, checkedOut, , size]) => [name, checkedOut, size]),
    [
      ['design-system', 'No repository', 'Not calculated'],
      ['identity-and-access', 'No repository', 'Not calculated'],
    ],
    'the repositories of a workspace',
  );

  /* a commit: both changes with a message, by the administrator, first in the log */
  for (const box of await commit(page).locator('.cm-f input').all()) {
    await box.setChecked(true);
  }
  await page.fill('#cm-msg', 'Lock out Sam Rivera, and a user more');
  await page.click('#cm-go');
  await becomes(() => commit(page).locator('.cm-f').count(), 0, 'the files to commit after the commit');
  await page.locator('.stripe [data-tw="git"]').click();
  await becomes(
    async () => (await page.locator('[data-panel="git"]').innerText()).includes('Lock out Sam Rivera, and a user more'),
    true,
    'the commit in the log',
  );

  /* nothing is kept: the page loaded again is the example as it was */
  await openAdmin(page, site);
  await row(page, 'Sam Rivera').waitFor();
  equal(await rows(page).then(names => names.includes('Noor Haddad')), false, 'a user that was made, after a reload');
}
