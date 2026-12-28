/* Running git (research R13; contracts/workspace-service.md, "Git: the table"): the rows of the table and nothing else,
   what a page sends never read as an option, no prompt, nothing run and no lock taken by a row that reads, and git's
   own words without what is secret in them. The repositories are made here, and git in a terminal says what happened
   to them. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { chmod, mkdir, readdir, readFile, utimes, writeFile } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import type { DescMessage } from '@bufbuild/protobuf';
import { test } from 'node:test';
import { Refused } from '../../src/core/storage/backend';
import { Git } from '../../src/core/storage/gen/adp/storage/v1/git_pb';
import { address } from '../../src/core/git/program/run/table';
import {
  changing,
  GitRefused,
  NO_GIT,
  runGit,
  tooOld,
  withoutSecrets,
  type GitRow,
} from '../../src/core/git/program/run';
import { count, hash, path, ref } from '../../src/core/git/program/run/arguments';
import { commit, tempFolder, write } from './on-disk';
import { drop } from '../../src/core/platform/drop';

const FILES = { 'a.txt': 'a\n', 'docs/b.txt': 'b\n', 'docs/c.txt': 'c\n' };
async function repository(name: string): Promise<{ folder: string; git: (...args: string[]) => string }> {
  const folder = join(await tempFolder(name), 'shop');
  await write(folder, FILES);
  const git = commit(folder);
  /* who commits here, as a person's own settings say it of them */
  git('config', 'user.name', 'A test');
  git('config', 'user.email', 'test@example.test');
  return { folder, git };
}
const refusal = async (asked: Promise<unknown>): Promise<Refused> => {
  const error = await asked.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  assert.ok(error instanceof Refused, 'it was carried out, or failed as something else than a refusal');
  return error;
};
const said = async (asked: Promise<unknown>): Promise<GitRefused> => {
  const error = await asked.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  assert.ok(error instanceof GitRefused, 'git did not refuse');
  return error;
};
const throws = (run: () => unknown, what: string): void => {
  assert.throws(run, (error: unknown) => error instanceof Refused && error.code === 'invalid', what);
};

test('a ref, a hash, a count and a path are what they say before git is handed them', () => {
  for (const name of ['main', 'features/096-real-files', 'v1.0', 'origin/main', 'HEAD', 'a-b_c', 'release/2.x']) {
    assert.equal(ref(name), name);
  }
  for (const name of [
    '',
    '-',
    '-D',
    '--orphan',
    '--upload-pack=touch /tmp/x',
    'a b',
    'a..b',
    'main..origin/main',
    'main~1',
    'main^',
    'main^{}',
    '@',
    '@{u}',
    'main@{1}',
    'a:b',
    ':/fix',
    'a*',
    'a?',
    'a[b',
    'a\\b',
    '.hidden',
    'a/.b',
    'a//b',
    '/a',
    'a/',
    'a.',
    'a.lock',
    'a.lock/b',
    'a\nb',
    'a\0b',
    'x'.repeat(300),
  ]) {
    throws(() => ref(name), `the ref ${JSON.stringify(name)}`);
  }
  for (const one of ['abcd', '0123456789abcdef0123456789abcdef01234567']) {
    assert.equal(hash(one), one);
  }
  for (const one of ['', 'abc', 'HEAD', '--all', 'ABCDEF1', 'abcdefg', 'abcd ', '0123456789abcdef'.repeat(5)]) {
    throws(() => hash(one), `the hash ${JSON.stringify(one)}`);
  }
  assert.deepEqual([count(0), count(200)], ['0', '200']);
  for (const one of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2_000_000_000]) {
    throws(() => count(one), `the count ${one}`);
  }
  for (const one of ['a.txt', 'docs/b.txt', '--amend', '-x', '*', ':(top)a', 'a b/ç.txt', '.gitignore', 'a/.adp']) {
    assert.equal(path(one), one);
  }
  for (const one of [
    '',
    '/etc/passwd',
    '../outside.txt',
    'docs/../../outside.txt',
    'docs/./b.txt',
    'docs//b.txt',
    'docs/',
    '.git/config',
    '.GIT/hooks/pre-commit',
    'C:\\Users\\x',
    'C:/Users/x',
    'docs/C:/Users/x',
    'docs/c:x',
    'docs\\b.txt',
    'a\0b',
  ]) {
    throws(() => path(one), `the path ${JSON.stringify(one)}`);
  }
  for (const one of [
    'https://git.example.com/shop.git',
    'git@git.example.com:team/shop.git',
    '/home/x/shop',
    'C:\\git\\shop',
    'ssh://git@git.example.com:22/team/shop.git',
    'https://git.example.com/team/a@b.git',
  ]) {
    assert.equal(address(one), one);
  }
  for (const one of [
    '',
    '--upload-pack=x',
    '-u',
    'ext::sh -c touch% /tmp/x',
    'fd::17',
    'https://a\nb',
    /* what holds a password or a token is the person's own, and is no part of an address here (FR-037) */
    'https://dana:a-pass-phrase@git.example.com/shop.git',
    'ssh://dana:a-pass-phrase@git.example.com/shop.git',
    'https://a-token-of-somebody@git.example.com/shop.git',
    'HTTP://:a-pass-phrase@git.example.com/shop.git',
  ]) {
    throws(() => address(one), `the address ${JSON.stringify(one)}`);
  }
});

