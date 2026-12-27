/* What a tool's service writes to the console: its commands as they write, one output for each thing that is done to an
   item, stopped by a person, read by the agent, and never with a secret in it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolCallIo, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { consoleCalls, consoled, consoledOn, outputSaid, stopConsoled, type ConsoleTold } from '../public';
import { standIn } from '../../../../../../test/support/stand-in';

/* a computer whose commands write their words, line by line, and end with 0; `forever` runs until it is stopped */
const io = standIn<ToolCallIo>({
  start: (
    command: string,
    args: readonly string[],
    _within: unknown,
    told: { out: (line: string, err: boolean) => void; exit: (code: number) => void },
  ) => {
    setImmediate(() => {
      for (const word of args) {
        told.out(word, word.startsWith('!'));
      }
      if (command !== 'forever') {
        told.exit(0);
      }
    });
    return Promise.resolve({
      stop: () =>
        setImmediate(() => {
          told.exit(1);
        }),
    });
  },
});
function hostOf(item: string) {
  const told: ConsoleTold[] = [];
  const host = standIn<ToolServiceHost>({
    item,
    project: 'p',
    where: { root: '/r', file: '/r/a' },
    push: (_: string, body: unknown) => void told.push(body as ConsoleTold),
  });
  return { host, told, lines: () => told.flatMap(one => one.lines.map(line => line.text)) };
}
const within = { root: '/r' };

test('a command writes to the console, and answers what it wrote whole', async () => {
  const { host, told, lines } = hostOf('writes');
  const ran = await consoled(host, { key: 'build', label: 'Build' }, output =>
    output
      .io(io, { shown: line => (line === '{json}' ? undefined : line), hides: 'secret' })
      .run('make', ['one', '{json}', 'a secret', '!wrong'], within),
  );
  assert.deepEqual(ran, { code: 0, out: 'one\n{json}\na secret', err: '!wrong' });
  assert.deepEqual(lines(), ['> make one {json} "a ***" !wrong', 'one', 'a ***', '!wrong']);
  assert.deepEqual([told.at(-1)?.about.state, told.at(-1)?.about.code], ['ended', 0]);
});
test('a person stops a program that runs on', async () => {
  const { host, told } = hostOf('stops');
  const id = await consoledOn(host, { key: 'run', label: 'Run' }, async (output, ended) => {
    await output.io(io).start('forever', [], within, { out: () => undefined, exit: ended });
    return output.id;
  });
  assert.ok(!stopConsoled({ ...host, project: 'another' }, id), 'another project stops nothing of this one');
  assert.ok(stopConsoled(host, id));
  await new Promise(done => setTimeout(done, 20));
  assert.equal(told.at(-1)?.about.state, 'stopped');
  assert.ok(!stopConsoled(host, id));
});
test('the same thing done twice at once has two outputs, and done again takes its own', async () => {
  const { host, told } = hostOf('twice');
  const build = () => consoled(host, { key: 'build', label: 'Build' }, output => Promise.resolve(output.id));
  await consoled(host, { key: 'build', label: 'Build' }, async () => build());
  await build();
  assert.deepEqual([...new Set(told.map(one => one.about.label))], ['Build', 'Build (2)']);
  assert.equal(told.at(-1)?.about.key, 'build');
});
test('what is refused is written, and the agent reads the last lines of any output', async () => {
  const { host } = hostOf('reads');
  await consoled(host, { key: 'build', label: 'Build' }, output => {
    output.write('a\nb\nc');
    return Promise.resolve();
  });
  await assert.rejects(
    consoled(host, { key: 'test', label: 'Tests' }, () => Promise.reject(new Error('no SDK'))),
    /no SDK/,
  );
  const { output } = consoleCalls('the project');
  const all = await (output as ToolCall<object, readonly ConsoleTold[]>).run({}, host);
  assert.equal(outputSaid(all, {}), 'Tests could not run. The console holds: build, test.\nIts last 1 lines:\nno SDK');
  assert.match(outputSaid(all, { output: 'build', lines: 2 }), /Its last 2 lines:\nb\nc$/);
  assert.match(outputSaid(all, { output: 'run' }), /holds no output called run/);
  assert.match(outputSaid([], {}), /holds no output of it/);
});
