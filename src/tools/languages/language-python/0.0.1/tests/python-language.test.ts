/* The Python language (etalii.adp spec 126, story 1): what it says of ty holds for every system it names, the version
   is read from what ty writes, and, where the test is given a ty (LANGUAGE_PROGRAMS=1, with TY naming the program
   where it is not on the PATH), a Python file with a mistake is told to Problems by the real program, a name is
   described and its definition found. */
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
import { SETTING, TY } from '../installable';
import { said, tool as service, versionOf } from '../service/service';
import { io, named } from '../tool';

test('the version is read from what ty writes', () => {
  assert.equal(versionOf('ty 1.5.0\n'), '1.5.0');
  assert.equal(versionOf('ty 0.0.1-alpha.21 (5a1b2c3 2026-01-01)\n'), '0.0.1-alpha.21');
  assert.equal(versionOf('error: unrecognized subcommand\n'), '');
});

test('every file of ty is an https address of a declared host, with its size, its SHA-256 and its program', () => {
  const systems = Object.entries(TY.systems);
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
    assert.ok(address.pathname.includes(`ty-${TY.version}-`), system);
    assert.match(file.sha256 ?? '', /^[0-9a-f]{64}$/, system);
    assert.ok(file.bytes !== undefined && file.bytes > 5_000_000 && file.bytes < 50_000_000, system);
    assert.equal(file.unpack, 'zip', system);
    assert.equal(file.program, `ty-${TY.version}.data/scripts/${system.startsWith('win32') ? 'ty.exe' : 'ty'}`);
  }
  assert.equal(new Set(systems.map(([, file]) => file.sha256)).size, systems.length);
});

test('it serves Python files, and its program is the setting its panel shows', () => {
  assert.deepEqual([...named.serves], ['.py', '.pyi']);
  assert.deepEqual(Object.keys(service.found), [SETTING.program]);
  assert.equal(said.program?.arguments.join(' '), 'server');
  assert.equal(said.id('a.py'), 'python');
});

/* ---- with the real program ------------------------------------------------------------------------------------- */

const real = process.env.LANGUAGE_PROGRAMS === '1';
let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-python-language-'));
});
after(async () => {
  languageDisposed(said);
  await rm(root, { recursive: true, force: true });
});
const call = <R>(name: string, args: Record<string, unknown>, host: ToolServiceHost): Promise<R> =>
  Promise.resolve((service.calls[name] as ToolCall<Record<string, unknown>, R>).run(args, host));

const TEXT = 'def double(count: int) -> int:\n    return count * 2\n\n\ntotal: str = double(4)\n';

test(
  'ty tells Problems what is wrong in a Python file, describes a name and finds its definition',
  {
    skip: real ? false : 'LANGUAGE_PROGRAMS is not 1',
  },
  async () => {
    await writeFile(join(root, 'sums.py'), TEXT);
    const to = heard();
    to.settings[SETTING.program] = process.env.TY ?? '';
    const host = hostOf(root, to);
    await call('opened', { file: 'sums.py', text: TEXT, version: 1 }, host);
    await until(() => !!to.found.get('Python')?.get('sums.py')?.length, 'what ty finds in sums.py', 60_000);
    const found = to.found.get('Python')?.get('sums.py') ?? [];
    assert.equal(found.length, 1);
    assert.equal(found[0]?.severity, 'error');
    assert.equal(found[0].line, 5);
    assert.match(found[0].message, /int|str/);

    const state = await call<LanguageStateOf>('state', {}, host);
    assert.equal(state.state, 'running');
    assert.equal(state.name, 'Python');
    assert.ok(state.offers.includes('definition'));

    const described = await call<LanguageDescribed | null>(
      'describe',
      { file: 'sums.py', line: 5, column: 16, version: 1 },
      host,
    );
    assert.match(described?.text ?? '', /double/);

    const places = await call<readonly LanguagePlace[]>(
      'definition',
      { file: 'sums.py', line: 5, column: 16, version: 1 },
      host,
    );
    assert.equal(places[0]?.file, 'sums.py');
    assert.equal(places[0].line, 1);

    /* corrected, the finding is gone */
    const fixed = TEXT.replace('total: str', 'total: int');
    await call('typed', { file: 'sums.py', text: fixed, version: 2 }, host);
    await until(() => !to.found.get('Python')?.get('sums.py')?.length, 'the finding to go', 60_000);
  },
);