test('an action that is not a row of the table is refused, whatever it is called', async () => {
  const { folder, git } = await repository('git-rows');
  const before = git('status', '--porcelain=v2', '--branch');
  for (const name of ['gc', 'config', 'push --force', 'constructor', 'toString', '__proto__', 'hasOwnProperty', '']) {
    assert.equal(
      (await refusal(runGit(folder, name as GitRow))).message,
      'git is not asked that here.',
      JSON.stringify(name),
    );
  }
  assert.equal(git('status', '--porcelain=v2', '--branch'), before);
});

test('what a page sends is a file or a name to git, and never an option', async () => {
  const { folder, git } = await repository('git-values');
  const staged = (): string[] => git('diff', '--cached', '--name-only').split('\n').filter(Boolean).sort();
  await write(folder, { 'a.txt': 'a changed\n', 'docs/b.txt': 'b changed\n', 'new.txt': 'new\n' });

  /* a path that reads as an option or as a pattern names a file, and there is no such file */
  for (const hostile of ['--all', '-A', '-u', '*', '*.txt', ':(top)', ':(glob)**']) {
    assert.match((await said(runGit(folder, 'add', [hostile]))).words, /did not match any file/, hostile);
  }
  for (const hostile of ['.', ':/', 'docs/..']) {
    await refusal(runGit(folder, 'add', [hostile]));
  }
  assert.deepEqual(staged(), [], 'something was staged by a path that is no file');
  /* where a file is called so, it is that file that is taken; on Windows no file can be called * */
  const named = process.platform === 'win32' ? ['--all'] : ['*', '--all'];
  await write(folder, Object.fromEntries(named.map(name => [name, 'a file\n'])));
  await runGit(folder, 'add', named);
  assert.deepEqual(staged(), named);
  git('reset', '--quiet');

  /* a path out of the repository, and into what git keeps of it, never reaches git */
  await writeFile(join(folder, '..', 'outside.txt'), 'outside\n');
  for (const out of ['../outside.txt', 'docs/../../outside.txt', '.git/config', join(folder, 'a.txt')]) {
    await refusal(runGit(folder, 'add', [out]));
    await refusal(runGit(folder, 'restore', [out]));
    await refusal(runGit(folder, 'clean', [out]));
    await refusal(runGit(folder, 'fileAt', 'HEAD', out));
  }
  assert.equal(await readFile(join(folder, '..', 'outside.txt'), 'utf8'), 'outside\n');

  /* a ref that reads as an option: git is not started, and the repository is as it was */
  const before = git('status', '--porcelain=v2', '--branch') + git('for-each-ref');
  await refusal(runGit(folder, 'switch', '--orphan'));
  await refusal(runGit(folder, 'switch', '-'));
  await refusal(runGit(folder, 'switchDetached', '--force'));
  await refusal(runGit(folder, 'branch', '-D', ''));
  await refusal(runGit(folder, 'branch', 'next', '--force'));
  await refusal(runGit(folder, 'branchDelete', '--all', true));
  await refusal(runGit(folder, 'branchRename', 'main', '-f'));
  await refusal(runGit(folder, 'merge', '--abort'));
  await refusal(runGit(folder, 'rebase', '--exec=touch x'));
  await refusal(runGit(folder, 'reset', 'hard', 'HEAD~1'));
  await refusal(runGit(folder, 'cherryPick', '--abort'));
  await refusal(runGit(folder, 'revert', 'main'));
  await refusal(runGit(folder, 'log', 10, 0, '--all', ''));
  await refusal(runGit(folder, 'log', -1, 0, '', ''));
  await refusal(runGit(folder, 'logAll', 10, -1, ''));
  await refusal(runGit(folder, 'logAll', 10, 0, '../elsewhere'));
  await refusal(runGit(folder, 'containing', '--all'));
  await refusal(runGit(folder, 'containing', 'main'));
  await refusal(runGit(folder, 'outgoing', 'origin/main', '--all'));
  await refusal(runGit(folder, 'fetch', '--upload-pack=touch x'));
  await refusal(runGit(folder, 'fetch', '../elsewhere'));
  await refusal(runGit(folder, 'push', 'origin', 'main', '--delete', false));
  await refusal(runGit(folder, 'push', 'https://elsewhere.example/x.git', 'main', '', false));
  await refusal(runGit(folder, 'pushNew', '--mirror', 'main'));
  await refusal(runGit(folder, 'pushNew', '../elsewhere', 'main'));
  await refusal(runGit(folder, 'pushNew', 'origin', '--all'));
  await refusal(runGit(folder, 'init', '--bare'));
  await refusal(runGit(folder, 'clone', '--upload-pack=touch x', join(folder, 'made')));
  await refusal(runGit(folder, 'clone', 'ext::sh -c "touch x"', join(folder, 'made')));
  await refusal(runGit(folder, 'clone', folder, join(folder, 'made'), '--upload-pack=touch x'));
  await refusal(runGit(folder, 'clone', folder, join(folder, 'made'), 'main..other'));
  await refusal(runGit(folder, 'reset', '--hard' as 'hard', git('rev-parse', 'HEAD').trim()));
  await refusal(runGit(folder, 'mergeGoing', '--quit' as 'abort'));
  await refusal(runGit(folder, 'conflictSide', 'constructor' as 'ours', 'a.txt'));
  await refusal(runGit(folder, 'resolveWith', '--patch' as 'ours', 'a.txt'));
  assert.equal(git('status', '--porcelain=v2', '--branch') + git('for-each-ref'), before);
  assert.deepEqual((await readdir(folder)).sort(), [...named, '.git', 'a.txt', 'docs', 'new.txt']);

  /* what git is asked with a name it does not have is refused by git, in its words */
  const unknown = await said(runGit(folder, 'switch', 'no-such-branch'));
  assert.match(unknown.words, /no-such-branch/);
  assert.equal(unknown.missing, false);
  /* a name git itself has no place for is an answer of the row that checks one */
  assert.equal((await runGit(folder, 'checkName', 'features/next')).code, 0);
  assert.equal((await runGit(folder, 'checkName', 'a.lock.x/y')).code, 0);
  assert.match((await said(runGit(folder, 'checkName', 'HEAD'))).words, /not a valid branch name/);
});

