/* What the program keeps outside any repository, and how: the folders of the system, files only the user reads, the
   accounts of a computer with a password that cannot be read back, and who is signed in (research R16, R17). */
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Accounts, StartCode, type Clock } from '../../src/core/service/workspace/accounts';
import { foldersOf, readKept, writeKept } from '../../src/core/service/workspace/system';
import { refused } from './support';

const folder = (): Promise<string> => mkdtemp(join(tmpdir(), 'adp-accounts-'));
/* a clock a test moves itself: waiting takes no time, and is written down */
const clock = (): Clock & { waited: number[]; at: number } => {
  const made = {
    at: 1_000_000,
    waited: [] as number[],
    now: () => made.at,
    wait: (ms: number) => {
      made.waited.push(ms);
      made.at += ms;
      return Promise.resolve();
    },
  };
  return made;
};
const PASSWORD = 'a pass phrase of the test';

test('the folders are the ones each system has for an application, and a variable is followed only when it names a whole path', () => {
  assert.deepEqual(foldersOf({ platform: 'win32', home: 'C:\\Users\\dana', env: {} }), {
    data: 'C:\\Users\\dana\\AppData\\Local\\EtAlii\\ADP',
    settings: 'C:\\Users\\dana\\AppData\\Roaming\\EtAlii\\ADP',
  });
  assert.deepEqual(
    foldersOf({
      platform: 'win32',
      home: 'C:\\Users\\dana',
      env: { LOCALAPPDATA: 'D:\\Local', APPDATA: 'D:\\Roaming' },
    }),
    { data: 'D:\\Local\\EtAlii\\ADP', settings: 'D:\\Roaming\\EtAlii\\ADP' },
  );
  assert.deepEqual(foldersOf({ platform: 'darwin', home: '/Users/dana', env: {} }), {
    data: '/Users/dana/Library/Application Support/EtAlii/ADP',
    settings: '/Users/dana/Library/Preferences/EtAlii/ADP',
  });
  assert.deepEqual(foldersOf({ platform: 'linux', home: '/home/dana', env: {} }), {
    data: '/home/dana/.local/share/etalii-adp',
    settings: '/home/dana/.config/etalii-adp',
  });
  assert.deepEqual(
    foldersOf({ platform: 'linux', home: '/home/dana', env: { XDG_DATA_HOME: '/data', XDG_CONFIG_HOME: 'relative' } }),
    { data: '/data/etalii-adp', settings: '/home/dana/.config/etalii-adp' },
  );
});

test('a file that is kept is written beside itself and renamed, and only the user reads it', async () => {
  const home = await folder();
  const file = join(home, 'deep', 'er', 'kept.yaml');
  assert.equal(await readKept(file), null);
  await writeKept(file, 'one: 1\n');
  await writeKept(file, 'two: 2\n');
  assert.equal(await readKept(file), 'two: 2\n');
  /* nothing is left beside it */
  assert.deepEqual(await readdir(join(home, 'deep', 'er')), ['kept.yaml']);
  if (process.platform !== 'win32') {
    assert.equal((await stat(file)).mode & 0o777, 0o600);
    assert.equal((await stat(join(home, 'deep', 'er'))).mode & 0o777, 0o700);
  }
});

test('an account has a name, an email and a password, one per email', async () => {
  const accounts = await Accounts.open(await folder(), clock());
  assert.equal(accounts.any, false);
  assert.equal((await refused(accounts.create(' ', 'dana@example.test', PASSWORD))).code, 'incomplete');
  assert.equal((await refused(accounts.create('Dana', 'not an email', PASSWORD))).code, 'incomplete');
  assert.equal((await refused(accounts.create('Dana', 'dana@example.test', ''))).code, 'incomplete');
  assert.equal(accounts.any, false);
  const dana = await accounts.create(' Dana Lee ', ' Dana@Example.test ', PASSWORD);
  assert.deepEqual([dana.name, dana.email], ['Dana Lee', 'Dana@Example.test']);
  assert.equal(accounts.any, true);
  const again = await refused(accounts.create('Another', 'dana@example.TEST', PASSWORD));
  assert.equal(again.code, 'taken');
});

test('the password is nowhere in what is kept, and is checked against what scrypt made of it', async () => {
  const data = await folder();
  const accounts = await Accounts.open(data, clock());
  const dana = await accounts.create('Dana', 'dana@example.test', PASSWORD);
  const kept = await readFile(join(data, 'accounts.yaml'), 'utf8');
  assert.ok(!kept.includes(PASSWORD));
  /* a salt of its own, and scrypt's parameters beside it, so they can be raised later */
  assert.match(dana.salt, /^[0-9a-f]{32}$/);
  assert.match(dana.hash, /^[0-9a-f]{64}$/);
  assert.deepEqual([dana.cost, dana.blockSize, dana.parallel], [32768, 8, 1]);
  const lee = await accounts.create('Lee', 'lee@example.test', PASSWORD);
  assert.notEqual(lee.salt, dana.salt);
  assert.notEqual(lee.hash, dana.hash);
  /* the email in any case, and the password as it is */
  assert.equal((await accounts.check('DANA@example.test', PASSWORD)).id, dana.id);
  /* read again from the file, it still checks */
  const reopened = await Accounts.open(data, clock());
  assert.equal((await reopened.check('dana@example.test', PASSWORD)).id, dana.id);
});

