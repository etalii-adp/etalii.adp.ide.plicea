/* What git ignores in a real workspace, and "Add to .gitignore" and "Remove from .gitignore" of a file beside the
   elements (FR-027, FR-028; contracts/storage-contract.md, `SetIgnored`): git itself says what it ignores, the line
   that is written names one file or one folder of the project and nothing else, it is a command that Undo takes back,
   and git in a terminal says the same afterwards. */
// tag: real git
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { Git, type GitSnapshot } from '../../src/core/storage/gen/adp/storage/v1/git_pb';
import { History } from '../../src/core/storage/gen/adp/storage/v1/history_pb';
import { added, ignoredIn, lineOf, removed } from '../../src/core/git/program/changes/ignore';
import { parseIgnored } from '../../src/core/git/program/answers';
import { write } from './on-disk';
import { account } from './program';
import { refused } from './support';
import { opened, SHOP, shop, until, windowOn } from './real-shop';

test('what git says it ignores is read from its own words, and the line for one file names that file and no other', () => {
  assert.deepEqual(
    parseIgnored(
      [
        '# branch.oid 0123',
        '1 .M N... 100644 100644 100644 aaaa bbbb notes.md',
        '2 R. N... 100644 100644 100644 aaaa aaaa R100 docs/new name.md',
        /* where a file was is not an entry, whatever it reads as */
        '! was ignored.md',
        '? new file.txt',
        '! build/',
        '! docs/.user.adp',
        '! docs/a file with spaces.log',
        '',
      ].join('\0'),
    ),
    ['build/', 'docs/.user.adp', 'docs/a file with spaces.log'],
  );
  const ignored = ['build/', 'docs/out.log'];
  assert.deepEqual(
    ['build', 'build/out.txt', 'build/deep/more.txt', 'docs/out.log', 'builds', 'docs/out.log.txt', 'docs'].map(path =>
      ignoredIn(ignored, path),
    ),
    [true, true, true, true, false, false, false],
  );

  assert.equal(lineOf('docs/plain/more.txt', false), '/docs/plain/more.txt');
  assert.equal(lineOf('tmp', true), '/tmp/');
  /* what git would read as a pattern is written as a name */
  assert.equal(lineOf('docs/odd [1]*?.txt', false), '/docs/odd \\[1]\\*\\?.txt');
  assert.equal(lineOf('a\\b ', false), '/a\\\\b\\ ');
  assert.equal(lineOf('#not a remark', false), '/#not a remark');

  assert.equal(added('', '/a.txt'), '/a.txt\n');
  assert.equal(added('.user.adp\n', '/a.txt'), '.user.adp\n/a.txt\n');
  /* after a last line that was not ended, and ended as the lines of the file are */
  assert.equal(added('.user.adp', '/a.txt'), '.user.adp\n/a.txt\n');
  assert.equal(added('.user.adp\r\nbuild/', '/a.txt'), '.user.adp\r\nbuild/\r\n/a.txt\r\n');

  assert.equal(removed('.user.adp\n/a.txt\nbuild/\n', 'a.txt'), '.user.adp\nbuild/\n');
  assert.equal(removed('.user.adp\r\n/tmp/\r\n', 'tmp'), '.user.adp\r\n');
  assert.equal(removed('/a.txt', 'a.txt'), '');
  /* a line that names more than the file is not one of it */
  assert.equal(removed('a.txt\n*.txt\n/a.txt.bak\n!/a.txt\n', 'a.txt'), null);
});

/* what is ignored as lines: the item, and the path there */
const ignoredOf = (items: Array<{ id: string; name: string }>, git: GitSnapshot): string[] =>
  git.ignored.map(file => `${items.find(item => item.id === file.ownerId)?.name}: ${file.path}`);

