/* The agent links an item, a column and a swimlane of a board with items of other documents and takes a link away again, with
   the functions of linked items it has for every tool (find_items, link_items, unlink_items), in a clone of the
   example: the files hold it, and every item is still where it was. */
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
import type { KanbanDocument } from '../document';
import { form } from '../disk/disk';
import { findingsOf } from '../format/findings';
import { nth, present } from '../../../../../core/platform/present';

const BOARD = 'atlas-platform/documentation/smarter-meter-readings.adp';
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
const boardOf = (text: string): KanbanDocument => form.text.read(text) as KanbanDocument;
const idOf = (text: string): string => present(/^id: (\w+)/m.exec(text)?.[1], 'the id of the document');

test('the agent links an item, a column and a swimlane with items of another document, and unlinks one', async () => {
  const [board, compass] = [await textOf(BOARD), await textOf(COMPASS)];
  const doc = boardOf(board);
  const values = [...compass.matchAll(/^ {2}- \{ id: (\w+), name: /gm)].map(found => nth(found, 1));
  const listed = (await tools.run('find_items', { name: 'negative price' })).said;
  assert.match(listed, /knowledge-kanban-board/);
  const parts = [nth(doc.items, 1), nth(doc.columns, 2), nth(doc.lanes, 0)];
  for (const [at, part] of parts.entries()) {
    const done = await tools.run('link_items', {
      items: [
        { document: idOf(compass), key: nth(values, at) },
        { document: idOf(board), key: part.id },
      ],
      name: `Linked ${at}`,
    });
    assert.ok(!done.failed, done.said);
  }
  const linked = boardOf(await textOf(BOARD));
  assert.deepEqual(
    [
      [nth(linked.items, 1).id, nth(linked.items, 1).title],
      ...[nth(linked.columns, 2), nth(linked.lanes, 0)].map(one => [one.id, one.name]),
    ],
    [0, 1, 2].map(at => [nth(values, at), `Linked ${at}`]),
  );
  assert.deepEqual(findingsOf(linked), [], 'what named them names them by their new ids');
  const undone = await tools.run('unlink_items', { items: [{ document: idOf(board), key: nth(values, 0) }] });
  assert.ok(!undone.failed, undone.said);
  const after = boardOf(await textOf(BOARD));
  assert.notEqual(nth(after.items, 1).id, nth(values, 0));
  assert.deepEqual(findingsOf(after), []);
});
