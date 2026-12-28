/* A tool's settings panel (src/core/client/portal/settings/dialog.tsx, withPanels): a tool's own settings go under
   the tool's row of Tools, in the order they come in, and a setting whose row is not shown stays a row of its own. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withPanels, type SettingRow } from '../../src/core/client/portal/settings/use-fetch';
import { needsTip } from '../../src/core/client/portal/ide/dialogs/layered/tool-rows';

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
    present(rows[0], 'rows[0]').panel?.map(one => one.key),
    ['toolSettings.map.set', 'toolSettings.map.size'],
  );
  /* a tool without settings of its own has no panel, so its row has nothing to open */
  assert.equal(present(rows[1], 'rows[1]').panel, undefined);
});

test('a setting whose row is not shown stays a row of its own', () => {
  const rows = withPanels([row('toolSettings.map.set', 'tools.map'), row('tools.text')]);
  assert.deepEqual(
    rows.map(one => one.key),
    ['toolSettings.map.set', 'tools.text'],
  );
});

test("a tool's needs are listed one to a line, those it can do without after them", () => {
  assert.equal(
    needsTip([
      { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
      { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
      { tool: 'library-geo', range: '>=0.0.1 <1.0.0' },
    ]),
    'Needs:\nide-shell >=0.0.1 <1.0.0\nlibrary-geo >=0.0.1 <1.0.0\n\nOptional:\nide-agent >=0.0.1 <1.0.0',
  );
  assert.equal(needsTip([{ tool: 'ide-agent', range: '*', optional: true }]), 'Optional:\nide-agent *');
});

test('a setting shown only while another holds some values is left out of the panel while it does not', () => {
  const source = (value: string): SettingRow => ({ ...row('toolOwn.cp.source', 'tools.cp'), value });
  const folder: SettingRow = {
    ...row('toolOwn.cp.folder', 'tools.cp'),
    shownWhen: { key: 'toolOwn.cp.source', is: ['local'] },
  };
  const key: SettingRow = {
    ...row('toolSecrets.cp.key', 'tools.cp'),
    shownWhen: { key: 'toolOwn.cp.source', is: ['compliance', 'managed'] },
  };
  const shown = (value: string) =>
    present(withPanels([row('tools.cp'), source(value), folder, key])[0], 'the one asked of withPanels').panel?.map(
      one => one.key,
    );
  assert.deepEqual(shown('local'), ['toolOwn.cp.source', 'toolOwn.cp.folder']);
  assert.deepEqual(shown('managed'), ['toolOwn.cp.source', 'toolSecrets.cp.key']);
});
