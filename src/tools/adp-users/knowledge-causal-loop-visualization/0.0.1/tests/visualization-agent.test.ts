/* The visualization as the agent a person set saves it in a real project: a page beside the diagram, which one Undo takes
   away again. */
// tag: real git
import assert from 'node:assert/strict';
import { readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Call } from '../../../../../core/service/common/core';
import { agentTools } from '../../../../../core/service/workspace/agent/tools/agent-tools';
import { History } from '../../../../../core/storage/gen/adp/storage/v1/history_pb';
import { Projects } from '../../../../../core/storage/gen/adp/storage/v1/projects_pb';
import { cloneOfExamples, program, SILENT } from '../../../../../../test/support/for-tools';
import { account } from '../../../../../../test/unit/program';
import { standIn } from '../../../../../../test/support/stand-in';
import { nth } from '../../../../../core/platform/present';

test('the agent saves the visualization beside the diagram, and one Undo takes it away', async () => {
  const { folder } = await cloneOfExamples('atlas-platform');
  try {
    const { workspace } = await program({ watching: { watcher: SILENT } });
    const { wire, token } = await account(workspace, 'Dana Lee', 'dana@example.test');
    const projectId = (await wire.call(Projects.method.add, { folder })).project?.id ?? '';
    const connection = { account: workspace.accounts.who(token)?.id };
    const call = standIn<Call>({ id: 'agent-call', user: '', connection });
    const opened = await workspace.opened.of(call, projectId);
    const tools = await agentTools(workspace, opened, call, '');
    await opened.disk.whole();

    const DIAGRAM = 'documentation/data-quality-dynamics.cld';
    const beside = join(folder, DIAGRAM, '..');
    const was = await readdir(beside);
    const answer = await tools.run('causalloopvisualization_generate', { item: opened.disk.at(DIAGRAM)?.id });
    assert.ok(!answer.failed, answer.said);
    const made = (await readdir(beside)).filter(one => !was.includes(one));
    assert.equal(made.length, 1);
    assert.match(nth(made, 0), /^.+ \{\d{4}-\d\d-\d\d \d\d\.\d\d\}\.html$/);
    assert.match(await readFile(join(beside, nth(made, 0)), 'utf8'), /^<!doctype html>/i);
    assert.ok(opened.disk.at(join(DIAGRAM, '..', nth(made, 0))), 'the page is an item of the project');

    const other = await tools.run('causalloopvisualization_generate', { item: opened.disk.root.id });
    assert.match(other.said, /is no Causal loop diagram/i);
    await wire.call(History.method.undo, { projectId });
    assert.deepEqual(await readdir(beside), was);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
