/* An installation and a build as a person follows them (../following.ts, etalii.adp spec 124): what their commands write
   shows in the console line by line as it comes, Stop ends the command with every process it started, a failed installation starts
   no build, and a build that fails says what the compiler said, once. The npm here is a small script, so that nothing
   is downloaded. */
import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { after, before, test } from 'node:test';
import type { ToolCallIo, ToolChecked, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { present } from '../../../../../core/platform/present';
import { files } from '../../../../ide/ide-io/0.0.1/service/public';
import { processesOf } from '../../../../ide/ide-io/0.0.1/service/processes-of';
import { CONSOLE, type ConsoleTold } from '../../../../ide/ide-console/0.0.1/public';
import { ENDED, STARTED, nodeCalls, type Built, type WorkStarted } from '../public';
import { standIn } from '../../../../../../test/support/stand-in';

const WINDOWS = process.platform === 'win32';
const tool = { kind: { name: 'component-typescript' }, io: { commands: ['node', 'npm', 'pnpm', 'yarn'] } };
const io = standIn<ToolCallIo>({ home: tmpdir(), files, ...processesOf(tool) });
const PATH = process.env.PATH;
let bin = '';
let root = '';

/* installs what installs.json of the folder says, or fails as it says */
const YARN = `#!/usr/bin/env node
const f = require('fs');
console.log('installing');
if (f.existsSync('fails')) { console.error('no such package'); process.exit(3); }
f.mkdirSync('node_modules/typescript', { recursive: true });
f.writeFileSync('node_modules/typescript/package.json', '{"name":"typescript","version":"5.9.3"}');
`;
before(async () => {
  bin = await mkdtemp(join(tmpdir(), 'plicea-build-bin-'));
  root = await mkdtemp(join(tmpdir(), 'plicea-build-'));
  if (WINDOWS) {
    await mkdir(join(bin, 'node_modules', 'yarn'), { recursive: true });
    await writeFile(join(bin, 'yarn.cmd'), '');
    await writeFile(join(bin, 'node_modules', 'yarn', 'package.json'), '{"bin":{"yarn":"run.js"}}');
    await writeFile(join(bin, 'node_modules', 'yarn', 'run.js'), YARN);
  } else {
    await writeFile(join(bin, 'yarn'), YARN);
    await chmod(join(bin, 'yarn'), 0o755);
  }
  process.env.PATH = `${bin}${delimiter}${PATH}`;
});
after(async () => {
  process.env.PATH = PATH;
  await rm(bin, { recursive: true, force: true });
  await rm(root, { recursive: true, force: true });
});

/* a component of a build script, with what its pages are told */
async function component(name: string, script: string, held: Record<string, string> = {}, checked?: ToolChecked) {
  const folder = join(root, name);
  await mkdir(folder, { recursive: true });
  const texts = {
    'package.json': '{"name":"badge","scripts":{"build":"node build.mjs"}}',
    'yarn.lock': '',
    'build.mjs': script,
    ...held,
  };
  for (const [file, text] of Object.entries(texts)) {
    await writeFile(join(folder, file), text);
  }
  const told: Array<{ topic: string; body: unknown; at: number }> = [];
  let again = 0;
  const host = standIn<ToolServiceHost>({
    item: 'badge',
    project: name,
    settingOf: () => Promise.resolve(undefined),
    where: { root, file: folder },
    offered: { ownComputer: true, online: false, processes: true, network: true },
    push: (topic: string, body: unknown) => void told.push({ topic, body, at: Date.now() }),
    checkAgain: () => void again++,
    checked: () => Promise.resolve(checked),
    io: () => io,
  });
  const calls = nodeCalls(tool, { solution: false, folder: true });
  const call = async <T>(called: string, args: object = {}): Promise<T> =>
    present(calls[called], called).run(args, host) as Promise<T>;
  const written = () => told.filter(one => one.topic === CONSOLE).map(one => one.body as ConsoleTold);
  const lines = () => written().flatMap(one => one.lines.map(line => line.text));
  /* what the pages of the item are told of the work, beside the console */
  const work = () => told.filter(one => one.topic !== CONSOLE).map(one => one.topic);
  const until = async (line: string) => {
    for (let at = 0; !lines().includes(line); at++) {
      assert.ok(at < 400, `${line} in ${lines().join(' | ')}`);
      await wait(25);
    }
  };
  const run = () =>
    (
      present(
        told.find(one => one.topic === STARTED),
        'the start',
      ).body as WorkStarted
    ).run;
  return { folder, call, lines, work, state: () => written().at(-1)?.about, until, run, again: () => again };
}

test('what an installation and a build write is told as it comes, and the build says which compiler it ran', async () => {
  const one = await component('follows', `console.log('first'); setTimeout(() => process.stdout.write('last'), 700);`);
  const building = one.call<Built>('build');
  await one.until('first');
  assert.ok(!one.lines().includes('last'), 'the first line is told before the build is over');
  const built = await building;
  assert.deepEqual(one.lines(), ['> yarn install', 'installing', '> node --run build', 'first', 'last']);
  assert.deepEqual([built.ok, built.compiler, built.stopped], [true, '5.9.3', undefined]);
  assert.deepEqual(one.work(), [STARTED, ENDED]);
  assert.deepEqual([one.state()?.key, one.state()?.state, one.state()?.code], ['build', 'ended', 0]);
  assert.ok(one.again() > 0, 'the types are checked again');
});

test('Stop ends a build and everything it started', async () => {
  const one = await component(
    'stops',
    `import { spawn } from 'node:child_process';
     const child = spawn(process.execPath, ['-e', "setInterval(() => require('fs').appendFileSync('beats', '.'), 50)"]);
     console.log('under way'); setInterval(() => {}, 1000);`,
  );
  const building = one.call<Built>('build');
  await one.until('under way');
  await wait(300);
  assert.deepEqual(await one.call('stop', { run: one.run() }), { stopped: true });
  const built = await building;
  assert.deepEqual([built.ok, built.stopped], [false, true]);
  assert.equal(one.state()?.state, 'stopped');
  await wait(200);
  const beats = async () => (await readFile(join(one.folder, 'beats'), 'utf8')).length;
  const then = await beats();
  await wait(400);
  assert.ok(then > 0);
  assert.equal(await beats(), then, 'what the build started goes on');
  assert.deepEqual(await one.call('stop', { run: one.run() }), { stopped: false });
});

test('a failed installation starts no build', async () => {
  const one = await component('fails', `console.log('built');`, { fails: '' });
  await assert.rejects(one.call('build'), /yarn install failed with exit code 3: .*no such package/s);
  assert.deepEqual(one.lines().slice(0, 3), ['> yarn install', 'installing', 'no such package']);
  assert.deepEqual([one.work(), one.state()?.state], [[STARTED, ENDED], 'refused']);
});

test('a build that fails lists what the compiler said, and what the check lists too once', async () => {
  const listed = {
    path: 'src/a.ts',
    line: 1,
    column: 7,
    code: 'TS2322',
    severity: 'error',
    message: 'Listed',
  } as const;
  const one = await component(
    'finds',
    `console.log("src/a.ts(1,7): error TS2322: Type 'string' is not assignable to type 'number'.");
     console.log("src/b.ts(2,3): error TS2304: Cannot find name 'x'."); process.exit(2);`,
    {},
    { state: 'checked', errors: 1, warnings: 0, missing: [], by: 'TypeScript 6.0.3', findings: [listed] },
  );
  const built = await one.call<Built>('build');
  assert.deepEqual([built.ok, built.code !== 0], [false, true]);
  assert.deepEqual(
    built.diagnostics.map(found => found.code),
    ['TS2322', 'TS2304'],
  );
  assert.deepEqual(
    built.unlisted?.map(found => found.file),
    ['src/b.ts'],
  );
});
