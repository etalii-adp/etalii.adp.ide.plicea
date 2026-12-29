/* What an item is set to, as the agent a person set reads and changes it (src/core/service/workspace/agent/items.ts): its look,
   what can be added to it, its tools, the repository a link follows and its removal, in a clone of the example, each a
   command that Undo takes back. */
// tag: real git
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { Call } from '../../src/core/service/calls/core';
import { agentTools } from '../../src/core/service/workspace/agent/tools/agent-tools';
import type { AgentToolAnswer, AgentTools } from '../../src/core/service/workspace/agent/tools';
import { toolsAddedTo } from '../../src/core/loader/set';
import type { Opened } from '../../src/core/service/workspace/stores/opened';
import { History } from '../../src/core/storage/gen/adp/storage/v1/history_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { cloneOfExamples, EXAMPLES } from './on-disk';
import { account, program, SILENT, type Page } from './program';
import { standIn } from '../support/stand-in';

let folder = '';
let page: Page;
let projectId = '';
let opened: Opened;
let tools: AgentTools;
before(async () => {
  ({ folder } = await cloneOfExamples('atlas-platform'));
  const { workspace } = await program({ watching: { watcher: SILENT } });
  page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const added = await page.wire.call(Projects.method.add, { folder });
  projectId = added.project?.id ?? '';
  const id = workspace.accounts.who(page.token)?.id;
  const call = standIn<Call>({ id: 'agent-call', user: '', connection: { account: id } });
  opened = await workspace.opened.of(call, projectId);
  tools = await agentTools(workspace, opened, call, '');
});
after(() => rm(folder, { recursive: true, force: true }));

const run = (name: string, args: Record<string, unknown>): Promise<AgentToolAnswer> => tools.run(name, args);
const read = async (item: string): Promise<string> => (await run('read_item', { item })).said;
const undo = () => page.wire.call(History.method.undo, { projectId });
async function wrong(name: string, args: Record<string, unknown>, says: RegExp): Promise<void> {
  const answer = await run(name, args).catch((error: unknown) => ({
    said: error instanceof Error ? error.message : String(error),
    failed: true,
  }));
  assert.ok(answer.failed, `${name} is refused`);
  assert.match(answer.said, says);
}
async function idAt(path: string): Promise<string> {
  await opened.disk.whole();
  const node = opened.disk.at(path);
  assert.ok(node, path);
  return node.id;
}
/* a new group at the root, for what a test changes */
async function group(name: string): Promise<string> {
  const { changed } = await run('add_item', { parent: opened.disk.root.id, kind: 'structure-group', name });
  assert.ok(changed?.[0]);
  return changed[0];
}

test('an item is given an icon and a colour, and those of its kind again', async () => {
  const item = await group('Looks');
  assert.match(await read(item), /Icon: that of its kind\nColour: that of its kind/);
  const found = (await run('find_icons', { query: 'rocket' })).said;
  const icon = /^- (\S+) /.exec(found)?.[1] ?? '';
  assert.ok(icon, found);
  await run('set_item_look', { item, icon, colour: 'teal' });
  assert.match(await read(item), new RegExp(`Icon: ${icon}\nColour: teal`));
  await undo();
  assert.match(await read(item), new RegExp(`Icon: ${icon}\nColour: that of its kind`));
  await run('set_item_look', { item, icon: '' });
  assert.match(await read(item), /Icon: that of its kind/);
  await wrong('set_item_look', { item, icon: 'no-such-icon' }, /No icon is called/);
  await wrong('set_item_look', { item, colour: 'mauve' }, /mauve/);
  await wrong('set_item_look', { item }, /"icon", a "colour" or both/);
});

