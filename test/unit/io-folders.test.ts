/* What ide-io offers a tool of a folder beside reading a file (etalii.adp spec 119, contracts/tool-calls.md): what it
   holds, a file from a byte on, and what changes in it; and a command named by a path to the program it declares. */
import assert from 'node:assert/strict';
import { appendFile, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { files } from '../../src/tools/ide/ide-io/0.0.1/service/public';
import { offerIo, processesOf } from '../../src/tools/ide/ide-io/0.0.1/service/processes-of';

test('a folder is listed, a file read from a byte on, and a relative path or one with a step up refused', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'io-folders-'));
  await mkdir(join(folder, 'project'));
  await writeFile(join(folder, 'a.jsonl'), 'one\n');
  const listed = await files.list(folder);
  assert.deepEqual(listed.map(one => [one.name, one.folder]).sort(), [
    ['a.jsonl', false],
    ['project', true],
  ]);
  await appendFile(join(folder, 'a.jsonl'), 'two\n');
  assert.equal(String(await files.readFrom(join(folder, 'a.jsonl'), 4)), 'two\n');
  assert.equal((await files.readFrom(join(folder, 'a.jsonl'), 100)).length, 0);
  assert.equal(String(await files.readFrom(join(folder, 'a.jsonl'), 4, 2)), 'tw');
  await assert.rejects(files.list('relative'));
  await assert.rejects(files.list(join(folder, '..', 'x')));
});

test('what changes in a folder is told, once for changes close together, until it is let go', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'io-watch-'));
  const told: string[][] = [];
  const stop = files.watch(folder, names => told.push(names));
  await writeFile(join(folder, 's1.jsonl'), 'x');
  await writeFile(join(folder, 's2.jsonl'), 'y');
  for (let waited = 0; !told.length && waited < 3000; waited += 50) {
    await new Promise(done => setTimeout(done, 50));
  }
  assert.ok(told.length >= 1, 'nothing was told');
  assert.ok(told.flat().includes('s1.jsonl'));
  stop();
  const before = told.length;
  await writeFile(join(folder, 's3.jsonl'), 'z');
  await new Promise(done => setTimeout(done, 600));
  assert.equal(told.length, before);
});

test('a command named by a path to the program a tool declares is that command; any other path is refused', async () => {
  offerIo({ processes: true, network: true });
  const folder = await mkdtemp(join(tmpdir(), 'io-command-'));
  const run = processesOf({ kind: { called: 'tool' }, io: { commands: ['claude'] } }).run;
  await assert.rejects(run(join(folder, 'evil'), [], { root: folder }), /does not declare/);
  await assert.rejects(run('evil', [], { root: folder }), /does not declare/);
  /* the declared program by a path: it is run, and answers that it is not there */
  const ran = await run(join(folder, 'claude'), ['--version'], { root: folder });
  assert.notEqual(ran.code, 0);
});
