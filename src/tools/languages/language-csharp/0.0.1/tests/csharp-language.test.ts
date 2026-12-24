/* The C# language (etalii.adp spec 126, story 6, FR-031): what it says of the Roslyn language server and of the .NET
   runtime holds for every system it names, the versions are read from what they write, the program is started with
   its reports of use switched off, it asks for trust, and, where the test is given a language server
   (LANGUAGE_PROGRAMS=1, with ROSLYN naming the program where it is not on the PATH, and the .NET SDK on the PATH), it
   starts nothing in a project that is not trusted, and in a trusted one a C# file with a mistake is told to Problems
   by the real program and a name's definition is found. */
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { ToolCall, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import {
  languageDisposed,
  type LanguageDescribed,
  type LanguagePlace,
  type LanguageStateOf,
} from '../../../../ide/ide-language/0.0.1/public';
import { heard, hostOf, until } from '../../../../ide/ide-language/0.0.1/tests/support';
import { DOTNET, ROSLYN, SETTING } from '../installable';
import { opened, runtimeOf, said, tool as service, versionOf } from '../service/service';
import { io, named, tag } from '../tool';

test('the versions are read from what the language server keeps beside it and from what dotnet writes', () => {
  assert.equal(versionOf('5.10.0-1.26365.3\n'), '5.10.0-1.26365.3');
  assert.equal(versionOf(''), '');
  const runtimes = [
    'Microsoft.AspNetCore.App 10.0.16 [/usr/lib/dotnet/shared/Microsoft.AspNetCore.App]',
    'Microsoft.NETCore.App 8.0.22 [/usr/lib/dotnet/shared/Microsoft.NETCore.App]',
    'Microsoft.NETCore.App 10.0.9 [/usr/lib/dotnet/shared/Microsoft.NETCore.App]',
    'Microsoft.NETCore.App 10.0.16 [/usr/lib/dotnet/shared/Microsoft.NETCore.App]',
  ].join('\n');
  assert.equal(runtimeOf(runtimes), '10.0.16');
  assert.equal(runtimeOf('Microsoft.NETCore.App 8.0.22 [/usr/lib/dotnet/shared/Microsoft.NETCore.App]\n'), '');
  assert.equal(runtimeOf(''), '');
});

test('every file of Roslyn and of the runtime is an https address of a declared host, held to a checksum', () => {
  for (const [what, installable] of [
    ['Roslyn', ROSLYN],
    ['.NET', DOTNET],
  ] as const) {
    const systems = Object.entries(installable.systems);
    assert.deepEqual(systems.map(([system]) => system).sort(), [
      'darwin-arm64',
      'darwin-x64',
      'linux-arm64',
      'linux-x64',
      'win32-arm64',
      'win32-x64',
    ]);
    for (const [system, file] of systems) {
      const address = new URL(file.address);
      assert.equal(address.protocol, 'https:', `${what} ${system}`);
      assert.ok((io.hosts as readonly string[]).includes(address.host), `${what} ${system}: ${address.host}`);
      assert.ok(address.pathname.includes(installable.version), `${what} ${system}`);
      assert.ok(file.sha256 !== undefined || file.sha512 !== undefined, `${what} ${system}`);
      assert.ok(file.bytes !== undefined || file.most !== undefined, `${what} ${system}`);
    }
    assert.equal(new Set(systems.map(([, file]) => file.sha256 ?? file.sha512)).size, systems.length);
  }
  for (const [system, file] of Object.entries(ROSLYN.systems)) {
    const exe = system.startsWith('win32') ? '.exe' : '';
    assert.match(file.sha256 ?? '', /^[0-9a-f]{64}$/, system);
    assert.equal(file.unpack, 'nupkg', system);
    assert.match(
      file.program,
      new RegExp(`^tools/net10\\.0/[a-z]+-(x|arm)64/roslyn-language-server${exe.replace('.', '\\.')}$`),
    );
    /* the program it starts itself is made one the system runs too */
    assert.deepEqual(file.runs, [
      file.program.replace('roslyn-language-server', 'Microsoft.CodeAnalysis.LanguageServer'),
    ]);
  }
  for (const [system, file] of Object.entries(DOTNET.systems)) {
    const windows = system.startsWith('win32');
    assert.match(file.sha512 ?? '', /^[0-9a-f]{128}$/, system);
    assert.equal(file.bytes, undefined, system);
    assert.equal(file.unpack, windows ? 'zip' : 'tar.gz', system);
    assert.equal(file.program, windows ? 'dotnet.exe' : 'dotnet');
  }
});

test('it opens the solution of a folder, or else the projects in it, and looks in no folder of built files', async () => {
  const file = (name: string) => ({ name, folder: false, size: 1, changed: 0 });
  const folder = (name: string) => ({ name, folder: true, size: 0, changed: 0 });
  const tree: Record<string, Array<ReturnType<typeof file>>> = {
    '': [folder('src'), folder('bin'), folder('.git'), file('readme.md')],
    src: [folder('App'), folder('Lib')],
    'src/App': [file('App.csproj'), folder('obj')],
    'src/App/obj': [file('Gone.csproj')],
    'src/Lib': [file('Lib.csproj')],
    bin: [file('Built.csproj')],
    '.git': [file('Kept.csproj')],
  };
  const list = async (path: string) => tree[path] ?? [];
  assert.deepEqual(await opened(list), { projects: ['src/App/App.csproj', 'src/Lib/Lib.csproj'] });
  tree['']?.push(file('Grid.sln'), file('Grid.slnx'), file('Atlas.sln'));
  assert.deepEqual(await opened(list), { solution: 'Grid.slnx', projects: [] });
  assert.deepEqual(await opened(async () => []), { projects: [] });
});

test('it serves C# files, can run code of the project, reports no use and is a preview', () => {
  assert.deepEqual([...named.serves], ['.cs']);
  assert.deepEqual(Object.keys(service.found), [SETTING.program, SETTING.dotnet]);
  assert.equal(said.program?.runsCode, true);
  const started = said.program?.arguments ?? [];
  assert.equal(started[started.indexOf('--telemetryLevel') + 1], 'off');
  assert.ok(started.includes('--stdio'));
  assert.ok(!started.includes('--autoLoadProjects'), 'it is told what to open');
  assert.equal(said.program?.env?.DOTNET_CLI_TELEMETRY_OPTOUT, '1');
  assert.equal(said.id('Program.cs'), 'csharp');
  assert.equal(tag, 'preview');
  assert.equal(service.calls.trust?.agent, undefined, 'the agent cannot trust a project');
});

/* ---- with the real program ------------------------------------------------------------------------------------- */

const real = process.env.LANGUAGE_PROGRAMS === '1';
let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-csharp-language-'));
});
after(async () => {
  languageDisposed(said);
  await rm(root, { recursive: true, force: true });
});
const call = <R>(name: string, args: Record<string, unknown>, host: ToolServiceHost): Promise<R> =>
  Promise.resolve((service.calls[name] as ToolCall<Record<string, unknown>, R>).run(args, host));

