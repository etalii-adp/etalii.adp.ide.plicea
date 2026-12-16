/* A row of a knowledge table linked with a node of a mind map on real files (ide-links): the node holds an id of its
   own that a table does not take as a row's, so both take a new id of Link, the node with every reference to it, and
   the row is listed by that id from then on, which is how its menu finds the mind map to list under Link. */
// tag: real git
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { realOpened as opened } from '../../../../../test/support/for-tools';

/* of the Smart Charging Strategy example */
const MIND = 'explore/charging-options.mm';
const TABLE = 'knowledge/risks.adp';

test('a row linked with a node of a mind map takes an id of Link with it, and is listed as linked', async () => {
  const { project, item, onDisk } = await opened('smart-charging-strategy');
  const mind = await item(MIND);
  const table = await item(TABLE);
  const listed = await project.content.linkables();
  const row = listed.find(one => one.itemId === table.id)!.items.find(one => one.key === '@rebound')!;
  assert.ok(row && !row.id, 'a row that was never linked is known by its place');
  const node = listed.find(one => one.itemId === mind.id)!.items.find(one => one.id && one.key !== '@')!;
  assert.match(node.id!, /^[0-9a-z]{12}$/, 'a node of the mind map holds an id of its own');

  const { id } = await project.content.linkItems(
    [
      { itemId: table.id, key: row.key },
      { itemId: mind.id, key: node.key },
    ],
    node.name,
    1,
  );
  assert.match(id, /^[0-9a-z]{10}$/, 'both take a new id of Link');
  assert.match(
    await onDisk(TABLE),
    new RegExp(`- \\{ id: ${id}, cells: \\[\\{ property: name, text: "${node.name}" \\}`),
  );
  assert.ok((await onDisk(MIND)).includes(`"id": "${id}"`), 'the node takes it in its file');
  assert.ok(!(await onDisk(MIND)).includes(`"${node.id}"`), 'and nothing in the mind map names its old id');

  const again = await project.content.linkables();
  const linked = again.find(one => one.itemId === table.id)!.items.find(one => one.id === id);
  assert.ok(linked, 'the row is listed by its new id');
  assert.equal(linked.key, id);
  assert.equal(linked.uses, 2);
});
