/* The files of the computer are read and written by paths that do not climb (src/core/files.ts for the
   program, scripts/files.mjs for the scripts). */
import assert from 'node:assert/strict';
import { constants, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { inFolder, mayUse, openToRead, readBytes, readBytesNow, readText, writeTo } from '../../src/core/files.ts';
import * as scripts from '../../scripts/files.mjs';

const top = mkdtempSync(join(tmpdir(), 'plicea-files-'));
const project = join(top, 'project');
mkdirSync(join(project, 'notes'), { recursive: true });
writeFileSync(join(top, 'secret.txt'), 'secret');
writeFileSync(join(project, 'a..b.txt'), 'open');
test.after(() => {
  rmSync(top, { recursive: true, force: true });
});

const CLIMBING = [`${project}/../secret.txt`, `${project}\\..\\secret.txt`, `${project}/notes/../../secret.txt`];
const refused = /climbs out of its folder/;

test('a path that climbs is refused, whatever is done with the file', async () => {
  for (const path of CLIMBING) {
    await assert.rejects(readText(path), refused);
    await assert.rejects(readBytes(path), refused);
    await assert.rejects(writeTo(path, 'changed'), refused);
    await assert.rejects(openToRead(path), refused);
    await assert.rejects(mayUse(path, constants.R_OK), refused);
    assert.throws(() => readBytesNow(path), refused);
    await assert.rejects(scripts.readText(path), refused);
    await assert.rejects(scripts.writeText(path, 'changed'), refused);
    assert.throws(() => scripts.readTextNow(path), refused);
    assert.throws(() => scripts.readBytesNow(path), refused);
    assert.throws(() => {
      scripts.writeTextNow(path, 'changed');
    }, refused);
  }
  assert.equal(readFileSync(join(top, 'secret.txt'), 'utf8'), 'secret');
});

test('a name that climbs is refused before joining hides it', () => {
  for (const name of ['..', '../secret.txt', 'notes/../../secret.txt', '..\\secret.txt']) {
    assert.throws(() => inFolder(project, name), refused);
  }
  assert.equal(inFolder(project, 'notes', 'one.txt'), join(project, 'notes', 'one.txt'));
});

test('any other path is read and written, two dots in a name included', async () => {
  const path = inFolder(project, 'a..b.txt');
  assert.equal(await readText(path), 'open');
  assert.equal((await readBytes(path)).toString(), 'open');
  await writeTo(path, 'written');
  assert.equal(readBytesNow(path).toString(), 'written');
  assert.equal(await scripts.readText(path), 'written');
  await mayUse(path, constants.R_OK);
  await (await openToRead(path)).close();
});