test('what git ignores is said of the file beside the elements; "Add to .gitignore" writes one line that Undo takes back, and git in a terminal ignores the file', async () => {
  const { folder, git } = await shop('ignore');
  await write(folder, {
    'build/out.txt': 'built\n',
    'build/deep/more.txt': 'built\n',
    'docs/.user.adp': 'view: files\n',
    'docs/plain/more.txt': 'more\n',
    'docs/odd [1].txt': 'odd\n',
    'tmp/a.txt': 'a\n',
  });
  const { workspace, read, changes, items, id, call, projectId, page, told, close } = await opened(folder);
  const lee = await account(workspace, 'Lee Park', 'lee@example.test');
  const other = await windowOn(lee, folder);
  const file = (): Promise<string> => readFile(join(folder, '.gitignore'), 'utf8');
  const says = async (): Promise<string[]> => ignoredOf(items, await read());
  const set = (owner: string, path: string, ignored: boolean) =>
    call(Git.method.setIgnored, { projectId, ownerId: id(owner), path, ignored });
  const history = async (): Promise<[string, string]> => {
    const kept = await call(History.method.read, { projectId });
    return [kept.undoLabel, kept.redoLabel];
  };

  /* a folder git ignores as a whole is said once; what one person set for themselves is not said */
  assert.deepEqual(await says(), ['Shop: build']);
  assert.ok((await changes()).includes('Docs: plain/more.txt UNVERSIONED'));
  await other.read();

  /* a file: one line, at the end, that names its place from the project's root folder */
  const from = lee.events.length;
  await set('Docs', 'plain/more.txt', true);
  assert.equal(await file(), SHOP['.gitignore'] + '/docs/plain/more.txt\n');
  assert.deepEqual(await says(), ['Shop: build', 'Docs: plain/more.txt']);
  assert.ok(!(await changes()).includes('Docs: plain/more.txt UNVERSIONED'));
  assert.equal(git('check-ignore', 'docs/plain/more.txt').trim(), 'docs/plain/more.txt');
  /* the window of somebody else is told */
  await until('the other window is told', () =>
    other.told(from).some(snapshot => ignoredOf(other.items, snapshot).includes('Docs: plain/more.txt')),
  );
  /* the file git has of the project is changed, as any other */
  assert.ok((await changes()).includes('Shop: .gitignore MODIFIED in Changes'));

  /* a name git would read as a pattern, and a folder with what it holds */
  await set('Docs', 'odd [1].txt', true);
  await set('Shop', 'tmp', true);
  assert.equal(await file(), SHOP['.gitignore'] + '/docs/plain/more.txt\n/docs/odd \\[1].txt\n/tmp/\n');
  assert.deepEqual(await says(), ['Shop: build', 'Docs: odd [1].txt', 'Docs: plain/more.txt', 'Shop: tmp']);
  assert.equal(git('check-ignore', 'docs/odd [1].txt', 'tmp/a.txt').trim(), 'docs/odd [1].txt\ntmp/a.txt');

  /* it is a command: Undo takes the line out again, and Redo writes it again */
  assert.deepEqual(await history(), ['Add tmp to .gitignore', '']);
  await call(History.method.undo, { projectId });
  assert.equal(await file(), SHOP['.gitignore'] + '/docs/plain/more.txt\n/docs/odd \\[1].txt\n');
  await until('git no longer ignores the folder', async () => !(await says()).includes('Shop: tmp'));
  await call(History.method.redo, { projectId });
  await until('git ignores the folder again', async () => (await says()).includes('Shop: tmp'));

  /* "Remove from .gitignore" takes the line of the file out, and the file is one git does not track again */
  const before = page.events.length;
  await set('Docs', 'plain/more.txt', false);
  await set('Shop', 'tmp', false);
  assert.equal(await file(), SHOP['.gitignore'] + '/docs/odd \\[1].txt\n');
  assert.deepEqual(await says(), ['Shop: build', 'Docs: odd [1].txt']);
  assert.ok((await changes()).includes('Docs: plain/more.txt UNVERSIONED'));
  assert.deepEqual(await history(), ['Remove tmp from .gitignore', '']);
  /* who asked for it is told as everybody else */
  assert.ok(told(before).some(snapshot => !ignoredOf(items, snapshot).includes('Shop: tmp')));

  /* what is refused, each in words that say why, and nothing is written for it */
  const kept = await file();
  const no = async (owner: string, path: string, ignored: boolean): Promise<string> => {
    const said = await refused(set(owner, path, ignored));
    return `${said.code}: ${said.message}`;
  };
  assert.deepEqual(
    [
      await no('Shop', 'build/out.txt', true),
      await no('Docs', 'plain/loose.txt', true),
      await no('Docs', 'plain/loose.txt', false),
      await no('Shop', 'build/out.txt', false),
      await no('Docs', '.user.adp', false),
      await no('Docs', '.adp', true),
      await no('Docs', 'plain/nothing.txt', true),
      await no('Notes', 'notes.md', true),
      await no('Docs', 'guide.md', true),
      await no('Docs', '.git/config', true),
    ],
    [
      'invalid: git ignores build/out.txt already.',
      'invalid: git tracks docs/plain/loose.txt. A line in .gitignore does not make git ignore a file it tracks.',
      'invalid: git does not ignore docs/plain/loose.txt.',
      'invalid: No line of .gitignore names build/out.txt alone. A line that names more than it ignores it, and is changed by hand.',
      "invalid: .user.adp is one person's own, and is never committed.",
      'invalid: .adp files are always committed.',
      'gone: docs/plain/nothing.txt is not there any more.',
      'invalid: Notes holds no files beside it.',
      'invalid: docs/guide.md is an item of the project, and is not ignored from here.',
      "invalid: docs/.git/config is git's own, and no file of the project.",
    ],
  );
  for (const path of ['../outside.txt', 'plain/../../notes.md', 'plain//more.txt', '']) {
    assert.equal((await refused(set('Docs', path, true))).code, 'invalid', path);
  }
  const unknown = await refused(
    call(Git.method.setIgnored, { projectId, ownerId: 'nobody00', path: 'a.txt', ignored: true }),
  );
  assert.equal(unknown.code, 'gone');
  assert.equal(await file(), kept);
  lee.wire.close();
  close();
});

test('a .gitignore somebody changed by hand shows by itself, and a project in a folder of its repository writes its own .gitignore as its lines end', async () => {
  const { folder, git } = await shop('ignore-by-hand', 'projects/shop');
  await write(folder, {
    '.gitignore': '.user.adp\r\npreview.cache',
    'scratch.log': 'log\n',
    'docs/plain/more.txt': 'more\n',
  });
  const { read, items, id, call, projectId, close } = await opened(folder, true);
  const says = async (): Promise<string[]> => ignoredOf(items, await read());
  assert.deepEqual(await says(), []);

  /* the line names the place from the project's root folder, which is where its .gitignore is */
  await call(Git.method.setIgnored, { projectId, ownerId: id('Docs'), path: 'plain/more.txt', ignored: true });
  assert.equal(
    await readFile(join(folder, '.gitignore'), 'utf8'),
    '.user.adp\r\npreview.cache\r\n/docs/plain/more.txt\r\n',
  );
  assert.equal(git('check-ignore', 'projects/shop/docs/plain/more.txt').trim(), 'projects/shop/docs/plain/more.txt');
  assert.deepEqual(await says(), ['Docs: plain/more.txt']);

  /* a line somebody writes in an editor of their own */
  await write(folder, { '.gitignore': '.user.adp\npreview.cache\n*.log\n' });
  await until('git is said to ignore the log', async () => (await says()).join() === 'Shop: scratch.log');
  close();
});
