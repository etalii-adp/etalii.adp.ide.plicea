/* Which git, npm, tar and ffmpeg the scripts of the build run (scripts/programs.mjs): what a variable says, the fixed
   place, the PATH, and never one of the folder a script runs in. */
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, relative } from 'node:path';
import { test, type TestContext } from 'node:test';
import { programOf, runProgram } from '../../scripts/programs.mjs';

const posix = { skip: process.platform === 'win32' ? 'the files of POSIX' : false };

function folder(t: TestContext): string {
  const at = mkdtempSync(join(tmpdir(), 'plicea-programs-'));
  t.after(() => {
    rmSync(at, { recursive: true, force: true });
  });
  return at;
}
function program(at: string, name: string): string {
  mkdirSync(at, { recursive: true });
  const file = join(at, name);
  writeFileSync(file, '#!/bin/sh\necho here\n');
  chmodSync(file, 0o755);
  return file;
}

test('the first program on the PATH is run by its whole path', posix, t => {
  const at = folder(t);
  const file = program(join(at, 'two'), 'ffmpeg');
  program(join(at, 'three'), 'ffmpeg');
  const PATH = [join(at, 'one'), join(at, 'two'), join(at, 'three')].join(delimiter);
  assert.deepEqual(programOf('ffmpeg', { platform: 'linux', env: { PATH } }), { command: file, before: [] });
});

test('a folder of the PATH without its root is passed over, and so is a file that is no program', posix, t => {
  const at = folder(t);
  program(join(at, 'bin'), 'ffmpeg');
  mkdirSync(join(at, 'plain'));
  writeFileSync(join(at, 'plain', 'ffmpeg'), 'text');
  const PATH = ['.', '', relative(process.cwd(), join(at, 'bin')), join(at, 'plain')].join(delimiter);
  assert.equal(programOf('ffmpeg', { platform: 'linux', env: { PATH } }), undefined);
});

test('a variable says which one is run, and is refused where it leads to none', posix, t => {
  const at = folder(t);
  const file = program(at, 'my-git');
  assert.deepEqual(programOf('git', { platform: 'linux', env: { PLICEA_GIT: file } }), { command: file, before: [] });
  for (const said of [join(at, 'none'), 'git', at]) {
    assert.throws(() => programOf('git', { platform: 'linux', env: { PLICEA_GIT: said } }), /PLICEA_GIT says/);
  }
});

test('tar is taken from its fixed place before the PATH', posix, t => {
  const at = folder(t);
  program(at, 'tar');
  const found = programOf('tar', { platform: 'linux', env: { PATH: at } });
  assert.ok(found && !found.command.startsWith(at), found?.command);
});

test('npm is run by node: the one the PATH leads to, else the one beside node', posix, t => {
  const at = folder(t);
  const packaged = (modules: string): string => {
    const script = program(join(modules, 'npm', 'bin'), 'npm-cli.js');
    writeFileSync(join(modules, 'npm', 'package.json'), JSON.stringify({ bin: { npm: 'bin/npm-cli.js' } }));
    return script;
  };
  const own = packaged(join(at, 'own', 'lib', 'node_modules'));
  const beside = packaged(join(at, 'node', 'lib', 'node_modules'));
  mkdirSync(join(at, 'own', 'bin'));
  symlinkSync(own, join(at, 'own', 'bin', 'npm'));
  const node = join(at, 'node', 'bin', 'node');
  const env = { PATH: join(at, 'own', 'bin') };
  assert.deepEqual(programOf('npm', { platform: 'linux', env, node }), { command: node, before: [own] });
  assert.deepEqual(programOf('npm', { platform: 'linux', env: {}, node }), { command: node, before: [beside] });
});

test('git and npm of this computer run, and a program that is not there says so', () => {
  for (const name of ['git', 'npm']) {
    const ran = runProgram(name, ['--version'], { encoding: 'utf8' });
    assert.equal(ran.status, 0, name);
    assert.match(String(ran.stdout), /\d+\.\d+/);
  }
  const none = runProgram('plicea-none', []);
  assert.equal(none.status, null);
  assert.match(none.error?.message ?? '', /plicea-none is not found/);
});
