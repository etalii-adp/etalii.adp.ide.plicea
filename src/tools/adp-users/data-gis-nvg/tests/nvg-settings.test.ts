/* The settings panel of NATO Vector Graphics data under its row of Settings > Tools: its NVG version and Symbol set. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

test('NATO Vector Graphics data has its NVG version and Symbol set in its settings panel: APP-6B unless a level says APP-6D', async () => {
  const { settings, symbolSetOf } = await import('../client/tool-settings');
  const [version, set] = settings;
  assert.equal(settings.length, 2);
  /* no page of its own, so both are drawn under the tool's row of Tools */
  assert.ok(settings.every(one => one.page === undefined));
  assert.equal(version!.label, 'NVG version');
  assert.deepEqual(version!.options, [['2.0.2', '2.0.2']]);
  assert.equal(version!.fallback, '2.0.2');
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
