/* A prompt queue in a real workspace (etalii.adp spec 111, FR-004, FR-009, FR-027, SC-003, US3): a queue is one
   `.prompts.md` file, entered in its level's .adp by one line. Add makes that file and that line. What the designer
   writes is the text of the file with the lines of the entries that changed, so git diff names those lines and no
   other. A file another program changes shows anew, and a `.prompts.md` that is dropped into a level shows as a
   queue. */
// tag: timing
import '../../../../../../test/support/no-git';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { addedEntry, changedEntry, readQueue } from '../format/queue';
import { newExampleFile } from '../disk/starter';
import { adp, commit, onProject, tempFolder, until, write } from '../../../../../../test/support/for-tools';
import { present } from '../../../../../core/platform/present';

const QUEUE = [
  '<!-- ded: 0.2 designer: etalii/prompt-queue -->',
  '# Next',
  '',
  '## Prompts',
  '',
  '- [ ] **Fix**',
  '  Correct the spelling on the start page.',
  '- [ ] **Docs**',
  '  Describe the map in the README.',
  '',
].join('\n');
const FILES: Record<string, string> = {
  '.adp': adp('root0000', 'Shop', 'structure-solution', ['id: prom0000, folder: prompts']),
  '.gitignore': '.user.adp\npreview.cache\n',
  '.gitattributes': '*.adp text eol=lf merge=union\n',
  'prompts/.adp': adp(
    'prom0000',
    'Prompts',
    'structure-group',
    ['id: next0000, file: next.prompts.md, name: "Next", kind: adp/ai-prompt-queue@0.0.1'],
    ['accepts: [adp/ai-prompt-queue, adp/ai-prompt, adp/document-markdown]'],
  ),
  'prompts/next.prompts.md': QUEUE,
};

async function shop() {
  const folder = join(await tempFolder('queue'), 'shop');
  await write(folder, FILES);
  return onProject<string>(folder, commit(folder));
}

test('a queue is opened by the designer as the text of its file', async () => {
  const { storage, project, item, doc, errors } = await shop();
  const next = await item('prompts/next.prompts.md');
  assert.equal(next.kind, 'ai-prompt-queue');
  assert.equal(storage.catalogue.kind(next.kind).tool, 'ai-prompt-queue');
  assert.equal(await doc(next), QUEUE);
  assert.deepEqual(
    readQueue(present(project.content.text(next), 'project.content.text(next)')).entries.map(entry => entry.type),
    ['Fix', 'Docs'],
  );
  assert.deepEqual(errors(), []);
});

test('Add makes one .prompts.md file that starts the queue, and one line of its level', async () => {
  const { git, project, item, onDisk, lines, staged } = await shop();
  const { item: added } = await project.solution.add(await item('prompts'), 'ai-prompt-queue');
  assert.equal(added.name, 'New prompt queue');
  assert.equal(await onDisk('prompts/new-prompt-queue.prompts.md'), newExampleFile('New prompt queue') + '\n');
  assert.equal(lines('prompts/.adp').length, 1);
  assert.match(
    present(lines('prompts/.adp')[0], "lines('prompts/.adp')[0]"),
    /^\+ {2}- \{ id: \w+, file: new-prompt-queue\.prompts\.md/,
  );
  assert.deepEqual(staged(), ['A  prompts/new-prompt-queue.prompts.md', 'M  prompts/.adp']);
  await project.history.undo();
  assert.equal(git('status', '--porcelain'), '');
});

test('an entry that is changed and one that is added are their own lines of the file within a second, and git diff names no other', async () => {
  const { git, project, item, doc, onDisk, lines } = await shop();
  const PATH = 'prompts/next.prompts.md';
  const next = await item(PATH);
  assert.equal(await doc(next), QUEUE);
  const started = Date.now();
  /* the second entry made Processing, as Copy + Set state to "Processing" does */
  const changed = changedEntry(QUEUE, 1, { state: 'processing' });
  await project.content.write(next, changed);
  assert.equal(await onDisk(PATH), changed);
  assert.deepEqual(lines(PATH), ['-- [ ] **Docs**', '+- [ ] **Docs** (processing)']);
  /* an entry added at the end is its lines and nothing else */
  const added = addedEntry(changed, { state: 'prepared', type: 'Test', prompt: 'Add a test of the map.' }).text;
  await project.content.write(next, added);
  assert.equal(await onDisk(PATH), added);
  assert.deepEqual(lines(PATH), [
    '-- [ ] **Docs**',
    '+- [ ] **Docs** (processing)',
    '+- [ ] **Test**',
    '+  Add a test of the map.',
  ]);
  assert.ok(Date.now() - started < 1000, `the two writes took ${Date.now() - started} ms`);
  assert.equal(git('status', '--porcelain'), ' M prompts/next.prompts.md\n');
  /* each write was one command */
  await project.history.undo();
  await project.history.undo();
  assert.equal(await onDisk(PATH), QUEUE);
});

test('a queue another program changes shows anew, and a .prompts.md dropped into a level shows as a queue', async () => {
  const { project, item, typed, level } = await shop();
  const next = await item('prompts/next.prompts.md');
  await until('The queue to be read', () => project.content.text(next) === QUEUE);
  const theirs = QUEUE.replace('- [ ] **Fix**', '- [x] **Fix**');
  await typed('prompts/next.prompts.md', theirs);
  await until('The queue as the other program left it', () => project.content.text(next) === theirs);
  assert.equal(
    present(
      readQueue(present(project.content.text(next), 'project.content.text(next)')).entries[0],
      "readQueue(present(project.content.text(next), 'project.co...",
    ).state,
    'processed',
  );
  /* a queue nobody entered */
  await typed('prompts/later.prompts.md', QUEUE.replace('# Next', '# Later'));
  await until('The dropped queue in its level', async () => (await level('prompts')).length === 2);
  const later = await item('prompts/later.prompts.md');
  assert.equal(later.kind, 'ai-prompt-queue');
});
