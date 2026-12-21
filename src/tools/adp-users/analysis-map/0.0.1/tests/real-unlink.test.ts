/* Unlinking layers of map views on real files (ide-links): the Feeders layer is linked in three map views of the Atlas Platform. Unlink
   takes one map's layer out of its link with another: the two that leave together take one new id, the one left keeps
   the id, names stay, and one Undo takes it all back. What cannot be unlinked is refused. */
// tag: real git
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MapDocument } from '../document';
import { realOpened as opened, refused } from '../../../../../../test/support/for-tools';
import { present } from '../../../../../core/platform/present';

const GRID = 'data-analysis/maps/grid-map.gmap';
const OPEN = 'data-analysis/maps/open-outages.gmap';
const LOADED = 'data-analysis/maps/loaded-transformers.gmap';

test('a linked layer is unlinked from one map, keeps its link with the other, and Undo links it again', async () => {
  const { project, item, onDisk } = await opened('atlas-platform');
  const feeders = async (path: string) =>
    present(
      (JSON.parse(await onDisk(path)) as MapDocument).layers.find(layer => layer.name === 'Feeders'),
      '(JSON.parse(await onDisk(path)) as MapDocument).layers.fi...',
    );
  const was = present((await feeders(GRID)).id, '(await feeders(GRID)).id');
  assert.equal((await feeders(OPEN)).id, was);
  assert.equal((await feeders(LOADED)).id, was);
  const grid = await item(GRID);
  const loaded = await item(LOADED);

  /* Grid map unlinks Feeders from Open outages: it leaves with Loaded transformers, which is not ticked */
  const done = await project.content.unlinkItems([
    { itemId: grid.id, key: was },
    { itemId: loaded.id, key: was },
  ]);
  assert.notEqual(done.id, was);
  assert.equal((await feeders(GRID)).id, done.id);
  assert.equal((await feeders(LOADED)).id, done.id);
  assert.equal((await feeders(OPEN)).id, was);
  assert.equal((await feeders(GRID)).name, 'Feeders');
  const listed = await project.content.linkables();
  const usesIn = (of: string) =>
    present(
      present(
        listed.find(one => one.itemId === of),
        'listed.find(one => one.itemId === of)',
      ).items.find(one => one.name === 'Feeders'),
      "present(listed.find(one => one.itemId === of), 'listed.fi...",
    ).uses;
  assert.equal(usesIn(grid.id), 2);
  assert.equal(usesIn((await item(OPEN)).id), 1);

  /* what is no longer linked, or would leave nothing linked, is refused */
  assert.equal(
    (await refused(project.content.unlinkItems([{ itemId: (await item(OPEN)).id, key: was }]))).code,
    'invalid',
  );
  assert.equal(
    (
      await refused(
        project.content.unlinkItems([
          { itemId: grid.id, key: done.id },
          { itemId: loaded.id, key: done.id },
        ]),
      )
    ).code,
    'invalid',
  );

  /* one Undo links all three again */
  await project.history.undo();
  assert.equal((await feeders(GRID)).id, was);
  assert.equal((await feeders(LOADED)).id, was);
});
