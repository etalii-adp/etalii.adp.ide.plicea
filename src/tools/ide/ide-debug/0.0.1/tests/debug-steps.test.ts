/* A step the program finished before the page heard its answer: the program stands at the next line then, and the Debug
   tool window is not told that it runs, which would clear its call stack and its variables for good. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DebugConnection, DebugEvent, Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import { debugItem } from '../client/public';

const item = { id: 'cli', name: 'cli', kind: 'pyproj', parent: null } as unknown as Item;

/* what the window is told of a step, where the program stops before the step is answered, or after */
async function toldOfStep(stopsFirst: boolean): Promise<string[]> {
  let push: (body: unknown) => void = () => undefined;
  let connection: DebugConnection | undefined;
  const stop = (): void => {
    push({ session: 's', event: 'stopped', body: { threadId: 1, reason: 'step' } });
  };
  const host = {
    problems: { failed: (_: Item, why: string) => assert.fail(why) },
    debug: {
      debugging: () => false,
      start: async (one: DebugConnection) => {
        connection = one;
        return true;
      },
    },
    service: {
      on: (_type: string, _topic: string, run: (body: unknown) => void) => {
        push = run;
        return () => undefined;
      },
      call: async (_: Item, name: string) => {
        if (name === 'debugAsk' && stopsFirst) {
          stop();
        }
        return { session: 's' };
      },
    },
  } as unknown as ToolHost;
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
