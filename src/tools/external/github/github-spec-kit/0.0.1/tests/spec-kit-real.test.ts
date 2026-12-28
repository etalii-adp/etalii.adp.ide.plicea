/* The GitHub Spec Kit designer in a real workspace (etalii.adp spec 112, User Story 7): the files of a Spec Kit beside
   the items are read and can be written, and ticking a task writes one character of its tasks.md and nothing else. */
// tag: real git
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { Storage, type Item } from '../../../../../../core/storage';
import {
  cloneOfExamples,
  CODE,
  page,
  PASSWORD,
  program,
  refused,
  SILENT,
  soon,
} from '../../../../../../../test/support/for-tools';
import { readTasks, ticked } from '../format/tasks';
import { nth } from '../../../../../../core/platform/present';

const TASKS = 'specs/002-tariff-classes/tasks.md';

async function until<T>(what: string, is: () => T | undefined): Promise<T> {
  for (let tries = 0; ; tries++) {
    const found = is();
    if (found !== undefined) {
      return found;
    }
    assert.ok(tries < 600, `${what} did not come about.`);
    await soon();
  }
}

test('a task of a Spec Kit in a clone is ticked by writing one character of its tasks.md', async () => {
  const clone = await cloneOfExamples('atlas-platform');
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const storage = new Storage(page(workspace).wire);
  await storage.identity.load();
  await storage.identity.createAccount('Dana Lee', 'dana@example.test', PASSWORD, CODE.text, false);
  await Promise.all([storage.catalogue.load(), storage.projects.load()]);
  const project = await storage.open((await storage.projects.add(clone.folder)).id);
  try {
    /* the example's Spec Kit is a file of its top level, and its folders are beside it */
    const owner: Item = project.solution.root;
    assert.ok(
      owner.children?.some(one => one.kind === 'github-spec-kit'),
      'the top level holds a Spec Kit item',
    );
    assert.ok(owner.files?.includes(TASKS), `${TASKS} is a file of the level: ${owner.files?.slice(0, 8).join(', ')}`);

    const read = await until('tasks.md', () => project.content.file(owner, TASKS));
    assert.equal(read.notText, '');
    assert.ok(read.editable && !read.readOnly, 'a file of a clone can be written');
    const open = readTasks(read.text).tasks.find(task => !task.done);
    assert.ok(open, 'the example has an open task');

    const text = ticked(read.text, [open.line], true);
    const before = await readFile(join(clone.folder, TASKS), 'utf8');
    await project.content.save(owner, text, read.version, { owner, path: TASKS });
    const after = await readFile(join(clone.folder, TASKS), 'utf8');
    /* one character changed, the one of the box of that task, and the line endings of the file are as they were */
    assert.equal(after.length, before.length);
    const changed = Array.from({ length: after.length }, (_, at) => at).filter(at => after[at] !== before[at]);
    assert.equal(changed.length, 1, `${changed.length} characters changed`);
    assert.equal(after[nth(changed, 0)], 'x');
    assert.ok(readTasks(after).tasks.find(task => task.id === open.id)?.done, `${open.id} is done on disk`);
  } finally {
    workspace.opened.close();
  }
});

test('a plain .speckit.yaml file of a level of a clone is added as a Spec Kit, and keeps its file', async () => {
  const clone = await cloneOfExamples('atlas-platform');
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const storage = new Storage(page(workspace).wire);
  await storage.identity.load();
  await storage.identity.createAccount('Dana Lee', 'dana@example.test', PASSWORD, CODE.text, false);
  await Promise.all([storage.catalogue.load(), storage.projects.load()]);
  const project = await storage.open((await storage.projects.add(clone.folder)).id);
  try {
    assert.equal(storage.catalogue.kinds['github-spec-kit']?.adopts, true, 'the Spec Kit kind adopts files');
    const text = '# Another Spec Kit\nroot: ..\n';
    /* Documentation does not take a Spec Kit, so a file of its ending is a plain file there until it is added */
    await writeFile(join(clone.folder, 'documentation', 'plans.speckit.yaml'), text);
    /* a YAML file is an element of Documentation by its name, so it has another name than the Spec Kit will */
    await writeFile(join(clone.folder, 'documentation', 'other-plans.yaml'), text);
    await workspace.opened.changed(project.info.id, [
      'documentation/plans.speckit.yaml',
      'documentation/other-plans.yaml',
    ]);
    const level = await project.solution.revealPath('documentation');
    assert.ok(level, 'Documentation');
    await project.solution.expand(level, {});
    assert.ok(level.children?.length, 'what Documentation holds is read');
    assert.ok(
      !level.children.some(one => one.kind === 'github-spec-kit'),
      'no Spec Kit in Documentation before it is added',
    );
    /* a file whose name does not end in the kind's ending is refused, and changes nothing */
    assert.equal(
      (await refused(project.solution.add(level, 'github-spec-kit', '', 'other-plans.yaml'))).code,
      'invalid',
    );
    const { item } = await project.solution.add(level, 'github-spec-kit', '', 'plans.speckit.yaml');
    assert.equal(item.kind, 'github-spec-kit');
    assert.equal(item.name, 'plans');
    const at = join(clone.folder, 'documentation');
    assert.equal(await readFile(join(at, 'plans.speckit.yaml'), 'utf8'), text, 'the file stays as it was');
    assert.match(
      await readFile(join(at, '.adp'), 'utf8'),
      /file: plans\.speckit\.yaml, name: "plans", kind: adp\/github-spec-kit@0\.0\.1/,
    );
    /* and once it is an element, it is not added again */
    assert.equal(
      (await refused(project.solution.add(level, 'github-spec-kit', '', 'plans.speckit.yaml'))).code,
      'invalid',
    );
  } finally {
    workspace.opened.close();
  }
});