test('a row that reads runs nothing of the repository and takes no lock; one that commits runs its hooks', async () => {
  const { folder, git } = await repository('git-reads');
  /* a program the repository names to be run when its state is read, as a watcher of its files is */
  const marker = join(folder, '..', 'ran.txt');
  const monitor = join(folder, '..', 'monitor.sh');
  await writeFile(monitor, `#!/bin/sh\necho ran >> "${marker.replaceAll('\\', '/')}"\n`);
  await chmod(monitor, 0o755);
  git('config', 'core.fsmonitor', monitor.replaceAll('\\', '/'));
  const ran = async (): Promise<boolean> => !!(await readFile(marker, 'utf8').catch(() => ''));

  const index = (): Promise<Buffer> => readFile(join(folder, '.git', 'index'));
  /* a file whose moment is another one while its content is the same: git would write down that it looked */
  await utimes(join(folder, 'a.txt'), new Date(2020, 1, 1), new Date(2020, 1, 1));
  const before = await index();
  const status = await runGit(folder, 'status', '');
  assert.match(status.out, /^# branch\.oid [0-9a-f]{40}\0# branch\.head main\0/);
  await runGit(folder, 'refs');
  await runGit(folder, 'log', 10, 0, '', 'docs');
  await runGit(folder, 'logAll', 10, 0, '');
  assert.equal(
    (await runGit(folder, 'containing', git('rev-parse', 'HEAD').trim())).out.trim(),
    'refs/heads/main',
    'the branches that have a commit',
  );
  await runGit(folder, 'diff', 'HEAD', 'HEAD', '');
  assert.equal(await ran(), false, 'a row that reads ran what the repository names');
  assert.ok(before.equals(await index()), 'a row that reads wrote the index');
  /* in a terminal both happen, which is what makes the two checks above say something */
  git('status');
  assert.equal(await ran(), true);
  assert.ok(!before.equals(await index()));
  git('config', '--unset', 'core.fsmonitor');

  /* a commit runs the hook git runs for one, with no prompt on a terminal and paths that are literal */
  const hook = join(folder, '.git', 'hooks', 'pre-commit');
  const seen = join(folder, '..', 'seen.txt');
  await mkdir(join(folder, '.git', 'hooks'), { recursive: true });
  await writeFile(
    hook,
    `#!/bin/sh\necho "$GIT_TERMINAL_PROMPT $GIT_LITERAL_PATHSPECS $GIT_OPTIONAL_LOCKS." > "${seen.replaceAll('\\', '/')}"\n`,
  );
  await chmod(hook, 0o755);
  await write(folder, { 'a.txt': 'a changed\n' });
  const message = join(folder, '..', 'message.txt');
  await writeFile(message, 'Change a\n\n--amend is a word of this message\n');
  await runGit(folder, 'add', ['a.txt']);
  /* whatever the program itself was started with: a terminal that lets git ask is not asked */
  const prompting = process.env.GIT_TERMINAL_PROMPT;
  process.env.GIT_TERMINAL_PROMPT = '1';
  try {
    await runGit(folder, 'commit', message, false, ['a.txt']);
  } finally {
    if (prompting === undefined) {
      delete process.env.GIT_TERMINAL_PROMPT;
    } else {
      process.env.GIT_TERMINAL_PROMPT = prompting;
    }
  }
  assert.equal(await readFile(seen, 'utf8'), '0 1 .\n');
  assert.equal(git('log', '-1', '--format=%B').trim(), 'Change a\n\n--amend is a word of this message');
  assert.equal(git('rev-list', '--count', 'HEAD').trim(), '2');

  /* a hook that refuses: the commit is not made, and what the hook said is what git is quoted with, without the name
     and the password of an address in it */
  await writeFile(
    hook,
    '#!/bin/sh\necho "No commit on a Friday. See https://dana:a-pass-phrase@git.example.com/rules" >&2\nexit 1\n',
  );
  await write(folder, { 'a.txt': 'a changed again\n' });
  const no = await said(runGit(folder, 'commit', message, false, ['a.txt']));
  assert.equal(no.words, 'No commit on a Friday. See https://git.example.com');
  assert.equal(git('rev-list', '--count', 'HEAD').trim(), '2');
});

test('where the program was started does not say which repository a row is run in', async () => {
  const { folder } = await repository('git-here');
  const other = await repository('git-elsewhere');
  other.git('switch', '--quiet', '-c', 'another');
  /* each variable is put back by itself: a process.env that is replaced as a whole is not what a later child process
     is given by every version of Node, and the tests after this one would then run their git in the other repository */
  const set = {
    GIT_DIR: join(other.folder, '.git'),
    GIT_WORK_TREE: other.folder,
    GIT_INDEX_FILE: join(other.folder, '.git', 'index'),
  };
  const kept = Object.keys(set).map(name => [name, process.env[name]] as const);
  Object.assign(process.env, set);
  try {
    const where = (await runGit(folder, 'where')).out.split('\n');
    assert.deepEqual(
      where.slice(0, 3),
      [folder, join(folder, '.git'), '.git'].map(at => at.replaceAll('\\', '/')),
    );
    assert.match((await runGit(folder, 'status', '')).out, /^# branch\.oid [0-9a-f]+\0# branch\.head main\0/);
  } finally {
    for (const [name, value] of kept) {
      if (value === undefined) {
        drop(process.env, name);
      } else {
        process.env[name] = value;
      }
    }
  }
  assert.deepEqual(
    Object.keys(set).map(name => process.env[name]),
    kept.map(([, value]) => value),
  );
});

test('what git says is shown without the name and the password of an address', async () => {
  assert.equal(
    withoutSecrets(
      "fatal: unable to access 'https://dana:a-pass-phrase@git.example.com/team/shop.git/': Could not resolve host",
    ),
    "fatal: unable to access 'https://git.example.com': Could not resolve host",
  );
  assert.equal(
    withoutSecrets('remote: denied to https://a-token-of-somebody@git.example.com/shop.git'),
    'remote: denied to https://git.example.com',
  );
  assert.equal(withoutSecrets('ssh://dana:secret@git.example.com:22/shop.git failed'), 'ssh://git.example.com failed');
  /* an address with nothing secret in it is left as it is */
  for (const plain of [
    'fatal: repository https://git.example.com/team/shop.git/ not found',
    'ssh://git@git.example.com/team/shop.git: Permission denied (publickey).',
    'git@git.example.com: Permission denied (publickey).',
    "error: pathspec 'a@b' did not match any file(s) known to git",
  ]) {
    assert.equal(withoutSecrets(plain), plain);
  }

  /* git itself, asked to fetch from an address that holds both and where nothing answers */
  const { folder, git } = await repository('git-secrets');
  git('remote', 'add', 'origin', 'http://dana:a-pass-phrase@127.0.0.1:9/shop.git');
  const no = await said(runGit(folder, 'fetch', 'origin'));
  assert.ok(no.words.length > 0 && !no.words.includes('a-pass-phrase'), no.words);
});

test('a computer without git, and one whose git is too old, say so in words for the git views', async () => {
  const empty = await tempFolder('no-git');
  const kept = process.env.PATH;
  process.env.PATH = empty;
  try {
    const no = await said(runGit(empty, 'version'));
    assert.deepEqual([no.missing, no.words, no.code], [true, NO_GIT, null]);
  } finally {
    process.env.PATH = kept;
  }
  assert.equal(tooOld('git version 2.43.0'), '');
  assert.equal(tooOld('git version 2.38.0.windows.1'), '');
  assert.equal(tooOld('git version 3.0.0'), '');
  assert.equal(tooOld('git version 2.37.9'), 'The git on this computer is 2.37. The program needs git 2.38 or newer.');
  assert.equal(tooOld('git version 1.9.5'), 'The git on this computer is 1.9. The program needs git 2.38 or newer.');
  assert.equal(tooOld('something else'), 'The git on this computer does not say which version it is.');
  assert.equal(tooOld((await runGit(empty, 'version')).out), '', 'the git of this computer is one the program takes');
});

test(
  'a git that ends before it read what it was handed has answered, and the program goes on',
  { skip: process.platform === 'win32' && 'a script cannot stand in for git here' },
  async () => {
    /* a git that closes its input at once: seen in a browser test, where a quick git ended before the program had
       closed what it hands it, and the program stopped on the error of that */
    const stand = await tempFolder('quick-git');
    await writeFile(join(stand, 'git'), '#!/bin/sh\nexec 0<&-\necho answered\n');
    await chmod(join(stand, 'git'), 0o755);
    const kept = process.env.PATH;
    process.env.PATH = stand + delimiter + kept;
    try {
      const paths = Array.from({ length: 40000 }, (_one, at) => `docs/file-${at}.txt`);
      assert.equal((await runGit(stand, 'checkIgnore', paths)).out, 'answered\n');
      /* the input that could not be written is said a moment after the answer */
      await new Promise(next => setTimeout(next, 100));
    } finally {
      process.env.PATH = kept;
    }
  },
);

test('what changes a repository is carried out one at a time, and another repository does not wait for it', async () => {
  const order: string[] = [];
  let open!: () => void;
  const gate = new Promise<void>(done => (open = done));
  const first = changing('/one', async () => {
    order.push('first starts');
    await gate;
    order.push('first ends');
  });
  const failing = changing('/one', () => {
    order.push('second starts');
    return Promise.reject(new Error('refused'));
  });
  const third = changing('/one', () => {
    order.push('third starts');
    return Promise.resolve(3);
  });
  const elsewhere = changing('/two', () => {
    order.push('elsewhere');
    return Promise.resolve();
  });
  await elsewhere;
  assert.deepEqual(order, ['first starts', 'elsewhere']);
  open();
  await first;
  await assert.rejects(failing, /refused/);
  assert.equal(await third, 3);
  assert.deepEqual(order, ['first starts', 'elsewhere', 'first ends', 'second starts', 'third starts']);
});

test('the program starts another program where it runs git, asks git its version, installs git, opens the browser, starts a coding agent and builds the tools of a clone, and never through a shell', async () => {
  const sources: Array<[string, string]> = [];
  const read = async (folder: string): Promise<void> => {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const at = folder + '/' + entry.name;
      if (entry.isDirectory()) {
        await read(at);
      } else if (/\.(ts|mjs)$/.test(entry.name)) {
        sources.push([at, await readFile(at, 'utf8')]);
      }
    }
  };
  await read('src/core/service/workspace');
  await read('src/service');
  await read('src/core/git');
  const starting = sources.filter(([, text]) =>
    /node:child_process|\bexecFile|(?<![.\w])(?:spawn|exec|fork)\(/.test(text),
  );
  assert.deepEqual(starting.map(([at]) => at).sort(), [
    'src/core/git/program/executable.ts',
    'src/core/git/program/install.ts',
    'src/core/git/program/run.ts',
    'src/core/service/workspace/agent/acp.ts',
    'src/core/service/workspace/tools/tool-loading/tools-chosen.ts',
    'src/service/main.ts',
    'src/service/run.mjs',
    'src/service/service-exe.mjs',
  ]);
  const run = present(
    sources.find(([at]) => at === 'src/core/git/program/run.ts'),
    'the one asked of sources',
  )[1];
  assert.equal(run.match(/execFile\(/g)?.length, 1, 'git is started in one place');
  /* where git is looked for it is asked its version and nothing else (git4idea's GitExecutableManager), and an
     installation starts the installer of Git for Windows it checked, or Apple's xcode-select, in one place */
  const executable = present(
    sources.find(([at]) => at === 'src/core/git/program/executable.ts'),
    'the one asked of sources',
  )[1];
  assert.equal(executable.match(/execFile\(/g)?.length, 1, 'git is asked its version in one place');
  assert.match(executable, /execFile\(\s*command,\s*\['--version'\]/);
  const install = present(
    sources.find(([at]) => at === 'src/core/git/program/install.ts'),
    'the one asked of sources',
  )[1];
  assert.equal(install.match(/execFile\(/g)?.length, 1, 'an installer is started in one place');
  assert.deepEqual([...install.matchAll(/\brun\(\s*([\w'-]+)/g)].map(m => m[1]).sort(), ["'xcode-select'", 'file']);
  /* a coding agent a person set (etalii.adp spec 115) is started in one place, with its command and arguments as set */
  const acp = present(
    sources.find(([at]) => at === 'src/core/service/workspace/agent/acp.ts'),
    'the one asked of sources',
  )[1];
  assert.equal(acp.match(/\bspawn\(/g)?.length, 1, 'a coding agent is started in one place');
  /* the tools of the clone npm run application started it on are built again in one place, by the build's own script
     with Node (Reload of Settings > Tools, rebuildOwn) */
  const loading = present(
    sources.find(([at]) => at === 'src/core/service/workspace/tools/tool-loading/tools-chosen.ts'),
    'the one asked of sources',
  )[1];
  assert.equal(loading.match(/\bspawn\(/g)?.length, 1, 'the tools of a clone are built in one place');
  assert.match(loading, /spawn\(\s*process\.execPath,\s*\[\s*join\(from, 'scripts', 'tool-index\.mjs'\)/);
  /* the program itself never has a shell read anything; run.mjs is the script that builds and starts it */
  for (const [at, text] of sources) {
    if (at.endsWith('.ts')) {
      assert.doesNotMatch(text, /shell:|execSync|spawnSync/, at);
    }
  }
});

test('no call of the git contract takes an account, a password or a token of a remote, but the online version’s push its visitor’s token', () => {
  const secret = /pass|token|secret|credential|username|login/i;
  /* the one exception (etalii.adp spec 106, research R5, Plicea's principle IV of 1.2.0): a visitor of the online version
     pushes a repository of their own with a token they type for that push, which the call keeps nowhere; the program
     on a computer leaves credentials to git's credential helper */
  const allowed = new Set(['adp.storage.v1.PushRequest.credential']);
  const seen = new Set<string>();
  const look = (message: DescMessage, where: string): void => {
    if (seen.has(message.typeName)) {
      return;
    }
    seen.add(message.typeName);
    for (const field of message.fields) {
      if (allowed.has(`${message.typeName}.${field.name}`)) {
        continue;
      }
      assert.doesNotMatch(field.name, secret, `${where}: ${field.name}`);
      if (field.message) {
        look(field.message, where);
      }
    }
  };
  for (const method of Object.values(Git.method)) {
    look(method.input, method.name);
  }
  assert.ok(seen.has('adp.storage.v1.CommitRequest') && seen.has('adp.storage.v1.FileRef'));
});
