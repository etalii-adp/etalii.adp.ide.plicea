/* The settings panel of NATO Vector Graphics data under its row of Settings > Tools: its NVG version, Symbol set, Symbol
   size and Drawing hints. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ToolHost } from '../../../../../core/client/common/tool/kit';
import { present } from '../../../../../core/platform/present';
import { standIn } from '../../../../../../test/support/stand-in';

test('NATO Vector Graphics data has its NVG version and Symbol set in its settings panel: APP-6B unless a level says APP-6D', async () => {
  const { settings, symbolSetOf, symbolSizeOf, drawingHintsOf } = await import('../client/tool-settings');
  const [version, set, size, hints] = settings;
  assert.equal(settings.length, 4);
  /* no page of its own, so both are drawn under the tool's row of Tools */
  assert.ok(settings.every(one => one.page === undefined));
  assert.equal(present(version, 'version').label, 'NVG version');
  assert.deepEqual(present(version, 'version').options, [['2.0.2', '2.0.2']]);
  assert.equal(present(version, 'version').fallback, '2.0.2');
  assert.equal(present(set, 'set').label, 'Symbol set');
  assert.deepEqual(
    present(set, 'set').options?.map(([id]) => id),
    ['app6b', 'app6d'],
  );
  assert.equal(present(set, 'set').fallback, 'app6b');
  const host = (said: unknown) => standIn<ToolHost>({ settings: { setting: () => said } });
  assert.equal(symbolSetOf(host(undefined)), 'app6b');
  assert.equal(symbolSetOf(host('app6d')), 'app6d');
  assert.equal(symbolSetOf(host('2525z')), 'app6b');
  /* how large a symbol is drawn, Medium unless a level says otherwise (Peter, 2026-12-15) */
  assert.equal(present(size, 'size').label, 'Symbol size');
  assert.deepEqual(
    present(size, 'size').options?.map(([id]) => id),
    ['24', '36', '48', '64'],
  );
  assert.equal(present(size, 'size').fallback, '36');
  assert.equal(symbolSizeOf(host(undefined)), 36);
  assert.equal(symbolSizeOf(host('64')), 64);
  assert.equal(symbolSizeOf(host('1000')), 36);
  /* the hint while a graphic is drawn is said only where a level asks for it */
  assert.deepEqual(
    [present(hints, 'hints').label, present(hints, 'hints').kind, present(hints, 'hints').fallback],
    ['Drawing hints', 'toggle', false],
  );
  assert.equal(drawingHintsOf(host(undefined)), false);
  assert.equal(drawingHintsOf(host(true)), true);
});
