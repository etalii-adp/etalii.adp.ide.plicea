// tag: real git
/* The .NET C# dependencies tool: what its reader finds in C# where the .NET SDK is on this computer, and the file it
   keeps of an item, which is checked when it changes and goes along when the item is renamed or deleted. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { adp, commit, onProject, tempFolder, until, write } from '../../../../../../test/support/for-tools';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { files } from '../../../../ide/ide-io/0.0.1/service/public';
import { offerIo, processesOf } from '../../../../ide/ide-io/0.0.1/service/processes-of';
import {
  analysisOf,
  holds,
  readDependencies,
  writeDependencies,
} from '../../../../libraries/library-dependencies/0.0.1/public';
import { assembliesIn, partsIn, readSource, runtimeFor } from '../service/reader';
import { tool } from '../tool';
import { standIn } from '../../../../../../test/support/stand-in';
import { nth } from '../../../../../core/platform/present';

const TOOL = 'adp/code-dotnet-dependencies';
const PROGRAM = `using Atlas;
var live = args.Contains("--live");
IFeed feed = live ? new LiveFeed(new Clock()) : new FileFeed();
var report = new Report(feed) { Printer = new Printer() };
report.Print();
namespace Atlas
{
    public interface IFeed { }
    public sealed class Clock { }
    public sealed class Printer { }
    public sealed class LiveFeed(Clock clock) : IFeed { public Clock Clock => clock; }
    public sealed class FileFeed : IFeed { }
    public sealed class Report(IFeed feed)
    {
        public Printer? Printer { get; init; }
        public void Print() => System.Console.WriteLine(feed);
    }
}
`;
const PROJECT = `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><ImplicitUsings>enable</ImplicitUsings></PropertyGroup></Project>`;
const KEPT = `language: csharp
read: 2026-12-24
types:
  - { name: Atlas.App, label: App, form: class, takes: [{ name: clock, type: Atlas.IClock }] }
  - { name: Atlas.IClock, label: IClock, form: interface }
registrations:
  - { service: Atlas.App, type: Atlas.App, life: singleton, how: type }
roots:
  - { type: Atlas.App }
switches: []
notes: []
places: []
`;
const hasDotnet = (): boolean => {
  try {
    execFileSync('dotnet', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};

/* what the reader has of the program, with the folder it keeps what it compiles in */
function hostOf(programs: string): ToolServiceHost {
  offerIo({ processes: true, network: false });
  return standIn<ToolServiceHost>({
    settingOf: () => Promise.resolve(undefined),
    programs: () => Promise.resolve(programs),
    io: () => ({ home: programs, files, ...processesOf(tool) }),
  });
}

async function repository(more: Record<string, string> = {}) {
  const folder = await tempFolder('net-dependencies');
  await write(folder, {
    '.adp':
      adp('p000000000000000000000001', 'Works', 'structure-solution') +
      `tools: [${TOOL}]\nchildren:\n  - { id: p000000000000000000000002, file: Program.cs, name: "Program", kind: adp/source-csharp@0.0.1, tools: [${TOOL}] }\n`,
    'Program.cs': PROGRAM,
    'Works.csproj': PROJECT,
    ...more,
  });
  return { folder, git: commit(folder) };
}

test('the native libraries beside the assemblies of .NET on Windows are left out', () => {
  assert.deepEqual(
    assembliesIn([
      'clrjit.dll',
      'coreclr.dll',
      'Microsoft.CSharp.dll',
      'Microsoft.DiaSymReader.Native.amd64.dll',
      'Microsoft.NETCore.App.deps.json',
      'Microsoft.Win32.Registry.dll',
      'mscorlib.dll',
      'netstandard.dll',
      'System.IO.Compression.dll',
      'System.IO.Compression.Native.dll',
      'System.Private.CoreLib.dll',
    ]),
    [
      'Microsoft.CSharp.dll',
      'Microsoft.Win32.Registry.dll',
      'mscorlib.dll',
      'netstandard.dll',
      'System.IO.Compression.dll',
      'System.Private.CoreLib.dll',
    ],
  );
});

test('what dotnet lists of itself is read, and the runtime of the generation of the SDK is chosen', () => {
  const runtimes = partsIn(
    [
      'Microsoft.AspNetCore.App 10.0.4 [/usr/lib/dotnet/shared/Microsoft.AspNetCore.App]',
      'Microsoft.NETCore.App 9.0.9 [C:\\Program Files\\dotnet\\shared\\Microsoft.NETCore.App]',
      'Microsoft.NETCore.App 9.0.12 [C:\\Program Files\\dotnet\\shared\\Microsoft.NETCore.App]',
      'Microsoft.NETCore.App 11.0.0-preview.1 [/usr/lib/dotnet/shared/Microsoft.NETCore.App]',
      '',
    ].join('\r\n'),
  );
  assert.equal(runtimes.length, 4);
  assert.equal(runtimeFor('9.0.300', runtimes)?.version, '9.0.12');
  assert.equal(runtimeFor('8.0.100', runtimes)?.version, '11.0.0-preview.1');
  assert.deepEqual(partsIn('10.0.116 [/usr/lib/dotnet/sdk]'), [
    { name: '', version: '10.0.116', folder: '/usr/lib/dotnet/sdk' },
  ]);
});

