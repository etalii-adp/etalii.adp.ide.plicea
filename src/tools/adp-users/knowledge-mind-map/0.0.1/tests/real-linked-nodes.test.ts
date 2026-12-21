/* Nodes of two mind maps linked on real files (ide-links): the program lists the nodes of every mind map, Link gives
   two of them one id and one name as one command, a later rename of one is made in the other in the same command, and
   which documents hold each id is kept in the program's data folder, never in the project. */
// tag: real git
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { MindMapDocument } from '../document';
import { realOpened as opened, refused } from '../../../../../../test/support/for-tools';
import { present } from '../../../../../core/platform/present';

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
  const ofFirst = present(
    listed.find(one => one.itemId === first.id),
    'listed.find(one => one.itemId === first.id)',
  );
  const ofSecond = present(
    listed.find(one => one.itemId === second.id),
    'listed.find(one => one.itemId === second.id)',
  );
  assert.ok(ofFirst && ofSecond, 'both mind maps are listed');
  const shift = present(
    ofFirst.items.find(one => one.name === 'Shift the load'),
    "ofFirst.items.find(one => one.name === 'Shift the load')",
  );
  assert.deepEqual(shift.path, ['Smart charging']);
  assert.equal(shift.uses, 1);
  /* a node of the new map that has no id yet is known by its path */
  const loads = present(
    ofSecond.items.find(one => one.name === 'Load shifting'),
    "ofSecond.items.find(one => one.name === 'Load shifting')",
  );
  assert.ok(loads, ofSecond.items.map(one => one.name).join());

  /* two items of one document are never linked */
  const ownTwo = ofFirst.items.filter(one => one.key !== shift.key).slice(0, 1);
  assert.equal(
    (
      await refused(
        project.content.linkItems(
          [
            { itemId: first.id, key: shift.key },
            { itemId: first.id, key: present(ownTwo[0], 'ownTwo[0]').key },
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
  const secondPath = present(
    clone
      .git('status', '--porcelain', '--untracked-files=all')
      .split('\n')
      .find(line => line.endsWith('.mm')),
    "clone .git('status', '--porcelain', '--untracked-files=al...",
  ).slice(3);
  const secondFile = JSON.parse(await onDisk(secondPath)) as MindMapDocument;
  assert.equal(
    present(
      present(secondFile.root.children, 'secondFile.root.children')[0],
      "present(secondFile.root.children, 'secondFile.root.childr...",
    ).id,
    shift.id,
  );
  assert.equal(
    present(
      present(secondFile.root.children, 'secondFile.root.children')[0],
      "present(secondFile.root.children, 'secondFile.root.childr...",
    ).text,
    'Shift the load',
  );
  assert.equal(
    present(
      present(firstFile.root.children, 'firstFile.root.children')[0],
      "present(firstFile.root.children, 'firstFile.root.children...",
    ).text,
    'Shift the load',
  );
  const again = await project.content.linkables();
  assert.equal(
    present(
      present(
        again.find(one => one.itemId === second.id),
        'again.find(one => one.itemId === second.id)',
      ).items.find(one => one.id === shift.id),
      "present(again.find(one => one.itemId === second.id), 'aga...",
    ).uses,
    2,
  );

  /* a rename of the node in one map is made in the other, as one command */
  const now = await doc<MindMapDocument>(first);
  present(
    present(now.root.children, 'now.root.children')[0],
    "present(now.root.children, 'now.root.children')[0]",
  ).text = 'Move the load';
  await project.content.write(first, now);
  assert.equal(
    present(
      present(
        (JSON.parse(await onDisk(secondPath)) as MindMapDocument).root.children,
        '(JSON.parse(await onDisk(secondPath)) as MindMapDocument)...',
      )[0],
      'present((JSON.parse(await onDisk(secondPath)) as MindMapD...',
    ).text,
    'Move the load',
  );
  await project.history.undo();
  assert.equal(
    present(
      present(
        (JSON.parse(await onDisk(secondPath)) as MindMapDocument).root.children,
        '(JSON.parse(await onDisk(secondPath)) as MindMapDocument)...',
      )[0],
      'present((JSON.parse(await onDisk(secondPath)) as MindMapD...',
    ).text,
    'Shift the load',
  );
  assert.equal(
    present(
      present(
        (JSON.parse(await onDisk(MIND)) as MindMapDocument).root.children,
        '(JSON.parse(await onDisk(MIND)) as MindMapDocument).root....',
      )[0],
      'present((JSON.parse(await onDisk(MIND)) as MindMapDocumen...',
    ).text,
    'Shift the load',
  );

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
