/* The trends and triggers of a hype cycle graph as Link lists and updates them (service/items/items.ts): by id or by
   place, each list by its own letter, and the file written as the editor writes it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { items } from '../service/items/items';
import type { HypeGraphDocument } from '../document';
import { present } from '../../../../../core/platform/present';
import { standIn } from '../../../../../../test/support/stand-in';

const DOC = standIn<HypeGraphDocument>({
  trends: [
    { id: 'ai', name: 'AI agents', start: '2024-01', stop: '2027-01', row: 0, phases: 2 },
    { name: 'Quantum', start: '2025-01', stop: '2030-01', row: 1, phases: 1 },
  ],
  triggers: [{ name: 'Launch', at: '2024-06', row: 2 }],
  influences: [{ trigger: 0, to: 1 }],
});

test('a hype cycle graph lists its trends and triggers by id or by place', () => {
  assert.deepEqual(
    items.items(DOC).map(one => [one.key, one.name, one.what]),
    [
      ['ai', 'AI agents', 'Trend'],
      ['@t.1', 'Quantum', 'Trend'],
      ['@g.0', 'Launch', 'Trigger'],
    ],
  );
});

test('a trend or a trigger takes an id and a name, and the document it was given stays as it was', () => {
  const trigger = present(
    items.update(DOC, { key: '@g.0', newId: 'a1b2c3d4e5', name: 'Release' }),
    "items.update(DOC, { key: '@g.0', newId: 'a1b2c3d4e5', nam...",
  );
  assert.deepEqual(
    [present(trigger.triggers[0], 'trigger.triggers[0]').id, present(trigger.triggers[0], 'trigger.triggers[0]').name],
    ['a1b2c3d4e5', 'Release'],
  );
  assert.equal(present(DOC.triggers[0], 'DOC.triggers[0]').id, undefined);
  const trend = present(
    items.update(DOC, { key: 'ai', name: 'Agents' }),
    "items.update(DOC, { key: 'ai', name: 'Agents' })",
  );
  assert.equal(present(trend.trends[0], 'trend.trends[0]').name, 'Agents');
  assert.equal(items.update(DOC, { key: '@t.0', name: 'X' }), undefined, 'the place of a trend that has an id');
  assert.equal(items.update(DOC, { key: '@g.4', name: 'X' }), undefined);
  assert.deepEqual(items.read(items.write(trend)), trend);
  assert.ok(items.write(trend).endsWith('}\n'));
});
