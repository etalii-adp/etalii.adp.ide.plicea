/* Steps of two data pipelines linked on real files (ide-links): a pipeline is kept as the files of its folder, and its
   steps live in the first of them, pipeline.did, which Link and a later rename write; a rename typed in the text of
   one pipeline.did is made in the other. */
// tag: real git
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FlowDocument } from '../../../../base/library-designers/0.0.1/flow/document';
import { realOpened as opened } from '../../../../../../test/support/for-tools';
import { present } from '../../../../../core/platform/present';

const METERS = 'ingestion/pipelines/meter-readings-to-bronze';
const CUSTOMERS = 'ingestion/pipelines/customer-sync';

test('steps of two pipelines are linked, and a rename of one is made in the other', async () => {
  const { project, item, onDisk } = await opened('atlas-platform');
  const meters = await item(METERS);
  const customers = await item(CUSTOMERS);
  const steps = async (path: string): Promise<FlowDocument['nodes']> =>
    (JSON.parse(await onDisk(`${path}/pipeline.did`)) as FlowDocument).nodes;

  const listed = await project.content.linkables();
  const ofMeters = listed.find(one => one.itemId === meters.id);
  const ofCustomers = listed.find(one => one.itemId === customers.id);
  assert.ok(ofMeters && ofCustomers, 'both pipelines are listed');
  const validate = present(
    ofMeters.items.find(one => one.name === 'Validate schema'),
    "ofMeters.items.find(one => one.name === 'Validate schema')",
  );
  assert.deepEqual([validate.key, validate.what], ['@s.2', 'Step']);
  const other = present(
    ofCustomers.items.find(one => one.name === 'Validate schema'),
    "ofCustomers.items.find(one => one.name === 'Validate sche...",
  );
  assert.equal(other.key, '@s.1');

  const { id } = await project.content.linkItems(
    [
      { itemId: meters.id, key: validate.key },
      { itemId: customers.id, key: other.key },
    ],
    'Validate schema',
    0,
  );
  assert.equal(present((await steps(METERS))[2], '(await steps(METERS))[2]').id, id);
  assert.equal(present((await steps(CUSTOMERS))[1], '(await steps(CUSTOMERS))[1]').id, id);

  /* a rename typed in the text of one pipeline.did is made in the other */
  const text = await project.content.again(meters);
  const flow = JSON.parse(text.text) as FlowDocument;
  present(flow.nodes[2], 'flow.nodes[2]').n = 'Check the schema';
  await project.content.save(meters, JSON.stringify(flow, null, 2) + '\n', text.version);
  assert.equal(present((await steps(CUSTOMERS))[1], '(await steps(CUSTOMERS))[1]').n, 'Check the schema');
});
