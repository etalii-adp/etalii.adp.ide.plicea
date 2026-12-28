/* What a technology radar offers the agent a person set (service/agent/agent.ts): its trends along the curve, and the
   functions that add, change and take them away. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../core/platform/present';
import type { HypeCycleDocument } from '../document';
import { agent } from '../service/agent/agent';

function run(
  doc: HypeCycleDocument,
  name: string,
  args: Record<string, unknown>,
): { doc: HypeCycleDocument; said: string } {
  const done = present(
    agent.functions.find(fn => fn.name === name),
    name,
  ).run(doc, args);
  return { doc: agent.read(agent.write(done.document ?? doc)), said: done.said };
}

test('trends are added, moved along the curve, renamed and taken away', () => {
  const added = run(agent.read(''), 'add_trends', {
    trends: [
      { name: 'Batteries', at: 20, plateau: '5 to 10 years', note: 'Solid state' },
      { name: 'Fusion', at: 5, plateau: 'over 10 years' },
      { name: 'batteries', at: 1, plateau: 'over 10 years' },
    ],
  });
  assert.match(added.said, /Added 2 trends\. Refused 1/);
  assert.match(
    agent.describe(added.doc),
    /along the curve:\n- "Fusion" \(id [0-9a-z]{25}\): at 5, Innovation trigger; plateau: over 10 years\n- "Batteries"/,
  );
  const changed = run(added.doc, 'change_trend', { trend: 'batteries', name: 'Cells', at: 60, note: '' });
  assert.deepEqual(changed.doc.trends[0], {
    id: added.doc.trends[0]?.id,
    name: 'Cells',
    at: 60,
    plateau: '5 to 10 years',
  });
  assert.match(changed.said, /Slope of enlightenment/);
  assert.equal(run(changed.doc, 'remove_trend', { trend: 'Fusion' }).doc.trends.length, 1);
  assert.throws(() => run(changed.doc, 'remove_trend', { trend: 'Other' }), /No trend is called/);
});
