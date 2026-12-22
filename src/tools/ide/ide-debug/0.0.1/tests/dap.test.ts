/* Speaking the Debug Adapter Protocol with a debugger, as netcoredbg: messages written with their header and read back in whatever
   pieces they arrive, a request answered by its response, an event told, and what the IDE is told of each event in its
   own words (client/public.ts), a breakpoint the debugger names by its id included. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DapClient, DapReader, dapFrame, type DapMessage } from '../dap';
import { eventOf, frameOf } from '../client/public';

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const joined = (...frames: Uint8Array[]): Uint8Array => {
  const all = new Uint8Array(frames.reduce((sum, one) => sum + one.length, 0));
  let at = 0;
  for (const one of frames) {
    all.set(one, at);
    at += one.length;
  }
  return all;
};

test('a message is its JSON after a header that counts its bytes, not its letters', () => {
  const frame = new TextDecoder().decode(dapFrame({ seq: 1, type: 'event', event: 'output', body: { output: 'Ω' } }));
  const json = '{"seq":1,"type":"event","event":"output","body":{"output":"Ω"}}';
  assert.equal(frame, `Content-Length: ${bytes(json).length}\r\n\r\n${json}`);
});

test('messages are read whole however they are cut, and what is no message is skipped', () => {
  const first: DapMessage = { seq: 1, type: 'event', event: 'initialized' };
  const second: DapMessage = { seq: 2, type: 'response', request_seq: 1, success: true, command: 'initialize' };
  const all = joined(bytes('Content-Length: x\r\n\r\n'), dapFrame(first), dapFrame(second));
  for (const cut of [1, 7, 30, all.length - 1]) {
    const reader = new DapReader();
    const read = [...reader.push(all.subarray(0, cut)), ...reader.push(all.subarray(cut))];
    assert.deepEqual(read, [first, second], `cut at ${cut}`);
  }
});

test('a request is answered by the response that names it, a refusal is an error, and events are told', async () => {
  const written: DapMessage[] = [];
  const told: Array<[string, unknown]> = [];
  const reader = new DapReader();
  const client = new DapClient(
    frame => written.push(...reader.push(frame)),
    (event, body) => told.push([event, body]),
  );
  const threads = client.ask<{ threads: unknown[] }>('threads');
  const step = client.ask('next', { threadId: 1 });
  assert.deepEqual(
    written.map(one => [one.seq, one.command]),
    [
      [1, 'threads'],
      [2, 'next'],
    ],
  );
  client.heard(
    joined(
      dapFrame({ seq: 9, type: 'response', request_seq: 2, success: false, command: 'next', message: 'not stopped' }),
      dapFrame({ seq: 10, type: 'event', event: 'stopped', body: { reason: 'step', threadId: 1 } }),
      dapFrame({ seq: 11, type: 'response', request_seq: 1, success: true, command: 'threads', body: { threads: [] } }),
    ),
  );
  assert.deepEqual(await threads, { threads: [] });
  await assert.rejects(step, /not stopped/);
  assert.deepEqual(told, [['stopped', { reason: 'step', threadId: 1 }]]);
  /* a request of the debugger's own is answered as done */
  client.heard(dapFrame({ seq: 12, type: 'request', command: 'runInTerminal' }));
  assert.deepEqual(
    { type: written.at(-1)?.type, request_seq: written.at(-1)?.request_seq, success: written.at(-1)?.success },
    { type: 'response', request_seq: 12, success: true },
  );
  /* what waits when the debugger ends is refused */
  const late = client.ask('continue');
  client.ended('The debugger ended.');
  await assert.rejects(late, /ended/);
});

test('what the IDE is told of the events of the debugger, in its own words', () => {
  const known = new Map([[4, { address: 'src/App/Program.cs', line: 12 }]]);
  const exit: { code?: number } = {};
  assert.deepEqual(eventOf('stopped', { reason: 'breakpoint', threadId: 7 }, known, exit), {
    type: 'stopped',
    thread: 7,
    reason: 'breakpoint',
  });
  assert.deepEqual(eventOf('stopped', { reason: 'exception', threadId: 7, text: 'Boom' }, known, exit), {
    type: 'stopped',
    thread: 7,
    reason: 'exception',
    text: 'Boom',
  });
  assert.deepEqual(eventOf('continued', { threadId: 7 }, known, exit), { type: 'resumed', thread: 7 });
  assert.deepEqual(eventOf('output', { category: 'stderr', output: 'oops\n' }, known, exit), {
    type: 'output',
    text: 'oops\n',
    err: true,
  });
  assert.equal(eventOf('output', { category: 'telemetry', output: '{}' }, known, exit), undefined);
  /* a breakpoint named by its file and line, and one by the id the debugger gave it when it was set */
  assert.deepEqual(
    eventOf('breakpoint', { breakpoint: { verified: true, line: 3, source: { address: 'a/B.cs' } } }, known, exit),
    { type: 'breakpoint', address: 'a/B.cs', line: 3, verified: true },
  );
  assert.deepEqual(eventOf('breakpoint', { breakpoint: { id: 4, verified: true } }, known, exit), {
    type: 'breakpoint',
    address: 'src/App/Program.cs',
    line: 12,
    verified: true,
  });
  assert.equal(eventOf('breakpoint', { breakpoint: { id: 5, verified: true } }, known, exit), undefined);
  assert.equal(eventOf('module', {}, known, exit), undefined);
  /* the end says the code the program exited with */
  assert.equal(eventOf('exited', { exitCode: 3 }, known, exit), undefined);
  assert.deepEqual(eventOf('terminated', {}, known, exit), { type: 'ended', code: 3 });
});

test('a frame of the call stack names its file by its address from the root, where it is one of the project', () => {
  assert.deepEqual(
    frameOf({ id: 1, name: 'Main()', line: 16, column: 13, source: { address: 'src/App/Program.cs' } }),
    {
      id: 1,
      name: 'Main()',
      line: 16,
      column: 13,
      address: 'src/App/Program.cs',
    },
  );
  assert.deepEqual(frameOf({ id: 2, name: '[External Code]', line: 0 }), { id: 2, name: '[External Code]', line: 0 });
});
