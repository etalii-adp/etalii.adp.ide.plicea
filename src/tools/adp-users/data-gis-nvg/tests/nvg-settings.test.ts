/* The settings panel of NATO Vector Graphics data under its row of Settings > Tools: its Symbol set. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

test('NATO Vector Graphics data has its Symbol set in its settings panel: APP-6B unless a level says APP-6D', async () => {
  const { settings, symbolSetOf } = await import('../client/symbol-set');
  const [set] = settings;
  assert.equal(settings.length, 1);
  /* no page of its own, so it is drawn under the tool's row of Tools */
  assert.equal(set!.page, undefined);
  assert.equal(set!.label, 'Symbol set');
  assert.deepEqual(
    set!.options?.map(([id]) => id),
    ['app6b', 'app6d'],
  );
  assert.equal(set!.fallback, 'app6b');
  const host = (said: unknown) => ({ settings: { setting: () => said } }) as never;
  assert.equal(symbolSetOf(host(undefined)), 'app6b');
  assert.equal(symbolSetOf(host('app6d')), 'app6d');
  assert.equal(symbolSetOf(host('2525z')), 'app6b');
});
