/* The first start of the program, in a browser on it as a person starts it (spec 101, user stories 1 and 5):
   node test/e2e/set-up.mjs [name]. A program that was never set up says where it is set up; its user portal answers
   one page that says so until then; the set-up takes a name, a password, the start code and a data folder; the user
   portal is open without a restart; and a second start asks the administrator to sign in. On two ports each portal
   answers its own alone. Every password is made for this run and typed only into the program on this computer. */
import '../git-settings.mjs';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { row } from './page.mjs';
import {
  adminOpen,
  menuEntry,
  ADMIN_STORAGE,
  assert,
  cloneOfExample,
  connection,
  createAccount,
  equal,
  filesHolding,
  newHome,
  newPage,
  newPassword,
  onPage,
  ready,
  runner,
  startProgram,
} from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);
const admin = { name: 'ada', password: newPassword() };
const shown = (page, selector) => page.locator(selector).isVisible();
/* a page of the user portal as a portal that is not set up answers it: the status, and what it says */
const offline = async (page, address) => {
  const answer = await page.goto(address);
  await ready(page);
  return { status: answer.status(), says: await page.textContent('h1') };
};
/* what a person fills in at the set-up */
const fill = async (page, { name, password, again = password, code, folder }) => {
  await page.fill('#su-name', name);
  await page.fill('#su-pw', password);
  await page.fill('#su-pw2', again);
  if (code !== undefined) {
    await page.fill('#su-code', code);
  }
  if (folder !== undefined) {
    await page.fill('#su-folder', folder);
  }
  await page.click('#setUpForm [type=submit]');
};
const refusedWith = async page => {
  await page.waitForSelector('#su-msg.bad:not([hidden])');
  return page.textContent('#su-msg');
};

const home = await newHome();
let program = await startProgram({ home, setUp: false });

await test('a program that was never set up says where it is set up, and its user portal answers nothing else', async ({
  another,
  errors,
}) => {
  assert(!program.wasSetUp, 'A program that was never set up says "Open".');
  assert(/Set up\s+http:\/\/127\.0\.0\.1:\d+\/admin\/\n/.test(program.output()), 'It does not say where it is set up.');
  assert(
    program.output().includes('The user portal opens once the administration portal is set up.'),
    'It does not say that the user portal waits.',
  );
  /* a browser says of a page that answers 503 that it failed to load, which is what is asked of it here */
  const context = await another();
  const page = await context.newPage();
  for (const path of ['', 'login/', 'projects/', 'ide/', 'wizard/', 'index.html']) {
    const answered = await offline(page, program.url + path);
    equal(answered, { status: 503, says: 'This portal is not set up yet' }, `the user portal at "${path}"`);
    assert(!(await page.locator('a, button, input').count()), `The page at "${path}" leads somewhere.`);
  }
  /* and its storage refuses every call, whatever it is */
  const { wire, Refused, Identity, Projects } = await connection(program);
  for (const [name, call] of [
    ['Identity.read', () => wire.call(Identity.method.read, {})],
    ['Projects.read', () => wire.call(Projects.method.read, {})],
    [
      'Identity.createAccount',
      () =>
        wire.call(Identity.method.createAccount, {
          name: 'Dana Lee',
          email: 'dana@example.test',
          password: newPassword(),
          startCode: program.startCode,
        }),
    ],
  ]) {
    const refused = await call().then(
      () => null,
      error => error,
    );
    assert(refused instanceof Refused && refused.code === 'not-set-up', `${name} is answered before the set-up.`);
  }
  wire.close();
  equal(errors, [], 'errors of a page');
});

