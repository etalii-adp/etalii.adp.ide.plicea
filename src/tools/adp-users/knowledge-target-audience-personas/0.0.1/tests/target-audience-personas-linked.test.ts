/* The agent links a topic, a persona and an opinion of a diagram with items of other documents and takes a link away again, with
   the functions of linked items it has for every tool (find_items, link_items, unlink_items), in a clone of the
   example: the files hold it, and everything in the diagram still names them. */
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
import type { PersonasDocument } from '../document';
import { form } from '../disk/disk';
import { findingsOf } from '../format/findings';
import { nth, present } from '../../../../../core/platform/present';

const DIAGRAM = 'atlas-platform/documentation/who-the-meter-readings-are-for.adp';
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
const diagramOf = (text: string): PersonasDocument => form.text.read(text) as PersonasDocument;
const idOf = (text: string): string => present(/^id: (\w+)/m.exec(text)?.[1], 'the id of the document');

test('the agent links a topic, a persona and an opinion with items of another document, and unlinks one', async () => {
  const [diagram, compass] = [await textOf(DIAGRAM), await textOf(COMPASS)];
  const doc = diagramOf(diagram);
  const values = [...compass.matchAll(/^ {2}- \{ id: (\w+), name: /gm)].map(found => nth(found, 1));
  const listed = (await tools.run('find_items', { name: 'euro' })).said;
  assert.match(listed, /knowledge-target-audience-personas/);
  const parts = [nth(doc.topics, 1), nth(doc.personas, 1), nth(doc.opinions, 2)];
  for (const [at, part] of parts.entries()) {
    const done = await tools.run('link_items', {
      items: [
        { document: idOf(compass), key: nth(values, at) },
        { document: idOf(diagram), key: part.id },
      ],
      name: `Linked ${at}`,
    });
    assert.ok(!done.failed, done.said);
  }
  const linked = diagramOf(await textOf(DIAGRAM));
  assert.deepEqual(
    [nth(linked.topics, 1), nth(linked.personas, 1), nth(linked.opinions, 2)].map(one => [one.id, one.name]),
    [0, 1, 2].map(at => [nth(values, at), `Linked ${at}`]),
  );
  assert.deepEqual(findingsOf(linked), [], 'what named them names them by their new ids');
  const undone = await tools.run('unlink_items', { items: [{ document: idOf(diagram), key: nth(values, 0) }] });
  assert.ok(!undone.failed, undone.said);
  const after = diagramOf(await textOf(DIAGRAM));
  assert.notEqual(nth(after.topics, 1).id, nth(values, 0));
  assert.deepEqual(findingsOf(after), []);
});
