/* The TypeScript language (etalii.adp spec 126, story 6): what it says of TypeScript's program holds for every system
   it names, the version is read from what tsc writes, and, where the test is given a tsc (LANGUAGE_PROGRAMS=1, with
   TSC naming the program where it is not on the PATH), a TypeScript file with a mistake is told to Problems by the
   real program, a name is described and its definition found. */
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import {
  languageDisposed,
  type LanguageDescribed,
  type LanguagePlace,
  type LanguageStateOf,
} from '../../../../ide/ide-language/0.0.1/public';
import { heard, hostOf, until } from '../../../../ide/ide-language/0.0.1/tests/support';
import { SETTING, TYPESCRIPT } from '../installable';
import { said, tool as service, versionOf } from '../service/service';
import { io, named } from '../tool';

test('the version is read from what tsc writes, and one before 7 is none', () => {
  assert.equal(versionOf('Version 7.1.2\n'), '7.1.2');
  assert.equal(versionOf('Version 8.0.0-beta\n'), '8.0.0-beta');
  assert.equal(versionOf('Version 6.0.3\n'), '');
  assert.equal(versionOf('error TS5023: Unknown compiler option\n'), '');
});

test('every file of TypeScript is an https address of a declared host, with its size, its SHA-256 and its program', () => {
  const systems = Object.entries(TYPESCRIPT.systems);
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
    assert.equal(address.protocol, 'https:', system);
    assert.ok((io.hosts as readonly string[]).includes(address.host), `${system}: ${address.host}`);
    assert.ok(address.pathname.endsWith(`/typescript-${system}-${TYPESCRIPT.version}.tgz`), system);
    assert.match(file.sha256 ?? '', /^[0-9a-f]{64}$/, system);
    assert.ok(file.bytes !== undefined && file.bytes > 5_000_000 && file.bytes < 50_000_000, system);
    assert.equal(file.unpack, 'tgz', system);
    assert.equal(file.program, system.startsWith('win32') ? 'package/lib/tsc.exe' : 'package/lib/tsc');
  }
  assert.equal(new Set(systems.map(([, file]) => file.sha256)).size, systems.length);
});

test('it serves TypeScript and JavaScript files, runs no code of the project, and its program is its setting', () => {
  assert.deepEqual([...named.serves], ['.ts', '.tsx', '.js', '.jsx', '.mts', '.cts']);
  assert.deepEqual(Object.keys(service.found), [SETTING.program]);
  assert.equal(said.program?.arguments.join(' '), '--lsp --stdio');
  assert.equal(said.program.runsCode, undefined);
  assert.equal(said.id('a.ts'), 'typescript');
  assert.equal(said.id('a.cts'), 'typescript');
  assert.equal(said.id('a.TSX'), 'typescriptreact');
  assert.equal(said.id('a.js'), 'javascript');
  assert.equal(said.id('a.jsx'), 'javascriptreact');
});

/* ---- with the real program ------------------------------------------------------------------------------------- */

const real = process.env.LANGUAGE_PROGRAMS === '1';
let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-tscript-language-'));
});
after(async () => {
  languageDisposed(said);
  await rm(root, { recursive: true, force: true });
});
const call = <R>(name: string, args: Record<string, unknown>, host: ToolServiceHost): Promise<R> =>
  Promise.resolve((service.calls[name] as ToolCall<Record<string, unknown>, R>).run(args, host));

const TEXT =
  'export function double(count: number): number {\n  return count * 2;\n}\n\nexport const total: string = double(4);\n';

test(
  'tsc tells Problems what is wrong in a TypeScript file, describes a name and finds its definition',
  {
    skip: real ? false : 'LANGUAGE_PROGRAMS is not 1',
  },
  async () => {
    await writeFile(join(root, 'tsconfig.json'), '{ "compilerOptions": { "strict": true, "noEmit": true } }\n');
    await writeFile(join(root, 'sums.ts'), TEXT);
    const to = heard();
    to.settings[SETTING.program] = process.env.TSC ?? '';
    const host = hostOf(root, to);
    await call('opened', { file: 'sums.ts', text: TEXT, version: 1 }, host);
    await until(() => !!to.found.get('TypeScript')?.get('sums.ts')?.length, 'what tsc finds in sums.ts', 60_000);
    const found = to.found.get('TypeScript')?.get('sums.ts') ?? [];
    assert.equal(found.length, 1);
    assert.equal(found[0]?.severity, 'error');
    assert.equal(found[0].line, 5);
    assert.match(found[0].message, /number.*string/);

    const state = await call<LanguageStateOf>('state', {}, host);
    assert.equal(state.state, 'running');
    assert.equal(state.trust, undefined);
    assert.ok(state.offers.includes('definition'));

    const described = await call<LanguageDescribed | null>(
      'describe',
      { file: 'sums.ts', line: 5, column: 32, version: 1 },
      host,
    );
    assert.match(described?.text ?? '', /double/);

    const places = await call<readonly LanguagePlace[]>(
      'definition',
      { file: 'sums.ts', line: 5, column: 32, version: 1 },
      host,
    );
    assert.equal(places[0]?.file, 'sums.ts');
    assert.equal(places[0].line, 1);

    const fixed = TEXT.replace('total: string', 'total: number');
    await call('typed', { file: 'sums.ts', text: fixed, version: 2 }, host);
    await until(() => !to.found.get('TypeScript')?.get('sums.ts')?.length, 'the finding to go', 60_000);
  },
);