await test('the set-up: the code from the address, what is refused in words, and then the portal is set up', async ({
  another,
  errors,
}) => {
  const page = await newPage(await another(), errors);
  /* the address the program opens the browser on */
  await page.goto(`${program.admin}#code=${program.startCode}`);
  await onPage(page, 'admin');
  assert(await shown(page, '#setUpForm'), 'The first start does not ask to be set up.');
  equal(await page.inputValue('#su-code'), program.startCode, 'the start code in its field');
  assert(!page.url().includes(program.startCode), 'The start code stays in the address.');
  const offered = await page.inputValue('#su-folder');
  equal(offered, join(program.data, 'data'), 'the folder that is offered');

  await fill(page, { ...admin, again: admin.password + 'x' });
  assert(/not the same/.test(await refusedWith(page)), 'Two passwords that differ are taken.');
  await fill(page, { ...admin, code: 'AAAA-AAAA' });
  assert(/start code is not right/.test(await refusedWith(page)), 'A wrong start code is not said.');
  await fill(page, { ...admin, name: 'two words', code: program.startCode });
  assert(/without spaces/.test(await refusedWith(page)), 'A name with a space is taken.');
  /* a folder that holds something else, and a file */
  await writeFile(join(home, 'notes.txt'), 'x');
  await fill(page, { ...admin, folder: home });
  assert(/not a data folder's/.test(await refusedWith(page)), 'A folder that holds other files is taken.');
  await fill(page, { ...admin, folder: join(home, 'notes.txt') });
  assert(/is a file/.test(await refusedWith(page)), 'A file is taken for a folder.');
  assert(!existsSync(join(program.data, 'admin.yaml')), 'Something was set up by a set-up that was refused.');
  equal((await offline(await (await another()).newPage(), program.url + 'login/')).status, 503, 'still not open');

  await fill(page, { ...admin, folder: offered });
  equal(await adminOpen(page), offered, 'the data folder');
  equal(await page.getAttribute('#w-user', 'title'), admin.name, 'who is signed in');
  assert((await readFile(join(offered, '.adp'), 'utf8')).includes('kind: adp/admin-portal@0.0.1'), 'No data folder.');
  assert(
    program.output().includes('The user portal is open at http'),
    'The program does not say the user portal is open.',
  );
  /* the password is in no file of the program as it was typed, and nothing that authenticates is in the data folder */
  equal(await filesHolding(home, [admin.password]), [], 'files that hold the password');
  equal(
    await filesHolding(offered, ['hash:', 'salt:', 'sessions:']),
    [],
    'files of the data folder that hold what authenticates',
  );

  /* the user portal is open without a restart, and the way there carries the start code for the first account */
  await menuEntry(page, 'File', 'Open User Portal');
  await onPage(page, 'login');
  equal(await page.inputValue('#cr-code'), program.startCode, 'the start code at the user portal');
  /* the data folder is a repository of its own with one commit, by the administrator, of .adp files and git's two */
  const git = (...args) => execFileSync('git', args, { cwd: offered, encoding: 'utf8' }).trim();
  equal(git('log', '--format=%an|%s'), `${admin.name}|Set up the data folder`, 'the commits of the data folder');
  equal(git('ls-files').split('\n').sort(), ['.adp', '.gitattributes', '.gitignore', 'users/.adp'], 'what git tracks');
  equal(git('status', '--porcelain'), '', 'what is left to commit after the set-up');
  await createAccount(page, { name: 'Dana Lee', email: 'dana@example.test', password: newPassword() });
  await onPage(page, 'projects');
  /* the account is a new folder of the data folder with its .adp and a workspace, which git names as a change */
  equal(
    git('status', '--porcelain', '--untracked-files=all').split('\n').sort(),
    ['?? users/dana-lee/.adp', '?? users/dana-lee/default/.adp', 'M users/.adp'],
    'what git says of the new account',
  );
  const own = await readFile(join(offered, 'users', 'dana-lee', '.adp'), 'utf8');
  assert(
    /^account: \{ email: "dana@example\.test", state: active, created: "[^"]+" \}$/m.test(own),
    'No account line.',
  );
  equal(
    await filesHolding(offered, ['hash:', 'salt:', 'sessions:']),
    [],
    'what authenticates, after an account was made',
  );
});

await test('a second start asks the administrator to sign in, and a new password takes the start code', async ({
  another,
  errors,
}) => {
  await program.stop();
  program = await startProgram({ home, setUp: false });
  assert(program.wasSetUp, 'A program that was set up says "Set up" again.');
  assert(/Admin\s+http:\/\/127\.0\.0\.1:\d+\/admin\/\n/.test(program.output()), 'It does not say where "admin" is.');
  const page = await newPage(await another(), errors);
  equal((await page.goto(program.url + 'login/')).status(), 200, 'the user portal, open at once');
  await page.goto(program.admin);
  await onPage(page, 'admin');
  assert(await shown(page, '#loginForm'), 'The administration portal does not ask for a sign-in.');
  assert(!(await shown(page, '#setUpForm')), 'The set-up shows a second time.');
  assert(!(await shown(page, '#v-ide')), 'The data folder shows to somebody who is not signed in.');
  /* a sign-in the program no longer takes, as one kept from before, shows the sign-in of this page: the login page is
     the user portal's */
  await page.evaluate(() => {
    localStorage.setItem('plicea-admin-session', 'a token of another day');
  });
  await page.reload();
  await onPage(page, 'admin');
  await page.waitForSelector('#loginForm');
  assert(page.url().endsWith('/admin/'), 'A sign-in that ended leads away from the administration portal.');

  await page.fill('#lg-email', admin.name);
  await page.fill('#lg-pw', 'not the password');
  await page.click('#loginForm [type=submit]');
  await page.waitForSelector('#lg-err.bad:not([hidden])');
  equal(await page.textContent('#lg-err'), 'The email or the password is not right.', 'a wrong password');

  /* a sign-in of the user portal is nothing here: a user's name and password are refused the same way */
  await page.click('[data-step=resetForm]');
  await page.fill('#rs-email', admin.name);
  await page.fill('#rs-code', program.startCode);
  admin.password = newPassword();
  await page.fill('#rs-pw', admin.password);
  await page.click('#resetForm [type=submit]');
  await page.waitForSelector('#loginForm');
  await page.fill('#lg-email', admin.name);
  await page.fill('#lg-pw', admin.password);
  await page.click('#loginForm [type=submit]');
  await adminOpen(page);
  await menuEntry(page, 'File', 'Sign Out');
  await page.waitForSelector('#loginForm');
});

await test('on two ports each portal answers its own alone, and a sign-in of one is refused at the other', async ({
  another,
  errors,
}) => {
  await program.stop();
  /* two free ports, both held until both are known, so that the system cannot hand out the same port twice */
  const { createServer } = await import('node:net');
  const held = await Promise.all(
    [0, 1].map(
      () =>
        new Promise(found => {
          const server = createServer().listen(0, '127.0.0.1', () => {
            found(server);
          });
        }),
    ),
  );
  const [userPort, adminPort] = held.map(server => server.address().port);
  await Promise.all(held.map(server => new Promise(closed => server.close(closed))));
  program = await startProgram({
    home,
    setUp: false,
    args: ['--port', String(userPort), '--admin-port', String(adminPort)],
  });
  equal(program.url, `http://127.0.0.1:${userPort}/`, 'the user portal');
  equal(program.admin, `http://127.0.0.1:${adminPort}/admin/`, 'the administration portal');
  const page = await (await another()).newPage();
  equal((await page.goto(`http://127.0.0.1:${userPort}/admin/`)).status(), 404, 'admin at the user portal');
  equal((await page.goto(`http://127.0.0.1:${adminPort}/login/`)).status(), 404, 'login at the administration portal');
  equal(
    (await page.goto(`http://127.0.0.1:${adminPort}/`)).status(),
    404,
    'the start page at the administration portal',
  );
  const own = await newPage(await another(), errors);
  await own.goto(program.admin);
  await onPage(own, 'admin');
  await own.fill('#lg-email', admin.name);
  await own.fill('#lg-pw', admin.password);
  await own.click('#loginForm [type=submit]');
  await adminOpen(own);
  const token = await own.evaluate(() => localStorage.getItem('plicea-admin-session'));
  await menuEntry(own, 'File', 'Open User Portal');
  await own.waitForURL(`http://127.0.0.1:${userPort}/login/`);

  /* the administrator's sign-in is nobody's at the user portal, and a user's nobody's here */
  assert(token, 'The administrator holds no sign-in.');
  const user = await connection({ port: userPort }, token);
  equal((await user.wire.call(user.Identity.method.read, {})).signedIn, false, 'the administrator at the user portal');
  user.wire.close();
  const dana = await connection({ port: userPort });
  const signed = await dana.wire.call(dana.Identity.method.createAccount, {
    name: 'Lee Park',
    email: 'lee@example.test',
    password: newPassword(),
    startCode: program.startCode,
  });
  dana.wire.close();
  const atAdmin = await connection({ port: adminPort }, signed.session, undefined, ADMIN_STORAGE);
  equal((await atAdmin.wire.call(atAdmin.Admin.method.read, {})).dataFolder, '', 'a user at the administration portal');
  atAdmin.wire.close();
  /* a port that is in use is said, and the program does not start */
  const taken = await startProgram({ home, setUp: false, args: ['--port', String(userPort)], within: 4000 }).then(
    () => null,
    error => String(error),
  );
  assert(taken?.includes('is in use on this computer'), 'A port that is in use is not said: ' + taken);
});

await test('from an empty computer to an open project, by what the console and the pages say alone, in under three minutes', async ({
  another,
  errors,
}) => {
  /* what somebody else has: a repository with a project in it, somewhere the program is not */
  const remote = await cloneOfExample(join(await newHome(), 'remote'), 'atlas-platform');
  const started = Date.now();
  const first = await startProgram({ setUp: false });
  try {
    const page = await newPage(await another(), errors);
    /* the console names one address and one code: the set-up, which offers its folder */
    await page.goto(`${first.admin}#code=${first.startCode}`);
    await onPage(page, 'admin');
    await fill(page, { ...admin });
    await adminOpen(page);
    /* the administration portal names the way on, and the user portal asks for an account with the code it carries */
    await menuEntry(page, 'File', 'Open User Portal');
    await onPage(page, 'login');
    await createAccount(page, { name: 'Dana Lee', email: 'dana@example.test', password: newPassword() });
    await onPage(page, 'projects');
    /* the project overview offers a clone, into a folder it names itself: only the address is typed */
    await page.click('button:text-is("Clone Repository")');
    await page.fill('#cl-url', remote.folder);
    await page.click('#cl-ok');
    await onPage(page, 'ide');
    await page.locator('#w-proj', { hasText: 'Atlas Platform' }).waitFor();
    await row(page, 'Atlas Platform').waitFor();
    const took = Date.now() - started;
    assert(took < 180_000, `The way to an open project took ${Math.round(took / 1000)} s.`);
    const said = /\b(?:error|exception|warning|cannot|failed)\b.*/i.exec(first.output());
    assert(!said, 'The console says on the way: ' + said?.[0]);
  } finally {
    await first.stop();
  }
});

await browser.close();
await program.stop();
process.exit(done('tests of the set-up'));
