/* A row of a knowledge table linked with a node of a mind map on real files (ide-links): each holds a ShortGuid of its
   own (src/core/platform/ids.ts), which a table takes as a row's and Link as an item's, so the two take one of the two
   ids, the other with every reference to it, and the row is listed by that id from then on, which is how its menu finds
   the mind map to list under Link. */
// tag: real git
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { realOpened as opened } from '../../../../../../test/support/for-tools';
import { present } from '../../../../../core/platform/present';

/* of the Smart Charging Strategy example */
const MIND = 'explore/charging-options.mm';
const TABLE = 'knowledge/risks.adp';
const SHORT_GUID = /^[0-9a-z]{25}$/;

test('a row linked with a node of a mind map shares one id with it, and is listed as linked', async () => {
  const { project, item, onDisk } = await opened('smart-charging-strategy');
  const mind = await item(MIND);
  const table = await item(TABLE);
  const listed = await project.content.linkables();
  const rows = present(
    listed.find(one => one.itemId === table.id),
    'listed.find(one => one.itemId === table.id)',
  ).items;
  const row = present(
    rows.find(one => one.name === 'Every car starts charging at midnight'),
    "rows.find(one => one.name === 'Every car starts charging ...",
  );
  assert.ok(row?.id, 'a row is known by its id');
  assert.match(row.id, SHORT_GUID);
  assert.equal(row.key, row.id);
  const node = present(
    present(
      listed.find(one => one.itemId === mind.id),
      'listed .find(one => one.itemId === mind.id)',
    ).items.find(one => one.id && one.key !== '@' && one.uses === 1),
    "present(listed .find(one => one.itemId === mind.id), 'lis...",
  );
  assert.match(present(node.id, 'node.id'), SHORT_GUID, 'a node of the mind map holds an id of its own');

  const { id } = await project.content.linkItems(
    [
      { itemId: table.id, key: row.key },
      { itemId: mind.id, key: node.key },
    ],
    node.name,
    1,
  );
  assert.ok(id === row.id || id === node.id, 'both take one of the ids they held');
  const other = id === row.id ? present(node.id, 'node.id') : row.id;
  assert.match(
    await onDisk(TABLE),
    new RegExp(`- \\{ id: ${id}, cells: \\[\\{ property: [0-9a-z]{25}, text: "${node.name}" \\}`),
  );
  assert.ok((await onDisk(MIND)).includes(`"id": "${id}"`), 'the node holds it in its file');
  assert.ok(!(await onDisk(MIND)).includes(`"${other}"`), 'and nothing in the mind map names the other id');
  assert.ok(!(await onDisk(TABLE)).includes(other), 'nor in the table');

  const again = await project.content.linkables();
  const linked = present(
    again.find(one => one.itemId === table.id),
    'again.find(one => one.itemId === table.id)',
  ).items.find(one => one.id === id);
  assert.ok(linked, 'the row is listed by the id');
  assert.equal(linked.key, id);
  assert.equal(linked.uses, 2);
});