test(
  'a program that makes its classes itself is read, with the condition it chooses by',
  { skip: !hasDotnet() && 'there is no .NET SDK on this computer' },
  async () => {
    const { folder } = await repository();
    const programs = await tempFolder('net-dependencies-programs');
    const host = hostOf(programs);
    try {
      for (const file of [folder, join(folder, 'Program.cs')]) {
        const read = analysisOf(await readSource(host, { root: folder, file }));
        assert.deepEqual(
          read.switches.map(one => [one.code, one.values.map(value => value.label)]),
          [['args.Contains("--live")', ['Yes', 'No']]],
        );
        const feeds = read.registrations.filter(one => one.service === 'Atlas.IFeed');
        assert.deepEqual(
          feeds.map(one => [one.type, one.when]),
          [
            ['Atlas.LiveFeed', [{ switch: 'args.Contains("--live")', values: ['Yes'] }]],
            ['Atlas.FileFeed', [{ switch: 'args.Contains("--live")', values: ['No'] }]],
          ],
        );
        const report = read.types.find(one => one.name === 'Atlas.Report');
        assert.deepEqual(
          report?.takes?.map(one => [one.name, one.by ?? 'constructor']),
          [
            ['feed', 'constructor'],
            ['Printer', 'property'],
          ],
        );
      }
    } finally {
      await rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
      await rm(programs, { recursive: true, force: true });
    }
  },
);

/* a program that registers by conditions of several switches, and what it registers for each of them */
const COMPOSITE = `using Microsoft.Extensions.DependencyInjection;
var live = args.Contains("--live");
var doDebug = args.Contains("--debug");
var services = new ServiceCollection();
if (live && doDebug)
{
    services.AddSingleton<IRunner, DebugRunner>();
}
else
{
    services.AddSingleton<IRunner, Runner>();
}
if (live || doDebug) services.AddSingleton<Or>();
if (!(live && doDebug)) services.AddSingleton<NotBoth>();
var mode = args[0];
switch (mode)
{
    case "x" when live: services.AddSingleton<XLive>(); break;
    case "x": services.AddSingleton<X>(); break;
    default: services.AddSingleton<Rest>(); break;
}
services.AddSingleton<ILog>(_ => mode switch { "x" when doDebug => new DebugLog(), _ => new Log() });
public interface IRunner { }
public interface ILog { }
public class DebugRunner : IRunner { }
public class Runner : IRunner { }
public class DebugLog : ILog { }
public class Log : ILog { }
public class Or { }
public class NotBoth { }
public class XLive { }
public class X { }
public class Rest { }
`;
test(
  'conditions of several switches are read whole: and, or, not, the else of them and the when of a case',
  { skip: !hasDotnet() && 'there is no .NET SDK on this computer' },
  async () => {
    const { folder } = await repository({ 'Program.cs': COMPOSITE });
    const programs = await tempFolder('net-dependencies-programs');
    try {
      const read = analysisOf(await readSource(hostOf(programs), { root: folder, file: folder }));
      assert.deepEqual(
        read.notes.filter(one => one.message.startsWith('When this')),
        [],
      );
      /* what is kept in the file is what was read */
      const written = writeDependencies({ ...readDependencies('').document, ...read });
      assert.deepEqual(readDependencies(written).wrong, []);
      const kept = readDependencies(written).document;
      for (const live of ['Yes', 'No']) {
        for (const debug of ['Yes', 'No']) {
          for (const mode of ['x', 'Other']) {
            const pick = { 'args.Contains("--live")': live, 'args.Contains("--debug")': debug, 'args[0]': mode };
            const [isLive, isDebug] = [live === 'Yes', debug === 'Yes'];
            assert.deepEqual(
              kept.registrations.filter(one => holds(one.when, pick)).map(one => one.type),
              [
                isLive && isDebug ? 'DebugRunner' : 'Runner',
                ...(isLive || isDebug ? ['Or'] : []),
                ...(isLive && isDebug ? [] : ['NotBoth']),
                mode === 'x' ? (isLive ? 'XLive' : 'X') : 'Rest',
                mode === 'x' && isDebug ? 'DebugLog' : 'Log',
              ],
              JSON.stringify(pick),
            );
          }
        }
      }
    } finally {
      await rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
      await rm(programs, { recursive: true, force: true });
    }
  },
);

test('what is wrong in the file of an item is among the problems, and follows the file', async () => {
  const { folder, git } = await repository({ 'Program.dependencies.adp': KEPT });
  try {
    const at = await onProject(folder, git);
    const program = await at.item('Program.cs');
    const found = () => at.errors().filter(one => one.message.includes('IClock'));
    await until('The problem', () => found().length === 1);
    assert.equal(nth(found(), 0).item.id, program.id);
    await at.typed('Program.dependencies.adp', KEPT.replace(', takes: [{ name: clock, type: Atlas.IClock }]', ''));
    await until('The end of the problem', () => found().length === 0);
    await at.typed('.dependencies.adp', 'types: 3\n');
    await until('The problem of the folder', () => at.errors().some(one => one.message.includes('types')));
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});

test('the file of the diagram is renamed and deleted with the file it is of', async () => {
  const { folder, git } = await repository({ 'Program.dependencies.adp': KEPT });
  try {
    const at = await onProject(folder, git);
    await at.project.solution.renameFile(await at.item('Program.cs'), 'Start.cs');
    assert.ok(await at.there('Start.dependencies.adp'));
    assert.ok(!(await at.there('Program.dependencies.adp')));
    await at.project.solution.remove(await at.item('Start.cs'));
    assert.ok(!(await at.there('Start.dependencies.adp')));
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});
