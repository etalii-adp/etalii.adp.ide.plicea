/* The Toolbox without a page: what a search leaves of what can be added, and what an item offers. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../../../../../test/support/no-page';
import { standIn } from '../../../../../../test/support/stand-in';
import type { Item, PageReach, ToolboxGroup } from '../../../../../core/client/portal/tool/kit';
import { found, kindEntries, kindOf, offerFor, reachOf } from '../client/window';

const KIND = { label: 'Mind Map', icon: 'mind', colour: 'purple' };
reachOf(
  standIn<PageReach>({
    model: { lockedBy: (item: Item) => (item.name === 'Linked' ? 'It is linked from elsewhere' : '') },
    kinds: { of: { 'knowledge-mind-map': KIND }, colour: () => 'purple', word: () => 'Diagram' },
  }),
);
const item = (of: Partial<Item>): Item => standIn<Item>({ kind: 'knowledge-mind-map', name: 'Ideas', ...of });
const GROUPS = standIn<ToolboxGroup[]>([
  {
    title: 'Areas',
    entries: [
      { id: 'circular', label: 'Circular', hint: 'Fires Areas / Fire Support Area' },
      { id: 'corridor', label: 'Corridor' },
    ],
  },
  { title: 'Points', entries: [{ id: 'point', label: 'Waypoint' }] },
]);

test('a search finds entries by their name and by where they are, and leaves the groups that have one', () => {
  assert.equal(found(GROUPS, '  '), GROUPS);
  assert.deepEqual(
    found(GROUPS, ' FIRE support ').map(group => [group.title, group.entries.map(entry => entry.id)]),
    [['Areas', ['circular']]],
  );
  assert.deepEqual(
    found(GROUPS, 'corr').map(group => group.entries.length),
    [1],
  );
  assert.deepEqual(found(GROUPS, 'nothing like it'), []);
});

test('an item offers what can be added to it, and says why it cannot be where there is something to add', () => {
  const offered = offerFor(item({}), 'Diagram', 'the map', GROUPS);
  assert.deepEqual([offered.icon, offered.colour, offered.name, offered.locked], ['mind', 'purple', 'Ideas', '']);
  assert.equal(offerFor(item({ icon: 'star' }), 'Diagram').icon, 'star');
  const linked = item({ name: 'Linked' });
  assert.equal(offerFor(linked, 'Diagram', 'the map', GROUPS).locked, 'It is linked from elsewhere');
  /* with nothing to add there is nothing to say of it */
  assert.equal(offerFor(linked, 'Diagram').locked, '');
  /* a file of the File System view is of no kind */
  assert.equal(offerFor(item({ pseudo: true }), 'Text').icon, 'file');
});

test('a kind a level takes is an entry, which leads back to the kind', () => {
  const [entry] = kindEntries(['knowledge-mind-map']);
  assert.deepEqual(entry, { id: 'kind:knowledge-mind-map', ...KIND });
  assert.equal(kindOf('kind:knowledge-mind-map'), 'knowledge-mind-map');
});
