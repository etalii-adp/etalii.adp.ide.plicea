/* What the tools find wrong in the files of their documents, on the service, whenever a file is another (the checks of
   src/core/platform/service/statement.ts, DocumentChecks): warnings of the item whose file it is, with Open as Text, which
   neither keep its tool from opening it nor refuse a change. The files of the examples have nothing wrong. */
// tag: real git
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Problem, Writable } from '../../src/core/storage';
import { realOpened as opened, realUntil as until } from '../support/for-tools';

/* what this test reads of a timeline's document: its elements and the connections between them (a test outside the
   folder of a tool names none of its modules, so that the tool can be taken away) */
interface TimelineDocument {
  elements: Array<{ id?: string; label?: string }>;
  connections?: Array<{ from: string; to: string }>;
}

/* what the checks of the tools found: the warnings that are put right in the text of a file */
const found = (problems: readonly Problem[]): Problem[] =>
  problems.filter(problem => problem.severity === 'warning' && problem.action && problem.paths.length === 1);

test('the files of the examples are what their tools read, and nothing is found wrong in them', async () => {
  for (const example of ['smart-charging-strategy', 'atlas-platform']) {
    const { project } = await opened(example);
    await project.status.validate();
    await project.status.load();
    assert.deepEqual(
      found(project.status.problems).map(problem => `${problem.paths[0]}: ${problem.message}`),
      [],
      example,
    );
  }
});

const TIMELINE = 'plan/rollout-roadmap.tml';
test('what is wrong in a file that its tool still reads is a warning of its item, found whenever the file is another', async () => {
  const { project, item, doc, onDisk, typed } = await opened('smart-charging-strategy');
  const of = await item(TIMELINE);
  const was = await onDisk(TIMELINE);
  const timeline = await doc<TimelineDocument>(of);
  const wrong: Writable<TimelineDocument> = structuredClone(timeline);
  wrong.connections = [
    ...(wrong.connections ?? []),
    { from: present(present(wrong.elements[0], 'wrong.elements[0]').id, 'wrong.elements[0].id'), to: 'nowhere' },
  ];
  const mine = () => found(project.status.problems).filter(problem => problem.paths[0] === TIMELINE);
  /* changed in a terminal: the warning is there, on the timeline, and it opens as text */
  await typed(TIMELINE, JSON.stringify(wrong, null, 2) + '\n');
  await until('The warning of the timeline', () => mine().length === 1);
  const [warning] = mine();
  assert.match(present(warning, 'warning').message, /nowhere/);
  assert.equal(present(warning, 'warning').item.id, of.id);
  assert.deepEqual(
    [present(warning, 'warning').disables, present(warning, 'warning').action],
    [false, { label: 'Open as Text', path: TIMELINE }],
  );
  /* the timeline still opens and is still written */
  await until(
    'The document of the timeline',
    () => (project.content.doc<TimelineDocument>(of)?.connections?.length ?? 0) > (timeline.connections?.length ?? 0),
  );
  const renamed = structuredClone(
    present(project.content.doc<TimelineDocument>(of), 'the one asked of project'),
  ) as Writable<TimelineDocument>;
  present(renamed.elements[0], 'renamed.elements[0]').label = 'Decided';
  await project.content.write(of, renamed);
  assert.match(await onDisk(TIMELINE), /label: Decided,/);
  /* and once the file is right again, the warning is gone */
  await typed(TIMELINE, was);
  await until('The warning of the timeline to be gone', () => mine().length === 0);
});

/* an .nvg is one its person may write as text, and the text of a file nothing is in yet is no mistake */
const OVERLAY = 'data-analysis/map-data/outage-response.nvg';
test('an empty file is a document nothing was written of yet, and its check finds nothing wrong in it', async () => {
  const { project, item, typed } = await opened('atlas-platform');
  await item(OVERLAY);
  const said = () => project.status.problems.filter(one => one.paths.includes(OVERLAY)).map(one => one.message);
  await typed(OVERLAY, '<nvg><point></nvg>\n');
  await until('The warning of the overlay', () => said().length > 0);
  await typed(OVERLAY, '');
  await until('The warning of the overlay to be gone', () => said().length === 0);
});

const SUITE = 'quality/test-suites/pipeline-regression/suite.yaml';
test('what is wrong in the document of an item that is a folder is a warning of that item too', async () => {
  const { project, onDisk, typed } = await opened('atlas-platform');
  const said = () => found(project.status.problems).filter(problem => problem.paths[0] === SUITE);
  const was = await onDisk(SUITE);
  await typed(SUITE, was.replace('Passed', 'Perhaps'));
  await until('The warning of the test suite', () => said().length === 1);
  assert.match(present(said()[0], 'warning').message, /rows\[0\]\[1\] is not "Passed" or "Failed" or "Not run"/);
  assert.equal(present(said()[0], 'warning').item.name, 'Pipeline regression');
  await typed(SUITE, was);
  await until('The warning of the test suite to be gone', () => said().length === 0);
});
