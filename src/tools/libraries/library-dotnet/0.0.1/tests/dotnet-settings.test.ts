/* What dotnet is started with by the settings of .NET (../settings.ts): the program they name, the build type where a call
   gives none, and the environment variables. The dotnet here writes down how it was started. */
import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolCallIo, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { files } from '../../../../ide/ide-io/0.0.1/service/public';
import { processesOf } from '../../../../ide/ide-io/0.0.1/service/processes-of';
import { dotnetCalls } from '../public';
import { standIn } from '../../../../../../test/support/stand-in';
import { present } from '../../../../../core/platform/present';

const skip = process.platform === 'win32';
const tool = { kind: { name: 'code-dotnet-project' }, io: { commands: ['dotnet'] } };
const io = standIn<ToolCallIo>({ home: tmpdir(), files, ...processesOf(tool) });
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
  const host = standIn<ToolServiceHost>({
    project: 'project',
    item: 'one',
    push: () => undefined,
    settingOf: (of: string, key: string) =>
      Promise.resolve(of === 'library-dotnet' ? { program: root, ...settings }[key] : undefined),
    where: { root, file: join(root, 'One.csproj') },
    offered: { ownComputer: true, online: false, processes: true, network: true },
    io: () => io,
  });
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

test(
  'the agent debugs the project of a solution it names: that one is built in Debug, and the debugger is that of the .NET project',
  { skip },
  async () => {
    await rm(join(root, 'started.txt'), { force: true });
    /* msbuild says what the project builds, and the debugger writes down that it was started */
    await writeFile(
      join(root, 'dotnet'),
      `#!/bin/sh\necho "$*" >> "${root}/started.txt"\nif [ "$1" = msbuild ]; then echo "${root}/src/One/One.dll"; fi\n`,
    );
    await writeFile(join(root, 'netcoredbg'), `#!/bin/sh\necho "netcoredbg $*" >> "${root}/started.txt"\n`);
    await chmod(join(root, 'netcoredbg'), 0o755);
    const debugs = { kind: { name: 'code-dotnet-solution' }, io: { commands: ['dotnet', 'netcoredbg'] } };
    const host = standIn<ToolServiceHost>({
      item: 'solution',
      setting: () => Promise.resolve(undefined),
      settingOf: (of: string, key: string) =>
        Promise.resolve(
          ['library-dotnet program', 'code-dotnet-project debugger'].includes(`${of} ${key}`) ? root : undefined,
        ),
      where: { root, file: join(root, 'All.slnx') },
      offered: { ownComputer: true, online: false, processes: true, network: true },
      io: () => ({ home: tmpdir(), files, ...processesOf(debugs) }),
      push: () => undefined,
    });
    await mkdir(join(root, 'src', 'One'), { recursive: true });
    const call = present(
      dotnetCalls(debugs, { solution: true, debuggerOf: 'code-dotnet-project' }).debug_start,
      "dotnetCalls(debugs, { solution: true, debuggerOf: 'code-dotnet-project' }).debug_start",
    );
    assert.deepEqual(call.arguments.required, ['project']);
    /* a debugger that ends at once is no session */
    await assert.rejects(Promise.resolve(call.run({ project: 'src/One/One.csproj' }, host)));
    const starts = await readFile(join(root, 'started.txt'), 'utf8');
    assert.match(starts, /^build \S+\/src\/One\/One\.csproj -c Debug/m);
    assert.match(starts, /^msbuild \S+\/src\/One\/One\.csproj /m);
    assert.match(starts, /^netcoredbg --interpreter=vscode/m);
    await assert.rejects(Promise.resolve(call.run({ project: '../Other.csproj' }, host)), /no path below/);
  },
);

test('the agent lists the tests of a project as its source says them', { skip }, async () => {
  const folder = join(root, 'tests');
  await mkdir(folder, { recursive: true });
  await writeFile(
    join(folder, 'Tests.csproj'),
    '<Project Sdk="Microsoft.NET.Sdk"><ItemGroup><PackageReference Include="xunit" Version="2.9.3" /></ItemGroup></Project>',
  );
  await writeFile(
    join(folder, 'LoadTests.cs'),
    'namespace Atlas;\npublic class LoadTests\n{\n    [Fact]\n    public void Sums() { }\n    [Fact(Skip = "slow")]\n    public void Peaks() { }\n}\n',
  );
  const host = standIn<ToolServiceHost>({
    where: { root, file: join(folder, 'Tests.csproj') },
    offered: { ownComputer: true, online: false, processes: true, network: true },
    io: () => io,
  });
  const discover = present(dotnetCalls(tool, { solution: false }).discover, 'discover');
  const said = async (args: Record<string, unknown>): Promise<string> =>
    discover.agent?.said(await discover.run(args, host), args) ?? '';
  assert.match(
    await said({}),
    /2 tests of the project.*\nTests \(Tests\.csproj\):\n- Atlas\.LoadTests\.Sums \[LoadTests\.cs:\d+\]\n- Atlas\.LoadTests\.Peaks \[LoadTests\.cs:\d+\], skipped: slow/,
  );
  assert.match(await said({ about: 'peaks' }), /^1 test with peaks/);
  assert.match(await said({ about: 'volt' }), /No test of the project has volt/);
});
