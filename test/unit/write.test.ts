/* Prepared changes and the journal (FR-019; research R10): a command is checked as a whole before anything is changed,
   carried out in a fixed order, taken back where a step fails or the program stopped midway, and taken back again by
   Undo unless a file changed since. */
import assert from 'node:assert/strict';
import { chmod, lstat, mkdir, readdir, readFile, readlink, rename, stat, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { Roots } from '../../src/core/service/workspace/files/paths';
import { renameSoon, renaming } from '../../src/core/service/workspace/files/rename';
import { versionOf } from '../../src/core/service/workspace/files/text';
import { Changes } from '../../src/core/service/workspace/files/write/changes';
import { Stopped, type Step } from '../../src/core/service/workspace/files/write';
import { tempFolder, write } from './on-disk';
import { Refused } from '../../src/core/storage/backend';
import { refused } from './support';
import { standIn } from '../support/stand-in';

const bytes = (text: string): Uint8Array => Buffer.from(text, 'utf8');
const version = (text: string): string => versionOf(bytes(text));

const FILES = {
  '.adp': 'id: root0000\n',
  'a.md': '# A\n',
  'old.md': '# Old\n',
  'keep.md': '# Keep\n',
  'part/.adp': 'id: part0000\n',
  'part/inner.md': '# Inner\n',
  'part/deep/leaf.md': '# Leaf\n',
};
/* a command that does one of everything, given in another order than it is carried out in */
const COMMAND: Step[] = [
  { do: 'remove', path: 'old.md' },
  { do: 'remove', path: 'moved/deep' },
  { do: 'write', path: 'docs/new.md', bytes: bytes('# New\n'), base: null },
  { do: 'write', path: '.adp', bytes: bytes('id: root0000\nname: "Changed"\n'), base: version(FILES['.adp']) },
  { do: 'write', path: 'moved/.adp', bytes: bytes('id: part0000\nname: "Moved"\n'), base: version(FILES['part/.adp']) },
  { do: 'rename', from: 'a.md', to: 'docs/a.md' },
  { do: 'rename', from: 'part', to: 'moved' },
  { do: 'folder', path: 'docs' },
];
const AFTER = {
  '.adp': 'id: root0000\nname: "Changed"\n',
  docs: null,
  'docs/a.md': '# A\n',
  'docs/new.md': '# New\n',
  'keep.md': '# Keep\n',
  moved: null,
  'moved/.adp': 'id: part0000\nname: "Moved"\n',
  'moved/inner.md': '# Inner\n',
};

/* everything under a folder: a file with its text, a folder with nothing, a link with where it leads */
async function held(folder: string, under = ''): Promise<Record<string, string | null>> {
  const found: Record<string, string | null> = {};
  for (const entry of (await readdir(join(folder, under), { withFileTypes: true })).sort((a, b) =>
    a.name < b.name ? -1 : 1,
  )) {
    const path = under ? `${under}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) {
      found[path] = '-> ' + (await readlink(join(folder, path)));
    } else if (entry.isDirectory()) {
      found[path] = null;
      Object.assign(found, await held(folder, path));
    } else {
      found[path] = await readFile(join(folder, path), 'utf8');
    }
  }
  return found;
}
const before = (): Record<string, string | null> => ({
  ...FILES,
  part: null,
  'part/deep': null,
});
const sorted = (files: Record<string, string | null>): Array<[string, string | null]> =>
  Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1));

async function project(fault?: (step: number) => void, run?: string) {
  const home = await tempFolder('write');
  const folder = join(home, 'project');
  const journals = join(home, 'data', 'journal');
  await write(folder, FILES);
  const roots = await Roots.of(folder);
  const changes = (failing = fault, as = run): Changes =>
    new Changes(journals, path => roots.resolve(folder, path), failing, as);
  return { folder, journals, changes, home };
}
const journalsIn = (folder: string): Promise<string[]> => readdir(folder).catch(() => []);

test('a command is carried out as a whole, in a fixed order whatever order its steps are given in', async () => {
  const { folder, changes, journals } = await project();
  const done = await changes().carryOut('Change everything', COMMAND);
  assert.deepEqual(sorted(await held(folder)), sorted(AFTER));
  assert.deepEqual(
    done.steps.map(step => step.do),
    ['folder', 'rename', 'rename', 'write', 'write', 'write', 'remove', 'remove'],
  );
  assert.deepEqual([...done.touched].sort(), [
    '.adp',
    'a.md',
    'docs',
    'docs/a.md',
    'docs/new.md',
    'moved',
    'moved/.adp',
    'moved/deep',
    'old.md',
    'part',
  ]);
  /* its journal is kept for Undo, and holds no text of a file that was written */
  assert.equal((await journalsIn(journals)).length, 1);
  const journal = await readFile(join(done.journal, 'journal.json'), 'utf8');
  assert.equal(journal.includes('# New'), false);
});

test('every step is checked before anything is changed, and a command that cannot be carried out changes nothing', async () => {
  const cases: Array<[code: string, steps: Step[]]> = [
    /* a file that is another version than the one the step was worked out from */
    [
      'conflict',
      [...COMMAND.slice(0, 3), standIn<Step>({ ...COMMAND[3], base: version('another\n') }), ...COMMAND.slice(4)],
    ],
    ['conflict', [...COMMAND, { do: 'write', path: 'gone.md', bytes: bytes('x'), base: version('x') }]],
    /* a new file where one is, also under a name that only differs after a rename */
    ['taken', [...COMMAND, { do: 'write', path: 'keep.md', bytes: bytes('x'), base: null }]],
    ['taken', [...COMMAND, { do: 'rename', from: 'keep.md', to: 'old.md' }]],
    ['gone', [...COMMAND, { do: 'rename', from: 'nowhere.md', to: 'somewhere.md' }]],
    ['gone', [...COMMAND, { do: 'remove', path: 'nowhere.md' }]],
    ['invalid', [...COMMAND, { do: 'folder', path: 'part' }]],
    ['invalid', [...COMMAND, { do: 'folder', path: 'no/such/folder' }]],
    ['invalid', [...COMMAND, { do: 'write', path: 'no/such/file.md', bytes: bytes('x'), base: null }]],
    ['invalid', [...COMMAND, { do: 'rename', from: 'keep.md', to: 'no/such/keep.md' }]],
    /* a path that leaves the project */
    ['outside', [...COMMAND, { do: 'write', path: '../escaped.md', bytes: bytes('x'), base: null }]],
    ['outside', [...COMMAND, { do: 'rename', from: 'keep.md', to: '../keep.md' }]],
    ['outside', [...COMMAND, { do: 'remove', path: '..' }]],
  ];
  const { folder, changes, journals, home } = await project();
  for (const [code, steps] of cases) {
    assert.equal((await refused(changes().carryOut('A command', steps))).code, code, JSON.stringify(steps.at(-1)));
    assert.deepEqual(sorted(await held(folder)), sorted(before()), code);
    assert.deepEqual(await journalsIn(journals), []);
  }
  /* and nothing was written beside the project */
  assert.deepEqual(
    (await readdir(home)).filter(name => name !== 'data'),
    ['project'],
  );
});

test('where a step fails the steps before it are taken back, and nothing is changed', async () => {
  for (let failing = 0; failing < COMMAND.length; failing++) {
    const { folder, changes, journals } = await project(step => {
      if (step === failing) {
        throw new Error('the disk is full');
      }
    });
    const error = await refused(changes().carryOut('Change everything', COMMAND));
    assert.equal(error.code, 'failed', `step ${failing}`);
    assert.match(
      error.message,
      /Change everything could not be carried out, and nothing was changed\. the disk is full/,
    );
    assert.deepEqual(sorted(await held(folder)), sorted(before()), `step ${failing}`);
    assert.deepEqual(await journalsIn(journals), [], `step ${failing}`);
  }
});

test('a command the program stopped in the middle of is taken back when the project is opened again', async () => {
  for (let stopping = 0; stopping <= COMMAND.length; stopping++) {
    const { folder, changes, journals } = await project(step => {
      if (step === stopping) {
        throw new Stopped();
      }
    }, 'the first run');
    if (stopping < COMMAND.length) {
      await assert.rejects(changes().carryOut('Change everything', COMMAND), Stopped);
      assert.equal((await journalsIn(journals)).length, 1);
      /* the program that is still running leaves its own journal alone */
      assert.deepEqual(await changes().recover(), []);
      assert.equal((await journalsIn(journals)).length, 1);
      /* the next run takes it back, and says which command it was */
      assert.deepEqual(await changes(undefined, 'the next run').recover(), ['Change everything']);
      assert.deepEqual(sorted(await held(folder)), sorted(before()), `step ${stopping}`);
    } else {
      /* a command that was carried out stays as it is: its journal is of a session that is over */
      await changes().carryOut('Change everything', COMMAND);
      assert.deepEqual(await changes(undefined, 'the next run').recover(), []);
      assert.deepEqual(sorted(await held(folder)), sorted(AFTER));
    }
    assert.deepEqual(await journalsIn(journals), [], `step ${stopping}`);
  }
});

test('what somebody changed after the program stopped is left as they made it, and the rest is taken back', async () => {
  const { folder, changes } = await project(step => {
    if (step === COMMAND.length - 1) {
      throw new Stopped();
    }
  }, 'the first run');
  await assert.rejects(changes().carryOut('Change everything', COMMAND), Stopped);
  /* a file the command changed, and one it made, each edited since */
  await writeFile(join(folder, '.adp'), 'id: mine0000\n');
  await writeFile(join(folder, 'docs/new.md'), '# Mine\n');
  assert.deepEqual(await changes(undefined, 'the next run').recover(), ['Change everything']);
  assert.deepEqual(
    sorted(await held(folder)),
    sorted({ ...before(), '.adp': 'id: mine0000\n', docs: null, 'docs/new.md': '# Mine\n' }),
  );
});

test('a journal that was never written whole is of a command that changed nothing, and is removed', async () => {
  const { folder, changes, journals } = await project();
  await write(journals, { 'an-earlier-run-1/journal.json': '{"label": "Half a jour' });
  await mkdir(join(journals, 'an-earlier-run-2'));
  assert.deepEqual(await changes().recover(), []);
  assert.deepEqual(await journalsIn(journals), []);
  assert.deepEqual(sorted(await held(folder)), sorted(before()));
});

test('a command that was carried out is taken back as a whole', async () => {
  const { folder, changes, journals } = await project();
  const done = await changes().carryOut('Change everything', COMMAND);
  await changes().takeBack(done);
  assert.deepEqual(sorted(await held(folder)), sorted(before()));
  assert.deepEqual(await journalsIn(journals), []);
  /* and carried out again, as Redo does */
  const again = await changes().carryOut(done.label, done.steps);
  assert.deepEqual(sorted(await held(folder)), sorted(AFTER));
  await changes().takeBack(again);
  assert.deepEqual(sorted(await held(folder)), sorted(before()));
});

test('a command is not taken back when a file it touched changed since, and says which', async () => {
  const since: Array<[what: string, change: (folder: string) => Promise<unknown>, names: string]> = [
    ['a file it wrote was edited', folder => writeFile(join(folder, 'docs/new.md'), '# Edited\n'), 'docs/new.md'],
    ['a file it changed was edited', folder => writeFile(join(folder, '.adp'), 'id: other000\n'), '.adp'],
    ['a file it removed is there again', folder => writeFile(join(folder, 'old.md'), '# Again\n'), 'old.md'],
    ['a file it moved is where it was again', folder => writeFile(join(folder, 'a.md'), '# Another A\n'), 'a.md'],
    ['a folder it moved is gone', folder => rename(join(folder, 'moved'), join(folder, 'elsewhere')), 'moved'],
  ];
  for (const [what, change, names] of since) {
    const { folder, changes } = await project();
    const done = await changes().carryOut('Change everything', COMMAND);
    await change(folder);
    const after = await held(folder);
    const error = await refused(changes().takeBack(done));
    assert.equal(error.code, 'changed', what);
    assert.equal(
      error.message,
      `Change everything cannot be taken back: ${names} changed since. Nothing was changed.`,
      what,
    );
    assert.deepEqual(sorted(await held(folder)), sorted(after), what);
  }
});

test('a file is written whole, with the rights it had, and a link in the file system is itself what is renamed and removed', async () => {
  const { folder, changes } = await project();
  await chmod(join(folder, 'a.md'), 0o755);
  /* the rights the file has now: all of them where the system keeps them, and on Windows what it keeps of them */
  const rights = (await stat(join(folder, 'a.md'))).mode & 0o777;
  if (process.platform !== 'win32') {
    assert.equal(rights, 0o755);
  }
  await symlink('keep.md', join(folder, 'link.md'));
  await symlink('keep.md', join(folder, 'other-link.md'));
  const done = await changes().carryOut('Write and rename', [
    { do: 'write', path: 'a.md', bytes: bytes('# A, changed\n'), base: version(FILES['a.md']) },
    { do: 'rename', from: 'link.md', to: 'renamed-link.md' },
    { do: 'remove', path: 'other-link.md' },
  ]);
  assert.equal((await stat(join(folder, 'a.md'))).mode & 0o777, rights);
  /* the file the links lead to is where it was, and as it was */
  assert.equal((await lstat(join(folder, 'renamed-link.md'))).isSymbolicLink(), true);
  assert.equal(await readFile(join(folder, 'keep.md'), 'utf8'), '# Keep\n');
  assert.equal((await held(folder))['other-link.md'], undefined);
  /* nothing is left beside the files */
  assert.deepEqual(
    Object.keys(await held(folder)).filter(path => path.includes('.tmp')),
    [],
  );
  await changes().takeBack(done);
  assert.deepEqual(
    sorted(await held(folder)),
    sorted({ ...before(), 'link.md': '-> keep.md', 'other-link.md': '-> keep.md' }),
  );
  assert.equal((await stat(join(folder, 'a.md'))).mode & 0o777, rights);
});

test('a file another program holds open for a moment, as on Windows, is renamed a moment later: a command and Undo land all the same', async () => {
  const { folder, changes } = await project();
  const was = { ...renaming };
  const busy = (from: string, to: string): Error =>
    Object.assign(new Error(`EPERM: operation not permitted, rename '${from}' -> '${to}'`), { code: 'EPERM' });
  const asked = new Map<string, number>();
  let refusals = 0;
  let calls = 0;
  try {
    /* the system refuses every rename twice before it lets it be */
    renaming.again = true;
    renaming.waits = [1, 1, 1];
    renaming.rename = async (from, to) => {
      const times = asked.get(`${from}\n${to}`) ?? 0;
      asked.set(`${from}\n${to}`, times + 1);
      if (times < 2) {
        refusals++;
        throw busy(from, to);
      }
      return rename(from, to);
    };
    const done = await changes().carryOut('Change everything', COMMAND);
    assert.deepEqual(sorted(await held(folder)), sorted(AFTER));
    const carried = refusals;
    await changes().takeBack(done);
    assert.deepEqual(sorted(await held(folder)), sorted(before()));
    /* every rename there is was refused twice: of the journal, of the two that are renamed, of the three that are
       written and of the two that are removed, and taken back of all but the file that was new */
    assert.deepEqual(
      [carried, refusals - carried],
      [18, 12],
      'A rename of the command or of Undo was not refused twice.',
    );

    /* what the system goes on refusing is refused in its words, after the tries there are, and nothing is changed */
    renaming.rename = (from, to) => {
      calls++;
      return Promise.reject(busy(from, to));
    };
    await assert.rejects(
      changes().carryOut('Edit a.md', [
        { do: 'write', path: 'a.md', bytes: bytes('# Another\n'), base: version(FILES['a.md']) },
      ]),
      /EPERM: operation not permitted/,
    );
    assert.deepEqual(sorted(await held(folder)), sorted(before()));
    calls = 0;
    await assert.rejects(renameSoon(join(folder, 'a.md'), join(folder, 'b.md')), /EPERM/);
    assert.equal(calls, 4, 'A rename the system goes on refusing is tried once and three times again.');

    /* what the system says for another reason is not tried again */
    calls = 0;
    renaming.rename = () => {
      calls++;
      return Promise.reject(Object.assign(new Error('ENOENT: no such file or directory'), { code: 'ENOENT' }));
    };
    await assert.rejects(renameSoon(join(folder, 'none.md'), join(folder, 'b.md')), /ENOENT/);
    assert.equal(calls, 1);

    /* and a system that has no such moment means what it says the first time */
    calls = 0;
    renaming.again = false;
    renaming.rename = (from, to) => {
      calls++;
      return Promise.reject(busy(from, to));
    };
    await assert.rejects(renameSoon(join(folder, 'a.md'), join(folder, 'b.md')), /EPERM/);
    assert.equal(calls, 1);
  } finally {
    Object.assign(renaming, was);
  }
});

test('a command with a step on a path that is not to be written is refused before anything is changed', async () => {
  const { folder, journals } = await project();
  const roots = await Roots.of(folder);
  /* what is under part is somebody else's, as what a link brings is */
  const changes = new Changes(
    journals,
    path => roots.resolve(folder, path),
    undefined,
    undefined,
    path => {
      if (path === 'part' || path.startsWith('part/')) {
        throw new Refused('read-only', 'Read-only, from Part');
      }
    },
  );
  const commands: Step[][] = [
    [
      { do: 'write', path: 'new.md', bytes: bytes('# New\n'), base: null },
      { do: 'write', path: 'part/new.md', bytes: bytes('# New\n'), base: null },
    ],
    [{ do: 'remove', path: 'part/inner.md' }],
    [{ do: 'rename', from: 'a.md', to: 'part/a.md' }],
    [{ do: 'rename', from: 'part/inner.md', to: 'inner.md' }],
    [{ do: 'folder', path: 'part/more' }],
  ];
  for (const steps of commands) {
    const answer = await refused(changes.carryOut('Change it', steps));
    assert.deepEqual([answer.code, answer.message], ['read-only', 'Read-only, from Part']);
  }
  assert.deepEqual(sorted(await held(folder)), sorted(before()));
  assert.deepEqual(await journalsIn(journals), []);
  /* and what is beside it is written as ever */
  await changes.carryOut('Change it', [{ do: 'write', path: 'new.md', bytes: bytes('# New\n'), base: null }]);
  assert.equal(await readFile(join(folder, 'new.md'), 'utf8'), '# New\n');
});

test('a rename after the rename of its folder names the file where that one moved it, as the project file of a .NET project that was renamed', async () => {
  const { folder, changes } = await project();
  await changes().carryOut('Rename a project', [
    { do: 'rename', from: 'part', to: 'moved' },
    { do: 'rename', from: 'moved/inner.md', to: 'moved/moved.md' },
  ]);
  const after = await held(folder);
  assert.equal(after['moved/moved.md'], '# Inner\n');
  assert.equal(after['moved/inner.md'], undefined);
  assert.equal(after['part/inner.md'], undefined);
});
