/* Which package manager installs what a package depends on, and with which node (../manager.ts, ../settings.ts): the one
   the settings name, else the one the project says it uses, each found on the PATH and run without a shell. The pnpm and
   the yarn here are small scripts that write down how they were started, so that nothing is downloaded. */
import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { after, before, test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolCallIo, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { files } from '../../../../ide/ide-io/0.0.1/service/public';
import { processesOf } from '../../../../ide/ide-io/0.0.1/service/processes-of';
import { managerUsed } from '../manager';
import { nodeCalls } from '../public';
import { standIn } from '../../../../../../test/support/stand-in';

const WINDOWS = process.platform === 'win32';
const tool = { kind: { name: 'code-nodejs-project' }, io: { commands: ['node', 'npm', 'pnpm', 'yarn'] } };
const io = standIn<ToolCallIo>({ home: tmpdir(), files, ...processesOf(tool) });
const PATH = process.env.PATH;

let bin = '';
let root = '';
/* writes down the arguments, a variable and what asks no question */
const SCRIPT = (name: string): string =>
  `#!/usr/bin/env node
require('fs').writeFileSync('installed.json', JSON.stringify(['${name}', ...process.argv.slice(2), process.env.GIVEN || '', process.env.COREPACK_ENABLE_DOWNLOAD_PROMPT]));
require('fs').mkdirSync('node_modules', { recursive: true });
`;
before(async () => {
  bin = await mkdtemp(join(tmpdir(), 'plicea-managers-'));
  root = await mkdtemp(join(tmpdir(), 'plicea-managed-'));
  for (const name of ['pnpm', 'yarn']) {
    if (WINDOWS) {
      /* as npm installs one globally: a command file beside its package */
      await mkdir(join(bin, 'node_modules', name), { recursive: true });
      await writeFile(join(bin, `${name}.cmd`), '');
      await writeFile(join(bin, 'node_modules', name, 'package.json'), JSON.stringify({ bin: { [name]: 'run.js' } }));
      await writeFile(join(bin, 'node_modules', name, 'run.js'), SCRIPT(name));
    } else {
      await mkdir(join(bin, 'kept'), { recursive: true });
      await writeFile(join(bin, 'kept', name), SCRIPT(name));
      await chmod(join(bin, 'kept', name), 0o755);
      await symlink(join('kept', name), join(bin, name));
    }
  }
  process.env.PATH = `${bin}${delimiter}${PATH}`;
});
after(async () => {
  process.env.PATH = PATH;
  await rm(bin, { recursive: true, force: true });
  await rm(root, { recursive: true, force: true });
});

const packaged = async (name: string, held: Readonly<Record<string, string>>): Promise<string> => {
  const folder = join(root, name);
  await mkdir(folder, { recursive: true });
  for (const [file, text] of Object.entries({ 'package.json': '{"scripts":{"build":"node -p 1"}}', ...held })) {
    await writeFile(join(folder, file), text);
  }
  return folder;
};

test('a project uses the package manager its package.json names, else that of its nearest lock file, else npm', async () => {
  const named = await packaged('named', { 'package.json': '{"packageManager":"pnpm@10.1.0"}', 'yarn.lock': '' });
  assert.equal(await managerUsed(io, root, named), 'pnpm');
  const locked = await packaged('locked', { 'yarn.lock': '' });
  assert.equal(await managerUsed(io, root, locked), 'yarn');
  /* a package of a workspace has the lock file above it */
  assert.equal(await managerUsed(io, root, await packaged(join('locked', 'one'), {})), 'yarn');
  assert.equal(await managerUsed(io, root, await packaged('plain', {})), 'npm');
  /* what is above the folder of the project says nothing of it */
  assert.equal(await managerUsed(io, join(locked, 'one'), join(locked, 'one')), 'npm');
  assert.equal(
    await managerUsed(io, root, await packaged('other', { 'package.json': '{"packageManager":"x@1"}' })),
    'npm',
  );
});

const hostOf = (folder: string, settings: Readonly<Record<string, string>>): ToolServiceHost =>
  standIn<ToolServiceHost>({
    settingOf: (name: string, key: string) => Promise.resolve(name === 'library-nodejs' ? settings[key] : undefined),
    where: { root, file: join(folder, 'package.json') },
    offered: { ownComputer: true, online: false, processes: true, network: true },
    push: () => undefined,
    io: () => io,
  });
const install = async (folder: string, settings: Readonly<Record<string, string>>): Promise<unknown> => {
  const calls = nodeCalls(tool, { solution: false }) as Record<
    string,
    ToolCall<Record<string, never>, { ok: boolean; tail: string }>
  >;
  const done = await calls.install?.run({}, hostOf(folder, settings));
  assert.equal(done?.ok, true, done?.tail);
  return JSON.parse(await readFile(join(folder, 'installed.json'), 'utf8'));
};
const variables = JSON.stringify([{ id: '1', name: 'GIVEN', value: 'mine' }]);

test('the dependencies are installed with the package manager of the project, with the variables of the settings', async () => {
  const folder = await packaged('with-pnpm', { 'pnpm-lock.yaml': '' });
  assert.deepEqual(await install(folder, { variables }), ['pnpm', 'install', 'mine', '0']);
});

test('the package manager of the settings goes before that of the project', async () => {
  const folder = await packaged('with-yarn', { 'pnpm-lock.yaml': '' });
  assert.deepEqual(await install(folder, { packageManager: 'yarn' }), ['yarn', 'install', '', '0']);
});

test('the node of the settings is the one that runs, and one that is not there is refused in words', async () => {
  const folder = await packaged('with-node', { 'yarn.lock': '' });
  if (!WINDOWS) {
    /* a folder with this node, called by a script that says it was, and without a yarn, which is then found further on */
    const own = join(root, 'own');
    await mkdir(own);
    await writeFile(join(own, 'node'), `#!/bin/sh\nGIVEN=own exec '${process.execPath}' "$@"\n`);
    await chmod(join(own, 'node'), 0o755);
    assert.deepEqual(await install(folder, { program: own }), ['yarn', 'install', 'own', '0']);
  }
  await assert.rejects(install(folder, { program: join(root, 'nowhere') }), /leads to no program called node/);
});

test('npm is found beside node', async () => {
  const folder = await packaged('with-npm', { 'package.json': '{"name":"with-npm","version":"1.0.0"}' });
  await writeFile(join(folder, 'installed.json'), '"npm"');
  assert.equal(await install(folder, {}), 'npm');
  assert.ok((await files.about(join(folder, 'package-lock.json'))).isFile());
});
