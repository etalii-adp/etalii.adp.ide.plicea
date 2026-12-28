/* What is a person's own, in a browser on the program (user story 8, FR-044, SC-012): node test/e2e/own.mjs [name].
   A theme and two projects of an account are there in another browser after signing in, another account has its own,
   and no repository holds any of it.

   A theme is chosen in the title bar of the IDE, which opens once the program reads a project. Until then the theme
   is set as the title bar sets it, over a connection of the same sign-in, and the pages are watched to take it. */
import '../git-settings.mjs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import {
  assert,
  connection,
  createAccount,
  equal,
  filesHolding,
  makeClone,
  newPage,
  newPassword,
  onPage,
  open,
  openFolder,
  projectNames,
  runner,
  signIn,
  startProgram,
  tokenOf,
} from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);
const program = await startProgram();
const clone = await makeClone(program.home);
const dana = { name: 'Dana Lee', email: 'dana@example.test', password: newPassword() };
const lee = { name: 'Lee Park', email: 'lee@example.test', password: newPassword() };
const theme = page => page.evaluate(() => document.documentElement.dataset.theme ?? '');
const listed = async (page, names) => {
  await page.waitForFunction(count => document.querySelectorAll('#pj-list .pj-row').length === count, names.length);
  equal(await projectNames(page), names, 'the list of projects');
};
const arrive = async (context, errors) => {
  const page = await newPage(context, errors);
  await open(page, program, 'login/');
  await onPage(page, 'login');
  return page;
};

await test('a theme and two projects of an account are there in another browser after signing in', async ({
  another,
  errors,
}) => {
  const here = await arrive(await another(), errors);
  await createAccount(here, { ...dana, code: program.startCode });
  await onPage(here, 'projects');
  await listed(here, []);

  /* a folder is opened as it is named, or as the root folder below the folder that is named */
  await openFolder(here, clone.folder);
  await listed(here, ['Web Shop']);
  await openFolder(here, clone.folder, 'examples/charging');
  await listed(here, ['Charging Plan', 'Web Shop']);
  const row = here.locator('.pj-row', { hasText: 'Charging Plan' });
  assert((await row.textContent()).includes(clone.inner), 'The row does not say where the project is.');
  assert((await row.locator('.chip').last().textContent()).includes('main'), 'The row does not say the branch.');
  /* a folder that holds no project is not listed, and the page says why */
  await openFolder(here, join(clone.folder, 'examples'));
  await here.waitForSelector('#pj-no:not([hidden])');
  assert(/holds no project/.test(await here.textContent('#pj-no')), 'A folder without a project is not refused.');
  await listed(here, ['Charging Plan', 'Web Shop']);

  equal(await theme(here), '', 'the theme before one is chosen');
  const { wire, Identity } = await connection(program, (await tokenOf(here)).tab);
  await wire.call(Identity.method.setSettings, { settings: { theme: 'dark' } });
  wire.close();
  /* the window that is open takes it without being asked */
  await here.waitForFunction(() => document.documentElement.dataset.theme === 'dark');

  /* another browser knows nothing of it before signing in, and has all of it after */
  const there = await arrive(await another(), errors);
  equal(await theme(there), '', 'the theme in a browser nobody signed in on');
  await signIn(there, { ...dana, keep: true });
  await onPage(there, 'projects');
  await listed(there, ['Charging Plan', 'Web Shop']);
  equal(await theme(there), 'dark', 'the theme in another browser after signing in');
  /* and it paints with it from the first moment the next time, from its own copy */
  await there.reload();
  equal(await theme(there), 'dark', 'the theme while the page loads again');
  await onPage(there, 'projects');

  /* a project taken off the list in one browser is off the list in the other, which nobody touched */
  await there.locator('.pj-row', { hasText: 'Web Shop' }).click({ button: 'right' });
  await there.locator('body > .menu > .mi', { hasText: 'Remove from List' }).click();
  await listed(there, ['Charging Plan']);
  await listed(here, ['Charging Plan']);
  await openFolder(here, clone.folder);
  await listed(there, ['Web Shop', 'Charging Plan']);

  /* a setting that changes while a browser that stays signed in has no window open is there when one is opened */
  await there.close();
  const again = await connection(program, (await tokenOf(here)).tab);
  await again.wire.call(again.Identity.method.setSettings, { settings: { theme: 'light' } });
  again.wire.close();
  const later = await newPage(there.context(), errors);
  await open(later, program, 'projects/');
  await onPage(later, 'projects');
  await later.waitForFunction(() => document.documentElement.dataset.theme === 'light');
});

await test('another account on the same computer has its own list and settings, also of the same clone', async ({
  another,
  errors,
}) => {
  const page = await arrive(await another(), errors);
  await createAccount(page, { ...lee, code: program.startCode });
  await onPage(page, 'projects');
  await listed(page, []);
  equal(await theme(page), '', 'the theme of another account');
  await openFolder(page, clone.folder);
  await listed(page, ['Web Shop']);
  /* and the first account's are as they were */
  const first = await arrive(await another(), errors);
  await signIn(first, dana);
  await onPage(first, 'projects');
  await listed(first, ['Web Shop', 'Charging Plan']);
  equal(await theme(first), 'light', 'the theme of the first account');
  /* somebody else who signs in on that browser has their own, and not what the browser kept of the first */
  await first.click('#pj-me');
  await onPage(first, 'login');
  await signIn(first, lee);
  await onPage(first, 'projects');
  await listed(first, ['Web Shop']);
  equal(await theme(first), '', 'the theme of the second account in the browser of the first');
});

await test("no repository of a project holds a list or a setting: a list is in the system's folders, and the settings in the user's file of the data folder", async () => {
  equal(clone.git('status', '--porcelain', '--ignored').trim(), '', 'what git says changed in the clone');
  const accounts = await readFile(join(program.data, 'accounts.yaml'), 'utf8');
  const ids = [...accounts.matchAll(/^\s*- id: (\w+)$/gm)].map(match => match[1]);
  equal(ids.length, 2, 'the accounts of the computer');
  const [first, second] = await Promise.all(
    ids.map(id => readFile(join(program.data, 'accounts', id, 'projects.yaml'), 'utf8')),
  );
  assert(first.includes('examples/charging') && first.includes(clone.folder), "The first account's list is not kept.");
  assert(
    second.includes(clone.folder) && !second.includes('examples/charging'),
    "The second account's list is not its own.",
  );
  /* the settings are one line of the user's .adp in the data folder (spec 101, FR-014), which holds no list */
  const own = await readFile(join(program.data, 'data', 'users', 'dana-lee', '.adp'), 'utf8');
  assert(
    own.includes(`id: ${ids[0]}\n`) || own.includes(`id: "${ids[0]}"\n`),
    "The user's file is of another account.",
  );
  assert(/^settings: \{ theme: light[,} ]/m.test(own), 'The theme is not kept.');
  assert(!own.includes(clone.folder), "The user's file holds the list of projects.");
  /* the clone's path is in no file of the clone, and no setting is */
  equal(
    await filesHolding(clone.folder, [clone.folder, 'theme: light', dana.email]),
    [],
    'files of the clone that hold them',
  );
});

await browser.close();
await program.stop();
process.exit(done("tests of a person's own"));
