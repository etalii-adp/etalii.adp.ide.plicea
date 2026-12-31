/* The agent links a step, a path and gravity of a graph with items of other documents and takes a link away again, with
   the functions of linked items it has for every tool (find_items, link_items, unlink_items), in a clone of the
   example: the files hold it, and everything in the graph still names its steps. */
// tag: real git
import assert from 'node:assert/strict';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { Call } from '../../../../../core/service/calls/core';
import type { AgentTools } from '../../../../../core/service/workspace/agent/tools';
import { agentTools } from '../../../../../core/service/workspace/agent/tools/agent-tools';
import { Projects } from '../../../../../core/storage/gen/adp/storage/v1/projects_pb';
import { cloneOfExamples } from '../../../../../../test/unit/on-disk';
import { account, program, SILENT } from '../../../../../../test/unit/program';
import { standIn } from '../../../../../../test/support/stand-in';
import type { PathDocument } from '../document';
import { form } from '../disk/disk';
import { findingsOf } from '../format/findings';
import { nth, present } from '../../../../../core/platform/present';

const GRAPH = 'atlas-platform/documentation/how-keyboards-got-their-keys.adp';
const COMPASS = 'atlas-platform/documentation/what-guides-our-team.adp';
let folder = '';
let tools: AgentTools;
before(async () => {
  ({ folder } = await cloneOfExamples('atlas-platform'));
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const added = await page.wire.call(Projects.method.add, { folder });
  const id = workspace.accounts.who(page.token)?.id;
  const call = standIn<Call>({ id: 'agent-call', user: '', connection: { account: id } });
  tools = await agentTools(workspace, await workspace.opened.of(call, added.project?.id ?? ''), call, '');
});
after(() => rm(folder, { recursive: true, force: true }));

const textOf = (path: string): Promise<string> => readFile(join(folder, path.replace('atlas-platform/', '')), 'utf8');
const graphOf = (text: string): PathDocument => form.text.read(text) as PathDocument;
const idOf = (text: string): string => present(/^id: (\w+)/m.exec(text)?.[1], 'the id of the document');

test('the agent links a step, a path and gravity with items of another document, and unlinks one', async () => {
  const [graph, compass] = [await textOf(GRAPH), await textOf(COMPASS)];
  const doc = graphOf(graph);
  const values = [...compass.matchAll(/^ {2}- \{ id: (\w+), name: /gm)].map(found => nth(found, 1));
  const listed = (await tools.run('find_items', { name: 'dvorak' })).said;
  assert.match(listed, /knowledge-path-dependence/);
  const parts = [nth(doc.steps, 2), nth(doc.ways, 3), nth(doc.gravity, 1)];
  for (const [at, part] of parts.entries()) {
    const done = await tools.run('link_items', {
      items: [
        { document: idOf(compass), key: nth(values, at) },
        { document: idOf(graph), key: part.id },
      ],
      name: `Linked ${at}`,
    });
    assert.ok(!done.failed, done.said);
  }
  const linked = graphOf(await textOf(GRAPH));
  assert.deepEqual(
    [nth(linked.steps, 2), nth(linked.ways, 3), nth(linked.gravity, 1)].map(one => [one.id, one.name]),
    [0, 1, 2].map(at => [nth(values, at), `Linked ${at}`]),
  );
  assert.deepEqual(findingsOf(linked), [], 'what named the step names it by its new id');
  const undone = await tools.run('unlink_items', { items: [{ document: idOf(graph), key: nth(values, 0) }] });
  assert.ok(!undone.failed, undone.said);
  const after = graphOf(await textOf(GRAPH));
  assert.notEqual(nth(after.steps, 2).id, nth(values, 0));
  assert.deepEqual(findingsOf(after), []);
});