test('a wrong email and a wrong password are refused alike, more slowly each time, and nothing is locked', async () => {
  const time = clock();
  const accounts = await Accounts.open(await folder(), time);
  await accounts.create('Dana', 'dana@example.test', PASSWORD);
  const wrongPassword = await refused(accounts.check('dana@example.test', 'not it'));
  const wrongEmail = await refused(accounts.check('nobody@example.test', PASSWORD));
  assert.equal(wrongPassword.code, 'wrong');
  assert.deepEqual([wrongEmail.code, wrongEmail.message], [wrongPassword.code, wrongPassword.message]);
  /* the first try of each was answered at once */
  assert.deepEqual(time.waited, []);
  for (let tries = 0; tries < 8; tries++) {
    await refused(accounts.check('dana@example.test', 'not it'));
  }
  assert.deepEqual(time.waited, [500, 1000, 2000, 4000, 8000, 16000, 30000, 30000]);
  /* the right password is still taken, after the wait, and ends it */
  assert.equal((await accounts.check('dana@example.test', PASSWORD)).name, 'Dana');
  assert.equal(time.waited.length, 9);
  await accounts.check('dana@example.test', PASSWORD);
  assert.equal(time.waited.length, 9);
});

test('many tries at once are answered one after the other', async () => {
  const time = clock();
  const accounts = await Accounts.open(await folder(), time);
  await accounts.create('Dana', 'dana@example.test', PASSWORD);
  const tries = await Promise.all(
    ['a', 'b', 'c', 'd'].map(guess => refused(accounts.check('dana@example.test', guess))),
  );
  assert.equal(tries.length, 4);
  assert.deepEqual(time.waited, [500, 1000, 2000]);
});

test('a sign-in is a token of which only the SHA-256 is kept, for thirty days where it is kept at all', async () => {
  const data = await folder();
  const time = clock();
  const accounts = await Accounts.open(data, time);
  const dana = await accounts.create('Dana', 'dana@example.test', PASSWORD);
  const forNow = await accounts.signIn(dana, false);
  const kept = await accounts.signIn(dana, true);
  assert.notEqual(forNow, kept);
  assert.equal(accounts.who(forNow)?.id, dana.id);
  assert.equal(accounts.who(kept)?.id, dana.id);
  assert.equal(accounts.who(''), undefined);
  assert.equal(accounts.who(kept.slice(0, -1) + 'x'), undefined);
  /* kept is what SHA-256 makes of the one token that is kept on the computer, in a file of its own beside the
     accounts, and neither token is in either file */
  const sessions = await readFile(join(data, 'sessions.yaml'), 'utf8');
  assert.equal(sessions.match(/hash: [0-9a-f]{64}\b/g)?.length, 1);
  assert.match(sessions, new RegExp(`accountId: ${dana.id}\\b`));
  const file = (await readFile(join(data, 'accounts.yaml'), 'utf8')) + sessions;
  assert.ok(!file.includes(kept) && !file.includes(forNow));
  assert.deepEqual((await readdir(data)).sort(), ['accounts.yaml', 'sessions.yaml']);
  /* the program started again: the sign-in that is kept on the computer holds, the other ended with the program */
  const restarted = await Accounts.open(data, time);
  assert.equal(restarted.who(kept)?.id, dana.id);
  assert.equal(restarted.who(forNow), undefined);
  /* thirty days later it is over */
  time.at += 30 * 24 * 60 * 60 * 1000;
  assert.equal(restarted.who(kept), undefined);
  assert.equal((await Accounts.open(data, time)).who(kept), undefined);
});

test('signing out and a new password end every sign-in of the account, and of no other', async () => {
  const data = await folder();
  const accounts = await Accounts.open(data, clock());
  const dana = await accounts.create('Dana', 'dana@example.test', PASSWORD);
  const lee = await accounts.create('Lee', 'lee@example.test', PASSWORD);
  const [one, two, other] = [
    await accounts.signIn(dana, true),
    await accounts.signIn(dana, false),
    await accounts.signIn(lee, true),
  ];
  await accounts.signOut(dana);
  assert.deepEqual([accounts.who(one), accounts.who(two), accounts.who(other)?.id], [undefined, undefined, lee.id]);
  assert.equal((await Accounts.open(data, clock())).who(one), undefined);

  const three = await accounts.signIn(dana, true);
  const before = { id: dana.id, name: dana.name, email: dana.email, hash: dana.hash };
  await accounts.setPassword('DANA@example.test', 'another pass phrase');
  assert.equal(accounts.who(three), undefined);
  assert.equal(accounts.who(other)?.id, lee.id);
  /* the account is the one it was, with another password */
  assert.deepEqual([dana.id, dana.name, dana.email], [before.id, before.name, before.email]);
  assert.notEqual(dana.hash, before.hash);
  assert.equal((await refused(accounts.check('dana@example.test', PASSWORD))).code, 'wrong');
  assert.equal((await accounts.check('dana@example.test', 'another pass phrase')).id, dana.id);
  assert.equal((await refused(accounts.setPassword('nobody@example.test', 'x'))).code, 'wrong');
});

test('the start code is typed as a person types it, and nothing else matches it', () => {
  const code = new StartCode(Buffer.from([0, 1, 2, 3, 4, 5, 6, 7]));
  assert.equal(code.text, 'ABCD-EFGH');
  for (const typed of ['ABCD-EFGH', 'abcd-efgh', 'ABCDEFGH', ' abcd efgh ']) {
    assert.ok(code.matches(typed), typed);
  }
  for (const typed of ['', 'ABCD-EFGJ', 'ABCD', 'ABCD-EFGH-X']) {
    assert.ok(!code.matches(typed), typed);
  }
  /* a new one is another one, of letters and digits that are not taken for each other */
  const [one, two] = [new StartCode(), new StartCode()];
  assert.notEqual(one.text, two.text);
  assert.match(one.text, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
});