test('what can be added to a level is chosen by name or label, and nothing else of it changes', async () => {
  const item = await group('Choices');
  const kinds = async () => (/Kinds that can be added to it: (.*)/.exec(await read(item))?.[1] ?? '').split(', ');
  const was = await kinds();
  assert.ok(was.includes('structure-group') && !was.includes('knowledge-mind-map'), was.join());
  const done = await run('set_accepted_kinds', { item, accept: ['Mind map'] });
  assert.match(done.said, /accepts now: .*knowledge-mind-map/);
  assert.deepEqual((await kinds()).sort(), [...was, 'knowledge-mind-map'].sort());
  await run('set_accepted_kinds', { item, refuse: ['knowledge-mind-map'] });
  assert.deepEqual(await kinds(), was);
  await wrong('set_accepted_kinds', { item, refuse: ['structure-group'] }, /no kind "structure-group" to choose/);
  await wrong('set_accepted_kinds', { item, accept: ['spaceship'] }, /no kind "spaceship"/);
  await wrong('set_accepted_kinds', { item }, /"accept", to "refuse" or both/);
});

test('a tool is added to an item that can have it and removed again', async () => {
  const item = await group('Tests here');
  const label = toolsAddedTo()['code-rust-tests']?.label ?? '';
  assert.match(await read(item), new RegExp(`Tools added to it: none\nTools that can be added to it: .*${label}`));
  await run('add_tool', { item, tool: label });
  assert.match(await read(item), new RegExp(`Tools added to it: ${label}`));
  assert.match((await run('add_tool', { item, tool: label })).said, /already/);
  await run('remove_tool', { item, tool: label });
  assert.match(await read(item), /Tools added to it: none/);
  await wrong('remove_tool', { item, tool: label }, /none of the tools/);
  await wrong('add_tool', { item, tool: 'Git history' }, /none of the tools/);
});

test('an item is deleted with what it holds, and Undo brings it back', async () => {
  const item = await group('Going');
  await run('add_item', { parent: item, kind: 'structure-group', name: 'Inside' });
  const { path } = opened.disk.node(item) ?? { path: '' };
  assert.ok(existsSync(join(folder, path)));
  assert.match((await run('remove_item', { item })).said, /Deleted Going and its 1 items/);
  assert.ok(!existsSync(join(folder, path)));
  await undo();
  assert.ok(existsSync(join(folder, path)));
  await wrong('remove_item', { item: opened.disk.root.id }, /root stays/);
  await wrong('remove_item', { item: 'nothing' }, /No item has the id/);
});

test('another project of the repository is linked, and only a link follows a branch', async () => {
  const parent = await group('Linked');
  const root = `${EXAMPLES}/outage-dashboard`;
  const linked = await run('link_repository', {
    parent,
    repository: '.',
    root,
    name: 'The dashboard',
  });
  assert.ok(!linked.failed, linked.said);
  const link = linked.changed?.[0] ?? '';
  assert.match(await read(link), new RegExp(`Links \\. at its own branch, folder ${root}`));
  await wrong('set_link_ref', { item: link, ref: 'no-such-branch' }, /no-such-branch/);
  assert.match((await run('set_link_ref', { item: link })).said, /the branch of the repository itself/);
  await wrong('set_link_ref', { item: parent, ref: 'main' }, /not a linked repository/);
  await wrong('update_link', { item: parent }, /not a linked repository/);
  await wrong('link_repository', { parent, repository: '.', root: 'not/there' }, /not\/there/);
});

test('a setting of a file is one its kind keeps', async () => {
  const item = await idAt('data-analysis/map-data/outage-response.nvg');
  const said = await read(item);
  const [, key, choices] = /Setting (\S+) \(.*?\): .*; one of (.*)/.exec(said) ?? [];
  assert.ok(key && choices, said);
  const value = choices.split(', ').at(-1) ?? '';
  await run('set_file_setting', { item, key, value });
  assert.match(await read(item), new RegExp(`Setting ${key} .*: ${value.replaceAll('.', '\\.')};`));
  const path = join(folder, 'data-analysis/map-data/.adp');
  assert.match(await readFile(path, 'utf8'), new RegExp(value.replaceAll('.', '\\.')));
  await run('set_file_setting', { item, key });
  assert.match(await read(item), new RegExp(`Setting ${key} .*: not set`));
  await wrong('set_file_setting', { item, key: 'speed', value: '1' }, /keeps no speed/);
});
