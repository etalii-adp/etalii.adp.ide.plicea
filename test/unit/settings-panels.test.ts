/* A tool's settings panel (src/core/client/common/settings/dialog.tsx, withPanels): a tool's own settings go under
   the tool's row of Tools, in the order they come in, and a setting whose row is not shown stays a row of its own. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withPanels, type SettingRow } from '../../src/core/client/common/settings/dialog.tsx';

const row = (key: string, under?: string): SettingRow => ({
  key,
  label: key,
  kind: 'choice',
  value: '',
  from: 'Default',
  setHere: false,
  clashes: [],
  ...(under ? { under } : {}),
});

test("a tool's own settings go in the panel under the tool's row, in their order", () => {
  const rows = withPanels([
    row('tools.map'),
    row('toolSettings.map.set', 'tools.map'),
    row('tools.text'),
    row('toolSettings.map.size', 'tools.map'),
  ]);
  assert.deepEqual(
    rows.map(one => one.key),
    ['tools.map', 'tools.text'],
  );
  assert.deepEqual(
    rows[0]!.panel?.map(one => one.key),
    ['toolSettings.map.set', 'toolSettings.map.size'],
  );
  /* a tool without settings of its own has no panel, so its row has nothing to open */
  assert.equal(rows[1]!.panel, undefined);
});

test('a setting whose row is not shown stays a row of its own', () => {
  const rows = withPanels([row('toolSettings.map.set', 'tools.map'), row('tools.text')]);
  assert.deepEqual(
    rows.map(one => one.key),
    ['toolSettings.map.set', 'tools.text'],
  );
});

test('NATO Vector Graphics data has its Symbol set in its settings panel: APP-6B unless a level says APP-6D', async () => {
  const { settings, symbolSetOf } = await import('../../src/tools/adp-users/data-gis-nvg/client/symbol-set');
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
