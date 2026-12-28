/* The texts of a project as the agent a person set reads and changes them (src/core/service/workspace/agent/texts.ts),
   and the documents whose tools give it functions, in a clone of the example: each through the functions the agent is
   offered, written as commands that Undo takes back. */
// tag: real git
import assert from 'node:assert/strict';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { Call } from '../../src/core/service/common/core';
import { agentTools } from '../../src/core/service/workspace/agent/tools/agent-tools';
import type { AgentToolAnswer, AgentTools } from '../../src/core/service/workspace/agent/tools';
import { replacedIn } from '../../src/core/service/workspace/agent/texts';
import type { Opened } from '../../src/core/service/workspace/stores/opened';
import { History } from '../../src/core/storage/gen/adp/storage/v1/history_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { cloneOfExamples } from './on-disk';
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
const onDisk = (path: string): Promise<string> => readFile(join(folder, path), 'utf8');
async function itemAt(path: string): Promise<string> {
  await opened.disk.whole();
  const node = opened.disk.at(path);
  assert.ok(node, path);
  return node.id;
}
/* a function that is answered with a mistake */
async function wrong(name: string, args: Record<string, unknown>, says: RegExp): Promise<void> {
  const answer = await run(name, args).catch((error: unknown) => ({
    said: error instanceof Error ? error.message : String(error),
    failed: true,
  }));
  assert.ok(answer.failed, `${name} is refused`);
  assert.match(answer.said, says);
}

test('an HTML document is read, changed in a part and written whole, and Undo takes it back', async () => {
  const path = 'documentation/release-notes.html';
  const item = await itemAt(path);
  const was = await onDisk(path);
  assert.match((await run('read_file', { item })).said, /release-notes\.html \(\d+ lines\):/);
  const done = await run('replace_text', { item, find: '</body>', replace: '<p>Added</p>\n</body>' });
  assert.match(done.said, /Replaced the passage/);
  assert.deepEqual(done.changed, [item]);
  assert.match(await onDisk(path), /<p>Added<\/p>/);
  await page.wire.call(History.method.undo, { projectId });
  assert.equal(await onDisk(path), was);
  await run('write_text', { item, text: '<!doctype html>\n<p>New</p>\n' });
  assert.equal(await onDisk(path), '<!doctype html>\n<p>New</p>\n');
  assert.match((await run('write_text', { item, text: '<!doctype html>\n<p>New</p>\n' })).said, /says that already/);
});

test('a source file and a plain file beside the items are listed, read in parts and changed', async () => {
  const root = opened.disk.root.id;
  assert.match((await run('list_files', { item: root })).said, /- \.gitignore\n/);
  await writeFile(join(folder, 'main.rs'), 'fn main() {\n    println!("one");\n}\n');
  assert.match((await run('read_file', { item: root, file: 'main.rs', from: 2 })).said, /from line 2:\n\n {4}println/);
  await run('replace_text', { item: root, file: 'main.rs', find: '"one"', replace: '"two"' });
  assert.equal(await onDisk('main.rs'), 'fn main() {\n    println!("two");\n}\n');
  await wrong('read_file', { item: root, file: 'absent.rs' }, /not there|no longer/);
  await wrong('read_file', { item: root, file: '../other.txt' }, /leaves its folder/);
  await wrong('read_file', { item: root, file: '.git/config' }, /not read/);
});

test('the files of a web page are read and changed as the text they are', async () => {
  const item = await itemAt('portal/pages/home');
  await wrong('read_document', { item }, /list_files/);
  await wrong('read_file', { item }, /name one of its files/);
  assert.match((await run('list_files', { item })).said, /page\.html/);
  const { said } = await run('read_file', { item, file: 'page.html' });
  assert.match(said, /<html|<body|<main/);
  const text = await onDisk('portal/pages/home/page.html');
  await run('write_text', { item, file: 'page.html', text: text + '<!-- changed -->\n' });
  assert.equal(await onDisk('portal/pages/home/page.html'), text + '<!-- changed -->\n');
});

