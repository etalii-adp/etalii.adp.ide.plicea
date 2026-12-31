/* A step the program finished before the page heard its answer: the program stands at the next line then, and the Debug
   tool window is not told that it runs, which would clear its call stack and its variables for good. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type {
  DebugConnection,
  DebugEvent,
  Item,
  PageReach,
  ToolHost,
} from '../../../../../core/client/portal/tool/kit';
import { debugItem } from '../client/public';
import { reachOf } from '../client/reach';
import { standIn } from '../../../../../../test/support/stand-in';

const item = standIn<Item>({ id: 'cli', name: 'cli', kind: 'code-python-project', parent: null });

/* what the window is told of a step, where the program stops before the step is answered, or after */
async function toldOfStep(stopsFirst: boolean): Promise<string[]> {
  let push: (body: unknown) => void = () => undefined;
  let connection: DebugConnection | undefined;
  const stop = (): void => {
    push({ session: 's', event: 'stopped', body: { threadId: 1, reason: 'step' } });
  };
  const host = standIn<ToolHost>({
    problems: { failed: (_: Item, why: string) => assert.fail(why) },
    debug: {
      debugging: () => false,
      start: (one: DebugConnection) => {
        connection = one;
        return Promise.resolve(true);
      },
    },
    service: {
      on: (_type: string, _topic: string, run: (body: unknown) => void) => {
        push = run;
        return () => undefined;
      },
      call: (_: Item, name: string) => {
        if (name === 'debugAsk' && stopsFirst) {
          stop();
        }
        return Promise.resolve({ session: 's' });
      },
    },
  });
  await debugItem(host, item, 'adp/code-python-project', ['.py']);
  assert.ok(connection);
  const told: DebugEvent[] = [];
  connection.on(event => told.push(event));
  await connection.stepOver(1);
  if (!stopsFirst) {
    stop();
  }
  return told.map(one => one.type);
}

test('a step that ends before its answer leaves the program stopped', async () => {
  assert.deepEqual(await toldOfStep(true), ['stopped']);
});
test('a step that takes a while runs until it stops', async () => {
  assert.deepEqual(await toldOfStep(false), ['resumed', 'stopped']);
});

test('a program that cannot be debugged says why in the Problems, which are shown', async () => {
  const said: string[] = [];
  const shown: string[] = [];
  reachOf(
    standIn<PageReach>({
      own: () => ({ read: () => undefined, changed: () => undefined }),
      windows: { offered: (id: string) => id === 'problems', show: (id: string) => void shown.push(id) },
    }),
  );
  const host = standIn<ToolHost>({
    problems: { failed: (_: Item, why: string) => void said.push(why) },
    debug: { debugging: () => false, start: () => assert.fail('nothing is debugged') },
    service: {
      on: () => () => undefined,
      call: () => Promise.reject(new Error('netcoredbg cannot be found')),
    },
  });
  await debugItem(host, item, 'adp/code-dotnet-project', ['.cs']);
  assert.deepEqual(said, ['netcoredbg cannot be found']);
  assert.deepEqual(shown, ['problems']);
});
