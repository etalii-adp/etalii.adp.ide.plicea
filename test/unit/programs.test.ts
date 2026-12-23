/* Which program a tool runs where a person named one in its settings, and the environment variables its settings add
   (platform/programs.ts), as ide-io starts them; and what Settings > Tools is told a setting comes to. */
import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { programNamed, variableRefused, variablesIn } from '../../src/core/platform/programs';
import { offerToolCalls } from '../../src/core/service/workspace/tool-calls';
import type { ToolCallIo, ToolOffer } from '../../src/core/platform/service/tool-service';
import { files, processesOf } from '../../src/tools/ide/ide-io/0.0.1/service/public';
import { withNotes, page } from '../support/stores';
import { refused } from './support';

/* the program as it runs on a person's own computer (service/main.ts) */
const OWN: ToolOffer = { ownComputer: true, online: false, processes: true, network: true };
const offer = (offered: ToolOffer): void =>
  offerToolCalls(offered, tool => ({ home: tmpdir(), files, ...processesOf(tool) }) as unknown as ToolCallIo);

const WINDOWS = process.platform === 'win32';
const NODE = { kind: { called: 'knowledge-example' }, io: { commands: ['node'] } };

test('a program is the one on the PATH, or the one its path or its folder leads to; another path is refused in words', async () => {
  const home = await mkdtemp(join(tmpdir(), 'programs-'));
  const bin = join(home, 'sdk');
  await mkdir(bin);
  const program = join(bin, WINDOWS ? 'dotnet.exe' : 'dotnet');
  await writeFile(program, 'a program');
  await writeFile(join(home, 'other'), 'another program');
  const io = { home, files };
  for (const none of [undefined, '', '  ', 'dotnet'])
    assert.deepEqual(await programNamed(io, none, 'dotnet'), { command: 'dotnet', path: [] });
  /* also in the quotes Windows copies a path with */
  for (const said of [program, bin, `${bin}/`, '~/sdk', '~/sdk/dotnet', `"${program}"`, ` "${bin}" `]) {
    const named = await programNamed(io, said, 'dotnet');
    assert.equal(await files.real(named.command), await files.real(program), said);
    assert.equal(await files.real(named.path[0] ?? ''), await files.real(bin), said);
  }
  await assert.rejects(programNamed(io, 'sdk/dotnet', 'dotnet'), /no whole path to dotnet/);
  await assert.rejects(programNamed(io, join(home, 'nowhere'), 'dotnet'), /leads to no program called dotnet/);
  await assert.rejects(programNamed(io, join(home, 'other'), 'dotnet'), /leads to no program called dotnet/);
});

test('the environment variables of a list of entries are those with a name', () => {
  const list = [
    { id: '1', name: ' A ', value: 'one' },
    { id: '2', name: 'B' },
    { id: '3', name: '', value: 'x' },
    { id: '4', name: 'C D', value: 'x' },
    { id: '5', name: 'E=F', value: 'x' },
    null,
  ];
  assert.deepEqual(variablesIn(JSON.stringify(list)), { A: 'one', B: '' });
  for (const none of [undefined, '', 'no list', '{}', true]) assert.deepEqual(variablesIn(none), {});
  assert.equal(variableRefused('NODE_ENV'), undefined);
  assert.match(variableRefused('A B') ?? '', /no name of an environment variable/);
  assert.match(variableRefused('') ?? '', /no name of an environment variable/);
});

test('what a tool starts is given its variables, and the folder of its program first on the PATH', async () => {
  const root = await mkdtemp(join(tmpdir(), 'programs-env-'));
  const say = "console.log(process.env.GIVEN + '|' + process.env.PATH.split(require('path').delimiter)[0])";
  const within = { root, env: { GIVEN: 'here' }, path: [root] };
  const ran = await processesOf(NODE).run('node', ['-e', say], within);
  assert.equal(ran.out.trim(), `here|${root}`, ran.err);
  let said = '';
  await new Promise<void>((ended, failed) => {
    processesOf(NODE)
      .start('node', ['-e', say], within, {
        out: text => (said += text),
        exit: () => ended(),
      })
      .catch(failed);
  });
  assert.equal(said, `here|${root}`);
});

test('a program a tool declares is found on the PATH, one that is not there is not, and neither is one it does not declare', async () => {
  const at = await processesOf(NODE).locate('node');
  assert.ok(at && (await files.about(at)).isFile(), String(at));
  const none = { kind: { called: 'knowledge-example' }, io: { commands: ['no-such-program-of-plicea'] } };
  assert.equal(await processesOf(none).locate('no-such-program-of-plicea'), undefined);
  assert.equal(await processesOf(NODE).locate('git'), undefined);
});

test('Settings is told what the program of a tool comes to, with the settings the dialog holds, or why it does not work', async () => {
  offer(OWN);
  const { project } = await page(await withNotes());
  const right = await project.tools.found('nodejs', 'program', { program: dirname(process.execPath) });
  assert.equal(right.ok, true, right.said);
  assert.ok(right.said.startsWith(`Node.js ${process.version}, `), right.said);
  const wrong = await project.tools.found('nodejs', 'program', { program: join(tmpdir(), 'no-node-is-here') });
  assert.equal(wrong.ok, false);
  assert.match(wrong.said, /leads to no program called node/);
  const unknown = await refused(project.tools.found('nodejs', 'variables', {}));
  assert.match(unknown.message, /No tool called nodejs says what its setting variables comes to/);
  await refused(project.tools.found('nodejs', 'constructor', {}));
  /* where the program starts no commands there is nothing to say, and nothing is wrong */
  offer({ ...OWN, processes: false });
  assert.deepEqual(await project.tools.found('nodejs', 'program', {}), { said: '', ok: true });
});

test('dotnet and cargo say their version through the settings of their tools', { skip: WINDOWS }, async () => {
  offer(OWN);
  const bin = await mkdtemp(join(tmpdir(), 'programs-fake-'));
  const fake = async (name: string, says: string): Promise<void> => {
    await writeFile(join(bin, name), `#!/bin/sh\n${says}\n`);
    await chmod(join(bin, name), 0o755);
  };
  await fake('dotnet', 'echo "10.0.100$SUFFIX"');
  await fake('cargo', 'echo "cargo 1.92.0 $RUSTUP_TOOLCHAIN"');
  const { project } = await page(await withNotes());
  const variables = JSON.stringify([{ id: '1', name: 'SUFFIX', value: '-mine' }]);
  assert.deepEqual(await project.tools.found('dotnet', 'program', { program: bin, variables }), {
    said: `.NET SDK 10.0.100-mine, ${join(bin, 'dotnet')}`,
    ok: true,
  });
  assert.deepEqual(await project.tools.found('cargo', 'program', { program: bin, toolchain: 'nightly' }), {
    said: `cargo 1.92.0 nightly, ${join(bin, 'cargo')}`,
    ok: true,
  });
  /* a toolchain is a name: a path would be a folder of programs a project's settings chose */
  const path = await project.tools.found('cargo', 'program', { program: bin, toolchain: '/tmp/evil' });
  assert.equal(path.ok, false);
  assert.match(path.said, /no name of a Rust toolchain/);
});
