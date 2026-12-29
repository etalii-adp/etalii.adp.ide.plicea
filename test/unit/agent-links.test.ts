/* The functions of linked items the agent is offered (src/core/service/workspace/agent/links.ts): find_items lists
   the items of every document that can be linked, by name where asked, and link_items makes the call the Link dialog
   makes, with the items, the name and the first item as the one whose id is used; unlink_items makes the call of the
   Unlink dialog. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Content } from '../../src/core/storage/gen/adp/storage/v1/content_pb';
import { linkTools } from '../../src/core/service/workspace/agent/links';
import type { Workspace } from '../../src/core/service/workspace/stores/shared';
import type { Call } from '../../src/core/service/calls/core';
import { standIn } from '../support/stand-in';

const DOCUMENTS = [
  {
    itemId: 'map00001',
    name: 'Options',
    kind: 'knowledge-mind-map',
    path: ['Explore'],
    items: [
      { key: 'n1', id: 'n1', name: 'Shift the load', path: ['Charging'], what: '', uses: 2 },
      { key: '@r.1', id: '', name: 'Grid', path: [], what: '', uses: 0 },
    ],
  },
  {
    itemId: 'loop0001',
    name: 'Loops',
    kind: 'knowledge-causal-loop',
    path: [],
    items: [{ key: '@v.0', id: '', name: 'Load', path: [], what: 'Variable', uses: 0 }],
  },
];

const toolsWith = () => {
  const asked: Array<{ method: string; request: unknown }> = [];
  const server = {
    run: (method: unknown, request: unknown) => {
      const called = method === Content.method.link ? 'link' : method === Content.method.unlink ? 'unlink' : 'read';
      asked.push({ method: called, request });
      if (called === 'unlink') {
        return Promise.resolve({ id: 'k3m9x0a2b1', message: 'The item was unlinked.' });
      }
      return Promise.resolve(called === 'link' ? { id: 'n1', message: 'Linked as "Load".' } : { documents: DOCUMENTS });
    },
  };
  const tools = linkTools(standIn<Workspace>({ server }), 'proj0001', () => standIn<Call>());
  const named = (name: string) =>
    present(
      tools.find(one => one.name === name),
      'tools.find(one => one.name === name)',
    );
  return { asked, named };
};

test('find_items lists the items that can be linked, by document, and by name where asked', async () => {
  const { named } = toolsWith();
  const all = (await named('find_items').run({})).said;
  assert.match(all, /^Explore \/ Options \(document map00001, knowledge-mind-map\):/);
  assert.match(all, /- "Shift the load" key n1, linked in 2 documents, under Charging/);
  assert.match(all, /- "Load" \(Variable\) key @v\.0/);
  const some = (await named('find_items').run({ name: 'LOAD' })).said;
  assert.doesNotMatch(some, /Grid/);
  assert.match(some, /Shift the load[\s\S]*"Load"/);
  assert.equal((await named('find_items').run({ name: 'nothing' })).said, 'No item can be linked.');
});

test('link_items links the items it is given under one name, as the Link dialog does', async () => {
  const { asked, named } = toolsWith();
  const done = await named('link_items').run({
    items: [
      { document: 'map00001', key: 'n1' },
      { document: 'loop0001', key: '@v.0' },
    ],
    name: ' Load ',
  });
  assert.deepEqual(present(asked.at(-1), 'asked.at(-1)').request, {
    projectId: 'proj0001',
    items: [
      { itemId: 'map00001', key: 'n1' },
      { itemId: 'loop0001', key: '@v.0' },
    ],
    name: 'Load',
    target: 0,
  });
  assert.deepEqual(done.changed, ['map00001', 'loop0001']);
  assert.match(done.said, /The id is n1\./);
  assert.equal(named('link_items').effect?.does, 'changes');
  assert.equal(named('find_items').effect?.does, 'reads');
});

test('unlink_items takes the items it is given out of their link, as the Unlink dialog does', async () => {
  const { asked, named } = toolsWith();
  const done = await named('unlink_items').run({ items: [{ document: 'map00001', key: 'n1' }] });
  assert.deepEqual(asked.at(-1), {
    method: 'unlink',
    request: { projectId: 'proj0001', items: [{ itemId: 'map00001', key: 'n1' }] },
  });
  assert.deepEqual(done.changed, ['map00001']);
  assert.match(done.said, /The item was unlinked\. Their new id is k3m9x0a2b1\./);
  assert.equal(named('unlink_items').effect?.does, 'changes');
});
