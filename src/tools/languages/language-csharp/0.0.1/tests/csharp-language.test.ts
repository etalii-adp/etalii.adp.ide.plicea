/* The C# language (etalii.adp spec 126, story 6, FR-031): what it says of the Roslyn language server and of the .NET
   runtime holds for every system it names, the versions are read from what they write, the program is started with
   its reports of use switched off, it asks for trust, and, where the test is given a language server
   (LANGUAGE_PROGRAMS=1, with ROSLYN naming the program where it is not on the PATH, and the .NET SDK on the PATH), it
   starts nothing in a project that is not trusted, and in a trusted one a C# file with a mistake is told to Problems
   by the real program, a name's definition is found, it stays while the text is typed on, and a finding is put right
   the way it offers. What Roslyn says of its ways in a way of its own, groups and the ways for every such finding, is
   read here. */
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import {
  languageDisposed,
  type LanguageAction,
  type LanguageDescribed,
  type LanguageFixes,
  type LanguageRenamed,
  type LanguagePlace,
  type LanguageStateOf,
} from '../../../../ide/ide-language/0.0.1/public';
import { heard, hostOf, until } from '../../../../ide/ide-language/0.0.1/tests/support';
import { DOTNET, ROSLYN, SETTING } from '../installable';
import { change, nested, opened, runtimeOf, said, tool as service, versionOf } from '../service/service';
import { io, named, tag } from '../tool';
import { nth } from '../../../../../core/platform/present';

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
  const list = (path: string) => Promise.resolve(tree[path] ?? []);
  assert.deepEqual(await opened(list), { projects: ['src/App/App.csproj', 'src/Lib/Lib.csproj'] });
  tree['']?.push(file('Grid.sln'), file('Grid.slnx'), file('Atlas.sln'));
  assert.deepEqual(await opened(list), { solution: 'Grid.slnx', projects: [] });
  assert.deepEqual(await opened(() => Promise.resolve([])), { projects: [] });
});

test('it serves C# files, can run code of the project, reports no use and is a preview', () => {
  assert.deepEqual([...named.serves], ['.cs']);
  assert.deepEqual(Object.keys(service.found), [SETTING.program, SETTING.dotnet]);
  assert.equal(said.program?.runsCode, true);
  const started = said.program.arguments;
  assert.equal(started[started.indexOf('--telemetryLevel') + 1], 'off');
  assert.ok(started.includes('--stdio'));
  assert.ok(!started.includes('--autoLoadProjects'), 'it is told what to open');
  assert.equal(said.program.env?.DOTNET_CLI_TELEMETRY_OPTOUT, '1');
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
  /* on Windows a language service that is still ending holds its folder for a moment */
  await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
});
const call = <R>(name: string, args: Record<string, unknown>, host: ToolServiceHost): Promise<R> =>
  Promise.resolve((service.calls[name] as ToolCall<Record<string, unknown>, R>).run(args, host));

test('once it was told what to open it says when it read it, and is asked what it finds only then', async () => {
  const file = (name: string) => ({ name, folder: false, size: 1, changed: 0 });
  const told: string[] = [];
  const ready = (names: readonly string[]) =>
    said.program?.ready?.({
      tell: method => void told.push(method),
      root: '/project',
      list: folder => Promise.resolve(folder ? [] : names.map(file)),
      uri: name => `file:///project/${name}`,
    });
  assert.deepEqual(await ready(['Grid.slnx']), { until: 'workspace/projectInitializationComplete' });
  assert.deepEqual(await ready(['App.csproj']), { until: 'workspace/projectInitializationComplete' });
  /* a folder with no solution and no project: nothing is opened, and nothing is waited for */
  assert.equal(await ready(['readme.md']), undefined);
  assert.deepEqual(told, ['solution/open', 'project/open']);
});

