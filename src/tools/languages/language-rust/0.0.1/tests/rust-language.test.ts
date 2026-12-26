/* The Rust language (etalii.adp spec 126, story 6): what it says of rust-analyzer holds for every system it names, the
   version is read from what the program writes, it asks for trust, and, where the test is given a rust-analyzer
   (LANGUAGE_PROGRAMS=1, with RUST_ANALYZER naming the program where it is not on the PATH, and cargo on the PATH), it
   starts nothing in a project that is not trusted, and in a trusted one a Rust file with a mistake is told to
   Problems by the real program and a name's definition is found. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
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
import { RUST_ANALYZER, SETTING } from '../installable';
import { NO_RUST, said, tool as service, versionOf } from '../service/service';
import { io, named } from '../tool';

test('the version is read from what rust-analyzer writes', () => {
  assert.equal(versionOf('rust-analyzer 0.3.3162-standalone\n'), '0.3.3162-standalone');
  assert.equal(versionOf('rust-analyzer 1.101.0 (0f3c6a2 2026-12-20)\n'), '1.101.0');
  assert.equal(versionOf('error: unknown flag\n'), '');
});

test('every file of rust-analyzer is an https address of a declared host, with its size, its SHA-256 and its program', () => {
  const systems = Object.entries(RUST_ANALYZER.systems);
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
    const windows = system.startsWith('win32');
    assert.equal(address.protocol, 'https:', system);
    assert.equal(address.host, 'github.com', system);
    assert.ok((io.hosts as readonly string[]).includes(address.host), `${system}: ${address.host}`);
    assert.match(
      address.pathname,
      /^\/rust-lang\/rust-analyzer\/releases\/download\/\d{4}-\d\d-\d\d\/rust-analyzer-/,
      system,
    );
    assert.match(file.sha256 ?? '', /^[0-9a-f]{64}$/, system);
    assert.ok(file.bytes !== undefined && file.bytes > 5_000_000 && file.bytes < 50_000_000, system);
    assert.equal(file.unpack, windows ? 'zip' : 'gz', system);
    assert.equal(file.program, windows ? 'rust-analyzer.exe' : 'rust-analyzer');
  }
  assert.equal(new Set(systems.map(([, file]) => file.sha256)).size, systems.length);
});

test('it serves Rust files, can run code of the project, and says where Rust itself is found', () => {
  assert.deepEqual([...named.serves], ['.rs']);
  assert.deepEqual(Object.keys(service.found), [SETTING.program]);
  assert.equal(said.program?.runsCode, true);
  assert.equal(said.id('main.rs'), 'rust');
  assert.match(NO_RUST, /https:\/\/rustup\.rs/);
  assert.equal(service.calls.trust?.agent, undefined, 'the agent cannot trust a project');
});

/* ---- with the real program ------------------------------------------------------------------------------------- */

const real = process.env.LANGUAGE_PROGRAMS === '1';
let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-rust-language-'));
});
after(async () => {
  languageDisposed(said);
  await rm(root, { recursive: true, force: true });
});
const call = <R>(name: string, args: Record<string, unknown>, host: ToolServiceHost): Promise<R> =>
  Promise.resolve((service.calls[name] as ToolCall<Record<string, unknown>, R>).run(args, host));

const TEXT =
  'fn double(count: i32) -> i32 {\n    count * 2\n}\n\nfn main() {\n    let total: String = double(4);\n    println!("{total}");\n}\n';

test(
  'rust-analyzer starts only in a trusted project, tells Problems what is wrong and finds a definition',
  {
    skip: real ? false : 'LANGUAGE_PROGRAMS is not 1',
  },
  async () => {
    await mkdir(join(root, 'src'));
    await writeFile(join(root, 'Cargo.toml'), '[package]\nname = "sums"\nversion = "0.1.0"\nedition = "2021"\n');
    await writeFile(join(root, 'src/main.rs'), TEXT);
    const to = heard();
    to.settings[SETTING.program] = process.env.RUST_ANALYZER ?? '';
    let trusted: boolean | undefined;
    const host: ToolServiceHost = { ...hostOf(root, to), trust: { answered: () => Promise.resolve(trusted) } };
    await call('opened', { file: 'src/main.rs', text: TEXT, version: 1 }, host);
    const waiting = await call<LanguageStateOf>('state', {}, host);
    assert.equal(waiting.state, 'untrusted');
    assert.equal(waiting.trust, 'unasked');

    trusted = true;
    await call('typed', { file: 'src/main.rs', text: TEXT, version: 2 }, host);
    await until(() => !!to.found.get('Rust')?.get('src/main.rs')?.length, 'what rust-analyzer finds', 240_000);
    const found = to.found.get('Rust')?.get('src/main.rs') ?? [];
    assert.ok(
      found.some(one => one.severity === 'error' && one.line === 6 && /String|i32|mismatched/.test(one.message)),
    );

    const state = await call<LanguageStateOf>('state', {}, host);
    assert.equal(state.state, 'running');
    assert.equal(state.trust, 'trusted');

    const described = await call<LanguageDescribed | null>(
      'describe',
      { file: 'src/main.rs', line: 6, column: 26, version: 2 },
      host,
    );
    assert.match(described?.text ?? '', /double/);
    const places = await call<readonly LanguagePlace[]>(
      'definition',
      { file: 'src/main.rs', line: 6, column: 26, version: 2 },
      host,
    );
    assert.equal(places[0]?.file, 'src/main.rs');
    assert.equal(places[0].line, 1);
  },
);
