/* A tool that serves files by their endings (etalii.adp spec 126, contracts/language-tool.md): its service answers its
   calls for any file of the project whose name ends so, asked by its type, without having been added to an item. */
import '../support/with-test-tools';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { servesFile } from '../../src/core/platform/kind';
import type { ToolServiceHost } from '../../src/core/platform/service/tool-service';
import { callTools } from '../../src/core/service/workspace/agent/calls';
import type { Node } from '../../src/core/service/workspace/nodes';
import { named, refused } from './support';
import { page, withNotes } from '../support/stores';
import { standIn } from '../support/stand-in';

const LANGUAGE = 'adp/test-language';

test('a tool that serves an ending answers for a file of it, without having been added', async () => {
  const { project } = await page(await withNotes());
  const notes = named(project, 'Readings');
  const answer = await project.tools.call<{ file: string; item: string }>(
    notes.id,
    'served',
    { file: 'docs/some/where.tl' },
    LANGUAGE,
  );
  assert.deepEqual(answer, { file: 'docs/some/where.tl', item: notes.id });
});

test('it is refused for a file of another ending, and for an address that leaves the project', async () => {
  const { project } = await page(await withNotes());
  const notes = named(project, 'Readings');
  for (const file of ['docs/where.txt', '../out.tl', '/abs/out.tl', 'a//b.tl', 'a\\b.tl', 'C:/x.tl', './x.tl', '']) {
    const no = await refused(project.tools.call(notes.id, 'served', { file }, LANGUAGE));
    assert.match(no.message, /answers no call named served/, file);
  }
  /* asked of no tool by its type, the item's own tool is asked, which has no such call */
  const unasked = await refused(project.tools.call(notes.id, 'served', { file: 'a.tl' }));
  assert.match(unasked.message, /answers no call named served/);
});

test('a call that names no file is answered for the project', async () => {
  const { project } = await page(await withNotes());
  const notes = named(project, 'Readings');
  const state = await project.tools.call<{ name: string }>(notes.id, 'state', {}, LANGUAGE);
  assert.equal(state.name, 'Test language');
});

test('which addresses a tool serves', () => {
  assert.equal(servesFile(['.tl'], 'a/b.TL'), true);
  assert.equal(servesFile(['.tl', '.tli'], 'b.tli'), true);
  assert.equal(servesFile(undefined, 'a.tl'), false);
  assert.equal(servesFile([], 'a.tl'), false);
  assert.equal(servesFile(['.tl'], 5), false);
  assert.equal(servesFile(['.tl'], 'a/../b.tl'), false);
});

test('the agent is offered its calls on the project, with no item named, for the element the file is in', async () => {
  const root = standIn<Node>({ id: 'root', path: '', found: { name: 'Project' } });
  const docs = standIn<Node>({ id: 'docs', path: 'docs', found: { name: 'Docs' } });
  const disk = standIn<Parameters<typeof callTools>[0]>({
    node: () => undefined,
    levelsRead: () => Promise.resolve(undefined),
    kind: () => ({ type: '' }),
    at: (path: string) => (path === 'docs' ? docs : path === '' ? root : undefined),
    root,
  });
  const asked: string[] = [];
  const tools = callTools(disk, node => {
    asked.push(node.id);
    return Promise.resolve(standIn<ToolServiceHost>({ item: node.id }));
  });
  const served = tools.find(tool => tool.name === 'test-language_served');
  assert.ok(served, 'the call the agent may make is a function named after the tool');
  assert.deepEqual(Object.keys(served.parameters.properties), ['file']);
  assert.deepEqual(served.parameters.required, ['file']);
  assert.equal(
    tools.some(tool => tool.name === 'test-language_tell'),
    false,
    'a call with nothing for the agent is none',
  );
  const done = await served.run({ file: 'docs/deep/where.tl' });
  assert.equal(done.said, 'docs/deep/where.tl is served for docs');
  assert.equal(done.step, 'Say the file: docs/deep/where.tl');
  await served.run({ file: 'elsewhere/x.tl' });
  assert.deepEqual(asked, ['docs', 'root']);
});
