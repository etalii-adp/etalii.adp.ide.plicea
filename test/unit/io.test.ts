/* The files face of the IDE's input and output (etalii.adp spec 116, FR-006, part E): a tool's backend reads a file by
   an absolute path the program gave it, and a path that is not one, or that steps up out of where it leads, is
   refused before the disk is asked. */
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { files } from '../../src/tools/ide/ide-io/service/public';

test('a file is read, and asked about, by the absolute path the program gave', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'adp-io-'));
  await writeFile(join(folder, 'a.txt'), 'held');
  assert.equal((await files.read(join(folder, 'a.txt'))).toString('utf8'), 'held');
  assert.ok((await files.about(join(folder, 'a.txt'))).isFile());
  assert.equal(await files.real(folder), await files.real(await files.real(folder)));
});

test('a relative path, or one that steps up out of where it leads, is refused before the disk is asked', async () => {
  for (const path of ['a.txt', './a.txt', `${tmpdir()}/../etc/passwd`, `${tmpdir()}/x/../../etc`])
    for (const ask of [files.read, files.about, files.real])
      await assert.rejects(async () => ask(path), /is no path the program gave/, path);
});
