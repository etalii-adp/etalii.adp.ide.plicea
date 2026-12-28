/* A Spec Kit project read from the paths of a level's files (etalii.adp spec 112, contracts/spec-kit-reading.md,
   sections 1 to 3). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { companionOf, headOf, projectOf, resolved, rootOf, stageOf } from '../client/project';
import { readTasks } from '../client/tasks';
import { newExampleFile } from '../disk/starter';
import { leading, nth } from '../../../../../../core/platform/present';

const PATHS = [
  'README.md',
  '.specify/memory/constitution.md',
  '.specify/memory/repositories/plicea.md',
  '.specify/templates/spec-template.md',
  'specs/README.md',
  'specs/001-first/spec.md',
  'specs/002-second/second.spec.md',
  'specs/002-second/plan.md',
  'specs/002-second/contracts/api.md',
  'specs/002-second/checklists/requirements.md',
  'specs/002-second/tasks.md',
  'specs/002-second/research.md',
  'specs/002-second/.spec-context.json',
  'specs/002-second/notes.txt',
  'specs/host/003-moved/spec.md',
  'specs/drafts/notes.md',
  'other/specs/004-not/spec.md',
];

test('a new item names the folder it is in', () => {
  assert.equal(rootOf(newExampleFile('x')), '');
  assert.equal(rootOf('root: ./docs/kit/ # the kit'), 'docs/kit');
  assert.equal(rootOf("root: 'a'"), 'a');
  assert.equal(rootOf('root: ../outside'), '');
  assert.equal(rootOf('nothing: here'), '');
});

test('the features, their groups and their documents are read from the paths', () => {
  const project = projectOf(PATHS, '');
  assert.equal(project.specify, true);
  assert.equal(project.constitution, '.specify/memory/constitution.md');
  assert.deepEqual(project.memory, ['.specify/memory/repositories/plicea.md']);
  assert.deepEqual(project.others, ['specs/README.md']);
  assert.deepEqual(
    project.features.map(one => [one.folder, one.number, one.named, one.group ?? '']),
    [
      ['specs/001-first', '001', 'first', ''],
      ['specs/002-second', '002', 'second', ''],
      ['specs/host/003-moved', '003', 'moved', 'host'],
    ],
  );
  const second = nth(project.features, 1);
  assert.deepEqual(
    second.documents.map(one => [one.tab, one.name]),
    [
      ['Specification', 'second.spec.md'],
      ['Plan', 'plan.md'],
      ['Research', 'research.md'],
      ['Contracts', 'contracts/api.md'],
      ['Checklists', 'checklists/requirements.md'],
      ['Tasks', 'tasks.md'],
      ['Other', 'notes.txt'],
    ],
  );
  assert.equal(second.spec, 'specs/002-second/second.spec.md');
  assert.equal(second.companion, 'specs/002-second/.spec-context.json');
});

test('a project in a folder of the level is read from there', () => {
  const project = projectOf(
    ['kit/.specify/memory/constitution.md', 'kit/specs/001-a/spec.md', 'specs/002-b/spec.md'],
    'kit',
  );
  assert.deepEqual(
    project.features.map(one => one.folder),
    ['kit/specs/001-a'],
  );
});

test('the stage follows from the documents and the ticks', () => {
  const [first, second] = leading(projectOf(PATHS, '').features, 2);
  assert.equal(stageOf(first, undefined), 'specified');
  assert.equal(stageOf({ ...first, plan: 'p' }, undefined), 'planned');
  assert.equal(stageOf(second, readTasks('- [ ] T001 a\n- [ ] T002 b\n')), 'tasks');
  assert.equal(stageOf(second, readTasks('- [x] T001 a\n- [ ] T002 b\n')), 'implementing');
  assert.equal(stageOf(second, readTasks('- [x] T001 a\n- [X] T002 b\n')), 'done');
  assert.equal(stageOf(second, readTasks('# no tasks\n')), 'tasks');
});

test('a specification says its title, status and branch at its top', () => {
  assert.deepEqual(
    headOf(
      '# Feature Specification: The thing\n\n**Feature Branch**: `features/001-thing` (written elsewhere)\n\n**Created**: x\n\n**Status**: Approved by Peter.\n',
    ),
    { title: 'The thing', status: 'Approved by Peter.', branch: 'features/001-thing' },
  );
  assert.deepEqual(headOf('nothing'), {});
});

test("the companion's step reads, and a broken record is nothing", () => {
  assert.deepEqual(companionOf('{"currentStep":"tasks","status":"ready-to-implement"}'), {
    step: 'tasks',
    status: 'ready-to-implement',
  });
  assert.equal(companionOf('{'), undefined);
  assert.equal(companionOf('{}'), undefined);
});

test('a link is resolved from the file it is in, and not out of the level', () => {
  assert.equal(resolved('specs/002-second/plan.md', 'contracts/api.md'), 'specs/002-second/contracts/api.md');
  assert.equal(resolved('specs/002-second/plan.md', '../001-first/spec.md#x'), 'specs/001-first/spec.md');
  assert.equal(resolved('a.md', '../../x.md'), undefined);
  assert.equal(resolved('a.md', 'https://example.org'), undefined);
  assert.equal(resolved('a.md', '#top'), undefined);
});
