/* What cargo is started with by the settings of Rust (../settings.ts): the program they name, the profile where a call
   gives none, the toolchain and the environment variables. The cargo here writes down how it was started. */
import assert from 'node:assert/strict';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolCallIo, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { files } from '../../../../ide/ide-io/0.0.1/service/public';
import { processesOf } from '../../../../ide/ide-io/0.0.1/service/processes-of';
import { cargoCalls } from '../public';
import { standIn } from '../../../../../../test/support/stand-in';

const skip = process.platform === 'win32';
const tool = { kind: { name: 'code-rust-project' }, io: { commands: ['cargo'] } };
const io = standIn<ToolCallIo>({ home: tmpdir(), files, ...processesOf(tool) });
let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-cargo-'));
  await writeFile(join(root, 'cargo'), `#!/bin/sh\necho "$* | $GIVEN | $RUSTUP_TOOLCHAIN" >> "${root}/started.txt"\n`);
  await chmod(join(root, 'cargo'), 0o755);
});
after(() => rm(root, { recursive: true, force: true }));

/* what the first start for the call of cargo was given, where a call runs with these settings */
async function started(
  call: string,
  args: Record<string, unknown>,
  settings: Readonly<Record<string, string>>,
): Promise<string> {
  await rm(join(root, 'started.txt'), { force: true });
  const host = standIn<ToolServiceHost>({
    project: 'project',
    item: 'one',
    push: () => undefined,
    settingOf: (of: string, key: string) =>
      Promise.resolve(of === 'library-rust' ? { program: root, ...settings }[key] : undefined),
    where: { root, file: join(root, 'Cargo.toml') },
    offered: { ownComputer: true, online: false, processes: true, network: true },
    io: () => io,
  });
  const one = cargoCalls(tool, { solution: false })[call] as ToolCall<Record<string, unknown>, unknown>;
  /* a program that only writes down how it was started makes no build and no results, which is not what is asked here */
  await Promise.resolve(one.run(args, host)).catch(() => undefined);
  const starts = (await readFile(join(root, 'started.txt'), 'utf8')).split('\n');
  return starts.find(one => one.startsWith(`${call} `)) ?? '';
}

test(
  'a build and a test are made in the profile a call gives, else that of the settings, else debug',
  { skip },
  async () => {
    assert.doesNotMatch(await started('build', {}, {}), /--release/);
    assert.match(await started('build', {}, { profile: 'release' }), /^build .*--release/);
    assert.match(await started('test', {}, { profile: 'release' }), /^test .*--release/);
    assert.doesNotMatch(await started('build', { profile: 'debug' }, { profile: 'release' }), /--release/);
  },
);

test('the toolchain and the variables of the settings are in the environment of cargo', { skip }, async () => {
  const variables = JSON.stringify([{ id: '1', name: 'GIVEN', value: 'mine' }]);
  assert.match(await started('build', {}, { variables, toolchain: 'nightly' }), /\| mine \| nightly$/);
});
