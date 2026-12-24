/* Looks for a password wherever the program or a page could have left one (FR-053, SC-015):
   node test/safety/find-passwords.mjs. A person makes an account, opens a project, types a wrong password, signs in,
   forgets the password and sets a new one, in a browser on the program. Then every file of the system's folders, the
   program's whole output, the repository, what the browser keeps and every address it asked for are read for each
   password that was typed, and for the token of the sign-in. Every password is made for this run. */
import { readFile, stat } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { chromium } from 'playwright';
import {
  assert,
  connection,
  createAccount,
  filesHolding,
  filesUnder,
  makeClone,
  newPage,
  newPassword,
  onPage,
  open,
  openFolder,
  projectNames,
  signIn,
  startProgram,
  tokenOf,
} from '../e2e/program.mjs';

const program = await startProgram();
const clone = await makeClone(program.home);
const browser = await chromium.launch();
const context = await browser.newContext({ reducedMotion: 'reduce' });
const errors = [];
const dana = { name: 'Dana Lee', email: 'dana@example.test' };
const first = newPassword();
const mistyped = newPassword();
const second = newPassword();
const found = [];
let token = '';

/* every address the browser asked for, and everything it keeps */
const addresses = [];
const kept = [];
const keeps = async page =>
  kept.push(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie])));

try {
  const page = await newPage(context, errors);
  page.on('request', request => addresses.push(request.url()));
  page.on('websocket', socket => addresses.push(socket.url()));
  page.on('framenavigated', frame => addresses.push(frame.url()));

  await page.goto(`${program.url}login/#code=${program.startCode}`);
  await onPage(page, 'login');
  await createAccount(page, { ...dana, password: first });
  await onPage(page, 'projects');
  await keeps(page);
  await openFolder(page, clone.folder);
  await page.waitForSelector('.pj-row');
  assert((await projectNames(page)).length === 1, 'The folder was not opened as a project.');
  await page.click('#pj-me');
  await onPage(page, 'login');

  await signIn(page, { email: dana.email, password: mistyped });
  await page.waitForSelector('#lg-err.bad:not([hidden])');
  await keeps(page);
  await signIn(page, { email: dana.email, password: first, keep: true });
  await onPage(page, 'projects');
  await keeps(page);
  token = (await tokenOf(page)).browser;
  assert(token, 'The sign-in was not kept.');
  /* a setting of the person, which the program keeps as well */
  const { wire, Identity } = await connection(program, token);
  await wire.call(Identity.method.setSettings, { settings: { theme: 'dark' } });
  wire.close();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');

  const forgot = await newPage(context, errors);
  forgot.on('request', request => addresses.push(request.url()));
  forgot.on('framenavigated', frame => addresses.push(frame.url()));
  await open(forgot, program, 'login/');
  /* this browser is signed in: the sign-in page is asked for by somebody who signed out of it */
  await onPage(forgot, 'projects');
  await forgot.click('#pj-me');
  await onPage(forgot, 'login');
  await forgot.click('[data-step=resetForm]');
  await forgot.fill('#rs-email', dana.email);
  await forgot.fill('#rs-code', program.startCode);
  await forgot.fill('#rs-pw', second);
  await forgot.click('#resetForm [type=submit]');
  await forgot.waitForSelector('#loginForm:not([hidden])');
  await keeps(forgot);
  await signIn(forgot, { email: dana.email, password: second, keep: true });
  await onPage(forgot, 'projects');
  await keeps(forgot);
  await keeps(page);
  assert(!errors.length, errors.join('; '));
} catch (e) {
  found.push('The person could not do what the search is made after: ' + e.message);
}
await browser.close();
await program.stop();

const passwords = [first, mistyped, second];
/* the token is what a page holds of a sign-in, so the browser has it; nothing else may */
const secrets = [...passwords, ...(token ? [token] : [])];
const holds = (text, what, sought) => {
  for (const secret of sought) {
    for (const form of [secret, encodeURIComponent(secret), Buffer.from(secret).toString('base64')]) {
      if (text.includes(form)) {
        found.push(`${what} holds ${passwords.includes(secret) ? 'a password' : 'the token of a sign-in'}.`);
      }
    }
  }
};

/* the search reads what it should: the accounts are where it looks, and the output is the program's */
const accounts = join(program.data, 'accounts.yaml');
const written = await readFile(accounts, 'utf8').catch(() => '');
if (!written.includes(dana.email)) {
  found.push(`${accounts} does not hold the account, so the search read the wrong folder.`);
}
if (!/hash: [0-9a-f]{64}\b/.test(written) || !/salt: [0-9a-f]{32}\b/.test(written)) {
  found.push(`${accounts} does not hold what was made of the password and its salt.`);
}
if (!program.output().includes(program.startCode)) {
  found.push('The output that was read is not that of the program.');
}
if (!(await filesHolding(program.home, [dana.email])).includes(accounts)) {
  found.push('The search of the files does not find a text that is there.');
}

for (const file of await filesHolding(program.home, secrets)) {
  found.push(
    `${file} holds a password or the token of a sign-in${file.startsWith(clone.folder) ? ', in the repository' : ''}.`,
  );
}
holds(program.output(), "The program's output", secrets);
holds(kept.join('\n'), 'What the browser keeps', passwords);
holds(addresses.join('\n'), 'An address the browser asked for', secrets);
if (token && !kept.join('\n').includes(token)) {
  found.push('What the browser keeps was not read: the token is not in it.');
}
/* nothing was written into the repository at all, and what the program keeps only the user reads */
const changed = clone.git('status', '--porcelain', '--ignored').trim();
if (changed) {
  found.push('The repository changed: ' + changed);
}
/* the data folder is no file of the program's own: it holds what anybody who may read it may know of a user, and is
   a repository that is copied and pushed (spec 101, research R3). It was searched above like every other file */
const dataFolder = join(program.data, 'data') + sep;
if (process.platform !== 'win32') {
  for (const folder of [program.data, program.settings]) {
    for (const file of await filesUnder(folder)) {
      if (!file.startsWith(dataFolder) && ((await stat(file)).mode & 0o077) !== 0) {
        found.push(`${file} can be read by somebody else.`);
      }
    }
  }
}
const files = [...(await filesUnder(program.data)), ...(await filesUnder(program.settings))];
if (files.length < 3) {
  found.push(`Only ${files.length} files are kept, where the accounts, a list and settings were expected.`);
}

for (const line of found) {
  console.log('FAIL  ' + line);
}
console.log(
  found.length
    ? `\n${found.length} findings.`
    : `No password and no token of a sign-in in ${files.length} files of the system's folders, the program's output, the repository, the browser or an address.`,
);
process.exit(found.length ? 1 : 0);
