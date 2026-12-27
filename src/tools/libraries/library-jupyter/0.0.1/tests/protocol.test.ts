/* What the messages of a run come to in a cell's outputs, as Jupyter writes them (protocol.ts, etalii.adp spec 123,
   FR-052, research R4): streams of one name follow on from each other, an update changes the outputs of its display id
   only, clear_output takes the outputs away at once or with the next one, and the messages of a kernel's IOPub channel
   as a Jupyter server sends them (a recorded exchange) are read as the same. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applied, messageOf, NOTHING_RAN, type OutputMessage } from '../protocol';

const run = (messages: readonly OutputMessage[]) => messages.reduce(applied, NOTHING_RAN).outputs;

test('streams of one name follow on, and another name starts an output of its own', () => {
  const outputs = run([
    { type: 'stream', name: 'stdout', text: 'one\ntw' },
    { type: 'stream', name: 'stdout', text: 'o\n' },
    { type: 'stream', name: 'stderr', text: 'careful\n' },
    { type: 'stream', name: 'stdout', text: 'three' },
  ]);
  assert.deepEqual(outputs, [
    { output_type: 'stream', name: 'stdout', text: ['one\n', 'two\n'] },
    { output_type: 'stream', name: 'stderr', text: ['careful\n'] },
    { output_type: 'stream', name: 'stdout', text: ['three'] },
  ]);
});

test('an update changes the outputs of its display id, and clear_output clears at once or with the next output', () => {
  const shown = run([
    { type: 'display_data', data: { 'text/plain': 'a' }, transient: { display_id: 'd1' } },
    { type: 'display_data', data: { 'text/plain': 'b' } },
    { type: 'update_display_data', data: { 'text/plain': 'c' }, transient: { display_id: 'd1' } },
    { type: 'update_display_data', data: { 'text/plain': 'z' }, transient: { display_id: 'nowhere' } },
  ]);
  assert.deepEqual(
    shown.map(one => one['data']),
    [{ 'text/plain': ['c'] }, { 'text/plain': ['b'] }],
  );
  const waiting = [
    { type: 'stream', name: 'stdout', text: 'old' },
    { type: 'clear_output', wait: true },
  ] as const;
  assert.equal(run(waiting).length, 1, 'with wait, what was shown stays until the next output');
  assert.deepEqual(run([...waiting, { type: 'stream', name: 'stdout', text: 'new' }]), [
    { output_type: 'stream', name: 'stdout', text: ['new'] },
  ]);
  assert.deepEqual(
    run([
      { type: 'stream', name: 'stdout', text: 'old' },
      { type: 'clear_output', wait: false },
    ]),
    [],
  );
});

test('results and errors as nbformat writes them', () => {
  assert.deepEqual(
    run([
      { type: 'execute_result', data: { 'text/plain': '2', 'application/json': { a: 1 } }, count: 4 },
      { type: 'error', ename: 'ValueError', evalue: 'no', traceback: ['Traceback', 'ValueError: no'] },
    ]),
    [
      {
        output_type: 'execute_result',
        execution_count: 4,
        data: { 'text/plain': ['2'], 'application/json': { a: 1 } },
        metadata: {},
      },
      { output_type: 'error', ename: 'ValueError', evalue: 'no', traceback: ['Traceback', 'ValueError: no'] },
    ],
  );
});

test("a kernel's IOPub messages as a Jupyter server sends them", () => {
  /* recorded from ipykernel 6.29 over a Jupyter server's WebSocket, the header and parent cut to their type */
  const recorded = [
    { msg_type: 'status', content: { execution_state: 'busy' } },
    { msg_type: 'execute_input', content: { code: 'print(1)\n2', execution_count: 7 } },
    { msg_type: 'stream', content: { name: 'stdout', text: '1\n' } },
    { msg_type: 'execute_result', content: { data: { 'text/plain': '2' }, metadata: {}, execution_count: 7 } },
    {
      msg_type: 'display_data',
      content: { data: { 'text/plain': 'x' }, metadata: {}, transient: { display_id: 'abc' } },
    },
    { msg_type: 'clear_output', content: { wait: true } },
    { msg_type: 'status', content: { execution_state: 'idle' } },
  ];
  const messages = recorded.map(messageOf);
  assert.deepEqual(messages, [
    undefined,
    undefined,
    { type: 'stream', name: 'stdout', text: '1\n' },
    { type: 'execute_result', data: { 'text/plain': '2' }, metadata: {}, count: 7 },
    { type: 'display_data', data: { 'text/plain': 'x' }, metadata: {}, transient: { display_id: 'abc' } },
    { type: 'clear_output', wait: true },
    undefined,
  ]);
});
