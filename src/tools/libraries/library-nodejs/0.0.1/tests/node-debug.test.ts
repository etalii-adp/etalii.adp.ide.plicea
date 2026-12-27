/* Debugging a script of a package under the inspector of Node.js, as the agent debugs it (ide-debug's calls, with the
   Node.js tools' launcher): a real program of TypeScript stops at the breakpoint on its line, its variables and an
   expression are read there, it steps and runs on to its end, and what it wrote is told. A script that starts npm,
   which starts the program, is debugged the same way, each process of Node.js attached in turn. The inspector's own
   words for a breakpoint's file and a value are held to what Node.js says. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, before, test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { callsOf } from '../../../../ide/ide-io/0.0.1/service/calls-of';
import { files } from '../../../../ide/ide-io/0.0.1/service/public';
import { loopbackOf, networkOf, processesOf } from '../../../../ide/ide-io/0.0.1/service/processes-of';
import { chatterOf, fileUrlOf, nodeCalls, pathOfUrl, valueOf } from '../public';

const tool = { kind: { called: 'code-nodejs-project' }, io: { commands: ['node'], loopback: true as const } };
const MAIN = [
  'const start: number = 2;',
  'function twice(n: number): number {',
  '  const doubled = n * 2;',
  '  return doubled;',
  '}',
  "console.log('result', twice(start));",
  '',
].join('\n');

let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-node-debug-'));
  await writeFile(
    join(root, 'package.json'),
    JSON.stringify({ name: 'debugged', scripts: { start: 'node main.ts', via: 'npm run start' } }, null, 2),
  );
  await writeFile(join(root, 'main.ts'), MAIN);
  /* nothing to install: a folder of installed dependencies is there */
  await mkdir(join(root, 'node_modules'));
});
after(async () => {
  await rm(root, { recursive: true, force: true });
});

const hostOf = (pushed: unknown[]): ToolServiceHost => ({
  item: 'item',
  project: 'project',
  account: 'account',
  secret: () => Promise.resolve(undefined),
  setting: () => Promise.resolve(undefined),
  settingOf: () => Promise.resolve(undefined),
  kept: () => Promise.resolve(null),
  keep: () => Promise.resolve(undefined),
  forget: () => Promise.resolve(undefined),
  push: (_topic, body) => void pushed.push(body),
  offered: { ownComputer: true, online: false, processes: true, network: true },
  where: { root, file: join(root, 'package.json') },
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

const calls = nodeCalls(tool, { solution: false });
const call = (name: string, args: Record<string, unknown>, host: ToolServiceHost): Promise<string> => {
  const one = calls[name] as ToolCall<Record<string, unknown>, string>;
  return Promise.resolve(one.run(args, host));
};
const sessionIn = (said: string): string => /session (\w+)/.exec(said)?.[1] ?? '';

for (const script of ['start', 'via']) {
  test(`the script ${script} stops at its breakpoint, is read there, steps and runs to its end`, async () => {
    const pushed: unknown[] = [];
    const host = hostOf(pushed);
    const started = await call(
      'debug_start',
      { script, breakpoints: [{ file: 'main.ts', lines: [3] }], seconds: 60 },
      host,
    );
    const session = sessionIn(started);
    assert.ok(session, started);
    assert.match(started, /stopped \(breakpoint\)/, started);
    assert.match(started, /twice at main\.ts:3/, started);
    assert.match(started, /The line: const doubled = n \* 2;/, started);

    const variables = await call('debug_variables', { session }, host);
    assert.match(variables, /- n \(number\) = 2/, variables);
    assert.match(await call('debug_evaluate', { session, expression: 'n * 10' }, host), /= 20$/);

    const stepped = await call('debug_step', { session, how: 'over', seconds: 30 }, host);
    assert.match(stepped, /stopped \(step\)/, stepped);
    assert.match(stepped, /main\.ts:4/, stepped);
    assert.match(await call('debug_variables', { session }, host), /- doubled \(number\) = 4/);

    const ended = await call('debug_continue', { session, seconds: 60 }, host);
    assert.match(ended, /The program ended with exit code 0/, ended);
    assert.match(ended, /result 4/, ended);
    assert.ok(
      pushed.some(one => (one as { event?: string }).event === 'terminated'),
      'the pages are told the session ended',
    );
    await assert.rejects(call('debug_stack', { session }, host), /ended/);
  });
}

test('a program without a breakpoint runs to its end, and a file that takes none is refused', async () => {
  const host = hostOf([]);
  await assert.rejects(
    call('debug_start', { script: 'start', breakpoints: [{ file: 'package.json', lines: [1] }] }, host),
    /takes no breakpoints/,
  );
  const said = await call('debug_start', { script: 'start', seconds: 60 }, host);
  assert.match(said, /The program ended with exit code 0/, said);
  assert.match(said, /result 4/, said);
});

test('the inspector names files and values as Node.js does', () => {
  for (const path of ['/a b/c#d%e@f+g^h|i[j].ts', '/home/user/main.ts']) {
    assert.equal(fileUrlOf(path), pathToFileURL(path).href);
    assert.equal(pathOfUrl(fileUrlOf(path)), path);
  }
  assert.equal(fileUrlOf('C:\\work\\a b.ts'), 'file:///C:/work/a%20b.ts');
  assert.equal(pathOfUrl('file:///C:/work/a%20b.ts'), 'C:\\work\\a b.ts');
  assert.equal(pathOfUrl('node:internal/main'), undefined);
  assert.equal(valueOf({ type: 'string', value: 'it "is"' }), '"it \\"is\\""');
  assert.equal(valueOf({ type: 'object', subtype: 'null', value: null }), 'null');
  assert.equal(valueOf({ type: 'object', className: 'Array', description: 'Array(3)' }), 'Array(3)');
  assert.equal(valueOf({ type: 'number', unserializableValue: 'NaN' }), 'NaN');
  assert.deepEqual(chatterOf('Debugger listening on ws://127.0.0.1:9229/abc'), {
    chatter: true,
    address: 'ws://127.0.0.1:9229/abc',
  });
  assert.deepEqual(chatterOf('Waiting for the debugger to disconnect...'), { chatter: true });
  assert.deepEqual(chatterOf('result 4'), { chatter: false });
});