test('what a tool has functions for, and what Plicea keeps, is not written as text', async () => {
  const root = opened.disk.root.id;
  await wrong('write_text', { item: root, file: '.adp', text: 'x' }, /not written as text/);
  const graph = await itemAt('ontology/grid-knowledge-graph');
  await wrong('write_text', { item: graph, file: 'graph.adp', text: 'x' }, /begin with knowledge_graph_/);
  const queue = await itemAt('ai/prompts/next-for-the-agent.prompts.md');
  await wrong('replace_text', { item: queue, find: 'a', replace: 'b' }, /begin with prompt_queue_/);
  const kit = await itemAt('spec-kit.speckit.yaml');
  await wrong('write_text', { item: kit, text: 'root: x' }, /read and do not change/);
});

test('a Spec Kit is read: its features, a document and the open tasks', async () => {
  const item = await itemAt('spec-kit.speckit.yaml');
  assert.match((await run('spec_kit_list_features', { item })).said, /- 001 outage map: .*spec\.md/);
  assert.match((await run('spec_kit_read_feature', { item, feature: '2', document: 'Plan' })).said, /plan\.md/);
  assert.match((await run('spec_kit_read_feature', { item, document: 'constitution.md' })).said, /constitution\.md/);
  const tasks = (await run('spec_kit_list_tasks', { item, feature: '002', open: true })).said;
  assert.match(tasks, /- \[ \] T\d+/);
  assert.doesNotMatch(tasks, /- \[x\]/);
  await wrong('spec_kit_list_tasks', { item, feature: '999' }, /No feature/);
});

test('a knowledge graph is asked and changed, and a query and a view under it ask it', async () => {
  const item = await itemAt('ontology/grid-knowledge-graph');
  assert.match((await run('read_document', { item })).said, /- Substation "Lage Weide"/);
  const added = await run('knowledge_graph_add_nodes', {
    item,
    nodes: [{ type: 'Substation', name: 'Testville', values: [{ property: 'voltageLevel', value: '50' }] }],
  });
  assert.match(added.said, /Added 1 node: "Testville" \(id [0-9a-z]{25}\)/);
  await run('knowledge_graph_add_relations', {
    item,
    relations: [{ from: 'North district', relation: 'contains', to: 'Testville' }],
  });
  assert.match(
    await onDisk('ontology/grid-knowledge-graph/graph.adp'),
    /name: Testville, values: \{ voltageLevel: 50 \}/,
  );
  const query = await itemAt('ontology/grid-knowledge-graph/large-transformers.gql');
  const asked = "MATCH (r:Region)-[:contains]->(s:Substation {name: 'Testville'}) RETURN r.name AS region";
  const tried = await run('graph_query_run_query', { item: query, query: asked });
  assert.match(tried.said, /region\nNorth district/);
  assert.match(
    (await run('graph_query_set_query', { item: query, query: asked, shows: 'graph' })).said,
    /North district/,
  );
  assert.match(await onDisk('ontology/grid-knowledge-graph/large-transformers.gql'), /"shows": "graph"/);
  await wrong('graph_query_set_query', { item: query, query: 'FIND x' }, /no query/);
  const view = await itemAt('ontology/grid-knowledge-graph/regions-and-feeders.gview');
  await run('graph_view_set_query', { item: view, query: asked });
  await run('graph_view_set_layout', { item: view, layout: 'rings' });
  await run('graph_view_move_nodes', { item: view, nodes: [{ node: 'Testville', x: 300, y: 2 }] });
  assert.match((await run('graph_view_list_nodes', { item: view })).said, /"Testville" \(id \w+\) at 300, 16/);
});

test('a passage has to be there, and once unless every one is replaced', () => {
  assert.deepEqual(replacedIn('a b a', 'b', 'c', false), { text: 'a c a', count: 1 });
  assert.deepEqual(replacedIn('a b a', 'a', '$&', true), { text: '$& b $&', count: 2 });
  assert.throws(() => replacedIn('a b a', 'a', 'c', false), /2 times/);
  assert.throws(() => replacedIn('a', 'x', 'y', false), /does not have/);
});
