/* Debugging the program of a .NET project as the agent debugs it (ide-debug's calls, with the .NET tools' launcher): a
   real console program is built in Debug, stops under netcoredbg at the breakpoint on its line, its variables and an
   expression are read there, it steps and runs on to its end, and what it wrote is told. It needs the .NET SDK and
   netcoredbg, named by NETCOREDBG, and is skipped where either is not there, as on GitHub's runners. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { callsOf } from '../../../../ide/ide-io/0.0.1/service/calls-of';
import { files } from '../../../../ide/ide-io/0.0.1/service/public';
import { loopbackOf, networkOf, processesOf } from '../../../../ide/ide-io/0.0.1/service/processes-of';
import { dotnetCalls } from '../public';

const debuggerPath = process.env.NETCOREDBG ?? '';
const sdk = (() => {
  try {
    execFileSync('dotnet', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
const skip =
  !sdk || !debuggerPath || !existsSync(debuggerPath) ? 'needs the .NET SDK and netcoredbg (NETCOREDBG)' : false;

const tool = { kind: { name: 'code-dotnet-project' }, io: { commands: ['dotnet', 'netcoredbg'] } };
const PROGRAM = [
  'var start = 2;',
  'var result = Twice(start);',
  'System.Console.WriteLine($"result {result}");',
  '',
  'static int Twice(int n)',
  '{',
  '    var doubled = n * 2;',
  '    return doubled;',
  '}',
  '',
].join('\n');

let root = '';
before(async () => {
  if (skip) {
    return;
  }
  root = await mkdtemp(join(tmpdir(), 'plicea-dotnet-debug-'));
  await writeFile(
    join(root, 'Debugged.csproj'),
    '<Project Sdk="Microsoft.NET.Sdk">\n  <PropertyGroup>\n    <OutputType>Exe</OutputType>\n    <TargetFramework>net10.0</TargetFramework>\n  </PropertyGroup>\n</Project>\n',
  );
  await writeFile(join(root, 'Program.cs'), PROGRAM);
});
after(async () => {
  if (root) {
    await rm(root, { recursive: true, force: true });
  }
});

const hostOf = (): ToolServiceHost => ({
  item: 'item',
  project: 'project',
  account: 'account',
  secret: () => Promise.resolve(undefined),
  setting: key => Promise.resolve(key === 'debugger' ? debuggerPath : undefined),
  settingOf: () => Promise.resolve(undefined),
  kept: () => Promise.resolve(null),
  keep: () => Promise.resolve(undefined),
  forget: () => Promise.resolve(undefined),
  push: () => undefined,
  offered: { ownComputer: true, online: false, processes: true, network: true },
  where: { root, file: join(root, 'Debugged.csproj') },
  io: one => ({
    home: tmpdir(),
    files,
    run: processesOf(one).run,
    start: processesOf(one).start,
    locate: processesOf(one).locate,
    ask: networkOf(one).ask,
    ...callsOf(one),
    connect: loopbackOf(one).connect,
  }),
});

const call = (name: string, args: Record<string, unknown>, host: ToolServiceHost): Promise<string> => {
  const one = dotnetCalls(tool, { solution: false })[name] as ToolCall<Record<string, unknown>, string>;
  return Promise.resolve(one.run(args, host));
};

test(
  'the program of a project stops at its breakpoint, is read there, steps and runs to its end',
  { skip },
  async () => {
    const host = hostOf();
    const started = await call(
      'debug_start',
      { breakpoints: [{ file: 'Program.cs', lines: [7] }], seconds: 120 },
      host,
    );
    const session = /session (\w+)/.exec(started)?.[1] ?? '';
    assert.ok(session, started);
    assert.match(started, /stopped \(breakpoint\)/, started);
    assert.match(started, /Program\.cs:7/, started);
    assert.match(started, /The line: var doubled = n \* 2;/, started);

    assert.match(await call('debug_variables', { session }, host), /- n \(int\) = 2/);
    assert.match(await call('debug_evaluate', { session, expression: 'n * 10' }, host), /= 20$/);

    const stepped = await call('debug_step', { session, how: 'over', seconds: 60 }, host);
    assert.match(stepped, /Program\.cs:8/, stepped);
    assert.match(await call('debug_variables', { session }, host), /- doubled \(int\) = 4/);

    const ended = await call('debug_continue', { session, seconds: 60 }, host);
    assert.match(ended, /The program ended/, ended);
    assert.match(ended, /result 4/, ended);
  },
);
