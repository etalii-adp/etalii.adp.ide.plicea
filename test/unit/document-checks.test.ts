/* What the tools find wrong in the files of their documents, on the service, whenever a file is another (the checks of
   src/core/platform/service/statement.ts, DocumentChecks): warnings of the item whose file it is, with Open as Text, which
   neither keep its tool from opening it nor refuse a change. The files of the examples have nothing wrong. */
// tag: real git
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Problem, Writable } from '../../src/core/storage';
import { realOpened as opened, realUntil as until } from '../support/for-tools';

/* what this test reads of a timeline's document: its elements and the connections between them (a test outside the
   folder of a tool names none of its modules, so that the tool can be taken away) */
interface TimelineDocument {
  elements: { id?: string; label?: string }[];
  connections?: { from: string; to: string }[];
}

/* what the checks of the tools found: the warnings that are put right in the text of a file */
const found = (problems: readonly Problem[]): Problem[] =>
  problems.filter(problem => problem.severity === 'warning' && problem.action && problem.paths.length === 1);

test('the files of the examples are what their tools read, and nothing is found wrong in them', async () => {
  for (const example of ['smart-charging-strategy', 'atlas-platform']) {
    const { project } = await opened(example);
    await project.status.validate();
    await until(`The checks of ${example}`, () => project.status.problems !== undefined);
    assert.deepEqual(
      found(project.status.problems).map(problem => `${problem.paths[0]}: ${problem.message}`),
      /* the web shop's requirements are the standalone IDE's example as it is, which holds a requirement that is
         still to be numbered */
      example === 'atlas-platform'
        ? [
            'requirements/web-shop/web-shop.md: REQ-0013 is numbered when the document is next changed: the file holds REQ-NEW.',
          ]
        : [],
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
  wrong.connections = [...(wrong.connections ?? []), { from: wrong.elements[0]!.id!, to: 'nowhere' }];
  const mine = () => found(project.status.problems).filter(problem => problem.paths[0] === TIMELINE);
  /* changed in a terminal: the warning is there, on the timeline, and it opens as text */
  await typed(TIMELINE, JSON.stringify(wrong, null, 2) + '\n');
  await until('The warning of the timeline', () => mine().length === 1);
  const [warning] = mine();
  assert.match(warning!.message, /nowhere/);
  assert.equal(warning!.item.id, of.id);
  assert.deepEqual([warning!.disables, warning!.action], [false, { label: 'Open as Text', path: TIMELINE }]);
  /* the timeline still opens and is still written */
  await until(
    'The document of the timeline',
    () => (project.content.doc<TimelineDocument>(of)?.connections?.length ?? 0) > (timeline.connections?.length ?? 0),
  );
  const renamed = structuredClone(project.content.doc<TimelineDocument>(of)!) as Writable<TimelineDocument>;
  renamed.elements[0]!.label = 'Decided';
  await project.content.write(of, renamed);
  assert.match(await onDisk(TIMELINE), /"label": "Decided"/);
  /* and once the file is right again, the warning is gone */
  await typed(TIMELINE, was);
  await until('The warning of the timeline to be gone', () => mine().length === 0);
});

const SCHEMA = 'schemas/api-schemas/usage-summary.schema.json';
test('an empty file is a document nothing was written of yet, and its check finds nothing wrong in it', async () => {
  const { project, item, typed } = await opened('atlas-platform');
  await item(SCHEMA);
  const said = () => project.status.problems.filter(one => one.paths.includes(SCHEMA)).map(one => one.message);
  await typed(SCHEMA, '{ "fields": "none" }\n');
  await until('The warning of the schema', () => said().length > 0);
  await typed(SCHEMA, '');
  await until('The schema to be read again', () => !said().some(one => /fields/.test(one)));
  assert.deepEqual(said(), []);
});
