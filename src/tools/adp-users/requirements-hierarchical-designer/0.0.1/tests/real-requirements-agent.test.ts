/* The lists and stored filters of a requirement document as the agent a person set changes them in a real project: the
   Markdown file and the registration beside it are written as one command, which one Undo takes back, and a
   registration that is not there is made. */
// tag: real git
import assert from 'node:assert/strict';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { Call } from '../../../../../core/service/common/core';
import { agentTools } from '../../../../../core/service/workspace/agent/tools/agent-tools';
import type { AgentTools } from '../../../../../core/service/workspace/agent/tools';
import type { Opened } from '../../../../../core/service/workspace/stores/opened';
import { History } from '../../../../../core/storage/gen/adp/storage/v1/history_pb';
import { Projects } from '../../../../../core/storage/gen/adp/storage/v1/projects_pb';
import { cloneOfExamples, program, SILENT } from '../../../../../../test/support/for-tools';
import { account } from '../../../../../../test/unit/program';
import { agent } from '../service/agent/agent';
import { standIn } from '../../../../../../test/support/stand-in';

let folder = '';
let wire: Awaited<ReturnType<typeof account>>['wire'];
let projectId = '';
let opened: Opened;
let tools: AgentTools;
before(async () => {
  ({ folder } = await cloneOfExamples('atlas-platform'));
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  wire = page.wire;
  projectId = (await wire.call(Projects.method.add, { folder })).project?.id ?? '';
  const call = standIn<Call>({
    id: 'agent-call',
    user: '',
    connection: { account: workspace.accounts.who(page.token)?.id },
  });
  opened = await workspace.opened.of(call, projectId);
  tools = await agentTools(workspace, opened, call, '');
});
after(() => rm(folder, { recursive: true, force: true }));

const SHOP = 'requirements/web-shop/web-shop';
const file = (ending: string): Promise<string | undefined> =>
  readFile(join(folder, SHOP + ending), 'utf8').catch(() => undefined);
const name = (own: string): string => `${agent.name}_${own}`;

test('a renamed tag changes the document and its registration as one step, and a filter the registration alone', async () => {
  await opened.disk.whole();
  const item = opened.disk.at(`${SHOP}.md`)?.id;
  assert.ok(item);
  const was = [await file('.md'), await file('.adp')];
  const answer = await tools.run(name('change_list_member'), {
    item,
    list: 'tag',
    name: 'payment',
    new_name: 'paying',
  });
  assert.ok(!answer.failed, answer.said);
  assert.deepEqual(answer.changed, [item]);
  assert.match((await file('.md')) ?? '', /#paying/);
  assert.match((await file('.adp')) ?? '', /\n {2}paying: green\n/);
  await wire.call(History.method.undo, { projectId });
  assert.deepEqual([await file('.md'), await file('.adp')], was);

  await tools.run(name('store_filter'), { item, name: 'Legal work', query: '#legal' });
  assert.equal(await file('.md'), was[0]);
  assert.match((await file('.adp')) ?? '', /\n {2}Legal work: #legal\n/);
});
