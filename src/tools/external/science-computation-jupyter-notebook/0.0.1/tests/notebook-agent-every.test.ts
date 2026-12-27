/* Every function the agent has of a notebook is run (etalii.adp spec 123, SC-008): each one of service/agent/agent.ts
   once, in turn on what the one before left, and the function of the service that runs cells in
   notebook-jupyter.test.ts. A function that reads answers words and leaves the notebook as it is; one that changes it
   answers the notebook afterwards, which the notebook format still accepts. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import { readOf } from '../client/shared';
import { present } from '../../../../../core/platform/present';

const START =
  JSON.stringify(
    {
      cells: [
        { cell_type: 'markdown', id: 'intro', metadata: {}, source: ['# Load'] },
        {
          cell_type: 'code',
          execution_count: 1,
          id: 'sum',
          metadata: {},
          outputs: [{ data: { 'text/plain': ['2'] }, execution_count: 1, metadata: {}, output_type: 'execute_result' }],
          source: ['a = 1\n', 'b = 1\n', 'a + b'],
        },
        { cell_type: 'raw', id: 'note', metadata: {}, source: ['as it is'] },
      ],
      metadata: { kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' } },
      nbformat: 4,
      nbformat_minor: 5,
    },
    null,
    1,
  ) + '\n';

/* each function with arguments it takes, and whether it changes the notebook */
const CALLS: ReadonlyArray<readonly [string, Record<string, unknown>, boolean]> = [
  ['read_notebook', {}, false],
  ['read_cell', { cell: '#2' }, false],
  ['add_cell', { type: 'markdown', source: '## Results', after: '#2' }, true],
  ['change_cell', { cell: '#1', source: '# Load of a day' }, true],
  ['clear_outputs', { cells: ['#2'] }, true],
  ['move_cells', { cells: ['#3'], before: '#2' }, true],
  ['split_cell', { cell: 'sum', line: 3 }, true],
  ['merge_cells', { cells: ['#3', '#4'] }, true],
  ['set_metadata', { field: 'title', value: 'Load' }, true],
  ['set_metadata', { field: 'authors', names: ['A. Person'] }, true],
  ['set_metadata_field', { cell: '#1', field: ['slideshow', 'slide_type'], text: 'slide' }, true],
  ['remove_cells', { cells: ['#2'] }, true],
];

/* the two that mend a notebook, each on one it mends: cells that share an id (which nbformat warns of), and an older
   version */
const SHARED = START.replace('"id": "note"', '"id": "sum"');
const OLDER = START.replace(/\n *"id": "[a-z]+",/g, '').replace('"nbformat_minor": 5', '"nbformat_minor": 2');
const MENDS: ReadonlyArray<readonly [string, string]> = [
  ['give_cell_ids', SHARED],
  ['upgrade_notebook', OLDER],
];
const named = (name: string): (typeof agent.functions)[number] =>
  present(
    agent.functions.find(fn => fn.name === name),
    name,
  );
const errorsOf = (text: string): unknown[] => readOf(text).findings.filter(one => one.severity === 'error');

test('every function of the agent runs, and what it changes the notebook format accepts', () => {
  const names = new Set([...CALLS.map(([name]) => name), ...MENDS.map(([name]) => name)]);
  assert.deepEqual(
    agent.functions.map(fn => fn.name).filter(name => !names.has(name)),
    [],
    'a function of the agent is not run here',
  );
  let doc = START;
  for (const [name, args, changes] of CALLS) {
    const done = named(name).run(doc, args);
    assert.ok(done.said.length > 0, `${name} says what it did`);
    const after = done.document ?? doc;
    assert.equal(after !== doc, changes, `${name} ${changes ? 'changes' : 'leaves'} the notebook`);
    assert.deepEqual(errorsOf(after), [], `after ${name}`);
    doc = after;
  }
  const cells = JSON.parse(doc) as {
    cells: Array<{ id: string; cell_type: string; source: string[] }>;
    metadata: unknown;
  };
  assert.deepEqual(
    cells.cells.map(cell => cell.cell_type),
    ['markdown', 'code', 'raw'],
  );
  assert.deepEqual((cells.metadata as { authors: unknown }).authors, [{ name: 'A. Person' }]);
});

test('the functions that mend a notebook leave one the format accepts', () => {
  assert.notDeepEqual(readOf(SHARED).findings, [], 'cells that share an id are warned of');
  for (const [name, doc] of MENDS) {
    const after = present(named(name).run(doc, {}).document, name);
    assert.notEqual(after, doc, `${name} changes the notebook`);
    assert.deepEqual(readOf(after).findings, [], `after ${name}`);
  }
  assert.equal(
    (JSON.parse(present(named('upgrade_notebook').run(OLDER, {}).document, 'upgraded')) as { nbformat_minor: number })
      .nbformat_minor,
    5,
  );
});