test('a group of ways and a way for every such finding are read as Roslyn says them', async () => {
  const one: LanguageAction = { title: 'Remove unused variable', kind: 'quickfix', data: { id: 1 } };
  assert.equal(nested(one), undefined);
  const group: LanguageAction = {
    title: 'Suppress or configure issues',
    kind: 'quickfix',
    command: { command: 'roslyn.client.nestedCodeAction', arguments: [{ NestedCodeActions: [one] }] },
  };
  assert.deepEqual(nested(group), [one]);
  const all: LanguageAction = {
    title: 'Fix All: Remove unused variable',
    kind: 'quickfix',
    data: { id: 2 },
    command: {
      command: 'roslyn.client.fixAllCodeAction',
      arguments: [{ FixAllFlavors: ['Document', 'Project', 'Solution', 'ContainingMember'] }],
    },
  };
  const reaches = nested(all) ?? [];
  assert.deepEqual(
    reaches.map(reach => reach.title),
    ['In this file', 'In its project', 'In the solution'],
  );
  /* the change of a reach is asked in Roslyn's own request; that of any other way in the protocol's */
  const asked: Array<[string, unknown]> = [];
  const ask = (method: string, params: unknown) => {
    asked.push([method, params]);
    return Promise.resolve({ edit: { changes: {} } });
  };
  assert.deepEqual(await change(nth(reaches, 1), ask), { changes: {} });
  assert.deepEqual(asked, [
    ['codeAction/resolveFixAll', { title: 'Fix All: Remove unused variable', data: { id: 2 }, scope: 'Project' }],
  ]);
  assert.equal(change(one, ask), undefined);
});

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
    const host: ToolServiceHost = { ...hostOf(root, to), trust: { answered: () => Promise.resolve(trusted) } };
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
    assert.equal(places[0].line, 5);
    const described = await call<LanguageDescribed | null>(
      'describe',
      { file: 'Program.cs', line: 9, column: 26, version: 2 },
      host,
    );
    assert.match(described?.text ?? '', /Double/);

    /* typed on, a letter at a time as a person types: it stays, and says what it finds in the text as it is then */
    const first = (await call<LanguageStateOf>('state', {}, host)).version;
    const line = '        int spare = 3;\n';
    const at = TEXT.indexOf('        string total');
    let version = 2;
    for (let typed = 1; typed <= line.length; typed++) {
      const text = TEXT.slice(0, at) + line.slice(0, typed) + TEXT.slice(at);
      await call('typed', { file: 'Program.cs', text, version: ++version }, host);
    }
    const typedText = TEXT.slice(0, at) + line + TEXT.slice(at);
    const spare = () =>
      to.found
        .get('C#')
        ?.get('Program.cs')
        ?.filter(one => one.code === 'CS0219') ?? [];
    await until(() => spare().length === 1, 'what Roslyn finds in the text that was typed', 120_000);
    assert.equal(spare()[0]?.line, 9);
    const after = await call<LanguageStateOf>('state', {}, host);
    assert.equal(after.state, 'running');
    assert.equal(after.version, first);
    assert.equal(to.found.get('C#')?.get(''), undefined, 'it did not end by itself');
    /* a finding two rules make is told once each, and what is not needed says so */
    const marks = () => to.pushed.filter(one => one.file === 'Program.cs').at(-1)?.marks ?? [];
    await until(() => marks().some(one => one.code === 'IDE0059'), 'what the rules of style find there', 60_000);
    assert.equal(marks().filter(one => one.code === 'CS0219').length, 1);
    assert.equal(marks().filter(one => one.code === 'IDE0059').length, 1);
    assert.equal(marks().find(one => one.code === 'IDE0059')?.unneeded, true);

    /* the ways it offers there, and the change of one */
    assert.ok(after.offers.includes('fix'));
    const place = { file: 'Program.cs', line: 9, column: 15, version };
    const { fixes } = await call<LanguageFixes>('fixes', place, host);
    const remove = fixes.find(one => one.title === 'Remove unused variable');
    assert.equal(remove?.kind, 'fix');
    const all = fixes.find(one => one.title === 'Fix All: Remove unused variable');
    assert.deepEqual(
      all?.nested?.map(one => one.title),
      ['In this file', 'In its project', 'In the solution'],
    );
    const written: Array<Record<string, string>> = [];
    const writing: ToolServiceHost = {
      ...host,
      rewrite: (_label, texts) => {
        written.push({ ...texts });
        return Promise.resolve();
      },
    };
    const did = await call<LanguageRenamed>(
      'fix',
      { ...place, fix: remove.id, title: remove.title, apply: true },
      writing,
    );
    assert.deepEqual(did, { files: [{ file: 'Program.cs', changes: 1 }], applied: true });
    assert.deepEqual(written, [{ 'Program.cs': TEXT }]);
    const whole = await call<LanguageRenamed>(
      'fix',
      { ...place, fix: nth(all.nested, 0).id, title: 'In this file', apply: false },
      writing,
    );
    assert.deepEqual(whole.files, [{ file: 'Program.cs', changes: 1 }]);
    assert.equal(typedText.includes('spare'), true);
  },
);
