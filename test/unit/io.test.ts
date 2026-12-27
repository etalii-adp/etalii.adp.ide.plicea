/* The files face of the IDE's input and output (etalii.adp spec 116, FR-006, part E): a tool's backend reads a file by
   an absolute path the program gave it, and a path that is not one, or that steps up out of where it leads, is
   refused before the disk is asked. */
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { files } from '../../src/tools/ide/ide-io/0.0.1/service/public';
import { networkOf, offerIo, processesOf } from '../../src/tools/ide/ide-io/0.0.1/service/processes-of';

test('a file is read, and asked about, by the absolute path the program gave', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'adp-io-'));
  await writeFile(join(folder, 'a.txt'), 'held');
  assert.equal((await files.read(join(folder, 'a.txt'))).toString('utf8'), 'held');
  assert.ok((await files.about(join(folder, 'a.txt'))).isFile());
  assert.equal(await files.real(folder), await files.real(await files.real(folder)));
});

test('a relative path, or one that steps up out of where it leads, is refused before the disk is asked', async () => {
  for (const path of ['a.txt', './a.txt', `${tmpdir()}/../etc/passwd`, `${tmpdir()}/x/../../etc`]) {
    for (const ask of [files.read, files.about, files.real]) {
      await assert.rejects(async () => ask(path), /is no path the program gave/, path);
    }
  }
});

/* a tool that declares one command and one host, as its tool.ts says */
const DECLARING = { kind: { called: 'knowledge-example' }, io: { commands: ['node'], hosts: ['example.org'] } };

test('a tool runs a command it declares, with its arguments as a list, in a folder inside the root it names', async () => {
  const root = await mkdtemp(join(tmpdir(), 'adp-io-run-'));
  const ran = await processesOf(DECLARING).run('node', ['-e', 'process.stdout.write(process.cwd())'], { root });
  assert.equal(ran.code, 0);
  assert.equal(ran.out, await files.real(root));
  /* no shell: what would be a second command to a shell is one argument */
  const quoted = await processesOf(DECLARING).run(
    'node',
    ['-e', 'process.stdout.write(process.argv[1])', 'a; echo b'],
    {
      root,
    },
  );
  assert.equal(quoted.out, 'a; echo b');
});

test(
  'what is written to a command that no longer listens is lost, and Plicea runs on',
  { skip: process.platform === 'win32' },
  async () => {
    const root = await mkdtemp(join(tmpdir(), 'adp-io-write-'));
    const code = await new Promise<number>((ended, failed) => {
      const started = processesOf(DECLARING).start(
        'node',
        ['-e', "require('node:fs').closeSync(0); console.log('deaf'); setTimeout(() => {}, 300)"],
        { root, input: true },
        { out: () => void started.then(({ write }) => write?.('nobody reads this')), exit: ended },
      );
      started.catch(failed);
    });
    assert.equal(code, 0);
  },
);

test('a command a tool does not declare, a folder outside its root and a host that offers none are refused', async () => {
  const root = await mkdtemp(join(tmpdir(), 'adp-io-root-'));
  await assert.rejects(processesOf(DECLARING).run('git', ['--version'], { root }), /does not declare/);
  await assert.rejects(processesOf({}).run('node', ['--version'], { root }), /does not declare/);
  await assert.rejects(processesOf(DECLARING).run('node', ['--version'], { root, cwd: tmpdir() }), /outside/);
  await assert.rejects(processesOf(DECLARING).run('node', ['--version'], { root: 'relative' }), /no path the program/);
  offerIo({ processes: false, network: true });
  try {
    await assert.rejects(processesOf(DECLARING).run('node', ['--version'], { root }), /runs no commands/);
  } finally {
    offerIo({ processes: true, network: true });
  }
});

test('a tool asks a host it declares over https alone; another host, http and a host that offers none are refused', async () => {
  await assert.rejects(networkOf(DECLARING).ask('https://elsewhere.example/'), /does not declare/);
  await assert.rejects(networkOf({}).ask('https://example.org/'), /does not declare/);
  await assert.rejects(networkOf(DECLARING).ask('http://example.org/'), /not https/);
  await assert.rejects(networkOf(DECLARING).ask('no address'), /no address/);
  offerIo({ processes: true, network: false });
  try {
    await assert.rejects(networkOf(DECLARING).ask('https://example.org/'), /reaches no network/);
  } finally {
    offerIo({ processes: true, network: true });
  }
});
