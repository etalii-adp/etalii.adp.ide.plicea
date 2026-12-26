/* What dotnet is started with by the settings of .NET (../settings.ts): the program they name, the build type where a call
   gives none, and the environment variables. The dotnet here writes down how it was started. */
import assert from 'node:assert/strict';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolCallIo, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { files, processesOf } from '../../../../ide/ide-io/0.0.1/service/public';
import { dotnetCalls } from '../public';

const skip = process.platform === 'win32';
const tool = { kind: { called: 'code-net-project' }, io: { commands: ['dotnet'] } };
const io = { home: tmpdir(), files, ...processesOf(tool) } as unknown as ToolCallIo;
let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-dotnet-'));
  await writeFile(join(root, 'dotnet'), `#!/bin/sh\necho "$* | $GIVEN |" >> "${root}/started.txt"\n`);
  await chmod(join(root, 'dotnet'), 0o755);
});
after(() => rm(root, { recursive: true, force: true }));

/* what the first start for the call of dotnet was given, where a call runs with these settings */
async function started(
  call: string,
  args: Record<string, unknown>,
  settings: Readonly<Record<string, string>>,
): Promise<string> {
  await rm(join(root, 'started.txt'), { force: true });
  const host = {
    project: 'project',
    item: 'one',
    push: () => undefined,
    settingOf: (of: string, key: string) =>
      Promise.resolve(of === 'dotnet' ? { program: root, ...settings }[key] : undefined),
    where: { root, file: join(root, 'One.csproj') },
    offered: { ownComputer: true, online: false, processes: true, network: true },
    io: () => io,
  } as unknown as ToolServiceHost;
  const one = dotnetCalls(tool, { solution: false })[call] as ToolCall<Record<string, unknown>, unknown>;
  /* a program that only writes down how it was started makes no build and no results, which is not what is asked here */
  await Promise.resolve(one.run(args, host)).catch(() => undefined);
  const starts = (await readFile(join(root, 'started.txt'), 'utf8')).split('\n');
  return starts.find(one => one.startsWith(`${call} `)) ?? '';
}

test(
  'a build and a test are made in the build type a call gives, else that of the settings, else Debug',
  { skip },
  async () => {
    assert.match(await started('build', {}, {}), /^build .*Debug/);
    assert.match(await started('build', {}, { configuration: 'Release' }), /^build .*Release/);
    assert.match(await started('test', {}, { configuration: 'Release' }), /^test .*Release/);
    assert.match(await started('build', { configuration: 'Debug' }, { configuration: 'Release' }), /^build .*Debug/);
  },
);

test('the variables of the settings are in the environment of dotnet', { skip }, async () => {
  const variables = JSON.stringify([{ id: '1', name: 'GIVEN', value: 'mine' }]);
  assert.match(await started('build', {}, { variables }), /\| mine \|/);
});
