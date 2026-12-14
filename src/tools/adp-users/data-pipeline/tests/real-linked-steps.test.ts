/* A step of a data pipeline linked with a node of a mind map on real files (ide-links): the pipeline is kept as the
   files of its folder, and the step lives in the first of them, pipeline.did, which Link and a later rename write. */
// tag: real git
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MindMapDocument } from '../../../../core/storage';
import type { FlowDocument } from '../../../base/designers/flow/document';
import { realOpened as opened } from '../../../../../test/support/for-tools';

const PIPELINE = 'ingestion/pipelines/meter-readings-to-bronze';
const MIND = 'documentation/platform-map.mm';

test('a step of a pipeline is linked with a node of a mind map, and a rename of the node is made in the step', async () => {
  const { project, item, doc, onDisk } = await opened('atlas-platform');
  const pipeline = await item(PIPELINE);
  const map = await item(MIND);

  const listed = await project.content.linkables();
  const listedSteps = listed.find(one => one.itemId === pipeline.id);
  assert.ok(listedSteps, 'the pipeline is listed');
  const step = listedSteps.items.find(one => one.name === 'Validate schema')!;
  assert.equal(step.key, '@s.2');
  assert.equal(step.what, 'Step');
  const node = listed.find(one => one.itemId === map.id)!.items[1]!;

  const { id } = await project.content.linkItems(
    [
      { itemId: pipeline.id, key: step.key },
      { itemId: map.id, key: node.key },
    ],
    'Validate schema',
    0,
  );
  const steps = async (): Promise<FlowDocument['nodes']> =>
    (JSON.parse(await onDisk(`${PIPELINE}/pipeline.did`)) as FlowDocument).nodes;
  assert.equal((await steps())[2]!.id, id);
  assert.equal((await steps())[2]!.n, 'Validate schema');

  /* a rename of the node in the mind map is made in the step */
  const now = await doc<MindMapDocument>(map);
  const named = (one: { id?: string; text: string; children?: unknown[] }): boolean => {
    if (one.id === id) {
      one.text = 'Check the schema';
      return true;
    }
    return ((one.children ?? []) as (typeof one)[]).some(named);
  };
  assert.ok(named(now.root as never));
  await project.content.write(map, now);
  assert.equal((await steps())[2]!.n, 'Check the schema');

  /* and a rename of the step, typed in the text of pipeline.did in the pipeline's folder, is made in the node */
  const text = await project.content.again(pipeline);
  const flow = JSON.parse(text.text) as FlowDocument;
  flow.nodes[2]!.n = 'Validate';
  await project.content.save(pipeline, JSON.stringify(flow, null, 2) + '\n', text.version);
  assert.match(await onDisk(MIND), new RegExp(`"id": "${id}",\\s*"text": "Validate"`));
});
