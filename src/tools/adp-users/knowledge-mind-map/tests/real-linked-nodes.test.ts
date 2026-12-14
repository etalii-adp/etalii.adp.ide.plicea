/* Nodes of two mind maps linked on real files (ide-links): the program lists the nodes of every mind map, Link gives
   two of them one id and one name as one command, a later rename of one is made in the other in the same command, and
   which documents hold each id is kept in the program's data folder, never in the project. */
// tag: real git
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { MindMapDocument } from '../../../../core/storage';
import { realOpened as opened, refused } from '../../../../../test/support/for-tools';

/* of the Smart Charging Strategy example */
const MIND = 'explore/charging-options.mm';

test('two nodes of two mind maps are linked, and a rename of one is made in the other', async () => {
  const { clone, workspace, project, item, doc, onDisk } = await opened('smart-charging-strategy');
  const first = await item(MIND);
  const { item: second } = await project.solution.add(await item('explore'), 'mindmap');
  const made = await doc<MindMapDocument>(second);
  made.root.children = [{ text: 'Load shifting' }, { text: 'Grid capacity' }];
  await project.content.write(second, made);

  const listed = await project.content.linkables();
  const ofFirst = listed.find(one => one.itemId === first.id)!;
  const ofSecond = listed.find(one => one.itemId === second.id)!;
  assert.ok(ofFirst && ofSecond, 'both mind maps are listed');
  const shift = ofFirst.items.find(one => one.name === 'Shift the load')!;
  assert.deepEqual(shift.path, ['Smart charging']);
  assert.equal(shift.uses, 1);
  /* a node of the new map that has no id yet is known by its path */
  const loads = ofSecond.items.find(one => one.name === 'Load shifting')!;
  assert.ok(loads, ofSecond.items.map(one => one.name).join());

  /* two items of one document are never linked */
  const ownTwo = ofFirst.items.filter(one => one.key !== shift.key).slice(0, 1);
  assert.equal(
    (
      await refused(
        project.content.linkItems(
          [
            { itemId: first.id, key: shift.key },
            { itemId: first.id, key: ownTwo[0]!.key },
          ],
          'Both',
          1,
        ),
      )
    ).code,
    'invalid',
  );

  /* linked: both take the id of the target where neither was linked, and the name chosen */
  const linked = await project.content.linkItems(
    [
      { itemId: first.id, key: shift.key },
      { itemId: second.id, key: loads.key },
    ],
    'Shift the load',
    0,
  );
  assert.equal(linked.id, shift.id);
  const firstFile = JSON.parse(await onDisk(MIND)) as MindMapDocument;
  const secondPath = clone
    .git('status', '--porcelain', '--untracked-files=all')
    .split('\n')
    .find(line => line.endsWith('.mm'))!
    .slice(3);
  const secondFile = JSON.parse(await onDisk(secondPath)) as MindMapDocument;
  assert.equal(secondFile.root.children![0]!.id, shift.id);
  assert.equal(secondFile.root.children![0]!.text, 'Shift the load');
  assert.equal(firstFile.root.children![0]!.text, 'Shift the load');
  const again = await project.content.linkables();
  assert.equal(again.find(one => one.itemId === second.id)!.items.find(one => one.id === shift.id)!.uses, 2);

  /* a rename of the node in one map is made in the other, as one command */
  const now = await doc<MindMapDocument>(first);
  now.root.children![0]!.text = 'Move the load';
  await project.content.write(first, now);
  assert.equal((JSON.parse(await onDisk(secondPath)) as MindMapDocument).root.children![0]!.text, 'Move the load');
  await project.history.undo();
  assert.equal((JSON.parse(await onDisk(secondPath)) as MindMapDocument).root.children![0]!.text, 'Shift the load');
  assert.equal((JSON.parse(await onDisk(MIND)) as MindMapDocument).root.children![0]!.text, 'Shift the load');

  /* the index is kept in the program's data folder, and nothing of it is in the project */
  assert.ok(existsSync(join(workspace.folders.data, 'items', `${project.info.id}.json`)));
  assert.deepEqual(
    clone
      .git('status', '--porcelain', '--untracked-files=all')
      .split('\n')
      .filter(line => line && !line.endsWith('.mm') && !line.endsWith('.adp')),
    [],
  );
});
