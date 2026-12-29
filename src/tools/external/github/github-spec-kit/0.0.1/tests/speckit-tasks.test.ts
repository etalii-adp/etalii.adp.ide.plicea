/* The tasks of a tasks.md, a tick, and Copy prompt (etalii.adp spec 112, contracts/spec-kit-reading.md, sections 4
   and 5). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { promptOf, readTasks, ticked } from '../format/tasks';
import { nth } from '../../../../../../core/platform/present';

const TASKS = [
  '# Tasks: The thing',
  '',
  '- [ ] T000 before every phase',
  '## Phase 1: Setup',
  '',
  '- [ ] T001 Create `src/core/a.ts` and `docs/b.md` [FR-001]',
  '- [x] T002 [P] Write the test',
  '  - [ ] not a task, a sub item',
  '## Phase 2: User Story 1',
  '- [X] T003 [P] [US1] Draw `the view` in `src/core/view.tsx`',
  '- [ ] T004 [US1] Done when it works',
  '',
].join('\r\n');

test('tasks, their phases, marks and files are read as written', () => {
  const read = readTasks(TASKS);
  assert.deepEqual(
    read.phases.map(one => one.title),
    ['', 'Phase 1: Setup', 'Phase 2: User Story 1'],
  );
  assert.deepEqual(
    read.tasks.map(one => [one.id, one.done, one.parallel, one.story ?? '', one.phase, one.line]),
    [
      ['T000', false, false, '', 0, 2],
      ['T001', false, false, '', 1, 5],
      ['T002', true, true, '', 1, 6],
      ['T003', true, true, 'US1', 2, 9],
      ['T004', false, false, 'US1', 2, 10],
    ],
  );
  assert.deepEqual(nth(read.tasks, 1).files, ['src/core/a.ts', 'docs/b.md']);
  assert.deepEqual(nth(read.tasks, 3).files, ['src/core/view.tsx']);
  assert.equal(nth(read.tasks, 3).text, 'Draw `the view` in `src/core/view.tsx`');
  assert.equal(nth(read.tasks, 3).written, 'T003 [P] [US1] Draw `the view` in `src/core/view.tsx`');
});

test('a tick changes the one character in each box and nothing else', () => {
  const on = ticked(TASKS, [5, 10], true);
  const differ = Array.from(TASKS)
    .map((one, at) => (one === on[at] ? -1 : at))
    .filter(at => at >= 0);
  assert.equal(on.length, TASKS.length);
  assert.equal(differ.length, 2);
  assert.deepEqual(
    readTasks(on).tasks.map(one => one.done),
    [false, true, true, true, true],
  );
  const off = ticked(on, [5, 6, 9, 10], false);
  assert.deepEqual(
    readTasks(off).tasks.map(one => one.done),
    [false, false, false, false, false],
  );
  /* a capital X stays as it is when it is ticked again, and a line that is no task is not touched */
  assert.equal(ticked(TASKS, [9, 7, 0], true), TASKS);
});

test('Copy prompt names the feature and every task as written, in the order of the file', () => {
  const { tasks } = readTasks(TASKS);
  assert.equal(
    promptOf('specs/002-second', [nth(tasks, 1)]),
    'Implement task T001 of the Spec Kit feature specs/002-second/ (see its tasks.md, spec and plan):\n\nT001 Create `src/core/a.ts` and `docs/b.md` [FR-001]\n',
  );
  assert.equal(
    promptOf('specs/002-second', [nth(tasks, 4), nth(tasks, 1), nth(tasks, 3)]),
    'Implement tasks T001, T003 and T004 of the Spec Kit feature specs/002-second/ (see its tasks.md, spec and plan):\n\nT001 Create `src/core/a.ts` and `docs/b.md` [FR-001]\nT003 [P] [US1] Draw `the view` in `src/core/view.tsx`\nT004 [US1] Done when it works\n',
  );
});