const TEXT =
  'namespace Sums;\n\npublic static class Program\n{\n    public static int Double(int count) => count * 2;\n\n    public static void Main()\n    {\n        string total = Double(4);\n        System.Console.WriteLine(total);\n    }\n}\n';
const PROJECT =
  '<Project Sdk="Microsoft.NET.Sdk">\n  <PropertyGroup>\n    <OutputType>Exe</OutputType>\n    <TargetFramework>net10.0</TargetFramework>\n  </PropertyGroup>\n</Project>\n';

test(
  'the Roslyn language server starts only in a trusted project, tells Problems what is wrong and finds a definition',
  {
    skip: real ? false : 'LANGUAGE_PROGRAMS is not 1',
  },
  async () => {
    await writeFile(join(root, 'Sums.csproj'), PROJECT);
    await writeFile(join(root, 'Program.cs'), TEXT);
    const to = heard();
    to.settings[SETTING.program] = process.env.ROSLYN ?? '';
    let trusted: boolean | undefined;
    const host: ToolServiceHost = { ...hostOf(root, to), trust: { answered: async () => trusted } };
    await call('opened', { file: 'Program.cs', text: TEXT, version: 1 }, host);
    const waiting = await call<LanguageStateOf>('state', {}, host);
    assert.equal(waiting.state, 'untrusted');
    assert.equal(waiting.trust, 'unasked');

    trusted = true;
    await call('typed', { file: 'Program.cs', text: TEXT, version: 2 }, host);
    await until(
      () =>
        !!to.found
          .get('C#')
          ?.get('Program.cs')
          ?.some(one => `${one.code ?? ''} ${one.message}`.includes('CS0029')),
      'what Roslyn finds in Program.cs',
      240_000,
    );
    const found = to.found.get('C#')?.get('Program.cs') ?? [];
    assert.ok(found.some(one => one.severity === 'error' && one.line === 9));

    const state = await call<LanguageStateOf>('state', {}, host);
    assert.equal(state.state, 'running');
    assert.equal(state.trust, 'trusted');

    const places = await call<readonly LanguagePlace[]>(
      'definition',
      { file: 'Program.cs', line: 9, column: 26, version: 2 },
      host,
    );
    assert.equal(places[0]?.file, 'Program.cs');
    assert.equal(places[0]?.line, 5);
    const described = await call<LanguageDescribed | null>(
      'describe',
      { file: 'Program.cs', line: 9, column: 26, version: 2 },
      host,
    );
    assert.match(described?.text ?? '', /Double/);
  },
);
