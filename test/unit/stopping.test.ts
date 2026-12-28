/* How the program stops when it is asked to (src/service/stopping.ts, ADP-RUNTIME-008). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closesOn } from '../../src/service/stopping';

/* a process that hears a signal when the test says so, and the codes it ended with */
const stoppable = () => {
  const heard = new Map<string, () => void>();
  const ended: number[] = [];
  return {
    ended,
    asked: (signal: string): void => heard.get(signal)?.(),
    process: {
      on: (signal: string, run: () => void) => heard.set(signal, run),
      exit: (code: number) => void ended.push(code),
    },
  };
};
const moment = (ms = 0): Promise<void> => new Promise(done => setTimeout(done, ms));

for (const signal of ['SIGINT', 'SIGTERM']) {
  test(`${signal} closes what was started, and the program ends once that is done`, async () => {
    const { process, asked, ended } = stoppable();
    let closed!: () => void;
    let closes = 0;
    closesOn(process, () => {
      closes++;
      return new Promise(done => {
        closed = done;
      });
    });
    assert.equal(closes, 0);
    asked(signal);
    await moment();
    assert.deepEqual([closes, ended], [1, []], 'before it is closed');
    closed();
    await moment();
    assert.deepEqual(ended, [0]);
  });
}

test('a program that cannot be closed, or is asked twice, ends all the same', async () => {
  const failing = stoppable();
  closesOn(failing.process, () => Promise.reject(new Error('no')));
  failing.asked('SIGTERM');
  await moment();
  assert.deepEqual(failing.ended, [1]);

  const stuck = stoppable();
  closesOn(stuck.process, () => new Promise(() => undefined), 20);
  stuck.asked('SIGTERM');
  await moment(60);
  assert.deepEqual(stuck.ended, [1], 'where it takes too long');

  const twice = stoppable();
  closesOn(twice.process, () => new Promise(() => undefined), 20);
  twice.asked('SIGINT');
  twice.asked('SIGINT');
  assert.deepEqual(twice.ended, [1], 'at once, the second time');
  await moment(40);
});
