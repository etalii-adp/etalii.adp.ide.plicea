/* Linking with documents, and the limits of a link, on real files (ide-links, Peter 2026-12-15): a node of the Atlas
   Platform's mind map is linked with a whole document, takes the document's id, and the two keep one name whichever
   is renamed, each as one command. An item is never linked with a second item of a document it has a link in, two
   documents are never linked, and Unlink on the document leaves the node with an id of its own. */
// tag: real git
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MindMapDocument } from '../document';
import { realOpened as opened, refused } from '../../../../../../test/support/for-tools';
import { present } from '../../../../../core/platform/present';

const MIND = 'documentation/platform-map.mm';
const PIPELINE = 'ingestion/pipelines/telemetry-stream';
const ITSELF = '@';

test('a node is linked with a document, and the two keep one name', async () => {
  const { project, item, onDisk } = await opened('atlas-platform');
  const map = await item(MIND);
  const pipeline = await item(PIPELINE);
  const node = async (id: string) =>
    present(
      present(
        present(
          (JSON.parse(await onDisk(MIND)) as MindMapDocument).root.children,
          '(JSON.parse(await onDisk(MIND)) as MindMapDocument).root....',
        )[0],
        'present((JSON.parse(await onDisk(MIND)) as MindMapDocumen...',
      ).children,
      'present(present((JSON.parse(await onDisk(MIND)) as MindMa...',
    ).find(one => one.id === id);

  const listed = await project.content.linkables();
  const ofPipeline = present(
    listed.find(one => one.itemId === pipeline.id),
    'listed.find(one => one.itemId === pipeline.id)',
  );
  assert.deepEqual(
    [
      present(ofPipeline.items[0], 'ofPipeline.items[0]').key,
      present(ofPipeline.items[0], 'ofPipeline.items[0]').id,
      present(ofPipeline.items[0], 'ofPipeline.items[0]').what,
    ],
    [ITSELF, pipeline.id, 'Document'],
  );
  const scada = present(
    present(
      listed.find(one => one.itemId === map.id),
      'listed.find(one => one.itemId === map.id)',
    ).items.find(one => one.name === 'SCADA telemetry'),
    "present(listed.find(one => one.itemId === map.id), 'liste...",
  );

  /* linked: the node takes the document's id, and both the name chosen */
  const linked = await project.content.linkItems(
    [
      { itemId: map.id, key: scada.key },
      { itemId: pipeline.id, key: ITSELF },
    ],
    'SCADA telemetry stream',
    0,
  );
  assert.equal(linked.id, pipeline.id);
  assert.equal((await node(pipeline.id))?.text, 'SCADA telemetry stream');
  const nameOf = async (id: string) =>
    present(
      (await project.content.linkables()).find(one => one.itemId === id),
      '(await project.content.linkables()).find(one => one.itemI...',
    ).name;
  assert.equal(await nameOf(pipeline.id), 'SCADA telemetry stream');

  /* renaming the document renames the node, in the same command */
  await project.solution.rename(
    present(project.solution.byId(pipeline.id), 'project.solution.byId(pipeline.id)'),
    'Telemetry from SCADA',
  );
  assert.equal((await node(pipeline.id))?.text, 'Telemetry from SCADA');

  /* renaming the node renames the document */
  const text = await project.content.again(map);
  const doc = JSON.parse(text.text) as MindMapDocument;
  present(
    present(
      present(present(doc.root.children, 'doc.root.children')[0], "present(doc.root.children, 'doc.root.children')[0]")
        .children,
      "present(present(doc.root.children, 'doc.root.children')[0...",
    ).find(one => one.id === pipeline.id),
    "present(present(present(doc.root.children, 'doc.root.chil...",
  ).text = 'SCADA events';
  await project.content.save(map, JSON.stringify(doc, null, 2) + '\n', text.version);
  assert.equal(await nameOf(pipeline.id), 'SCADA events');
  const after = await project.content.linkables();

  /* two documents are never linked, and a node is linked with one item of a document at most */
  const meters = await item('ingestion/pipelines/meter-readings-to-bronze');
  assert.equal(
    (
      await refused(
        project.content.linkItems(
          [
            { itemId: map.id, key: pipeline.id },
            { itemId: meters.id, key: ITSELF },
          ],
          'Both',
          0,
        ),
      )
    ).code,
    'invalid',
  );
  const telemetry = present(
    present(
      after.find(one => one.itemId === map.id),
      'after.find(one => one.itemId === map.id)',
    ).items.find(one => one.name === 'Telemetry stream'),
    "present(after.find(one => one.itemId === map.id), 'after....",
  );
  const cascade = present(
    after.find(one => one.items.some(other => other.id === telemetry.id && one.itemId !== map.id)),
    'after.find(one => one.items.some(other => other.id === te...',
  );
  const other = present(
    cascade.items.find(one => one.id && one.id !== telemetry.id && one.key !== ITSELF),
    'cascade.items.find(one => one.id && one.id !== telemetry....',
  );
  assert.equal(
    (
      await refused(
        project.content.linkItems(
          [
            { itemId: map.id, key: telemetry.key },
            { itemId: cascade.itemId, key: other.key },
          ],
          'Both',
          0,
        ),
      )
    ).code,
    'invalid',
  );

  /* unlinked from the document's side, the node takes an id of its own and the document keeps its own */
  const unlinked = await project.content.unlinkItems([{ itemId: pipeline.id, key: ITSELF }]);
  assert.notEqual(unlinked.id, pipeline.id);
  assert.equal((await node(unlinked.id))?.text, 'SCADA events');
});
